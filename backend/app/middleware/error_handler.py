"""
Global Error Handler

Catches all unhandled exceptions and returns consistent JSON responses.
Prevents raw stack traces from leaking to clients in production.

Response format:
    {
        "error": "Error Type",
        "message": "Human-readable message",
        "trace_id": "abc123",
        "status_code": 500
    }
"""

import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("predict.error")


def global_error_handler(app: FastAPI):
    """Register global error handlers on the FastAPI app."""

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        trace_id = getattr(request.state, "trace_id", "unknown")
        logger.warning(
            f"[{trace_id}] HTTP {exc.status_code}: {exc.detail} - {request.url.path}"
        )
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": "HTTP Error",
                "message": exc.detail,
                "trace_id": trace_id,
                "status_code": exc.status_code,
            },
        )

    @app.exception_handler(ValueError)
    async def value_error_handler(request: Request, exc: ValueError):
        trace_id = getattr(request.state, "trace_id", "unknown")
        logger.warning(f"[{trace_id}] ValueError: {exc} - {request.url.path}")
        return JSONResponse(
            status_code=400,
            content={
                "error": "Validation Error",
                "message": str(exc),
                "trace_id": trace_id,
                "status_code": 400,
            },
        )

    @app.exception_handler(Exception)
    async def general_exception_handler(request: Request, exc: Exception):
        trace_id = getattr(request.state, "trace_id", "unknown")
        logger.error(
            f"[{trace_id}] Unhandled Error: {type(exc).__name__}: {exc} - {request.url.path}",
            exc_info=True,
        )
        return JSONResponse(
            status_code=500,
            content={
                "error": "Internal Server Error",
                "message": "An unexpected error occurred. Please try again later.",
                "trace_id": trace_id,
                "status_code": 500,
            },
        )
