# ADR-003: Multi-Layer Caching Strategy

**Status:** Accepted
**Date:** 2025-12-01

## Context

External prediction market APIs have:
- Rate limits (e.g., Platform C: 100 req/min)
- Variable latency (200ms - 2s)
- Occasional downtime

Users expect sub-second page loads and real-time data.

## Decision

Implement a **two-layer Redis cache** with different TTLs.

## Implementation

```
Request flow:

1. Check L1 cache (hot data, TTL=30s)
   → HIT: return immediately (<1ms)
   → MISS: continue

2. Check L2 cache (API responses, TTL=5min)
   → HIT: return + async refresh L1
   → MISS: continue

3. Call external API
   → SUCCESS: update L1 + L2, return
   → FAILURE: return L2 stale data (if available) or error
```

## Cache Keys

```
L1: cache:markets:list:{category}:{page}     TTL=30s
L1: cache:market:detail:{id}                  TTL=30s
L2: api:platform_a:markets                    TTL=300s
L2: api:platform_b:markets                       TTL=300s
L2: api:platform_c:markets                        TTL=600s  (higher due to proxy latency)
```

## Results

- **Cache hit rate:** 85%+ in production
- **Average response time:** <50ms for cached requests
- **External API calls reduced by:** 80%

## Consequences

**Positive:**
- Fast response times even when external APIs are slow
- Graceful degradation: stale data > no data
- Significantly reduced external API usage (important for rate-limited APIs)

**Negative:**
- Data can be up to 30 seconds stale (acceptable for prediction markets)
- Cache invalidation complexity (solved with event-driven invalidation via Redis Pub/Sub)
