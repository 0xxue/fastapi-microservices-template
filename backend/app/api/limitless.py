"""
Platform D Exchange 专用 API 端点
"""
from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from app.adapters import get_adapter

router = APIRouter()


# Trader positions endpoint - simplified path to avoid conflicts
@router.get("/platform_d/positions-data/{address}")
async def get_positions_data(address: str):
    """
    获取交易者持仓信息
    """
    try:
        adapter = get_adapter("platform_d")
        positions = await adapter.get_trader_positions(address)
        if not positions:
            raise HTTPException(status_code=404, detail="Positions not found")
        return {
            "success": True,
            "data": positions
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platform_d/markets")
async def get_platform_d_markets(
    limit: int = Query(20, ge=1, le=100, description="返回数量"),
    offset: int = Query(0, ge=0, description="偏移量"),
    order_by: str = Query("volume24hr", description="排序: volume24hr, newest, liquidity"),
    search: Optional[str] = Query(None, description="搜索关键词"),
    category: Optional[str] = Query(None, description="分类过滤"),
):
    """
    获取 Platform D 市场列表
    """
    try:
        adapter = get_adapter("platform_d")
        markets = await adapter.get_markets(
            limit=limit,
            offset=offset,
            order_by=order_by,
            search=search,
            category=category
        )
        return {
            "success": True,
            "data": markets,
            "count": len(markets),
            "offset": offset,
            "has_more": len(markets) == limit
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platform_d/markets/{market_id}")
async def get_platform_d_market_detail(market_id: str):
    """
    获取 Platform D 市场详情
    """
    try:
        adapter = get_adapter("platform_d")
        market = await adapter.get_market_detail(market_id)
        if not market:
            raise HTTPException(status_code=404, detail="Market not found")
        return {
            "success": True,
            "data": market
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platform_d/leaderboard")
async def get_platform_d_leaderboard(
    limit: int = Query(10, ge=1, le=50, description="返回数量")
):
    """
    获取 Platform D 顶级交易者排行榜

    返回 ROI 分数最高的交易者列表
    """
    try:
        adapter = get_adapter("platform_d")
        traders = await adapter.get_leaderboard(limit=limit)
        return {
            "success": True,
            "data": traders,
            "count": len(traders)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platform_d/stats")
async def get_platform_d_stats():
    """
    获取 Platform D 平台统计数据

    包括总交易量等
    """
    try:
        adapter = get_adapter("platform_d")
        total_volume = await adapter.get_total_volume()

        return {
            "success": True,
            "data": {
                "total_volume": total_volume
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platform_d/simple-trading")
async def get_simple_trading_markets():
    """
    获取简单交易市场 (BTC/ETH/SOL 等)
    """
    try:
        adapter = get_adapter("platform_d")
        markets = await adapter.get_simple_trading_markets()
        return {
            "success": True,
            "data": markets,
            "count": len(markets)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platform_d/tags")
async def get_platform_d_tags():
    """
    获取 Platform D 标签/分类
    """
    try:
        adapter = get_adapter("platform_d")
        tags = await adapter.get_tags()
        return {
            "success": True,
            "data": tags
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# trigger reload
