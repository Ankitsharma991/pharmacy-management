from django.utils import timezone
from django_filters import rest_framework as filters

from .models import MedicineBatch, StockMovement


class MedicineBatchFilter(filters.FilterSet):
    expired = filters.BooleanFilter(method="filter_expired")
    in_stock = filters.BooleanFilter(method="filter_in_stock")
    expires_before = filters.DateFilter(field_name="expiry_date", lookup_expr="lt")

    class Meta:
        model = MedicineBatch
        fields = ["branch", "medicine", "medicine__category"]

    def filter_expired(self, queryset, name, value):
        today = timezone.localdate()
        if value:
            return queryset.filter(expiry_date__lte=today)
        return queryset.filter(expiry_date__gt=today)

    def filter_in_stock(self, queryset, name, value):
        if value:
            return queryset.filter(quantity__gt=0)
        return queryset.filter(quantity=0)


class StockMovementFilter(filters.FilterSet):
    date_from = filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    date_to = filters.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = StockMovement
        fields = ["branch", "medicine", "batch", "movement_type", "sale"]
