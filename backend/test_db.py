from sqlalchemy import text
from app.database import engine
try:
    with engine.connect() as conn:
        print('Connected successfully!',conn.execute(text('select current_database(), current_user')).one())
except Exception as exc:
    print('Connection failed:',exc)
