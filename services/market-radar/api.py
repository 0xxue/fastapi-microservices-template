import os
"""
Market Radar API 服务
从缓存读取数据，响应极快 (<100ms)
"""
import asyncio
import threading
from datetime import datetime
from typing import Optional, Literal
from contextlib import asynccontextmanager

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from config import SERVICE_NAME, SERVICE_HOST, SERVICE_PORT, ANOMALY_CONFIG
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
    # 启动 worker 线程
    worker_thread = threading.Thread(target=start_worker_thread, daemon=True)
    worker_thread.start()
    print(f"[API] Worker thread started")
    yield
    print(f"[API] Shutting down...")


# ============ FastAPI App ============

app = FastAPI(
    title="Market Radar Service",
    description="Platform A 市场异动雷达微服务",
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
        "events_count": len(cache.get("events", []))
    }


@app.get("/api/v1/market-radar")
async def get_market_radar(
    time_range: Optional[Literal["1h", "6h", "24h", "all"]] = Query("all"),
    anomaly_type: Optional[str] = Query(None),
    min_score: int = Query(0),
    market_type: Optional[Literal["short_term", "sports", "general", "all"]] = Query("all"),
    limit: int = Query(50)
):
    """
    获取市场异动雷达数据 (从缓存读取，响应极快)
    """
    cache = get_cache()

    if not cache.get("is_ready"):
        return {
            "events": [],
            "total_count": 0,
            "stats": {"markets_analyzed": 0, "total_events": 0, "anomaly_types": {}, "market_types": {}, "total_volume": 0},
            "sentiment": {"label": "neutral", "buy_pct": 50, "sell_pct": 50, "buy_volume": 0, "sell_volume": 0, "buy_count": 0, "sell_count": 0},
            "last_updated": datetime.now().isoformat(),
            "status": "warming_up"
        }

    events = cache.get("events", [])

    # 时间筛选
    if time_range != "all":
        now = datetime.now().timestamp()
        hours_map = {"1h": 1, "6h": 6, "24h": 24}
        cutoff = now - hours_map.get(time_range, 24) * 3600
        events = [e for e in events if e['timestamp'] >= cutoff]

    # 异常类型筛选
    if anomaly_type:
        events = [e for e in events if anomaly_type in e['anomalies']]

    # 评分筛选
    if min_score > 0:
        events = [e for e in events if e['score'] >= min_score]

    # 市场类型筛选
    if market_type and market_type != "all":
        events = [e for e in events if e['market_type'] == market_type]

    # 重新计算统计
    anomaly_counts = {}
    market_type_counts = {}
    for e in events:
        for a in e['anomalies']:
            anomaly_counts[a] = anomaly_counts.get(a, 0) + 1
        market_type_counts[e['market_type']] = market_type_counts.get(e['market_type'], 0) + 1

    # 重新计算情绪
    total_buy = sum(e['net_volume'] for e in events if e['net_volume'] > 0)
    total_sell = sum(abs(e['net_volume']) for e in events if e['net_volume'] < 0)
    total = total_buy + total_sell
    buy_pct = (total_buy / total * 100) if total > 0 else 50

    if buy_pct > 65:
        sentiment_label = "bullish"
    elif buy_pct > 55:
        sentiment_label = "slightly_bullish"
    elif buy_pct < 35:
        sentiment_label = "bearish"
    elif buy_pct < 45:
        sentiment_label = "slightly_bearish"
    else:
        sentiment_label = "neutral"

    return {
        "events": events[:limit],
        "total_count": len(events),
        "stats": {
            "markets_analyzed": cache.get("stats", {}).get("markets_analyzed", 0),
            "total_events": len(events),
            "anomaly_types": anomaly_counts,
            "market_types": market_type_counts,
            "total_volume": round(sum(e['total_volume'] for e in events), 2)
        },
        "sentiment": {
            "label": sentiment_label,
            "buy_pct": round(buy_pct, 1),
            "sell_pct": round(100 - buy_pct, 1),
            "buy_volume": round(total_buy, 2),
            "sell_volume": round(total_sell, 2),
            "buy_count": len([e for e in events if e['is_buy']]),
            "sell_count": len([e for e in events if not e['is_buy']])
        },
        "last_updated": cache.get("last_updated")
    }


@app.get("/api/v1/market-radar/hot-markets")
async def get_hot_markets(
    time_range: Optional[Literal["1h", "6h", "24h", "all"]] = Query("24h"),
    limit: int = Query(10)
):
    """获取热门异动市场"""
    response = await get_market_radar(time_range=time_range, limit=500)
    events = response.get("events", [])

    # 按市场聚合
    market_events = {}
    for e in events:
        key = e['condition_id']
        if key not in market_events:
            market_events[key] = {
                "market": e['market'],
                "market_slug": e['market_slug'],
                "market_type": e['market_type'],
                "event_count": 0,
                "total_volume": 0,
                "max_score": 0
            }
        market_events[key]["event_count"] += 1
        market_events[key]["total_volume"] += e['total_volume']
        market_events[key]["max_score"] = max(market_events[key]["max_score"], e['score'])

    sorted_markets = sorted(
        market_events.values(),
        key=lambda x: x["event_count"],
        reverse=True
    )[:limit]

    return {
        "hot_markets": sorted_markets,
        "last_updated": response.get("last_updated")
    }


@app.get("/api/v1/market-radar/config")
async def get_radar_config():
    """获取雷达配置信息"""
    return {
        "anomaly_types": ANOMALY_CONFIG,
        "market_types": {
            "short_term": {"name": "短期市场", "name_en": "Short-term"},
            "sports": {"name": "体育市场", "name_en": "Sports"},
            "general": {"name": "一般市场", "name_en": "General"}
        },
        "score_levels": {
            "strong": {"min": 70, "label": "强信号", "label_en": "Strong"},
            "medium": {"min": 40, "label": "中等信号", "label_en": "Medium"},
            "weak": {"min": 0, "label": "弱信号", "label_en": "Weak"}
        }
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=SERVICE_HOST, port=SERVICE_PORT)
