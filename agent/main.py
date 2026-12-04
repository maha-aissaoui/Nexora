from __future__ import annotations

import logging
import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator

from fastapi import FastAPI

from agent.monitoring import Monitoring, POLL_SECONDS
from agent.reporter import send_incident
from agent.jobs import router as jobs_router
from agent.actions import router as actions_router
from agent.config_actions import router as config_router
from agent.temp_actions import router as temp_router

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
LOCK_PATH = Path(
    os.getenv("AGENT_MONITOR_LOCK", "/tmp/nexora-agent-monitoring.lock")
)

logging.basicConfig(
    level=LOG_LEVEL,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("nexora.agent")

_monitor_thread: threading.Thread | None = None
_lock_file = None
_monitoring_started = False


def _acquire_monitor_lock():
    """
    Linux process lock: prevents a second Agent process from starting another
    monitoring loop on the same VM.
    """
    import fcntl

    LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
    lock_file = LOCK_PATH.open("w")
    try:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError as exc:
        lock_file.close()
        raise RuntimeError(
            "Another Nexora Agent process already owns the monitoring lock. "
            "Stop the duplicate process/service before starting this one."
        ) from exc
    return lock_file


@asynccontextmanager
async def lifespan(_application: FastAPI) -> AsyncGenerator[None, None]:
    global _monitor_thread, _lock_file, _monitoring_started

    # Uvicorn's multiple workers would each execute this lifespan.
    workers = int(os.getenv("WEB_CONCURRENCY", "1"))
    if workers > 1:
        raise RuntimeError(
            "Nexora Agent must run with one Uvicorn worker "
            "(use --workers 1) to avoid duplicate monitoring loops."
        )

    _lock_file = _acquire_monitor_lock()

    monitor = Monitoring(
        report_callback=send_incident,
        poll_seconds=POLL_SECONDS,
    )
    _monitor_thread = threading.Thread(
        target=monitor.run_forever,
        name="nexora-monitoring",
        daemon=True,
    )
    _monitor_thread.start()
    _monitoring_started = True
    logger.info("Agent API started; one monitoring loop active")

    try:
        yield
    finally:
        _monitoring_started = False
        # run_forever() is a daemon loop. It exits when this process shuts down.
        if _lock_file is not None:
            try:
                import fcntl
                fcntl.flock(_lock_file.fileno(), fcntl.LOCK_UN)
                _lock_file.close()
            finally:
                _lock_file = None
        logger.info("Agent API shutdown")


app = FastAPI(
    title="Nexora Agent",
    version="1.0",
    lifespan=lifespan,
)

app.include_router(jobs_router)
app.include_router(actions_router)
app.include_router(config_router)
app.include_router(temp_router)


@app.get("/agent/health")
def agent_health():
    return {
        "agent": "nexora-agent",
        "status": "running"
    }


@app.get("/")
async def root():
    return {
        "service": "Nexora Agent",
        "health": "/agent/health",
        "api_docs": "/docs",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "agent.main:app",
        host="0.0.0.0",
        port=int(os.getenv("AGENT_PORT", "8001")),
        workers=1,
        reload=False,
    )

