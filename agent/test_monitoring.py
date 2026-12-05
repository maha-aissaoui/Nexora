import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from agent import monitoring, reporter


HEALTH_URL = "http://127.0.0.1:8101/health"


def http_503(config_invalid=False):
    headers = {}
    if config_invalid:
        headers[monitoring.RH_CONFIG_INVALID_HEADER] = "true"
    return HTTPError(HEALTH_URL, 503, "Service Unavailable", headers, None)


class MonitoringConfigurationTests(unittest.TestCase):
    def _monitor(self):
        events = []
        return monitoring.Monitoring(events.append), events

    def test_confirmed_invalid_configuration_is_attached_to_incident(self):
        monitor, events = self._monitor()

        with (
            patch.object(monitoring, "_service_is_active", return_value=True),
            patch.object(
                monitoring,
                "urlopen",
                side_effect=http_503(config_invalid=True),
            ),
        ):
            monitor.check_application("rh-service", HEALTH_URL)

        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["type"], "HEALTH_CHECK_FAILED")
        self.assertIs(events[0]["details"]["config_invalid"], True)

    def test_unrelated_http_503_is_not_classified_as_invalid_configuration(self):
        monitor, events = self._monitor()

        with (
            patch.object(monitoring, "_service_is_active", return_value=True),
            patch.object(
                monitoring,
                "urlopen",
                side_effect=http_503(),
            ),
        ):
            monitor.check_application("rh-service", HEALTH_URL)

        self.assertEqual(events[0]["type"], "HEALTH_CHECK_FAILED")
        self.assertNotIn("config_invalid", events[0]["details"])

    def test_healthy_service_reports_no_incident(self):
        monitor, events = self._monitor()
        response = MagicMock()
        response.__enter__.return_value.status = 200

        with (
            patch.object(monitoring, "_service_is_active", return_value=True),
            patch.object(monitoring, "urlopen", return_value=response),
        ):
            monitor.check_application("rh-service", HEALTH_URL)

        self.assertEqual(events, [])

    def test_new_config_evidence_enriches_existing_open_incident_once(self):
        monitor, events = self._monitor()

        with (
            patch.object(monitoring, "_service_is_active", return_value=True),
            patch.object(
                monitoring,
                "urlopen",
                side_effect=[
                    http_503(),
                    http_503(config_invalid=True),
                    http_503(config_invalid=True),
                ],
            ),
        ):
            for _ in range(3):
                monitor.check_application("rh-service", HEALTH_URL)

        self.assertEqual(len(events), 2)
        self.assertNotIn("config_invalid", events[0]["details"])
        self.assertIs(events[1]["details"]["config_invalid"], True)

    def test_reporter_preserves_config_evidence_in_event_details(self):
        event = {
            "host_id": "master",
            "service": "rh-service",
            "type": "HEALTH_CHECK_FAILED",
            "observed_status": "http_503",
            "details": {
                "http_status": 503,
                "config_invalid": True,
            },
        }

        completed = reporter._complete_event(event)

        self.assertIs(completed["details"], event["details"])
        self.assertIs(completed["details"]["config_invalid"], True)


if __name__ == "__main__":
    unittest.main()
