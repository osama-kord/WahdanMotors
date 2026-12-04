from . import logger
from .models import AuditLog


class AuditDeleteMixin:
    """بيسجل كل حذف ناجح في سجل المراجعة (الحذف الممنوع مابيتسجلش لأنه ماحصلش)."""

    def audit_label(self, obj):
        return str(obj)

    def audit_before(self, obj):
        return {}

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        info = dict(object_type=obj.__class__.__name__.lower(), object_id=obj.pk)
        label = self.audit_label(obj)
        before = {'label': label, **self.audit_before(obj)}
        response = super().destroy(request, *args, **kwargs)
        if response.status_code < 300:
            logger.log(request, AuditLog.Action.DELETE, obj, label, before=before, **info)
        return response
