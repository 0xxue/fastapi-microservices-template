# ADR-001: Microservices Architecture

**Status:** Accepted
**Date:** 2025-11-15
**Decision Makers:** Engineering Team

## Context

The prediction market aggregator needs to:
- Aggregate data from 5+ external platforms with different APIs
- Support real-time features (market radar, smart money tracking)
- Scale individual features independently
- Maintain high availability even when external APIs are unstable

## Decision

Adopt microservices architecture with 10 independent services, each responsible for a specific business domain.

## Rationale

**Why not monolith?**
- External data sources have different reliability levels; one failing source should not affect others
- Market Radar and Smart Money require heavy computation; they should scale independently
- Different services have different update frequencies (NBA: real-time, Analytics: hourly)

**Why not serverless?**
- Long-running WebSocket connections for real-time features
- Complex inter-service communication patterns
- Need consistent low-latency response times

## Consequences

**Positive:**
- Fault isolation: Platform C API down → only Platform C-related features affected
- Independent scaling: Market Radar can scale horizontally during high-traffic events
- Technology flexibility: each service can use optimal dependencies

**Negative:**
- Increased operational complexity (Docker, Nginx, monitoring)
- Network latency between services
- Distributed debugging requires tracing (mitigated by TraceMiddleware)

## Service Boundaries

| Service | Domain | Scaling Trigger |
|---------|--------|----------------|
| Main API | Market listing, search | User traffic |
| Market Radar | Anomaly detection | Market volatility |
| Smart Money | Whale tracking | Blockchain events |
| Arbitrage | Price differences | Cross-platform updates |
| Sim Trade | Paper trading | Active traders |
