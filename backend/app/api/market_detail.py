"""
市场详情页 API 路由

提供单个市场的详细数据：
- 价格历史
- 订单簿
- 最近交易
- 持仓者列表
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Optional, List
from pydantic import BaseModel
import httpx
import re
import asyncio

from app.adapters.platform_a import Platform AAdapter
from app.adapters.platform_c import Platform CAdapter
from app.adapters.platform_b import Platform BAdapter
from app.adapters.platform_d import Platform DAdapter
from app.adapters.platform_e import Platform EAdapter

router = APIRouter(prefix="/market-detail", tags=["Market Detail"])

# 初始化适配器
platform_a_adapter = Platform AAdapter()
platform_c_adapter = Platform CAdapter()
platform_b_adapter = Platform BAdapter()
platform_d_adapter = Platform DAdapter()
platform_e_adapter = Platform EAdapter()

# Pyth Network API
PYTH_API = "https://web-api.pyth.network"
PYTH_SYMBOLS = {
    "BTC": "Crypto.BTC/USD",
    "ETH": "Crypto.ETH/USD",
    "SOL": "Crypto.SOL/USD",
    "DOGE": "Crypto.DOGE/USD",
    "XRP": "Crypto.XRP/USD",
    "TSLA": "Equity.US.TSLA/USD",
    "AAPL": "Equity.US.AAPL/USD",
}


# ==================== Pydantic Models ====================

class PricePoint(BaseModel):
    timestamp: int
    price: float


class PriceHistoryResponse(BaseModel):
    token_id: str
    start_ts: int
    fidelity: int
    count: int
    history: List[PricePoint]
    error: Optional[str] = None


class OrderBookLevel(BaseModel):
    price: float
    size: float


class OrderBookItem(BaseModel):
    token_id: str
    market: Optional[str] = None
    bids: List[OrderBookLevel]
    asks: List[OrderBookLevel]
    spread: float
    mid_price: float
    tick_size: float
    min_order_size: float
    timestamp: Optional[str] = None


class TraderInfo(BaseModel):
    name: str
    wallet: str
    profile_image: Optional[str] = None


class TradeItem(BaseModel):
    price: float
    value: float
    shares: float
    side: str  # BUY or SELL
    outcome: str  # Yes or No
    outcome_index: Optional[int] = None
    timestamp: int
    trader: TraderInfo
    tx_hash: str
    market_title: Optional[str] = None
    market_slug: Optional[str] = None


class TradesResponse(BaseModel):
    event_id: str
    count: int
    trades: List[TradeItem]
    error: Optional[str] = None


class HolderInfo(BaseModel):
    wallet: str
    name: str
    pseudonym: Optional[str] = None
    bio: Optional[str] = None
    shares: float
    profile_image: Optional[str] = None
    verified: bool = False
    token_id: Optional[str] = None


class HoldersSide(BaseModel):
    total_holders: int
    holders: List[HolderInfo]


class HoldersResponse(BaseModel):
    condition_id: str
    yes: HoldersSide
    no: HoldersSide
    error: Optional[str] = None


class OutcomeInfo(BaseModel):
    name: str
    price: float
    token_id: Optional[str] = None


class MarketDetailFull(BaseModel):
    id: str
    slug: str
    platform: str
    title: str
    description: Optional[str] = None
    image_url: Optional[str] = None
    end_date: Optional[str] = None
    url: str
    condition_id: Optional[str] = None

    # 价格数据
    outcomes: List[OutcomeInfo]
    best_bid: Optional[float] = None
    best_ask: Optional[float] = None
    spread: Optional[float] = None
    last_trade_price: Optional[float] = None

    # 价格变化
    price_change_24h: Optional[float] = None
    price_change_1w: Optional[float] = None
    price_change_1m: Optional[float] = None

    # 交易量
    total_volume: Optional[float] = None
    volume_24h: Optional[float] = None
    volume_1w: Optional[float] = None
    volume_1m: Optional[float] = None

    # 流动性
    liquidity: Optional[float] = None

    # Token IDs
    clob_token_ids: Optional[List[str]] = None


# ==================== API Endpoints ====================

@router.get("/platform_a/{slug_or_id}")
async def get_platform_a_market_detail(slug_or_id: str):
    """
    获取 Platform A 市场完整详情

    参数:
    - slug_or_id: 市场 slug (如 "russia-x-ukraine-ceasefire-in-2025") 或数字 market ID (如 "561263")
    """
    slug = slug_or_id

    # 如果是纯数字，尝试从 Platform A API 获取 slug
    if slug_or_id.isdigit():
        async with httpx.AsyncClient(timeout=15.0) as client:
            try:
                # 首先尝试通过 market ID 获取市场详情
                resp = await client.get(f"https://gamma-api.platform_a.com/markets/{slug_or_id}")
                if resp.status_code == 200:
                    market_data = resp.json()
                    if market_data and market_data.get("slug"):
                        slug = market_data["slug"]
                        print(f"[market_detail] Resolved market ID {slug_or_id} to slug: {slug}")
                else:
                    # 如果 market API 失败，尝试 event API
                    resp = await client.get(f"https://gamma-api.platform_a.com/events/{slug_or_id}")
                    if resp.status_code == 200:
                        event_data = resp.json()
                        if event_data and event_data.get("slug"):
                            slug = event_data["slug"]
                            print(f"[market_detail] Resolved event ID {slug_or_id} to slug: {slug}")
                        else:
                            raise HTTPException(status_code=404, detail=f"Market/Event not found: {slug_or_id}")
                    else:
                        raise HTTPException(status_code=404, detail=f"Market/Event not found: {slug_or_id}")
            except httpx.RequestError as e:
                print(f"[market_detail] Error fetching market/event {slug_or_id}: {e}")
                raise HTTPException(status_code=500, detail=f"Failed to resolve ID: {slug_or_id}")

    result = await platform_a_adapter.get_market_detail_full(slug)
    if not result:
        raise HTTPException(status_code=404, detail=f"Market not found: {slug}")
    return result


@router.get("/platform_a/{slug}/price-history")
async def get_platform_a_price_history(
    slug: str,
    token_id: str = Query(..., description="CLOB Token ID (Yes 或 No)"),
    timeframe: str = Query("1w", description="时间范围: 1d, 1w, 1m, 3m, all"),
    fidelity: int = Query(720, description="数据密度，值越大数据点越稀疏")
):
    """
    获取 Platform A 价格历史

    参数:
    - slug: 市场 slug
    - token_id: CLOB Token ID (从市场详情的 outcomes 中获取)
    - timeframe: 时间范围 (1d=1天, 1w=1周, 1m=1月, 3m=3月, all=全部)
    - fidelity: 数据密度（默认 720，约 2 分钟一个点）
    """
    import time

    # 计算起始时间
    now = int(time.time())
    timeframe_map = {
        "1d": now - 24 * 3600,
        "1w": now - 7 * 24 * 3600,
        "1m": now - 30 * 24 * 3600,
        "3m": now - 90 * 24 * 3600,
        "all": now - 365 * 24 * 3600,  # 最多 1 年
    }

    start_ts = timeframe_map.get(timeframe, timeframe_map["1w"])

    # 根据时间范围调整 fidelity
    fidelity_map = {
        "1d": 60,    # 1分钟一个点
        "1w": 720,   # 约 2 分钟一个点
        "1m": 1440,  # 约 4 分钟一个点
        "3m": 4320,  # 约 12 分钟一个点
        "all": 8640  # 约 24 分钟一个点
    }

    if fidelity == 720:  # 使用默认值时自动调整
        fidelity = fidelity_map.get(timeframe, 720)

    result = await platform_a_adapter.get_price_history(
        token_id=token_id,
        start_ts=start_ts,
        fidelity=fidelity
    )

    return {
        "slug": slug,
        "timeframe": timeframe,
        **result
    }


@router.get("/platform_a/{slug}/orderbook")
async def get_platform_a_orderbook(
    slug: str,
    token_ids: str = Query(..., description="CLOB Token IDs，逗号分隔 (Yes,No)"),
    depth: int = Query(20, description="深度限制")
):
    """
    获取 Platform A 订单簿

    参数:
    - slug: 市场 slug
    - token_ids: CLOB Token IDs，逗号分隔（从市场详情获取）
    - depth: 深度限制（默认 20）
    """
    token_id_list = [tid.strip() for tid in token_ids.split(",") if tid.strip()]

    if not token_id_list:
        raise HTTPException(status_code=400, detail="token_ids is required")

    result = await platform_a_adapter.get_orderbook(
        token_ids=token_id_list,
        depth=depth
    )

    return {
        "slug": slug,
        "count": len(result),
        "orderbooks": result
    }


@router.get("/platform_a/{slug}/trades")
async def get_platform_a_trades(
    slug: str,
    event_id: str = Query(..., description="事件 ID (数字)"),
    limit: int = Query(50, description="返回数量"),
    offset: int = Query(0, description="偏移量"),
    min_amount: float = Query(1, description="最小金额过滤 (美元)"),
    condition_id: Optional[str] = Query(None, description="市场条件 ID (0x开头，用于多选市场)"),
    market_slug: Optional[str] = Query(None, description="可选：子市场的 slug，用于过滤特定子市场的交易")
):
    """
    获取 Platform A 最近交易

    参数:
    - slug: 市场 slug
    - event_id: 事件 ID（从 Platform A URL 获取，如 https://data-api.platform_a.com/trades?eventId=35090）
    - limit: 返回数量（默认 50）
    - offset: 偏移量
    - min_amount: 最小金额过滤
    - condition_id: 市场条件 ID（可选，用于多选市场，当 eventId 获取不到数据时使用）
    - market_slug: 子市场的 slug（可选，用于过滤特定子市场的交易，会自动分页获取更多数据）
    """
    result = await platform_a_adapter.get_recent_trades(
        event_id=event_id,
        limit=limit,
        offset=offset,
        min_amount=min_amount,
        condition_id=condition_id,
        market_slug=market_slug
    )

    return {
        "slug": slug,
        **result
    }


@router.get("/platform_a/{slug}/holders")
async def get_platform_a_holders(
    slug: str,
    condition_id: str = Query(..., description="市场条件 ID (0x 开头)"),
    limit: int = Query(30, description="返回数量，最大 30")
):
    """
    获取 Platform A 持仓者列表

    参数:
    - slug: 市场 slug
    - condition_id: 市场条件 ID（从市场详情获取）
    - limit: 返回数量（最大 30）
    """
    result = await platform_a_adapter.get_holders(
        condition_id=condition_id,
        limit=min(limit, 30)
    )

    return {
        "slug": slug,
        **result
    }


@router.get("/platform_a/{slug}/last-prices")
async def get_platform_a_last_prices(
    slug: str,
    token_ids: str = Query(..., description="CLOB Token IDs，逗号分隔")
):
    """
    获取 Platform A 最新成交价格

    参数:
    - slug: 市场 slug
    - token_ids: CLOB Token IDs，逗号分隔
    """
    token_id_list = [tid.strip() for tid in token_ids.split(",") if tid.strip()]

    if not token_id_list:
        raise HTTPException(status_code=400, detail="token_ids is required")

    result = await platform_a_adapter.get_last_trade_prices(token_ids=token_id_list)

    return {
        "slug": slug,
        "count": len(result),
        "prices": result
    }


# ==================== 聚合接口 ====================

@router.get("/platform_a/{slug}/full")
async def get_platform_a_full_data(
    slug: str,
    include_orderbook: bool = Query(True, description="包含订单簿"),
    include_trades: bool = Query(True, description="包含最近交易"),
    include_holders: bool = Query(False, description="包含持仓者列表"),
    trades_limit: int = Query(20, description="交易记录数量"),
    orderbook_depth: int = Query(10, description="订单簿深度")
):
    """
    获取 Platform A 市场完整数据（聚合接口）

    一次性获取市场详情、订单簿、最近交易等数据

    参数:
    - slug: 市场 slug
    - include_orderbook: 是否包含订单簿
    - include_trades: 是否包含最近交易
    - include_holders: 是否包含持仓者列表（较慢）
    - trades_limit: 交易记录数量
    - orderbook_depth: 订单簿深度
    """
    import asyncio

    # 首先获取市场详情
    market = await platform_a_adapter.get_market_detail_full(slug)
    if not market:
        raise HTTPException(status_code=404, detail=f"Market not found: {slug}")

    result = {
        "market": market,
        "orderbook": None,
        "trades": None,
        "holders": None
    }

    # 获取 token IDs
    clob_token_ids = market.get("clob_token_ids", [])
    condition_id = market.get("condition_id", "")

    # 并行获取其他数据
    tasks = []
    task_names = []

    if include_orderbook and clob_token_ids:
        tasks.append(platform_a_adapter.get_orderbook(clob_token_ids, orderbook_depth))
        task_names.append("orderbook")

    # TODO: 需要 event_id 才能获取交易记录，但 Next.js API 不提供
    # 暂时跳过 trades

    if include_holders and condition_id:
        tasks.append(platform_a_adapter.get_holders(condition_id, 30))
        task_names.append("holders")

    if tasks:
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for name, res in zip(task_names, results):
            if isinstance(res, Exception):
                print(f"[ERROR] Failed to fetch {name}: {res}")
                continue
            result[name] = res

    return result


# ==================== Platform C API Endpoints ====================

@router.get("/platform_c/{series_ticker}")
async def get_platform_c_market_detail(series_ticker: str):
    """
    获取 Platform C 市场完整详情

    参数:
    - series_ticker: 系列标识符 (如 "KXINX", "KXBTC")
    """
    result = await platform_c_adapter.get_market_detail_full(series_ticker)
    if not result:
        raise HTTPException(status_code=404, detail=f"Market not found: {series_ticker}")
    return result


@router.get("/platform_c/{series_ticker}/price-history")
async def get_platform_c_price_history(
    series_ticker: str,
    market_id: str = Query(..., description="市场 ID (UUID 格式)"),
    timeframe: str = Query("1w", description="时间范围: 1d, 1w, 1m, 3m, all"),
    period_interval: int = Query(60, description="数据间隔（分钟）")
):
    """
    获取 Platform C 价格历史

    参数:
    - series_ticker: 系列标识符
    - market_id: 市场 ID（从市场详情的 markets 中获取）
    - timeframe: 时间范围 (1d=1天, 1w=1周, 1m=1月, 3m=3月, all=全部)
    - period_interval: 数据间隔，分钟（默认 60）
    """
    import time

    # 计算起始时间
    now = int(time.time())
    timeframe_map = {
        "1d": now - 24 * 3600,
        "1w": now - 7 * 24 * 3600,
        "1m": now - 30 * 24 * 3600,
        "3m": now - 90 * 24 * 3600,
        "all": now - 365 * 24 * 3600,
    }

    start_ts = timeframe_map.get(timeframe, timeframe_map["1w"])

    # 根据时间范围调整 period_interval
    interval_map = {
        "1d": 15,     # 15分钟一个点
        "1w": 60,     # 1小时一个点
        "1m": 240,    # 4小时一个点
        "3m": 720,    # 12小时一个点
        "all": 1440   # 1天一个点
    }

    if period_interval == 60:  # 使用默认值时自动调整
        period_interval = interval_map.get(timeframe, 60)

    result = await platform_c_adapter.get_price_history(
        series_ticker=series_ticker,
        market_id=market_id,
        start_ts=start_ts,
        end_ts=now,
        period_interval=period_interval
    )

    return {
        "series_ticker": series_ticker,
        "timeframe": timeframe,
        **result
    }


@router.get("/platform_c/{series_ticker}/orderbook")
async def get_platform_c_orderbook(
    series_ticker: str,
    market_ticker: str = Query(..., description="市场 ticker (如 INXD-25JAN03-T19810)")
):
    """
    获取 Platform C 订单簿

    参数:
    - series_ticker: 系列标识符（仅用于 URL 结构）
    - market_ticker: 市场 ticker（从市场详情获取）
    """
    result = await platform_c_adapter.get_orderbook(
        market_ticker=market_ticker
    )

    if result is None:
        return {
            "series_ticker": series_ticker,
            "market_ticker": market_ticker,
            "bids": [],
            "asks": [],
            "spread": 0,
            "mid_price": 0,
            "error": "Failed to fetch orderbook"
        }

    return {
        "series_ticker": series_ticker,
        **result
    }


@router.get("/platform_c/{series_ticker}/trades")
async def get_platform_c_trades(
    series_ticker: str,
    limit: int = Query(50, description="返回数量"),
    ticker: Optional[str] = Query(None, description="可选：按子市场ticker过滤")
):
    """
    获取 Platform C 最近交易

    参数:
    - series_ticker: 系列标识符
    - limit: 返回数量（默认 50）
    - ticker: 可选，按子市场ticker过滤（如 KXNFLPLAYOFF-26-CHI）

    当指定ticker时，会自动分页获取最多500条交易来寻找目标子市场的交易
    """
    result = await platform_c_adapter.get_recent_trades(
        series_ticker=series_ticker,
        limit=limit,
        ticker=ticker  # 传递给adapter，支持分页获取
    )

    return {
        "series_ticker": series_ticker,
        **result
    }


@router.get("/platform_c/{series_ticker}/full")
async def get_platform_c_full_data(
    series_ticker: str,
    include_orderbook: bool = Query(True, description="包含订单簿"),
    include_trades: bool = Query(True, description="包含最近交易"),
    trades_limit: int = Query(20, description="交易记录数量")
):
    """
    获取 Platform C 市场完整数据（聚合接口）

    一次性获取市场详情、订单簿、最近交易等数据

    参数:
    - series_ticker: 系列标识符
    - include_orderbook: 是否包含订单簿
    - include_trades: 是否包含最近交易
    - trades_limit: 交易记录数量
    """
    import asyncio

    # 首先获取市场详情
    market = await platform_c_adapter.get_market_detail_full(series_ticker)
    if not market:
        raise HTTPException(status_code=404, detail=f"Market not found: {series_ticker}")

    result = {
        "market": market,
        "orderbook": None,
        "trades": None
    }

    # 获取主市场 ticker（第一个市场）
    markets = market.get("markets", [])
    market_ticker = markets[0].get("ticker") if markets else None

    # 并行获取其他数据
    tasks = []
    task_names = []

    if include_orderbook and market_ticker:
        tasks.append(platform_c_adapter.get_orderbook(market_ticker))
        task_names.append("orderbook")

    if include_trades:
        tasks.append(platform_c_adapter.get_recent_trades(series_ticker, trades_limit))
        task_names.append("trades")

    if tasks:
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for name, res in zip(task_names, results):
            if isinstance(res, Exception):
                print(f"[ERROR] Failed to fetch {name}: {res}")
                continue
            result[name] = res

    return result


# ==================== Platform B API Endpoints ====================

@router.get("/platform_b/{topic_id}")
async def get_platform_b_market_detail(topic_id: str):
    """
    获取 Platform B 市场完整详情

    参数:
    - topic_id: 市场 ID (格式: "platform_b_{topicId}" 或 "{topicId}")
    """
    result = await platform_b_adapter.get_market_detail_full(topic_id)
    if not result:
        raise HTTPException(status_code=404, detail=f"Market not found: {topic_id}")
    return result


@router.get("/platform_b/{topic_id}/price-history")
async def get_platform_b_price_history(
    topic_id: str,
    token_id: Optional[str] = Query(None, description="代币 ID (yesPos)"),
    question_id: Optional[str] = Query(None, description="条件 ID (conditionId)"),
    timeframe: str = Query("1w", description="时间范围: 1d, 1w, 1m, 3m, all")
):
    """
    获取 Platform B 详细价格历史 (K线数据)

    参数:
    - topic_id: 市场 ID
    - token_id: 代币 ID（从市场详情的 markets[].id 获取）
    - question_id: 条件 ID（从市场详情的 condition_id 获取）
    - timeframe: 时间范围 (1d=1天, 1w=1周, 1m=1月, 3m=3月, all=全部)

    如果不提供 token_id 和 question_id，将自动从市场详情获取
    """
    # 如果没有提供 token_id 或 question_id，从市场详情获取
    if not token_id or not question_id:
        market = await platform_b_adapter.get_market_detail_full(topic_id)
        if not market:
            raise HTTPException(status_code=404, detail=f"Market not found: {topic_id}")

        markets = market.get("markets", [])
        if markets:
            first_market = markets[0]
            # Use yes_pos for price history API, fallback to id
            if not token_id:
                token_id = str(first_market.get("yes_pos", "") or first_market.get("id", ""))
            # Use condition_id from first_market, then fallback to parent market
            if not question_id:
                question_id = str(first_market.get("condition_id", "") or market.get("condition_id", ""))

    if not token_id or not question_id:
        raise HTTPException(status_code=400, detail="token_id and question_id are required")

    result = await platform_b_adapter.get_price_history(
        token_id=token_id,
        question_id=question_id,
        timeframe=timeframe
    )

    return {
        "topic_id": topic_id,
        "timeframe": timeframe,
        **result
    }


@router.get("/platform_b/{topic_id}/orderbook")
async def get_platform_b_orderbook(
    topic_id: str,
    token_id: Optional[str] = Query(None, description="代币 ID (yesPos)"),
    question_id: Optional[str] = Query(None, description="条件 ID (conditionId)")
):
    """
    获取 Platform B 订单簿

    参数:
    - topic_id: 市场 ID
    - token_id: 代币 ID（从市场详情的 markets[].id 获取）
    - question_id: 条件 ID（从市场详情的 condition_id 获取）

    如果不提供 token_id 和 question_id，将自动从市场详情获取
    """
    # 如果没有提供 token_id 或 question_id，从市场详情获取
    if not token_id or not question_id:
        market = await platform_b_adapter.get_market_detail_full(topic_id)
        if not market:
            raise HTTPException(status_code=404, detail=f"Market not found: {topic_id}")

        markets = market.get("markets", [])
        if markets:
            first_market = markets[0]
            # Use yes_pos for orderbook API, fallback to id
            if not token_id:
                token_id = str(first_market.get("yes_pos", "") or first_market.get("id", ""))
            # Use condition_id from first_market, then fallback to parent market
            if not question_id:
                question_id = str(first_market.get("condition_id", "") or market.get("condition_id", ""))

    if not token_id or not question_id:
        raise HTTPException(status_code=400, detail="token_id and question_id are required")

    result = await platform_b_adapter.get_orderbook(
        token_id=token_id,
        question_id=question_id
    )

    return {
        "topic_id": topic_id,
        **result
    }


@router.get("/platform_b/{topic_id}/holders")
async def get_platform_b_holders(
    topic_id: str,
    holder_type: str = Query("yes", description="持仓类型: yes 或 no"),
    page: int = Query(1, description="页码"),
    limit: int = Query(50, description="每页数量")
):
    """
    获取 Platform B 市场持仓者列表

    参数:
    - topic_id: 市场 ID
    - holder_type: 持仓类型 (yes=持有YES, no=持有NO)
    - page: 页码
    - limit: 每页数量（最大 50）
    """
    result = await platform_b_adapter.get_holders(
        topic_id=topic_id,
        holder_type=holder_type,
        page=page,
        limit=min(limit, 50)
    )

    return {
        "topic_id": topic_id,
        **result
    }


@router.get("/platform_b/{topic_id}/trades")
async def get_platform_b_trades(
    topic_id: str,
    page: int = Query(1, description="页码"),
    limit: int = Query(20, description="每页数量"),
    sub_market_name: Optional[str] = Query(None, description="可选：子市场名称，用于过滤特定子市场的交易")
):
    """
    获取 Platform B 市场交易活动记录

    参数:
    - topic_id: 市场 ID
    - page: 页码
    - limit: 每页数量（最大 50）
    - sub_market_name: 子市场名称（可选，用于过滤特定子市场的交易，会自动分页获取更多数据）

    当指定 sub_market_name 时，会自动分页获取最多 500 条交易来寻找目标子市场的交易
    """
    result = await platform_b_adapter.get_activity(
        topic_id=topic_id,
        page=page,
        limit=min(limit, 50),
        sub_market_name=sub_market_name
    )

    return {
        "topic_id": topic_id,
        **result
    }


@router.get("/platform_b/{topic_id}/full")
async def get_platform_b_full_data(
    topic_id: str,
    include_orderbook: bool = Query(True, description="包含订单簿"),
    include_price_history: bool = Query(True, description="包含详细价格历史"),
    include_holders: bool = Query(True, description="包含持仓者列表"),
    include_trades: bool = Query(True, description="包含交易活动"),
    timeframe: str = Query("1w", description="价格历史时间范围: 1d, 1w, 1m, 3m, all")
):
    """
    获取 Platform B 市场完整数据（聚合接口）

    参数:
    - topic_id: 市场 ID
    - include_orderbook: 是否包含订单簿
    - include_price_history: 是否包含详细价格历史
    - include_holders: 是否包含持仓者列表
    - include_trades: 是否包含交易活动
    - timeframe: 价格历史时间范围

    返回数据包括：
    - 市场基本信息
    - 多选项列表（含图片和价格）
    - 详细价格历史（K线数据）
    - 订单簿数据
    - 持仓者数据
    - 交易活动数据
    """
    import asyncio

    market = await platform_b_adapter.get_market_detail_full(topic_id)
    if not market:
        raise HTTPException(status_code=404, detail=f"Market not found: {topic_id}")

    result = {
        "market": market,
        "orderbook": None,
        "price_history": None,
        "trades": None,
        "holders": None
    }

    # 获取必要的 ID
    # 对于多选市场，需要使用第一个子市场的 yes_pos 作为 token_id
    # condition_id 也需要从子市场获取
    markets_list = market.get("markets", [])

    if not markets_list:
        return result

    first_market = markets_list[0]

    # 优先使用子市场的 yes_pos，如果没有则用 id
    token_id = str(first_market.get("yes_pos", "") or first_market.get("id", ""))
    # 优先使用子市场的 condition_id，如果没有则用市场级别的
    question_id = str(first_market.get("condition_id", "") or market.get("condition_id", ""))

    if not token_id or not question_id:
        print(f"[Platform B] Missing IDs - token_id: {token_id}, question_id: {question_id}")
        return result

    print(f"[Platform B] Fetching price_history and orderbook for token_id={token_id[:20]}..., question_id={question_id[:20]}...")

    # 并行获取订单簿、价格历史和持仓者
    tasks = []
    task_names = []

    if include_orderbook:
        tasks.append(platform_b_adapter.get_orderbook(token_id, question_id))
        task_names.append("orderbook")

    if include_price_history:
        tasks.append(platform_b_adapter.get_price_history(token_id, question_id, timeframe=timeframe))
        task_names.append("price_history")

    # 并行获取 YES 和 NO 持仓者
    if include_holders:
        tasks.append(platform_b_adapter.get_holders(topic_id, "yes", limit=30))
        task_names.append("holders_yes")
        tasks.append(platform_b_adapter.get_holders(topic_id, "no", limit=30))
        task_names.append("holders_no")

    # 获取交易活动
    if include_trades:
        tasks.append(platform_b_adapter.get_activity(topic_id, page=1, limit=20))
        task_names.append("trades")

    if tasks:
        results = await asyncio.gather(*tasks, return_exceptions=True)

        holders_yes = None
        holders_no = None

        for name, res in zip(task_names, results):
            if isinstance(res, Exception):
                print(f"[ERROR] Failed to fetch {name}: {res}")
                continue
            if name == "holders_yes":
                holders_yes = res
            elif name == "holders_no":
                holders_no = res
            else:
                result[name] = res

        # 合并 holders 数据
        if holders_yes or holders_no:
            result["holders"] = {
                "yes": {
                    "total_holders": holders_yes.get("total", 0) if holders_yes else 0,
                    "holders": holders_yes.get("holders", []) if holders_yes else []
                },
                "no": {
                    "total_holders": holders_no.get("total", 0) if holders_no else 0,
                    "holders": holders_no.get("holders", []) if holders_no else []
                }
            }

    # 如果详细价格历史失败或为空，尝试从单个主题 API 获取更多 kline 数据
    if (result["price_history"] is None or
        (result["price_history"] and len(result["price_history"].get("history", [])) == 0)):
        # 先尝试从单个主题 API 获取
        single_topic_data = await platform_b_adapter.get_single_topic_detail(topic_id)
        if single_topic_data and single_topic_data.get("klineThumbnail"):
            kline_data = single_topic_data.get("klineThumbnail", [])
            print(f"[Platform B] Got {len(kline_data)} kline points from single topic API")
        else:
            # 回退到 mutil API 的 klineThumbnail
            kline_data = first_market.get("kline", [])
            print(f"[Platform B] Using mutil API klineThumbnail: {len(kline_data)} points")

        if kline_data:
            fallback_history = []
            for kline in kline_data:
                if kline.get("id") and kline.get("close"):
                    try:
                        fallback_history.append({
                            "timestamp": kline["id"],
                            "price": float(kline["close"]),
                            "open": float(kline.get("open", kline["close"])),
                            "high": float(kline.get("high", kline["close"])),
                            "low": float(kline.get("low", kline["close"])),
                            "volume": float(kline.get("vol", 0))
                        })
                    except (ValueError, TypeError):
                        pass
            if fallback_history:
                fallback_history.sort(key=lambda x: x["timestamp"])
                result["price_history"] = {
                    "token_id": token_id,
                    "timeframe": timeframe,
                    "count": len(fallback_history),
                    "history": fallback_history,
                    "source": "klineThumbnail"
                }
                print(f"[Platform B] Using klineThumbnail fallback: {len(fallback_history)} points")

    return result


# ==================== Platform D API Endpoints ====================

def _parse_target_price(title: str) -> Optional[float]:
    """
    Parse target price from market title
    e.g., "$BTC above $92376.30 on Dec 9, 15:00 UTC?" -> 92376.30
    """
    match = re.search(r'above \$([0-9,.]+)', title, re.IGNORECASE)
    if match:
        return float(match.group(1).replace(",", ""))
    return None


def _detect_asset_symbol(title: str) -> Optional[str]:
    """
    Detect asset symbol from market title
    e.g., "$BTC above..." -> "BTC"
    """
    match = re.search(r'\$([A-Z]+)', title)
    if match:
        symbol = match.group(1)
        if symbol in PYTH_SYMBOLS:
            return symbol
    return None


async def _get_platform_d_market_price(slug: str, title: str = None) -> tuple:
    """
    Get market price from Platform D search API
    The /markets/{slug} endpoint doesn't return prices, but search API does
    Returns (yes_price, no_price) as decimals (0-1)
    """
    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            # Try searching by title to get prices
            search_query = title if title else slug.replace("-", " ")[:50]
            response = await client.get(
                "https://api.platform_d.exchange/markets/search",
                params={"query": search_query, "page": 1, "limit": 10}
            )
            response.raise_for_status()
            data = response.json()

            markets = data.get("markets", [])
            for m in markets:
                if m.get("slug") == slug:
                    prices = m.get("prices", [])
                    if isinstance(prices, list) and len(prices) >= 2:
                        yes_price = float(prices[0])
                        no_price = float(prices[1])
                        # Normalize if percentage format (> 1)
                        if yes_price > 1 or no_price > 1:
                            yes_price = yes_price / 100.0
                            no_price = no_price / 100.0
                        return (yes_price, no_price)

            return (0.5, 0.5)  # Default if not found
        except Exception as e:
            print(f"[Platform D] Failed to fetch price from search API: {e}")
            return (0.5, 0.5)


async def _get_pyth_price(symbol: str) -> Optional[dict]:
    """
    Get real-time price from Pyth Network
    """
    pyth_symbol = PYTH_SYMBOLS.get(symbol)
    if not pyth_symbol:
        return None

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(
                f"{PYTH_API}/history",
                params={
                    "symbol": pyth_symbol,
                    "range": "1H",
                    "cluster": "pythnet"
                }
            )
            response.raise_for_status()
            data = response.json()

            if data:
                latest = data[-1]
                return {
                    "symbol": symbol,
                    "price": latest.get("close_price", 0),
                    "open": latest.get("open_price", 0),
                    "high": latest.get("high_price", 0),
                    "low": latest.get("low_price", 0),
                    "timestamp": latest.get("timestamp"),
                    "source": "pyth"
                }
            return None
        except Exception as e:
            print(f"[Platform D] Failed to fetch Pyth price for {symbol}: {e}")
            return None


@router.get("/platform_d/{slug}")
async def get_platform_d_market_detail(slug: str):
    """
    Get Platform D market detail

    Parameters:
    - slug: Market slug
    """
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(f"https://api.platform_d.exchange/markets/{slug}")
            response.raise_for_status()
            data = response.json()

            # Parse target price and detect asset
            title = data.get("title", "")
            target_price = _parse_target_price(title)
            asset_symbol = _detect_asset_symbol(title)

            # Get prices - /markets/{slug} API doesn't return prices for AMM markets
            prices = data.get("prices")
            if prices and isinstance(prices, list) and len(prices) >= 2:
                yes_price = float(prices[0])
                no_price = float(prices[1])
                if yes_price > 1 or no_price > 1:
                    yes_price = yes_price / 100.0
                    no_price = no_price / 100.0
            else:
                # Fetch price from search API
                yes_price, no_price = await _get_platform_d_market_price(slug, title)

            return {
                "slug": slug,
                "platform": "platform_d",
                "title": title,
                "description": data.get("description", ""),
                "status": data.get("status", "FUNDED"),
                "type": data.get("type", "single-clob"),
                "deadline": data.get("deadline"),
                "yes_price": yes_price,
                "no_price": no_price,
                "volume": data.get("volumeFormatted", 0),
                "liquidity": data.get("liquidityFormatted", 0),
                "target_price": target_price,
                "asset_symbol": asset_symbol,
                "address": data.get("address", ""),
                "image_url": data.get("ogImageURI") or data.get("logo"),
                "categories": data.get("categories", []),
                "url": f"https://platform_d.exchange/markets/{slug}"
            }
        except Exception as e:
            raise HTTPException(status_code=404, detail=f"Market not found: {slug}")


@router.get("/platform_d/{slug}/price-history")
async def get_platform_d_price_history(
    slug: str,
    interval: str = Query("1w", description="Time interval: 1h, 1d, 1w")
):
    """
    Get Platform D market price history

    Parameters:
    - slug: Market slug
    - interval: Time interval (1h, 1d, 1w)
    """
    async with httpx.AsyncClient(timeout=60.0) as client:
        try:
            response = await client.get(
                f"https://api.platform_d.exchange/markets/{slug}/historical-price",
                params={"interval": interval}
            )
            response.raise_for_status()
            data = response.json()

            prices = data.get("prices", [])
            history = []
            for p in prices:
                try:
                    ts = int(p.get("timestamp", 0))
                    if ts > 1e12:  # milliseconds
                        ts = ts // 1000
                    price = float(p.get("price", 0))
                    # Normalize if percentage
                    if price > 1:
                        price = price / 100.0
                    history.append({
                        "timestamp": ts,
                        "price": price
                    })
                except (ValueError, TypeError):
                    pass

            return {
                "slug": slug,
                "interval": interval,
                "title": data.get("title", ""),
                "status": data.get("marketStatus", ""),
                "count": len(history),
                "history": history
            }
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to fetch price history: {e}")


@router.get("/platform_d/{slug}/orderbook")
async def get_platform_d_orderbook(slug: str):
    """
    Get Platform D market orderbook (CLOB markets only)

    Parameters:
    - slug: Market slug
    """
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(f"https://api.platform_d.exchange/markets/{slug}/orderbook")
            response.raise_for_status()
            data = response.json()

            # Process bids and asks
            bids = []
            for b in data.get("bids", []):
                size = int(b.get("size", 0)) / 1e6  # Convert to USDC
                bids.append({
                    "price": float(b.get("price", 0)),
                    "size": size,
                    "side": b.get("side", "BUY")
                })

            asks = []
            for a in data.get("asks", []):
                size = int(a.get("size", 0)) / 1e6
                asks.append({
                    "price": float(a.get("price", 0)),
                    "size": size,
                    "side": a.get("side", "SELL")
                })

            return {
                "slug": slug,
                "bids": bids,
                "asks": asks,
                "midpoint": data.get("adjustedMidpoint", 0),
                "max_spread": data.get("maxSpread", "0"),
                "min_size": data.get("minSize", "0")
            }
        except httpx.HTTPStatusError as e:
            if e.response.status_code == 400:
                return {
                    "slug": slug,
                    "bids": [],
                    "asks": [],
                    "midpoint": 0,
                    "error": "This market does not support orderbook (AMM market)"
                }
            raise HTTPException(status_code=500, detail=f"Failed to fetch orderbook: {e}")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to fetch orderbook: {e}")


@router.get("/platform_d/pyth/{symbol}")
async def get_pyth_realtime_price(symbol: str):
    """
    Get real-time asset price from Pyth Network

    Parameters:
    - symbol: Asset symbol (BTC, ETH, SOL, DOGE, XRP, TSLA, AAPL)
    """
    symbol = symbol.upper()
    if symbol not in PYTH_SYMBOLS:
        raise HTTPException(status_code=400, detail=f"Unsupported symbol: {symbol}")

    result = await _get_pyth_price(symbol)
    if not result:
        raise HTTPException(status_code=500, detail=f"Failed to fetch price for {symbol}")

    return result


@router.get("/platform_d/{slug}/realtime")
async def get_platform_d_realtime_data(slug: str):
    """
    Get aggregated real-time data for Platform D market

    Returns market data + asset price (if crypto market)

    Parameters:
    - slug: Market slug
    """
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            # Get market detail
            response = await client.get(f"https://api.platform_d.exchange/markets/{slug}")
            response.raise_for_status()
            market = response.json()

            # Parse info
            title = market.get("title", "")
            target_price = _parse_target_price(title)
            asset_symbol = _detect_asset_symbol(title)

            # Get prices - /markets/{slug} API doesn't return prices for AMM markets
            prices = market.get("prices")
            if prices and isinstance(prices, list) and len(prices) >= 2:
                yes_price = float(prices[0])
                no_price = float(prices[1])
                if yes_price > 1 or no_price > 1:
                    yes_price = yes_price / 100.0
                    no_price = no_price / 100.0
            else:
                # Fetch price from search API
                yes_price, no_price = await _get_platform_d_market_price(slug, title)

            result = {
                "market": {
                    "slug": slug,
                    "title": title,
                    "status": market.get("status", "FUNDED"),
                    "type": market.get("type", "single-clob"),
                    "deadline": market.get("deadline"),
                    "yes_price": yes_price,
                    "no_price": no_price,
                    "volume": market.get("volumeFormatted", 0),
                    "liquidity": market.get("liquidityFormatted", 0),
                    "address": market.get("address", "")
                },
                "target_price": target_price,
                "asset_symbol": asset_symbol,
                "asset_price": None,
                "price_gap": None,
                "price_gap_percent": None
            }

            # Get asset price if crypto market
            if asset_symbol and target_price:
                asset_price_data = await _get_pyth_price(asset_symbol)
                if asset_price_data:
                    current_price = asset_price_data.get("price", 0)
                    gap = current_price - target_price
                    gap_percent = (gap / target_price) * 100 if target_price else 0

                    result["asset_price"] = asset_price_data
                    result["price_gap"] = gap
                    result["price_gap_percent"] = gap_percent
                    result["is_above_target"] = gap > 0

            return result

        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to fetch realtime data: {e}")


@router.get("/platform_d/{slug}/full")
async def get_platform_d_full_data(
    slug: str,
    include_orderbook: bool = Query(True, description="Include orderbook"),
    include_price_history: bool = Query(True, description="Include price history"),
    include_asset_price: bool = Query(True, description="Include real-time asset price"),
    price_history_interval: str = Query("1w", description="Price history interval")
):
    """
    Get full aggregated data for Platform D market

    Parameters:
    - slug: Market slug
    - include_orderbook: Include orderbook data
    - include_price_history: Include price history
    - include_asset_price: Include real-time asset price from Pyth
    - price_history_interval: Price history interval (1h, 1d, 1w)
    """
    # Get market detail first
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(f"https://api.platform_d.exchange/markets/{slug}")
            response.raise_for_status()
            market = response.json()
        except Exception as e:
            raise HTTPException(status_code=404, detail=f"Market not found: {slug}")

    # Parse info
    title = market.get("title", "")
    target_price = _parse_target_price(title)
    asset_symbol = _detect_asset_symbol(title)

    # Get prices - /markets/{slug} API doesn't return prices for AMM markets
    prices = market.get("prices")
    if prices and isinstance(prices, list) and len(prices) >= 2:
        yes_price = float(prices[0])
        no_price = float(prices[1])
        if yes_price > 1 or no_price > 1:
            yes_price = yes_price / 100.0
            no_price = no_price / 100.0
    else:
        # Fetch price from search API
        yes_price, no_price = await _get_platform_d_market_price(slug, title)

    result = {
        "market": {
            "slug": slug,
            "platform": "platform_d",
            "title": title,
            "description": market.get("description", ""),
            "status": market.get("status", "FUNDED"),
            "type": market.get("type", "single-clob"),
            "deadline": market.get("deadline"),
            "yes_price": yes_price,
            "no_price": no_price,
            "volume": market.get("volumeFormatted", 0),
            "liquidity": market.get("liquidityFormatted", 0),
            "address": market.get("address", ""),
            "image_url": market.get("ogImageURI") or market.get("logo"),
            "categories": market.get("categories", []),
            "url": f"https://platform_d.exchange/markets/{slug}"
        },
        "target_price": target_price,
        "asset_symbol": asset_symbol,
        "asset_price": None,
        "price_gap": None,
        "price_gap_percent": None,
        "is_above_target": None,
        "orderbook": None,
        "price_history": None
    }

    # Parallel fetch additional data
    tasks = []
    task_names = []

    if include_orderbook:
        tasks.append(get_platform_d_orderbook(slug))
        task_names.append("orderbook")

    if include_price_history:
        tasks.append(get_platform_d_price_history(slug, price_history_interval))
        task_names.append("price_history")

    if include_asset_price and asset_symbol:
        tasks.append(_get_pyth_price(asset_symbol))
        task_names.append("asset_price")

    if tasks:
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for name, res in zip(task_names, results):
            if isinstance(res, Exception):
                print(f"[Platform D] Failed to fetch {name}: {res}")
                continue
            if name == "asset_price" and res:
                result["asset_price"] = res
                if target_price:
                    current_price = res.get("price", 0)
                    gap = current_price - target_price
                    gap_percent = (gap / target_price) * 100 if target_price else 0
                    result["price_gap"] = gap
                    result["price_gap_percent"] = gap_percent
                    result["is_above_target"] = gap > 0
            else:
                result[name] = res

    return result


# ==================== Platform E API Endpoints ====================


@router.get("/platform_e/{slug}")
async def get_platform_e_market_detail(slug: str):
    """
    获取 Platform E 市场完整详情

    参数:
    - slug: 事件 slug
    """
    result = await platform_e_adapter.get_market_detail_full(slug)
    if not result:
        raise HTTPException(status_code=404, detail=f"Market not found: {slug}")
    return result


@router.get("/platform_e/{slug}/price-history")
async def get_platform_e_price_history(
    slug: str,
    token_id: str = Query(..., description="clobTokenId"),
    interval: str = Query("1h", description="时间间隔: 1m, 5m, 1h, 1d"),
    fidelity: int = Query(60, description="数据密度"),
    start_ts: Optional[int] = Query(None, description="起始时间戳（秒）"),
    end_ts: Optional[int] = Query(None, description="结束时间戳（秒）"),
):
    """
    获取 Platform E 市场价格历史
    """
    result = await platform_e_adapter.get_price_history(
        token_id=token_id,
        interval=interval,
        start_ts=start_ts,
        end_ts=end_ts,
        fidelity=fidelity,
    )
    return result


@router.get("/platform_e/{slug}/orderbook")
async def get_platform_e_orderbook(
    slug: str,
    token_id: str = Query(..., description="clobTokenId"),
):
    """
    获取 Platform E 市场订单簿
    """
    result = await platform_e_adapter.get_orderbook(token_id)
    return result


@router.get("/platform_e/{slug}/trades")
async def get_platform_e_trades(
    slug: str,
    token_id: str = Query(..., description="clobTokenId"),
    limit: int = Query(20, description="数量"),
):
    """
    获取 Platform E 市场最近交易
    """
    result = await platform_e_adapter.get_recent_trades(token_id, limit)
    return result


@router.get("/platform_e/{slug}/full")
async def get_platform_e_full_data(
    slug: str,
    include_orderbook: bool = Query(True, description="包含订单簿"),
    include_trades: bool = Query(True, description="包含最近交易"),
    trades_limit: int = Query(20, description="交易记录数量"),
):
    """
    获取 Platform E 市场完整数据（聚合接口）
    """
    import asyncio

    market = await platform_e_adapter.get_market_detail_full(slug)
    if not market:
        raise HTTPException(status_code=404, detail=f"Market not found: {slug}")

    result = {
        "market": market,
        "orderbook": None,
        "trades": None,
    }

    # 拿第一个子市场的 token_ids
    token_ids = market.get("token_ids", [])
    first_token_id = token_ids[0] if token_ids else None

    if not first_token_id:
        return result

    tasks = []
    task_names = []

    if include_orderbook:
        tasks.append(platform_e_adapter.get_orderbook(first_token_id))
        task_names.append("orderbook")

    if include_trades:
        tasks.append(platform_e_adapter.get_recent_trades(first_token_id, trades_limit))
        task_names.append("trades")

    if tasks:
        results = await asyncio.gather(*tasks, return_exceptions=True)
        for name, res in zip(task_names, results):
            if isinstance(res, Exception):
                print(f"[ERROR] Failed to fetch platform_e {name}: {res}")
                continue
            result[name] = res

    return result


@router.get("/platform_e/feed/{feed_type}")
async def get_platform_e_feed(feed_type: str, limit: int = 5):
    """获取 Platform E 市场 feed (trending/popular/related)"""
    sort_map = {
        "trending": "created_at",
        "popular": "volume",
        "related": "volume",
    }
    sort = sort_map.get(feed_type, "volume")

    try:
        markets = await platform_e_adapter.get_markets(
            limit=limit,
            offset=0,
            order_by=sort,
        )
        # 简化返回，只需要 title/slug/image/price
        feed_items = []
        for m in markets[:limit]:
            feed_items.append({
                "title": m.get("title", ""),
                "slug": m.get("slug", ""),
                "image": m.get("image_url", ""),
                "platform": "platform_e",
                "price": m.get("last_price", 0),
                "volume": m.get("volume_24h", 0),
            })
        return {"feed": feed_items, "type": feed_type}
    except Exception as e:
        return {"feed": [], "type": feed_type, "error": str(e)}


# ==================== Comments API Endpoints ====================

class CommentItem(BaseModel):
    """统一的评论数据结构"""
    id: str
    content: str
    user_name: str
    user_avatar: Optional[str] = None
    user_wallet: Optional[str] = None
    created_at: int  # Unix timestamp
    likes_count: int = 0
    replies_count: int = 0
    position: Optional[str] = None  # 用户持仓信息 (YES/NO/金额)
    platform: str


class CommentsResponse(BaseModel):
    platform: str
    total: int
    comments: List[CommentItem]
    has_more: bool = False
    next_cursor: Optional[str] = None  # For Platform C cursor-based pagination
    next_offset: Optional[int] = None  # For Platform A offset-based pagination
    next_page: Optional[int] = None    # For Platform B page-based pagination
    error: Optional[str] = None


@router.get("/platform_a/{slug}/comments")
async def get_platform_a_comments(
    slug: str,
    series_id: str = Query(..., description="Series ID (数字)"),
    limit: int = Query(20, description="返回数量"),
    offset: int = Query(0, description="偏移量")
):
    """
    获取 Platform A 市场评论

    参数:
    - slug: 市场 slug
    - series_id: Series ID（从市场详情获取）
    - limit: 返回数量（默认 20）
    - offset: 偏移量
    """
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(
                "https://gamma-api.platform_a.com/comments",
                params={
                    "get_positions": "true",
                    "get_reports": "true",
                    "parent_entity_type": "Event",
                    "parent_entity_id": series_id,
                    "ascending": "false",
                    "holders_only": "false",
                    "order": "createdAt",
                    "limit": limit,
                    "offset": offset
                },
                headers={
                    "accept": "application/json",
                    "referer": "https://platform_a.com/"
                }
            )
            response.raise_for_status()
            data = response.json()

            comments = []
            for item in data:
                # 跳过回复评论（只显示顶级评论）
                if item.get("parentCommentID"):
                    continue

                profile = item.get("profile", {})

                # 解析持仓信息
                position = None
                positions = profile.get("positions", [])
                if positions:
                    total_pos = sum(int(p.get("positionSize", 0)) for p in positions) / 1e6
                    if total_pos > 0:
                        position = f"${total_pos:.2f}"

                # 解析时间
                created_at = 0
                created_str = item.get("createdAt", "")
                if created_str:
                    try:
                        from datetime import datetime
                        dt = datetime.fromisoformat(created_str.replace("Z", "+00:00"))
                        created_at = int(dt.timestamp())
                    except:
                        pass

                comments.append(CommentItem(
                    id=str(item.get("id", "")),
                    content=item.get("body", ""),
                    user_name=profile.get("name") or profile.get("pseudonym") or "Anonymous",
                    user_avatar=profile.get("profileImage"),
                    user_wallet=profile.get("baseAddress") or item.get("userAddress"),
                    created_at=created_at,
                    likes_count=item.get("reactionCount", 0),
                    replies_count=0,  # Platform A 没有直接返回回复数
                    position=position,
                    platform="platform_a"
                ))

            # Calculate pagination
            fetched_count = len(comments)
            has_more = len(data) >= limit  # If we got full page, there might be more
            next_offset = offset + limit if has_more else None

            return CommentsResponse(
                platform="platform_a",
                total=len(data),
                comments=comments,
                has_more=has_more,
                next_offset=next_offset
            )

        except Exception as e:
            print(f"[Platform A] Failed to fetch comments: {e}")
            return CommentsResponse(
                platform="platform_a",
                total=0,
                comments=[],
                error=str(e)
            )


@router.get("/platform_c/{series_ticker}/comments")
async def get_platform_c_comments(
    series_ticker: str,
    limit: int = Query(20, description="返回数量"),
    cursor: Optional[str] = Query(None, description="分页游标")
):
    """
    获取 Platform C 市场评论（社交动态）

    参数:
    - series_ticker: 系列标识符 (如 "KXPRESPERSON")
    - limit: 返回数量（默认 20）
    - cursor: 分页游标（从上一次响应获取）
    """
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            params = {
                "series_ticker": series_ticker,
                "limit": limit,
                "include_comments": "true",
                "comments_max_depth": "3"
            }
            if cursor:
                params["cursor"] = cursor

            response = await client.get(
                "https://api.elections.platform_c.com/v1/social/timeline",
                params=params,
                headers={
                    "accept": "application/json",
                    "referer": "https://platform_c.com/"
                }
            )
            response.raise_for_status()
            data = response.json()

            comments = []
            posts = data.get("posts", [])
            next_cursor = data.get("cursor", "")

            for post in posts:
                # 只显示 idea 类型的帖子（评论）
                if post.get("post_type") != "idea":
                    continue

                # 解析时间（微秒级时间戳）
                created_ts = post.get("created_ts", 0)
                if created_ts > 1e15:  # 微秒
                    created_at = int(created_ts / 1e6)
                elif created_ts > 1e12:  # 毫秒
                    created_at = int(created_ts / 1e3)
                else:
                    created_at = int(created_ts)

                # 构建头像 URL
                profile_image = post.get("profile_image_path", "")
                avatar_url = None
                if profile_image:
                    avatar_url = f"https://platform_c-public-cdn.s3.amazonaws.com/social/{profile_image}.png"

                comments.append(CommentItem(
                    id=post.get("id", ""),
                    content=post.get("content", ""),
                    user_name=post.get("nickname", "Anonymous"),
                    user_avatar=avatar_url,
                    user_wallet=post.get("social_id"),
                    created_at=created_at,
                    likes_count=post.get("likes_count", 0),
                    replies_count=post.get("comments_count", 0),
                    position=None,  # Platform C 不显示持仓
                    platform="platform_c"
                ))

            has_more = bool(next_cursor)
            return CommentsResponse(
                platform="platform_c",
                total=len(comments),
                comments=comments,
                has_more=has_more,
                next_cursor=next_cursor if has_more else None
            )

        except Exception as e:
            print(f"[Platform C] Failed to fetch comments: {e}")
            return CommentsResponse(
                platform="platform_c",
                total=0,
                comments=[],
                error=str(e)
            )


@router.get("/platform_b/{topic_id}/comments")
async def get_platform_b_comments(
    topic_id: str,
    limit: int = Query(20, description="返回数量"),
    page: int = Query(1, description="页码"),
    sort_by: int = Query(1, description="排序方式: 1=最新, 2=最热")
):
    """
    获取 Platform B 市场评论

    参数:
    - topic_id: 市场 ID (格式: "platform_b_{topicId}" 或 "{topicId}")
    - limit: 返回数量（默认 20）
    - page: 页码
    - sort_by: 排序方式
    """
    # 解析 topic_id
    actual_topic_id = topic_id
    if topic_id.startswith("platform_b_"):
        actual_topic_id = topic_id.replace("platform_b_", "")

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(
                f"https://proxy.platform_b.trade:8443/api/bsc/api/v2/topic/{actual_topic_id}/comment",
                params={
                    "limit": limit,
                    "page": page,
                    "sortBy": sort_by,
                    "chainId": 56
                },
                headers={
                    "accept": "application/json",
                    "x-device-kind": "web",
                    "referer": "https://app.platform_b.trade/"
                }
            )
            response.raise_for_status()
            data = response.json()

            comments = []
            result = data.get("result", {})
            comment_list = result.get("list", [])
            total = result.get("total", 0)

            for item in comment_list:
                # 解析持仓信息
                position = None
                yes_count = item.get("holdYesCount", "")
                no_count = item.get("holdNoCount", "")
                if yes_count and float(yes_count) > 0:
                    position = f"YES ${float(yes_count):.2f}"
                elif no_count and float(no_count) > 0:
                    position = f"NO ${float(no_count):.2f}"

                comments.append(CommentItem(
                    id=str(item.get("id", "")),
                    content=item.get("content", ""),
                    user_name=item.get("userName", "Anonymous"),
                    user_avatar=item.get("avatar"),
                    user_wallet=item.get("walletAddress"),
                    created_at=item.get("createTime", 0),
                    likes_count=item.get("likedCount", 0),
                    replies_count=item.get("totalChildComment", 0),
                    position=position,
                    platform="platform_b"
                ))

            # Calculate pagination
            fetched_so_far = (page - 1) * limit + len(comments)
            has_more = fetched_so_far < total
            next_page = page + 1 if has_more else None

            return CommentsResponse(
                platform="platform_b",
                total=total,
                comments=comments,
                has_more=has_more,
                next_page=next_page
            )

        except Exception as e:
            print(f"[Platform B] Failed to fetch comments: {e}")
            return CommentsResponse(
                platform="platform_b",
                total=0,
                comments=[],
                error=str(e)
            )
