
from fastapi import APIRouter

from backend.suggestions.service import (
    get_incident_suggestions
)

router = APIRouter(
    prefix="/api/suggestions",
    tags=["Suggestions"]
)


@router.get("/incident/{incident_id}")
def suggest_for_incident(incident_id: str):
    return get_incident_suggestions(incident_id)
