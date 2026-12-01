import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


class WhatsAppService:
    """Send WhatsApp messages via a configurable provider API.

    Requires WHATSAPP_API_URL and WHATSAPP_TOKEN in settings/.env.
    If not configured, send() returns a graceful failure so callers can
    fall back to a wa.me link.
    """

    def __init__(self):
        self.api_url = getattr(settings, 'WHATSAPP_API_URL', None) or ''
        self.token = getattr(settings, 'WHATSAPP_TOKEN', None) or ''

    def is_configured(self):
        return bool(self.api_url and self.token)

    def send(self, phone, message):
        if not self.is_configured():
            logger.warning('WhatsApp API not configured; skipping send')
            return {'ok': False, 'error': 'whatsapp_not_configured'}

        digits = ''.join(ch for ch in phone if ch.isdigit())
        if digits.startswith('0'):
            digits = '20' + digits[1:]

        payload = {
            'to': digits,
            'type': 'text',
            'text': {'body': message},
        }
        headers = {
            'Authorization': f'Bearer {self.token}',
            'Content-Type': 'application/json',
        }

        try:
            resp = requests.post(self.api_url, json=payload, headers=headers, timeout=15)
            resp.raise_for_status()
            return {'ok': True, 'detail': resp.json()}
        except requests.RequestException as exc:
            logger.exception('WhatsApp send failed')
            return {'ok': False, 'error': str(exc)}


whatsapp_service = WhatsAppService()
