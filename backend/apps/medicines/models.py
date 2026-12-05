from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q


class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class Medicine(models.Model):
    """
    Catalog entry shared by all branches. Stock lives on MedicineBatch,
    never on the medicine itself.
    """

    name = models.CharField(max_length=200)
    generic_name = models.CharField(max_length=200, blank=True)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="medicines")
    description = models.TextField(blank=True)
    manufacturer = models.CharField(max_length=200, blank=True, default="")
    selling_price = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["name", "manufacturer"], name="unique_medicine_per_manufacturer"
            ),
            models.CheckConstraint(
                check=Q(selling_price__gt=0), name="medicine_selling_price_positive"
            ),
        ]

    def __str__(self):
        return self.name

    def has_history(self):
        return self.batches.exists() or self.sale_items.exists()
