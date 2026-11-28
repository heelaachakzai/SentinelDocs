from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from .database import Base, engine
from . import models
from .config import settings
from .routes import auth, documents, audit

@asynccontextmanager
async def lifespan(app:FastAPI):
    Base.metadata.create_all(bind=engine)  # prototype; use Alembic for production
    yield

app=FastAPI(title='SentinelDocs API',version='1.0',lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=[settings.frontend_origin],allow_credentials=True,allow_methods=['GET','POST','PUT','DELETE'],allow_headers=['Content-Type'])
@app.middleware('http')
async def origin_guard(request:Request,call_next):
    if request.method in ('POST','PUT','PATCH','DELETE'):
        origin=request.headers.get('origin')
        if origin and origin != settings.frontend_origin:
            return JSONResponse({'detail':'Untrusted request origin'},status_code=403)
        # Requests without Origin are permitted for CLI/Swagger; restrict in production.
    return await call_next(request)
app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(audit.router)
@app.get('/health')
def health(): return {'status':'ok'}
