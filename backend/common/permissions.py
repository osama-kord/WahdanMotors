from rest_framework.permissions import BasePermission


class IsAdminUser(BasePermission):
    """Full admin (superuser) only — manages site content, services, gallery."""

    message = 'هذه العملية متاحة للمدير فقط'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)


class IsStaffUser(BasePermission):
    """Any staff member (admin or regular staff)."""

    message = 'يلزم تسجيل الدخول'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)