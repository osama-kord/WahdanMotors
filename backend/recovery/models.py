from django.conf import settings
from django.db import models
from django.utils import timezone


class RecoveryCode(models.Model):
    """كود استعادة واحد لكل مستخدم. بنحفظ الهاش بس، والكود نفسه بيظهر للمستخدم مرة واحدة."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='recovery_code')
    code_hash = models.CharField(max_length=128)
    created_at = models.DateTimeField(default=timezone.now)
    used_at = models.DateTimeField(null=True, blank=True)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)

    def is_locked(self, now=None):
        now = now or timezone.now()
        return bool(self.locked_until and self.locked_until > now)

    def __str__(self):
        return f'{self.user_id} @ {self.created_at:%Y-%m-%d %H:%M}'
