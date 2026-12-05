
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException

app = FastAPI(title="Nexora RH Service")

FAIL_FILE = Path("/tmp/nexora-rh-unhealthy")
CONFIG_INVALID_HEADER = "X-Nexora-RH-Config-Invalid"

CONFIG_FILE = (
    Path(__file__).resolve().parent
    / "config"
    / "rh_config.json"
)

EMPLOYEES = [
    {"id": 1, "name": "Ahmed", "department": "IT"},
    {"id": 2, "name": "Mariem", "department": "Marketing"},
    {"id": 3, "name": "Yassine", "department": "Comptabilite"}
]


def configuration_error(detail: str) -> HTTPException:
    return HTTPException(
        status_code=503,
        detail=detail,
        headers={CONFIG_INVALID_HEADER: "true"},
    )


def load_config():
    try:
        with CONFIG_FILE.open(
            "r",
            encoding="utf-8"
        ) as file:
            config = json.load(file)

    except (OSError, json.JSONDecodeError):
        raise configuration_error("RH configuration missing or invalid")

    if (
        not isinstance(config, dict)
        or config.get("service_name") != "rh"
        or type(config.get("enabled")) is not bool
        or type(config.get("max_employees")) is not int
        or config["max_employees"] <= 0
    ):
        raise configuration_error("RH configuration invalid")

    return config


@app.get("/health")
def health():
    if FAIL_FILE.exists():
        raise HTTPException(
            status_code=503,
            detail="RH service unhealthy"
        )

    config = load_config()

    if not config["enabled"]:
        raise configuration_error("RH service disabled by configuration")

    return {
        "service": "rh",
        "status": "healthy"
    }


@app.get("/employees")
def get_employees():
    config = load_config()

    if not config["enabled"]:
        raise HTTPException(
            status_code=503,
            detail="RH service disabled"
        )

    return EMPLOYEES[:config["max_employees"]]


@app.get("/employees/{employee_id}")
def get_employee(employee_id: int):
    config = load_config()

    if not config["enabled"]:
        raise HTTPException(
            status_code=503,
            detail="RH service disabled"
        )

    for employee in EMPLOYEES[:config["max_employees"]]:
        if employee["id"] == employee_id:
            return employee

    raise HTTPException(
        status_code=404,
        detail="Employee not found"
    )
