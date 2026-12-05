from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from apps.branches.models import Branch
from apps.medicines.models import Medicine

from .models import MedicineBatch, StockMovement


class MedicineBatchSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.name", read_only=True)
    branch_code = serializers.CharField(source="branch.code", read_only=True)
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    is_expired = serializers.BooleanField(read_only=True)

    class Meta:
        model = MedicineBatch
        fields = [
            "id",
            "medicine",
            "medicine_name",
            "branch",
            "branch_code",
            "batch_number",
            "expiry_date",
            "quantity",
            "purchase_price",
            "selling_price",
            "unit_price",
            "is_expired",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class StockInSerializer(serializers.Serializer):
    branch = serializers.PrimaryKeyRelatedField(
        queryset=Branch.objects.all(),
        required=False,
        help_text="Required for super admins. Others always stock their own branch.",
    )
    medicine = serializers.PrimaryKeyRelatedField(queryset=Medicine.objects.filter(is_active=True))
    batch_number = serializers.CharField(max_length=50)
    expiry_date = serializers.DateField()
    quantity = serializers.IntegerField(min_value=1)
    purchase_price = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=0, required=False
    )
    selling_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
        allow_null=True,
        help_text="Leave out to sell at the medicine's price.",
    )
    remarks = serializers.CharField(max_length=255, required=False, allow_blank=True)

    def validate_batch_number(self, value):
        return value.strip().upper()

    def validate_expiry_date(self, value):
        if value <= timezone.localdate():
            raise serializers.ValidationError("Cannot add stock that is already expired.")
        return value


class StockAdjustmentSerializer(serializers.Serializer):
    batch = serializers.PrimaryKeyRelatedField(queryset=MedicineBatch.objects.select_related("branch"))
    quantity_change = serializers.IntegerField(
        help_text="Positive to add units, negative to remove them."
    )
    remarks = serializers.CharField(max_length=255, help_text="Reason for the adjustment.")

    def validate_quantity_change(self, value):
        if value == 0:
            raise serializers.ValidationError("Quantity change cannot be zero.")
        return value


class StockMovementSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.name", read_only=True)
    batch_number = serializers.CharField(source="batch.batch_number", read_only=True)
    invoice_number = serializers.CharField(source="sale.invoice_number", read_only=True, default=None)
    performed_by_username = serializers.CharField(source="performed_by.username", read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "branch",
            "medicine",
            "medicine_name",
            "batch",
            "batch_number",
            "movement_type",
            "quantity",
            "previous_quantity",
            "new_quantity",
            "sale",
            "invoice_number",
            "performed_by",
            "performed_by_username",
            "remarks",
            "created_at",
        ]
        read_only_fields = fields
