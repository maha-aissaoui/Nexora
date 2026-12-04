
import asyncio
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse

from backend.agent_client import (
    AgentClientError,
    check_health,
    get_service_status,
)
from backend.incidents.schemas import IncidentCreate
from backend.incidents.service import (
    SERVICE_HEALTH_APPS,
    create_or_update_incident,
    get_open_service_incidents,
    get_incidents,
    get_incident_by_id,
    resolve_manual_recovery,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/incidents",
    tags=["Incidents"]
)


async def _resolve_manually_recovered_incidents():
    incidents = get_open_service_incidents()
    by_service = {}
    for incident in incidents:
        by_service.setdefault(incident["service"], []).append(incident)

    for service, open_incidents in by_service.items():
        app = SERVICE_HEALTH_APPS[service]
        try:
            systemd_response, health_response = await asyncio.gather(
                get_service_status(service),
                check_health(app),
            )
        except AgentClientError as exc:
            logger.warning(
                "Could not verify manual recovery for %s: %s",
                service,
                exc,
            )
            continue

        observed_at = datetime.now(timezone.utc)
        for incident in open_incidents:
            if resolve_manual_recovery(
                incident,
                systemd_response,
                health_response,
                observed_at=observed_at,
            ):
                logger.info(
                    "Incident %s resolved after a confirmed manual recovery",
                    incident.get("incident_id"),
                )


# 1. Créer ou actualiser un incident
@router.post("")
def create_incident(data: IncidentCreate):

    incident, created = create_or_update_incident(data)

    response_status = (
        status.HTTP_201_CREATED
        if created
        else status.HTTP_200_OK
    )

    return JSONResponse(
        status_code=response_status,
        content=jsonable_encoder(incident)
    )


# 2. Lister et filtrer les incidents
@router.get("")
async def list_incidents(
    service: str = None,
    type: str = None,
    status: str = None
):
    await _resolve_manually_recovered_incidents()

    return get_incidents(
        service=service,
        type=type,
        status=status
    )


# 3. Récupérer un incident par son ID
@router.get("/{id}")
def read_incident(id: str):

    incident = get_incident_by_id(id)

    if incident is None:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    return incident
