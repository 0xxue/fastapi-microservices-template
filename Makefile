.PHONY: dev test build deploy clean logs health

# ============================================
# Development
# ============================================

dev:  ## Start all services in development mode
	docker compose up -d mysql redis
	cd backend && uvicorn app.main:app --reload --port 8001

dev-all:  ## Start all services including microservices
	docker compose up -d

dev-frontend:  ## Start frontend dev server
	cd frontend && npm run dev

# ============================================
# Testing
# ============================================

test:  ## Run all tests
	cd backend && python -m pytest tests/ -v --tb=short

test-cov:  ## Run tests with coverage report
	cd backend && python -m pytest tests/ -v --cov=app --cov-report=html --cov-report=term

test-unit:  ## Run unit tests only
	cd backend && python -m pytest tests/unit/ -v

test-integration:  ## Run integration tests (requires running services)
	cd backend && python -m pytest tests/integration/ -v

lint:  ## Run linter
	cd backend && python -m flake8 app/ --max-line-length=120
	cd backend && python -m mypy app/ --ignore-missing-imports

# ============================================
# Build & Deploy
# ============================================

build:  ## Build all Docker images
	docker compose build --no-cache

deploy:  ## Deploy to production
	docker compose -f docker-compose.yml up -d --build
	@echo "Deployed. Checking health..."
	@sleep 10
	@make health

deploy-rolling:  ## Rolling update (zero downtime)
	docker compose up -d --no-deps --build api
	docker compose up -d --no-deps --build market-radar
	docker compose up -d --no-deps --build smart-money
	@echo "Rolling deploy complete."

# ============================================
# Operations
# ============================================

health:  ## Check all service health
	@echo "=== Service Health ==="
	@curl -sf http://localhost:8001/health && echo " ✅ API" || echo " ❌ API"
	@curl -sf http://localhost:8010/health && echo " ✅ Market Radar" || echo " ❌ Market Radar"
	@curl -sf http://localhost:8011/health && echo " ✅ Smart Money" || echo " ❌ Smart Money"
	@curl -sf http://localhost:8012/health && echo " ✅ Analytics" || echo " ❌ Analytics"
	@curl -sf http://localhost:8013/health && echo " ✅ Arbitrage" || echo " ❌ Arbitrage"
	@curl -sf http://localhost:8014/health && echo " ✅ Odds Compare" || echo " ❌ Odds Compare"
	@curl -sf http://localhost:8015/health && echo " ✅ Sim Trade" || echo " ❌ Sim Trade"

logs:  ## Tail logs from all services
	docker compose logs -f --tail=50

logs-api:  ## Tail API logs only
	docker compose logs -f --tail=100 api

clean:  ## Stop and remove all containers, volumes
	docker compose down -v
	find . -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
	find . -type f -name "*.pyc" -delete 2>/dev/null || true

db-migrate:  ## Run database migrations
	cd backend && alembic upgrade head

db-rollback:  ## Rollback last migration
	cd backend && alembic downgrade -1

db-seed:  ## Seed database with sample data
	cd backend && python -m scripts.seed_data

# ============================================
# Help
# ============================================

help:  ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

.DEFAULT_GOAL := help
