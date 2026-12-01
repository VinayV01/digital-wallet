from rest_framework.permissions import BasePermission

from .models import Role


class _RolePermission(BasePermission):
    role = None
    message = "Access denied: you do not have permission to access this portal."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == self.role)


class IsCustomer(_RolePermission):
    role = Role.CUSTOMER
    message = "Access denied: customer portal only."


class IsMerchant(_RolePermission):
    role = Role.MERCHANT
    message = "Access denied: merchant portal only."


class IsAdminRole(_RolePermission):
    role = Role.ADMIN
    message = "Access denied: admin / operations portal only."
