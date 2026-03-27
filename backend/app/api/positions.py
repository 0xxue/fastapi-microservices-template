"""
Trader Positions API 端点
"""
from fastapi import APIRouter, HTTPException
from app.adapters import get_adapter

router = APIRouter()


@router.get("/platform_d/positions/{address}")
async def get_trader_positions(address: str):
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
