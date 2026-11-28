import secrets
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from .config import settings

def encrypt_document(data:bytes, doc_id:str):
    dek=secrets.token_bytes(32)
    nonce=secrets.token_bytes(12)
    ciphertext=AESGCM(dek).encrypt(nonce,data,doc_id.encode())
    wrap_nonce=secrets.token_bytes(12)
    wrapped=AESGCM(bytes.fromhex(settings.master_key_hex)).encrypt(wrap_nonce,dek,doc_id.encode())
    return ciphertext, nonce, wrapped, wrap_nonce

def decrypt_document(ciphertext:bytes,doc):
    dek=AESGCM(bytes.fromhex(settings.master_key_hex)).decrypt(doc.wrapped_nonce,doc.wrapped_key,doc.id.encode())
    return AESGCM(dek).decrypt(doc.file_nonce,ciphertext,doc.id.encode())
