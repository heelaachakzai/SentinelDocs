from datetime import datetime, timezone
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from .database import get_db
from .models import User, LoginSession
from .security import token_hash

def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token=request.cookies.get('sdms_session')
    if not token: raise HTTPException(401, 'Not authenticated')
    session=db.scalar(select(LoginSession).where(LoginSession.token_hash==token_hash(token)))
    if not session or session.expires_at.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc):
        raise HTTPException(401, 'Session expired or invalid')
    user=db.get(User,session.user_id)
    if not user: raise HTTPException(401,'Account unavailable')
    return user
