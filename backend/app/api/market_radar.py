"""
市场异动雷达 API
实时监控 Platform A 异常信号：成交量飙升、大额交易、价格异动、买卖失衡、高频交易
"""

from fastapi import APIRouter, Query
from pydantic import BaseModel
from typing import List, Optional, Literal
from datetime import datetime
import httpx
import asyncio
import statistics

router = APIRouter()

# ============ 配置 ============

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

# ============ 数据模型 ============

class AnomalyEvent(BaseModel):
    """异常事件数据模型"""
    id: str
    timestamp: int
    datetime: str
    market: str
    market_slug: str
    condition_id: str
    market_type: str  # short_term, sports, general
    anomalies: List[str]  # volume_spike, whale_trade, imbalance, price_move, high_frequency
    score: int  # 0-100
    total_volume: float
    net_volume: float
    volume_ratio: float
    trade_size: float
    price_range_pct: float
    is_buy: bool
    trade_count: int
    wallet_count: int
    price_change: Optional[dict] = None  # 后续价格变化


class MarketRadarResponse(BaseModel):
    """市场雷达响应"""
    events: List[AnomalyEvent]
    total_count: int
    stats: dict
    sentiment: dict
    last_updated: str


class AnomalyTypeStats(BaseModel):
    """异常类型统计"""
    volume_spike: int = 0
    whale_trade: int = 0
    imbalance: int = 0
    price_move: int = 0
    high_frequency: int = 0


class HotMarket(BaseModel):
    """热门异动市场"""
    market: str
    market_slug: str
    event_count: int
    total_volume: float
    market_type: str


# ============ 工具函数 ============

def get_time_ago(timestamp: int) -> str:
    """计算时间差"""
    now = datetime.now()
    trade_time = datetime.fromtimestamp(timestamp)
    diff = now - trade_time

    seconds = int(diff.total_seconds())
    if seconds < 60:
        return f"{seconds}秒前"
    minutes = seconds // 60
    if minutes < 60:
        return f"{minutes}分钟前"
    hours = minutes // 60
    if hours < 24:
        return f"{hours}小时前"
    days = hours // 24
    return f"{days}天前"


def categorize_market(slug: str) -> str:
    """根据市场slug分类"""
    slug_lower = slug.lower()

    # 短期市场
    if any(x in slug_lower for x in ['15m', '30m', '1h', 'hour', 'minute', 'daily', 'today', 'intraday']):
        return 'short_term'

    # 体育市场
    if any(x in slug_lower for x in ['nba', 'nfl', 'mlb', 'nhl', 'soccer', 'football', 'match', 'game', 'vs',
                                      'win-on', 'warriors', 'lakers', 'celtics', 'bulls', 'knicks', 'heat', 'jazz']):
        return 'sports'

    return 'general'


def median(arr: List[float]) -> float:
    """计算中位数"""
    if not arr:
        return 0
    return statistics.median(arr)


def calculate_anomaly_score(params: dict) -> int:
    """
    计算异常强度评分 (0-100)
    """
    score = 0

    # 1. 异常类型数量和权重 (最高40分)
    type_weights = {
        'whale_trade': 15,
        'volume_spike': 12,
        'price_move': 10,
        'imbalance': 8,
        'high_frequency': 5
    }

    for anomaly_type in params.get('anomalies', []):
        score += type_weights.get(anomaly_type, 5)

    # 多类型叠加奖励
    anomaly_count = len(params.get('anomalies', []))
    if anomaly_count >= 3:
        score += 10
    elif anomaly_count >= 2:
        score += 5

    # 2. 成交量倍数 (最高20分)
    volume_ratio = params.get('volume_ratio', 0)
    if volume_ratio > 20:
        score += 20
    elif volume_ratio > 10:
        score += 15
    elif volume_ratio > 5:
        score += 10
    elif volume_ratio > 3:
        score += 5

    # 3. 单笔交易规模 (最高15分)
    trade_size_ratio = params.get('trade_size_ratio', 0)
    if trade_size_ratio > 50:
        score += 15
    elif trade_size_ratio > 30:
        score += 12
    elif trade_size_ratio > 20:
        score += 8
    elif trade_size_ratio > 10:
        score += 5

    # 4. 价格波动幅度 (最高10分)
    price_range_pct = params.get('price_range_pct', 0)
    if price_range_pct > 20:
        score += 10
    elif price_range_pct > 10:
        score += 7
    elif price_range_pct > 5:
        score += 4

    # 5. 买卖失衡程度 (最高10分)
    imbalance_ratio = params.get('imbalance_ratio', 0)
    if imbalance_ratio > 0.95:
        score += 10
    elif imbalance_ratio > 0.9:
        score += 7
    elif imbalance_ratio > 0.85:
        score += 4

    # 6. 市场流动性奖励 (最高5分)
    market_liquidity = params.get('market_liquidity', 0)
    if market_liquidity > 10000:
        score += 5
    elif market_liquidity > 5000:
        score += 3
    elif market_liquidity > 1000:
        score += 1

    return min(100, round(score))


# ============ API 数据获取 ============

async def fetch_markets(limit: int = 100) -> List[dict]:
    """获取高价值市场列表"""
    url = f"https://gamma-api.platform_a.com/markets?limit={limit * 3}&active=true&closed=false&order=volume24hr&ascending=false"

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            response = await client.get(url)
            response.raise_for_status()
            data = response.json()

            # 智能过滤和排序
            processed = []
            for m in data:
                if not m.get('conditionId'):
                    continue

                volume = m.get('volume24hrClob') or m.get('volume24hr') or 0
                try:
                    volume = float(volume)
                except (TypeError, ValueError):
                    volume = 0
                if volume < 100:
                    continue

                liquidity = m.get('liquidity') or 0
                try:
                    liquidity = float(liquidity)
                except (TypeError, ValueError):
                    liquidity = 0
                if liquidity < 10:
                    continue

                slug = (m.get('slug') or '').lower()
                # 获取 event_slug - Platform A URL 使用的是 events[0].slug
                events = m.get('events', [])
                event_slug = events[0].get('slug', slug) if events else slug
                market_type = categorize_market(slug)

                # 计算市场价值分数
                score = (volume * 0.7) + (liquidity * 0.3)

                processed.append({
                    'condition_id': m['conditionId'],
                    'question': m.get('question', ''),
                    'slug': slug,
                    'event_slug': event_slug,
                    'market_type': market_type,
                    'volume_24h': volume,
                    'liquidity': liquidity,
                    'score': score,
                    'best_bid': m.get('bestBid', 0),
                    'best_ask': m.get('bestAsk', 1),
                    'last_price': m.get('lastTradePrice', 0),
                    'spread': m.get('spread', 0),
                    'price_change': m.get('oneDayPriceChange') or m.get('oneWeekPriceChange') or 0
                })

            # 按价值分数排序
            processed.sort(key=lambda x: x['score'], reverse=True)
            return processed[:limit]

        except Exception as e:
            print(f"Error fetching markets: {e}")
            return []


async def fetch_trades(condition_id: str, limit: int = 500) -> List[dict]:
    """获取市场交易数据"""
    url = f"https://data-api.platform_a.com/trades?market={condition_id}&limit={limit}"

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            response = await client.get(url)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            print(f"Error fetching trades for {condition_id}: {e}")
            return []


def detect_anomalies(trades: List[dict], market: dict) -> List[AnomalyEvent]:
    """检测异常"""
    events = []
    window_sec = 300  # 5分钟窗口

    if len(trades) < 10:
        return events

    # 按时间排序
    trades = sorted(trades, key=lambda x: x.get('timestamp', 0) or 0)

    # 计算基准值
    all_stats = []
    for i, trade in enumerate(trades):
        current_time = trade.get('timestamp', 0)
        if not current_time:
            continue

        window = [t for t in trades[:i+1]
                  if current_time - window_sec <= t.get('timestamp', 0) <= current_time]

        if len(window) >= 3:
            wallets = len(set(t.get('proxyWallet', '') for t in window))
            volume = sum((t.get('size', 0) or 0) * (t.get('price', 0) or 0) for t in window)
            all_stats.append({'wallets': wallets, 'volume': volume})

    if not all_stats:
        return events

    median_volume = median([s['volume'] for s in all_stats])
    median_trade_size = median([(t.get('size', 0) or 0) * (t.get('price', 0) or 0) for t in trades])

    # 检测每个时间点
    for i, trade in enumerate(trades):
        current_time = trade.get('timestamp', 0)
        if not current_time:
            continue

        window = [t for t in trades[:i+1]
                  if current_time - window_sec <= t.get('timestamp', 0) <= current_time]

        if len(window) < 3:
            continue

        # 计算指标
        wallets = set(t.get('proxyWallet', '') for t in window)
        wallet_count = len(wallets)

        buy_vol = sum((t.get('size', 0) or 0) * (t.get('price', 0) or 0)
                      for t in window if t.get('side') == 'BUY')
        sell_vol = sum((t.get('size', 0) or 0) * (t.get('price', 0) or 0)
                       for t in window if t.get('side') == 'SELL')
        total_vol = buy_vol + sell_vol
        net_vol = buy_vol - sell_vol

        prices = [t.get('price', 0) or 0 for t in window if t.get('price')]
        if not prices:
            continue
        price_range = max(prices) - min(prices)
        avg_price = sum(prices) / len(prices)

        current_size = (trade.get('size', 0) or 0) * (trade.get('price', 0) or 0)
        trade_freq = len(window)

        # 检测异常
        anomalies = []

        # 成交量飙升
        if median_volume > 0 and total_vol > median_volume * 5:
            anomalies.append('volume_spike')

        # 大额交易
        if median_trade_size > 0 and current_size > median_trade_size * 20:
            anomalies.append('whale_trade')

        # 买卖失衡
        if total_vol > 100 and abs(net_vol) / total_vol > 0.85:
            anomalies.append('imbalance')

        # 价格异动
        if avg_price > 0 and price_range / avg_price > 0.1:
            anomalies.append('price_move')

        # 高频交易
        if trade_freq > 10:
            anomalies.append('high_frequency')

        if anomalies:
            # 计算评分
            score = calculate_anomaly_score({
                'anomalies': anomalies,
                'volume_ratio': total_vol / median_volume if median_volume > 0 else 0,
                'trade_size_ratio': current_size / median_trade_size if median_trade_size > 0 else 0,
                'price_range_pct': (price_range / avg_price * 100) if avg_price > 0 else 0,
                'imbalance_ratio': abs(net_vol) / total_vol if total_vol > 0 else 0,
                'market_liquidity': market.get('liquidity', 0),
                'market_volume': market.get('volume_24h', 0)
            })

            # 计算后续价格变化
            price_change = None
            future_window = 300
            future_trades = [t for t in trades[i+1:]
                           if t.get('timestamp', 0) <= current_time + future_window]
            if future_trades and trade.get('price'):
                event_price = trade['price']
                last_price = future_trades[-1].get('price', event_price)
                change = ((last_price - event_price) / event_price * 100)
                price_change = {
                    'change': round(change, 2),
                    'direction': 'up' if change > 0 else 'down' if change < 0 else 'flat',
                    'future_price': last_price,
                    'event_price': event_price
                }

            events.append(AnomalyEvent(
                id=f"{market['condition_id']}_{current_time}",
                timestamp=current_time,
                datetime=datetime.fromtimestamp(current_time).strftime('%Y-%m-%d %H:%M:%S'),
                market=market['question'],
                market_slug=market.get('event_slug', market['slug']),
                condition_id=market['condition_id'],
                market_type=market['market_type'],
                anomalies=anomalies,
                score=score,
                total_volume=round(total_vol, 2),
                net_volume=round(net_vol, 2),
                volume_ratio=round(total_vol / median_volume, 2) if median_volume > 0 else 0,
                trade_size=round(current_size, 2),
                price_range_pct=round((price_range / avg_price * 100), 2) if avg_price > 0 else 0,
                is_buy=net_vol > 0,
                trade_count=trade_freq,
                wallet_count=wallet_count,
                price_change=price_change
            ))

    # 去重：每5秒只保留一个事件
    deduped = []
    last_ts = 0
    for e in events:
        if e.timestamp - last_ts >= 5:
            deduped.append(e)
            last_ts = e.timestamp

    return deduped


# ============ API 路由 ============

@router.get("/market-radar", response_model=MarketRadarResponse)
async def get_market_radar(
    time_range: Optional[Literal["1h", "6h", "24h", "all"]] = Query("all", description="时间范围"),
    anomaly_type: Optional[str] = Query(None, description="异常类型筛选"),
    min_score: int = Query(0, description="最小评分"),
    market_type: Optional[Literal["short_term", "sports", "general", "all"]] = Query("all", description="市场类型"),
    limit: int = Query(50, description="返回数量限制")
):
    """
    获取市场异动雷达数据

    - **time_range**: 时间范围 (1h, 6h, 24h, all)
    - **anomaly_type**: 异常类型筛选 (volume_spike, whale_trade, imbalance, price_move, high_frequency)
    - **min_score**: 最小评分 (0-100)
    - **market_type**: 市场类型 (short_term, sports, general, all)
    - **limit**: 返回数量限制
    """

    # 获取市场列表
    markets = await fetch_markets(30)  # 减少市场数量以加快响应

    all_events: List[AnomalyEvent] = []

    # 并发获取交易数据并分析 - 增大批次以提高并发
    batch_size = 15
    for i in range(0, len(markets), batch_size):
        batch = markets[i:i+batch_size]
        tasks = [fetch_trades(m['condition_id'], 150) for m in batch]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for market, trades in zip(batch, results):
            if isinstance(trades, Exception) or not trades:
                continue
            events = detect_anomalies(trades, market)
            all_events.extend(events)

    # 按时间排序
    all_events.sort(key=lambda x: x.timestamp, reverse=True)

    # 时间筛选
    if time_range != "all":
        now = datetime.now().timestamp()
        hours_map = {"1h": 1, "6h": 6, "24h": 24}
        cutoff = now - hours_map.get(time_range, 24) * 3600
        all_events = [e for e in all_events if e.timestamp >= cutoff]

    # 异常类型筛选
    if anomaly_type:
        all_events = [e for e in all_events if anomaly_type in e.anomalies]

    # 评分筛选
    if min_score > 0:
        all_events = [e for e in all_events if e.score >= min_score]

    # 市场类型筛选
    if market_type and market_type != "all":
        all_events = [e for e in all_events if e.market_type == market_type]

    # 计算统计数据
    anomaly_counts = {}
    for e in all_events:
        for a in e.anomalies:
            anomaly_counts[a] = anomaly_counts.get(a, 0) + 1

    market_type_counts = {}
    for e in all_events:
        market_type_counts[e.market_type] = market_type_counts.get(e.market_type, 0) + 1

    # 计算情绪
    total_buy = sum(e.net_volume for e in all_events if e.net_volume > 0)
    total_sell = sum(abs(e.net_volume) for e in all_events if e.net_volume < 0)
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

    # 限制返回数量
    filtered_events = all_events[:limit]

    return MarketRadarResponse(
        events=filtered_events,
        total_count=len(all_events),
        stats={
            "markets_analyzed": len(markets),
            "total_events": len(all_events),
            "anomaly_types": anomaly_counts,
            "market_types": market_type_counts,
            "total_volume": round(sum(e.total_volume for e in all_events), 2)
        },
        sentiment={
            "label": sentiment_label,
            "buy_pct": round(buy_pct, 1),
            "sell_pct": round(100 - buy_pct, 1),
            "buy_volume": round(total_buy, 2),
            "sell_volume": round(total_sell, 2),
            "buy_count": len([e for e in all_events if e.is_buy]),
            "sell_count": len([e for e in all_events if not e.is_buy])
        },
        last_updated=datetime.now().isoformat()
    )


@router.get("/market-radar/hot-markets")
async def get_hot_markets(
    time_range: Optional[Literal["1h", "6h", "24h", "all"]] = Query("24h", description="时间范围"),
    limit: int = Query(10, description="返回数量")
):
    """获取热门异动市场"""
    response = await get_market_radar(time_range=time_range, limit=200)

    # 按市场聚合
    market_events = {}
    for e in response.events:
        key = e.condition_id
        if key not in market_events:
            market_events[key] = {
                "market": e.market,
                "market_slug": e.market_slug,
                "market_type": e.market_type,
                "event_count": 0,
                "total_volume": 0,
                "max_score": 0
            }
        market_events[key]["event_count"] += 1
        market_events[key]["total_volume"] += e.total_volume
        market_events[key]["max_score"] = max(market_events[key]["max_score"], e.score)

    # 排序
    sorted_markets = sorted(
        market_events.values(),
        key=lambda x: x["event_count"],
        reverse=True
    )[:limit]

    return {
        "hot_markets": sorted_markets,
        "last_updated": datetime.now().isoformat()
    }


@router.get("/market-radar/config")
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
