from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Response, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, LoginSession
from ..dependencies import current_user
from ..security import hash_password, verify_password, new_token, token_hash
from ..config import settings
from ..audit import log, save_receipt
router=APIRouter(prefix='/auth',tags=['Authentication'])
class Register(BaseModel):
    full_name:str=Field(min_length=2,max_length=120)
    email:EmailStr
    password:str=Field(min_length=12,max_length=128)
class Login(BaseModel):
    email:EmailStr
    password:str

def public(u): return {'id':u.id,'email':u.email,'full_name':u.full_name,'role':u.role}
@router.post('/register',status_code=201)
def register(data:Register,db:Session=Depends(get_db)):
    email=str(data.email).lower()
    if db.scalar(select(User).where(User.email==email)): raise HTTPException(409,'Email already registered')
    u=User(email=email,full_name=data.full_name.strip(),password_hash=hash_password(data.password))
    db.add(u);db.flush();e=log(db,'user.register',u.id,detail='Account created');db.commit();save_receipt(e)
    return public(u)
@router.post('/login')
def login(data:Login,response:Response,request:Request,db:Session=Depends(get_db)):
    u=db.scalar(select(User).where(User.email==str(data.email).lower()))
    if not u or not verify_password(data.password,u.password_hash):
        e=log(db,'auth.failed',u.id if u else None,detail='Invalid credentials');db.commit();save_receipt(e)
        raise HTTPException(401,'Invalid credentials')
    token=new_token();db.add(LoginSession(user_id=u.id,token_hash=token_hash(token),expires_at=datetime.now(timezone.utc)+timedelta(hours=settings.session_hours)))
    e=log(db,'auth.login',u.id);db.commit();save_receipt(e)
    response.set_cookie('sdms_session',token,httponly=True,secure=settings.cookie_secure,samesite='strict',max_age=settings.session_hours*3600,path='/')
    return public(u)
@router.get('/me')
def me(u:User=Depends(current_user)): return public(u)
@router.post('/logout')
def logout(response:Response,request:Request,u:User=Depends(current_user),db:Session=Depends(get_db)):
    session=db.scalar(select(LoginSession).where(LoginSession.token_hash==token_hash(request.cookies['sdms_session'])))
    if session: db.delete(session)
    e=log(db,'auth.logout',u.id);db.commit();save_receipt(e)
    response.delete_cookie('sdms_session',path='/');return {'message':'Logged out'}
