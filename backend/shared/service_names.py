DAILY_REPORT_SERVICE_NAMES = (
    "compta-daily-report",
    "compta-daily-report.service",
)


def service_name_variants(service):
    if isinstance(service, str) and service in DAILY_REPORT_SERVICE_NAMES:
        return DAILY_REPORT_SERVICE_NAMES
    return (service,)


def service_names_match(left, right):
    return right in service_name_variants(left)
