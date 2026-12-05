from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils import timezone


class MedicineBatch(models.Model):
    medicine = models.ForeignKey(
        "medicines.Medicine", on_delete=models.PROTECT, related_name="batches"
    )
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="batches")
    batch_number = models.CharField(max_length=50)
    expiry_date = models.DateField()
    # PositiveIntegerField adds a CHECK (quantity >= 0) at the database level,
    # so stock can never go negative even if application code gets it wrong.
    quantity = models.PositiveIntegerField(default=0)
    purchase_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    # Optional override; falls back to the medicine's selling price when empty.
    selling_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["expiry_date", "id"]
        verbose_name_plural = "medicine batches"
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "medicine", "batch_number"], name="unique_batch_per_branch"
            ),
            models.CheckConstraint(
                check=Q(purchase_price__isnull=True) | Q(purchase_price__gte=0),
                name="batch_purchase_price_non_negative",
            ),
            models.CheckConstraint(
                check=Q(selling_price__isnull=True) | Q(selling_price__gt=0),
                name="batch_selling_price_positive",
            ),
        ]
        indexes = [
            # Used by the FEFO lookup during billing.
            models.Index(fields=["branch", "medicine", "expiry_date"]),
        ]

    def __str__(self):
        return f"{self.medicine} / {self.batch_number} @ {self.branch.code}"

    @property
    def is_expired(self):
        return self.expiry_date <= timezone.localdate()

    @property
    def unit_price(self):
        return self.selling_price if self.selling_price is not None else self.medicine.selling_price


class StockMovement(models.Model):
    """Append-only ledger of every quantity change on a batch."""

    class MovementType(models.TextChoices):
        IN = "IN", "Stock in"
        OUT = "OUT", "Stock out"
        ADJUSTMENT = "ADJUSTMENT", "Adjustment"

    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="+")
    medicine = models.ForeignKey("medicines.Medicine", on_delete=models.PROTECT, related_name="+")
    batch = models.ForeignKey(MedicineBatch, on_delete=models.PROTECT, related_name="movements")
    movement_type = models.CharField(max_length=20, choices=MovementType.choices)
    # Signed: positive for stock coming in, negative for stock going out.
    quantity = models.IntegerField()
    previous_quantity = models.PositiveIntegerField()
    new_quantity = models.PositiveIntegerField()
    sale = models.ForeignKey(
        "sales.Sale", on_delete=models.PROTECT, null=True, blank=True, related_name="movements"
    )
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="stock_movements"
    )
    remarks = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                check=Q(new_quantity=F("previous_quantity") + F("quantity")),
                name="movement_quantities_consistent",
            ),
            models.CheckConstraint(check=~Q(quantity=0), name="movement_quantity_not_zero"),
        ]
        indexes = [models.Index(fields=["branch", "created_at"])]

    def __str__(self):
        return f"{self.movement_type} {self.quantity} of {self.batch}"
