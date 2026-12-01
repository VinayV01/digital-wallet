from datetime import datetime

from django.db.models import Count, Q, Sum

from ..models import Transaction, TxnStatus
from ..services import money

TXN_RELATED = ("customer", "wallet", "merchant", "category", "settlement_item__batch")


def txn_queryset():
    return Transaction.objects.select_related(*TXN_RELATED)


def _parse_date(value):
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def filter_transactions(qs, params):
    """Shared search / filter for transaction tables."""
    status = params.get("status")
    if status and status != "ALL":
        qs = qs.filter(status=status)
    category = params.get("category")
    if category and category != "ALL":
        qs = qs.filter(category__code=category)
    settlement = params.get("settlement_status")
    if settlement and settlement != "ALL":
        qs = qs.filter(settlement_status=settlement)
    merchant = params.get("merchant_id")
    if merchant and merchant.isdigit():
        qs = qs.filter(merchant_id=int(merchant))
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(txn_ref__icontains=search)
            | Q(customer__full_name__icontains=search)
            | Q(customer__mobile__icontains=search)
            | Q(merchant__business_name__icontains=search)
            | Q(merchant__merchant_code__icontains=search)
        )
    d_from = _parse_date(params.get("date_from"))
    if d_from:
        qs = qs.filter(created_at__date__gte=d_from)
    d_to = _parse_date(params.get("date_to"))
    if d_to:
        qs = qs.filter(created_at__date__lte=d_to)
    try:
        limit = max(1, min(int(params.get("limit", 500)), 2000))
    except ValueError:
        limit = 500
    return qs.order_by("-created_at")[:limit]


def status_summary(qs):
    """Counts and amounts per payment status for a transaction queryset."""
    agg = qs.aggregate(
        total_count=Count("id"),
        total_amount=Sum("amount"),
        posted_count=Count("id", filter=Q(status=TxnStatus.LEDGER_POSTED)),
        posted_amount=Sum("amount", filter=Q(status=TxnStatus.LEDGER_POSTED)),
        pending_count=Count("id", filter=Q(status=TxnStatus.PROVIDER_PENDING)),
        pending_amount=Sum("amount", filter=Q(status=TxnStatus.PROVIDER_PENDING)),
        failed_count=Count("id", filter=Q(status=TxnStatus.FAILED)),
        failed_amount=Sum("amount", filter=Q(status=TxnStatus.FAILED)),
    )
    for k, v in list(agg.items()):
        if k.endswith("_amount"):
            agg[k] = str(money(v))
    return agg


def category_breakdown(qs):
    rows = (
        qs.values("category__code", "category__name")
        .annotate(
            count=Count("id"),
            amount_sum=Sum("amount"),
            posted_sum=Sum("amount", filter=Q(status=TxnStatus.LEDGER_POSTED)),
        )
        .order_by("category__code")
    )
    return [
        {"code": r["category__code"], "name": r["category__name"], "count": r["count"],
         "amount": str(money(r["amount_sum"])), "posted_amount": str(money(r["posted_sum"]))}
        for r in rows
    ]
