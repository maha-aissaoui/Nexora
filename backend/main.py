
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.shared.database import check_database_connection
from backend.incidents.router import router as incidents_router
from backend.workflows.router import router as workflows_router
from backend.executions.router import router as executions_router
from backend.suggestions.router import router as suggestions_router

app = FastAPI(
    title="Nexora Backend API",
    description="Central API for incident management",
    version="1.0.0"
)

# CORS : autorise le frontend React (navigateur) à lire l'API.
# Par défaut : serveur de développement Vite. Pour un autre hôte/port, définir
# la variable d'environnement CORS_ORIGINS (liste séparée par des virgules), ex. :
#   CORS_ORIGINS="http://192.168.56.1:5173,http://localhost:5173"
# Seule la lecture (GET) est ouverte : l'agent de monitoring n'est pas un
# navigateur et n'est donc pas concerné par CORS.
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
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
        "service": "Nexora Backend"
    }


# Enregistrer les routes Incidents
app.include_router(incidents_router)


# Page d'accueil
@app.get("/")
def root():

    return {
        "message": "Welcome to Nexora Backend"
    }
