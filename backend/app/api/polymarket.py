"""
Platform A API Routes
"""
from fastapi import APIRouter, Query
from typing import Optional

from app.adapters.platform_a import Platform AAdapter

router = APIRouter()


@router.get("/leaderboard")
async def get_leaderboard(
    limit: int = Query(default=100, ge=1, le=100),
    time_period: str = Query(default="week", regex="^(week|day|all)$"),
    order_by: str = Query(default="VOL", regex="^(VOL|PNL)$"),
    offset: int = Query(default=0, ge=0),
    category: str = Query(default="overall"),
):
    """
    Get Platform A leaderboard

    Parameters:
    - limit: Number of results to return (1-100)
    - time_period: Time period (week, day, all)
    - order_by: Sort type (VOL=volume, PNL=profit/loss)
    - offset: Offset for pagination
    - category: Category filter (overall, etc.)
    """
    adapter = Platform AAdapter()
    traders = await adapter.get_leaderboard(
        limit=limit,
        time_period=time_period,
        order_by=order_by,
        offset=offset,
        category=category,
    )

    return {
        "data": traders,
        "total": len(traders),
    }


@router.get("/positions/{user_address}")
async def get_user_positions(
    user_address: str,
    limit: int = Query(default=100, ge=1, le=100),
):
    """
    Get user positions by address

    Parameters:
    - user_address: User's wallet address
    - limit: Number of results per page (1-100)
    """
    adapter = Platform AAdapter()
    positions = await adapter.get_user_positions(
        user_address=user_address,
        limit=limit,
    )

    return {
        "data": positions,
        "total": len(positions),
    }


@router.get("/profile/{user_address}")
async def get_user_profile(user_address: str):
    """
    Get user profile with statistics

    Parameters:
    - user_address: User's wallet address
    """
    adapter = Platform AAdapter()
    profile = await adapter.get_user_profile(user_address=user_address)

    return {
        "data": profile,
    }
