from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


class BusinessRuleError(APIException):
    """Request was valid JSON but breaks a business rule (400)."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "The request breaks a business rule."
    default_code = "business_rule"


class ConflictError(APIException):
    """Duplicate / already-processed operations (409)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "This operation has already been processed."
    default_code = "conflict"


def _first_message(data):
    if isinstance(data, list) and data:
        return _first_message(data[0])
    if isinstance(data, dict) and data:
        _key, value = next(iter(data.items()))
        return _first_message(value)
    return str(data)


def api_exception_handler(exc, context):
    """Always return {"detail": "...", "errors": {...}} so the UI can show one message."""
    response = exception_handler(exc, context)
    if response is None:
        return response
    data = response.data
    if isinstance(data, dict) and set(data.keys()) <= {"detail", "code"}:
        return response
    response.data = {"detail": _first_message(data), "errors": data}
    return response
