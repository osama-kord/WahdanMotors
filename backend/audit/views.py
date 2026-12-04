from datetime import datetime, time

from django.utils import timezone
from rest_framework import views
from rest_framework.response import Response

from common.permissions import IsAdminUser

from .models import AuditLog


def _day(value, end=False):
    try:
        d = datetime.strptime(value, '%Y-%m-%d').date()
    except (TypeError, ValueError):
        return None
    return timezone.make_aware(datetime.combine(d, time.max if end else time.min))


class AuditLogListView(views.APIView):
    """عرض سجل المراجعة (للقراءة فقط، للمدير)، مع فلتر بالمستخدم والتاريخ والنوع."""
    permission_classes = [IsAdminUser]

    def get(self, request):
        qs = AuditLog.objects.all()
        q = request.query_params
        if q.get('user'):
            qs = qs.filter(username=q['user'])
        if q.get('action') in AuditLog.Action.values:
            qs = qs.filter(action=q['action'])
        start, end = _day(q.get('from')), _day(q.get('to'), end=True)
        if start:
            qs = qs.filter(created_at__gte=start)
        if end:
            qs = qs.filter(created_at__lte=end)
        try:
            limit = max(1, min(int(q.get('limit') or 100), 500))
        except ValueError:
            limit = 100
        users = sorted(set(AuditLog.objects.exclude(username='').values_list('username', flat=True)))
        labels = dict(AuditLog.Action.choices)
        return Response({
            'users': users,
            'actions': [{'value': k, 'label': v} for k, v in AuditLog.Action.choices],
            'count': qs.count(),
            'results': [{
                'id': r.id, 'created_at': r.created_at, 'username': r.username,
                'action': r.action, 'action_label': labels.get(r.action, r.action),
                'object_type': r.object_type, 'object_id': r.object_id,
                'object_label': r.object_label, 'before': r.before, 'after': r.after,
            } for r in qs[:limit]],
        })
