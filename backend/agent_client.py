import os
from pathlib import Path

import httpx


def _load_env_file(path: Path) -> None:
    if not path.is_file():
        return

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


_load_env_file(Path(__file__).resolve().parent / ".env")


AGENT_URL = os.getenv(
    "NEXORA_AGENT_URL",
    "http://192.168.56.101:8001"
).rstrip("/")

AGENT_TOKEN = os.getenv("Nexora_AGENT_TOKEN")


class AgentClientError(Exception):
    pass


async def call_agent(method: str, path: str) -> dict:
    if not AGENT_TOKEN:
        raise AgentClientError("NEXORA_AGENT_TOKEN manquant")

    if not path.startswith("/agent/"):
        raise AgentClientError("Chemin Agent interdit")

    headers = {"X-Agent-Key": AGENT_TOKEN}

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.request(
                method=method,
                url=f"{AGENT_URL}{path}",
                headers=headers,
            )
            response.raise_for_status()
            return response.json()

    except httpx.HTTPError as exc:
        raise AgentClientError(
            f"Erreur communication Agent: {exc}"
        ) from exc


async def get_service_status(name: str) -> dict:
    if name not in {"rh-service", "compta-service"}:
        raise AgentClientError("Service interdit")
    return await call_agent(
        "GET", f"/agent/services/{name}/status"
    )


async def restart_service(name: str) -> dict:
    if name not in {"rh-service", "compta-service"}:
        raise AgentClientError("Service interdit")
    return await call_agent(
        "POST", f"/agent/services/{name}/restart"
    )


async def check_health(name: str) -> dict:
    if name not in {"rh", "compta"}:
        raise AgentClientError("Application interdite")
    return await call_agent(
        "GET", f"/agent/apps/{name}/health"
    )


# Actions Daily Report — Personne 2

ALLOWED_JOBS = {"daily-report"}


def validate_job(name: str):
    if name not in ALLOWED_JOBS:
        raise AgentClientError("Job interdit")


async def get_job_status(name: str) -> dict:
    validate_job(name)

    return await call_agent(
        "GET",
        f"/agent/jobs/{name}/status"
    )


async def get_job_logs(name: str) -> dict:
    validate_job(name)

    return await call_agent(
        "GET",
        f"/agent/jobs/{name}/logs"
    )


async def run_job(name: str) -> dict:
    validate_job(name)

    return await call_agent(
        "POST",
        f"/agent/jobs/{name}/run"
    )


async def verify_report(name: str) -> dict:
    validate_job(name)

    return await call_agent(
        "GET",
        f"/agent/jobs/{name}/report"
    )
# Configuration Recovery — RH

async def check_config() -> dict:
    return await call_agent(
        "GET",
        "/agent/config/rh/check"
    )


async def backup_config() -> dict:
    return await call_agent(
        "POST",
        "/agent/config/rh/backup"
    )


async def restore_config() -> dict:
    return await call_agent(
        "POST",
        "/agent/config/rh/restore"
    )


# ============================================================
# TEMPORARY FILES RECOVERY
# ============================================================

async def check_directory() -> dict:
    return await call_agent(
        "GET",
        "/agent/temp/check"
    )


async def clean_temp() -> dict:
    return await call_agent(
        "POST",
        "/agent/temp/clean"
    )


async def verify_directory() -> dict:
    return await call_agent(
        "GET",
        "/agent/temp/verify"
    )
