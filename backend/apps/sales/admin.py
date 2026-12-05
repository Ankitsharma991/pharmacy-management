from django.contrib import admin

from .models import Sale, SaleItem


class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0
    can_delete = False
    readonly_fields = ["medicine", "batch", "quantity", "unit_price", "line_total"]

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    """Read-only: invoices are only created through the API."""

    list_display = ["invoice_number", "branch", "created_by", "total_amount", "created_at"]
    list_filter = ["branch"]
    search_fields = ["invoice_number", "customer_name"]
    inlines = [SaleItemInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
