import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from agent import jobs


class DailyReportJobTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        root = Path(self.temp_dir.name)
        self.failure_marker = root / "nexora-daily-report-fail"
        self.report = root / "nexora-daily-report.json"

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_run_removes_exact_failure_marker_before_starting_daily_job(self):
        self.failure_marker.write_text("simulate failure", encoding="utf-8")
        self.report.write_text("stale report", encoding="utf-8")
        observations = []

        def run_command(args):
            observations.append(
                (self.failure_marker.exists(), self.report.exists(), args)
            )
            return subprocess.CompletedProcess(args, 0, "", "")

        with (
            patch.object(jobs, "FAILURE_MARKER_PATH", self.failure_marker),
            patch.object(jobs, "REPORT_PATH", self.report),
            patch.object(jobs, "run_command", side_effect=run_command),
        ):
            result = jobs.run_job("daily-report")

        self.assertTrue(result["success"])
        self.assertEqual(len(observations), 1)
        marker_exists, report_exists, command = observations[0]
        self.assertFalse(marker_exists)
        self.assertFalse(report_exists)
        self.assertEqual(
            command,
            [
                "/usr/bin/sudo",
                "-n",
                "/usr/bin/systemctl",
                "start",
                "compta-daily-report.service",
            ],
        )

    def test_run_succeeds_when_failure_marker_is_absent(self):
        with (
            patch.object(jobs, "FAILURE_MARKER_PATH", self.failure_marker),
            patch.object(jobs, "REPORT_PATH", self.report),
            patch.object(
                jobs,
                "run_command",
                return_value=subprocess.CompletedProcess([], 0, "", ""),
            ) as run_command,
        ):
            result = jobs.run_job("daily-report")

        self.assertTrue(result["success"])
        run_command.assert_called_once()

    def test_failed_restart_reports_failure_after_clearing_marker(self):
        self.failure_marker.write_text("simulate failure", encoding="utf-8")
        failed_command = subprocess.CompletedProcess(
            [], 1, "", "systemctl start failed"
        )

        with (
            patch.object(jobs, "FAILURE_MARKER_PATH", self.failure_marker),
            patch.object(jobs, "REPORT_PATH", self.report),
            patch.object(jobs, "run_command", return_value=failed_command),
        ):
            result = jobs.run_job("daily-report")

        self.assertFalse(self.failure_marker.exists())
        self.assertFalse(result["success"])
        self.assertEqual(result["error"], "systemctl start failed")

    def test_unsupported_job_cannot_remove_the_failure_marker(self):
        self.failure_marker.write_text("simulate failure", encoding="utf-8")

        with (
            patch.object(jobs, "FAILURE_MARKER_PATH", self.failure_marker),
            patch.object(jobs, "run_command") as run_command,
            self.assertRaises(HTTPException),
        ):
            jobs.run_job("other-job")

        self.assertTrue(self.failure_marker.exists())
        run_command.assert_not_called()


if __name__ == "__main__":
    unittest.main()
