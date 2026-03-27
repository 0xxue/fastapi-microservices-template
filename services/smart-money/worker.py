"""
Smart Money 数据采集 Worker
后台持续运行，定期获取鲸鱼交易数据并缓存结果
"""
import asyncio
import json
import os
from datetime import datetime, timedelta
from typing import List, Optional
import httpx

from config import (
    WORKER_INTERVAL, MIN_TRADE_AMOUNT,
    CACHE_TYPE, CACHE_FILE,
    POLYMARKET_GAMMA_API, POLYMARKET_DATA_API
)

# 全局缓存
_cache = {
    "trades": [],
    "stats": {},
    "sentiment": {},
    "categories": [],
    "last_updated": None,
    "is_ready": False
}


def get_cache():
    """获取当前缓存"""
    return _cache


# ============ 工具函数 ============

def get_time_ago(trade_time: datetime) -> str:
    """计算时间差"""
    now = datetime.now()
    diff = now - trade_time

    seconds = int(diff.total_seconds())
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


def categorize_market(question: str, slug: str) -> str:
    """根据市场问题和slug分类"""
    text = (question + " " + slug).lower()

    if any(x in text for x in ['trump', 'biden', 'president', 'election', 'vote', 'republican', 'democrat', 'congress', 'senate']):
        return 'Politics'
    if any(x in text for x in ['bitcoin', 'btc', 'ethereum', 'eth', 'crypto', 'solana', 'sol', 'price']):
        return 'Crypto'
    if any(x in text for x in ['nba', 'nfl', 'mlb', 'nhl', 'soccer', 'football', 'basketball', 'baseball', 'match', 'game', 'vs', 'win']):
        return 'Sports'
    if any(x in text for x in ['ai', 'gpt', 'openai', 'google', 'apple', 'microsoft', 'meta', 'tech']):
        return 'Tech'

    return 'Other'


# ============ API 数据获取 ============

async def fetch_markets_with_trades(client: httpx.AsyncClient) -> List[dict]:
    """获取活跃市场列表"""
    url = f"{POLYMARKET_GAMMA_API}/markets?limit=100&active=true&closed=false&order=volume24hr&ascending=false"

    try:
        response = await client.get(url)
        response.raise_for_status()
        data = response.json()

        markets = []
        for m in data:
            if not m.get('conditionId'):
                continue

            volume = m.get('volume24hrClob') or m.get('volume24hr') or 0
            try:
                volume = float(volume)
            except (TypeError, ValueError):
                volume = 0
            if volume < 1000:
                continue

            markets.append({
                'condition_id': m['conditionId'],
                'question': m.get('question', ''),
                'slug': m.get('slug', ''),
                'volume_24h': volume,
            })

        return markets

    except Exception as e:
        print(f"[Worker] Error fetching markets: {e}")
        return []


async def fetch_recent_trades(client: httpx.AsyncClient, condition_id: str, limit: int = 100) -> List[dict]:
    """获取市场最近交易"""
    url = f"{POLYMARKET_DATA_API}/trades?market={condition_id}&limit={limit}"

    try:
        response = await client.get(url)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        print(f"[Worker] Error fetching trades for {condition_id}: {e}")
        return []


async def fetch_whale_trades() -> dict:
    """获取所有鲸鱼交易"""
    all_trades = []
    categories_set = set()

    async with httpx.AsyncClient(timeout=30.0) as client:
        markets = await fetch_markets_with_trades(client)
        print(f"[Worker] Fetched {len(markets)} active markets")

        # 并发获取交易
        batch_size = 20
        for i in range(0, len(markets), batch_size):
            batch = markets[i:i+batch_size]
            tasks = [fetch_recent_trades(client, m['condition_id']) for m in batch]
            results = await asyncio.gather(*tasks, return_exceptions=True)

            for market, trades in zip(batch, results):
                if isinstance(trades, Exception) or not trades:
                    continue

                category = categorize_market(market['question'], market['slug'])
                categories_set.add(category)

                for trade in trades:
                    size = trade.get('size', 0) or 0
                    price = trade.get('price', 0) or 0
                    amount = size * price

                    if amount < MIN_TRADE_AMOUNT:
                        continue

                    timestamp = trade.get('timestamp', 0)
                    if timestamp:
                        trade_time = datetime.fromtimestamp(timestamp)
                    else:
                        trade_time = datetime.now()

                    all_trades.append({
                        'id': trade.get('id', f"{market['condition_id']}_{timestamp}"),
                        'platform': 'platform_a',
                        'market': market['question'][:100],
                        'market_slug': market['slug'],
                        'condition_id': market['condition_id'],
                        'outcome': trade.get('outcome', 'Yes'),
                        'amount': round(amount, 2),
                        'side': trade.get('side', 'BUY'),
                        'price': round(price, 4),
                        'time': trade_time.isoformat(),
                        'time_ago': get_time_ago(trade_time),
                        'trader_address': trade.get('proxyWallet', '')[:10] + '...' if trade.get('proxyWallet') else '',
                        'category': category,
                        'transaction_hash': trade.get('transactionHash', ''),
                    })

        # 按时间排序
        all_trades.sort(key=lambda x: x['time'], reverse=True)

        # 计算统计
        total_volume = sum(t['amount'] for t in all_trades)
        buy_trades = [t for t in all_trades if t['side'] == 'BUY']
        sell_trades = [t for t in all_trades if t['side'] == 'SELL']

        buy_volume = sum(t['amount'] for t in buy_trades)
        sell_volume = sum(t['amount'] for t in sell_trades)

        # 情绪计算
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
            "trades": all_trades,
            "stats": {
                "total_count": len(all_trades),
                "total_volume": round(total_volume, 2),
                "avg_amount": round(total_volume / len(all_trades), 2) if all_trades else 0,
                "buy_count": len(buy_trades),
                "sell_count": len(sell_trades),
            },
            "sentiment": {
                "buy_volume": round(buy_volume, 2),
                "sell_volume": round(sell_volume, 2),
                "buy_count": len(buy_trades),
                "sell_count": len(sell_trades),
                "sentiment": sentiment,
                "sentiment_score": round(sentiment_score, 1),
            },
            "categories": sorted(list(categories_set)),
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

    print(f"[Worker] Starting Smart Money Worker...")
    print(f"[Worker] Update interval: {WORKER_INTERVAL}s")
    print(f"[Worker] Min trade amount: ${MIN_TRADE_AMOUNT}")

    # 尝试加载已有缓存
    if CACHE_TYPE == "file":
        cached = load_cache_from_file()
        if cached:
            _cache = cached
            _cache["is_ready"] = True
            print(f"[Worker] Loaded cache from file, {len(_cache.get('trades', []))} trades")

    while True:
        try:
            start_time = datetime.now()
            print(f"[Worker] Starting data fetch at {start_time.strftime('%H:%M:%S')}...")

            result = await fetch_whale_trades()

            # 更新缓存
            _cache = {
                **result,
                "is_ready": True
            }

            # 持久化
            if CACHE_TYPE == "file":
                save_cache_to_file(_cache)

            elapsed = (datetime.now() - start_time).total_seconds()
            print(f"[Worker] Fetch complete in {elapsed:.1f}s, {len(result['trades'])} whale trades")

        except Exception as e:
            print(f"[Worker] Error in worker loop: {e}")

        await asyncio.sleep(WORKER_INTERVAL)


if __name__ == "__main__":
    asyncio.run(worker_loop())
