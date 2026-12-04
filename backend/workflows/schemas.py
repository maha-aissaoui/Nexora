
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


# Catalogue des actions autorisées dans NEXORA.
# Il sera aligné avec les handlers réellement implémentés
# dans l'Agent et le Workflow Engine.
ActionName = Literal[
    "CHECK_SERVICE",
    "RESTART_SERVICE",
    "CHECK_HEALTH",
    "GET_LOGS",
    "CHECK_JOB_RESULT",
    "RUN_PREDEFINED_JOB",
    "VERIFY_REPORT",
    "CHECK_CONFIG",
    "BACKUP_CURRENT_CONFIG",
    "RESTORE_CONFIG",
    "CHECK_DIRECTORY",
    "CLEAN_TEMP",
    "VERIFY_DIRECTORY",
    "REQUEST_APPROVAL",
    "NOTIFY_TECHNICIAN",
]


class WorkflowTrigger(BaseModel):
    service: str = Field(min_length=1)
    type: str = Field(min_length=1)


class WorkflowStep(BaseModel):
    action: ActionName
    params: dict[str, Any] = Field(default_factory=dict)


class WorkflowCreate(BaseModel):
    workflow_id: str = Field(
        min_length=1,
        pattern=r"^[A-Za-z0-9_-]+$"
    )
    name: str = Field(min_length=1)
    mode: Literal["SUGGESTION"] = "SUGGESTION"
    trigger: WorkflowTrigger
    steps: list[WorkflowStep] = Field(min_length=1)

    @field_validator("steps")
    @classmethod
    def validate_steps(cls, steps):
        if len(steps) > 20:
            raise ValueError("Maximum 20 étapes")
        return steps


class WorkflowUpdate(BaseModel):
    name: str = Field(min_length=1)
    mode: Literal["SUGGESTION"] = "SUGGESTION"
    trigger: WorkflowTrigger
    steps: list[WorkflowStep] = Field(
        min_length=1,
        max_length=20
    )
 