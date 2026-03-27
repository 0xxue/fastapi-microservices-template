"""
市场数据 API 端点
"""
from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from app.services.market_service import MarketService

router = APIRouter()
market_service = MarketService()


@router.get("/markets")
async def get_markets(
    category: Optional[str] = Query(None, description="分类筛选"),
    platform: Optional[str] = Query(None, description="平台筛选: platform_a, platform_b"),
    search: Optional[str] = Query(None, description="搜索关键词"),
    tag_slug: Optional[str] = Query(None, description="标签筛选"),
    limit: int = Query(20, ge=1, le=100, description="返回数量"),
    offset: int = Query(0, ge=0, description="偏移量"),
    order_by: str = Query("volume24hr", description="排序: volume24hr, liquidity, volume, startDate"),
    lang: Optional[str] = Query(None, description="语言: zh 返回中文翻译")
):
    """
    获取市场列表

    支持按分类、平台和标签筛选，支持搜索和排序
    """
    try:
        markets = await market_service.get_markets(
            category=category,
            platform=platform,
            search=search,
            tag_slug=tag_slug,
            limit=limit,
            offset=offset,
            order_by=order_by,
            locale=lang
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


# Note: This route must come BEFORE /markets/{market_id} to avoid route matching issues
@router.post("/markets/compare")
async def compare_markets(
    platform: str = Query(..., description="当前市场的平台"),
    market_id: str = Query(..., description="当前市场ID"),
    title: str = Query(..., description="市场标题"),
    description: Optional[str] = Query(None, description="市场描述"),
    outcomes: Optional[str] = Query(None, description="市场的outcomes JSON字符串"),
):
    """
    比较市场价格

    在其他平台搜索相似的市场，并返回价格对比
    """
    try:
        # Parse outcomes if provided
        import json
        parsed_outcomes = None
        if outcomes:
            try:
                parsed_outcomes = json.loads(outcomes)
            except:
                pass

        result = await market_service.compare_markets(
            platform=platform,
            market_id=market_id,
            title=title,
            description=description,
            outcomes=parsed_outcomes
        )
        return {
            "success": True,
            "data": result
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/markets/{market_id}")
async def get_market_detail(market_id: str):
    """
    获取市场详情

    包含不同平台的价格对比
    """
    try:
        market = await market_service.get_market_detail(market_id)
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


@router.get("/markets/{market_id}/prices")
async def get_market_prices(market_id: str):
    """
    获取市场在各平台的实时价格
    """
    try:
        prices = await market_service.get_market_prices(market_id)
        return {
            "success": True,
            "data": prices
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories")
async def get_categories():
    """
    获取所有分类 (从数据库)
    """
    try:
        categories = await market_service.get_categories()
        return {
            "success": True,
            "data": categories
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/platforms")
async def get_platforms():
    """
    获取所有支持的平台 (从数据库)
    """
    try:
        platforms = await market_service.get_platforms()
        return {
            "success": True,
            "data": platforms
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/tags")
async def get_tags(
    platform: Optional[str] = Query(None, description="平台筛选")
):
    """
    获取标签列表
    """
    try:
        tags = await market_service.get_tags(platform)
        return {
            "success": True,
            "data": tags
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/tags/hierarchical")
async def get_hierarchical_tags(
    platform: Optional[str] = Query(None, description="平台筛选")
):
    """
    获取分层标签结构

    返回顶级标签和子标签的层级关系
    子标签是从实际市场数据中动态推导的
    """
    try:
        hierarchical_tags = await market_service.get_hierarchical_tags(platform)
        return {
            "success": True,
            "data": hierarchical_tags
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
