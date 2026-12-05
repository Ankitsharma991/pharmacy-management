from decimal import Decimal

from django.urls import reverse

from apps.medicines.models import Category, Medicine
from apps.testing import PharmacyAPITestCase, make_batch, make_medicine


class MedicineTests(PharmacyAPITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.analgesic = Category.objects.create(name="Analgesic")
        cls.antibiotic = Category.objects.create(name="Antibiotic")
        cls.paracetamol = make_medicine("Paracetamol 500mg", category=cls.analgesic)
        cls.amoxicillin = make_medicine("Amoxicillin 250mg", "45.00", category=cls.antibiotic)
        cls.old_drug = make_medicine("Discontinued", category=cls.analgesic, is_active=False)

    def payload(self, **overrides):
        data = {
            "name": "Ibuprofen 400mg",
            "generic_name": "Ibuprofen",
            "category": self.analgesic.pk,
            "manufacturer": "Acme Pharma",
            "selling_price": "12.50",
        }
        data.update(overrides)
        return data

    def test_admin_creates_medicine(self):
        self.login(self.admin_a)
        response = self.client.post(reverse("medicine-list"), self.payload())
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["category_name"], "Analgesic")
        self.assertEqual(Medicine.objects.get(name="Ibuprofen 400mg").selling_price, Decimal("12.50"))

    def test_optional_fields_can_be_omitted(self):
        self.login(self.admin_a)
        response = self.client.post(
            reverse("medicine-list"),
            {"name": "Ibuprofen 200mg", "category": self.analgesic.pk, "selling_price": "5.00"},
        )
        self.assertEqual(response.status_code, 201, response.data)

    def test_staff_can_read_but_not_write(self):
        self.login(self.staff_a)
        self.assertEqual(self.client.get(reverse("medicine-list")).status_code, 200)
        self.assertEqual(self.client.post(reverse("medicine-list"), self.payload()).status_code, 403)
        url = reverse("medicine-detail", args=[self.paracetamol.pk])
        self.assertEqual(self.client.patch(url, {"selling_price": "1.00"}).status_code, 403)
        self.assertEqual(self.client.delete(url).status_code, 403)

    def test_validation_errors(self):
        self.login(self.admin_a)
        cases = [
            self.payload(selling_price="-1"),
            self.payload(selling_price="0"),
            self.payload(category=9999),
            self.payload(name=""),
            {"name": "No price", "category": self.analgesic.pk},
        ]
        for data in cases:
            response = self.client.post(reverse("medicine-list"), data)
            self.assertEqual(response.status_code, 400, data)

    def test_duplicate_medicine_for_same_manufacturer_rejected(self):
        self.login(self.admin_a)
        self.client.post(reverse("medicine-list"), self.payload())
        response = self.client.post(reverse("medicine-list"), self.payload())
        self.assertEqual(response.status_code, 400)

    def test_update_medicine(self):
        self.login(self.admin_a)
        url = reverse("medicine-detail", args=[self.paracetamol.pk])
        response = self.client.patch(url, {"selling_price": "11.25", "description": "Fever"})
        self.assertEqual(response.status_code, 200)
        self.paracetamol.refresh_from_db()
        self.assertEqual(self.paracetamol.selling_price, Decimal("11.25"))

    def test_search_and_filter(self):
        self.login(self.staff_a)
        url = reverse("medicine-list")

        names = [m["name"] for m in self.client.get(url, {"search": "amoxi"}).data["results"]]
        self.assertEqual(names, ["Amoxicillin 250mg"])

        results = self.client.get(url, {"category": self.analgesic.pk}).data["results"]
        self.assertEqual({m["name"] for m in results}, {"Paracetamol 500mg", "Discontinued"})

        results = self.client.get(url, {"category": self.analgesic.pk, "is_active": "true"}).data["results"]
        self.assertEqual([m["name"] for m in results], ["Paracetamol 500mg"])

    def test_delete_without_history_removes_medicine(self):
        self.login(self.admin_a)
        response = self.client.delete(reverse("medicine-detail", args=[self.amoxicillin.pk]))
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Medicine.objects.filter(pk=self.amoxicillin.pk).exists())

    def test_delete_with_stock_history_deactivates(self):
        make_batch(self.branch_a, self.paracetamol, 10)
        self.login(self.admin_a)
        response = self.client.delete(reverse("medicine-detail", args=[self.paracetamol.pk]))
        self.assertEqual(response.status_code, 200)
        self.paracetamol.refresh_from_db()
        self.assertFalse(self.paracetamol.is_active)

    def test_admin_manages_categories(self):
        self.login(self.admin_a)
        response = self.client.post(reverse("category-list"), {"name": "Antacid"})
        self.assertEqual(response.status_code, 201)

        self.login(self.staff_a)
        self.assertEqual(self.client.post(reverse("category-list"), {"name": "X"}).status_code, 403)
        names = [c["name"] for c in self.client.get(reverse("category-list")).data]
        self.assertIn("Antacid", names)
