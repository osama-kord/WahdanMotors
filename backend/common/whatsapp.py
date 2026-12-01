"""
WhatsApp notification service using CallMeBot (free).

Setup (one-time per number):
  Send "I allow callmebot to send me messages" to +34 644 55 50 60 on WhatsApp.
  CallMeBot will reply with your API key.

Then set in .env:
  CALLMEBOT_PHONE=+20101504498
  CALLMEBOT_APIKEY=your_api_key_here
"""
import logging
import urllib.parse
import urllib.request
from django.conf import settings

logger = logging.getLogger(__name__)


def send_whatsapp(phone: str, message: str) -> bool:
    """
    Send a WhatsApp message via CallMeBot.
    phone: international format e.g. +20101504498
    Returns True on success, False on failure.
    """
    apikey = getattr(settings, 'CALLMEBOT_APIKEY', '')
    if not apikey:
        logger.warning('CALLMEBOT_APIKEY not set — WhatsApp not sent')
        return False

    # normalize phone: remove spaces and dashes, keep +
    phone = phone.replace(' ', '').replace('-', '')

    url = (
        'https://api.callmebot.com/whatsapp.php'
        f'?phone={urllib.parse.quote(phone)}'
        f'&text={urllib.parse.quote(message)}'
        f'&apikey={urllib.parse.quote(apikey)}'
    )
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            body = resp.read().decode('utf-8', errors='ignore')
            if resp.status == 200 and 'Message Sent' in body:
                logger.info('WhatsApp sent to %s', phone)
                return True
            logger.warning('CallMeBot unexpected response (%s): %s', resp.status, body[:200])
            return False
    except Exception as exc:
        logger.error('WhatsApp send failed: %s', exc)
        return False


def notify_owner(message: str) -> bool:
    """Send a message to the workshop owner."""
    phone = getattr(settings, 'CALLMEBOT_PHONE', '')
    if not phone:
        logger.warning('CALLMEBOT_PHONE not set')
        return False
    return send_whatsapp(phone, message)
