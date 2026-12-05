from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.urls import reverse
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.inventory.models import MedicineBatch, StockMovement
from apps.inventory.services import apply_stock_change
from apps.sales import services
from apps.sales.models import Sale, SaleItem
from apps.testing import PharmacyAPITestCase, make_batch, make_medicine


class SaleTestCase(PharmacyAPITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.paracetamol = make_medicine("Paracetamol", "10.00")
        cls.cetirizine = make_medicine("Cetirizine", "4.50")

    def sell(self, items, **extra):
        return self.client.post(reverse("sale-list"), {"items": items, **extra}, format="json")

    def quantity(self, batch):
        batch.refresh_from_db()
        return batch.quantity


class CreateSaleTests(SaleTestCase):
    def setUp(self):
        self.para_batch = make_batch(self.branch_a, self.paracetamol, 20, "P1")
        self.cet_batch = make_batch(self.branch_a, self.cetirizine, 10, "C1")

    def test_sale_with_multiple_items(self):
        self.login(self.staff_a)
        response = self.sell(
            [
                {"medicine": self.paracetamol.pk, "quantity": 3},
                {"medicine": self.cetirizine.pk, "quantity": 2},
            ],
            discount="5.00",
            customer_name="Walk-in",
        )
        self.assertEqual(response.status_code, 201, response.data)

        # 3 x 10.00 + 2 x 4.50 = 39.00, minus 5.00 discount
        self.assertEqual(response.data["subtotal"], "39.00")
        self.assertEqual(response.data["discount"], "5.00")
        self.assertEqual(response.data["total_amount"], "34.00")
        self.assertEqual(len(response.data["items"]), 2)
        self.assertEqual(response.data["branch"], self.branch_a.pk)

        self.assertEqual(self.quantity(self.para_batch), 17)
        self.assertEqual(self.quantity(self.cet_batch), 8)

        sale = Sale.objects.get()
        movements = StockMovement.objects.filter(sale=sale)
        self.assertEqual(movements.count(), 2)
        self.assertTrue(all(m.movement_type == "OUT" and m.quantity < 0 for m in movements))

    def test_client_totals_are_ignored(self):
        self.login(self.staff_a)
        response = self.sell(
            [{"medicine": self.paracetamol.pk, "quantity": 2}],
            subtotal="1.00",
            total_amount="1.00",
        )
        self.assertEqual(response.data["total_amount"], "20.00")

    def test_same_medicine_twice_is_merged(self):
        self.login(self.staff_a)
        response = self.sell(
            [
                {"medicine": self.paracetamol.pk, "quantity": 2},
                {"medicine": self.paracetamol.pk, "quantity": 3},
            ]
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.quantity(self.para_batch), 15)

    def test_batch_price_overrides_medicine_price(self):
        self.para_batch.selling_price = Decimal("12.00")
        self.para_batch.save()
        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 2}])
        self.assertEqual(response.data["items"][0]["unit_price"], "12.00")
        self.assertEqual(response.data["total_amount"], "24.00")

    def test_invoice_keeps_price_after_medicine_price_change(self):
        self.login(self.staff_a)
        sale_id = self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}]).data["id"]

        self.paracetamol.selling_price = Decimal("99.00")
        self.paracetamol.save()

        response = self.client.get(reverse("sale-detail", args=[sale_id]))
        self.assertEqual(response.data["items"][0]["unit_price"], "10.00")
        self.assertEqual(response.data["total_amount"], "10.00")

    def test_insufficient_stock_rejected(self):
        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 21}])
        self.assertEqual(response.status_code, 400)
        self.assertIn("Insufficient stock", str(response.data))
        self.assertEqual(self.quantity(self.para_batch), 20)

    def test_failed_item_rolls_back_whole_sale(self):
        self.login(self.staff_a)
        response = self.sell(
            [
                {"medicine": self.paracetamol.pk, "quantity": 5},
                {"medicine": self.cetirizine.pk, "quantity": 50},
            ]
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.quantity(self.para_batch), 20)
        self.assertEqual(self.quantity(self.cet_batch), 10)
        self.assertFalse(Sale.objects.exists())
        self.assertFalse(StockMovement.objects.exists())

    def test_discount_cannot_exceed_subtotal(self):
        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}], discount="10.01")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.quantity(self.para_batch), 20)

    def test_invalid_payloads(self):
        self.login(self.staff_a)
        for items in (
            [],
            [{"medicine": self.paracetamol.pk, "quantity": 0}],
            [{"medicine": self.paracetamol.pk, "quantity": -2}],
            [{"medicine": 9999, "quantity": 1}],
            [{"quantity": 1}],
        ):
            self.assertEqual(self.sell(items).status_code, 400, items)

    def test_inactive_medicine_cannot_be_sold(self):
        self.paracetamol.is_active = False
        self.paracetamol.save()
        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}])
        self.assertEqual(response.status_code, 400)

    def test_cannot_sell_other_branch_stock(self):
        self.login(self.staff_b)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}])
        self.assertEqual(response.status_code, 400)

        response = self.sell(
            [{"medicine": self.paracetamol.pk, "quantity": 1}], branch=self.branch_a.pk
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.quantity(self.para_batch), 20)

    def test_super_admin_must_pick_branch(self):
        self.login(self.super_admin)
        self.assertEqual(self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}]).status_code, 400)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}], branch=self.branch_a.pk)
        self.assertEqual(response.status_code, 201)


class FefoAndExpiryTests(SaleTestCase):
    def test_earliest_expiry_is_sold_first_and_split_across_batches(self):
        later = make_batch(self.branch_a, self.paracetamol, 10, "LATE", days_to_expiry=300)
        sooner = make_batch(self.branch_a, self.paracetamol, 4, "SOON", days_to_expiry=30)

        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 6}])
        self.assertEqual(response.status_code, 201)

        self.assertEqual(self.quantity(sooner), 0)
        self.assertEqual(self.quantity(later), 8)
        items = [(i["batch_number"], i["quantity"]) for i in response.data["items"]]
        self.assertEqual(items, [("SOON", 4), ("LATE", 2)])
        self.assertEqual(response.data["total_amount"], "60.00")

    def test_expired_batches_are_skipped(self):
        expired = make_batch(self.branch_a, self.paracetamol, 50, "OLD", days_to_expiry=-1)
        expires_today = make_batch(self.branch_a, self.paracetamol, 50, "TODAY", days_to_expiry=0)
        valid = make_batch(self.branch_a, self.paracetamol, 5, "OK", days_to_expiry=60)

        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 5}])
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.quantity(valid), 0)
        self.assertEqual(self.quantity(expired), 50)
        self.assertEqual(self.quantity(expires_today), 50)

    def test_only_expired_stock_is_rejected(self):
        make_batch(self.branch_a, self.paracetamol, 50, "OLD", days_to_expiry=-10)
        self.login(self.staff_a)
        response = self.sell([{"medicine": self.paracetamol.pk, "quantity": 1}])
        self.assertEqual(response.status_code, 400)
        self.assertIn("available 0", str(response.data))


class SaleIntegrityTests(SaleTestCase):
    def test_failure_mid_deduction_leaves_nothing_behind(self):
        """If the second stock deduction blows up, the first one must be undone too."""
        batch_1 = make_batch(self.branch_a, self.paracetamol, 10, "P1")
        batch_2 = make_batch(self.branch_a, self.cetirizine, 10, "C1")
        calls = []

        def fail_on_second_call(*args, **kwargs):
            calls.append(1)
            if len(calls) == 2:
                raise RuntimeError("database hiccup")
            return apply_stock_change(*args, **kwargs)

        items = [
            {"medicine": self.paracetamol, "quantity": 2},
            {"medicine": self.cetirizine, "quantity": 2},
        ]
        with mock.patch("apps.sales.services.apply_stock_change", side_effect=fail_on_second_call):
            with self.assertRaises(RuntimeError):
                services.create_sale(user=self.staff_a, branch=self.branch_a, items=items)

        self.assertEqual(self.quantity(batch_1), 10)
        self.assertEqual(self.quantity(batch_2), 10)
        self.assertFalse(Sale.objects.exists())
        self.assertFalse(SaleItem.objects.exists())
        self.assertFalse(StockMovement.objects.exists())

    def test_retry_with_same_idempotency_key_does_not_bill_twice(self):
        batch = make_batch(self.branch_a, self.paracetamol, 10)
        self.login(self.staff_a)
        payload = {"items": [{"medicine": self.paracetamol.pk, "quantity": 3}]}

        first = self.client.post(reverse("sale-list"), payload, format="json", HTTP_IDEMPOTENCY_KEY="abc-123")
        second = self.client.post(reverse("sale-list"), payload, format="json", HTTP_IDEMPOTENCY_KEY="abc-123")

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.data["invoice_number"], second.data["invoice_number"])
        self.assertEqual(Sale.objects.count(), 1)
        self.assertEqual(self.quantity(batch), 7)

    def test_different_idempotency_keys_create_separate_sales(self):
        batch = make_batch(self.branch_a, self.paracetamol, 10)
        self.login(self.staff_a)
        payload = {"items": [{"medicine": self.paracetamol.pk, "quantity": 3}]}
        self.client.post(reverse("sale-list"), payload, format="json", HTTP_IDEMPOTENCY_KEY="k1")
        self.client.post(reverse("sale-list"), payload, format="json", HTTP_IDEMPOTENCY_KEY="k2")
        self.assertEqual(Sale.objects.count(), 2)
        self.assertEqual(self.quantity(batch), 4)

    def test_rejected_sale_does_not_consume_idempotency_key(self):
        make_batch(self.branch_a, self.paracetamol, 2)
        with self.assertRaises(ValidationError):
            services.create_sale(
                user=self.staff_a,
                branch=self.branch_a,
                items=[{"medicine": self.paracetamol, "quantity": 5}],
                idempotency_key="retry-me",
            )
        self.assertFalse(Sale.objects.filter(idempotency_key="retry-me").exists())


class SaleVisibilityTests(SaleTestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        make_batch(cls.branch_a, cls.paracetamol, 100, "A")
        make_batch(cls.branch_b, cls.paracetamol, 100, "B")
        items = [{"medicine": cls.paracetamol, "quantity": 1}]
        cls.sale_a, _ = services.create_sale(user=cls.staff_a, branch=cls.branch_a, items=items)
        cls.sale_b, _ = services.create_sale(user=cls.staff_b, branch=cls.branch_b, items=items)

    def test_branch_users_only_see_own_sales(self):
        for user in (self.admin_a, self.staff_a):
            self.login(user)
            response = self.client.get(reverse("sale-list"))
            self.assertEqual([s["id"] for s in response.data["results"]], [self.sale_a.pk])
            self.assertEqual(
                self.client.get(reverse("sale-detail", args=[self.sale_b.pk])).status_code, 404
            )

    def test_super_admin_filters_by_branch(self):
        self.login(self.super_admin)
        self.assertEqual(self.client.get(reverse("sale-list")).data["count"], 2)
        response = self.client.get(reverse("sale-list"), {"branch": self.branch_b.pk})
        self.assertEqual([s["id"] for s in response.data["results"]], [self.sale_b.pk])

    def test_date_filter(self):
        Sale.objects.filter(pk=self.sale_a.pk).update(created_at=timezone.now() - timedelta(days=10))
        self.login(self.super_admin)
        today = timezone.localdate().isoformat()
        response = self.client.get(reverse("sale-list"), {"date_from": today})
        self.assertEqual([s["id"] for s in response.data["results"]], [self.sale_b.pk])

    def test_sales_cannot_be_edited_or_deleted(self):
        self.login(self.super_admin)
        url = reverse("sale-detail", args=[self.sale_a.pk])
        self.assertEqual(self.client.patch(url, {"discount": "1"}, format="json").status_code, 405)
        self.assertEqual(self.client.delete(url).status_code, 405)
