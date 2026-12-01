from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Merchant, PaymentCategory
from ..permissions import IsCustomer
from ..serializers import (
    CategorySerializer,
    MerchantOptionSerializer,
    PaymentCreateSerializer,
    TransactionSerializer,
)
from ..services import available_balance, initiate_payment, pending_total
from .common import filter_transactions, status_summary, txn_queryset


class CustomerBase(APIView):
    permission_classes = [IsCustomer]

    @property
    def customer(self):
        return self.request.user.customer


class CustomerDashboardView(CustomerBase):
    def get(self, request):
        c = self.customer
        w = c.wallet
        own = txn_queryset().filter(customer=c)
        return Response(
            {
                "customer": {
                    "full_name": c.full_name,
                    "mobile": c.mobile,
                    "email": c.email,
                    "kyc_level": c.kyc_level,
                    "member_since": c.created_at,
                },
                "wallet": {
                    "wallet_id": w.wallet_id,
                    "balance": str(w.balance),
                    "pending_hold": str(pending_total(w)),
                    "available_balance": str(available_balance(w)),
                    "currency": w.currency,
                },
                "summary": status_summary(own),
                "recent_transactions": TransactionSerializer(own.order_by("-created_at")[:6], many=True).data,
            }
        )


class CustomerPaymentOptionsView(CustomerBase):
    def get(self, request):
        w = self.customer.wallet
        return Response(
            {
                "merchants": MerchantOptionSerializer(
                    Merchant.objects.order_by("business_name"), many=True
                ).data,
                "categories": CategorySerializer(
                    PaymentCategory.objects.filter(is_active=True).order_by("id"), many=True
                ).data,
                "available_balance": str(available_balance(w)),
                "currency": w.currency,
            }
        )


class CustomerTransactionsView(CustomerBase):
    def get(self, request):
        qs = filter_transactions(txn_queryset().filter(customer=self.customer), request.query_params)
        return Response(TransactionSerializer(qs, many=True).data)

    def post(self, request):
        s = PaymentCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        txn, created = initiate_payment(
            customer=self.customer,
            merchant_id=d["merchant_id"],
            category_code=d["category"],
            amount=d["amount"],
            note=d.get("note", ""),
            idempotency_key=d.get("idempotency_key") or None,
        )
        txn = txn_queryset().get(pk=txn.pk)
        return Response(
            {
                "detail": "Payment initiated. Waiting for provider confirmation."
                if created else "Duplicate submission ignored - returning the original payment.",
                "duplicate": not created,
                "transaction": TransactionSerializer(txn).data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CustomerTransactionDetailView(CustomerBase):
    def get(self, request, txn_ref):
        txn = txn_queryset().filter(customer=self.customer, txn_ref=txn_ref).first()
        if not txn:  # never reveal other customers' transactions
            return Response({"detail": "Transaction not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(TransactionSerializer(txn).data)
