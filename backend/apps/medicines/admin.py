from django.contrib import admin

from .models import Category, Medicine


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    search_fields = ["name"]


@admin.register(Medicine)
class MedicineAdmin(admin.ModelAdmin):
    list_display = ["name", "generic_name", "category", "selling_price", "is_active"]
    list_filter = ["category", "is_active"]
    search_fields = ["name", "generic_name"]
