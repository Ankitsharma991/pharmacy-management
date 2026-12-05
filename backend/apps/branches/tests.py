from django.urls import reverse

from apps.branches.models import Branch
from apps.testing import PharmacyAPITestCase


class BranchTests(PharmacyAPITestCase):
    payload = {
        "name": "Lakeside",
        "code": "lks",
        "address": "Lakeside Road",
        "contact_number": "061-555000",
    }

    def test_super_admin_creates_branch(self):
        self.login(self.super_admin)
        response = self.client.post(reverse("branch-list"), self.payload)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["code"], "LKS")
        self.assertTrue(response.data["is_active"])

    def test_branch_code_must_be_unique(self):
        self.login(self.super_admin)
        response = self.client.post(reverse("branch-list"), {**self.payload, "code": "bra"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("code", response.data)

    def test_super_admin_updates_and_deactivates_branch(self):
        self.login(self.super_admin)
        url = reverse("branch-detail", args=[self.branch_b.pk])
        response = self.client.patch(url, {"contact_number": "111", "is_active": False})
        self.assertEqual(response.status_code, 200)
        self.branch_b.refresh_from_db()
        self.assertEqual(self.branch_b.contact_number, "111")
        self.assertFalse(self.branch_b.is_active)

    def test_super_admin_lists_all_branches(self):
        self.login(self.super_admin)
        response = self.client.get(reverse("branch-list"))
        self.assertEqual(response.data["count"], Branch.objects.count())

    def test_branch_users_only_see_their_branch(self):
        for user in (self.admin_a, self.staff_a):
            self.login(user)
            response = self.client.get(reverse("branch-list"))
            self.assertEqual([b["id"] for b in response.data["results"]], [self.branch_a.pk])

            response = self.client.get(reverse("branch-detail", args=[self.branch_b.pk]))
            self.assertEqual(response.status_code, 404)

    def test_non_super_admins_cannot_create_or_edit_branches(self):
        for user in (self.admin_a, self.staff_a):
            self.login(user)
            self.assertEqual(self.client.post(reverse("branch-list"), self.payload).status_code, 403)
            response = self.client.patch(
                reverse("branch-detail", args=[self.branch_a.pk]), {"name": "Renamed"}
            )
            self.assertEqual(response.status_code, 403)

    def test_branches_cannot_be_deleted(self):
        self.login(self.super_admin)
        response = self.client.delete(reverse("branch-detail", args=[self.branch_b.pk]))
        self.assertEqual(response.status_code, 405)
