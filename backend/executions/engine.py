
import logging
from datetime import datetime, timezone
from uuid import uuid4
import asyncio

from fastapi import HTTPException
from pymongo import ReturnDocument

from backend.shared.database import executions_collection, incidents_collection
from backend.shared.service_names import service_names_match
from backend.incidents.service import resolve_incident_for_execution
from backend.workflows.service import get_workflow
from backend.agent_client import (
    AgentClientError,
    restart_service,
    check_health,
    get_job_status,
    get_job_logs,
    run_job,
    verify_report,
    check_config,
    backup_config,
    restore_config,
    check_directory,
    clean_temp,
    verify_directory,
)

logger = logging.getLogger(__name__)


# ============================================================
# CONFIGURATION
# ============================================================

RECOVERY_RH_ID = "WF-RECOVERY-RH"
DAILY_REPORT_ID = "WF-DAILY-REPORT-RECOVERY"
CONFIG_RECOVERY_ID = "WF-CONFIG-RECOVERY"
TEMP_RECOVERY_ID = "WF-TEMP-RECOVERY"

RESOLVABLE_INCIDENTS = {
    RECOVERY_RH_ID: ("rh-service", "SERVICE_STOPPED"),
    DAILY_REPORT_ID: ("compta-daily-report.service", "JOB_FAILED"),
    CONFIG_RECOVERY_ID: ("rh-service", "HEALTH_CHECK_FAILED"),
    TEMP_RECOVERY_ID: ("compta-daily-report.service", "JOB_FAILED"),
}

# Parametres autorises pour chaque workflow.
# Aucune commande arbitraire ne peut etre executee.

WORKFLOW_STEPS = {
    RECOVERY_RH_ID: [
        {
            "action": "RESTART_SERVICE",
            "params": {"service": "rh-service"}
        },
        {
            "action": "CHECK_HEALTH",
            "params": {"app": "rh"}
        }
    ],

    DAILY_REPORT_ID: [
        {
            "action": "CHECK_JOB_RESULT",
            "params": {"job": "daily-report"}
        },
        {
            "action": "GET_LOGS",
            "params": {"job": "daily-report"}
        },
        {
            "action": "REQUEST_APPROVAL",
            "params": {}
        },
        {
            "action": "RUN_PREDEFINED_JOB",
            "params": {"job": "daily-report"}
        },
        {
            "action": "VERIFY_REPORT",
            "params": {"job": "daily-report"}
        }
    ],

    CONFIG_RECOVERY_ID: [
        {
            "action": "CHECK_CONFIG",
            "params": {"service": "rh"}
        },
        {
            "action": "BACKUP_CURRENT_CONFIG",
            "params": {"service": "rh"}
        },
        {
            "action": "REQUEST_APPROVAL",
            "params": {}
        },
        {
            "action": "RESTORE_CONFIG",
            "params": {"service": "rh"}
        },
        {
            "action": "RESTART_SERVICE",
            "params": {"service": "rh-service"}
        },
        {
            "action": "CHECK_HEALTH",
            "params": {"app": "rh"}
        }
    ],

    TEMP_RECOVERY_ID: [
        {
            "action": "CHECK_DIRECTORY",
            "params": {}
        },
        {
            "action": "REQUEST_APPROVAL",
            "params": {}
        },
        {
            "action": "CLEAN_TEMP",
            "params": {}
        },
        {
            "action": "VERIFY_DIRECTORY",
            "params": {}
        },
        {
            "action": "RUN_PREDEFINED_JOB",
            "params": {"job": "daily-report"}
        }
    ]
}

RECOVERY_RH_TRIGGER = {
    "service": "rh-service",
    "type": "SERVICE_STOPPED"
}


# ============================================================
# UTILITAIRES
# ============================================================

def now():
    return datetime.now(timezone.utc)


def clean(document):
    if document is None:
        return None

    document.pop("_id", None)
    return document


def get_execution(execution_id):
    execution = executions_collection.find_one(
        {"execution_id": execution_id}
    )

    if not execution:
        raise HTTPException(
            404,
            "Execution introuvable"
        )

    return clean(execution)


def list_executions():
    cursor = executions_collection.find(
        {},
        {"_id": 0}
    ).sort("created_at", -1)

    return list(cursor)


def validate_workflow(workflow):
    workflow_id = workflow.get("workflow_id")

    if not workflow.get("enabled"):
        raise HTTPException(
            400,
            "Workflow non active"
        )

    if workflow.get("mode") != "SUGGESTION":
        raise HTTPException(
            400,
            "Mode interdit : SUGGESTION uniquement"
        )

    if workflow_id not in WORKFLOW_STEPS:
        raise HTTPException(
            400,
            "Workflow non encore pris en charge"
        )

    if workflow.get("steps") != WORKFLOW_STEPS[workflow_id]:
        raise HTTPException(
            400,
            "Etapes ou parametres non autorises"
        )

    # Conserver la validation initiale de Recovery RH.
    if workflow_id == RECOVERY_RH_ID:
        if workflow.get("trigger") != RECOVERY_RH_TRIGGER:
            raise HTTPException(
                400,
                "Trigger Recovery RH invalide"
            )

    # Daily Report : le trigger doit etre defini.
    if workflow_id == DAILY_REPORT_ID:
        trigger = workflow.get("trigger")
        if not isinstance(trigger, dict) or not trigger:
            raise HTTPException(
                400,
                "Trigger Daily Report manquant"
            )

    # Configuration Recovery : declencheur obligatoire.
    if workflow_id == CONFIG_RECOVERY_ID:
        trigger = workflow.get("trigger")
        if not isinstance(trigger, dict) or not trigger:
            raise HTTPException(
                400,
                "Trigger Configuration Recovery manquant"
            )

    # Temporary Files Recovery : declencheur obligatoire.
    if workflow_id == TEMP_RECOVERY_ID:
        trigger = workflow.get("trigger")
        if not isinstance(trigger, dict) or not trigger:
            raise HTTPException(
                400,
                "Trigger Temporary Files Recovery manquant"
            )


def job_finished_successfully(response):
    """
    Les jobs systemd Type=oneshot peuvent etre inactive
    apres une execution reussie.
    On verifie Result et ExecMainStatus, pas ActiveState.
    """

    details = response.get("details", "")

    if not isinstance(details, str):
        return False

    values = {}

    for line in details.splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()

    return (
        values.get("Result") == "success"
        and values.get("ExecMainStatus") == "0"
    )


def report_is_valid(response):
    """
    Verifie a la fois la presence du fichier JSON
    et son contenu metier attendu pour la demo.
    """

    if response.get("report_exists") is not True:
        return False

    if response.get("valid_json") is not True:
        return False

    report = response.get("report")

    if not isinstance(report, dict):
        return False

    return (
        report.get("status") == "success"
        and report.get("total_invoices") == 3
        and report.get("total_amount") == 900
        and report.get("currency") == "TND"
        and isinstance(report.get("generated_at"), str)
    )


# ============================================================
# CREATION EXECUTION
# ============================================================

def validate_incident_for_workflow(incident_id, workflow):
    """Valider l'incident metier et sa correspondance au workflow."""
    incident = incidents_collection.find_one({
        "incident_id": incident_id,
        "status": "OPEN"
    })

    if incident is None:
        raise HTTPException(
            status_code=404,
            detail="Incident ouvert introuvable"
        )

    trigger = workflow.get("trigger", {})

    if (
        not service_names_match(
            incident.get("service"),
            trigger.get("service"),
        )
        or incident.get("type") != trigger.get("type")
    ):
        raise HTTPException(
            status_code=400,
            detail="Workflow incompatible avec cet incident"
        )

    # La configuration ne peut etre deduite d'un simple health-check KO.
    # La suggestion correspondante exige la confirmation de cette cause.
    if workflow.get("workflow_id") == CONFIG_RECOVERY_ID:
        observations = incident.get("observations", [])
        config_confirmed = any(
            isinstance(obs, dict)
            and isinstance(obs.get("details"), dict)
            and obs["details"].get("config_invalid") is True
            for obs in observations
        )
        if not config_confirmed:
            raise HTTPException(
                status_code=400,
                detail="Configuration invalide non confirmee pour cet incident"
            )

    return incident


def create_execution(data):
    workflow = get_workflow(data.workflow_id)

    validate_workflow(workflow)

    if data.incident_id is None:
        if data.workflow_id != TEMP_RECOVERY_ID:
            raise HTTPException(
                status_code=400,
                detail="Les executions sans incident sont reservees au workflow de laboratoire",
            )
    else:
        validate_incident_for_workflow(
            data.incident_id,
            workflow
        )

    execution = {
        "execution_id": str(uuid4()),
        "workflow_id": workflow["workflow_id"],
        "workflow_version": workflow["version"],
        "incident_id": data.incident_id,
        "status": "PENDING_APPROVAL",
        "steps": [],
        "notification": None,
        "created_at": now(),
        "started_at": None,
        "finished_at": None
    }

    executions_collection.insert_one(execution)

    return clean(execution)


# ============================================================
# EXECUTION DES ACTIONS
# ============================================================

async def execute_action(action, params):
    """
    Retourne (success, response).

    Les actions CHECK_JOB_RESULT et GET_LOGS sont
    diagnostiques : leur succes signifie que
    l'information a ete recuperee correctement.

    Ce n'est pas la meme chose que dire que le job
    est deja en bon etat.
    """

    # --------------------------------------------------------
    # RECOVERY RH
    # --------------------------------------------------------

    if action == "RESTART_SERVICE":
        response = await restart_service(
            params["service"]
        )

        success = response.get("success") is True

        return success, response

    if action == "CHECK_HEALTH":
        response = {}

        for attempt in range(5):
            response = await check_health(
                params["app"]
            )

            if response.get("healthy") is True:
                break

            if attempt < 4:
                await asyncio.sleep(1)

        success = response.get("healthy") is True

        return success, response

    # --------------------------------------------------------
    # DAILY REPORT RECOVERY
    # --------------------------------------------------------

    if action == "CHECK_JOB_RESULT":
        response = await get_job_status(
            params["job"]
        )

        # Lecture du diagnostic reussie.
        # Le job lui-meme peut etre en echec.
        success = (
            isinstance(response, dict)
            and response.get("job") == params["job"]
            and isinstance(response.get("details"), str)
        )

        return success, response

    if action == "GET_LOGS":
        response = await get_job_logs(
            params["job"]
        )

        success = (
            isinstance(response, dict)
            and response.get("job") == params["job"]
            and isinstance(response.get("logs"), str)
        )

        return success, response

    if action == "REQUEST_APPROVAL":
        # Le technicien a deja approuve cette execution
        # via l'endpoint /approve, avant cette boucle.
        response = {
            "approved": True,
            "message": (
                "Confirmation humaine recue "
                "avant le lancement du workflow"
            )
        }

        return True, response

    if action == "RUN_PREDEFINED_JOB":
        # Cette fonction n'est appelee qu'apres
        # la confirmation humaine.
        launch_response = await run_job(
            params["job"]
        )

        if (
            not isinstance(launch_response, dict)
            or launch_response.get("success") is not True
        ):
            error = (
                launch_response.get("error")
                if isinstance(launch_response, dict)
                else None
            )
            return False, {
                "launch": launch_response,
                "error": error or "Daily Report job could not be started",
            }

        # On controle le resultat reel du service oneshot.
        status_response = await get_job_status(
            params["job"]
        )

        success = job_finished_successfully(
            status_response
        )

        response = {
            "launch": launch_response,
            "job_status": status_response
        }
        if not success:
            response["error"] = "Daily Report job did not finish successfully"

        return success, response

    if action == "VERIFY_REPORT":
        response = await verify_report(
            params["job"]
        )

        success = report_is_valid(response)
        if not success:
            response["error"] = "Daily Report output is missing or invalid"

        return success, response

    # --------------------------------------------------------
    # CONFIGURATION RECOVERY
    # --------------------------------------------------------

    if action == "CHECK_CONFIG":
        response = await check_config()

        # Le diagnostic a reussi si le statut de validite
        # est connu, meme si la configuration est invalide.
        success = (
            isinstance(response, dict)
            and response.get("service") == "rh"
            and isinstance(response.get("valid"), bool)
        )
        return success, response

    if action == "BACKUP_CURRENT_CONFIG":
        response = await backup_config()
        success = response.get("success") is True
        return success, response

    if action == "RESTORE_CONFIG":
        response = await restore_config()
        success = response.get("success") is True
        return success, response

    # --------------------------------------------------------
    # TEMPORARY FILES RECOVERY
    # --------------------------------------------------------

    if action == "CHECK_DIRECTORY":
        response = await check_directory()
        success = (
            isinstance(response, dict)
            and response.get("exists") is True
            and type(response.get("files_count")) is int
        )
        return success, response

    if action == "CLEAN_TEMP":
        response = await clean_temp()
        success = response.get("success") is True
        return success, response

    if action == "VERIFY_DIRECTORY":
        response = await verify_directory()
        success = (
            response.get("clean") is True
            and response.get("remaining_count") == 0
        )
        return success, response

    return False, {
        "error": "Action non implementee"
    }


def _workflow_resolution_evidence(execution, workflow):
    workflow_id = execution.get("workflow_id")
    if not isinstance(workflow_id, str):
        return None

    incident_target = RESOLVABLE_INCIDENTS.get(workflow_id)
    if (
        execution.get("status") != "SUCCEEDED"
        or not execution.get("incident_id")
        or workflow.get("workflow_id") != workflow_id
        or incident_target is None
    ):
        return None

    service, incident_type = incident_target
    trigger = workflow.get("trigger")
    if (
        not isinstance(trigger, dict)
        or set(trigger) != {"service", "type"}
        or not service_names_match(trigger.get("service"), service)
        or trigger.get("type") != incident_type
    ):
        return None

    steps = execution.get("steps")
    expected_steps = WORKFLOW_STEPS[workflow_id]
    if not isinstance(steps, list) or len(steps) != len(expected_steps):
        return None

    for actual, expected in zip(steps, expected_steps):
        if (
            not isinstance(actual, dict)
            or actual.get("action") != expected["action"]
            or actual.get("params") != expected["params"]
            or actual.get("status") != "SUCCEEDED"
            or not isinstance(actual.get("result"), dict)
        ):
            return None

    results = {step["action"]: step["result"] for step in steps}

    def service_is_active(action):
        result = results[action]
        return (
            result.get("service") == "rh-service"
            and result.get("success") is True
            and result.get("command_success") is True
            and result.get("state") == "active"
        )

    def app_is_healthy(action, app):
        result = results[action]
        return (
            result.get("app") == app
            and result.get("reachable") is True
            and result.get("http_status") == 200
            and result.get("healthy") is True
        )

    def job_is_healthy():
        result = results["RUN_PREDEFINED_JOB"].get("job_status")
        return (
            isinstance(result, dict)
            and result.get("job") == "daily-report"
            and job_finished_successfully(result)
        )

    if workflow_id == RECOVERY_RH_ID:
        if not service_is_active("RESTART_SERVICE") or not app_is_healthy(
            "CHECK_HEALTH", "rh"
        ):
            return None
        return {
            "systemd_state": "active",
            "http_status": 200,
            "app": "rh",
        }

    if workflow_id == CONFIG_RECOVERY_ID:
        if (
            results["RESTORE_CONFIG"].get("success") is not True
            or not service_is_active("RESTART_SERVICE")
            or not app_is_healthy("CHECK_HEALTH", "rh")
        ):
            return None
        return {
            "systemd_state": "active",
            "http_status": 200,
            "app": "rh",
            "configuration_restored": True,
        }

    if workflow_id == DAILY_REPORT_ID:
        report = results["VERIFY_REPORT"]
        if not job_is_healthy() or not report_is_valid(report):
            return None
        return {
            "job": "daily-report",
            "job_result": "success",
            "report_status": "success",
        }

    if workflow_id == TEMP_RECOVERY_ID:
        directory = results["VERIFY_DIRECTORY"]
        if (
            results["CLEAN_TEMP"].get("success") is not True
            or directory.get("clean") is not True
            or directory.get("remaining_count") != 0
            or not job_is_healthy()
        ):
            return None
        return {
            "directory_clean": True,
            "remaining_count": 0,
            "job": "daily-report",
            "job_result": "success",
        }

    return None


def _resolve_incident_after_success(execution, workflow):
    verification = _workflow_resolution_evidence(execution, workflow)
    if verification is None:
        return False

    service, incident_type = RESOLVABLE_INCIDENTS[execution["workflow_id"]]
    return resolve_incident_for_execution(
        execution["incident_id"],
        service,
        incident_type,
        execution["execution_id"],
        verification,
    )


# ============================================================
# APPROBATION ET LANCEMENT
# ============================================================

async def approve_execution(execution_id):
    """
    Une execution doit etre en PENDING_APPROVAL.

    La transition atomique empeche de lancer deux fois
    la meme execution via deux requetes concurrentes.
    """

    execution = executions_collection.find_one_and_update(
        {
            "execution_id": execution_id,
            "status": "PENDING_APPROVAL"
        },
        {
            "$set": {
                "status": "RUNNING",
                "started_at": now()
            }
        },
        return_document=ReturnDocument.AFTER
    )

    if execution is None:
        raise HTTPException(
            409,
            "Execution introuvable ou deja traitee"
        )

    workflow = get_workflow(
        execution["workflow_id"]
    )

    # Ne jamais executer une definition modifiee,
    # desactivee ou devenue non autorisee.
    try:
        validate_workflow(workflow)

        if (
            workflow.get("version")
            != execution["workflow_version"]
        ):
            raise ValueError(
                "Version du workflow modifiee"
            )

    except (HTTPException, ValueError) as exc:
        executions_collection.update_one(
            {"execution_id": execution_id},
            {
                "$set": {
                    "status": "FAILED",
                    "notification": (
                        "Workflow modifie, desactive "
                        f"ou invalide : {exc}"
                    ),
                    "finished_at": now()
                }
            }
        )

        return get_execution(execution_id)

    results = []

    for step in workflow["steps"]:
        action = step["action"]
        params = step["params"]

        try:
            success, response = await execute_action(
                action,
                params
            )

        except (
            AgentClientError,
            KeyError,
            ValueError,
            TypeError
        ) as exc:
            response = {
                "error": str(exc)
            }
            success = False

        results.append({
            "action": action,
            "params": params,
            "status": (
                "SUCCEEDED" if success else "FAILED"
            ),
            "result": response,
            "checked_at": now()
        })

        # Historique des etapes dans MongoDB.
        executions_collection.update_one(
            {"execution_id": execution_id},
            {
                "$set": {
                    "steps": results
                }
            }
        )

        if not success:
            executions_collection.update_one(
                {"execution_id": execution_id},
                {
                    "$set": {
                        "status": "FAILED",
                        "notification": (
                            f"Echec de l'action {action}"
                        ),
                        "finished_at": now()
                    }
                }
            )

            # Stop immediat : aucune action suivante.
            return get_execution(execution_id)

    # Toutes les etapes ont reussi.
    executions_collection.update_one(
        {"execution_id": execution_id},
        {
            "$set": {
                "status": "SUCCEEDED",
                "finished_at": now()
            }
        }
    )

    completed_execution = get_execution(execution_id)
    if (
        completed_execution.get("status") == "SUCCEEDED"
        and completed_execution.get("incident_id")
        and not _resolve_incident_after_success(completed_execution, workflow)
    ):
        logger.warning(
            "Execution %s succeeded but incident %s remained open because "
            "recovery evidence was incomplete or the incident was no longer open",
            execution_id,
            completed_execution["incident_id"],
        )
    return completed_execution


# ============================================================
# REFUS DU TECHNICIEN
# ============================================================

def reject_execution(execution_id):
    result = executions_collection.find_one_and_update(
        {
            "execution_id": execution_id,
            "status": "PENDING_APPROVAL"
        },
        {
            "$set": {
                "status": "REJECTED",
                "finished_at": now()
            }
        },
        return_document=ReturnDocument.AFTER
    )

    if not result:
        raise HTTPException(
            409,
            "Execution introuvable ou deja traitee"
        )

    return clean(result)
