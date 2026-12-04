
from fastapi import FastAPI

from backend.shared.database import check_database_connection
from backend.incidents.router import router as incidents_router
from backend.workflows.router import router as workflows_router
from backend.executions.router import router as executions_router
from backend.suggestions.router import router as suggestions_router

app = FastAPI(
    title="FixOps Backend API",
    description="Central API for incident management",
    version="1.0.0"
)


# Vérifier MongoDB au démarrage
@app.on_event("startup")
def startup_event():
    check_database_connection()

# Enregistrer les routes Workflows
app.include_router(workflows_router)
app.include_router(executions_router)
app.include_router(suggestions_router)

# Endpoint de santé du Backend
@app.get("/api/health", tags=["Health"])
def health_check():

    return {
        "status": "ok",
        "service": "FixOps Backend"
    }


# Enregistrer les routes Incidents
app.include_router(incidents_router)


# Page d'accueil
@app.get("/")
def root():

    return {
        "message": "Welcome to FixOps Backend"
    }
  