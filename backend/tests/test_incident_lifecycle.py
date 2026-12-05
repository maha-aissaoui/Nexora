import asyncio
import sys
import types
import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient


database = types.ModuleType("backend.shared.database")
database.executions_collection = Mock()
database.incidents_collection = Mock()
database.workflows_collection = Mock()

with patch.dict(sys.modules, {"backend.shared.database": database}):
    from backend.executions import engine
    from backend.incidents import service
    from backend.incidents import router as incidents_router
    from backend.incidents.schemas import IncidentCreate
    from backend.suggestions import service as suggestions_service


class IncidentLifecycleTests(unittest.TestCase):
    def setUp(self):
        database.incidents_collection.reset_mock(
            return_value=True,
            side_effect=True,
        )
        database.executions_collection.reset_mock(
            return_value=True,
            side_effect=True,
        )
        database.workflows_collection.reset_mock(
            return_value=True,
            side_effect=True,
        )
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

    def _temp_workflow(self):
        return {
            "workflow_id": engine.TEMP_RECOVERY_ID,
            "version": 1,
            "enabled": True,
            "mode": "SUGGESTION",
            "trigger": {
                "service": "compta-daily-report.service",
                "type": "TEMP_FILES",
            },
            "steps": engine.WORKFLOW_STEPS[engine.TEMP_RECOVERY_ID],
        }

    def test_manual_temp_execution_is_created_pending_without_incident(self):
        with patch.object(engine, "get_workflow", return_value=self._temp_workflow()):
            execution = engine.create_execution(
                SimpleNamespace(
                    workflow_id=engine.TEMP_RECOVERY_ID,
                    incident_id=None,
                )
            )

        self.assertEqual(execution["workflow_id"], engine.TEMP_RECOVERY_ID)
        self.assertIsNone(execution["incident_id"])
        self.assertEqual(execution["status"], "PENDING_APPROVAL")
        database.executions_collection.insert_one.assert_called_once()

    def test_manual_execution_without_incident_is_limited_to_temp_workflow(self):
        workflow = {
            **self._rh_workflow(),
            "version": 1,
            "enabled": True,
            "mode": "SUGGESTION",
            "steps": engine.WORKFLOW_STEPS[engine.RECOVERY_RH_ID],
        }

        with patch.object(engine, "get_workflow", return_value=workflow):
            with self.assertRaises(HTTPException) as context:
                engine.create_execution(
                    SimpleNamespace(
                        workflow_id=engine.RECOVERY_RH_ID,
                        incident_id=None,
                    )
                )

        self.assertEqual(context.exception.status_code, 400)
        database.executions_collection.insert_one.assert_not_called()

    def test_rejecting_temp_execution_does_not_run_steps(self):
        database.executions_collection.find_one_and_update.return_value = {
            "execution_id": "execution-123",
            "workflow_id": engine.TEMP_RECOVERY_ID,
            "status": "REJECTED",
        }

        with patch.object(engine, "execute_action", new=AsyncMock()) as action:
            execution = engine.reject_execution("execution-123")

        self.assertEqual(execution["status"], "REJECTED")
        action.assert_not_awaited()

    def test_approval_runs_all_five_temp_steps_in_order(self):
        workflow = self._temp_workflow()
        database.executions_collection.find_one_and_update.return_value = {
            "execution_id": "execution-123",
            "workflow_id": engine.TEMP_RECOVERY_ID,
            "workflow_version": 1,
            "incident_id": None,
            "status": "RUNNING",
        }
        step_results = [
            (True, {"step": step["action"]})
            for step in workflow["steps"]
        ]
        get_execution = Mock(
            return_value={
                "status": "SUCCEEDED",
                "incident_id": None,
            }
        )

        with patch.object(engine, "get_workflow", return_value=workflow):
            with patch.object(
                engine,
                "execute_action",
                new=AsyncMock(side_effect=step_results),
            ) as execute_action:
                with patch.object(engine, "get_execution", get_execution):
                    execution = asyncio.run(
                        engine.approve_execution("execution-123")
                    )

        self.assertEqual(execution["status"], "SUCCEEDED")
        self.assertEqual(
            [call.args[0] for call in execute_action.await_args_list],
            [
                "CHECK_DIRECTORY",
                "REQUEST_APPROVAL",
                "CLEAN_TEMP",
                "VERIFY_DIRECTORY",
                "RUN_PREDEFINED_JOB",
            ],
        )
        self.assertEqual(execute_action.await_count, 5)

    def test_daily_report_suggestions_match_both_service_names(self):
        service_names = (
            "compta-daily-report",
            "compta-daily-report.service",
        )

        for incident_service in service_names:
            for trigger_service in service_names:
                with self.subTest(
                    incident_service=incident_service,
                    trigger_service=trigger_service,
                ):
                    incident = self._incident(
                        id="mongo-id",
                        incident_id="INC-C69CDEA3",
                        service=incident_service,
                        type="JOB_FAILED",
                    )
                    workflow = {
                        "workflow_id": engine.DAILY_REPORT_ID,
                        "version": 1,
                        "name": "Daily Report Recovery",
                        "enabled": True,
                        "mode": "SUGGESTION",
                        "trigger": {
                            "service": trigger_service,
                            "type": "JOB_FAILED",
                        },
                    }
                    cursor = Mock()
                    cursor.sort.return_value = [workflow]
                    database.workflows_collection.find.return_value = cursor

                    with patch.object(
                        suggestions_service,
                        "get_incident_by_id",
                        return_value=incident,
                    ):
                        result = suggestions_service.get_incident_suggestions(
                            "mongo-id"
                        )

                    query = database.workflows_collection.find.call_args.args[0]
                    self.assertEqual(
                        query["trigger.type"],
                        "JOB_FAILED",
                    )
                    self.assertEqual(
                        set(query["trigger.service"]["$in"]),
                        set(service_names),
                    )
                    self.assertEqual(
                        [item["workflow_id"] for item in result["suggestions"]],
                        [engine.DAILY_REPORT_ID],
                    )

    def test_config_recovery_suggestion_requires_confirmed_observation(self):
        workflow = {
            "workflow_id": engine.CONFIG_RECOVERY_ID,
            "version": 1,
            "name": "Configuration Recovery",
            "enabled": True,
            "mode": "SUGGESTION",
            "trigger": {
                "service": "rh-service",
                "type": "HEALTH_CHECK_FAILED",
            },
        }

        for config_invalid in (False, True):
            with self.subTest(config_invalid=config_invalid):
                incident = self._incident(
                    id="mongo-id",
                    incident_id="INC-EDFCB5C1",
                    service="rh-service",
                    type="HEALTH_CHECK_FAILED",
                    observations=[
                        {
                            "details": {
                                "http_status": 503,
                                **(
                                    {"config_invalid": True}
                                    if config_invalid
                                    else {}
                                ),
                            },
                        },
                    ],
                )
                cursor = Mock()
                cursor.sort.return_value = [workflow]
                database.workflows_collection.find.return_value = cursor

                with patch.object(
                    suggestions_service,
                    "get_incident_by_id",
                    return_value=incident,
                ):
                    result = suggestions_service.get_incident_suggestions(
                        "mongo-id"
                    )

                expected = (
                    [engine.CONFIG_RECOVERY_ID]
                    if config_invalid
                    else []
                )
                self.assertEqual(
                    [item["workflow_id"] for item in result["suggestions"]],
                    expected,
                )

    def test_daily_report_execution_accepts_both_service_names(self):
        service_names = (
            "compta-daily-report",
            "compta-daily-report.service",
        )

        for incident_service in service_names:
            for trigger_service in service_names:
                with self.subTest(
                    incident_service=incident_service,
                    trigger_service=trigger_service,
                ):
                    incident = self._incident(
                        incident_id="INC-C69CDEA3",
                        service=incident_service,
                        type="JOB_FAILED",
                    )
                    workflow = {
                        "workflow_id": engine.DAILY_REPORT_ID,
                        "version": 1,
                        "enabled": True,
                        "mode": "SUGGESTION",
                        "trigger": {
                            "service": trigger_service,
                            "type": "JOB_FAILED",
                        },
                        "steps": engine.WORKFLOW_STEPS[engine.DAILY_REPORT_ID],
                    }
                    database.incidents_collection.find_one.return_value = incident

                    with patch.object(
                        engine,
                        "get_workflow",
                        return_value=workflow,
                    ):
                        execution = engine.create_execution(
                            SimpleNamespace(
                                workflow_id=engine.DAILY_REPORT_ID,
                                incident_id="INC-C69CDEA3",
                            )
                        )

                    self.assertEqual(
                        execution["status"],
                        "PENDING_APPROVAL",
                    )

    def test_daily_report_execution_keeps_incident_type_strict(self):
        incident = self._incident(
            incident_id="INC-C69CDEA3",
            service="compta-daily-report.service",
            type="SERVICE_STOPPED",
        )
        workflow = {
            "workflow_id": engine.DAILY_REPORT_ID,
            "trigger": {
                "service": "compta-daily-report",
                "type": "JOB_FAILED",
            },
        }
        database.incidents_collection.find_one.return_value = incident

        with self.assertRaises(HTTPException) as context:
            engine.validate_incident_for_workflow(
                "INC-C69CDEA3",
                workflow,
            )

        self.assertEqual(context.exception.status_code, 400)

    def test_daily_report_start_failure_is_not_overridden_by_old_success_status(self):
        healthy_status = {
            "job": "daily-report",
            "details": "Result=success\nExecMainStatus=0",
        }
        status_probe = AsyncMock(return_value=healthy_status)

        with (
            patch.object(
                engine,
                "run_job",
                new=AsyncMock(
                    return_value={
                        "job": "daily-report",
                        "success": False,
                        "error": "systemctl start failed",
                    }
                ),
            ),
            patch.object(engine, "get_job_status", new=status_probe),
        ):
            success, result = asyncio.run(
                engine.execute_action(
                    "RUN_PREDEFINED_JOB",
                    {"job": "daily-report"},
                )
            )

        self.assertFalse(success)
        self.assertEqual(result["error"], "systemctl start failed")
        status_probe.assert_not_awaited()

    def test_daily_report_invalid_report_is_a_failed_action_with_error(self):
        with patch.object(
            engine,
            "verify_report",
            new=AsyncMock(
                return_value={
                    "job": "daily-report",
                    "report_exists": True,
                    "valid_json": True,
                    "report": {"status": "failed"},
                }
            ),
        ):
            success, result = asyncio.run(
                engine.execute_action(
                    "VERIFY_REPORT",
                    {"job": "daily-report"},
                )
            )

        self.assertFalse(success)
        self.assertEqual(
            result["error"],
            "Daily Report output is missing or invalid",
        )

    def test_approval_records_failed_daily_report_launch_and_stops_workflow(self):
        workflow = {
            "workflow_id": engine.DAILY_REPORT_ID,
            "version": 1,
            "enabled": True,
            "mode": "SUGGESTION",
            "trigger": {
                "service": "compta-daily-report",
                "type": "JOB_FAILED",
            },
            "steps": engine.WORKFLOW_STEPS[engine.DAILY_REPORT_ID],
        }
        database.executions_collection.find_one_and_update.return_value = {
            "execution_id": "execution-123",
            "workflow_id": engine.DAILY_REPORT_ID,
            "workflow_version": 1,
            "status": "RUNNING",
        }
        run_results = [
            (True, {"job": "daily-report", "details": "Result=failed"}),
            (True, {"job": "daily-report", "logs": ""}),
            (True, {"approved": True}),
            (
                False,
                {
                    "launch": {"success": False},
                    "error": "systemctl start failed",
                },
            ),
        ]
        get_execution = Mock(return_value={"status": "FAILED"})

        with (
            patch.object(engine, "get_workflow", return_value=workflow),
            patch.object(
                engine,
                "execute_action",
                new=AsyncMock(side_effect=run_results),
            ) as execute_action,
            patch.object(engine, "get_execution", get_execution),
        ):
            execution = asyncio.run(
                engine.approve_execution("execution-123")
            )

        self.assertEqual(execution["status"], "FAILED")
        self.assertEqual(execute_action.await_count, 4)
        updates = database.executions_collection.update_one.call_args_list
        recorded_steps = updates[-2].args[1]["$set"]["steps"]
        self.assertEqual(recorded_steps[-1]["status"], "FAILED")
        self.assertEqual(
            recorded_steps[-1]["result"]["error"],
            "systemctl start failed",
        )
        self.assertEqual(updates[-1].args[1]["$set"]["status"], "FAILED")

    def test_execution_resolution_matches_aliases_without_rewriting_service(self):
        service_names = (
            "compta-daily-report",
            "compta-daily-report.service",
        )

        for incident_service in service_names:
            with self.subTest(incident_service=incident_service):
                database.incidents_collection.find_one.return_value = self._incident(
                    incident_id="INC-C69CDEA3",
                    service=incident_service,
                    type="JOB_FAILED",
                )

                resolved = service.resolve_incident_for_execution(
                    "INC-C69CDEA3",
                    "compta-daily-report.service",
                    "JOB_FAILED",
                    "execution-123",
                    {"job": "daily-report", "job_result": "success"},
                )

                self.assertTrue(resolved)
                query = database.incidents_collection.find_one.call_args.args[0]
                self.assertEqual(
                    set(query["service"]["$in"]),
                    set(service_names),
                )
                update = database.incidents_collection.update_one.call_args.args[1]
                self.assertNotIn("service", update["$set"])

    def test_daily_report_resolution_accepts_both_service_names(self):
        job_status = {
            "job": "daily-report",
            "details": "Result=success\nExecMainStatus=0",
        }
        results = [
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
        ]
        execution = {
            "execution_id": "execution-123",
            "workflow_id": engine.DAILY_REPORT_ID,
            "incident_id": "INC-C69CDEA3",
            "status": "SUCCEEDED",
            "steps": [
                {
                    **step,
                    "status": "SUCCEEDED",
                    "result": result,
                }
                for step, result in zip(
                    engine.WORKFLOW_STEPS[engine.DAILY_REPORT_ID],
                    results,
                )
            ],
        }

        for service_name in (
            "compta-daily-report",
            "compta-daily-report.service",
        ):
            with self.subTest(service=service_name):
                workflow = {
                    "workflow_id": engine.DAILY_REPORT_ID,
                    "trigger": {
                        "service": service_name,
                        "type": "JOB_FAILED",
                    },
                }
                self.assertIsNotNone(
                    engine._workflow_resolution_evidence(execution, workflow)
                )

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

    def test_config_invalid_observation_enriches_existing_incident_history(self):
        observed_at = datetime(2026, 12, 5, 4, tzinfo=timezone.utc)
        previous_observation = {
            "at": datetime(2026, 12, 5, 3, tzinfo=timezone.utc),
            "state": "http_503",
            "details": {"http_status": 503},
        }
        incident = self._incident(
            incident_id="INC-EDFCB5C1",
            host_id="master",
            service="rh-service",
            type="HEALTH_CHECK_FAILED",
            observed_status="http_503",
            observations=[previous_observation],
        )
        updated = {
            **incident,
            "observations": [
                previous_observation,
                {
                    "at": observed_at,
                    "state": "http_503",
                    "details": {
                        "http_status": 503,
                        "config_invalid": True,
                    },
                },
            ],
        }
        database.incidents_collection.find_one.side_effect = [
            incident,
            updated,
        ]
        data = IncidentCreate(
            host_id="master",
            service="rh-service",
            type="HEALTH_CHECK_FAILED",
            observed_status="http_503",
            observed_at=observed_at,
            details={"http_status": 503, "config_invalid": True},
        )

        result, created = service.create_or_update_incident(data)

        self.assertFalse(created)
        self.assertEqual(result["incident_id"], "INC-EDFCB5C1")
        self.assertEqual(len(result["observations"]), 2)
        self.assertEqual(
            result["observations"][0]["details"],
            previous_observation["details"],
        )
        self.assertIs(
            result["observations"][1]["details"]["config_invalid"],
            True,
        )
        update = database.incidents_collection.update_one.call_args.args[1]
        self.assertIn("$addToSet", update)
        self.assertNotIn("observations", update["$set"])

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
