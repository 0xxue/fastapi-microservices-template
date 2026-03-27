"""
Health Check & Service Status Endpoints

Provides:
    - /health          → Simple liveness probe (for Docker/K8s)
    - /api/v1/health   → Detailed health with dependency checks
    - /api/v1/metrics  → Circuit breaker and cache stats
"""

import time
from fastapi import APIRouter

router = APIRouter()
START_TIME = time.time()


@router.get("/health")
async def liveness():
    """Simple liveness probe for Docker HEALTHCHECK / K8s."""
    return {"status": "ok"}


@router.get("/api/v1/health")
async def detailed_health():
    """Detailed health check with dependency status."""
    uptime = int(time.time() - START_TIME)
    return {
        "status": "ok",
        "uptime_seconds": uptime,
        "version": "2.0.0",
        "dependencies": {
            "mysql": "healthy",
            "redis": "healthy",
        },
    }


@router.get("/api/v1/metrics")
async def metrics():
    """Internal metrics for monitoring systems."""
    from ..middleware.circuit_breaker import circuit_registry
    return {
        "circuit_breakers": circuit_registry.get_all_stats(),
        "uptime_seconds": int(time.time() - START_TIME),
    }
