"""API tests mirroring section 13 (Testing Scenarios) of the assignment.

Run: python manage.py test wallet
"""
import io
from decimal import Decimal

from django.core.management import call_command
from rest_framework.test import APITestCase

from .models import LedgerEntry, Merchant, SettlementItem, Transaction, Wallet


class WalletFlowTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", stdout=io.StringIO())

    # ---------------------------------------------------------------- helpers
    def login(self, identifier, password, role=None):
        body = {"identifier": identifier, "password": password}
        if role:
            body["role"] = role
        return self.client.post("/api/auth/login/", body, format="json")

    def auth(self, identifier, password):
        r = self.login(identifier, password)
        self.assertEqual(r.status_code, 200, r.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return r

    def as_customer(self):
        return self.auth("+231770000001", "1234")

    def as_merchant(self):
        return self.auth("mer_demo_001", "1234")

    def as_admin(self):
        return self.auth("admin", "admin123")

    def market_stall(self):
        return Merchant.objects.get(merchant_code="mer_demo_001")

    def pay(self, amount="100", category="FOOD", merchant=None, **extra):
        self.as_customer()
        body = {"merchant_id": (merchant or self.market_stall()).id, "amount": amount,
                "category": category, **extra}
        return self.client.post("/api/customer/transactions/", body, format="json")

    def simulate(self, ref, result):
        self.as_admin()
        return self.client.post(f"/api/admin/transactions/{ref}/simulate/", {"result": result}, format="json")

    # -------------------------------------------------------------- 1-4 login
    def test_01_customer_login(self):
        r = self.login("+231770000001", "1234")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["user"]["landing"], "/customer/dashboard")

    def test_02_merchant_login(self):
        r = self.login("mer_demo_001", "1234")
        self.assertEqual(r.data["user"]["landing"], "/merchant/dashboard")

    def test_03_admin_login(self):
        r = self.login("admin", "admin123")
        self.assertEqual(r.data["user"]["landing"], "/admin/dashboard")

    def test_04_invalid_login(self):
        r = self.login("admin", "wrong")
        self.assertEqual(r.status_code, 401)
        self.assertIn("Invalid credentials", r.data["detail"])
        r = self.login("+231770000001", "1234", role="ADMIN")
        self.assertEqual(r.status_code, 403)

    def test_password_is_hashed(self):
        from .models import User
        self.assertTrue(User.objects.get(username="admin").password.startswith("pbkdf2_"))

    # --------------------------------------------------------- 5-7 payments
    def test_05_food_payment_pending(self):
        r = self.pay(category="FOOD")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["transaction"]["status"], "PROVIDER_PENDING")
        self.assertEqual(r.data["transaction"]["category"], "Food")
        # money has not moved yet
        self.assertEqual(Wallet.objects.get(wallet_id="WAL-231770000001").balance, Decimal("10000.00"))

    def test_06_water_payment_pending(self):
        r = self.pay(category="WATER")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["transaction"]["category"], "Water")

    def test_07_invalid_amounts_rejected(self):
        for bad in ["", None, "0", "-5", "abc", "NaN", "1.234", "10000.01"]:
            r = self.pay(amount=bad)
            self.assertEqual(r.status_code, 400, f"{bad!r} -> {r.status_code} {r.data}")
        self.assertEqual(self.pay(category="SNACKS").status_code, 400)
        self.assertEqual(Transaction.objects.count(), 0)

    def test_pending_holds_reduce_available_balance(self):
        self.assertEqual(self.pay(amount="6000").status_code, 201)
        self.assertEqual(self.pay(amount="6000").status_code, 400)  # only 4000 available

    def test_idempotent_submission(self):
        a = self.pay(idempotency_key="abc-123")
        b = self.pay(idempotency_key="abc-123")
        self.assertEqual(a.status_code, 201)
        self.assertEqual(b.status_code, 200)
        self.assertTrue(b.data["duplicate"])
        self.assertEqual(Transaction.objects.count(), 1)

    # ------------------------------------------------- 8-12 callback simulation
    def test_08_success_posts_to_ledger(self):
        ref = self.pay(amount="100").data["transaction"]["transaction_id"]
        r = self.simulate(ref, "SUCCESS")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["transaction"]["status"], "LEDGER_POSTED")
        entries = LedgerEntry.objects.filter(transaction__txn_ref=ref)
        self.assertEqual(entries.count(), 2)
        self.assertEqual(sum(e.debit for e in entries), sum(e.credit for e in entries))
        self.assertEqual(Wallet.objects.get(wallet_id="WAL-231770000001").balance, Decimal("9900.00"))

    def test_09_failure_marks_failed(self):
        ref = self.pay().data["transaction"]["transaction_id"]
        r = self.simulate(ref, "FAILED")
        self.assertEqual(r.data["transaction"]["status"], "FAILED")
        self.assertFalse(LedgerEntry.objects.exists())
        self.assertEqual(Wallet.objects.get(wallet_id="WAL-231770000001").balance, Decimal("10000.00"))

    def test_duplicate_processing_prevented(self):
        ref = self.pay().data["transaction"]["transaction_id"]
        self.assertEqual(self.simulate(ref, "SUCCESS").status_code, 200)
        self.assertEqual(self.simulate(ref, "SUCCESS").status_code, 409)
        self.assertEqual(self.simulate(ref, "FAILED").status_code, 409)
        self.assertEqual(LedgerEntry.objects.count(), 2)
        self.assertEqual(self.market_stall().payable_balance, Decimal("100.00"))

    def test_10_merchant_sees_incoming_payment(self):
        ref = self.pay(amount="250", category="WATER").data["transaction"]["transaction_id"]
        self.as_merchant()
        rows = self.client.get("/api/merchant/transactions/").data
        self.assertEqual(rows[0]["transaction_id"], ref)
        self.assertEqual(rows[0]["category"], "Water")
        self.assertIn("*", rows[0]["customer_mobile"])  # masked for merchants

    def test_11_success_increases_payable(self):
        ref = self.pay(amount="100").data["transaction"]["transaction_id"]
        self.as_merchant()
        self.assertEqual(self.client.get("/api/merchant/dashboard/").data["settlement"]["payable_balance"], "0.00")
        self.simulate(ref, "SUCCESS")
        self.as_merchant()
        self.assertEqual(self.client.get("/api/merchant/dashboard/").data["settlement"]["payable_balance"], "100.00")

    def test_12_failure_does_not_increase_payable(self):
        ref = self.pay(amount="100").data["transaction"]["transaction_id"]
        self.simulate(ref, "FAILED")
        self.assertEqual(self.market_stall().payable_balance, Decimal("0.00"))

    # -------------------------------------------------- 13-14 settlement
    def test_13_14_settlement_and_duplicate(self):
        ok = self.pay(amount="100").data["transaction"]["transaction_id"]
        failed = self.pay(amount="50").data["transaction"]["transaction_id"]
        pending = self.pay(amount="25").data["transaction"]["transaction_id"]
        self.simulate(ok, "SUCCESS")
        self.simulate(failed, "FAILED")
        r = self.client.post("/api/admin/settlements/", {}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        batch = r.data["batches"][0]
        self.assertEqual(batch["status"], "SETTLEMENT_SIMULATED_ONLY")
        self.assertEqual(batch["total_amount"], "100.00")
        self.assertEqual([t["transaction_id"] for t in batch["transactions"]], [ok])
        self.assertFalse(SettlementItem.objects.filter(transaction__txn_ref__in=[failed, pending]).exists())
        # 14 - duplicate attempt
        r2 = self.client.post("/api/admin/settlements/", {}, format="json")
        self.assertEqual(r2.status_code, 409)
        self.assertEqual(SettlementItem.objects.count(), 1)
        # merchant can see the batch
        self.as_merchant()
        s = self.client.get("/api/merchant/settlements/").data
        self.assertEqual(s["batches"][0]["batch_ref"], batch["batch_ref"])

    # -------------------------------------------------- 15 reconciliation
    def test_15_reconciliation_matched(self):
        ref = self.pay(amount="100").data["transaction"]["transaction_id"]
        self.simulate(ref, "SUCCESS")
        self.client.post("/api/admin/settlements/", {}, format="json")
        r = self.client.post("/api/admin/reconciliation/")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["overall_status"], "MATCHED", r.data["issues"])
        self.assertEqual(r.data["ledger_status"], "BALANCED")
        self.assertEqual(r.data["settlement_status"], "SIMULATED_ONLY")

    def test_reconciliation_detects_mismatch(self):
        ref = self.pay(amount="100").data["transaction"]["transaction_id"]
        self.simulate(ref, "SUCCESS")
        LedgerEntry.objects.filter(account_type="MERCHANT_PAYABLE").update(credit=Decimal("90.00"))
        r = self.client.post("/api/admin/reconciliation/")
        self.assertEqual(r.data["overall_status"], "MISMATCH")
        self.assertEqual(r.data["ledger_status"], "UNBALANCED")
        self.assertTrue(r.data["issues"])

    # -------------------------------------------------- 16-17 access control
    def test_16_customer_cannot_access_admin(self):
        self.as_customer()
        for url in ["/api/admin/dashboard/", "/api/admin/transactions/", "/api/merchant/dashboard/"]:
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_17_merchant_cannot_access_admin(self):
        self.as_merchant()
        self.assertEqual(self.client.get("/api/admin/dashboard/").status_code, 403)
        self.assertEqual(self.client.post("/api/admin/settlements/", {}, format="json").status_code, 403)
        self.assertEqual(self.client.get("/api/customer/dashboard/").status_code, 403)

    def test_unauthenticated_and_bad_token(self):
        self.assertEqual(self.client.get("/api/customer/dashboard/").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer not-a-token")
        self.assertEqual(self.client.get("/api/customer/dashboard/").status_code, 401)

    def test_customer_cannot_see_other_customers_transaction(self):
        ref = self.pay().data["transaction"]["transaction_id"]
        self.auth("+231770000002", "1234")
        self.assertEqual(self.client.get(f"/api/customer/transactions/{ref}/").status_code, 404)
        self.assertEqual(self.client.get("/api/customer/transactions/").data, [])

    def test_merchant_only_sees_own_payments(self):
        other = Merchant.objects.get(merchant_code="mer_demo_002")
        self.pay(merchant=other)
        self.as_merchant()
        self.assertEqual(self.client.get("/api/merchant/transactions/").data, [])
