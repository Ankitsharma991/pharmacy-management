"""Small factory helpers shared by the test suites."""
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import Role, User
from apps.branches.models import Branch
from apps.inventory.models import MedicineBatch
from apps.medicines.models import Category, Medicine

TEST_PASSWORD = "Str0ng-test-pass!"


def make_branch(code, name=None, **extra):
    return Branch.objects.create(
        code=code,
        name=name or f"Branch {code}",
        address="1 Main Street",
        contact_number="9800000000",
        **extra,
    )


def make_user(username, role, branch=None, **extra):
    return User.objects.create_user(
        username=username, password=TEST_PASSWORD, role=role, branch=branch, **extra
    )


def make_medicine(name="Paracetamol 500mg", price="10.00", category=None, **extra):
    if category is None:
        category, _ = Category.objects.get_or_create(name="Analgesic")
    return Medicine.objects.create(
        name=name, category=category, selling_price=Decimal(price), **extra
    )


def make_batch(branch, medicine, quantity, batch_number="B001", days_to_expiry=365, **extra):
    return MedicineBatch.objects.create(
        branch=branch,
        medicine=medicine,
        batch_number=batch_number,
        expiry_date=timezone.localdate() + timedelta(days=days_to_expiry),
        quantity=quantity,
        **extra,
    )


class PharmacyAPITestCase(APITestCase):
    """Two branches with an admin and a staff member each, plus a super admin."""

    @classmethod
    def setUpTestData(cls):
        cls.branch_a = make_branch("BRA")
        cls.branch_b = make_branch("BRB")
        cls.super_admin = make_user("super", Role.SUPER_ADMIN)
        cls.admin_a = make_user("admin_a", Role.BRANCH_ADMIN, cls.branch_a)
        cls.staff_a = make_user("staff_a", Role.STAFF, cls.branch_a)
        cls.admin_b = make_user("admin_b", Role.BRANCH_ADMIN, cls.branch_b)
        cls.staff_b = make_user("staff_b", Role.STAFF, cls.branch_b)

    def login(self, user):
        self.client.force_authenticate(user)
