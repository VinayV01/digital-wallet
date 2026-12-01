from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import (
    Customer,
    LedgerEntry,
    Merchant,
    ReconciliationRun,
    SettlementBatch,
    SettlementState,
    TxnStatus,
)
from ..permissions import IsAdminRole
from ..serializers import (
    CustomerAdminSerializer,
    LedgerEntrySerializer,
    MerchantAdminSerializer,
    ReconciliationSerializer,
    SettlementBatchSerializer,
    SettlementCreateSerializer,
    SimulateResultSerializer,
    TransactionSerializer,
)
from ..services import (
    create_settlement_batches,
    ledger_totals,
    money,
    run_reconciliation,
    settlement_preview,
    simulate_payment_result,
)
from .common import category_breakdown, filter_transactions, status_summary, txn_queryset


class AdminBase(APIView):
    permission_classes = [IsAdminRole]


def _settlement_summary():
    posted = txn_queryset().filter(status=TxnStatus.LEDGER_POSTED)
    agg = posted.aggregate(
        pending=Sum("amount", filter=Q(settlement_status=SettlementState.PENDING_SETTLEMENT)),
        pending_n=Count("id", filter=Q(settlement_status=SettlementState.PENDING_SETTLEMENT)),
        settled=Sum("amount", filter=Q(settlement_status=SettlementState.SETTLEMENT_SIMULATED_ONLY)),
        settled_n=Count("id", filter=Q(settlement_status=SettlementState.SETTLEMENT_SIMULATED_ONLY)),
    )
    last = SettlementBatch.objects.order_by("-created_at").first()
    return {
        "batch_count": SettlementBatch.objects.count(),
        "settled_amount": str(money(agg["settled"])),
        "settled_txn_count": agg["settled_n"],
        "pending_settlement_amount": str(money(agg["pending"])),
        "pending_settlement_count": agg["pending_n"],
        "last_batch_ref": last.batch_ref if last else None,
        "last_batch_at": last.created_at if last else None,
    }


class AdminDashboardView(AdminBase):
    def get(self, request):
        all_txns = txn_queryset()
        today = timezone.localdate()
        start = today - timedelta(days=6)
        daily_rows = {
            r["day"]: r
            for r in all_txns.filter(created_at__date__gte=start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(
                total=Sum("amount"),
                posted=Sum("amount", filter=Q(status=TxnStatus.LEDGER_POSTED)),
                pending=Sum("amount", filter=Q(status=TxnStatus.PROVIDER_PENDING)),
                failed=Sum("amount", filter=Q(status=TxnStatus.FAILED)),
                count=Count("id"),
            )
        }
        daily = []
        for i in range(7):
            d = start + timedelta(days=i)
            r = daily_rows.get(d, {})
            daily.append({
                "date": d.isoformat(),
                "count": r.get("count", 0),
                "posted": float(money(r.get("posted"))),
                "pending": float(money(r.get("pending"))),
                "failed": float(money(r.get("failed"))),
            })
        last_recon = ReconciliationRun.objects.first()
        return Response(
            {
                "counts": {
                    "customers": Customer.objects.count(),
                    "merchants": Merchant.objects.count(),
                },
                "summary": status_summary(all_txns),
                "merchant_payable_total": str(
                    money(Merchant.objects.aggregate(s=Sum("payable_balance"))["s"])
                ),
                "settlement": _settlement_summary(),
                "ledger": ledger_totals(),
                "categories": category_breakdown(all_txns),
                "daily": daily,
                "last_reconciliation": ReconciliationSerializer(last_recon).data if last_recon else None,
                "recent_pending": TransactionSerializer(
                    all_txns.filter(status=TxnStatus.PROVIDER_PENDING).order_by("-created_at")[:5],
                    many=True,
                ).data,
            }
        )


class AdminCustomersView(AdminBase):
    def get(self, request):
        qs = Customer.objects.select_related("wallet", "user").annotate(txn_count=Count("transactions"))
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(full_name__icontains=search) | Q(mobile__icontains=search)
                           | Q(wallet__wallet_id__icontains=search))
        return Response(CustomerAdminSerializer(qs.order_by("full_name"), many=True).data)


class AdminMerchantsView(AdminBase):
    def get(self, request):
        posted = Q(transactions__status=TxnStatus.LEDGER_POSTED)
        qs = Merchant.objects.annotate(
            txn_count=Count("transactions"),
            pending_settlement=Sum(
                "transactions__amount",
                filter=posted & Q(transactions__settlement_status=SettlementState.PENDING_SETTLEMENT),
            ),
            settled_total=Sum(
                "transactions__amount",
                filter=posted & Q(transactions__settlement_status=SettlementState.SETTLEMENT_SIMULATED_ONLY),
            ),
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(business_name__icontains=search) | Q(merchant_code__icontains=search))
        rows = list(qs.order_by("business_name"))
        for m in rows:
            m.pending_settlement = money(m.pending_settlement)
            m.settled_total = money(m.settled_total)
        return Response(MerchantAdminSerializer(rows, many=True).data)


class AdminTransactionsView(AdminBase):
    def get(self, request):
        qs = filter_transactions(txn_queryset(), request.query_params)
        return Response(
            {
                "results": TransactionSerializer(qs, many=True).data,
                "status_counts": status_summary(txn_queryset()),
            }
        )


class AdminSimulateView(AdminBase):
    def post(self, request, txn_ref):
        s = SimulateResultSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        txn = simulate_payment_result(
            txn_ref=txn_ref,
            result=s.validated_data["result"],
            admin_user=request.user,
            reason=s.validated_data.get("reason", ""),
        )
        txn = txn_queryset().get(pk=txn.pk)
        msg = (
            "Payment posted to ledger: wallet debited, merchant payable credited."
            if txn.status == TxnStatus.LEDGER_POSTED
            else "Payment marked FAILED. No wallet debit, no merchant credit, no ledger posting."
        )
        return Response({"detail": msg, "transaction": TransactionSerializer(txn).data})


class AdminSettlementsView(AdminBase):
    def get(self, request):
        batches = SettlementBatch.objects.select_related("merchant", "created_by").prefetch_related(
            "items__transaction__category"
        )
        return Response(
            {
                "summary": _settlement_summary(),
                "eligible": settlement_preview(),
                "batches": SettlementBatchSerializer(batches, many=True).data,
            }
        )

    def post(self, request):
        s = SettlementCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        batches = create_settlement_batches(
            admin_user=request.user, merchant_id=s.validated_data.get("merchant_id")
        )
        batches = SettlementBatch.objects.filter(pk__in=[b.pk for b in batches]).select_related(
            "merchant", "created_by"
        ).prefetch_related("items__transaction__category")
        return Response(
            {
                "detail": f"{len(batches)} settlement batch(es) created with status SETTLEMENT_SIMULATED_ONLY.",
                "batches": SettlementBatchSerializer(batches, many=True).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminLedgerView(AdminBase):
    def get(self, request):
        qs = LedgerEntry.objects.select_related("transaction")
        p = request.query_params
        if p.get("account_type") and p["account_type"] != "ALL":
            qs = qs.filter(account_type=p["account_type"])
        search = (p.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(transaction__txn_ref__icontains=search) | Q(account_ref__icontains=search)
                | Q(account_name__icontains=search) | Q(journal_ref__icontains=search)
            )
        return Response(
            {
                "totals": ledger_totals(),
                "filtered_totals": ledger_totals(qs),
                "results": LedgerEntrySerializer(qs.order_by("-created_at", "id")[:1000], many=True).data,
            }
        )


class AdminReconciliationView(AdminBase):
    def get(self, request):
        return Response(ReconciliationSerializer(ReconciliationRun.objects.select_related("run_by")[:20],
                                                 many=True).data)

    def post(self, request):
        run = run_reconciliation(admin_user=request.user)
        return Response(ReconciliationSerializer(run).data, status=status.HTTP_201_CREATED)
