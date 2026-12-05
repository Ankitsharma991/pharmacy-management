from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from .models import Role, User


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True, required=False, style={"input_type": "password"}
    )
    branch_name = serializers.CharField(source="branch.name", read_only=True, default=None)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "branch",
            "branch_name",
            "is_active",
            "password",
            "date_joined",
        ]
        read_only_fields = ["date_joined"]

    def validate(self, attrs):
        actor = self.context["request"].user
        instance = self.instance

        role = attrs.get("role", instance.role if instance else Role.STAFF)
        branch = attrs.get("branch", instance.branch if instance else None)

        if actor.is_branch_admin:
            if instance and instance.role != Role.STAFF:
                raise PermissionDenied("Branch admins can only manage staff accounts.")
            if role != Role.STAFF:
                raise serializers.ValidationError({"role": "Branch admins can only assign the STAFF role."})
            if branch is not None and branch.pk != actor.branch_id:
                raise serializers.ValidationError({"branch": "You can only assign users to your own branch."})
            branch = actor.branch
            attrs["branch"] = branch

        if role != Role.SUPER_ADMIN and branch is None:
            raise serializers.ValidationError({"branch": "A branch is required for this role."})

        password = attrs.get("password")
        if instance is None and not password:
            raise serializers.ValidationError({"password": "This field is required."})
        if password:
            candidate = instance or User(username=attrs.get("username"), email=attrs.get("email", ""))
            try:
                validate_password(password, user=candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": exc.messages})

        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance
