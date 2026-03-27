"""
Platform B API Routes
"""
from fastapi import APIRouter, Query
from typing import Optional

from app.adapters.platform_b import Platform BAdapter

router = APIRouter()


@router.get("/leaderboard")
async def get_leaderboard(
    limit: int = Query(default=100, ge=1, le=100),
    data_type: str = Query(default="volume", regex="^(volume|profit|points)$"),
    period: int = Query(default=0, ge=0),
):
    """
    Get Platform B leaderboard

    Parameters:
    - limit: Number of results to return (1-100)
    - data_type: Sort type (volume, profit, points)
    - period: Time period (0=all, 1=24h, 7=7d, 30=30d)
    """
    adapter = Platform BAdapter()
    traders = await adapter.get_leaderboard(
        limit=limit,
        data_type=data_type,
        period=period,
    )

    return {
        "data": traders,
        "total": len(traders),
    }


@router.get("/portfolio/{wallet_address}")
async def get_portfolio(
    wallet_address: str,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=100, ge=1, le=100),
):
    """
    Get user portfolio by wallet address

    Parameters:
    - wallet_address: User's wallet address
    - page: Page number (default 1)
    - limit: Number of results per page (1-100)
    """
    adapter = Platform BAdapter()
    portfolio = await adapter.get_portfolio(
        wallet_address=wallet_address,
        page=page,
        limit=limit,
    )

    return {
        "data": portfolio["positions"],
        "total": portfolio["total"],
    }


@router.get("/profile/{wallet_address}")
async def get_user_profile(wallet_address: str):
    """
    Get user profile with statistics

    Parameters:
    - wallet_address: User's wallet address
    """
    adapter = Platform BAdapter()
    profile = await adapter.get_user_profile(wallet_address=wallet_address)

    return {
        "data": profile,
    }
