from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class PharmacyUserAdmin(UserAdmin):
    list_display = ["username", "email", "role", "branch", "is_active"]
    list_filter = ["role", "branch", "is_active"]
    fieldsets = UserAdmin.fieldsets + (("Pharmacy", {"fields": ("role", "branch")}),)
    add_fieldsets = UserAdmin.add_fieldsets + (("Pharmacy", {"fields": ("role", "branch")}),)
