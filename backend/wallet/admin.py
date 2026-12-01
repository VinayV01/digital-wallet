from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import (
    Customer,
    LedgerEntry,
    Merchant,
    PaymentCategory,
    ReconciliationRun,
    SettlementBatch,
    SettlementItem,
    Transaction,
    User,
    Wallet,
)


@admin.register(User)
class WalletUserAdmin(UserAdmin):
    list_display = ("username", "role", "is_active", "is_staff")
    fieldsets = UserAdmin.fieldsets + (("Role", {"fields": ("role",)}),)


admin.site.register([Customer, Wallet, Merchant, PaymentCategory, SettlementItem, ReconciliationRun])


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ("txn_ref", "customer", "merchant", "category", "amount", "status", "settlement_status", "created_at")
    list_filter = ("status", "settlement_status", "category")
    search_fields = ("txn_ref",)


@admin.register(LedgerEntry)
class LedgerEntryAdmin(admin.ModelAdmin):
    list_display = ("journal_ref", "transaction", "account_type", "account_ref", "debit", "credit", "created_at")


@admin.register(SettlementBatch)
class SettlementBatchAdmin(admin.ModelAdmin):
    list_display = ("batch_ref", "merchant", "total_amount", "transaction_count", "status", "created_at")
