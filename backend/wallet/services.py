"""Core financial business logic.

Every function that moves money runs inside `transaction.atomic()` and takes
row-level locks (`SELECT ... FOR UPDATE`) so concurrent requests cannot
double-process a payment or double-settle a transaction.
"""
from collections import defaultdict
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone

from .exceptions import BusinessRuleError, ConflictError
from .models import (
    AccountType,
    LedgerEntry,
    Merchant,
    PaymentCategory,
    ReconciliationRun,
    SettlementBatch,
    SettlementItem,
    SettlementState,
    Transaction,
    TxnStatus,
    Wallet,
    gen_journal_ref,
)

ZERO = Decimal("0.00")


def money(value):
    return (value or ZERO).quantize(Decimal("0.01"))


def pending_total(wallet):
    return money(
        Transaction.objects.filter(wallet=wallet, status=TxnStatus.PROVIDER_PENDING).aggregate(
            s=Sum("amount")
        )["s"]
    )


def available_balance(wallet):
    """Wallet balance minus payments still waiting for the provider result."""
    return money(wallet.balance - pending_total(wallet))


# ------------------------------------------------------------ 1. initiate payment
def initiate_payment(*, customer, merchant_id, category_code, amount, note="", idempotency_key=None):
    """Create a PROVIDER_PENDING transaction. Money does NOT move yet."""
    with transaction.atomic():
        wallet = Wallet.objects.select_for_update().get(customer=customer)

        if idempotency_key:
            existing = Transaction.objects.filter(
                customer=customer, idempotency_key=idempotency_key
            ).first()
            if existing:
                return existing, False

        try:
            merchant = Merchant.objects.get(pk=merchant_id)
        except Merchant.DoesNotExist:
            raise BusinessRuleError("Selected merchant is not registered.")
        if merchant.pos_status != Merchant.PosStatus.ONLINE:
            raise BusinessRuleError(f"{merchant.business_name} POS is offline. Try again later.")

        try:
            category = PaymentCategory.objects.get(code=category_code, is_active=True)
        except PaymentCategory.DoesNotExist:
            raise BusinessRuleError("Payment category must be Food or Water.")

        available = available_balance(wallet)
        if amount > available:
            raise BusinessRuleError(
                f"Insufficient balance. Available: {available} {wallet.currency}, requested: {amount}."
            )

        txn = Transaction.objects.create(
            customer=customer,
            wallet=wallet,
            merchant=merchant,
            category=category,
            amount=amount,
            note=note,
            idempotency_key=idempotency_key or None,
            status=TxnStatus.PROVIDER_PENDING,
            settlement_status=SettlementState.NOT_ELIGIBLE,
        )
        return txn, True


# --------------------------------------------------- 2. provider callback simulation
def simulate_payment_result(*, txn_ref, result, admin_user, reason=""):
    """Admin simulates the provider callback: SUCCESS or FAILED.

    Only PROVIDER_PENDING transactions can be processed; the row lock + status
    check make this idempotent (a second call gets HTTP 409).
    """
    result = (result or "").upper()
    if result not in ("SUCCESS", "FAILED"):
        raise BusinessRuleError("Result must be SUCCESS or FAILED.")

    with transaction.atomic():
        try:
            txn = (
                Transaction.objects.select_for_update(of=("self",))
                .select_related("merchant", "wallet", "customer", "category")
                .get(txn_ref=txn_ref)
            )
        except Transaction.DoesNotExist:
            raise BusinessRuleError("Transaction not found.")

        if txn.status != TxnStatus.PROVIDER_PENDING:
            raise ConflictError(
                f"Transaction {txn.txn_ref} was already processed (status {txn.status}). "
                "Duplicate processing prevented."
            )

        now = timezone.now()
        if result == "FAILED":
            txn.status = TxnStatus.FAILED
            txn.settlement_status = SettlementState.NOT_ELIGIBLE
            txn.failure_reason = reason or "Provider declined (simulated)"
            txn.processed_by = admin_user
            txn.processed_at = now
            txn.save()
            return txn

        # SUCCESS: lock wallet + merchant, move balances, post double entry.
        wallet = Wallet.objects.select_for_update().get(pk=txn.wallet_id)
        merchant = Merchant.objects.select_for_update().get(pk=txn.merchant_id)

        if wallet.balance < txn.amount:
            raise BusinessRuleError(
                f"Wallet {wallet.wallet_id} has insufficient balance ({wallet.balance}) to post "
                f"{txn.amount}. Simulate FAILED instead."
            )

        wallet.balance = money(wallet.balance - txn.amount)
        wallet.save(update_fields=["balance", "updated_at"])
        merchant.payable_balance = money(merchant.payable_balance + txn.amount)
        merchant.save(update_fields=["payable_balance"])

        journal = gen_journal_ref()
        desc = f"{txn.category.name} payment {txn.txn_ref}: {txn.customer.full_name} -> {merchant.business_name}"
        try:
            LedgerEntry.objects.bulk_create(
                [
                    LedgerEntry(
                        journal_ref=journal,
                        transaction=txn,
                        account_type=AccountType.CUSTOMER_WALLET,
                        account_ref=wallet.wallet_id,
                        account_name=f"Customer Wallet - {txn.customer.full_name}",
                        debit=txn.amount,
                        credit=ZERO,
                        description=desc,
                        created_at=now,
                    ),
                    LedgerEntry(
                        journal_ref=journal,
                        transaction=txn,
                        account_type=AccountType.MERCHANT_PAYABLE,
                        account_ref=merchant.merchant_code,
                        account_name=f"Merchant Payable - {merchant.business_name}",
                        debit=ZERO,
                        credit=txn.amount,
                        description=desc,
                        created_at=now,
                    ),
                ]
            )
        except IntegrityError:
            raise ConflictError("Ledger entries already exist for this transaction.")

        txn.status = TxnStatus.LEDGER_POSTED
        txn.settlement_status = SettlementState.PENDING_SETTLEMENT
        txn.processed_by = admin_user
        txn.processed_at = now
        txn.save()
        return txn


# ------------------------------------------------------------- 3. settlement batch
def settlement_preview():
    rows = (
        Transaction.objects.filter(
            status=TxnStatus.LEDGER_POSTED, settlement_status=SettlementState.PENDING_SETTLEMENT
        )
        .values("merchant_id", "merchant__business_name", "merchant__merchant_code")
        .annotate(count=Count("id"), total=Sum("amount"))
        .order_by("merchant__business_name")
    )
    return [
        {
            "merchant_id": r["merchant_id"],
            "merchant_name": r["merchant__business_name"],
            "merchant_code": r["merchant__merchant_code"],
            "transaction_count": r["count"],
            "total_amount": str(money(r["total"])),
        }
        for r in rows
    ]


def create_settlement_batches(*, admin_user, merchant_id=None):
    """Bundle every LEDGER_POSTED, not-yet-settled transaction into one
    batch per merchant. Status of batch and transactions becomes
    SETTLEMENT_SIMULATED_ONLY. No real bank transfer happens."""
    with transaction.atomic():
        qs = Transaction.objects.select_for_update().filter(
            status=TxnStatus.LEDGER_POSTED,
            settlement_status=SettlementState.PENDING_SETTLEMENT,
        )
        if merchant_id:
            qs = qs.filter(merchant_id=merchant_id)
        eligible = list(qs.order_by("created_at"))

        if not eligible:
            raise ConflictError(
                "No eligible transactions. All LEDGER_POSTED payments are already in a settlement "
                "batch - duplicate settlement prevented."
            )

        by_merchant = defaultdict(list)
        for t in eligible:
            by_merchant[t.merchant_id].append(t)

        batches = []
        now = timezone.now()
        for m_id, txns in by_merchant.items():
            total = money(sum((t.amount for t in txns), ZERO))
            batch = SettlementBatch.objects.create(
                merchant_id=m_id,
                total_amount=total,
                transaction_count=len(txns),
                created_by=admin_user,
                created_at=now,
                status=SettlementState.SETTLEMENT_SIMULATED_ONLY,
            )
            try:
                SettlementItem.objects.bulk_create(
                    [SettlementItem(batch=batch, transaction=t, amount=t.amount, created_at=now) for t in txns]
                )
            except IntegrityError:
                raise ConflictError("A transaction is already part of another settlement batch.")
            Transaction.objects.filter(pk__in=[t.pk for t in txns]).update(
                settlement_status=SettlementState.SETTLEMENT_SIMULATED_ONLY, updated_at=now
            )
            batches.append(batch)
        return batches


# -------------------------------------------------------------- 4. reconciliation
def ledger_totals(qs=None):
    qs = qs if qs is not None else LedgerEntry.objects.all()
    agg = qs.aggregate(d=Sum("debit"), c=Sum("credit"), n=Count("id"))
    debit, credit = money(agg["d"]), money(agg["c"])
    return {
        "total_debit": str(debit),
        "total_credit": str(credit),
        "difference": str(money(debit - credit)),
        "entry_count": agg["n"],
        "status": "BALANCED" if debit == credit else "UNBALANCED",
    }


def run_reconciliation(*, admin_user):
    checks, issues = [], []

    def check(name, ok, expected, actual, detail=""):
        checks.append(
            {"name": name, "status": "PASS" if ok else "FAIL", "expected": str(expected),
             "actual": str(actual), "detail": detail}
        )
        return ok

    posted = Transaction.objects.filter(status=TxnStatus.LEDGER_POSTED)
    posted_agg = posted.aggregate(n=Count("id"), s=Sum("amount"))
    posted_count, posted_total = posted_agg["n"], money(posted_agg["s"])

    # --- A. Transactions vs ledger entries -------------------------------------
    txn_ok = True
    bad_txns = 0
    per_txn = {
        r["transaction_id"]: r
        for r in LedgerEntry.objects.values("transaction_id").annotate(
            n=Count("id"),
            d=Sum("debit"),
            c=Sum("credit"),
            wd=Sum("debit", filter=Q(account_type=AccountType.CUSTOMER_WALLET)),
            mc=Sum("credit", filter=Q(account_type=AccountType.MERCHANT_PAYABLE)),
        )
    }
    for t in posted.only("id", "txn_ref", "amount"):
        r = per_txn.get(t.id)
        if not r:
            txn_ok = False
            bad_txns += 1
            issues.append(f"{t.txn_ref}: LEDGER_POSTED but has no ledger entries.")
            continue
        if r["n"] != 2 or money(r["wd"]) != t.amount or money(r["mc"]) != t.amount:
            txn_ok = False
            bad_txns += 1
            issues.append(
                f"{t.txn_ref}: ledger legs do not match amount {t.amount} "
                f"(entries={r['n']}, wallet debit={money(r['wd'])}, merchant credit={money(r['mc'])})."
            )
    orphan = LedgerEntry.objects.exclude(transaction__status=TxnStatus.LEDGER_POSTED)
    for ref in orphan.values_list("transaction__txn_ref", flat=True).distinct():
        txn_ok = False
        issues.append(f"{ref}: ledger entries exist but transaction is not LEDGER_POSTED.")

    wallet_debits = money(
        LedgerEntry.objects.filter(account_type=AccountType.CUSTOMER_WALLET).aggregate(s=Sum("debit"))["s"]
    )
    merchant_credits = money(
        LedgerEntry.objects.filter(account_type=AccountType.MERCHANT_PAYABLE).aggregate(s=Sum("credit"))["s"]
    )
    check("Posted transactions have matching ledger legs", txn_ok, f"{posted_count} txns",
          f"{posted_count - bad_txns} matched")
    check("Wallet debits = successful payment volume", wallet_debits == posted_total, posted_total, wallet_debits)
    check("Merchant payable credits = successful payment volume", merchant_credits == posted_total,
          posted_total, merchant_credits)
    txn_ok = txn_ok and wallet_debits == posted_total and merchant_credits == posted_total

    # --- B. Ledger balance ------------------------------------------------------
    lt = ledger_totals()
    unbalanced_journals = [
        r["journal_ref"]
        for r in LedgerEntry.objects.values("journal_ref").annotate(d=Sum("debit"), c=Sum("credit"))
        if money(r["d"]) != money(r["c"])
    ]
    for j in unbalanced_journals:
        issues.append(f"Journal {j} is unbalanced (debits != credits).")
    ledger_ok = check("Total debits = total credits", lt["status"] == "BALANCED",
                      lt["total_debit"], lt["total_credit"])
    ledger_ok = check("Every journal is balanced", not unbalanced_journals, 0,
                      len(unbalanced_journals)) and ledger_ok

    # --- C. Merchant payable balances -----------------------------------------
    payable_total = ZERO
    posted_by_merchant = {
        r["merchant_id"]: money(r["s"])
        for r in posted.values("merchant_id").annotate(s=Sum("amount"))
    }
    payable_ok = True
    for m in Merchant.objects.all():
        payable_total += m.payable_balance
        expected = posted_by_merchant.get(m.id, ZERO)
        if money(m.payable_balance) != expected:
            payable_ok = False
            issues.append(
                f"Merchant {m.merchant_code}: payable balance {m.payable_balance} != posted volume {expected}."
            )
    payable_total = money(payable_total)
    check("Merchant payable balances = posted volume", payable_ok, posted_total, payable_total)
    txn_ok = txn_ok and payable_ok

    # --- D. Settlement batches ---------------------------------------------------
    settle_ok = True
    for b in SettlementBatch.objects.annotate(item_sum=Sum("items__amount"), item_n=Count("items")):
        if money(b.item_sum) != b.total_amount or b.item_n != b.transaction_count:
            settle_ok = False
            issues.append(f"Batch {b.batch_ref}: header total/count does not match its items.")
        if b.status != SettlementState.SETTLEMENT_SIMULATED_ONLY:
            settle_ok = False
            issues.append(f"Batch {b.batch_ref}: unexpected status {b.status}.")
    bad_items = SettlementItem.objects.exclude(transaction__status=TxnStatus.LEDGER_POSTED)
    for ref in bad_items.values_list("transaction__txn_ref", flat=True):
        settle_ok = False
        issues.append(f"{ref}: included in a settlement batch but not LEDGER_POSTED.")
    for it in SettlementItem.objects.select_related("transaction"):
        if it.amount != it.transaction.amount:
            settle_ok = False
            issues.append(f"{it.transaction.txn_ref}: settlement amount differs from transaction amount.")
    flagged_no_item = Transaction.objects.filter(
        settlement_status=SettlementState.SETTLEMENT_SIMULATED_ONLY, settlement_item__isnull=True
    )
    for ref in flagged_no_item.values_list("txn_ref", flat=True):
        settle_ok = False
        issues.append(f"{ref}: marked settled but has no settlement record.")
    settled_total = money(SettlementItem.objects.aggregate(s=Sum("amount"))["s"])
    unsettled_total = money(
        posted.filter(settlement_status=SettlementState.PENDING_SETTLEMENT).aggregate(s=Sum("amount"))["s"]
    )
    check("Settled + pending settlement = posted volume", settled_total + unsettled_total == posted_total,
          posted_total, money(settled_total + unsettled_total))
    settle_ok = settle_ok and settled_total + unsettled_total == posted_total
    check("Settlement batches consistent (simulated only)", settle_ok, "SIMULATED_ONLY",
          "SIMULATED_ONLY" if settle_ok else "MISMATCH")

    transaction_status = "MATCHED" if txn_ok else "MISMATCH"
    ledger_status = "BALANCED" if ledger_ok else "UNBALANCED"
    settlement_status = "SIMULATED_ONLY" if settle_ok else "MISMATCH"
    overall = "MATCHED" if (txn_ok and ledger_ok and settle_ok) else "MISMATCH"

    return ReconciliationRun.objects.create(
        overall_status=overall,
        transaction_status=transaction_status,
        ledger_status=ledger_status,
        settlement_status=settlement_status,
        posted_txn_count=posted_count,
        posted_txn_total=posted_total,
        total_debit=Decimal(lt["total_debit"]),
        total_credit=Decimal(lt["total_credit"]),
        merchant_payable_total=payable_total,
        settled_total=settled_total,
        checks=checks,
        issues=issues,
        run_by=admin_user,
    )
