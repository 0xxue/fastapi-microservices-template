"""
平台适配器模块

适配器注册表 - 添加新平台只需:
1. 创建新的适配器类 (继承 BaseAdapter)
2. 在这里注册到 ADAPTER_REGISTRY
"""
from typing import Dict, Type, List
from .base import BaseAdapter
from .platform_a import Platform AAdapter
from .platform_b import Platform BAdapter
from .platform_c import Platform CAdapter
from .platform_d import Platform DAdapter
from .platform_e import Platform EAdapter


# 适配器注册表 - 用于聚合市场
# 添加新平台只需在这里添加一行
ADAPTER_REGISTRY: Dict[str, Type[BaseAdapter]] = {
    "platform_a": Platform AAdapter,
    "platform_b": Platform BAdapter,
    "platform_c": Platform CAdapter,
    "platform_e": Platform EAdapter,
}

# 独立平台适配器 - 不参与聚合市场，有专用页面
STANDALONE_ADAPTERS: Dict[str, Type[BaseAdapter]] = {
    "platform_d": Platform DAdapter,
}

# 合并所有适配器 (用于 get_adapter 查找)
ALL_ADAPTERS: Dict[str, Type[BaseAdapter]] = {**ADAPTER_REGISTRY, **STANDALONE_ADAPTERS}


def get_adapter(platform_id: str) -> BaseAdapter:
    """
    获取平台适配器实例（包括聚合和独立平台）

    Args:
        platform_id: 平台ID

    Returns:
        适配器实例

    Raises:
        ValueError: 未知的平台ID
    """
    adapter_class = ALL_ADAPTERS.get(platform_id)
    if not adapter_class:
        raise ValueError(f"Unknown platform: {platform_id}")
    return adapter_class()


def get_all_adapters() -> Dict[str, BaseAdapter]:
    """
    获取所有聚合市场适配器实例（不包括独立平台如 Platform D）

    Returns:
        Dict[platform_id, adapter_instance]
    """
    return {pid: cls() for pid, cls in ADAPTER_REGISTRY.items()}


def get_registered_platforms() -> List[str]:
    """
    获取所有已注册的平台ID

    Returns:
        平台ID列表
    """
    return list(ADAPTER_REGISTRY.keys())


def is_platform_registered(platform_id: str) -> bool:
    """
    检查平台是否已注册

    Args:
        platform_id: 平台ID

    Returns:
        是否已注册
    """
    return platform_id in ADAPTER_REGISTRY


__all__ = [
    'BaseAdapter',
    'Platform AAdapter',
    'Platform BAdapter',
    'Platform CAdapter',
    'Platform EAdapter',
    'ADAPTER_REGISTRY',
    'get_adapter',
    'get_all_adapters',
    'get_registered_platforms',
    'is_platform_registered',
]
