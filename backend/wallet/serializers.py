from decimal import Decimal

from rest_framework import serializers

from .models import (
    Customer,
    LedgerEntry,
    Merchant,
    PaymentCategory,
    ReconciliationRun,
    SettlementBatch,
    Transaction,
)


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150, trim_whitespace=True)
    password = serializers.CharField(max_length=128, trim_whitespace=False)
    role = serializers.ChoiceField(choices=["CUSTOMER", "MERCHANT", "ADMIN"], required=False)


class PaymentCreateSerializer(serializers.Serializer):
    merchant_id = serializers.IntegerField(min_value=1, error_messages={"required": "Please select a merchant."})
    category = serializers.ChoiceField(
        choices=["FOOD", "WATER"],
        error_messages={"invalid_choice": "Category must be Food or Water.",
                        "required": "Please select a payment category."},
    )
    amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0.01"),
        error_messages={
            "required": "Payment amount is required.",
            "null": "Payment amount is required.",
            "invalid": "Payment amount must be a valid number.",
            "min_value": "Payment amount must be greater than zero.",
            "max_decimal_places": "Amount can have at most 2 decimal places.",
            "max_digits": "Amount is too large.",
        },
    )
    note = serializers.CharField(max_length=200, required=False, allow_blank=True)
    idempotency_key = serializers.CharField(max_length=64, required=False, allow_blank=True)

    def to_internal_value(self, data):
        amt = data.get("amount") if hasattr(data, "get") else None
        if amt is None or (isinstance(amt, str) and not amt.strip()):
            raise serializers.ValidationError({"amount": ["Payment amount is required."]})
        if isinstance(amt, bool):
            raise serializers.ValidationError({"amount": ["Payment amount must be a valid number."]})
        if isinstance(amt, str):
            s = amt.strip().lower()
            if s in ("nan", "inf", "-inf", "+inf", "infinity", "-infinity"):
                raise serializers.ValidationError({"amount": ["Payment amount must be a valid number."]})
        return super().to_internal_value(data)


class SimulateResultSerializer(serializers.Serializer):
    result = serializers.ChoiceField(choices=["SUCCESS", "FAILED"])
    reason = serializers.CharField(max_length=200, required=False, allow_blank=True)


class SettlementCreateSerializer(serializers.Serializer):
    merchant_id = serializers.IntegerField(required=False, allow_null=True, min_value=1)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentCategory
        fields = ["id", "code", "name"]


class MerchantOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Merchant
        fields = ["id", "merchant_code", "business_name", "location", "pos_status"]


class TransactionSerializer(serializers.ModelSerializer):
    transaction_id = serializers.CharField(source="txn_ref")
    customer_name = serializers.CharField(source="customer.full_name")
    customer_mobile = serializers.SerializerMethodField()
    wallet_id = serializers.CharField(source="wallet.wallet_id")
    merchant_name = serializers.CharField(source="merchant.business_name")
    merchant_code = serializers.CharField(source="merchant.merchant_code")
    category = serializers.CharField(source="category.name")
    category_code = serializers.CharField(source="category.code")
    settlement_batch = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = [
            "transaction_id", "customer_name", "customer_mobile", "wallet_id", "merchant_name",
            "merchant_code", "amount", "currency", "category", "category_code", "payment_method",
            "status", "settlement_status", "settlement_batch", "note", "failure_reason",
            "created_at", "processed_at",
        ]

    def get_customer_mobile(self, obj):
        mobile = obj.customer.mobile
        # Merchants see a masked mobile number (privacy); admin/customer see full.
        if self.context.get("mask_customer") and len(mobile) > 6:
            return mobile[:6] + "*" * (len(mobile) - 9) + mobile[-3:]
        return mobile

    def get_settlement_batch(self, obj):
        item = getattr(obj, "settlement_item", None)
        return item.batch.batch_ref if item else None


class SettlementBatchSerializer(serializers.ModelSerializer):
    merchant_name = serializers.CharField(source="merchant.business_name")
    merchant_code = serializers.CharField(source="merchant.merchant_code")
    created_by = serializers.CharField(source="created_by.username")
    transactions = serializers.SerializerMethodField()

    class Meta:
        model = SettlementBatch
        fields = [
            "id", "batch_ref", "merchant_name", "merchant_code", "total_amount", "transaction_count",
            "currency", "status", "created_by", "created_at", "transactions",
        ]

    def get_transactions(self, obj):
        return [
            {"transaction_id": i.transaction.txn_ref, "amount": str(i.amount),
             "category": i.transaction.category.name, "created_at": i.transaction.created_at}
            for i in obj.items.all()
        ]


class LedgerEntrySerializer(serializers.ModelSerializer):
    entry_id = serializers.CharField(read_only=True)
    transaction_ref = serializers.CharField(source="transaction.txn_ref")

    class Meta:
        model = LedgerEntry
        fields = [
            "id", "entry_id", "journal_ref", "transaction_ref", "account_type", "account_ref",
            "account_name", "debit", "credit", "currency", "description", "created_at",
        ]


class ReconciliationSerializer(serializers.ModelSerializer):
    run_by = serializers.CharField(source="run_by.username")

    class Meta:
        model = ReconciliationRun
        fields = [
            "id", "run_ref", "overall_status", "transaction_status", "ledger_status",
            "settlement_status", "posted_txn_count", "posted_txn_total", "total_debit",
            "total_credit", "merchant_payable_total", "settled_total", "checks", "issues",
            "run_by", "created_at",
        ]


class CustomerAdminSerializer(serializers.ModelSerializer):
    wallet_id = serializers.CharField(source="wallet.wallet_id")
    balance = serializers.DecimalField(source="wallet.balance", max_digits=14, decimal_places=2)
    txn_count = serializers.IntegerField()
    is_active = serializers.BooleanField(source="user.is_active")

    class Meta:
        model = Customer
        fields = ["id", "full_name", "mobile", "email", "wallet_id", "balance", "txn_count",
                  "is_active", "created_at"]


class MerchantAdminSerializer(serializers.ModelSerializer):
    txn_count = serializers.IntegerField()
    pending_settlement = serializers.DecimalField(max_digits=14, decimal_places=2)
    settled_total = serializers.DecimalField(max_digits=14, decimal_places=2)

    class Meta:
        model = Merchant
        fields = ["id", "merchant_code", "business_name", "location", "pos_status",
                  "payable_balance", "pending_settlement", "settled_total", "txn_count", "created_at"]
