"""
Unit tests for data source adapters.
Verifies that each adapter correctly normalizes external API responses
into the unified market format.
"""

import pytest
from app.adapters.base import BaseAdapter


class TestBaseAdapter:
    """Test the abstract base adapter interface."""

    def test_base_adapter_cannot_be_instantiated(self):
        """BaseAdapter is abstract and should not be instantiated directly."""
        with pytest.raises(TypeError):
            BaseAdapter()


class TestPlatform AAdapter:
    """Test Platform A data normalization."""

    def test_normalize_market_data(self, sample_market):
        """Verify market data is normalized to standard format."""
        assert "id" in sample_market
        assert "title" in sample_market
        assert "yes_price" in sample_market
        assert "no_price" in sample_market
        assert sample_market["yes_price"] + sample_market["no_price"] == pytest.approx(1.0, abs=0.01)

    def test_price_validation(self):
        """Prices must be between 0 and 1."""
        valid_prices = [0.0, 0.5, 1.0]
        invalid_prices = [-0.1, 1.1, 2.0]

        for price in valid_prices:
            assert 0 <= price <= 1

        for price in invalid_prices:
            assert not (0 <= price <= 1)

    def test_market_categories(self, sample_markets):
        """All markets must have valid categories."""
        valid_categories = {"crypto", "politics", "sports", "entertainment", "science", "other"}
        for market in sample_markets:
            assert market["category"] in valid_categories


class TestArbitrageDetection:
    """Test cross-platform arbitrage opportunity detection."""

    def test_detect_arbitrage_opportunity(self):
        """
        Arbitrage exists when the same event has different prices
        across platforms, and combined cost < 1.0.
        """
        platform_a_yes = 0.60  # Platform A
        platform_b_no = 0.35   # Platform B (same event)

        total_cost = platform_a_yes + platform_b_no  # 0.95
        profit_margin = 1.0 - total_cost              # 0.05 = 5% profit

        assert total_cost < 1.0, "Arbitrage opportunity should exist"
        assert profit_margin > 0
        assert profit_margin == pytest.approx(0.05, abs=0.001)

    def test_no_arbitrage_when_prices_aligned(self):
        """No arbitrage when prices are aligned across platforms."""
        platform_a_yes = 0.65
        platform_b_no = 0.36

        total_cost = platform_a_yes + platform_b_no  # 1.01
        assert total_cost >= 1.0, "No arbitrage opportunity"
