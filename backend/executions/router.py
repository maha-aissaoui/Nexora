
from fastapi import APIRouter

from backend.executions.schemas import ExecutionCreate
from backend.executions import engine


router = APIRouter(
    prefix="/api/executions",
    tags=["Executions"]
)


@router.post("", status_code=201)
def create_execution(data: ExecutionCreate):
    return engine.create_execution(data)


@router.get("")
def list_executions():
    return engine.list_executions()


@router.get("/{execution_id}")
def get_execution(execution_id: str):
    return engine.get_execution(execution_id)


@router.post("/{execution_id}/approve")
async def approve_execution(execution_id: str):
    return await engine.approve_execution(execution_id)


@router.post("/{execution_id}/reject")
def reject_execution(execution_id: str):
    return engine.reject_execution(execution_id)
