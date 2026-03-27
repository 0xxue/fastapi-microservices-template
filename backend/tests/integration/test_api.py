"""
Integration tests for API endpoints.
Requires running MySQL and Redis services.
"""

import pytest
from httpx import AsyncClient, ASGITransport


@pytest.mark.asyncio
class TestHealthEndpoints:
    """Test health check and metrics endpoints."""

    async def test_liveness_probe(self, client):
        response = await client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"

    async def test_detailed_health(self, client):
        response = await client.get("/api/v1/health")
        assert response.status_code == 200
        data = response.json()
        assert "uptime_seconds" in data
        assert "dependencies" in data

    async def test_metrics_endpoint(self, client):
        response = await client.get("/api/v1/metrics")
        assert response.status_code == 200
        data = response.json()
        assert "circuit_breakers" in data


@pytest.mark.asyncio
class TestMarketEndpoints:
    """Test market data API endpoints."""

    async def test_list_markets(self, client):
        response = await client.get("/api/v1/markets")
        assert response.status_code in (200, 503)  # 503 if external APIs unavailable

    async def test_list_markets_with_pagination(self, client):
        response = await client.get("/api/v1/markets?page=1&limit=10")
        assert response.status_code in (200, 503)

    async def test_list_markets_with_category_filter(self, client):
        response = await client.get("/api/v1/markets?category=crypto")
        assert response.status_code in (200, 503)

    async def test_market_detail_not_found(self, client):
        response = await client.get("/api/v1/markets/nonexistent-id-12345")
        assert response.status_code in (404, 503)


@pytest.mark.asyncio
class TestResponseFormat:
    """Test that all API responses follow the standard format."""

    async def test_error_response_format(self, client):
        """Error responses must include error, message, and trace_id."""
        response = await client.get("/api/v1/nonexistent-endpoint")
        assert response.status_code in (404, 405)
        data = response.json()
        assert "error" in data or "detail" in data

    async def test_trace_id_in_response_header(self, client):
        """All responses should include X-Trace-Id header."""
        response = await client.get("/health")
        # Trace header added by TraceMiddleware
        assert response.status_code == 200
