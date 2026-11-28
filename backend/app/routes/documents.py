import io, os, secrets
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, EmailStr
from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from cryptography.exceptions import InvalidTag
from ..database import get_db
from ..models import User, Document, Permission, uid
from ..dependencies import current_user
from ..crypto import encrypt_document, decrypt_document
from ..audit import ROOT, log, save_receipt
from ..config import settings
router=APIRouter(prefix='/documents',tags=['Documents'])
FILES=ROOT/'documents';FILES.mkdir(parents=True,exist_ok=True)
ALLOWED={'.pdf','.txt','.docx','.xlsx','.png','.jpg','.jpeg'}

def access(db,doc_id,user,level='view'):
    doc=db.get(Document,doc_id)
    if not doc: raise HTTPException(404,'Document not found')
    if doc.owner_id==user.id: return doc,'owner'
    permission=db.scalar(select(Permission).where(Permission.document_id==doc_id,Permission.user_id==user.id))
    if not permission or (level in ('edit','share','delete') and (level!='edit' or permission.role!='editor')):
        event=log(db,'access.denied',user.id,doc_id,detail=f'operation={level}')
        db.commit();save_receipt(event)
        raise HTTPException(403,'Permission denied')
    return doc,permission.role

def summary(db,doc,user):
    role='owner' if doc.owner_id==user.id else db.scalar(select(Permission.role).where(Permission.document_id==doc.id,Permission.user_id==user.id))
    return {'id':doc.id,'filename':doc.filename,'content_type':doc.content_type,'size':doc.size,'created_at':doc.created_at,'role':role,'owner_id':doc.owner_id}

@router.get('')
def list_documents(u:User=Depends(current_user),db:Session=Depends(get_db)):
    docs=db.scalars(select(Document).where(or_(Document.owner_id==u.id,Document.id.in_(select(Permission.document_id).where(Permission.user_id==u.id)))).order_by(Document.created_at.desc())).all()
    return [summary(db,d,u) for d in docs]

@router.post('',status_code=201)
async def upload(file:UploadFile=File(...),u:User=Depends(current_user),db:Session=Depends(get_db)):
    filename=Path(file.filename or '').name
    if not filename or Path(filename).suffix.lower() not in ALLOWED: raise HTTPException(400,'Unsupported file type')
    data=await file.read(settings.max_upload_mb*1024*1024+1)
    if not data or len(data)>settings.max_upload_mb*1024*1024: raise HTTPException(413,'File empty or too large')
    doc=Document(id=uid(),owner_id=u.id,filename=filename[:255],content_type=file.content_type or 'application/octet-stream',size=len(data),storage_name=secrets.token_hex(24),wrapped_key=b'',wrapped_nonce=b'',file_nonce=b'')
    cipher,nonce,wrapped,wrap_nonce=encrypt_document(data,doc.id)
    doc.file_nonce=nonce;doc.wrapped_key=wrapped;doc.wrapped_nonce=wrap_nonce
    path=FILES/doc.storage_name
    try:
        with path.open('xb') as f: f.write(cipher)
        db.add(doc);e=log(db,'document.upload',u.id,doc.id);db.commit();save_receipt(e)
    except Exception:
        db.rollback();path.unlink(missing_ok=True);raise
    return summary(db,doc,u)

@router.put('/{doc_id}/content')
async def replace_content(doc_id:str,file:UploadFile=File(...),u:User=Depends(current_user),db:Session=Depends(get_db)):
    """Owner/editor may replace content. Existing share permissions remain unchanged."""
    doc,_=access(db,doc_id,u,'edit')
    filename=Path(file.filename or '').name
    if not filename or Path(filename).suffix.lower() not in ALLOWED:
        raise HTTPException(400,'Unsupported file type')
    data=await file.read(settings.max_upload_mb*1024*1024+1)
    if not data or len(data)>settings.max_upload_mb*1024*1024:
        raise HTTPException(413,'File empty or too large')
    cipher,nonce,wrapped,wrap_nonce=encrypt_document(data,doc.id)
    old_path=FILES/doc.storage_name
    new_name=secrets.token_hex(24)
    new_path=FILES/new_name
    try:
        with new_path.open('xb') as f: f.write(cipher)
        doc.storage_name=new_name
        doc.filename=filename[:255]
        doc.content_type=file.content_type or 'application/octet-stream'
        doc.size=len(data)
        doc.file_nonce=nonce
        doc.wrapped_key=wrapped
        doc.wrapped_nonce=wrap_nonce
        event=log(db,'document.replace',u.id,doc.id)
        db.commit();save_receipt(event)
    except Exception:
        db.rollback();new_path.unlink(missing_ok=True);raise
    old_path.unlink(missing_ok=True)
    return summary(db,doc,u)

@router.get('/{doc_id}/encryption-demo')
def encryption_demo(doc_id:str,u:User=Depends(current_user),db:Session=Depends(get_db)):
    """Authorized, read-only demo of real stored AES-GCM ciphertext; never return keys or plaintext."""
    doc,role=access(db,doc_id,u)
    try:
        ciphertext=(FILES/doc.storage_name).read_bytes()
    except FileNotFoundError:
        raise HTTPException(409,'Encrypted file missing')
    if len(ciphertext)<16:
        raise HTTPException(409,'Encrypted file is invalid')
    # AESGCM.encrypt returns ciphertext followed by the 16-byte authentication tag.
    return {'filename':doc.filename,'algorithm':'AES-256-GCM',
            'key_bits':256,'dek_bits':256,'nonce_bytes':len(doc.file_nonce),
            'wrapped_dek_bytes':len(doc.wrapped_key),
            'ciphertext_bytes':len(ciphertext)-16,'plaintext_bytes':doc.size,
            'ciphertext_preview_hex':ciphertext[:-16][:48].hex(),
            'authentication_tag_hex':ciphertext[-16:].hex(),
            'file_nonce_hex':doc.file_nonce.hex(),
            'note':'Real encrypted bytes from storage. Secret keys and plaintext are never exposed.'}

@router.get('/{doc_id}/download')
def download(doc_id:str,u:User=Depends(current_user),db:Session=Depends(get_db)):
    doc,_=access(db,doc_id,u)
    try: plaintext=decrypt_document((FILES/doc.storage_name).read_bytes(),doc)
    except (InvalidTag,FileNotFoundError):
        e=log(db,'document.integrity_failed',u.id,doc.id);db.commit();save_receipt(e)
        raise HTTPException(409,'Integrity verification failed or stored file missing')
    e=log(db,'document.download',u.id,doc.id);db.commit();save_receipt(e)
    from urllib.parse import quote
    return StreamingResponse(io.BytesIO(plaintext),media_type='application/octet-stream',headers={'Content-Disposition':f"attachment; filename*=UTF-8''{quote(doc.filename)}",'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})

@router.get('/{doc_id}/verify')
def verify_document(doc_id:str,u:User=Depends(current_user),db:Session=Depends(get_db)):
    doc,_=access(db,doc_id,u)
    try: decrypt_document((FILES/doc.storage_name).read_bytes(),doc)
    except (InvalidTag,FileNotFoundError):
        e=log(db,'document.integrity_failed',u.id,doc.id);db.commit();save_receipt(e)
        return {'valid':False,'message':'Integrity check failed'}
    e=log(db,'document.verify',u.id,doc.id);db.commit();save_receipt(e)
    return {'valid':True,'message':'AES-GCM authentication tag verified'}

@router.delete('/{doc_id}')
def delete(doc_id:str,u:User=Depends(current_user),db:Session=Depends(get_db)):
    doc,_=access(db,doc_id,u,'delete')
    path=FILES/doc.storage_name
    db.query(Permission).filter(Permission.document_id==doc.id).delete()
    db.delete(doc);e=log(db,'document.delete',u.id,doc.id);db.commit();save_receipt(e)
    path.unlink(missing_ok=True)
    return {'message':'Deleted'}

class ShareInput(BaseModel):
    email:EmailStr
    role:str
@router.get('/{doc_id}/shares')
def shares(doc_id:str,u:User=Depends(current_user),db:Session=Depends(get_db)):
    access(db,doc_id,u,'share')
    rows=db.execute(select(Permission,User).join(User,Permission.user_id==User.id).where(Permission.document_id==doc_id)).all()
    return [{'user_id':person.id,'email':person.email,'full_name':person.full_name,'role':perm.role} for perm,person in rows]
@router.post('/{doc_id}/shares')
def share(doc_id:str,data:ShareInput,u:User=Depends(current_user),db:Session=Depends(get_db)):
    access(db,doc_id,u,'share')
    if data.role not in ('viewer','editor'): raise HTTPException(400,'Role must be viewer or editor')
    target=db.scalar(select(User).where(User.email==str(data.email).lower()))
    if not target: raise HTTPException(404,'Recipient must register first')
    if target.id==u.id: raise HTTPException(400,'Owner already has full access')
    permission=db.scalar(select(Permission).where(Permission.document_id==doc_id,Permission.user_id==target.id))
    if permission: permission.role=data.role
    else: db.add(Permission(document_id=doc_id,user_id=target.id,role=data.role))
    e=log(db,'document.share',u.id,doc_id,detail=f'{target.id}:{data.role}');db.commit();save_receipt(e)
    return {'message':'Permission saved'}
@router.delete('/{doc_id}/shares/{user_id}')
def revoke(doc_id:str,user_id:str,u:User=Depends(current_user),db:Session=Depends(get_db)):
    access(db,doc_id,u,'share')
    permission=db.scalar(select(Permission).where(Permission.document_id==doc_id,Permission.user_id==user_id))
    if not permission: raise HTTPException(404,'Share not found')
    db.delete(permission);e=log(db,'document.revoke',u.id,doc_id,detail=user_id);db.commit();save_receipt(e)
    return {'message':'Access revoked'}
