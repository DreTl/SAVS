import re

REGISTRATION_PATTERN = re.compile(r"^BCS/\d{5}/\d{4}/(DT|DF)$", re.IGNORECASE)


def normalize_registration_number(value: str) -> str:
    return (value or "").strip().upper()


def validate_registration_number(value: str) -> str:
    normalized = normalize_registration_number(value)
    if not REGISTRATION_PATTERN.match(normalized):
        raise ValueError(
            "Registration number must be in the format BCS/XXXXX/XXXX/DT or BCS/XXXXX/XXXX/DF "
            "(e.g. BCS/12345/6789/DT)"
        )
    return normalized
