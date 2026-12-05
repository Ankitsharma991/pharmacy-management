from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from .models import Branch


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = [
            "id",
            "name",
            "code",
            "address",
            "contact_number",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]
        extra_kwargs = {
            # Codes are stored upper-case, so compare case-insensitively.
            "code": {"validators": [UniqueValidator(Branch.objects.all(), lookup="iexact")]},
        }

    def validate_code(self, value):
        return value.strip().upper()
