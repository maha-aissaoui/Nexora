import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from demo_apps.rh import app as rh_app


class RhHealthTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        root = Path(self.temp_dir.name)
        self.config_file = root / "rh_config.json"
        self.fail_file = root / "nexora-rh-unhealthy"
        self.client = TestClient(rh_app.app)

    def tearDown(self):
        self.temp_dir.cleanup()

    def _write_config(self, enabled):
        self.config_file.write_text(
            json.dumps({
                "service_name": "rh",
                "enabled": enabled,
                "max_employees": 100,
            }),
            encoding="utf-8",
        )

    def test_disabled_configuration_is_explicitly_marked_invalid(self):
        self._write_config(enabled=False)

        with (
            patch.object(rh_app, "CONFIG_FILE", self.config_file),
            patch.object(rh_app, "FAIL_FILE", self.fail_file),
        ):
            response = self.client.get("/health")

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.headers[rh_app.CONFIG_INVALID_HEADER.lower()],
            "true",
        )

    def test_unhealthy_marker_returns_503_without_configuration_marker(self):
        self._write_config(enabled=True)
        self.fail_file.touch()

        with (
            patch.object(rh_app, "CONFIG_FILE", self.config_file),
            patch.object(rh_app, "FAIL_FILE", self.fail_file),
        ):
            response = self.client.get("/health")

        self.assertEqual(response.status_code, 503)
        self.assertNotIn(
            rh_app.CONFIG_INVALID_HEADER.lower(),
            response.headers,
        )

    def test_valid_enabled_configuration_is_healthy(self):
        self._write_config(enabled=True)

        with (
            patch.object(rh_app, "CONFIG_FILE", self.config_file),
            patch.object(rh_app, "FAIL_FILE", self.fail_file),
        ):
            response = self.client.get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "service": "rh",
            "status": "healthy",
        })


if __name__ == "__main__":
    unittest.main()
