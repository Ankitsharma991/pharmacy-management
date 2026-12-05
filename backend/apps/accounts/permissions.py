from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Role


class IsSuperAdmin(BasePermission):
    message = "Only a super admin can perform this action."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == Role.SUPER_ADMIN


class IsAdminRole(BasePermission):
    """Super admins and branch admins."""

    message = "Only admins can perform this action."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in (
            Role.SUPER_ADMIN,
            Role.BRANCH_ADMIN,
        )


class IsAdminRoleOrReadOnly(IsAdminRole):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return request.user.is_authenticated
        return super().has_permission(request, view)


def filter_by_branch(queryset, user, field="branch"):
    """Limit a queryset to the user's branch unless they are a super admin."""
    if not user.is_authenticated:
        return queryset.none()
    if user.is_super_admin:
        return queryset
    return queryset.filter(**{field: user.branch_id})


def resolve_branch(user, branch):
    """
    Work out which branch a write operation applies to.

    Super admins must name a branch explicitly. Everyone else always works on
    their own branch; naming a different one is rejected rather than ignored.
    """
    if user.is_super_admin:
        if branch is None:
            raise serializers.ValidationError({"branch": ["This field is required."]})
    else:
        if branch is not None and branch.pk != user.branch_id:
            raise PermissionDenied("You can only work with your own branch.")
        branch = user.branch

    if not branch.is_active:
        raise serializers.ValidationError({"branch": ["This branch is inactive."]})
    return branch
