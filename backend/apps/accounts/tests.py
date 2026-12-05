from django.db import IntegrityError
from django.urls import reverse

from apps.accounts.models import Role, User
from apps.testing import TEST_PASSWORD, PharmacyAPITestCase


class AuthenticationTests(PharmacyAPITestCase):
    def test_login_returns_token_pair(self):
        response = self.client.post(
            reverse("login"), {"username": "staff_a", "password": TEST_PASSWORD}
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_login_with_wrong_password_fails(self):
        response = self.client.post(reverse("login"), {"username": "staff_a", "password": "nope"})
        self.assertEqual(response.status_code, 401)

    def test_inactive_user_cannot_login(self):
        self.staff_a.is_active = False
        self.staff_a.save()
        response = self.client.post(
            reverse("login"), {"username": "staff_a", "password": TEST_PASSWORD}
        )
        self.assertEqual(response.status_code, 401)

    def test_protected_endpoints_require_token(self):
        for url in [reverse("me"), reverse("medicine-list"), reverse("sale-list")]:
            self.assertEqual(self.client.get(url).status_code, 401, url)

    def test_access_token_works_and_can_be_refreshed(self):
        tokens = self.client.post(
            reverse("login"), {"username": "admin_a", "password": TEST_PASSWORD}
        ).data

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        me = self.client.get(reverse("me"))
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["role"], Role.BRANCH_ADMIN)
        self.assertEqual(me.data["branch"], self.branch_a.pk)
        self.assertNotIn("password", me.data)

        self.client.credentials()
        refreshed = self.client.post(reverse("token-refresh"), {"refresh": tokens["refresh"]})
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn("access", refreshed.data)

    def test_invalid_refresh_token_is_rejected(self):
        response = self.client.post(reverse("token-refresh"), {"refresh": "garbage"})
        self.assertEqual(response.status_code, 401)


class UserManagementTests(PharmacyAPITestCase):
    def user_payload(self, **overrides):
        payload = {
            "username": "new_user",
            "password": "An0ther-good-pass",
            "role": Role.STAFF,
        }
        payload.update(overrides)
        return payload

    def test_super_admin_can_create_branch_admin(self):
        self.login(self.super_admin)
        response = self.client.post(
            reverse("user-list"),
            self.user_payload(role=Role.BRANCH_ADMIN, branch=self.branch_b.pk),
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertNotIn("password", response.data)

        user = User.objects.get(username="new_user")
        self.assertTrue(user.check_password("An0ther-good-pass"))
        self.assertEqual(user.branch, self.branch_b)

    def test_branch_role_requires_branch(self):
        self.login(self.super_admin)
        response = self.client.post(reverse("user-list"), self.user_payload())
        self.assertEqual(response.status_code, 400)
        self.assertIn("branch", response.data)

    def test_weak_password_is_rejected(self):
        self.login(self.super_admin)
        response = self.client.post(
            reverse("user-list"), self.user_payload(password="123", branch=self.branch_a.pk)
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)

    def test_branch_admin_creates_staff_in_own_branch(self):
        self.login(self.admin_a)
        response = self.client.post(reverse("user-list"), self.user_payload())
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(User.objects.get(username="new_user").branch, self.branch_a)

    def test_branch_admin_cannot_create_admins(self):
        self.login(self.admin_a)
        for role in (Role.SUPER_ADMIN, Role.BRANCH_ADMIN):
            response = self.client.post(reverse("user-list"), self.user_payload(role=role))
            self.assertEqual(response.status_code, 400, role)
        self.assertFalse(User.objects.filter(username="new_user").exists())

    def test_branch_admin_cannot_add_user_to_other_branch(self):
        self.login(self.admin_a)
        response = self.client.post(
            reverse("user-list"), self.user_payload(branch=self.branch_b.pk)
        )
        self.assertEqual(response.status_code, 400)

    def test_branch_admin_cannot_promote_staff(self):
        self.login(self.admin_a)
        response = self.client.patch(
            reverse("user-detail", args=[self.staff_a.pk]), {"role": Role.SUPER_ADMIN}
        )
        self.assertEqual(response.status_code, 400)
        self.staff_a.refresh_from_db()
        self.assertEqual(self.staff_a.role, Role.STAFF)

    def test_branch_admin_can_deactivate_own_staff(self):
        self.login(self.admin_a)
        response = self.client.patch(
            reverse("user-detail", args=[self.staff_a.pk]), {"is_active": False}
        )
        self.assertEqual(response.status_code, 200)
        self.staff_a.refresh_from_db()
        self.assertFalse(self.staff_a.is_active)

    def test_branch_admin_sees_only_own_branch_users(self):
        self.login(self.admin_a)
        response = self.client.get(reverse("user-list"))
        usernames = {u["username"] for u in response.data["results"]}
        self.assertEqual(usernames, {"admin_a", "staff_a"})

        response = self.client.get(reverse("user-detail", args=[self.staff_b.pk]))
        self.assertEqual(response.status_code, 404)

    def test_staff_cannot_manage_users(self):
        self.login(self.staff_a)
        self.assertEqual(self.client.get(reverse("user-list")).status_code, 403)
        response = self.client.post(reverse("user-list"), self.user_payload())
        self.assertEqual(response.status_code, 403)

    def test_database_requires_branch_for_staff(self):
        with self.assertRaises(IntegrityError):
            User.objects.create_user(username="orphan", password=TEST_PASSWORD, role=Role.STAFF)

    def test_createsuperuser_gets_super_admin_role(self):
        user = User.objects.create_superuser("root", "root@example.com", TEST_PASSWORD)
        self.assertEqual(user.role, Role.SUPER_ADMIN)
