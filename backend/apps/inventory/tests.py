from datetime import timedelta

from django.db import IntegrityError, transaction
from django.urls import reverse
from django.utils import timezone

from apps.inventory.models import MedicineBatch, StockMovement
from apps.testing import PharmacyAPITestCase, make_batch, make_medicine


class StockInTests(PharmacyAPITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.medicine = make_medicine()
        cls.expiry = timezone.localdate() + timedelta(days=200)

    def payload(self, **overrides):
        data = {
            "medicine": self.medicine.pk,
            "batch_number": "pcm-001",
            "expiry_date": self.expiry.isoformat(),
            "quantity": 50,
            "purchase_price": "6.00",
        }
        data.update(overrides)
        return data

    def test_stock_in_creates_batch_and_movement(self):
        self.login(self.admin_a)
        response = self.client.post(reverse("inventory-stock-in"), self.payload())
        self.assertEqual(response.status_code, 201, response.data)

        batch = MedicineBatch.objects.get()
        self.assertEqual(batch.branch, self.branch_a)
        self.assertEqual(batch.batch_number, "PCM-001")
        self.assertEqual(batch.quantity, 50)

        movement = StockMovement.objects.get()
        self.assertEqual(movement.movement_type, StockMovement.MovementType.IN)
        self.assertEqual((movement.previous_quantity, movement.quantity, movement.new_quantity), (0, 50, 50))
        self.assertEqual(movement.performed_by, self.admin_a)

    def test_stock_in_to_existing_batch_adds_quantity(self):
        self.login(self.admin_a)
        self.client.post(reverse("inventory-stock-in"), self.payload(quantity=10))
        self.client.post(reverse("inventory-stock-in"), self.payload(quantity=5))

        self.assertEqual(MedicineBatch.objects.get().quantity, 15)
        self.assertEqual(StockMovement.objects.count(), 2)

    def test_existing_batch_with_different_expiry_rejected(self):
        self.login(self.admin_a)
        self.client.post(reverse("inventory-stock-in"), self.payload())
        other_expiry = (self.expiry + timedelta(days=30)).isoformat()
        response = self.client.post(reverse("inventory-stock-in"), self.payload(expiry_date=other_expiry))
        self.assertEqual(response.status_code, 400)
        self.assertEqual(MedicineBatch.objects.get().quantity, 50)

    def test_expired_or_invalid_stock_rejected(self):
        self.login(self.admin_a)
        today = timezone.localdate()
        for data in [
            self.payload(expiry_date=today.isoformat()),
            self.payload(expiry_date=(today - timedelta(days=1)).isoformat()),
            self.payload(quantity=0),
            self.payload(quantity=-5),
            self.payload(selling_price="0"),
            self.payload(purchase_price="-1"),
        ]:
            response = self.client.post(reverse("inventory-stock-in"), data)
            self.assertEqual(response.status_code, 400, data)
        self.assertFalse(MedicineBatch.objects.exists())

    def test_batch_without_price_override_sells_at_medicine_price(self):
        self.login(self.admin_a)
        self.client.post(reverse("inventory-stock-in"), self.payload())
        batch = MedicineBatch.objects.get()
        self.assertIsNone(batch.selling_price)
        self.assertEqual(batch.unit_price, self.medicine.selling_price)

    def test_database_rejects_zero_selling_price(self):
        batch = make_batch(self.branch_a, self.medicine, quantity=5)
        batch.selling_price = 0
        with self.assertRaises(IntegrityError), transaction.atomic():
            batch.save()

    def test_inactive_medicine_cannot_be_stocked(self):
        self.medicine.is_active = False
        self.medicine.save()
        self.login(self.admin_a)
        response = self.client.post(reverse("inventory-stock-in"), self.payload())
        self.assertEqual(response.status_code, 400)

    def test_staff_cannot_stock_in(self):
        self.login(self.staff_a)
        response = self.client.post(reverse("inventory-stock-in"), self.payload())
        self.assertEqual(response.status_code, 403)

    def test_branch_admin_cannot_stock_other_branch(self):
        self.login(self.admin_a)
        response = self.client.post(
            reverse("inventory-stock-in"), self.payload(branch=self.branch_b.pk)
        )
        self.assertEqual(response.status_code, 403)
        self.assertFalse(MedicineBatch.objects.exists())

    def test_super_admin_must_choose_branch(self):
        self.login(self.super_admin)
        response = self.client.post(reverse("inventory-stock-in"), self.payload())
        self.assertEqual(response.status_code, 400)

        response = self.client.post(reverse("inventory-stock-in"), self.payload(branch=self.branch_b.pk))
        self.assertEqual(response.status_code, 201)
        self.assertEqual(MedicineBatch.objects.get().branch, self.branch_b)

    def test_cannot_stock_inactive_branch(self):
        self.branch_b.is_active = False
        self.branch_b.save()
        self.login(self.super_admin)
        response = self.client.post(reverse("inventory-stock-in"), self.payload(branch=self.branch_b.pk))
        self.assertEqual(response.status_code, 400)


class StockAdjustmentTests(PharmacyAPITestCase):
    def setUp(self):
        self.batch = make_batch(self.branch_a, make_medicine(), 10)

    def test_adjustment_updates_quantity_and_records_movement(self):
        self.login(self.admin_a)
        response = self.client.post(
            reverse("inventory-adjustments"),
            {"batch": self.batch.pk, "quantity_change": -3, "remarks": "Damaged strip"},
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["quantity"], 7)

        movement = StockMovement.objects.get()
        self.assertEqual(movement.movement_type, StockMovement.MovementType.ADJUSTMENT)
        self.assertEqual((movement.previous_quantity, movement.quantity, movement.new_quantity), (10, -3, 7))
        self.assertEqual(movement.remarks, "Damaged strip")

    def test_adjustment_cannot_make_stock_negative(self):
        self.login(self.admin_a)
        response = self.client.post(
            reverse("inventory-adjustments"),
            {"batch": self.batch.pk, "quantity_change": -11, "remarks": "Count"},
        )
        self.assertEqual(response.status_code, 400)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.quantity, 10)
        self.assertFalse(StockMovement.objects.exists())

    def test_adjustment_requires_reason_and_non_zero_change(self):
        self.login(self.admin_a)
        url = reverse("inventory-adjustments")
        self.assertEqual(self.client.post(url, {"batch": self.batch.pk, "quantity_change": -1}).status_code, 400)
        self.assertEqual(
            self.client.post(url, {"batch": self.batch.pk, "quantity_change": 0, "remarks": "x"}).status_code,
            400,
        )

    def test_staff_cannot_adjust(self):
        self.login(self.staff_a)
        response = self.client.post(
            reverse("inventory-adjustments"),
            {"batch": self.batch.pk, "quantity_change": 5, "remarks": "Found more"},
        )
        self.assertEqual(response.status_code, 403)

    def test_other_branch_admin_cannot_adjust(self):
        self.login(self.admin_b)
        response = self.client.post(
            reverse("inventory-adjustments"),
            {"batch": self.batch.pk, "quantity_change": -1, "remarks": "Sneaky"},
        )
        self.assertEqual(response.status_code, 403)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.quantity, 10)

    def test_database_rejects_negative_quantity(self):
        self.batch.quantity = -1
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.batch.save()


class InventoryVisibilityTests(PharmacyAPITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        medicine = make_medicine()
        cls.batch_a = make_batch(cls.branch_a, medicine, 10, "A1")
        cls.expired_a = make_batch(cls.branch_a, medicine, 4, "A0", days_to_expiry=-5)
        cls.batch_b = make_batch(cls.branch_b, medicine, 20, "B1")

    def test_branch_users_only_see_own_inventory(self):
        self.login(self.staff_a)
        response = self.client.get(reverse("inventory-list"))
        self.assertEqual({b["id"] for b in response.data["results"]}, {self.batch_a.pk, self.expired_a.pk})

        response = self.client.get(reverse("inventory-detail", args=[self.batch_b.pk]))
        self.assertEqual(response.status_code, 404)

    def test_branch_filter_cannot_escape_scope(self):
        self.login(self.staff_a)
        response = self.client.get(reverse("inventory-list"), {"branch": self.branch_b.pk})
        self.assertEqual(response.data["count"], 0)

    def test_super_admin_sees_all_and_filters_by_branch(self):
        self.login(self.super_admin)
        self.assertEqual(self.client.get(reverse("inventory-list")).data["count"], 3)
        response = self.client.get(reverse("inventory-list"), {"branch": self.branch_b.pk})
        self.assertEqual([b["id"] for b in response.data["results"]], [self.batch_b.pk])

    def test_expired_filter(self):
        self.login(self.admin_a)
        response = self.client.get(reverse("inventory-list"), {"expired": "true"})
        self.assertEqual([b["id"] for b in response.data["results"]], [self.expired_a.pk])
        self.assertTrue(response.data["results"][0]["is_expired"])

    def test_movements_are_branch_scoped_and_read_only(self):
        self.login(self.super_admin)
        for branch in (self.branch_a, self.branch_b):
            self.client.post(
                reverse("inventory-stock-in"),
                {
                    "branch": branch.pk,
                    "medicine": self.batch_a.medicine_id,
                    "batch_number": "NEW",
                    "expiry_date": (timezone.localdate() + timedelta(days=90)).isoformat(),
                    "quantity": 5,
                },
            )

        self.login(self.admin_b)
        response = self.client.get(reverse("stock-movement-list"))
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["branch"], self.branch_b.pk)

        movement_id = response.data["results"][0]["id"]
        response = self.client.delete(reverse("stock-movement-detail", args=[movement_id]))
        self.assertEqual(response.status_code, 405)
