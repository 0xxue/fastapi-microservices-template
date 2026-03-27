"""
预测市场聚合平台 - FastAPI 主入口
支持 Platform A, Platform B, Platform D, Platform C
支持微服务模式: 可代理请求到独立部署的微服务
"""

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.api import markets, health, platform_d, positions, platform_b, platform_a, platform_c, odds_compare, market_detail, analytics, image_proxy, sim_trade, wallet_analyze, manual_trade, crypto, watchlist, banners, news, twitter

# 微服务模式配置
# USE_MICROSERVICES=true 时，通过代理调用独立的微服务
# USE_MICROSERVICES=false 时，使用本地内置的 API
USE_MICROSERVICES = os.getenv("USE_MICROSERVICES", "false").lower() == "true"

# 始终需要 service_proxy 用于某些微服务 (如 odds-compare)
from app.api import service_proxy

if not USE_MICROSERVICES:
    from app.api import whale_trades, market_radar, nba, last_chance, latest_markets, epl, platform_b_launch, platform_b_whale, market_stream, cs2, lol

settings = get_settings()

# 创建 FastAPI 应用
app = FastAPI(
    title=settings.app_name,
    description="预测市场价格聚合比价平台 API",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS 配置（从环境变量读取，不硬编码）
cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 企业级中间件
from app.middleware.trace import TraceMiddleware
from app.middleware.rate_limiter import RateLimiter
app.add_middleware(TraceMiddleware)
app.add_middleware(RateLimiter, limit=int(os.getenv("RATE_LIMIT_PER_MINUTE", "60")), burst=10)

# 全局错误处理
from app.middleware.error_handler import global_error_handler
global_error_handler(app)

# Prometheus 指标
try:
    from prometheus_fastapi_instrumentator import Instrumentator
    Instrumentator().instrument(app).expose(app, endpoint="/metrics")
except ImportError:
    pass  # prometheus not installed, skip

# 注册路由
app.include_router(health.router, tags=["Health"])
app.include_router(positions.router, prefix="/api/v1", tags=["Positions"])  # Register positions before platform_d
app.include_router(markets.router, prefix="/api/v1", tags=["Markets"])
app.include_router(platform_d.router, prefix="/api/v1", tags=["Platform D"])
app.include_router(platform_b.router, prefix="/api/v1/platform_b", tags=["Platform B"])
app.include_router(platform_a.router, prefix="/api/v1/platform_a", tags=["Platform A"])
app.include_router(platform_c.router, prefix="/api/v1/platform_c", tags=["Platform C"])
app.include_router(odds_compare.router, prefix="/api/v1", tags=["Odds Compare"])
app.include_router(market_detail.router, prefix="/api/v1", tags=["Market Detail"])
app.include_router(crypto.router, prefix="/api/v1", tags=["Crypto Up/Down"])
app.include_router(analytics.router, prefix="/api/v1", tags=["Analytics"])
app.include_router(image_proxy.router, prefix="/api/v1", tags=["Image Proxy"])
app.include_router(sim_trade.router, tags=["Sim Trade"])
app.include_router(manual_trade.router, tags=["Manual Trade"])
app.include_router(wallet_analyze.router, tags=["Wallet Analyze"])
app.include_router(watchlist.router, prefix="/api/sim-trade/watchlist", tags=["Watchlist"])
app.include_router(banners.router, prefix="/api/v1", tags=["Banners"])
app.include_router(news.router, prefix="/api/v1", tags=["News"])
app.include_router(twitter.router, prefix="/api/v1", tags=["Twitter"])
# 根据模式注册路由
if USE_MICROSERVICES:
    # 微服务模式: 代理请求到独立微服务
    app.include_router(service_proxy.router, prefix="/api/v1", tags=["Service Proxy"])
    print("Mode: Microservices (proxy to external services)")
else:
    # 本地模式: 使用内置 API
    app.include_router(whale_trades.router, prefix="/api/v1", tags=["Whale Trades"])
    app.include_router(market_radar.router, prefix="/api/v1", tags=["Market Radar"])
    app.include_router(nba.router, prefix="/api/v1", tags=["NBA"])
    app.include_router(last_chance.router, prefix="/api/v1", tags=["Last Chance"])
    app.include_router(latest_markets.router, prefix="/api/v1", tags=["Latest Markets"])
    app.include_router(epl.router, prefix="/api/v1", tags=["EPL"])
    app.include_router(platform_b_launch.router, prefix="/api/v1", tags=["Platform B Launch"])
    app.include_router(platform_b_whale.router, prefix="/api/v1", tags=["Platform B Whale"])
    app.include_router(market_stream.router, prefix="/api/v1", tags=["Market Stream"])
    app.include_router(cs2.router, prefix="/api/v1", tags=["CS2 电竞"])
    app.include_router(lol.router, tags=["LoL 电竞"])
    # odds-compare 始终通过代理访问独立微服务
    app.include_router(service_proxy.router, prefix="/api/v1", tags=["Service Proxy"])
    print("Mode: Local (built-in APIs) + Odds Compare proxy")


# Platform C WebSocket 全局管理器
_platform_c_ws_manager = None

# Dune 定时任务调度器
_dune_scheduler = None


@app.on_event("startup")
async def startup_event():
    """应用启动事件"""
    global _platform_c_ws_manager, _dune_scheduler
    import logging; logging.getLogger(__name__).info(f"Starting {settings.app_name}...")
    logging.getLogger(__name__).info(f"Environment: {settings.app_env}")
    logging.getLogger(__name__).info(f"Debug: {settings.debug}")

    # 启动模拟跟单后台轮询
    from app.services.sim_trade_service import start_background_polling
    start_background_polling()

    # 启动 Dune 数据定时更新任务
    try:
        from app.services.dune_service import setup_scheduler, get_dune_stat, update_all_dune_stats
        _dune_scheduler = setup_scheduler(app)
        # 检查是否需要初始更新
        vol_total = await get_dune_stat("volume_total")
        if not vol_total:
            print("[Dune] No data found, running initial update...")
            await update_all_dune_stats()
    except Exception as e:
        logging.getLogger(__name__).info(f"[Dune] Failed to start scheduler: {e}")

    # 初始化 Platform C WebSocket（可选，需要配置 API 密钥）
    platform_c_key_id = os.getenv("KALSHI_API_KEY_ID", "")
    platform_c_private_key = os.getenv("KALSHI_PRIVATE_KEY", "")

    if platform_c_key_id and platform_c_private_key:
        try:
            from app.services.platform_c_websocket import init_platform_c_ws_manager
            _platform_c_ws_manager = init_platform_c_ws_manager(
                key_id=platform_c_key_id,
                private_key_pem=platform_c_private_key,
                use_demo=os.getenv("KALSHI_USE_DEMO", "false").lower() == "true"
            )
            await _platform_c_ws_manager.start()
            print("[Platform C WS] WebSocket manager started")
        except Exception as e:
            logging.getLogger(__name__).info(f"[Platform C WS] Failed to start WebSocket: {e}")
    else:
        print("[Platform C WS] No API keys configured, WebSocket disabled")


@app.on_event("shutdown")
async def shutdown_event():
    """应用关闭事件"""
    global _platform_c_ws_manager, _dune_scheduler
    logging.getLogger(__name__).info("Shutting down...")

    # 关闭 Dune 定时任务
    if _dune_scheduler:
        _dune_scheduler.shutdown()
        print("[Dune] Scheduler stopped")

    # 关闭 Platform C WebSocket
    if _platform_c_ws_manager:
        await _platform_c_ws_manager.stop()
        print("[Platform C WS] WebSocket manager stopped")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)


