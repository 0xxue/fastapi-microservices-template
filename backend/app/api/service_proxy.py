"""
微服务代理
主后端通过此模块调用独立部署的微服务
支持本地模式和远程模式
"""
import os
from typing import Optional
import httpx
from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse

router = APIRouter()

# ============ 微服务配置 ============

# Market Radar 服务
MARKET_RADAR_ENABLED = os.getenv("MARKET_RADAR_ENABLED", "true").lower() == "true"
MARKET_RADAR_URL = os.getenv("MARKET_RADAR_URL", "http://localhost:8011")

# Smart Money 服务
SMART_MONEY_ENABLED = os.getenv("SMART_MONEY_ENABLED", "true").lower() == "true"
SMART_MONEY_URL = os.getenv("SMART_MONEY_URL", "http://localhost:8012")

# NBA 服务
NBA_ENABLED = os.getenv("NBA_ENABLED", "true").lower() == "true"
NBA_URL = os.getenv("NBA_URL", "http://localhost:8013")

# Last Chance 服务
LAST_CHANCE_ENABLED = os.getenv("LAST_CHANCE_ENABLED", "true").lower() == "true"
LAST_CHANCE_URL = os.getenv("LAST_CHANCE_URL", "http://localhost:8014")

# Odds Compare 服务
ODDS_COMPARE_ENABLED = os.getenv("ODDS_COMPARE_ENABLED", "true").lower() == "true"
ODDS_COMPARE_URL = os.getenv("ODDS_COMPARE_URL", "http://localhost:8015")

# EPL 服务
EPL_ENABLED = os.getenv("EPL_ENABLED", "true").lower() == "true"
EPL_URL = os.getenv("EPL_URL", "http://localhost:8016")

# 代理超时 (odds-compare 需要更长时间因为调用多个外部 API)
PROXY_TIMEOUT = int(os.getenv("PROXY_TIMEOUT", "60"))


async def proxy_request(service_url: str, path: str, params: dict = None) -> dict:
    """代理请求到微服务"""
    url = f"{service_url}{path}"

    async with httpx.AsyncClient(timeout=PROXY_TIMEOUT) as client:
        try:
            response = await client.get(url, params=params)
            return response.json()
        except httpx.ConnectError:
            return {"error": "Service unavailable", "status": "offline"}
        except httpx.TimeoutException:
            return {"error": "Service timeout", "status": "timeout"}
        except Exception as e:
            return {"error": str(e), "status": "error"}


# ============ Market Radar 代理 ============

@router.get("/market-radar")
async def proxy_market_radar(
    time_range: Optional[str] = Query("all"),
    anomaly_type: Optional[str] = Query(None),
    min_score: int = Query(0),
    market_type: Optional[str] = Query("all"),
    limit: int = Query(50)
):
    """代理 Market Radar 请求"""
    if not MARKET_RADAR_ENABLED:
        return {"error": "Market Radar service is disabled", "status": "disabled"}

    params = {
        "time_range": time_range,
        "anomaly_type": anomaly_type,
        "min_score": min_score,
        "market_type": market_type,
        "limit": limit
    }
    # 移除 None 值
    params = {k: v for k, v in params.items() if v is not None}

    return await proxy_request(MARKET_RADAR_URL, "/api/v1/market-radar", params)


@router.get("/market-radar/hot-markets")
async def proxy_market_radar_hot(
    time_range: Optional[str] = Query("24h"),
    limit: int = Query(10)
):
    """代理热门市场请求"""
    if not MARKET_RADAR_ENABLED:
        return {"error": "Market Radar service is disabled", "status": "disabled"}

    return await proxy_request(
        MARKET_RADAR_URL,
        "/api/v1/market-radar/hot-markets",
        {"time_range": time_range, "limit": limit}
    )


@router.get("/market-radar/config")
async def proxy_market_radar_config():
    """代理配置请求"""
    if not MARKET_RADAR_ENABLED:
        return {"error": "Market Radar service is disabled", "status": "disabled"}

    return await proxy_request(MARKET_RADAR_URL, "/api/v1/market-radar/config")


# ============ Smart Money 代理 ============

@router.get("/whale-trades")
async def proxy_whale_trades(
    platform: Optional[str] = Query("all"),
    threshold: float = Query(1000),
    category: Optional[str] = Query(None),
    time_range: Optional[str] = Query("all"),
    limit: int = Query(100)
):
    """代理鲸鱼交易请求"""
    if not SMART_MONEY_ENABLED:
        return {"error": "Smart Money service is disabled", "status": "disabled"}

    params = {
        "platform": platform,
        "threshold": threshold,
        "category": category,
        "time_range": time_range,
        "limit": limit
    }
    params = {k: v for k, v in params.items() if v is not None}

    return await proxy_request(SMART_MONEY_URL, "/api/v1/whale-trades", params)


@router.get("/whale-trades/sentiment")
async def proxy_whale_sentiment(
    platform: Optional[str] = Query("all"),
    time_range: Optional[str] = Query("all")
):
    """代理市场情绪请求"""
    if not SMART_MONEY_ENABLED:
        return {"error": "Smart Money service is disabled", "status": "disabled"}

    return await proxy_request(
        SMART_MONEY_URL,
        "/api/v1/whale-trades/sentiment",
        {"platform": platform, "time_range": time_range}
    )


@router.get("/whale-trades/categories")
async def proxy_whale_categories():
    """代理分类请求"""
    if not SMART_MONEY_ENABLED:
        return {"error": "Smart Money service is disabled", "status": "disabled"}

    return await proxy_request(SMART_MONEY_URL, "/api/v1/whale-trades/categories")


# ============ NBA 代理 ============

@router.get("/nba/games")
async def proxy_nba_games(
    value_only: bool = Query(False),
    min_volume: float = Query(0),
    min_edge: float = Query(0),
    limit: int = Query(50)
):
    """代理 NBA 比赛请求"""
    if not NBA_ENABLED:
        return {"error": "NBA service is disabled", "status": "disabled"}

    params = {
        "value_only": value_only,
        "min_volume": min_volume,
        "min_edge": min_edge,
        "limit": limit
    }

    return await proxy_request(NBA_URL, "/api/v1/nba/games", params)


@router.get("/nba/value-picks")
async def proxy_nba_value_picks(
    min_edge: float = Query(0.05),
    limit: int = Query(10)
):
    """代理 NBA 价值投注推荐请求"""
    if not NBA_ENABLED:
        return {"error": "NBA service is disabled", "status": "disabled"}

    return await proxy_request(
        NBA_URL,
        "/api/v1/nba/value-picks",
        {"min_edge": min_edge, "limit": limit}
    )


@router.get("/nba/standings")
async def proxy_nba_standings():
    """代理 NBA 战绩请求"""
    if not NBA_ENABLED:
        return {"error": "NBA service is disabled", "status": "disabled"}

    return await proxy_request(NBA_URL, "/api/v1/nba/standings")


@router.get("/nba/scoreboard")
async def proxy_nba_scoreboard():
    """代理 NBA 比分请求"""
    if not NBA_ENABLED:
        return {"error": "NBA service is disabled", "status": "disabled"}

    return await proxy_request(NBA_URL, "/api/v1/nba/scoreboard")


@router.get("/nba/config")
async def proxy_nba_config():
    """代理 NBA 配置请求"""
    if not NBA_ENABLED:
        return {"error": "NBA service is disabled", "status": "disabled"}

    return await proxy_request(NBA_URL, "/api/v1/nba/config")


# ============ Last Chance 代理 ============

@router.get("/last-chance/markets")
async def proxy_last_chance_markets(
    urgency: Optional[str] = Query(None),
    min_liquidity: float = Query(1000),
    min_volume: float = Query(0),
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100)
):
    """代理即将结束市场请求"""
    if not LAST_CHANCE_ENABLED:
        return {"error": "Last Chance service is disabled", "status": "disabled"}

    params = {
        "urgency": urgency,
        "min_liquidity": min_liquidity,
        "min_volume": min_volume,
        "category": category,
        "search": search,
        "limit": limit
    }
    params = {k: v for k, v in params.items() if v is not None}

    return await proxy_request(LAST_CHANCE_URL, "/api/v1/last-chance/markets", params)


@router.get("/last-chance/stats")
async def proxy_last_chance_stats():
    """代理统计请求"""
    if not LAST_CHANCE_ENABLED:
        return {"error": "Last Chance service is disabled", "status": "disabled"}

    return await proxy_request(LAST_CHANCE_URL, "/api/v1/last-chance/stats")


@router.get("/last-chance/config")
async def proxy_last_chance_config():
    """代理配置请求"""
    if not LAST_CHANCE_ENABLED:
        return {"error": "Last Chance service is disabled", "status": "disabled"}

    return await proxy_request(LAST_CHANCE_URL, "/api/v1/last-chance/config")


# ============ Odds Compare 代理 ============

@router.get("/odds-compare/nba")
async def proxy_odds_compare_nba(
    include_odds_api: bool = Query(True, description="是否包含 The Odds API 数据")
):
    """代理 NBA 赔率对比请求"""
    if not ODDS_COMPARE_ENABLED:
        return {"error": "Odds Compare service is disabled", "status": "disabled"}

    return await proxy_request(
        ODDS_COMPARE_URL,
        "/api/v1/odds-compare/nba",
        {"include_odds_api": include_odds_api}
    )


@router.get("/odds-compare/arbitrage")
async def proxy_odds_compare_arbitrage(
    min_score: int = Query(30, description="最小套利分数"),
    min_diff: float = Query(3.0, description="最小差价百分比")
):
    """代理套利机会请求"""
    if not ODDS_COMPARE_ENABLED:
        return {"error": "Odds Compare service is disabled", "status": "disabled"}

    return await proxy_request(
        ODDS_COMPARE_URL,
        "/api/v1/odds-compare/arbitrage",
        {"min_score": min_score, "min_diff": min_diff}
    )


@router.get("/odds-compare/config")
async def proxy_odds_compare_config():
    """代理配置请求"""
    if not ODDS_COMPARE_ENABLED:
        return {"error": "Odds Compare service is disabled", "status": "disabled"}

    return await proxy_request(ODDS_COMPARE_URL, "/api/v1/odds-compare/config")


# ============ EPL 代理 ============

@router.get("/epl/games")
async def proxy_epl_games(
    days: int = Query(7),
    value_only: bool = Query(False),
    min_volume: float = Query(0),
    min_edge: float = Query(0),
    limit: int = Query(50)
):
    """代理 EPL 比赛请求"""
    if not EPL_ENABLED:
        return {"error": "EPL service is disabled", "status": "disabled"}

    params = {
        "days": days,
        "value_only": value_only,
        "min_volume": min_volume,
        "min_edge": min_edge,
        "limit": limit
    }

    return await proxy_request(EPL_URL, "/api/v1/epl/games", params)


@router.get("/epl/value-picks")
async def proxy_epl_value_picks(
    min_edge: float = Query(0.05),
    limit: int = Query(10)
):
    """代理 EPL 价值投注推荐请求"""
    if not EPL_ENABLED:
        return {"error": "EPL service is disabled", "status": "disabled"}

    return await proxy_request(
        EPL_URL,
        "/api/v1/epl/value-picks",
        {"min_edge": min_edge, "limit": limit}
    )


@router.get("/epl/standings")
async def proxy_epl_standings():
    """代理 EPL 积分榜请求"""
    if not EPL_ENABLED:
        return {"error": "EPL service is disabled", "status": "disabled"}

    return await proxy_request(EPL_URL, "/api/v1/epl/standings")


@router.get("/epl/scoreboard")
async def proxy_epl_scoreboard(date: str = Query(None)):
    """代理 EPL 比分请求"""
    if not EPL_ENABLED:
        return {"error": "EPL service is disabled", "status": "disabled"}

    params = {"date": date} if date else {}
    return await proxy_request(EPL_URL, "/api/v1/epl/scoreboard", params)


@router.get("/epl/config")
async def proxy_epl_config():
    """代理 EPL 配置请求"""
    if not EPL_ENABLED:
        return {"error": "EPL service is disabled", "status": "disabled"}

    return await proxy_request(EPL_URL, "/api/v1/epl/config")


# ============ 健康检查 ============

@router.get("/services/health")
async def services_health():
    """检查所有微服务健康状态"""
    status = {
        "market_radar": {"enabled": MARKET_RADAR_ENABLED, "url": MARKET_RADAR_URL, "status": "unknown"},
        "smart_money": {"enabled": SMART_MONEY_ENABLED, "url": SMART_MONEY_URL, "status": "unknown"},
        "nba": {"enabled": NBA_ENABLED, "url": NBA_URL, "status": "unknown"},
        "last_chance": {"enabled": LAST_CHANCE_ENABLED, "url": LAST_CHANCE_URL, "status": "unknown"},
        "odds_compare": {"enabled": ODDS_COMPARE_ENABLED, "url": ODDS_COMPARE_URL, "status": "unknown"},
        "epl": {"enabled": EPL_ENABLED, "url": EPL_URL, "status": "unknown"}
    }

    if MARKET_RADAR_ENABLED:
        result = await proxy_request(MARKET_RADAR_URL, "/health")
        status["market_radar"]["status"] = result.get("status", "error")
        status["market_radar"]["events_count"] = result.get("events_count", 0)

    if SMART_MONEY_ENABLED:
        result = await proxy_request(SMART_MONEY_URL, "/health")
        status["smart_money"]["status"] = result.get("status", "error")
        status["smart_money"]["trades_count"] = result.get("trades_count", 0)

    if NBA_ENABLED:
        result = await proxy_request(NBA_URL, "/health")
        status["nba"]["status"] = result.get("status", "error")
        status["nba"]["games_count"] = result.get("games_count", 0)

    if LAST_CHANCE_ENABLED:
        result = await proxy_request(LAST_CHANCE_URL, "/health")
        status["last_chance"]["status"] = result.get("status", "error")
        status["last_chance"]["markets_count"] = result.get("markets_count", 0)

    if ODDS_COMPARE_ENABLED:
        result = await proxy_request(ODDS_COMPARE_URL, "/health")
        status["odds_compare"]["status"] = result.get("status", "error")
        status["odds_compare"]["odds_api_configured"] = result.get("odds_api_configured", False)

    if EPL_ENABLED:
        result = await proxy_request(EPL_URL, "/health")
        status["epl"]["status"] = result.get("status", "error")
        status["epl"]["games_count"] = result.get("games_count", 0)

    return status
