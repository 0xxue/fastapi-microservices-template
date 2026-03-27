"""
平台适配器基类
"""
from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional


class BaseAdapter(ABC):
    """平台适配器基类"""

    # 子类必须定义这些属性
    platform_id: str = ""
    platform_name: str = ""

    @abstractmethod
    async def get_markets(
        self,
        limit: int = 20,
        offset: int = 0,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        获取市场列表

        Returns:
            List of normalized market dictionaries
        """
        pass

    @abstractmethod
    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取市场详情

        Args:
            market_id: 市场ID (不包含平台前缀)

        Returns:
            Market detail dictionary or None
        """
        pass

    @abstractmethod
    async def get_price(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取价格信息

        Args:
            market_id: 市场ID (不包含平台前缀)

        Returns:
            Price info dictionary or None
        """
        pass

    def normalize_market_id(self, raw_id: str) -> str:
        """
        生成统一的市场ID

        Args:
            raw_id: 原始市场ID

        Returns:
            格式: {platform_id}_{raw_id}
        """
        return f"{self.platform_id}_{raw_id}"

    def extract_raw_id(self, full_id: str) -> str:
        """
        从完整ID提取原始ID

        Args:
            full_id: 完整市场ID (如 platform_a_12345)

        Returns:
            原始ID (如 12345)
        """
        prefix = f"{self.platform_id}_"
        if full_id.startswith(prefix):
            return full_id[len(prefix):]
        return full_id
