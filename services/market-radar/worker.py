"""
Market Radar 数据采集 Worker
后台持续运行，定期分析市场数据并缓存结果
"""
import asyncio
import json
import os
import statistics
from datetime import datetime
from typing import List, Optional
import httpx

from config import (
    WORKER_INTERVAL, MARKETS_TO_ANALYZE, TRADES_PER_MARKET,
    CACHE_TYPE, CACHE_FILE, REDIS_URL, REDIS_KEY_PREFIX,
    POLYMARKET_GAMMA_API, POLYMARKET_DATA_API, ANOMALY_CONFIG
)

# 全局缓存
_cache = {
    "events": [],
    "stats": {},
    "sentiment": {},
    "last_updated": None,
    "is_ready": False
}


def get_cache():
    """获取当前缓存"""
    return _cache


# ============ 工具函数 ============

def categorize_market(slug: str) -> str:
    """根据市场slug分类"""
    slug_lower = slug.lower()

    if any(x in slug_lower for x in ['15m', '30m', '1h', 'hour', 'minute', 'daily', 'today', 'intraday']):
        return 'short_term'

    if any(x in slug_lower for x in ['nba', 'nfl', 'mlb', 'nhl', 'soccer', 'football', 'match', 'game', 'vs',
                                      'win-on', 'warriors', 'lakers', 'celtics', 'bulls', 'knicks', 'heat', 'jazz']):
        return 'sports'

    return 'general'


def calculate_anomaly_score(params: dict) -> int:
    """计算异常强度评分 (0-100)"""
    score = 0

    type_weights = {
        'whale_trade': 15,
        'volume_spike': 12,
        'price_move': 10,
        'imbalance': 8,
        'high_frequency': 5
    }

    for anomaly_type in params.get('anomalies', []):
        score += type_weights.get(anomaly_type, 5)

    anomaly_count = len(params.get('anomalies', []))
    if anomaly_count >= 3:
        score += 10
    elif anomaly_count >= 2:
        score += 5

    volume_ratio = params.get('volume_ratio', 0)
    if volume_ratio > 20:
        score += 20
    elif volume_ratio > 10:
        score += 15
    elif volume_ratio > 5:
        score += 10
    elif volume_ratio > 3:
        score += 5

    trade_size_ratio = params.get('trade_size_ratio', 0)
    if trade_size_ratio > 50:
        score += 15
    elif trade_size_ratio > 30:
        score += 12
    elif trade_size_ratio > 20:
        score += 8
    elif trade_size_ratio > 10:
        score += 5

    price_range_pct = params.get('price_range_pct', 0)
    if price_range_pct > 20:
        score += 10
    elif price_range_pct > 10:
        score += 7
    elif price_range_pct > 5:
        score += 4

    imbalance_ratio = params.get('imbalance_ratio', 0)
    if imbalance_ratio > 0.95:
        score += 10
    elif imbalance_ratio > 0.9:
        score += 7
    elif imbalance_ratio > 0.85:
        score += 4

    market_liquidity = params.get('market_liquidity', 0)
    if market_liquidity > 10000:
        score += 5
    elif market_liquidity > 5000:
        score += 3
    elif market_liquidity > 1000:
        score += 1

    return min(100, round(score))


# ============ API 数据获取 ============

async def fetch_markets(client: httpx.AsyncClient, limit: int) -> List[dict]:
    """获取高价值市场列表"""
    url = f"{POLYMARKET_GAMMA_API}/markets?limit={limit * 3}&active=true&closed=false&order=volume24hr&ascending=false"

    try:
        response = await client.get(url)
        response.raise_for_status()
        data = response.json()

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
            market_type = categorize_market(slug)
            score = (volume * 0.7) + (liquidity * 0.3)

            processed.append({
                'condition_id': m['conditionId'],
                'question': m.get('question', ''),
                'slug': slug,
                'market_type': market_type,
                'volume_24h': volume,
                'liquidity': liquidity,
                'score': score,
            })

        processed.sort(key=lambda x: x['score'], reverse=True)
        return processed[:limit]

    except Exception as e:
        print(f"[Worker] Error fetching markets: {e}")
        return []


async def fetch_trades(client: httpx.AsyncClient, condition_id: str, limit: int) -> List[dict]:
    """获取市场交易数据"""
    url = f"{POLYMARKET_DATA_API}/trades?market={condition_id}&limit={limit}"

    try:
        response = await client.get(url)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        print(f"[Worker] Error fetching trades for {condition_id}: {e}")
        return []


def detect_anomalies(trades: List[dict], market: dict) -> List[dict]:
    """检测异常"""
    events = []
    window_sec = 300

    if len(trades) < 10:
        return events

    trades = sorted(trades, key=lambda x: x.get('timestamp', 0) or 0)

    all_stats = []
    for i, trade in enumerate(trades):
        current_time = trade.get('timestamp', 0)
        if not current_time:
            continue

        window = [t for t in trades[:i+1]
                  if current_time - window_sec <= t.get('timestamp', 0) <= current_time]

        if len(window) >= 3:
            volume = sum((t.get('size', 0) or 0) * (t.get('price', 0) or 0) for t in window)
            all_stats.append({'volume': volume})

    if not all_stats:
        return events

    median_volume = statistics.median([s['volume'] for s in all_stats]) if all_stats else 0
    median_trade_size = statistics.median([(t.get('size', 0) or 0) * (t.get('price', 0) or 0) for t in trades]) if trades else 0

    for i, trade in enumerate(trades):
        current_time = trade.get('timestamp', 0)
        if not current_time:
            continue

        window = [t for t in trades[:i+1]
                  if current_time - window_sec <= t.get('timestamp', 0) <= current_time]

        if len(window) < 3:
            continue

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

        anomalies = []

        if median_volume > 0 and total_vol > median_volume * 5:
            anomalies.append('volume_spike')

        if median_trade_size > 0 and current_size > median_trade_size * 20:
            anomalies.append('whale_trade')

        if total_vol > 100 and abs(net_vol) / total_vol > 0.85:
            anomalies.append('imbalance')

        if avg_price > 0 and price_range / avg_price > 0.1:
            anomalies.append('price_move')

        if trade_freq > 10:
            anomalies.append('high_frequency')

        if anomalies:
            score = calculate_anomaly_score({
                'anomalies': anomalies,
                'volume_ratio': total_vol / median_volume if median_volume > 0 else 0,
                'trade_size_ratio': current_size / median_trade_size if median_trade_size > 0 else 0,
                'price_range_pct': (price_range / avg_price * 100) if avg_price > 0 else 0,
                'imbalance_ratio': abs(net_vol) / total_vol if total_vol > 0 else 0,
                'market_liquidity': market.get('liquidity', 0),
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

            events.append({
                'id': f"{market['condition_id']}_{current_time}",
                'timestamp': current_time,
                'datetime': datetime.fromtimestamp(current_time).strftime('%Y-%m-%d %H:%M:%S'),
                'market': market['question'],
                'market_slug': market['slug'],
                'condition_id': market['condition_id'],
                'market_type': market['market_type'],
                'anomalies': anomalies,
                'score': score,
                'total_volume': round(total_vol, 2),
                'net_volume': round(net_vol, 2),
                'volume_ratio': round(total_vol / median_volume, 2) if median_volume > 0 else 0,
                'trade_size': round(current_size, 2),
                'price_range_pct': round((price_range / avg_price * 100), 2) if avg_price > 0 else 0,
                'is_buy': net_vol > 0,
                'trade_count': trade_freq,
                'wallet_count': wallet_count,
                'price_change': price_change
            })

    # 去重
    deduped = []
    last_ts = 0
    for e in events:
        if e['timestamp'] - last_ts >= 5:
            deduped.append(e)
            last_ts = e['timestamp']

    return deduped


async def analyze_markets():
    """分析所有市场并返回事件列表"""
    all_events = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        markets = await fetch_markets(client, MARKETS_TO_ANALYZE)
        print(f"[Worker] Fetched {len(markets)} markets")

        # 并发获取交易数据
        batch_size = 15
        for i in range(0, len(markets), batch_size):
            batch = markets[i:i+batch_size]
            tasks = [fetch_trades(client, m['condition_id'], TRADES_PER_MARKET) for m in batch]
            results = await asyncio.gather(*tasks, return_exceptions=True)

            for market, trades in zip(batch, results):
                if isinstance(trades, Exception) or not trades:
                    continue
                events = detect_anomalies(trades, market)
                all_events.extend(events)

        # 按时间排序
        all_events.sort(key=lambda x: x['timestamp'], reverse=True)

        # 计算统计
        anomaly_counts = {}
        market_type_counts = {}
        for e in all_events:
            for a in e['anomalies']:
                anomaly_counts[a] = anomaly_counts.get(a, 0) + 1
            market_type_counts[e['market_type']] = market_type_counts.get(e['market_type'], 0) + 1

        # 计算情绪
        total_buy = sum(e['net_volume'] for e in all_events if e['net_volume'] > 0)
        total_sell = sum(abs(e['net_volume']) for e in all_events if e['net_volume'] < 0)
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
            "events": all_events,
            "stats": {
                "markets_analyzed": len(markets),
                "total_events": len(all_events),
                "anomaly_types": anomaly_counts,
                "market_types": market_type_counts,
                "total_volume": round(sum(e['total_volume'] for e in all_events), 2)
            },
            "sentiment": {
                "label": sentiment_label,
                "buy_pct": round(buy_pct, 1),
                "sell_pct": round(100 - buy_pct, 1),
                "buy_volume": round(total_buy, 2),
                "sell_volume": round(total_sell, 2),
                "buy_count": len([e for e in all_events if e['is_buy']]),
                "sell_count": len([e for e in all_events if not e['is_buy']])
            },
            "last_updated": datetime.now().isoformat()
        }


def save_cache_to_file(data: dict):
    """保存缓存到文件"""
    os.makedirs(os.path.dirname(CACHE_FILE), exist_ok=True)
    with open(CACHE_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)


def load_cache_from_file() -> Optional[dict]:
    """从文件加载缓存"""
    if os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except:
            pass
    return None


async def worker_loop():
    """Worker 主循环"""
    global _cache

    print(f"[Worker] Starting Market Radar Worker...")
    print(f"[Worker] Update interval: {WORKER_INTERVAL}s")
    print(f"[Worker] Markets to analyze: {MARKETS_TO_ANALYZE}")

    # 尝试加载已有缓存
    if CACHE_TYPE == "file":
        cached = load_cache_from_file()
        if cached:
            _cache = cached
            _cache["is_ready"] = True
            print(f"[Worker] Loaded cache from file, {len(_cache.get('events', []))} events")

    while True:
        try:
            start_time = datetime.now()
            print(f"[Worker] Starting analysis at {start_time.strftime('%H:%M:%S')}...")

            result = await analyze_markets()

            # 更新缓存
            _cache = {
                **result,
                "is_ready": True
            }

            # 持久化
            if CACHE_TYPE == "file":
                save_cache_to_file(_cache)

            elapsed = (datetime.now() - start_time).total_seconds()
            print(f"[Worker] Analysis complete in {elapsed:.1f}s, {len(result['events'])} events")

        except Exception as e:
            print(f"[Worker] Error in worker loop: {e}")

        await asyncio.sleep(WORKER_INTERVAL)


if __name__ == "__main__":
    asyncio.run(worker_loop())
