from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, viewsets

from .models import User
from .permissions import IsAdminRole, filter_by_branch
from .serializers import UserSerializer


@extend_schema(tags=["auth"], summary="Current user's profile")
class MeView(generics.RetrieveAPIView):
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user


@extend_schema(tags=["users"])
class UserViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """
    Super admins manage every user. Branch admins see users of their own
    branch and can create/update STAFF accounts there. Users are deactivated
    (`is_active=false`) rather than deleted.
    """

    serializer_class = UserSerializer
    permission_classes = [IsAdminRole]
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ["role", "branch", "is_active"]
    search_fields = ["username", "first_name", "last_name", "email"]
    ordering_fields = ["username", "date_joined"]

    def get_queryset(self):
        queryset = User.objects.select_related("branch").order_by("username")
        return filter_by_branch(queryset, self.request.user)
