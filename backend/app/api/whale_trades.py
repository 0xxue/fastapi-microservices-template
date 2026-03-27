"""
鲸鱼交易追踪 API
监控 Platform A 和 Platform C 的大额交易
"""

from fastapi import APIRouter, Query, HTTPException
from pydantic import BaseModel
from typing import List, Optional, Literal
from datetime import datetime
import httpx
import asyncio

router = APIRouter()

# ============ 数据模型 ============

class WhaleTrade(BaseModel):
    """鲸鱼交易数据模型"""
    id: str
    platform: Literal["platform_a", "platform_c"]
    market: str
    outcome: str
    amount: float
    side: Literal["BUY", "SELL"]
    price: float
    time: str
    time_ago: str
    trader_address: str
    category: Optional[str] = None
    market_slug: Optional[str] = None
    transaction_hash: Optional[str] = None


class WhaleTradesResponse(BaseModel):
    """鲸鱼交易响应模型"""
    trades: List[WhaleTrade]
    total_count: int
    total_volume: float
    avg_amount: float
    buy_count: int
    sell_count: int
    last_updated: str


class MarketSentiment(BaseModel):
    """市场情绪数据"""
    buy_volume: float
    sell_volume: float
    buy_count: int
    sell_count: int
    sentiment: str  # "bullish", "bearish", "neutral"
    sentiment_score: float  # -100 to 100


# ============ 工具函数 ============

def get_time_ago(timestamp: int) -> str:
    """计算时间差 - 使用 UTC 时间"""
    from datetime import timezone
    now = datetime.now(timezone.utc)
    trade_time = datetime.fromtimestamp(timestamp, tz=timezone.utc)
    diff = now - trade_time

    seconds = int(diff.total_seconds())
    if seconds < 0:
        return "just now"
    if seconds < 60:
        return f"{seconds}s ago"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes}m ago"
    hours = minutes // 60
    if hours < 24:
        return f"{hours}h ago"
    days = hours // 24
    return f"{days}d ago"


def categorize_market(title: str) -> str:
    """根据市场标题分类"""
    title_lower = title.lower()

    # 政治相关
    if any(word in title_lower for word in ['trump', 'biden', 'election', 'president', 'senate', 'congress', 'vote', 'republican', 'democrat', 'political']):
        return "Politics"

    # 体育相关
    if any(word in title_lower for word in ['nba', 'nfl', 'mlb', 'soccer', 'football', 'basketball', 'baseball', 'sports', 'game', 'championship', 'super bowl', 'world cup']):
        return "Sports"

    # 加密货币相关
    if any(word in title_lower for word in ['bitcoin', 'btc', 'ethereum', 'eth', 'crypto', 'blockchain', 'coin', 'token', 'defi', 'nft']):
        return "Crypto"

    # 经济/金融相关
    if any(word in title_lower for word in ['fed', 'interest rate', 'inflation', 'gdp', 'stock', 'market', 'economy', 'recession', 'unemployment']):
        return "Economics"

    # 科技相关
    if any(word in title_lower for word in ['ai', 'openai', 'google', 'apple', 'microsoft', 'tesla', 'tech', 'spacex', 'rocket']):
        return "Technology"

    # 娱乐相关
    if any(word in title_lower for word in ['oscar', 'grammy', 'movie', 'music', 'celebrity', 'entertainment', 'award']):
        return "Entertainment"

    return "Other"


# ============ Platform A API ============

async def fetch_platform_a_trades(limit: int = 200) -> List[dict]:
    """从 Platform A 获取交易数据"""
    url = f"https://data-api.platform_a.com/trades?limit={limit}"

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            response = await client.get(url)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            print(f"Error fetching Platform A trades: {e}")
            return []


def transform_platform_a_trade(trade: dict) -> WhaleTrade:
    """转换 Platform A 交易数据"""
    from datetime import timezone
    amount = trade.get("size", 0) * trade.get("price", 0)
    timestamp = trade.get("timestamp", 0)

    # 使用 UTC 时间，并添加 Z 后缀表示 UTC
    time_str = ""
    if timestamp:
        dt_utc = datetime.fromtimestamp(timestamp, tz=timezone.utc)
        time_str = dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ")

    return WhaleTrade(
        id=trade.get("transactionHash", f"{timestamp}-{trade.get('asset', '')}"),
        platform="platform_a",
        market=trade.get("title", "Unknown Market"),
        outcome=trade.get("outcome", "Unknown"),
        amount=amount,
        side=trade.get("side", "BUY"),
        price=trade.get("price", 0),
        time=time_str,
        time_ago=get_time_ago(timestamp) if timestamp else "",
        trader_address=trade.get("proxyWallet", ""),
        category=categorize_market(trade.get("title", "")),
        market_slug=trade.get("slug", ""),
        transaction_hash=trade.get("transactionHash", "")
    )


# ============ Platform C API ============

async def fetch_platform_c_trades(limit: int = 200) -> List[dict]:
    """从 Platform C 获取交易数据"""
    url = f"https://api.elections.platform_c.com/trade-api/v2/markets/trades?limit={limit}"

    headers = {
        "Accept": "application/json",
        "User-Agent": "PredictMarketHub/1.0"
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            return data.get("trades", [])
        except Exception as e:
            print(f"Error fetching Platform C trades: {e}")
            return []


def extract_platform_c_series_ticker(ticker: str) -> str:
    """
    从 Platform C market ticker 中提取 series ticker

    Platform C ticker 格式: {SERIES_TICKER}-{EVENT_DETAILS}
    例如: KXNFLGAME-25DEC04DALDET-DAL -> kxnflgame

    对于简单 ticker（如 KXEPSTEIN），直接返回小写形式
    """
    if not ticker:
        return ""

    # 如果 ticker 包含日期模式（如 25DEC04），说明是带事件详情的完整 ticker
    # 提取第一个 - 之前的部分作为 series ticker
    parts = ticker.split("-")
    if len(parts) > 1:
        # 检查第二部分是否以数字开头（日期格式如 25DEC04）
        if parts[1] and parts[1][0].isdigit():
            return parts[0].lower()

    # 如果没有 - 或者不是日期格式，返回完整 ticker 的小写形式
    return ticker.lower()


def transform_platform_c_trade(trade: dict, market_info: dict = None) -> WhaleTrade:
    """转换 Platform C 交易数据"""
    # Platform C 的价格是 0-100 cents，需要转换为 0-1
    price = trade.get("yes_price", 50) / 100
    count = trade.get("count", 1)
    # Platform C 每张合约价值 $1，所以金额 = 合约数量
    amount = float(count)

    created_time = trade.get("created_time", "")
    timestamp = 0
    if created_time:
        try:
            dt = datetime.fromisoformat(created_time.replace("Z", "+00:00"))
            timestamp = int(dt.timestamp())
        except:
            pass

    market_title = market_info.get("title", "") if market_info else trade.get("ticker", "Unknown Market")

    # 从完整 ticker 中提取 series ticker 用于 URL
    ticker = trade.get("ticker", "")
    series_ticker = extract_platform_c_series_ticker(ticker)

    return WhaleTrade(
        id=trade.get("trade_id", f"{timestamp}-{ticker}"),
        platform="platform_c",
        market=market_title,
        outcome="Yes" if trade.get("taker_side") == "yes" else "No",
        amount=amount,
        side="BUY" if trade.get("taker_side") == "yes" else "SELL",
        price=price,
        time=created_time,
        time_ago=get_time_ago(timestamp) if timestamp else "",
        trader_address=trade.get("taker_member_id", ""),
        category=categorize_market(market_title),
        market_slug=series_ticker  # 使用 series ticker 而不是完整的 market ticker
    )


# ============ API 路由 ============

@router.get("/whale-trades", response_model=WhaleTradesResponse)
async def get_whale_trades(
    platform: Optional[Literal["platform_a", "platform_c", "all"]] = Query("all", description="平台筛选"),
    threshold: int = Query(1000, description="最小交易金额 (USD)"),
    category: Optional[str] = Query(None, description="市场类别筛选"),
    time_range: Optional[Literal["1h", "24h", "7d", "all"]] = Query("all", description="时间范围"),
    limit: int = Query(50, description="返回数量限制")
):
    """
    获取鲸鱼交易数据

    - **platform**: 平台筛选 (platform_a, platform_c, all)
    - **threshold**: 最小交易金额 (默认 $1000)
    - **category**: 市场类别筛选 (Politics, Sports, Crypto, Economics, Technology, Entertainment, Other)
    - **time_range**: 时间范围 (1h, 24h, 7d, all)
    - **limit**: 返回数量限制 (默认 50)
    """
    all_trades: List[WhaleTrade] = []

    # 并发获取数据
    tasks = []
    if platform in ["platform_a", "all"]:
        tasks.append(fetch_platform_a_trades(200))
    if platform in ["platform_c", "all"]:
        tasks.append(fetch_platform_c_trades(200))

    results = await asyncio.gather(*tasks, return_exceptions=True)

    # 处理 Platform A 数据
    if platform in ["platform_a", "all"] and len(results) > 0:
        poly_data = results[0] if not isinstance(results[0], Exception) else []
        for trade in poly_data:
            try:
                whale_trade = transform_platform_a_trade(trade)
                if whale_trade.amount >= threshold:
                    all_trades.append(whale_trade)
            except Exception as e:
                print(f"Error transforming Platform A trade: {e}")

    # 处理 Platform C 数据
    platform_c_idx = 1 if platform == "all" else 0
    if platform in ["platform_c", "all"] and len(results) > platform_c_idx:
        platform_c_data = results[platform_c_idx] if not isinstance(results[platform_c_idx], Exception) else []
        for trade in platform_c_data:
            try:
                whale_trade = transform_platform_c_trade(trade)
                if whale_trade.amount >= threshold:
                    all_trades.append(whale_trade)
            except Exception as e:
                print(f"Error transforming Platform C trade: {e}")

    # 按类别筛选
    if category and category != "All":
        all_trades = [t for t in all_trades if t.category == category]

    # 按时间范围筛选
    if time_range != "all":
        now = datetime.now().timestamp()
        time_thresholds = {
            "1h": 3600,
            "24h": 86400,
            "7d": 604800
        }
        threshold_seconds = time_thresholds.get(time_range, 0)
        if threshold_seconds:
            all_trades = [t for t in all_trades if t.time and (now - datetime.fromisoformat(t.time.replace("Z", "+00:00")).timestamp()) <= threshold_seconds]

    # 按时间排序（最新的在前）- 统一转换为 timestamp 进行比较
    def parse_time_to_timestamp(time_str: str) -> float:
        if not time_str:
            return 0
        try:
            # 处理带 Z 后缀的 UTC 时间
            if time_str.endswith("Z"):
                dt = datetime.fromisoformat(time_str.replace("Z", "+00:00"))
            elif "+" in time_str or time_str.count("-") > 2:
                # 已带时区信息
                dt = datetime.fromisoformat(time_str)
            else:
                # 无时区，假设为 UTC
                dt = datetime.fromisoformat(time_str + "+00:00")
            return dt.timestamp()
        except:
            return 0

    all_trades.sort(key=lambda x: parse_time_to_timestamp(x.time), reverse=True)

    # 限制数量
    all_trades = all_trades[:limit]

    # 计算统计数据
    total_volume = sum(t.amount for t in all_trades)
    buy_trades = [t for t in all_trades if t.side == "BUY"]
    sell_trades = [t for t in all_trades if t.side == "SELL"]

    return WhaleTradesResponse(
        trades=all_trades,
        total_count=len(all_trades),
        total_volume=total_volume,
        avg_amount=total_volume / len(all_trades) if all_trades else 0,
        buy_count=len(buy_trades),
        sell_count=len(sell_trades),
        last_updated=datetime.now().isoformat()
    )


@router.get("/whale-trades/sentiment", response_model=MarketSentiment)
async def get_market_sentiment(
    platform: Optional[Literal["platform_a", "platform_c", "all"]] = Query("all", description="平台筛选"),
    time_range: Optional[Literal["1h", "24h", "7d", "all"]] = Query("all", description="时间范围")
):
    """
    获取市场情绪分析

    基于买卖比例计算市场整体情绪
    """
    all_trades: List[WhaleTrade] = []

    # 并发获取数据
    tasks = []
    if platform in ["platform_a", "all"]:
        tasks.append(fetch_platform_a_trades(500))
    if platform in ["platform_c", "all"]:
        tasks.append(fetch_platform_c_trades(500))

    results = await asyncio.gather(*tasks, return_exceptions=True)

    # 处理 Platform A 数据
    if platform in ["platform_a", "all"] and len(results) > 0:
        poly_data = results[0] if not isinstance(results[0], Exception) else []
        for trade in poly_data:
            try:
                whale_trade = transform_platform_a_trade(trade)
                all_trades.append(whale_trade)
            except Exception as e:
                print(f"Error transforming Platform A trade for sentiment: {e}")

    # 处理 Platform C 数据
    platform_c_idx = 1 if platform == "all" else 0
    if platform in ["platform_c", "all"] and len(results) > platform_c_idx:
        platform_c_data = results[platform_c_idx] if not isinstance(results[platform_c_idx], Exception) else []
        for trade in platform_c_data:
            try:
                whale_trade = transform_platform_c_trade(trade)
                all_trades.append(whale_trade)
            except Exception as e:
                print(f"Error transforming Platform C trade for sentiment: {e}")

    # 按时间范围筛选
    if time_range != "all":
        now = datetime.now().timestamp()
        time_thresholds = {
            "1h": 3600,
            "24h": 86400,
            "7d": 604800
        }
        threshold_seconds = time_thresholds.get(time_range, 0)
        if threshold_seconds:
            filtered_trades = []
            for t in all_trades:
                if t.time:
                    try:
                        trade_ts = datetime.fromisoformat(t.time.replace("Z", "+00:00")).timestamp()
                        if (now - trade_ts) <= threshold_seconds:
                            filtered_trades.append(t)
                    except:
                        pass
            all_trades = filtered_trades

    # 计算买卖统计
    buy_volume = sum(t.amount for t in all_trades if t.side == "BUY")
    sell_volume = sum(t.amount for t in all_trades if t.side == "SELL")
    buy_count = len([t for t in all_trades if t.side == "BUY"])
    sell_count = len([t for t in all_trades if t.side == "SELL"])

    total_volume = buy_volume + sell_volume

    # 计算情绪分数 (-100 到 100)
    if total_volume > 0:
        sentiment_score = ((buy_volume - sell_volume) / total_volume) * 100
    else:
        sentiment_score = 0

    # 判断情绪
    if sentiment_score > 20:
        sentiment = "bullish"
    elif sentiment_score < -20:
        sentiment = "bearish"
    else:
        sentiment = "neutral"

    return MarketSentiment(
        buy_volume=buy_volume,
        sell_volume=sell_volume,
        buy_count=buy_count,
        sell_count=sell_count,
        sentiment=sentiment,
        sentiment_score=round(sentiment_score, 2)
    )


@router.get("/whale-trades/categories")
async def get_trade_categories():
    """获取可用的市场类别"""
    return {
        "categories": [
            "All",
            "Politics",
            "Sports",
            "Crypto",
            "Economics",
            "Technology",
            "Entertainment",
            "Other"
        ]
    }
