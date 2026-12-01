from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsStaffUser
from services.whatsapp import whatsapp_service


class SendWhatsAppView(APIView):
    permission_classes = [IsStaffUser]

    def post(self, request):
        phone = request.data.get('phone', '').strip()
        message = request.data.get('message', '').strip()
        if not phone or not message:
            return Response(
                {'detail': 'رقم الهاتف والرسالة مطلوبان'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        result = whatsapp_service.send(phone, message)
        if result.get('ok'):
            return Response({'ok': True, 'detail': result.get('detail')})
        return Response(
            {'ok': False, 'error': result.get('error', 'فشل الإرسال')},
            status=status.HTTP_400_BAD_REQUEST,
        )
