from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRoleOrReadOnly

from .models import Category, Medicine
from .serializers import CategorySerializer, MedicineSerializer


@extend_schema(tags=["medicines"])
class CategoryViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAdminRoleOrReadOnly]
    search_fields = ["name"]
    pagination_class = None


@extend_schema(tags=["medicines"])
class MedicineViewSet(viewsets.ModelViewSet):
    """
    The medicine catalog is shared by all branches; stock is tracked per
    branch on batches (see `/inventory/`). Everyone can read it, only admins
    can change it.
    """

    queryset = Medicine.objects.select_related("category")
    serializer_class = MedicineSerializer
    permission_classes = [IsAdminRoleOrReadOnly]
    filterset_fields = ["category", "is_active"]
    search_fields = ["name", "generic_name", "manufacturer"]
    ordering_fields = ["name", "selling_price", "created_at"]

    @extend_schema(
        responses={
            204: OpenApiResponse(description="Medicine had no stock or sales history and was deleted."),
            200: OpenApiResponse(description="Medicine has history, so it was deactivated instead."),
        }
    )
    def destroy(self, request, *args, **kwargs):
        medicine = self.get_object()
        if medicine.has_history():
            medicine.is_active = False
            medicine.save(update_fields=["is_active", "updated_at"])
            return Response(
                {"detail": "Medicine has stock or sales history, so it was deactivated instead of deleted."},
                status=status.HTTP_200_OK,
            )
        medicine.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
