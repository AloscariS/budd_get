"""budd_get ASGI application."""

from fastapi import FastAPI

from app.auth.router import router as auth_router
from app.budgeting.router import router as budgeting_router
from app.investments import router as investments_router

app = FastAPI(title="budd_get", version="0.1.0")
app.include_router(auth_router)
app.include_router(budgeting_router)
app.include_router(investments_router)


@app.get("/api/health")
def health():
    """Report process readiness."""
    return {"status": "ok"}
