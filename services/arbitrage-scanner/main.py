import os
"""
Platform A 套利雷达独立服务
持续扫描 Platform A 真实 orderbook 数据，检测套利机会
"""

import asyncio
import aiohttp
import json
import time
from datetime import datetime
from typing import Dict, List, Optional
from dataclasses import dataclass, asdict
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import logging

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

app = FastAPI(title="Platform A Arbitrage Scanner", version="1.0.0")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API 配置
GAMMA_API = "https://gamma-api.platform_a.com"
CLOB_API = "https://clob.platform_a.com"

# 扫描配置
SCAN_INTERVAL = 120  # 扫描间隔（秒）
MARKET_LIMIT = 200   # 扫描市场数量
MIN_LIQUIDITY = 1000  # 最小流动性要求（美元）
MIN_PROFIT_PERCENT = 0.5  # 最小净利润阈值
MAX_WORKERS = 5  # 并发请求数


@dataclass
class Market:
    condition_id: str
    question: str
    slug: str
    event_slug: str
    yes_token: str
    no_token: str
    volume: float = 0
    liquidity: float = 0
    # 真实 orderbook 价格
    yes_best_bid: float = 0
    yes_best_ask: float = 0
    yes_bid_size: float = 0
    yes_ask_size: float = 0
    no_best_bid: float = 0
    no_best_ask: float = 0
    no_bid_size: float = 0
    no_ask_size: float = 0


@dataclass
class ArbitrageOpportunity:
    type: str  # "BUY" or "SELL"
    condition_id: str
    question: str
    slug: str
    event_slug: str
    yes_price: float
    no_price: float
    total: float
    gross_profit: float
    net_profit: float
    max_amount: float
    liquidity: float
    url: str
    detected_at: str


@dataclass
class NearArbitrageMarket:
    condition_id: str
    question: str
    slug: str
    event_slug: str
    ask_sum: float
    bid_sum: float
    ask_gap: float  # 距离买入套利的差距
    bid_gap: float  # 距离卖出套利的差距
    liquidity: float
    url: str


class ArbitrageScanner:
    def __init__(self):
        self.markets: Dict[str, Market] = {}
        self.opportunities: List[ArbitrageOpportunity] = []
        self.near_arbitrage: List[NearArbitrageMarket] = []
        self.scan_count = 0
        self.last_scan_time: Optional[datetime] = None
        self.scan_duration: float = 0
        self.total_opportunities_found = 0
        self.is_scanning = False
        self._scan_task: Optional[asyncio.Task] = None

    def get_real_price_from_orderbook(self, book: dict, midpoint: float) -> tuple:
        """从 orderbook 中提取真实的 best bid 和 best ask"""
        bids = book.get('bids', [])
        asks = book.get('asks', [])
        tolerance = 0.30

        valid_bids = []
        for b in bids:
            price = float(b['price'])
            if midpoint - tolerance <= price <= midpoint + tolerance:
                valid_bids.append((price, float(b['size'])))

        valid_asks = []
        for a in asks:
            price = float(a['price'])
            if midpoint - tolerance <= price <= midpoint + tolerance:
                valid_asks.append((price, float(a['size'])))

        best_bid = max(valid_bids, key=lambda x: x[0]) if valid_bids else (0, 0)
        best_ask = min(valid_asks, key=lambda x: x[0]) if valid_asks else (0, 0)

        return best_bid[0], best_bid[1], best_ask[0], best_ask[1]

    async def load_markets(self, session: aiohttp.ClientSession) -> int:
        """加载市场列表"""
        try:
            async with session.get(
                f"{GAMMA_API}/markets",
                params={
                    "active": "true",
                    "closed": "false",
                    "limit": MARKET_LIMIT,
                    "order": "liquidityNum",
                    "ascending": "false"
                },
                timeout=aiohttp.ClientTimeout(total=30)
            ) as resp:
                data = await resp.json()

            self.markets.clear()
            for m in data:
                tokens = m.get("clobTokenIds", [])
                if isinstance(tokens, str):
                    try:
                        tokens = json.loads(tokens)
                    except:
                        tokens = []

                if len(tokens) < 2 or not tokens[0] or not tokens[1]:
                    continue

                liquidity = float(m.get("liquidityNum", 0) or 0)
                if liquidity < MIN_LIQUIDITY:
                    continue

                events = m.get("events", [])
                event_slug = events[0].get("slug", "") if events else m.get("slug", "")

                market = Market(
                    condition_id=m.get("conditionId", ""),
                    question=m.get("question", "")[:100],
                    slug=m.get("slug", ""),
                    event_slug=event_slug,
                    yes_token=tokens[0],
                    no_token=tokens[1],
                    volume=float(m.get("volume", 0) or 0),
                    liquidity=liquidity
                )
                self.markets[market.condition_id] = market

            return len(self.markets)
        except Exception as e:
            logger.error(f"加载市场失败: {e}")
            return 0

    async def fetch_market_prices(self, session: aiohttp.ClientSession, market: Market) -> Optional[dict]:
        """获取单个市场的真实价格"""
        try:
            # 获取 midpoint
            async with session.get(
                f"{CLOB_API}/midpoint",
                params={"token_id": market.yes_token},
                timeout=aiohttp.ClientTimeout(total=10)
            ) as resp:
                yes_mid = float((await resp.json()).get("mid", 0.5))

            async with session.get(
                f"{CLOB_API}/midpoint",
                params={"token_id": market.no_token},
                timeout=aiohttp.ClientTimeout(total=10)
            ) as resp:
                no_mid = float((await resp.json()).get("mid", 0.5))

            # 获取 orderbook
            async with session.get(
                f"{CLOB_API}/book",
                params={"token_id": market.yes_token},
                timeout=aiohttp.ClientTimeout(total=10)
            ) as resp:
                yes_book = await resp.json()

            async with session.get(
                f"{CLOB_API}/book",
                params={"token_id": market.no_token},
                timeout=aiohttp.ClientTimeout(total=10)
            ) as resp:
                no_book = await resp.json()

            # 提取真实价格
            yes_bid, yes_bid_size, yes_ask, yes_ask_size = self.get_real_price_from_orderbook(yes_book, yes_mid)
            no_bid, no_bid_size, no_ask, no_ask_size = self.get_real_price_from_orderbook(no_book, no_mid)

            return {
                'yes_bid': yes_bid, 'yes_bid_size': yes_bid_size,
                'yes_ask': yes_ask, 'yes_ask_size': yes_ask_size,
                'no_bid': no_bid, 'no_bid_size': no_bid_size,
                'no_ask': no_ask, 'no_ask_size': no_ask_size
            }
        except Exception as e:
            logger.debug(f"获取市场价格失败 {market.condition_id[:8]}: {e}")
            return None

    async def fetch_all_prices(self, session: aiohttp.ClientSession):
        """并发获取所有市场价格"""
        semaphore = asyncio.Semaphore(MAX_WORKERS)

        async def fetch_with_semaphore(market: Market):
            async with semaphore:
                return market, await self.fetch_market_prices(session, market)

        tasks = [fetch_with_semaphore(m) for m in self.markets.values()]
        results = await asyncio.gather(*tasks)

        success = 0
        for market, prices in results:
            if prices:
                market.yes_best_bid = prices['yes_bid']
                market.yes_bid_size = prices['yes_bid_size']
                market.yes_best_ask = prices['yes_ask']
                market.yes_ask_size = prices['yes_ask_size']
                market.no_best_bid = prices['no_bid']
                market.no_bid_size = prices['no_bid_size']
                market.no_best_ask = prices['no_ask']
                market.no_ask_size = prices['no_ask_size']
                success += 1

        return success

    def find_opportunities(self):
        """查找套利机会"""
        opportunities = []
        near_arbitrage = []

        for market in self.markets.values():
            # 需要有完整的价格数据
            if not (market.yes_best_ask > 0 and market.no_best_ask > 0):
                continue
            if not (market.yes_best_bid > 0 and market.no_best_bid > 0):
                continue

            url = f"https://platform_a.com/event/{market.event_slug}/{market.slug}"
            ask_sum = market.yes_best_ask + market.no_best_ask
            bid_sum = market.yes_best_bid + market.no_best_bid

            # 买入套利: 买 Yes + 买 No < $1
            if ask_sum < 1.0:
                profit = (1.0 - ask_sum) * 100
                net_profit = profit - 2.0  # 扣除2%手续费
                if net_profit >= MIN_PROFIT_PERCENT:
                    min_size = min(market.yes_ask_size, market.no_ask_size)
                    opportunities.append(ArbitrageOpportunity(
                        type="BUY",
                        condition_id=market.condition_id,
                        question=market.question,
                        slug=market.slug,
                        event_slug=market.event_slug,
                        yes_price=market.yes_best_ask,
                        no_price=market.no_best_ask,
                        total=ask_sum,
                        gross_profit=profit,
                        net_profit=net_profit,
                        max_amount=min_size,
                        liquidity=market.liquidity,
                        url=url,
                        detected_at=datetime.now().isoformat()
                    ))

            # 卖出套利: 卖 Yes + 卖 No > $1
            if bid_sum > 1.0:
                profit = (bid_sum - 1.0) * 100
                net_profit = profit - 2.0
                if net_profit >= MIN_PROFIT_PERCENT:
                    min_size = min(market.yes_bid_size, market.no_bid_size)
                    opportunities.append(ArbitrageOpportunity(
                        type="SELL",
                        condition_id=market.condition_id,
                        question=market.question,
                        slug=market.slug,
                        event_slug=market.event_slug,
                        yes_price=market.yes_best_bid,
                        no_price=market.no_best_bid,
                        total=bid_sum,
                        gross_profit=profit,
                        net_profit=net_profit,
                        max_amount=min_size,
                        liquidity=market.liquidity,
                        url=url,
                        detected_at=datetime.now().isoformat()
                    ))

            # 记录接近套利的市场
            ask_gap = (ask_sum - 1.0) * 100
            bid_gap = (1.0 - bid_sum) * 100
            # 差距在 -0.5% 到 3% 之间的都记录
            if -0.5 <= ask_gap <= 3.0 or -0.5 <= bid_gap <= 3.0:
                near_arbitrage.append(NearArbitrageMarket(
                    condition_id=market.condition_id,
                    question=market.question,
                    slug=market.slug,
                    event_slug=market.event_slug,
                    ask_sum=ask_sum,
                    bid_sum=bid_sum,
                    ask_gap=ask_gap,
                    bid_gap=bid_gap,
                    liquidity=market.liquidity,
                    url=url
                ))

        # 按利润排序
        opportunities.sort(key=lambda x: x.net_profit, reverse=True)
        # 接近套利按差距排序
        near_arbitrage.sort(key=lambda x: min(abs(x.ask_gap), abs(x.bid_gap)))

        return opportunities, near_arbitrage[:20]  # 最多返回20个接近套利的市场

    async def scan_once(self):
        """执行一次扫描"""
        start_time = time.time()

        async with aiohttp.ClientSession() as session:
            # 每30次扫描重新加载市场列表
            if self.scan_count % 30 == 0:
                await self.load_markets(session)

            if not self.markets:
                market_count = await self.load_markets(session)
                if market_count == 0:
                    logger.error("没有市场数据")
                    return

            # 获取价格
            success = await self.fetch_all_prices(session)

            # 查找机会
            opportunities, near_arbitrage = self.find_opportunities()

            self.opportunities = opportunities
            self.near_arbitrage = near_arbitrage
            self.scan_count += 1
            self.last_scan_time = datetime.now()
            self.scan_duration = time.time() - start_time
            self.total_opportunities_found += len(opportunities)

            logger.info(
                f"扫描 #{self.scan_count} | 耗时 {self.scan_duration:.1f}s | "
                f"市场 {len(self.markets)} | 价格成功 {success} | "
                f"机会 {len(opportunities)} | 接近套利 {len(near_arbitrage)}"
            )

    async def start_background_scan(self):
        """启动后台扫描"""
        if self.is_scanning:
            return

        self.is_scanning = True
        logger.info("套利扫描器启动")

        while self.is_scanning:
            try:
                await self.scan_once()
            except Exception as e:
                logger.error(f"扫描出错: {e}")

            await asyncio.sleep(SCAN_INTERVAL)

    def stop_scan(self):
        """停止扫描"""
        self.is_scanning = False
        if self._scan_task:
            self._scan_task.cancel()

    def get_stats(self) -> dict:
        """获取扫描统计"""
        return {
            "scan_count": self.scan_count,
            "last_scan_time": self.last_scan_time.isoformat() if self.last_scan_time else None,
            "scan_duration": self.scan_duration,
            "total_markets": len(self.markets),
            "current_opportunities": len(self.opportunities),
            "near_arbitrage_count": len(self.near_arbitrage),
            "total_opportunities_found": self.total_opportunities_found,
            "is_scanning": self.is_scanning,
            "config": {
                "scan_interval": SCAN_INTERVAL,
                "market_limit": MARKET_LIMIT,
                "min_liquidity": MIN_LIQUIDITY,
                "min_profit_percent": MIN_PROFIT_PERCENT,
                "fee_percent": 2.0
            }
        }


# 全局扫描器实例
scanner = ArbitrageScanner()


@app.on_event("startup")
async def startup_event():
    """启动时开始后台扫描"""
    asyncio.create_task(scanner.start_background_scan())


@app.on_event("shutdown")
async def shutdown_event():
    """关闭时停止扫描"""
    scanner.stop_scan()


@app.get("/health")
async def health_check():
    """健康检查"""
    return {"status": "ok", "service": "arbitrage-scanner"}


@app.get("/api/v1/arbitrage/scan")
async def trigger_scan():
    """手动触发一次扫描"""
    await scanner.scan_once()
    return {
        "status": "ok",
        "scan_count": scanner.scan_count,
        "opportunities": len(scanner.opportunities),
        "near_arbitrage": len(scanner.near_arbitrage)
    }


@app.get("/api/v1/arbitrage/opportunities")
async def get_opportunities():
    """获取当前套利机会"""
    return {
        "opportunities": [asdict(o) for o in scanner.opportunities],
        "count": len(scanner.opportunities),
        "last_scan": scanner.last_scan_time.isoformat() if scanner.last_scan_time else None
    }


@app.get("/api/v1/arbitrage/near-arbitrage")
async def get_near_arbitrage():
    """获取接近套利的市场"""
    return {
        "markets": [asdict(m) for m in scanner.near_arbitrage],
        "count": len(scanner.near_arbitrage),
        "last_scan": scanner.last_scan_time.isoformat() if scanner.last_scan_time else None
    }


@app.get("/api/v1/arbitrage/stats")
async def get_stats():
    """获取扫描统计信息"""
    return scanner.get_stats()


@app.get("/api/v1/arbitrage/all")
async def get_all_data():
    """获取所有数据（套利机会 + 接近套利 + 统计）"""
    return {
        "opportunities": [asdict(o) for o in scanner.opportunities],
        "near_arbitrage": [asdict(m) for m in scanner.near_arbitrage],
        "stats": scanner.get_stats()
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
