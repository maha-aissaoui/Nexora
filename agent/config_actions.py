
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

from agent.actions import authenticate


router = APIRouter(
    prefix="/agent/config",
    tags=["Configuration Recovery"],
    dependencies=[Depends(authenticate)]
)

CONFIG_DIR = (
    Path(__file__).resolve().parent.parent
    / "demo_apps"
    / "rh"
    / "config"
)

CONFIG_FILE = CONFIG_DIR / "rh_config.json"

# Reference valide, creee pendant l'etape 15.1.
REFERENCE_FILE = CONFIG_DIR / "rh_config.backup.json"

# Sauvegarde de la configuration courante.
# Ne jamais ecraser REFERENCE_FILE.
CURRENT_BACKUP = CONFIG_DIR / "rh_config.before_restore.json"


def validate_config(path: Path):
    try:
        with path.open(
            "r",
            encoding="utf-8"
        ) as file:
            config = json.load(file)

    except (OSError, json.JSONDecodeError):
        return False

    return (
        isinstance(config, dict)
        and config.get("service_name") == "rh"
        and type(config.get("enabled")) is bool
        and config["enabled"] is True
        and type(config.get("max_employees")) is int
        and config["max_employees"] > 0
    )


@router.get("/rh/check")
def check_config():
    valid = validate_config(CONFIG_FILE)

    return {
        "service": "rh",
        "valid": valid,
        "config_file": str(CONFIG_FILE)
    }


@router.post("/rh/backup")
def backup_current_config():
    if not CONFIG_FILE.is_file():
        raise HTTPException(
            404,
            "Configuration actuelle introuvable"
        )

    try:
        shutil.copy2(CONFIG_FILE, CURRENT_BACKUP)
    except OSError as exc:
        raise HTTPException(
            500,
            "Impossible de sauvegarder la configuration"
        ) from exc

    return {
        "service": "rh",
        "success": True,
        "backup_file": str(CURRENT_BACKUP),
        "created_at": datetime.now(
            timezone.utc
        ).isoformat()
    }


@router.post("/rh/restore")
def restore_config():
    if not validate_config(REFERENCE_FILE):
        raise HTTPException(
            409,
            "Configuration de reference invalide"
        )

    try:
        shutil.copy2(REFERENCE_FILE, CONFIG_FILE)
    except OSError as exc:
        raise HTTPException(
            500,
            "Impossible de restaurer la configuration"
        ) from exc

    return {
        "service": "rh",
        "success": validate_config(CONFIG_FILE),
        "restored_from": str(REFERENCE_FILE)
    }
