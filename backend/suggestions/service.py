
from fastapi import HTTPException

from backend.incidents.service import get_incident_by_id
from backend.shared.database import workflows_collection
from backend.shared.service_names import service_name_variants


# Les quatre workflows autorises dans NEXORA
ALLOWED_WORKFLOWS = {
    "WF-RECOVERY-RH",
    "WF-DAILY-REPORT-RECOVERY",
    "WF-CONFIG-RECOVERY",
    "WF-TEMP-RECOVERY",
}


def get_incident_suggestions(incident_id: str):
    # Reutiliser le service de Personne 1
    incident = get_incident_by_id(incident_id)

    if incident is None:
        raise HTTPException(
            status_code=404,
            detail="Incident introuvable"
        )

    if incident.get("status") != "OPEN":
        return {
            "incident_id": incident.get("incident_id"),
            "incident_mongo_id": incident["id"],
            "suggestions": []
        }

    service = incident.get("service")
    incident_type = incident.get("type")

    service_variants = service_name_variants(service)
    service_filter = (
        {"$in": list(service_variants)}
        if len(service_variants) > 1
        else service_variants[0]
    )

    # Le type reste exact ; seul le nom connu du job accepte ses deux formes.
    workflows = workflows_collection.find({
        "enabled": True,
        "mode": "SUGGESTION",
        "trigger.service": service_filter,
        "trigger.type": incident_type,
        "workflow_id": {"$in": list(ALLOWED_WORKFLOWS)}
    }).sort("version", -1)

    suggestions = []
    seen = set()

    for workflow in workflows:
        workflow_id = workflow["workflow_id"]

        # Conserver la version la plus recente
        if workflow_id in seen:
            continue

        seen.add(workflow_id)

        # Eviter de proposer une restauration de config
        # uniquement sur la base d'un health check KO.
        if workflow_id == "WF-CONFIG-RECOVERY":
            observations = incident.get("observations", [])

            config_confirmed = any(
                isinstance(obs.get("details"), dict)
                and obs["details"].get("config_invalid") is True
                for obs in observations
                if isinstance(obs, dict)
            )

            if not config_confirmed:
                continue

        suggestions.append({
            "workflow_id": workflow_id,
            "workflow_version": workflow.get("version"),
            "name": workflow.get("name"),
            "description": workflow.get("description"),
            "mode": "SUGGESTION",
            "reason": (
                f"Incident {incident_type} detecte "
                f"sur {service}"
            ),
            "requires_approval": True
        })

    return {
        "incident_id": incident.get("incident_id"),
        "incident_mongo_id": incident["id"],
        "service": service,
        "type": incident_type,
        "status": incident["status"],
        "suggestions": suggestions
    }
