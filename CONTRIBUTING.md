# Contributing Guide

Thank you for your interest in contributing to the Prediction Market Aggregator!

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 20+
- Docker & Docker Compose
- Make

### Setup Development Environment

```bash
# Clone the repo
git clone https://github.com/0xxue/predict-market-aggregator.git
cd predict-market-aggregator

# Start infrastructure
make dev-all

# Run tests
make test
```

## Development Workflow

1. **Fork** the repo and create a feature branch from `master`
2. **Write tests** for any new functionality
3. **Follow** the existing code style and patterns
4. **Run** `make test` and `make lint` before submitting
5. **Submit** a pull request with a clear description

## Code Structure

```
backend/app/
├── adapters/       # External data source adapters (Adapter Pattern)
├── api/            # FastAPI route handlers
├── middleware/      # Cross-cutting concerns (tracing, auth, rate limiting)
├── models/         # SQLAlchemy database models
├── schemas/        # Pydantic request/response schemas
├── services/       # Business logic layer
└── config.py       # Application configuration
```

## Adding a New Data Source

1. Create a new adapter in `backend/app/adapters/`:

```python
from .base import BaseAdapter

class NewPlatformAdapter(BaseAdapter):
    async def fetch_markets(self) -> list[Market]:
        # Implement platform-specific API call
        # Normalize response to standard Market format
        ...
```

2. Register it in the adapter registry
3. Add tests in `backend/tests/unit/test_adapters.py`
4. Update documentation

## Adding a New Microservice

1. Create a directory under `services/`:
```
services/new-service/
├── api.py
├── config.py
├── worker.py
├── requirements.txt
├── Dockerfile
└── README.md
```

2. Add it to `docker-compose.yml`
3. Add Nginx routing in `nginx/nginx.conf`
4. Add Prometheus target in `monitoring/prometheus.yml`

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add new arbitrage detection algorithm
fix: resolve cache invalidation issue
docs: update API documentation
test: add unit tests for rate limiter
chore: update dependencies
```

## Testing

```bash
make test          # All tests
make test-unit     # Unit tests only
make test-cov      # With coverage report
```

## Questions?

Open an issue or reach out to the maintainer.
