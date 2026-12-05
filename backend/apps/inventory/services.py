"""
All stock changes go through this module so that every change to
`MedicineBatch.quantity` is paired with a `StockMovement` row.

Callers are expected to hold a row lock on the batch (select_for_update)
inside a transaction before calling `apply_stock_change`.
"""
from django.db import transaction
from rest_framework.exceptions import ValidationError

from .models import MedicineBatch, StockMovement


def apply_stock_change(batch, movement_type, change, user, sale=None, remarks=""):
    previous = batch.quantity
    new = previous + change
    if new < 0:
        raise ValidationError(
            {"quantity": [f"Not enough stock in batch {batch.batch_number}: {previous} available."]}
        )

    batch.quantity = new
    batch.save(update_fields=["quantity", "updated_at"])

    return StockMovement.objects.create(
        branch_id=batch.branch_id,
        medicine_id=batch.medicine_id,
        batch=batch,
        movement_type=movement_type,
        quantity=change,
        previous_quantity=previous,
        new_quantity=new,
        sale=sale,
        performed_by=user,
        remarks=remarks,
    )


@transaction.atomic
def stock_in(
    *,
    user,
    branch,
    medicine,
    batch_number,
    expiry_date,
    quantity,
    purchase_price=None,
    selling_price=None,
    remarks="",
):
    """Receive stock. Adds to the batch if it already exists at this branch."""
    batch, created = MedicineBatch.objects.select_for_update().get_or_create(
        branch=branch,
        medicine=medicine,
        batch_number=batch_number,
        defaults={
            "expiry_date": expiry_date,
            "purchase_price": purchase_price,
            "selling_price": selling_price,
        },
    )

    if not created:
        if batch.expiry_date != expiry_date:
            raise ValidationError(
                {"expiry_date": [f"Batch {batch_number} already exists with expiry {batch.expiry_date}."]}
            )
        if purchase_price is not None:
            batch.purchase_price = purchase_price
        if selling_price is not None:
            batch.selling_price = selling_price

    apply_stock_change(batch, StockMovement.MovementType.IN, quantity, user, remarks=remarks)
    return batch


@transaction.atomic
def adjust_stock(*, user, batch, quantity_change, remarks):
    """Manual correction (damage, count mismatch, returns to supplier...)."""
    batch = MedicineBatch.objects.select_for_update().get(pk=batch.pk)
    apply_stock_change(
        batch, StockMovement.MovementType.ADJUSTMENT, quantity_change, user, remarks=remarks
    )
    return batch
