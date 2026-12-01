from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import admin, auth, customer, merchant

urlpatterns = [
    # ---- auth
    path("auth/login/", auth.LoginView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/logout/", auth.LogoutView.as_view()),
    path("auth/me/", auth.MeView.as_view()),
    # ---- customer portal
    path("customer/dashboard/", customer.CustomerDashboardView.as_view()),
    path("customer/payment-options/", customer.CustomerPaymentOptionsView.as_view()),
    path("customer/transactions/", customer.CustomerTransactionsView.as_view()),
    path("customer/transactions/<str:txn_ref>/", customer.CustomerTransactionDetailView.as_view()),
    # ---- merchant portal
    path("merchant/dashboard/", merchant.MerchantDashboardView.as_view()),
    path("merchant/transactions/", merchant.MerchantTransactionsView.as_view()),
    path("merchant/categories/", merchant.MerchantCategoriesView.as_view()),
    path("merchant/settlements/", merchant.MerchantSettlementsView.as_view()),
    path("merchant/pos-status/", merchant.MerchantPosStatusView.as_view()),
    # ---- admin / operations portal
    path("admin/dashboard/", admin.AdminDashboardView.as_view()),
    path("admin/customers/", admin.AdminCustomersView.as_view()),
    path("admin/merchants/", admin.AdminMerchantsView.as_view()),
    path("admin/transactions/", admin.AdminTransactionsView.as_view()),
    path("admin/transactions/<str:txn_ref>/simulate/", admin.AdminSimulateView.as_view()),
    path("admin/settlements/", admin.AdminSettlementsView.as_view()),
    path("admin/ledger/", admin.AdminLedgerView.as_view()),
    path("admin/reconciliation/", admin.AdminReconciliationView.as_view()),
]
