"""
Shared test fixtures for all test modules.
"""

import pytest
import asyncio
from httpx import AsyncClient, ASGITransport
from app.main import app


@pytest.fixture(scope="session")
def event_loop():
    """Create event loop for async tests."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest.fixture
async def client():
    """Async HTTP client for API testing."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.fixture
def sample_market():
    """Sample market data for testing."""
    return {
        "id": "test-market-001",
        "title": "Will BTC reach $100k?",
        "platform": "platform_a",
        "yes_price": 0.65,
        "no_price": 0.35,
        "volume": 1500000,
        "end_date": "2026-12-31T00:00:00Z",
        "category": "crypto",
    }


@pytest.fixture
def sample_markets():
    """List of sample markets for testing."""
    return [
        {
            "id": f"test-market-{i:03d}",
            "title": f"Test Market {i}",
            "platform": ["platform_a", "platform_b", "platform_c"][i % 3],
            "yes_price": round(0.3 + (i % 5) * 0.1, 2),
            "no_price": round(0.7 - (i % 5) * 0.1, 2),
            "volume": 100000 * (i + 1),
            "category": ["crypto", "politics", "sports"][i % 3],
        }
        for i in range(10)
    ]
