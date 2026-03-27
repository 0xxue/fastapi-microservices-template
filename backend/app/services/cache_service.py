"""
Redis 缓存服务
"""
import json
import redis
from typing import Optional, Any
from app.config import get_settings

settings = get_settings()


class CacheService:
    """Redis 缓存服务"""

    def __init__(self):
        self._client: Optional[redis.Redis] = None
        self._connected = False

    def _get_client(self) -> Optional[redis.Redis]:
        """获取 Redis 客户端，懒加载"""
        if self._client is None:
            try:
                self._client = redis.Redis(
                    host=settings.redis_host,
                    port=settings.redis_port,
                    db=settings.redis_db,
                    password=settings.redis_password or None,
                    decode_responses=True,
                    socket_connect_timeout=2,
                    socket_timeout=2,
                )
                # 测试连接
                self._client.ping()
                self._connected = True
                print(f"[Cache] Connected to Redis at {settings.redis_host}:{settings.redis_port}")
            except Exception as e:
                print(f"[Cache] Redis connection failed: {e}, using no cache")
                self._client = None
                self._connected = False
        return self._client

    def get(self, key: str) -> Optional[Any]:
        """获取缓存"""
        client = self._get_client()
        if not client:
            return None

        try:
            data = client.get(key)
            if data:
                return json.loads(data)
        except Exception as e:
            print(f"[Cache] Get error: {e}")
        return None

    def set(self, key: str, value: Any, ttl: int = 60) -> bool:
        """设置缓存，ttl 单位秒"""
        client = self._get_client()
        if not client:
            return False

        try:
            client.setex(key, ttl, json.dumps(value, ensure_ascii=False))
            return True
        except Exception as e:
            print(f"[Cache] Set error: {e}")
        return False

    def delete(self, key: str) -> bool:
        """删除缓存"""
        client = self._get_client()
        if not client:
            return False

        try:
            client.delete(key)
            return True
        except Exception as e:
            print(f"[Cache] Delete error: {e}")
        return False

    def clear_pattern(self, pattern: str) -> int:
        """清除匹配模式的所有缓存"""
        client = self._get_client()
        if not client:
            return 0

        try:
            keys = client.keys(pattern)
            if keys:
                return client.delete(*keys)
        except Exception as e:
            print(f"[Cache] Clear pattern error: {e}")
        return 0

    @property
    def is_connected(self) -> bool:
        """检查是否已连接"""
        return self._connected


# 全局单例
cache_service = CacheService()
