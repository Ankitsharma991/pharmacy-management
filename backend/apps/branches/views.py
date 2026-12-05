from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from apps.accounts.permissions import IsSuperAdmin, filter_by_branch

from .models import Branch
from .serializers import BranchSerializer


@extend_schema(tags=["branches"])
class BranchViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """
    Super admins manage all branches. Other users can only read their own
    branch. Branches are never deleted, only deactivated with `is_active`.
    """

    serializer_class = BranchSerializer
    filterset_fields = ["is_active"]
    search_fields = ["name", "code"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        return [IsSuperAdmin()]

    def get_queryset(self):
        return filter_by_branch(Branch.objects.all(), self.request.user, field="pk")
