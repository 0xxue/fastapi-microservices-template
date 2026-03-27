"""
Unit tests for Circuit Breaker middleware.
"""

import pytest
import asyncio
from app.middleware.circuit_breaker import CircuitBreaker, CircuitState, CircuitOpenError


@pytest.fixture
def breaker():
    return CircuitBreaker(name="test", failure_threshold=3, recovery_timeout=1)


class TestCircuitBreaker:
    """Test circuit breaker state transitions."""

    @pytest.mark.asyncio
    async def test_initial_state_is_closed(self, breaker):
        assert breaker.state == CircuitState.CLOSED

    @pytest.mark.asyncio
    async def test_successful_call_stays_closed(self, breaker):
        async def success():
            return "ok"

        result = await breaker.call(success)
        assert result == "ok"
        assert breaker.state == CircuitState.CLOSED
        assert breaker.failure_count == 0

    @pytest.mark.asyncio
    async def test_opens_after_threshold_failures(self, breaker):
        async def failing():
            raise ConnectionError("Service unavailable")

        for i in range(3):
            with pytest.raises(ConnectionError):
                await breaker.call(failing)

        assert breaker.state == CircuitState.OPEN
        assert breaker.failure_count == 3

    @pytest.mark.asyncio
    async def test_open_circuit_rejects_immediately(self, breaker):
        async def failing():
            raise ConnectionError("down")

        # Trip the circuit
        for _ in range(3):
            with pytest.raises(ConnectionError):
                await breaker.call(failing)

        # Next call should be rejected immediately
        with pytest.raises(CircuitOpenError):
            await breaker.call(failing)

    @pytest.mark.asyncio
    async def test_half_open_after_recovery_timeout(self, breaker):
        async def failing():
            raise ConnectionError("down")

        # Trip the circuit
        for _ in range(3):
            with pytest.raises(ConnectionError):
                await breaker.call(failing)

        assert breaker.state == CircuitState.OPEN

        # Wait for recovery timeout
        await asyncio.sleep(1.1)

        # Should transition to HALF_OPEN on next check
        async def success():
            return "recovered"

        result = await breaker.call(success)
        assert result == "recovered"

    @pytest.mark.asyncio
    async def test_stats_output(self, breaker):
        stats = breaker.stats
        assert stats["name"] == "test"
        assert stats["state"] == "closed"
        assert stats["failure_count"] == 0
