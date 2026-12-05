from django.conf import settings
from django.db import models
from django.db.models import F, Q


class Sale(models.Model):
    invoice_number = models.CharField(max_length=40, unique=True)
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="sales")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sales"
    )
    customer_name = models.CharField(max_length=150, blank=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2)
    # Optional client-generated key so a retried request does not bill twice.
    idempotency_key = models.CharField(max_length=64, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["created_by", "idempotency_key"], name="unique_sale_idempotency_key"
            ),
            models.CheckConstraint(
                check=Q(discount__gte=0) & Q(discount__lte=F("subtotal")),
                name="sale_discount_within_subtotal",
            ),
            models.CheckConstraint(
                check=Q(total_amount=F("subtotal") - F("discount")),
                name="sale_total_matches",
            ),
        ]
        indexes = [models.Index(fields=["branch", "created_at"])]

    def __str__(self):
        return self.invoice_number


class SaleItem(models.Model):
    """One line per batch used, so the invoice shows exactly which stock was sold."""

    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    medicine = models.ForeignKey(
        "medicines.Medicine", on_delete=models.PROTECT, related_name="sale_items"
    )
    batch = models.ForeignKey(
        "inventory.MedicineBatch", on_delete=models.PROTECT, related_name="sale_items"
    )
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(check=Q(quantity__gt=0), name="sale_item_quantity_positive"),
        ]

    def __str__(self):
        return f"{self.quantity} x {self.medicine}"
