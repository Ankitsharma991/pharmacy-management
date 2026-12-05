import secrets
from collections import OrderedDict
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.inventory.models import MedicineBatch, StockMovement
from apps.inventory.services import apply_stock_change

from .models import Sale, SaleItem

TWO_PLACES = Decimal("0.01")


def create_sale(*, user, branch, items, discount=Decimal("0"), customer_name="", idempotency_key=None):
    """
    Create an invoice and deduct stock in one transaction.

    Returns `(sale, created)`. When `idempotency_key` was already used by this
    user, the original sale is returned with `created=False` and nothing is
    deducted again.
    """
    if idempotency_key:
        existing = _find_existing(user, idempotency_key)
        if existing:
            return existing, False

    try:
        with transaction.atomic():
            sale = _create_sale(user, branch, items, discount, customer_name, idempotency_key)
    except IntegrityError:
        # Two requests with the same key raced past the check above; the
        # unique constraint let one commit and rolled this one back entirely.
        existing = _find_existing(user, idempotency_key) if idempotency_key else None
        if existing is None:
            raise
        return existing, False

    return sale, True


def _find_existing(user, idempotency_key):
    return Sale.objects.filter(created_by=user, idempotency_key=idempotency_key).first()


def _create_sale(user, branch, items, discount, customer_name, idempotency_key):
    # Merge repeated medicines and process them in id order. Locking rows in
    # a consistent order means two concurrent sales can't deadlock each other.
    requested = OrderedDict()
    for item in sorted(items, key=lambda i: i["medicine"].pk):
        medicine = item["medicine"]
        if medicine.pk in requested:
            requested[medicine.pk][1] += item["quantity"]
        else:
            requested[medicine.pk] = [medicine, item["quantity"]]

    today = timezone.localdate()
    allocations = []  # (medicine, batch, quantity)

    for medicine, needed in requested.values():
        if not medicine.is_active:
            raise ValidationError({"items": [f"{medicine.name} is no longer sold."]})

        # FEFO: lock every sellable batch of this medicine at this branch,
        # earliest expiry first. Concurrent sales wait here until we commit.
        batches = list(
            MedicineBatch.objects.select_for_update()
            .filter(branch=branch, medicine=medicine, expiry_date__gt=today, quantity__gt=0)
            .order_by("expiry_date", "id")
        )

        available = sum(batch.quantity for batch in batches)
        if available < needed:
            raise ValidationError(
                {
                    "items": [
                        f"Insufficient stock for {medicine.name}: "
                        f"requested {needed}, available {available}."
                    ]
                }
            )

        for batch in batches:
            if needed == 0:
                break
            take = min(needed, batch.quantity)
            allocations.append((medicine, batch, take))
            needed -= take

    lines = []
    subtotal = Decimal("0")
    for medicine, batch, quantity in allocations:
        unit_price = batch.selling_price if batch.selling_price is not None else medicine.selling_price
        line_total = (unit_price * quantity).quantize(TWO_PLACES)
        subtotal += line_total
        lines.append((medicine, batch, quantity, unit_price, line_total))

    discount = Decimal(discount).quantize(TWO_PLACES)
    if discount > subtotal:
        raise ValidationError({"discount": ["Discount cannot be greater than the subtotal."]})

    sale = Sale.objects.create(
        invoice_number=_generate_invoice_number(branch),
        branch=branch,
        created_by=user,
        customer_name=customer_name,
        subtotal=subtotal,
        discount=discount,
        total_amount=subtotal - discount,
        idempotency_key=idempotency_key or None,
    )

    SaleItem.objects.bulk_create(
        SaleItem(
            sale=sale,
            medicine=medicine,
            batch=batch,
            quantity=quantity,
            unit_price=unit_price,
            line_total=line_total,
        )
        for medicine, batch, quantity, unit_price, line_total in lines
    )

    for _, batch, quantity, _, _ in lines:
        apply_stock_change(
            batch,
            StockMovement.MovementType.OUT,
            -quantity,
            user,
            sale=sale,
            remarks=f"Sale {sale.invoice_number}",
        )

    return sale


def _generate_invoice_number(branch):
    # Random suffix keeps it collision-safe without a shared counter row
    # that every concurrent sale would have to lock.
    return f"{branch.code}-{timezone.localdate():%Y%m%d}-{secrets.token_hex(4).upper()}"
