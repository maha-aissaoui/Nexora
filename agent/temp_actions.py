
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

from agent.actions import authenticate


router = APIRouter(
    prefix="/agent/temp",
    tags=["Temporary Files Recovery"],
    dependencies=[Depends(authenticate)]
)

# Dossier de laboratoire autorise
TEMP_DIR = Path("/tmp/nexora-lab-temp")


def get_temp_files():
    if not TEMP_DIR.is_dir() or TEMP_DIR.is_symlink():
        raise HTTPException(
            status_code=404,
            detail="Dossier temporaire introuvable ou invalide"
        )

    return [
        file
        for file in TEMP_DIR.iterdir()
        if (
            file.suffix == ".tmp"
            and file.is_file()
            and not file.is_symlink()
        )
    ]


@router.get("/check")
def check_directory():
    files = get_temp_files()

    return {
        "directory": str(TEMP_DIR),
        "exists": True,
        "files_count": len(files),
        "files": sorted(file.name for file in files),
        "needs_cleanup": len(files) > 0
    }


@router.post("/clean")
def clean_temp():
    files = get_temp_files()

    deleted = []

    for file in files:
        try:
            file.unlink()
            deleted.append(file.name)

        except OSError as exc:
            raise HTTPException(
                status_code=500,
                detail=f"Echec suppression: {file.name}"
            ) from exc

    return {
        "directory": str(TEMP_DIR),
        "success": True,
        "deleted_count": len(deleted),
        "deleted_files": sorted(deleted)
    }


@router.get("/verify")
def verify_directory():
    files = get_temp_files()

    return {
        "directory": str(TEMP_DIR),
        "clean": len(files) == 0,
        "remaining_count": len(files),
        "remaining_files": sorted(
            file.name for file in files
        )
    }
