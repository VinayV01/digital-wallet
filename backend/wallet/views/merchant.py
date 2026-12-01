from django.db.models import Q, Sum
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Merchant, PaymentCategory, SettlementState, TxnStatus
from ..permissions import IsMerchant
from ..serializers import SettlementBatchSerializer, TransactionSerializer
from ..services import money
from .common import category_breakdown, filter_transactions, status_summary, txn_queryset


class MerchantBase(APIView):
    permission_classes = [IsMerchant]

    @property
    def merchant(self):
        return self.request.user.merchant

    def settlement_totals(self, m):
        agg = m.transactions.filter(status=TxnStatus.LEDGER_POSTED).aggregate(
            pending=Sum("amount", filter=Q(settlement_status=SettlementState.PENDING_SETTLEMENT)),
            settled=Sum("amount", filter=Q(settlement_status=SettlementState.SETTLEMENT_SIMULATED_ONLY)),
        )
        return {
            "payable_balance": str(m.payable_balance),
            "pending_settlement_amount": str(money(agg["pending"])),
            "settled_amount": str(money(agg["settled"])),
            "batch_count": m.settlement_batches.count(),
        }


class MerchantDashboardView(MerchantBase):
    def get(self, request):
        m = self.merchant
        own = txn_queryset().filter(merchant=m)
        ctx = {"mask_customer": True}
        return Response(
            {
                "merchant": {
                    "id": m.id,
                    "merchant_code": m.merchant_code,
                    "business_name": m.business_name,
                    "location": m.location,
                    "pos_status": m.pos_status,
                },
                "summary": status_summary(own),
                "settlement": self.settlement_totals(m),
                "categories": category_breakdown(own),
                "recent_transactions": TransactionSerializer(
                    own.order_by("-created_at")[:8], many=True, context=ctx
                ).data,
            }
        )


class MerchantTransactionsView(MerchantBase):
    def get(self, request):
        qs = filter_transactions(txn_queryset().filter(merchant=self.merchant), request.query_params)
        return Response(TransactionSerializer(qs, many=True, context={"mask_customer": True}).data)


class MerchantCategoriesView(MerchantBase):
    def get(self, request):
        own = txn_queryset().filter(merchant=self.merchant)
        stats = {c["code"]: c for c in category_breakdown(own)}
        out = []
        for cat in PaymentCategory.objects.filter(is_active=True).order_by("id"):
            s = stats.get(cat.code, {"count": 0, "amount": "0.00", "posted_amount": "0.00"})
            out.append({"code": cat.code, "name": cat.name, "count": s["count"],
                        "amount": s["amount"], "posted_amount": s["posted_amount"]})
        return Response(out)


class MerchantSettlementsView(MerchantBase):
    def get(self, request):
        m = self.merchant
        batches = m.settlement_batches.select_related("merchant", "created_by").prefetch_related(
            "items__transaction__category"
        )
        pending = txn_queryset().filter(
            merchant=m, status=TxnStatus.LEDGER_POSTED,
            settlement_status=SettlementState.PENDING_SETTLEMENT,
        )
        return Response(
            {
                "totals": self.settlement_totals(m),
                "batches": SettlementBatchSerializer(batches, many=True).data,
                "pending_transactions": TransactionSerializer(
                    pending, many=True, context={"mask_customer": True}
                ).data,
            }
        )


class MerchantPosStatusView(MerchantBase):
    def post(self, request):
        value = (request.data.get("pos_status") or "").upper()
        if value not in Merchant.PosStatus.values:
            return Response({"detail": "pos_status must be ONLINE or OFFLINE."},
                            status=status.HTTP_400_BAD_REQUEST)
        m = self.merchant
        m.pos_status = value
        m.save(update_fields=["pos_status"])
        return Response({"pos_status": m.pos_status})
