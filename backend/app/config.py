from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str
    frontend_origin: str = 'http://localhost:5173'
    cookie_secure: bool = False
    session_hours: int = 8
    max_upload_mb: int = 15
    master_key_hex: str
    audit_key_hex: str
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')

settings = Settings()
for value, label in [(settings.master_key_hex, 'MASTER_KEY_HEX'), (settings.audit_key_hex, 'AUDIT_KEY_HEX')]:
    try:
        if len(bytes.fromhex(value)) != 32: raise ValueError()
    except ValueError:
        raise RuntimeError(f'{label} must contain 64 hexadecimal characters; generate a random 32-byte key')
if settings.master_key_hex == settings.audit_key_hex:
    raise RuntimeError('Encryption and audit keys must be different')
