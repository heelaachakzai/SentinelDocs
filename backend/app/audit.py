import hashlib
import hmac
import json

from datetime import timezone
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .config import settings
from .models import AuditEvent


ROOT = Path(__file__).resolve().parents[1] / "private_storage"
ROOT.mkdir(exist_ok=True)

ANCHOR = ROOT / "audit_receipts.jsonl"
def payload(e):
    timestamp = e.created_at

    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    else:
        timestamp = timestamp.astimezone(timezone.utc)

    return json.dumps({
        "id": e.id,
        "actor": e.actor_id,
        "action": e.action,
        "document": e.document_id,
        "detail": e.detail,
        "at": timestamp.replace(tzinfo=None).isoformat(),
        "prev": e.prev_mac
    }, sort_keys=True, separators=(",", ":"))


def mac(e):
    return hmac.new(
        bytes.fromhex(settings.audit_key_hex),
        payload(e).encode("utf-8"),
        hashlib.sha256
    ).hexdigest()


def log(
    db: Session,
    action: str,
    actor_id=None,
    document_id=None,
    detail=""
):
    db.execute(
        text("SELECT pg_advisory_xact_lock(19877422)")
    )

    prev = db.scalar(
        select(AuditEvent)
        .order_by(AuditEvent.id.desc())
        .limit(1)
    )

    e = AuditEvent(
        actor_id=actor_id,
        action=action,
        document_id=document_id,
        detail=detail[:300],
        prev_mac=prev.mac if prev else "0" * 64,
        mac=""
    )

    db.add(e)
    db.flush()

    e.mac = mac(e)

    return e


def save_receipt(e):
    with ANCHOR.open("a", encoding="utf-8") as f:
        f.write(
            json.dumps({
                "id": e.id,
                "mac": e.mac
            }) + "\n"
        )


def verify(db: Session):
    events = db.scalars(
        select(AuditEvent).order_by(AuditEvent.id)
    ).all()

    previous = "0" * 64

    for e in events:
        if (
            e.prev_mac != previous
            or not hmac.compare_digest(mac(e), e.mac)
        ):
            return {
                "valid": False,
                "message": f"Chain failed at event {e.id}",
                "events": len(events)
            }

        previous = e.mac

    receipts = {}

    if ANCHOR.exists():
        try:
            for line in ANCHOR.read_text(
                encoding="utf-8"
            ).splitlines():

                r = json.loads(line)
                receipts[int(r["id"])] = r["mac"]

        except Exception:
            return {
                "valid": False,
                "message": "Receipt file corrupted",
                "events": len(events)
            }

    elif events:
        return {
            "valid": False,
            "message": "Audit receipt file missing",
            "events": len(events)
        }

    for e in events:

        if e.id not in receipts:
            return {
                "valid": False,
                "message": f"Receipt missing for event {e.id}",
                "events": len(events)
            }

        if not hmac.compare_digest(
            receipts[e.id], e.mac
        ):
            return {
                "valid": False,
                "message": f"Receipt mismatch at event {e.id}",
                "events": len(events)
            }

    if set(receipts) != {e.id for e in events}:
        return {
            "valid": False,
            "message": "Audit receipt and database event IDs differ",
            "events": len(events)
        }

    return {
        "valid": True,
        "message": "HMAC chain valid (local receipts are not immutable)",
        "events": len(events)
    }