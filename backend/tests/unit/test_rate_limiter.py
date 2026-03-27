"""
Unit tests for Rate Limiter middleware.
"""

import pytest
from app.middleware.rate_limiter import RateLimiter


class TestRateLimiterLocal:
    """Test in-memory rate limiter (no Redis)."""

    def test_allows_requests_within_limit(self):
        limiter = RateLimiter(app=None, limit=5, window=60, burst=0)

        for i in range(5):
            allowed, remaining, _ = limiter._check_local(
                "user:1", __import__("time").time(), __import__("time").time() - 60
            )
            assert allowed, f"Request {i+1} should be allowed"

    def test_blocks_requests_over_limit(self):
        limiter = RateLimiter(app=None, limit=3, window=60, burst=0)
        import time
        now = time.time()

        for _ in range(3):
            limiter._check_local("user:2", now, now - 60)

        allowed, remaining, _ = limiter._check_local("user:2", now, now - 60)
        assert not allowed, "4th request should be blocked"
        assert remaining == 0

    def test_burst_allowance(self):
        limiter = RateLimiter(app=None, limit=3, window=60, burst=2)
        import time
        now = time.time()

        # 3 normal + 2 burst = 5 allowed
        for i in range(5):
            allowed, _, _ = limiter._check_local("user:3", now, now - 60)
            assert allowed, f"Request {i+1} should be allowed (burst)"

        # 6th should be blocked
        allowed, _, _ = limiter._check_local("user:3", now, now - 60)
        assert not allowed, "6th request should be blocked"
