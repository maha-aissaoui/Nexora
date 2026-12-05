
import json
import subprocess
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

from agent.actions import authenticate

router = APIRouter(
    prefix="/agent/jobs",
    tags=["Jobs"]
)

JOBS = {
    "daily-report": "compta-daily-report.service"
}

REPORT_PATH = Path("/tmp/nexora-daily-report.json")
FAILURE_MARKER_PATH = Path("/tmp/nexora-daily-report-fail")

def get_job(name: str):
    if name not in JOBS:
        raise HTTPException(403, "Job interdit")
    return JOBS[name]


def run_command(args):
    try:
        result = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=30,
            check=False
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Commande expiree")
    except OSError as exc:
        raise HTTPException(500, str(exc))

    return result


@router.get("/{name}/status")
def job_status(name: str, _=Depends(authenticate)):
    unit = get_job(name)

    result = run_command([
        "/usr/bin/systemctl",
        "show", unit,
        "-p", "ActiveState",
        "-p", "Result",
        "-p", "ExecMainStatus"
    ])

    if result.returncode != 0:
        raise HTTPException(500, "Lecture statut impossible")

    return {
        "job": name,
        "details": result.stdout
    }


@router.get("/{name}/logs")
def job_logs(name: str, _=Depends(authenticate)):
    unit = get_job(name)

    result = run_command([
        "/usr/bin/journalctl",
        "-u", unit,
        "-n", "30",
        "--no-pager"
    ])

    if result.returncode != 0:
        raise HTTPException(500, "Lecture logs impossible")

    return {
        "job": name,
        "logs": result.stdout[-12000:]
    }


@router.post("/{name}/run")
def run_job(name: str, _=Depends(authenticate)):
    unit = get_job(name)

    if name == "daily-report":
        try:
            FAILURE_MARKER_PATH.unlink()
        except FileNotFoundError:
            pass
        except OSError as exc:
            raise HTTPException(
                500,
                "Suppression du fichier de simulation impossible"
            ) from exc

    # Ne pas considérer un ancien rapport comme nouveau.
    if REPORT_PATH.exists():
        REPORT_PATH.unlink()

    result = run_command([
        "/usr/bin/sudo",
        "-n",
        "/usr/bin/systemctl",
        "start",
        unit
    ])

    return {
        "job": name,
        "command_success": result.returncode == 0,
        "success": result.returncode == 0,
        "error": result.stderr[-2000:]
    }


@router.get("/{name}/report")
def verify_report(name: str, _=Depends(authenticate)):
    get_job(name)

    if not REPORT_PATH.is_file():
        return {
            "job": name,
            "report_exists": False,
            "valid_json": False,
            "report": None
        }

    try:
        report = json.loads(
            REPORT_PATH.read_text(encoding="utf-8")
        )
    except (OSError, UnicodeError, json.JSONDecodeError):
        return {
            "job": name,
            "report_exists": True,
            "valid_json": False,
            "report": None
        }

    return {
        "job": name,
        "report_exists": True,
        "valid_json": isinstance(report, dict),
        "report": report
    }
