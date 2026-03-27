"""
Smart Money 微服务配置
可独立部署到单独服务器
"""
import os

# 服务配置
SERVICE_NAME = "smart-money"
SERVICE_PORT = int(os.getenv("SMART_MONEY_PORT", "8012"))
SERVICE_HOST = os.getenv("SMART_MONEY_HOST", "0.0.0.0")

# Worker 配置
WORKER_INTERVAL = int(os.getenv("WORKER_INTERVAL", "30"))  # 数据更新间隔(秒)
MIN_TRADE_AMOUNT = float(os.getenv("MIN_TRADE_AMOUNT", "1000"))  # 最小交易金额(美元)

# 缓存配置
CACHE_TYPE = os.getenv("CACHE_TYPE", "file")  # file 或 redis
CACHE_FILE = os.getenv("CACHE_FILE", "data/whale_cache.json")

# Redis 配置 (如果使用 redis)
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
REDIS_KEY_PREFIX = "smart_money:"

# API 配置
API_TIMEOUT = 30

# Platform A API
POLYMARKET_GAMMA_API = "https://gamma-api.platform_a.com"
POLYMARKET_DATA_API = "https://data-api.platform_a.com"
