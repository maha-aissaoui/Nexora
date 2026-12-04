
from datetime import datetime, timezone

from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError
from fastapi import HTTPException

from backend.shared.database import workflows_collection
from backend.workflows.schemas import (
    WorkflowCreate,
    WorkflowUpdate,
)


def utc_now():
    return datetime.now(timezone.utc)


def get_workflow(workflow_id: str):
    workflow = workflows_collection.find_one(
        {"workflow_id": workflow_id},
        {"_id": 0},
        sort=[("version", DESCENDING)]
    )

    if workflow is None:
        raise HTTPException(
            status_code=404,
            detail="Workflow introuvable"
        )

    return workflow


def create_workflow(data: WorkflowCreate):
    existing = workflows_collection.find_one(
        {"workflow_id": data.workflow_id}
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Workflow existe deja"
        )

    workflow = data.model_dump()
    workflow["version"] = 1
    workflow["enabled"] = False
    workflow["created_at"] = utc_now()

    try:
        workflows_collection.insert_one(workflow)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=409,
            detail="Workflow existe deja"
        )

    workflow.pop("_id", None)
    return workflow


def list_workflows():
    cursor = workflows_collection.find(
        {},
        {"_id": 0}
    ).sort([
        ("workflow_id", 1),
        ("version", DESCENDING)
    ])

    return list(cursor)


def update_workflow(workflow_id: str, data: WorkflowUpdate):
    current = get_workflow(workflow_id)

    new_workflow = data.model_dump()
    new_workflow["workflow_id"] = workflow_id
    new_workflow["version"] = current["version"] + 1
    new_workflow["enabled"] = False
    new_workflow["created_at"] = utc_now()

    try:
        workflows_collection.insert_one(new_workflow)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=409,
            detail="Conflit de version"
        )

    new_workflow.pop("_id", None)
    return new_workflow


def activate_workflow(workflow_id: str):
    workflow = get_workflow(workflow_id)

    # Activer la dernière version.
    workflows_collection.update_one(
        {
            "workflow_id": workflow_id,
            "version": workflow["version"]
        },
        {"$set": {"enabled": True}}
    )

    # Désactiver les anciennes versions du même workflow.
    workflows_collection.update_many(
        {
            "workflow_id": workflow_id,
            "version": {"$ne": workflow["version"]}
        },
        {"$set": {"enabled": False}}
    )

    return {
        "workflow_id": workflow_id,
        "version": workflow["version"],
        "enabled": True
    }
