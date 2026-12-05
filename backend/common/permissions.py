from rest_framework.permissions import BasePermission

from common.i18n import tr


class IsAdminUser(BasePermission):
    """Full admin (superuser) only — manages site content, services, gallery."""

    message_ar = 'هذه العملية متاحة للمدير فقط'
    message_en = 'This action is for the admin only'
    message = message_ar

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)

    def permission_denied(self, request, message=None, code=None):
        # الرسالة بلغة الواجهة: عربي (الأساس) أو إنجليزي
        super().permission_denied(
            request, message or tr(request, self.message_ar, self.message_en), code)


class IsStaffUser(BasePermission):
    """Any staff member (admin or regular staff)."""

    message_ar = 'يلزم تسجيل الدخول'
    message_en = 'You need to sign in'
    message = message_ar

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)

    def permission_denied(self, request, message=None, code=None):
        super().permission_denied(
            request, message or tr(request, self.message_ar, self.message_en), code)
