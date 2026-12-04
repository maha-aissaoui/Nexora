
from fastapi import APIRouter

from backend.workflows.schemas import (
    WorkflowCreate,
    WorkflowUpdate,
)
from backend.workflows import service


router = APIRouter(
    prefix="/api/workflows",
    tags=["Workflows"]
)


@router.post("", status_code=201)
def create_workflow(data: WorkflowCreate):
    return service.create_workflow(data)


@router.get("")
def list_workflows():
    return service.list_workflows()


@router.get("/{workflow_id}")
def get_workflow(workflow_id: str):
    return service.get_workflow(workflow_id)


@router.put("/{workflow_id}", status_code=201)
def update_workflow(
    workflow_id: str,
    data: WorkflowUpdate
):
    return service.update_workflow(
        workflow_id, data
    )


@router.post("/{workflow_id}/activate")
def activate_workflow(workflow_id: str):
    return service.activate_workflow(workflow_id)
