# ADR-002: Adapter Pattern for Data Sources

**Status:** Accepted
**Date:** 2025-11-20

## Context

The platform aggregates data from 5+ external prediction market platforms. Each platform has:
- Different API endpoints and authentication methods
- Different response formats (JSON structures, field naming conventions)
- Different rate limits and reliability levels

## Decision

Use the **Adapter Pattern** to abstract all data source differences behind a unified interface.

## Implementation

```python
class BaseAdapter(ABC):
    @abstractmethod
    async def fetch_markets(self) -> list[Market]: ...

    @abstractmethod
    async def fetch_market_detail(self, id: str) -> MarketDetail: ...

    @abstractmethod
    async def get_platform_name(self) -> str: ...
```

Each platform implements this interface:
- `Platform AAdapter` — REST API, no auth required
- `Platform BAdapter` — REST API with API key
- `Platform CAdapter` — REST API, US-region proxy required
- `Platform DAdapter` — REST API with WebSocket updates
- `Platform EAdapter` — REST API

## Consequences

**Positive:**
- Adding a new platform = 1 new file, zero changes to core logic
- Easy to mock in tests (swap real adapter with test adapter)
- Platform-specific bugs are isolated to their adapter

**Negative:**
- Some platforms have unique features that don't map to the unified interface
- Solved with optional `extra_data` field in the Market schema
