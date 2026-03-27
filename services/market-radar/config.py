"""
Market Radar 微服务配置
可独立部署到单独服务器
"""
import os

# 服务配置
SERVICE_NAME = "market-radar"
SERVICE_PORT = int(os.getenv("MARKET_RADAR_PORT", "8011"))
SERVICE_HOST = os.getenv("MARKET_RADAR_HOST", "0.0.0.0")

# Worker 配置
WORKER_INTERVAL = int(os.getenv("WORKER_INTERVAL", "30"))  # 数据更新间隔(秒)
MARKETS_TO_ANALYZE = int(os.getenv("MARKETS_TO_ANALYZE", "50"))  # 分析市场数量
TRADES_PER_MARKET = int(os.getenv("TRADES_PER_MARKET", "200"))  # 每市场交易数量

# 缓存配置
CACHE_TYPE = os.getenv("CACHE_TYPE", "file")  # file 或 redis
CACHE_FILE = os.getenv("CACHE_FILE", "data/radar_cache.json")

# Redis 配置 (如果使用 redis)
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
REDIS_KEY_PREFIX = "market_radar:"

# API 配置
API_TIMEOUT = 30  # API 请求超时(秒)

# Platform A API
POLYMARKET_GAMMA_API = "https://gamma-api.platform_a.com"
POLYMARKET_DATA_API = "https://data-api.platform_a.com"

# 异常检测配置
ANOMALY_CONFIG = {
    "volume_spike": {
        "name": "成交量飙升",
        "name_en": "Volume Spike",
        "icon": "📈",
        "multiplier": 5
    },
    "whale_trade": {
        "name": "大额交易",
        "name_en": "Whale Trade",
        "icon": "🐋",
        "multiplier": 20
    },
    "imbalance": {
        "name": "买卖失衡",
        "name_en": "Imbalance",
        "icon": "⚖️",
        "threshold": 0.85
    },
    "price_move": {
        "name": "价格异动",
        "name_en": "Price Move",
        "icon": "💹",
        "threshold": 0.1
    },
    "high_frequency": {
        "name": "高频交易",
        "name_en": "High Frequency",
        "icon": "⚡",
        "threshold": 10
    }
}
