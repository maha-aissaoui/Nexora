import asyncio
import sys
import types
import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, Mock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient


database = types.ModuleType("backend.shared.database")
database.executions_collection = Mock()
database.incidents_collection = Mock()
database.workflows_collection = Mock()

with patch.dict(sys.modules, {"backend.shared.database": database}):
    from backend.executions import engine
    from backend.incidents import service
    from backend.incidents import router as incidents_router


class IncidentLifecycleTests(unittest.TestCase):
    def setUp(self):
        database.incidents_collection.reset_mock()
        database.executions_collection.reset_mock()
        database.workflows_collection.reset_mock()
        database.incidents_collection.update_one.return_value = Mock(
            matched_count=1
        )

    def _incident(self, **overrides):
        incident = {
            "_id": "mongo-id",
            "incident_id": "INC-DA969AA3",
            "host_id": "demo-host",
            "service": "rh-service",
            "type": "SERVICE_STOPPED",
            "status": "OPEN",
            "last_seen_at": datetime(2026, 12, 4, 10, tzinfo=timezone.utc),
            "observations": [{"state": "inactive"}],
        }
        incident.update(overrides)
        return incident

    def _rh_execution(self, *, healthy=True, status="SUCCEEDED"):
        expected = engine.WORKFLOW_STEPS[engine.RECOVERY_RH_ID]
        results = [
            {
                "service": "rh-service",
                "success": True,
                "command_success": True,
                "state": "active",
            },
            {
                "app": "rh",
                "reachable": True,
                "http_status": 200 if healthy else 503,
                "healthy": healthy,
            },
        ]
        steps = [
            {
                **spec,
                "status": "SUCCEEDED" if healthy else "FAILED",
                "result": result,
            }
            for spec, result in zip(expected, results)
        ]
        return {
            "execution_id": "execution-123",
            "workflow_id": engine.RECOVERY_RH_ID,
            "incident_id": "INC-DA969AA3",
            "status": status,
            "steps": steps,
        }

    def _rh_workflow(self):
        return {
            "workflow_id": engine.RECOVERY_RH_ID,
            "trigger": {
                "service": "rh-service",
                "type": "SERVICE_STOPPED",
            },
        }

    def test_successful_repair_resolves_matching_open_incident(self):
        database.incidents_collection.find_one.return_value = self._incident()

        resolved = engine._resolve_incident_after_success(
            self._rh_execution(),
            self._rh_workflow(),
        )

        self.assertTrue(resolved)
        query, update = database.incidents_collection.update_one.call_args.args
        self.assertEqual(query["status"], "OPEN")
        self.assertEqual(query["last_seen_at"], self._incident()["last_seen_at"])
        self.assertEqual(update["$set"]["status"], "RESOLVED")
        self.assertEqual(
            update["$set"]["resolution_execution_id"],
            "execution-123",
        )
        self.assertEqual(update["$set"]["resolution_source"], "workflow")
        self.assertNotIn("observations", update["$set"])
        self.assertEqual(
            update["$push"]["observations"]["state"],
            "HEALTHY",
        )

    def test_failed_or_unhealthy_repair_does_not_resolve_incident(self):
        failed_execution = self._rh_execution(healthy=False)
        self.assertFalse(
            engine._resolve_incident_after_success(
                failed_execution,
                self._rh_workflow(),
            )
        )
        self.assertFalse(
            engine._resolve_incident_after_success(
                self._rh_execution(status="FAILED"),
                self._rh_workflow(),
            )
        )
        database.incidents_collection.find_one.assert_not_called()
        database.incidents_collection.update_one.assert_not_called()

    def test_all_four_workflows_require_their_expected_success_checks(self):
        job_status = {
            "job": "daily-report",
            "details": "Result=success\nExecMainStatus=0",
        }
        cases = {
            engine.RECOVERY_RH_ID: (
                {"service": "rh-service", "type": "SERVICE_STOPPED"},
                [
                    {
                        "service": "rh-service",
                        "success": True,
                        "command_success": True,
                        "state": "active",
                    },
                    {
                        "app": "rh",
                        "reachable": True,
                        "http_status": 200,
                        "healthy": True,
                    },
                ],
            ),
            engine.DAILY_REPORT_ID: (
                {
                    "service": "compta-daily-report.service",
                    "type": "JOB_FAILED",
                },
                [
                    {"job": "daily-report", "details": "Result=failed"},
                    {"job": "daily-report", "logs": ""},
                    {"approved": True},
                    {"launch": {"success": True}, "job_status": job_status},
                    {
                        "report_exists": True,
                        "valid_json": True,
                        "report": {
                            "status": "success",
                            "total_invoices": 3,
                            "total_amount": 900,
                            "currency": "TND",
                            "generated_at": "2026-12-04T12:00:00Z",
                        },
                    },
                ],
            ),
            engine.CONFIG_RECOVERY_ID: (
                {"service": "rh-service", "type": "HEALTH_CHECK_FAILED"},
                [
                    {"service": "rh", "valid": False},
                    {"success": True},
                    {"approved": True},
                    {"success": True},
                    {
                        "service": "rh-service",
                        "success": True,
                        "command_success": True,
                        "state": "active",
                    },
                    {
                        "app": "rh",
                        "reachable": True,
                        "http_status": 200,
                        "healthy": True,
                    },
                ],
            ),
            engine.TEMP_RECOVERY_ID: (
                {
                    "service": "compta-daily-report.service",
                    "type": "JOB_FAILED",
                },
                [
                    {"exists": True, "files_count": 1},
                    {"approved": True},
                    {"success": True},
                    {"clean": True, "remaining_count": 0},
                    {"launch": {"success": True}, "job_status": job_status},
                ],
            ),
        }

        for workflow_id, (trigger, results) in cases.items():
            with self.subTest(workflow=workflow_id):
                expected_steps = engine.WORKFLOW_STEPS[workflow_id]
                execution = {
                    "execution_id": "execution-123",
                    "workflow_id": workflow_id,
                    "incident_id": "INC-DA969AA3",
                    "status": "SUCCEEDED",
                    "steps": [
                        {
                            **step,
                            "status": "SUCCEEDED",
                            "result": result,
                        }
                        for step, result in zip(expected_steps, results)
                    ],
                }
                workflow = {
                    "workflow_id": workflow_id,
                    "trigger": trigger,
                }
                self.assertIsNotNone(
                    engine._workflow_resolution_evidence(execution, workflow)
                )

    def test_already_resolved_incident_is_not_updated_again(self):
        database.incidents_collection.find_one.return_value = None

        resolved = engine._resolve_incident_after_success(
            self._rh_execution(),
            self._rh_workflow(),
        )

        self.assertFalse(resolved)
        database.incidents_collection.update_one.assert_not_called()

    def test_manual_recovery_requires_positive_systemd_and_http_checks(self):
        incident = self._incident()
        systemd = {
            "service": "rh-service",
            "state": "active",
            "active": True,
        }
        health = {
            "app": "rh",
            "reachable": True,
            "http_status": 200,
            "healthy": True,
        }
        observed_at = datetime(2026, 12, 4, 12, tzinfo=timezone.utc)

        resolved = service.resolve_manual_recovery(
            incident,
            systemd,
            health,
            observed_at=observed_at,
        )

        self.assertTrue(resolved)
        query, update = database.incidents_collection.update_one.call_args.args
        self.assertEqual(query["status"], "OPEN")
        self.assertEqual(update["$set"]["resolved_at"], observed_at)
        self.assertEqual(update["$set"]["resolution_source"], "manual_health_check")
        self.assertIsNone(update["$set"]["resolution_execution_id"])
        self.assertEqual(
            update["$push"]["observations"]["details"]["http_status"],
            200,
        )

        database.incidents_collection.update_one.reset_mock()
        unhealthy = {**health, "http_status": 503, "healthy": False}
        self.assertFalse(
            service.resolve_manual_recovery(incident, systemd, unhealthy)
        )
        database.incidents_collection.update_one.assert_not_called()

    def test_incident_list_reconciles_manual_recovery_before_returning(self):
        incident = self._incident()
        calls = []

        async def service_status(service_name):
            calls.append("service_status")
            return {
                "service": service_name,
                "state": "active",
                "active": True,
            }

        async def app_health(app):
            calls.append("app_health")
            return {
                "app": app,
                "reachable": True,
                "http_status": 200,
                "healthy": True,
            }

        def list_results(**filters):
            calls.append("list")
            return [{"status": "RESOLVED"}]

        with (
            patch.object(
                incidents_router,
                "get_open_service_incidents",
                return_value=[incident],
            ),
            patch.object(
                incidents_router,
                "get_service_status",
                new=AsyncMock(side_effect=service_status),
            ),
            patch.object(
                incidents_router,
                "check_health",
                new=AsyncMock(side_effect=app_health),
            ),
            patch.object(
                incidents_router,
                "get_incidents",
                side_effect=list_results,
            ),
        ):
            result = asyncio.run(incidents_router.list_incidents())

        self.assertEqual(result, [{"status": "RESOLVED"}])
        self.assertEqual(calls[-1], "list")
        self.assertIn("service_status", calls)
        self.assertIn("app_health", calls)
        database.incidents_collection.update_one.assert_called_once()

    def test_get_incidents_returns_resolution_metadata(self):
        resolved_at = datetime(2026, 12, 4, 12, tzinfo=timezone.utc)
        document = {
            "id": "mongo-id",
            "incident_id": "INC-DA969AA3",
            "status": "RESOLVED",
            "resolved_at": resolved_at,
            "resolution_source": "workflow",
            "resolution_execution_id": "execution-123",
        }
        app = FastAPI()
        app.include_router(incidents_router.router)

        with (
            patch.object(
                incidents_router,
                "get_open_service_incidents",
                return_value=[],
            ),
            patch.object(
                incidents_router,
                "get_incidents",
                return_value=[document],
            ),
        ):
            response = TestClient(app).get("/api/incidents")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["status"], "RESOLVED")
        self.assertEqual(
            response.json()[0]["resolution_execution_id"],
            "execution-123",
        )
        self.assertEqual(
            response.json()[0]["resolved_at"],
            "2026-12-04T12:00:00+00:00",
        )


if __name__ == "__main__":
    unittest.main()
