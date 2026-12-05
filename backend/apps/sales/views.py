from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.response import Response

from apps.accounts.permissions import filter_by_branch, resolve_branch

from . import services
from .filters import SaleFilter
from .models import Sale
from .serializers import SaleCreateSerializer, SaleSerializer

IDEMPOTENCY_HEADER = "Idempotency-Key"


@extend_schema(tags=["sales"])
class SaleViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    Invoices are immutable once created. Users see invoices of their own
    branch; super admins see all branches and can filter by `branch`.
    """

    serializer_class = SaleSerializer
    filterset_class = SaleFilter
    search_fields = ["invoice_number", "customer_name"]
    ordering_fields = ["created_at", "total_amount"]

    def get_queryset(self):
        queryset = Sale.objects.select_related("branch", "created_by").prefetch_related(
            "items__medicine", "items__batch"
        )
        return filter_by_branch(queryset, self.request.user)

    @extend_schema(
        summary="Create an invoice",
        description=(
            "Deducts stock using FEFO (earliest expiry first), skipping expired and empty "
            "batches. The whole operation runs in one transaction with the batch rows "
            "locked, so concurrent sales cannot oversell. A requested medicine may be "
            "split across several batches, which shows up as several invoice items.\n\n"
            f"Send an `{IDEMPOTENCY_HEADER}` header to make retries safe: repeating a "
            "request with the same key returns the original invoice (200) instead of "
            "billing again."
        ),
        request=SaleCreateSerializer,
        parameters=[
            OpenApiParameter(
                IDEMPOTENCY_HEADER,
                OpenApiTypes.STR,
                OpenApiParameter.HEADER,
                required=False,
                description="Unique per invoice attempt, e.g. a UUID. Max 64 characters.",
            )
        ],
        responses={
            201: SaleSerializer,
            200: OpenApiResponse(SaleSerializer, description="Replay of an earlier request with the same key."),
            400: OpenApiResponse(description="Validation error, e.g. insufficient or expired stock."),
            403: OpenApiResponse(description="Trying to bill a branch you don't belong to."),
        },
        examples=[
            OpenApiExample(
                "Two medicines",
                value={
                    "customer_name": "Walk-in",
                    "discount": "5.00",
                    "items": [{"medicine": 1, "quantity": 2}, {"medicine": 3, "quantity": 1}],
                },
                request_only=True,
            )
        ],
    )
    def create(self, request, *args, **kwargs):
        serializer = SaleCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        key = request.headers.get(IDEMPOTENCY_HEADER, "").strip() or None
        if key and len(key) > 64:
            raise serializers.ValidationError({IDEMPOTENCY_HEADER: ["Must be at most 64 characters."]})

        sale, created = services.create_sale(
            user=request.user,
            branch=resolve_branch(request.user, data.get("branch")),
            items=data["items"],
            discount=data["discount"],
            customer_name=data.get("customer_name", ""),
            idempotency_key=key,
        )
        sale = self.get_queryset().get(pk=sale.pk)
        return Response(
            SaleSerializer(sale).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
