"""
自选市场 + 价格提醒 API

功能：
1. 收藏管理 - 添加/删除/列表
2. 获取收藏市场实时价格
3. 获取收藏市场的大单交易
4. 价格提醒 - 创建/删除/列表
"""

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
import httpx
import asyncio

from ..services.sim_trade_db import db

router = APIRouter()

# ==================== 请求模型 ====================

class AddWatchlistRequest(BaseModel):
    platform: str = Field(..., description="平台: platform_a/platform_c/platform_b")
    market_slug: str = Field(..., description="市场标识")
    market_title: Optional[str] = Field(None, description="市场标题")

class RemoveWatchlistRequest(BaseModel):
    platform: str
    market_slug: str

class CreateAlertRequest(BaseModel):
    platform: str
    market_slug: str
    market_title: Optional[str] = None
    outcome: str = Field(default="Yes", description="Yes 或 No")
    condition: str = Field(..., description="above 或 below")
    target_price: float = Field(..., ge=0, le=1, description="目标价格 0-1")

class DeleteAlertRequest(BaseModel):
    alert_id: int

class MarkReadRequest(BaseModel):
    alert_ids: List[int]

# ==================== 工具函数 ====================

def get_user_from_token(authorization: str):
    """从 token 获取用户"""
    if not authorization:
        raise HTTPException(status_code=401, detail="未提供授权信息")

    token = authorization.replace("Bearer ", "") if authorization.startswith("Bearer ") else authorization
    user = db.get_user_by_token(token)

    if not user:
        raise HTTPException(status_code=401, detail="无效的 token")

    return user

# ==================== 收藏管理 API ====================

@router.post("/add")
async def add_to_watchlist(req: AddWatchlistRequest, authorization: str = Header(None)):
    """添加市场到收藏"""
    user = get_user_from_token(authorization)

    # 检查收藏数量上限
    current_count = db.get_watchlist_count(user.id)
    if current_count >= 20:
        raise HTTPException(status_code=400, detail="收藏数量已达上限(20个)")

    # 检查是否已收藏
    if db.is_in_watchlist(user.id, req.platform, req.market_slug):
        raise HTTPException(status_code=400, detail="该市场已在收藏中")

    # 添加收藏
    success = db.add_to_watchlist(
        user_id=user.id,
        platform=req.platform,
        market_slug=req.market_slug,
        market_title=req.market_title or ""
    )

    if not success:
        raise HTTPException(status_code=500, detail="添加收藏失败")

    new_count = db.get_watchlist_count(user.id)

    return {
        "success": True,
        "message": "已添加到收藏",
        "watchlist_count": new_count
    }


@router.delete("/remove")
async def remove_from_watchlist(req: RemoveWatchlistRequest, authorization: str = Header(None)):
    """从收藏中移除市场"""
    user = get_user_from_token(authorization)

    # 检查是否存在
    if not db.is_in_watchlist(user.id, req.platform, req.market_slug):
        raise HTTPException(status_code=404, detail="该市场不在收藏中")

    # 删除收藏
    success = db.remove_from_watchlist(user.id, req.platform, req.market_slug)

    if not success:
        raise HTTPException(status_code=500, detail="删除收藏失败")

    return {
        "success": True,
        "message": "已从收藏移除"
    }


@router.get("/list")
async def get_watchlist(authorization: str = Header(None)):
    """获取收藏列表"""
    user = get_user_from_token(authorization)

    watchlist = db.get_user_watchlist(user.id)

    return {
        "watchlist": watchlist,
        "count": len(watchlist),
        "max_allowed": 20
    }


@router.get("/prices")
async def get_watchlist_prices(authorization: str = Header(None)):
    """获取收藏市场的实时价格"""
    user = get_user_from_token(authorization)

    watchlist = db.get_user_watchlist(user.id)

    if not watchlist:
        return {
            "watchlist": [],
            "updated_at": datetime.utcnow().isoformat() + "Z"
        }

    # 按平台分组获取价格
    markets_with_prices = []

    # 批量获取价格（这里简化处理，实际可以并行请求）
    for item in watchlist:
        price_info = await fetch_market_price(item["platform"], item["market_slug"])
        markets_with_prices.append({
            "id": item.get("id"),
            "platform": item["platform"],
            "market_slug": item["market_slug"],
            "market_title": item["market_title"],
            "created_at": item.get("added_at"),
            "yes_price": price_info.get("yes_price"),
            "no_price": price_info.get("no_price"),
            "change_24h": price_info.get("change_24h"),
            "volume_24h": price_info.get("volume_24h")
        })

    return {
        "watchlist": markets_with_prices,
        "updated_at": datetime.utcnow().isoformat() + "Z"
    }


async def fetch_market_price(platform: str, market_slug: str) -> dict:
    """获取单个市场的价格（内部函数）"""
    try:
        # 调用内部市场API获取价格
        async with httpx.AsyncClient(timeout=10.0) as client:
            if platform == "platform_a":
                resp = await client.get(
                    f"https://gamma-api.platform_a.com/markets/{market_slug}"
                )
                if resp.status_code == 200:
                    data = resp.json()
                    return {
                        "yes_price": float(data.get("outcomePrices", "[0.5]").strip("[]").split(",")[0]),
                        "no_price": 1 - float(data.get("outcomePrices", "[0.5]").strip("[]").split(",")[0]),
                        "change_24h": 0,
                        "volume_24h": float(data.get("volume24hr", 0))
                    }
            # 其他平台可以后续添加
    except Exception as e:
        print(f"[Watchlist] 获取价格失败 {platform}/{market_slug}: {e}")

    return {
        "yes_price": None,
        "no_price": None,
        "change_24h": None,
        "volume_24h": None
    }


# ==================== 大单动态 API ====================

@router.get("/whale-trades")
async def get_watchlist_whale_trades(authorization: str = Header(None)):
    """获取收藏市场的大单交易"""
    user = get_user_from_token(authorization)

    watchlist = db.get_user_watchlist(user.id)

    if not watchlist:
        return {
            "trades": [],
            "count": 0
        }

    # 获取收藏的市场 slug 列表
    watched_slugs = {(item["platform"], item["market_slug"]) for item in watchlist}

    # 调用 whale-trades API 获取最近的大单
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://demo.example.com/api/v1/whale-trades",
                params={"platform": "all", "time_range": "24h", "limit": 50}
            )
            if resp.status_code == 200:
                data = resp.json()
                all_trades = data.get("trades", [])

                # 筛选出收藏市场的大单
                filtered_trades = []
                for trade in all_trades:
                    trade_platform = trade.get("platform", "")
                    trade_slug = trade.get("market_slug", "")

                    if (trade_platform, trade_slug) in watched_slugs:
                        filtered_trades.append(trade)

                return {
                    "trades": filtered_trades[:20],  # 最多返回20条
                    "count": len(filtered_trades)
                }
    except Exception as e:
        print(f"[Watchlist] 获取大单失败: {e}")

    return {
        "trades": [],
        "count": 0
    }


# ==================== 价格提醒 API ====================

@router.post("/alerts/create")
async def create_price_alert(req: CreateAlertRequest, authorization: str = Header(None)):
    """创建价格提醒"""
    user = get_user_from_token(authorization)

    # 验证条件
    if req.condition not in ["above", "below"]:
        raise HTTPException(status_code=400, detail="condition 必须是 above 或 below")

    if req.outcome not in ["Yes", "No"]:
        raise HTTPException(status_code=400, detail="outcome 必须是 Yes 或 No")

    # 检查活跃提醒数量上限
    active_count = db.get_active_alerts_count(user.id)
    if active_count >= 20:
        raise HTTPException(status_code=400, detail="活跃提醒数量已达上限(20个)")

    # 获取当前价格
    price_info = await fetch_market_price(req.platform, req.market_slug)
    current_price = price_info.get("yes_price") if req.outcome == "Yes" else price_info.get("no_price")

    # 创建提醒
    alert_id = db.create_price_alert(
        user_id=user.id,
        platform=req.platform,
        market_slug=req.market_slug,
        market_title=req.market_title or "",
        outcome=req.outcome,
        condition=req.condition,
        target_price=req.target_price,
        current_price=current_price
    )

    if not alert_id:
        raise HTTPException(status_code=500, detail="创建提醒失败")

    return {
        "success": True,
        "alert_id": alert_id,
        "message": "价格提醒已创建",
        "current_price": current_price
    }


@router.get("/alerts/list")
async def get_price_alerts(
    status: str = "all",
    authorization: str = Header(None)
):
    """获取价格提醒列表"""
    user = get_user_from_token(authorization)

    if status not in ["all", "active", "triggered"]:
        status = "all"

    alerts = db.get_user_alerts(user.id, status)

    # 统计
    active_count = sum(1 for a in alerts if a.get("status") == "active")
    triggered_count = sum(1 for a in alerts if a.get("status") == "triggered")

    return {
        "alerts": alerts,
        "active_count": active_count,
        "triggered_count": triggered_count
    }


@router.delete("/alerts/delete")
async def delete_price_alert(req: DeleteAlertRequest, authorization: str = Header(None)):
    """删除价格提醒"""
    user = get_user_from_token(authorization)

    # 检查提醒是否存在且属于该用户
    alert = db.get_alert_by_id(req.alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="提醒不存在")

    if alert.get("user_id") != user.id:
        raise HTTPException(status_code=403, detail="无权删除此提醒")

    success = db.delete_price_alert(req.alert_id)

    if not success:
        raise HTTPException(status_code=500, detail="删除提醒失败")

    return {
        "success": True,
        "message": "价格提醒已删除"
    }


@router.post("/alerts/mark-read")
async def mark_alerts_read(req: MarkReadRequest, authorization: str = Header(None)):
    """标记提醒为已读"""
    user = get_user_from_token(authorization)

    marked_count = 0
    for alert_id in req.alert_ids:
        alert = db.get_alert_by_id(alert_id)
        if alert and alert.get("user_id") == user.id:
            if db.mark_alert_read(alert_id):
                marked_count += 1

    return {
        "success": True,
        "marked_count": marked_count
    }


# ==================== 价格检查 API ====================

@router.post("/alerts/check")
async def check_price_alerts():
    """
    检查所有活跃的价格提醒，触发满足条件的提醒
    前端每5秒调用一次
    """
    # 获取所有活跃提醒
    active_alerts = db.get_all_active_alerts()

    if not active_alerts:
        return {
            "checked": 0,
            "triggered": 0,
            "triggered_alerts": []
        }

    # 按平台+市场分组，减少API调用
    market_prices = {}
    triggered_alerts = []

    for alert in active_alerts:
        platform = alert["platform"]
        market_slug = alert["market_slug"]
        cache_key = f"{platform}:{market_slug}"

        # 获取价格（缓存同一市场）
        if cache_key not in market_prices:
            price_info = await fetch_market_price(platform, market_slug)
            market_prices[cache_key] = price_info
        else:
            price_info = market_prices[cache_key]

        # 获取对应的价格
        if alert["outcome"] == "Yes":
            current_price = price_info.get("yes_price")
        else:
            current_price = price_info.get("no_price")

        if current_price is None:
            continue

        # 检查条件
        target_price = alert["target_price"]
        condition = alert["condition"]
        should_trigger = False

        if condition == "above" and current_price >= target_price:
            should_trigger = True
        elif condition == "below" and current_price <= target_price:
            should_trigger = True

        if should_trigger:
            # 触发提醒
            success = db.trigger_alert(alert["id"], current_price)
            if success:
                triggered_alerts.append({
                    "alert_id": alert["id"],
                    "user_id": alert["user_id"],
                    "market_title": alert["market_title"],
                    "outcome": alert["outcome"],
                    "condition": condition,
                    "target_price": target_price,
                    "triggered_price": current_price
                })

    return {
        "checked": len(active_alerts),
        "triggered": len(triggered_alerts),
        "triggered_alerts": triggered_alerts
    }
