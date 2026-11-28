from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, AuditEvent, Document
from ..dependencies import current_user
from ..audit import verify
router=APIRouter(prefix='/audit',tags=['Audit'])
@router.get('')
def events(u:User=Depends(current_user),db:Session=Depends(get_db)):
    # Regular users see only events they initiated. Admins can investigate all events.
    q=select(AuditEvent).order_by(AuditEvent.id.desc()).limit(150)
    if u.role!='admin': q=q.where(AuditEvent.actor_id==u.id)
    rows=db.scalars(q).all()
    return [{'id':e.id,'action':e.action,'document_id':e.document_id,'detail':e.detail,'created_at':e.created_at} for e in rows]
@router.get('/verify')
def verify_audit(u:User=Depends(current_user),db:Session=Depends(get_db)):
    return verify(db)
