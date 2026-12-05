
from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from backend.shared.database import incidents_collection
from backend.shared.service_names import service_name_variants
from backend.incidents.schemas import IncidentCreate


SERVICE_HEALTH_APPS = {
    "rh-service": "rh",
    "compta-service": "compta",
}
SERVICE_HEALTH_INCIDENT_TYPES = {
    "SERVICE_STOPPED",
    "HEALTH_CHECK_FAILED",
    "APP_UNREACHABLE",
}


def create_or_update_incident(data: IncidentCreate):

    now = datetime.now(timezone.utc)

    # Identifier un incident ouvert identique
    query = {
        "host_id": data.host_id,
        "service": data.service,
        "type": data.type,
        "status": "OPEN"
    }

    # Chercher un incident existant
    existing = incidents_collection.find_one(query)

    if existing:

        # Actualiser l'incident
        incidents_collection.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "last_seen_at": now,
                    "observed_status": data.observed_status
                },
                "$addToSet": {
                    "observations": {
                        "at": data.observed_at,
                        "state": data.observed_status,
                        "details": data.details
                    }
                }
            }
        )

        updated = incidents_collection.find_one(
            {"_id": existing["_id"]}
        )

        return format_incident(updated), False

    # Créer un nouvel incident
    incident = {
        "incident_id": f"INC-{uuid4().hex[:8].upper()}",
        "host_id": data.host_id,
        "service": data.service,
        "type": data.type,
        "observed_status": data.observed_status,
        "status": "OPEN",
        "observations": [
            {
                "at": data.observed_at,
                "state": data.observed_status,
                "details": data.details
            }
        ],
        "created_at": now,
        "last_seen_at": now
    }

    try:
        result = incidents_collection.insert_one(incident)

        incident["_id"] = result.inserted_id

        return format_incident(incident), True

    except DuplicateKeyError:
        # Une autre requête a créé le même incident
        existing = incidents_collection.find_one(query)

        if existing is None:
            raise

        incidents_collection.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {"last_seen_at": now},
                "$addToSet": {
                    "observations": {
                        "at": data.observed_at,
                        "state": data.observed_status,
                        "details": data.details
                    }
                }
            }
        )

        updated = incidents_collection.find_one(
            {"_id": existing["_id"]}
        )

        return format_incident(updated), False


def format_incident(incident):

    incident["id"] = str(incident.pop("_id"))

    return incident


def get_incidents(service=None, type=None, status=None):

    filters = {}

    if service:
        filters["service"] = service

    if type:
        filters["type"] = type

    if status:
        filters["status"] = status

    incidents = incidents_collection.find(filters).sort(
        "created_at", -1
    )

    return [format_incident(i) for i in incidents]


def get_incident_by_id(incident_id):

    if not ObjectId.is_valid(incident_id):
        return None

    incident = incidents_collection.find_one(
        {"_id": ObjectId(incident_id)}
    )

    if incident is None:
        return None

    return format_incident(incident)


def get_open_service_incidents():
    """Return open incidents whose recovery can be confirmed by a service probe."""
    return list(incidents_collection.find({
        "status": "OPEN",
        "$or": [
            {
                "service": service,
                "type": {"$in": sorted(SERVICE_HEALTH_INCIDENT_TYPES)},
            }
            for service in SERVICE_HEALTH_APPS
        ],
    }))


def is_confirmed_service_health(service, systemd_response, health_response):
    """Require a fresh active systemd state and a successful app health probe."""
    app = SERVICE_HEALTH_APPS.get(service)
    return (
        app is not None
        and isinstance(systemd_response, dict)
        and systemd_response.get("service") == service
        and systemd_response.get("active") is True
        and systemd_response.get("state") == "active"
        and isinstance(health_response, dict)
        and health_response.get("app") == app
        and health_response.get("reachable") is True
        and health_response.get("http_status") == 200
        and health_response.get("healthy") is True
    )


def _resolve_open_incident(
    incident,
    *,
    resolved_at,
    resolution_source,
    verification,
    execution_id=None,
):
    if incident.get("status") != "OPEN" or incident.get("_id") is None:
        return False

    query = {
        "_id": incident["_id"],
        "status": "OPEN",
    }
    if "last_seen_at" in incident:
        query["last_seen_at"] = incident["last_seen_at"]
    else:
        query["last_seen_at"] = {"$exists": False}

    details = {
        "resolution_source": resolution_source,
        **verification,
    }
    if execution_id is not None:
        details["execution_id"] = execution_id

    update = {
        "$set": {
            "status": "RESOLVED",
            "observed_status": "healthy",
            "last_seen_at": resolved_at,
            "resolved_at": resolved_at,
            "resolution_source": resolution_source,
            "resolution_execution_id": execution_id,
        },
        "$push": {
            "observations": {
                "at": resolved_at,
                "state": "HEALTHY",
                "details": details,
            }
        },
    }
    result = incidents_collection.update_one(query, update)
    return result.matched_count == 1


def resolve_incident_for_execution(
    incident_id,
    service,
    incident_type,
    execution_id,
    verification,
):
    """Resolve only a still-open incident matching this verified workflow."""
    if not execution_id or not isinstance(verification, dict) or not verification:
        return False

    service_variants = service_name_variants(service)
    service_filter = (
        {"$in": list(service_variants)}
        if len(service_variants) > 1
        else service_variants[0]
    )
    incident = incidents_collection.find_one({
        "incident_id": incident_id,
        "service": service_filter,
        "type": incident_type,
        "status": "OPEN",
    })
    if incident is None:
        return False

    return _resolve_open_incident(
        incident,
        resolved_at=datetime.now(timezone.utc),
        resolution_source="workflow",
        verification=verification,
        execution_id=execution_id,
    )


def resolve_manual_recovery(
    incident,
    systemd_response,
    health_response,
    observed_at=None,
):
    """Resolve an open service incident after a current, positive health probe."""
    if (
        incident.get("status") != "OPEN"
        or incident.get("type") not in SERVICE_HEALTH_INCIDENT_TYPES
        or not is_confirmed_service_health(
            incident.get("service"),
            systemd_response,
            health_response,
        )
    ):
        return False

    return _resolve_open_incident(
        incident,
        resolved_at=observed_at or datetime.now(timezone.utc),
        resolution_source="manual_health_check",
        verification={
            "systemd_state": systemd_response["state"],
            "http_status": health_response["http_status"],
            "app": health_response["app"],
        },
    )
