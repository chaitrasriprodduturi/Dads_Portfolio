import logging
import os

import httpx

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "Nithish Prodduturi Portfolio"


async def send_email(*, to: list[str], subject: str, html: str, reply_to: str | None = None,
                     idempotency_key: str | None = None) -> bool:
    """Best-effort send; never raises so enquiries are always stored."""
    try:
        _assert_safe_email(subject, html)
        key = os.environ.get("EMERGENT_EMAIL_KEY")
        if not key:
            logger.warning("Email not configured")
            return False
        payload = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
        if reply_to:
            payload["contact_email"] = reply_to
        if idempotency_key:
            payload["idempotency_key"] = idempotency_key
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
                                     headers={"X-Email-Key": key}, json=payload)
        if resp.status_code == 202:
            return True
        logger.warning("Email send failed: %s %s", resp.status_code, resp.text[:200])
    except Exception as e:  # noqa: BLE001
        logger.warning("Email send error: %s", e)
    return False
