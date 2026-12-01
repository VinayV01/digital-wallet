"""Create the demo users, wallets, merchants and the two payment categories.

    python manage.py seed_demo          # safe to run many times
    python manage.py seed_demo --reset  # also wipe all transactions and restore balances
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from wallet.models import (
    Customer,
    LedgerEntry,
    Merchant,
    PaymentCategory,
    ReconciliationRun,
    Role,
    SettlementBatch,
    SettlementItem,
    Transaction,
    User,
    Wallet,
)

CATEGORIES = [("FOOD", "Food"), ("WATER", "Water")]

CUSTOMERS = [
    # mobile (login id), PIN, name, email, wallet id, opening balance
    ("+231770000001", "1234", "Demo Customer", "demo.customer@example.com", "WAL-231770000001", "10000.00"),
    ("+231770000002", "1234", "Second Customer", "second.customer@example.com", "WAL-231770000002", "5000.00"),
]

MERCHANTS = [
    # merchant id (login id), PIN, business name, location
    ("mer_demo_001", "1234", "Market Stall", "Waterside Market, Monrovia"),
    ("mer_demo_002", "1234", "Fresh Water Kiosk", "Broad Street, Monrovia"),
    ("mer_demo_003", "1234", "Corner Food Shop", "Sinkor, Monrovia"),
]

ADMIN = ("admin", "admin123")


class Command(BaseCommand):
    help = "Seed demo accounts for the Digital Wallet & Settlement Simulator."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete all transactions and reset balances.")

    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["reset"]:
            ReconciliationRun.objects.all().delete()
            SettlementItem.objects.all().delete()
            SettlementBatch.objects.all().delete()
            LedgerEntry.objects.all().delete()
            Transaction.objects.all().delete()
            Merchant.objects.update(payable_balance=Decimal("0"))
            self.stdout.write(self.style.WARNING("All transactions, ledger, settlements removed."))

        for code, name in CATEGORIES:
            PaymentCategory.objects.update_or_create(code=code, defaults={"name": name, "is_active": True})
        # exactly two categories
        PaymentCategory.objects.exclude(code__in=[c for c, _ in CATEGORIES]).update(is_active=False)

        for mobile, pin, name, email, wallet_id, balance in CUSTOMERS:
            user = self._user(mobile, pin, Role.CUSTOMER, first_name=name)
            customer, _ = Customer.objects.update_or_create(
                user=user, defaults={"full_name": name, "mobile": mobile, "email": email}
            )
            wallet, created = Wallet.objects.get_or_create(
                customer=customer, defaults={"wallet_id": wallet_id, "balance": Decimal(balance)}
            )
            if opts["reset"] and not created:
                wallet.balance = Decimal(balance)
                wallet.save(update_fields=["balance"])

        for code, pin, name, location in MERCHANTS:
            user = self._user(code, pin, Role.MERCHANT, first_name=name)
            Merchant.objects.update_or_create(
                user=user, defaults={"merchant_code": code, "business_name": name, "location": location}
            )

        admin = self._user(ADMIN[0], ADMIN[1], Role.ADMIN, first_name="Operations", last_name="Admin")
        admin.is_staff = True
        admin.is_superuser = True
        admin.save()

        self.stdout.write(self.style.SUCCESS("Demo data ready:"))
        self.stdout.write("  Customer  +231770000001 / 1234  -> /customer/dashboard")
        self.stdout.write("  Merchant  mer_demo_001  / 1234  -> /merchant/dashboard")
        self.stdout.write("  Admin     admin         / admin123 -> /admin/dashboard")

    @staticmethod
    def _user(username, password, role, **extra):
        user, _ = User.objects.get_or_create(username=username, defaults={"role": role, **extra})
        user.role = role
        user.is_active = True
        user.set_password(password)  # stored as a PBKDF2 hash, never plain text
        user.save()
        return user
