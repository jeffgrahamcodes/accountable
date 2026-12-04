"""The error shape every reply uses: {"message": "...", "fields": {...}}.
fields appears only on 422, with a plain-English message for each field."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

# Messages for Pydantic's own errors, by field. Validators in models.py raise
# their own wording with the "accountable" error type, which is used as it is.
FIELD_MESSAGES = {
    "name": "Enter a name",
    "organization_id": "Pick an organization",
    "contact_id": "Pick a contact",
    "deal_id": "Pick a deal",
    "stage": "Pick a stage",
    "status": "Pick a status: lead, qualified or customer",
    "value": "Enter a value in US dollars, from $0 to $10,000,000",
    "probability": "Enter a probability from 0 to 100",
    "close_date": "Enter a close date",
    "email": "Enter a valid email address",
    "website": "Enter a website starting with http:// or https://",
    "type": "Pick a type: note, call or email",
    "description": "Enter a description",
    "occurred_at": "Enter a date and time",
    "follow_up_date": "Enter a valid follow-up date",
    "done": "Choose done or not done",
    "before_id": "Pick a card to drop before",
}


class AppError(Exception):
    def __init__(self, status: int, message: str, fields: dict[str, str] | None = None, **extra):
        super().__init__(message)
        self.status = status
        self.message = message
        self.fields = fields
        self.extra = extra


def not_found(what: str) -> AppError:
    return AppError(404, f"That {what} doesn't exist. It may have been deleted.")


def invalid(field: str, message: str) -> AppError:
    return AppError(422, message, {field: message})


def _body(message: str, fields: dict[str, str] | None = None, **extra) -> dict:
    body: dict = {"message": message}
    if fields is not None:
        body["fields"] = fields
    body.update(extra)
    return body


def field_errors(errors: list[dict]) -> dict[str, str]:
    fields: dict[str, str] = {}
    for err in errors:
        loc = [part for part in err.get("loc", ()) if part not in ("body", "query", "path")]
        field = str(loc[0]) if loc else "_"
        if field in fields:
            continue
        if err.get("type") == "accountable":
            fields[field] = err["msg"]
        else:
            fields[field] = FIELD_MESSAGES.get(field, "Check this field")
    return fields


def install(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError):
        fields = exc.fields if exc.status == 422 else None
        if exc.status == 422 and fields is None:
            fields = {}
        return JSONResponse(_body(exc.message, fields, **exc.extra), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        fields = field_errors(list(exc.errors()))
        if "_" in fields:
            message = fields.pop("_")
            if message == "Check this field":
                message = "Send the details as JSON."
        else:
            message = " ".join(f"{m}." for m in fields.values()) or "Check the details and try again."
        return JSONResponse(_body(message, fields), status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException):
        if exc.status_code == 404:
            message = "Not found."
        elif exc.status_code == 405:
            message = "That action isn't allowed here."
        else:
            message = str(exc.detail)
        return JSONResponse(_body(message), status_code=exc.status_code)
