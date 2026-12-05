from django.contrib import admin

from .models import MedicineBatch, StockMovement


@admin.register(MedicineBatch)
class MedicineBatchAdmin(admin.ModelAdmin):
    list_display = ["medicine", "branch", "batch_number", "expiry_date", "quantity"]
    list_filter = ["branch"]
    search_fields = ["medicine__name", "batch_number"]
    # Quantities must change through the API so a movement is always recorded.
    readonly_fields = ["quantity"]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ["created_at", "branch", "medicine", "movement_type", "quantity", "new_quantity"]
    list_filter = ["branch", "movement_type"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
