from rest_framework import serializers

from apps.branches.models import Branch
from apps.medicines.models import Medicine

from .models import Sale, SaleItem


class SaleItemInputSerializer(serializers.Serializer):
    medicine = serializers.PrimaryKeyRelatedField(queryset=Medicine.objects.all())
    quantity = serializers.IntegerField(min_value=1, max_value=10000)


class SaleCreateSerializer(serializers.Serializer):
    """Only medicines and quantities come from the client; prices and totals are computed."""

    branch = serializers.PrimaryKeyRelatedField(
        queryset=Branch.objects.all(),
        required=False,
        help_text="Required for super admins. Others always bill their own branch.",
    )
    customer_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    discount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=0, required=False, default=0
    )
    items = SaleItemInputSerializer(many=True, allow_empty=False)


class SaleItemSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.name", read_only=True)
    batch_number = serializers.CharField(source="batch.batch_number", read_only=True)
    expiry_date = serializers.DateField(source="batch.expiry_date", read_only=True)

    class Meta:
        model = SaleItem
        fields = [
            "id",
            "medicine",
            "medicine_name",
            "batch",
            "batch_number",
            "expiry_date",
            "quantity",
            "unit_price",
            "line_total",
        ]


class SaleSerializer(serializers.ModelSerializer):
    branch_code = serializers.CharField(source="branch.code", read_only=True)
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)
    items = SaleItemSerializer(many=True, read_only=True)

    class Meta:
        model = Sale
        fields = [
            "id",
            "invoice_number",
            "branch",
            "branch_code",
            "created_by",
            "created_by_username",
            "customer_name",
            "subtotal",
            "discount",
            "total_amount",
            "items",
            "created_at",
        ]
