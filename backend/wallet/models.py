"""Database models for the Digital Wallet & Settlement Simulator.

All money is stored as NUMERIC(14, 2) (Django DecimalField) - never floats.
"""
import secrets

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone

MONEY = {"max_digits": 14, "decimal_places": 2}
CURRENCY = "LRD"


def _ref(prefix):
    """Human-friendly unique reference, e.g. TXN-20261201-8F3A2C1B."""
    return f"{prefix}-{timezone.now():%Y%m%d}-{secrets.token_hex(4).upper()}"


def gen_txn_ref():
    return _ref("TXN")


def gen_batch_ref():
    return _ref("STL")


def gen_recon_ref():
    return _ref("REC")


def gen_journal_ref():
    return _ref("JRN")


# --------------------------------------------------------------------------- users
class Role(models.TextChoices):
    CUSTOMER = "CUSTOMER", "Customer"
    MERCHANT = "MERCHANT", "Merchant"
    ADMIN = "ADMIN", "Admin / Operations"


class User(AbstractUser):
    """Login identity. `username` holds the demo identifier:
    customer mobile (+231...), merchant ID (mer_...), or admin username."""

    role = models.CharField(max_length=16, choices=Role.choices)

    def __str__(self):
        return f"{self.username} ({self.role})"


class Customer(models.Model):
    user = models.OneToOneField(User, on_delete=models.PROTECT, related_name="customer")
    full_name = models.CharField(max_length=120)
    mobile = models.CharField(max_length=20, unique=True)
    email = models.EmailField(blank=True)
    kyc_level = models.CharField(max_length=20, default="TIER_1")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.full_name} ({self.mobile})"


class Wallet(models.Model):
    wallet_id = models.CharField(max_length=32, unique=True)
    customer = models.OneToOneField(Customer, on_delete=models.PROTECT, related_name="wallet")
    balance = models.DecimalField(**MONEY, default=0)
    currency = models.CharField(max_length=3, default=CURRENCY)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(balance__gte=0), name="wallet_balance_non_negative"
            )
        ]

    def __str__(self):
        return f"{self.wallet_id} {self.balance} {self.currency}"


class Merchant(models.Model):
    class PosStatus(models.TextChoices):
        ONLINE = "ONLINE", "Online"
        OFFLINE = "OFFLINE", "Offline"

    user = models.OneToOneField(User, on_delete=models.PROTECT, related_name="merchant")
    merchant_code = models.CharField(max_length=32, unique=True)
    business_name = models.CharField(max_length=120)
    location = models.CharField(max_length=120, blank=True)
    pos_status = models.CharField(
        max_length=10, choices=PosStatus.choices, default=PosStatus.ONLINE
    )
    payable_balance = models.DecimalField(**MONEY, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(payable_balance__gte=0), name="merchant_payable_non_negative"
            )
        ]

    def __str__(self):
        return f"{self.business_name} ({self.merchant_code})"


class PaymentCategory(models.Model):
    code = models.CharField(max_length=16, unique=True)  # FOOD / WATER
    name = models.CharField(max_length=40)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "payment categories"

    def __str__(self):
        return self.name


# -------------------------------------------------------------------- transactions
class TxnStatus(models.TextChoices):
    PROVIDER_PENDING = "PROVIDER_PENDING"
    LEDGER_POSTED = "LEDGER_POSTED"
    FAILED = "FAILED"


class SettlementState(models.TextChoices):
    NOT_ELIGIBLE = "NOT_ELIGIBLE"  # pending or failed payments
    PENDING_SETTLEMENT = "PENDING_SETTLEMENT"  # posted, waiting for a batch
    SETTLEMENT_SIMULATED_ONLY = "SETTLEMENT_SIMULATED_ONLY"  # included in a batch


class Transaction(models.Model):
    txn_ref = models.CharField(max_length=40, unique=True, default=gen_txn_ref)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="transactions")
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="transactions")
    merchant = models.ForeignKey(Merchant, on_delete=models.PROTECT, related_name="transactions")
    category = models.ForeignKey(PaymentCategory, on_delete=models.PROTECT, related_name="transactions")
    amount = models.DecimalField(**MONEY)
    currency = models.CharField(max_length=3, default=CURRENCY)
    payment_method = models.CharField(max_length=32, default="SIMULATED_PAYMENT")
    status = models.CharField(
        max_length=20, choices=TxnStatus.choices, default=TxnStatus.PROVIDER_PENDING, db_index=True
    )
    settlement_status = models.CharField(
        max_length=32, choices=SettlementState.choices, default=SettlementState.NOT_ELIGIBLE, db_index=True
    )
    note = models.CharField(max_length=200, blank=True)
    failure_reason = models.CharField(max_length=200, blank=True)
    # Client-generated key: re-submitting the same form never creates two payments.
    idempotency_key = models.CharField(max_length=64, null=True, blank=True)
    processed_by = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="processed_transactions"
    )
    processed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="txn_amount_positive"),
            models.UniqueConstraint(
                fields=["customer", "idempotency_key"], name="uniq_customer_idempotency_key"
            ),
        ]

    def __str__(self):
        return f"{self.txn_ref} {self.amount} {self.status}"


# -------------------------------------------------------------------------- ledger
class AccountType(models.TextChoices):
    CUSTOMER_WALLET = "CUSTOMER_WALLET", "Customer Wallet (liability)"
    MERCHANT_PAYABLE = "MERCHANT_PAYABLE", "Merchant Payable (liability)"


class LedgerEntry(models.Model):
    """One leg of a double-entry journal. Every journal (journal_ref) has
    equal debit and credit totals."""

    journal_ref = models.CharField(max_length=40, db_index=True)
    transaction = models.ForeignKey(
        Transaction, on_delete=models.PROTECT, related_name="ledger_entries"
    )
    account_type = models.CharField(max_length=20, choices=AccountType.choices)
    account_ref = models.CharField(max_length=40)  # wallet_id or merchant_code
    account_name = models.CharField(max_length=120)
    debit = models.DecimalField(**MONEY, default=0)
    credit = models.DecimalField(**MONEY, default=0)
    currency = models.CharField(max_length=3, default=CURRENCY)
    description = models.CharField(max_length=255)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at", "id"]
        verbose_name_plural = "ledger entries"
        constraints = [
            models.CheckConstraint(
                condition=(models.Q(debit__gte=0) & models.Q(credit__gte=0)),
                name="ledger_amounts_non_negative",
            ),
            # Each transaction can be posted only once per account type.
            models.UniqueConstraint(
                fields=["transaction", "account_type"], name="uniq_ledger_leg_per_txn"
            ),
        ]

    @property
    def entry_id(self):
        return f"LE-{self.pk:06d}"


# ---------------------------------------------------------------------- settlement
class SettlementBatch(models.Model):
    batch_ref = models.CharField(max_length=40, unique=True, default=gen_batch_ref)
    merchant = models.ForeignKey(Merchant, on_delete=models.PROTECT, related_name="settlement_batches")
    total_amount = models.DecimalField(**MONEY)
    transaction_count = models.PositiveIntegerField()
    currency = models.CharField(max_length=3, default=CURRENCY)
    status = models.CharField(max_length=32, default=SettlementState.SETTLEMENT_SIMULATED_ONLY)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="settlement_batches")
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "settlement batches"


class SettlementItem(models.Model):
    """Settlement transaction record. OneToOne => a transaction can never
    be in more than one settlement batch (enforced by the database)."""

    batch = models.ForeignKey(SettlementBatch, on_delete=models.PROTECT, related_name="items")
    transaction = models.OneToOneField(
        Transaction, on_delete=models.PROTECT, related_name="settlement_item"
    )
    amount = models.DecimalField(**MONEY)
    created_at = models.DateTimeField(default=timezone.now)


# ------------------------------------------------------------------ reconciliation
class ReconciliationRun(models.Model):
    run_ref = models.CharField(max_length=40, unique=True, default=gen_recon_ref)
    overall_status = models.CharField(max_length=20)  # MATCHED / MISMATCH
    transaction_status = models.CharField(max_length=20)  # MATCHED / MISMATCH
    ledger_status = models.CharField(max_length=20)  # BALANCED / UNBALANCED
    settlement_status = models.CharField(max_length=32)  # SIMULATED_ONLY / MISMATCH
    posted_txn_count = models.PositiveIntegerField(default=0)
    posted_txn_total = models.DecimalField(**MONEY, default=0)
    total_debit = models.DecimalField(**MONEY, default=0)
    total_credit = models.DecimalField(**MONEY, default=0)
    merchant_payable_total = models.DecimalField(**MONEY, default=0)
    settled_total = models.DecimalField(**MONEY, default=0)
    checks = models.JSONField(default=list)
    issues = models.JSONField(default=list)
    run_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="reconciliations")
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
