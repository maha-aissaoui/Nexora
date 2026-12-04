
from pydantic import BaseModel, Field


class ExecutionCreate(BaseModel):
    workflow_id: str = Field(min_length=1)
    incident_id: str | None = None
