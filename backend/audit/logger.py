import logging

from .models import AuditLog

logger = logging.getLogger(__name__)


def log(request, action, obj, label='', before=None, after=None):
    """يسجل حدث. لو التسجيل فشل لأي سبب العملية الأصلية ما تتأثرش."""
    try:
        user = getattr(request, 'user', None)
        if user is not None and not user.is_authenticated:
            user = None
        AuditLog.objects.create(
            user=user, username=getattr(user, 'username', '') or '',
            action=action, object_type=obj.__class__.__name__.lower(),
            object_id=getattr(obj, 'pk', None), object_label=str(label)[:200],
            before=before, after=after,
        )
    except Exception:  # pragma: no cover
        logger.exception('audit log write failed')
