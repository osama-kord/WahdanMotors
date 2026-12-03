from django.db import models


class Customer(models.Model):
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    notes = models.TextField(blank=True)
    # العميل المفضل — نجمة على العميل نفسه، بدل تبويب مفضلة منفصل
    is_favorite = models.BooleanField(default=False)
    # رقم متسجل قبل التحقق الجديد ومش عارفين نطبّعه — محتاج مراجعة بشرية
    phone_needs_review = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f'{self.name} - {self.phone}'