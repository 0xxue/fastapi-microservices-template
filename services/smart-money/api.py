import os
"""
Smart Money API 服务
从缓存读取数据，响应极快 (<100ms)
"""
import asyncio
import threading
from datetime import datetime, timedelta
from typing import Optional, Literal
from contextlib import asynccontextmanager

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from config import SERVICE_NAME, SERVICE_HOST, SERVICE_PORT
from worker import worker_loop, get_cache


# ============ 启动 Worker ============

def start_worker_thread():
    """在后台线程中启动 worker"""
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    loop.run_until_complete(worker_loop())


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    worker_thread = threading.Thread(target=start_worker_thread, daemon=True)
    worker_thread.start()
    print(f"[API] Worker thread started")
    yield
    print(f"[API] Shutting down...")


# ============ FastAPI App ============

app = FastAPI(
    title="Smart Money Service",
    description="Platform A 鲸鱼交易追踪微服务",
    version="1.0.0",
    lifespan=lifespan
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============ API 路由 ============

@app.get("/health")
async def health_check():
    """健康检查"""
    cache = get_cache()
    return {
        "service": SERVICE_NAME,
        "status": "ready" if cache.get("is_ready") else "warming_up",
        "last_updated": cache.get("last_updated"),
        "trades_count": len(cache.get("trades", []))
    }


@app.get("/api/v1/whale-trades")
async def get_whale_trades(
    platform: Optional[Literal["platform_a", "platform_c", "all"]] = Query("all"),
    threshold: float = Query(1000),
    category: Optional[str] = Query(None),
    time_range: Optional[Literal["1h", "24h", "7d", "all"]] = Query("all"),
    limit: int = Query(100)
):
    """
    获取鲸鱼交易数据 (从缓存读取，响应极快)
    """
    cache = get_cache()

    if not cache.get("is_ready"):
        return {
            "trades": [],
            "total_count": 0,
            "total_volume": 0,
            "avg_amount": 0,
            "buy_count": 0,
            "sell_count": 0,
            "last_updated": datetime.now().isoformat(),
            "status": "warming_up"
        }

    trades = cache.get("trades", [])

    # 平台筛选
    if platform and platform != "all":
        trades = [t for t in trades if t['platform'] == platform]

    # 金额筛选
    if threshold > 0:
        trades = [t for t in trades if t['amount'] >= threshold]

    # 分类筛选
    if category:
        trades = [t for t in trades if t.get('category') == category]

    # 时间筛选
    if time_range != "all":
        now = datetime.now()
        hours_map = {"1h": 1, "24h": 24, "7d": 168}
        cutoff = now - timedelta(hours=hours_map.get(time_range, 24))
        trades = [t for t in trades if datetime.fromisoformat(t['time']) >= cutoff]

    # 统计
    total_volume = sum(t['amount'] for t in trades)
    buy_trades = [t for t in trades if t['side'] == 'BUY']
    sell_trades = [t for t in trades if t['side'] == 'SELL']

    return {
        "trades": trades[:limit],
        "total_count": len(trades),
        "total_volume": round(total_volume, 2),
        "avg_amount": round(total_volume / len(trades), 2) if trades else 0,
        "buy_count": len(buy_trades),
        "sell_count": len(sell_trades),
        "last_updated": cache.get("last_updated")
    }


@app.get("/api/v1/whale-trades/sentiment")
async def get_sentiment(
    platform: Optional[Literal["platform_a", "platform_c", "all"]] = Query("all"),
    time_range: Optional[Literal["1h", "24h", "7d", "all"]] = Query("all")
):
    """获取市场情绪"""
    cache = get_cache()

    if not cache.get("is_ready"):
        return {
            "buy_volume": 0,
            "sell_volume": 0,
            "buy_count": 0,
            "sell_count": 0,
            "sentiment": "neutral",
            "sentiment_score": 0
        }

    trades = cache.get("trades", [])

    # 平台筛选
    if platform and platform != "all":
        trades = [t for t in trades if t['platform'] == platform]

    # 时间筛选
    if time_range != "all":
        now = datetime.now()
        hours_map = {"1h": 1, "24h": 24, "7d": 168}
        cutoff = now - timedelta(hours=hours_map.get(time_range, 24))
        trades = [t for t in trades if datetime.fromisoformat(t['time']) >= cutoff]

    buy_trades = [t for t in trades if t['side'] == 'BUY']
    sell_trades = [t for t in trades if t['side'] == 'SELL']

    buy_volume = sum(t['amount'] for t in buy_trades)
    sell_volume = sum(t['amount'] for t in sell_trades)

    total = buy_volume + sell_volume
    if total > 0:
        sentiment_score = (buy_volume - sell_volume) / total * 100
    else:
        sentiment_score = 0

    if sentiment_score > 20:
        sentiment = 'bullish'
    elif sentiment_score < -20:
        sentiment = 'bearish'
    else:
        sentiment = 'neutral'

    return {
        "buy_volume": round(buy_volume, 2),
        "sell_volume": round(sell_volume, 2),
        "buy_count": len(buy_trades),
        "sell_count": len(sell_trades),
        "sentiment": sentiment,
        "sentiment_score": round(sentiment_score, 1)
    }


@app.get("/api/v1/whale-trades/categories")
async def get_categories():
    """获取可用分类"""
    cache = get_cache()
    return {
        "categories": cache.get("categories", [])
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=SERVICE_HOST, port=SERVICE_PORT)
