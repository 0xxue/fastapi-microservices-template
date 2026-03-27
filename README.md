# Prediction Market Aggregator

<p align="center">
  <img src="https://img.shields.io/badge/FastAPI-0.104-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white" />
  <img src="https://img.shields.io/badge/Nginx-Gateway-009639?style=for-the-badge&logo=nginx&logoColor=white" />
  <img src="https://img.shields.io/badge/Prometheus-Monitoring-E6522C?style=for-the-badge&logo=prometheus&logoColor=white" />
  <img src="https://img.shields.io/badge/Microservices-7_Services-FF6F00?style=for-the-badge" />
</p>

<p align="center">
  Real-time prediction market data aggregation platform with microservices architecture. Aggregates data from multiple platforms, enables cross-platform price comparison, arbitrage detection, and smart money tracking.
</p>

<p align="center">
  🔗 <a href="https://predict-demo.vercel.app">Live Demo</a> | <a href="https://predict-demo.vercel.app/smart-money.html">Smart Money</a> | <a href="https://predict-demo.vercel.app/arbitrage.html">Arbitrage</a> | <a href="https://predict-demo.vercel.app/market-detail.html">Market Detail</a>
  <br/>
  <sub>⚠️ UI demo only — static pages for preview, not connected to backend API</sub>
</p>

> **Note:** Inspired by real-world production experience. All business-specific code has been generalized and no proprietary information is included.

---

## Features

- **Multi-Platform Aggregation** — Adapter pattern for pluggable data sources (5+ platforms)
- **Cross-Platform Arbitrage** — Detect price differences across platforms for profit opportunities
- **Smart Money Tracking** — Monitor whale positions and big player movements
- **Microservices Architecture** — 7 independent services, each deployable separately
- **Nginx API Gateway** — Centralized routing, SSL, rate limiting, WebSocket/SSE support
- **Enterprise Middleware** — Circuit breaker, rate limiter, distributed tracing, retry with backoff, structured logging
- **Multi-Layer Cache** — Redis L1 (30s) + L2 (5min), 85%+ hit rate
- **Docker Compose** — Full stack orchestration with health checks
- **Prometheus + Grafana** — Service health, API latency, cache metrics
- **CI/CD** — GitHub Actions (test + build + Docker)

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│              Nginx API Gateway                    │
│     Rate Limiting | SSL | Load Balancing          │
└──────────────────────┬──────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────┐
│              Microservices (7)                    │
│                                                  │
│  ┌────────────┐ ┌────────────┐ ┌──────────────┐│
│  │ Market     │ │ Smart      │ │ Arbitrage    ││
│  │ Aggregator │ │ Money      │ │ Scanner      ││
│  └────────────┘ └────────────┘ └──────────────┘│
│  ┌────────────┐ ┌────────────┐ ┌──────────────┐│
│  │ Analytics  │ │ Odds       │ │ Market       ││
│  │ API        │ │ Compare    │ │ Radar        ││
│  └────────────┘ └────────────┘ └──────────────┘│
│  ┌────────────┐                                 │
│  │ Sim Trade  │                                 │
│  └────────────┘                                 │
└──────────────────────┬──────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────┐
│           Data Adapter Layer                     │
│  Pluggable adapters for each data source         │
│  Add new source = 1 new adapter file             │
└──────────────────────┬──────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────┐
│  MySQL | Redis (multi-layer cache) | Prometheus  │
└─────────────────────────────────────────────────┘
```

---

## Core Modules

### Market Aggregation (Adapter Pattern)

```python
class BaseAdapter(ABC):
    """All data sources implement this interface."""

    @abstractmethod
    async def fetch_markets(self) -> list[Market]: ...

    @abstractmethod
    async def fetch_market_detail(self, market_id: str) -> MarketDetail: ...

# Adding a new source = 1 new file, zero changes to core logic
```

### Smart Money Tracking

Monitors whale trader positions and movements across platforms. Detects large position changes and unusual activity patterns.

### Arbitrage Detection

Scans for price differences on the same event across multiple platforms. Calculates potential profit after fees.

### Enterprise Middleware

| Middleware | Purpose |
|-----------|---------|
| Circuit Breaker | Fault isolation (CLOSED → OPEN → HALF_OPEN) |
| Rate Limiter | Redis sliding window + burst allowance |
| Distributed Tracing | X-Trace-Id propagation across services |
| Retry | Exponential backoff + jitter |
| Structured Logging | JSON format for ELK/Loki |
| Error Handler | Consistent JSON error responses |

---

## Quick Start

```bash
# Docker (recommended)
docker compose up -d

# Manual
cd backend
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8001
```

## Project Structure

```
├── backend/
│   ├── app/
│   │   ├── adapters/      # Data source adapters (pluggable)
│   │   ├── api/           # API routes (markets, arbitrage, smart money, etc.)
│   │   ├── middleware/    # Circuit breaker, rate limiter, tracing
│   │   ├── services/     # Business logic + caching
│   │   └── main.py
│   └── tests/
├── services/              # Independent microservices
│   ├── smart-money/
│   ├── analytics-api/
│   ├── arbitrage-scanner/
│   ├── market-radar/
│   ├── odds-compare/
│   └── sim-trade-router/
├── nginx/nginx.conf       # API Gateway
├── monitoring/            # Prometheus config
├── docker-compose.yml
├── Makefile
├── docs/adr/              # Architecture decisions
└── .github/workflows/
```

## License

MIT

---

# 中文说明

预测市场数据聚合平台。微服务架构，聚合多个平台数据，支持跨平台比价、套利检测、聪明钱追踪。

### 技术亮点
- 7 个微服务 + Nginx 网关 + Docker 编排
- Adapter 模式（可插拔数据源）
- 企业级中间件（熔断器/限流/链路追踪）
- 多层缓存（命中率 85%+）
- Prometheus + Grafana 监控

```bash
docker compose up -d  # 一键启动
```

---

<p align="center">
  <sub>Built by <a href="https://github.com/0xxue">0xxuebao</a></sub>
</p>
