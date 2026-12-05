from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole, filter_by_branch, resolve_branch

from . import services
from .filters import MedicineBatchFilter, StockMovementFilter
from .models import MedicineBatch, StockMovement
from .serializers import (
    MedicineBatchSerializer,
    StockAdjustmentSerializer,
    StockInSerializer,
    StockMovementSerializer,
)


@extend_schema(tags=["inventory"])
class InventoryViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Branch stock, one row per medicine batch. Users only see batches of their
    own branch; super admins see all branches and can filter by `branch`.
    """

    serializer_class = MedicineBatchSerializer
    filterset_class = MedicineBatchFilter
    search_fields = ["medicine__name", "medicine__generic_name", "batch_number"]
    ordering_fields = ["expiry_date", "quantity", "created_at"]

    def get_queryset(self):
        queryset = MedicineBatch.objects.select_related("medicine", "branch")
        return filter_by_branch(queryset, self.request.user)

    def get_permissions(self):
        if self.action in ("stock_in", "adjustments"):
            return [IsAdminRole()]
        return super().get_permissions()

    @extend_schema(
        request=StockInSerializer,
        responses={201: MedicineBatchSerializer},
        summary="Receive stock into a batch",
        description=(
            "Creates the batch if it does not exist at this branch, otherwise adds to it. "
            "Expiry must be in the future and must match an existing batch's expiry."
        ),
    )
    @action(detail=False, methods=["post"], url_path="stock-in")
    def stock_in(self, request):
        serializer = StockInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        batch = services.stock_in(
            user=request.user,
            branch=resolve_branch(request.user, data.get("branch")),
            medicine=data["medicine"],
            batch_number=data["batch_number"],
            expiry_date=data["expiry_date"],
            quantity=data["quantity"],
            purchase_price=data.get("purchase_price"),
            selling_price=data.get("selling_price"),
            remarks=data.get("remarks", ""),
        )
        return Response(MedicineBatchSerializer(batch).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        request=StockAdjustmentSerializer,
        responses={200: MedicineBatchSerializer},
        summary="Manually adjust a batch's quantity",
        description="Rejected with 400 if the adjustment would make stock negative.",
    )
    @action(detail=False, methods=["post"])
    def adjustments(self, request):
        serializer = StockAdjustmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        resolve_branch(request.user, data["batch"].branch)
        batch = services.adjust_stock(
            user=request.user,
            batch=data["batch"],
            quantity_change=data["quantity_change"],
            remarks=data["remarks"],
        )
        return Response(MedicineBatchSerializer(batch).data)


@extend_schema(tags=["inventory"])
class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only stock ledger. Movements are never edited or deleted."""

    serializer_class = StockMovementSerializer
    filterset_class = StockMovementFilter
    ordering_fields = ["created_at"]

    def get_queryset(self):
        queryset = StockMovement.objects.select_related(
            "medicine", "batch", "sale", "performed_by"
        )
        return filter_by_branch(queryset, self.request.user)
