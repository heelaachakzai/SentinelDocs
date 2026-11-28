import hashlib, secrets
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError
hasher = PasswordHasher()
def hash_password(p): return hasher.hash(p)
def verify_password(p,h):
    try: return hasher.verify(h,p)
    except (VerifyMismatchError, VerificationError): return False
def new_token(): return secrets.token_urlsafe(48)
def token_hash(token): return hashlib.sha256(token.encode()).hexdigest()
