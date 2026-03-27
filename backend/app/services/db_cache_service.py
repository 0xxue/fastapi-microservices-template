"""
持久化缓存服务
优先使用 MySQL，失败时使用 JSON 文件存储
用于持久化存储 AI 分析结果，重启服务后不丢失
"""
import json
import os
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from pathlib import Path

# 缓存文件目录
CACHE_DIR = Path("/www/predict-market/data/cache")


class FileCacheService:
    """JSON 文件缓存服务（备用方案）"""

    def __init__(self):
        self._ensure_dir()

    def _ensure_dir(self):
        """确保缓存目录存在"""
        try:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            print(f"[FileCache] Cannot create cache dir: {e}")

    def _get_file_path(self, cache_key: str) -> Path:
        """获取缓存文件路径"""
        # 将 cache_key 转换为安全的文件名
        safe_key = cache_key.replace(":", "_").replace("/", "_")
        return CACHE_DIR / f"{safe_key}.json"

    async def get(self, cache_key: str) -> Optional[Dict[str, Any]]:
        """获取缓存"""
        try:
            file_path = self._get_file_path(cache_key)
            if not file_path.exists():
                return None

            with open(file_path, 'r', encoding='utf-8') as f:
                cache_data = json.load(f)

            # 检查是否过期
            expires_at = datetime.fromisoformat(cache_data.get('expires_at', '2000-01-01'))
            if expires_at < datetime.now():
                # 过期，删除文件
                file_path.unlink(missing_ok=True)
                return None

            return cache_data.get('data')
        except Exception as e:
            print(f"[FileCache] Get error for {cache_key}: {e}")
            return None

    async def set(self, cache_key: str, data: Dict[str, Any], ttl_seconds: int = 86400):
        """设置缓存"""
        try:
            self._ensure_dir()
            file_path = self._get_file_path(cache_key)
            expires_at = datetime.now() + timedelta(seconds=ttl_seconds)

            cache_data = {
                'cache_key': cache_key,
                'data': data,
                'expires_at': expires_at.isoformat(),
                'created_at': datetime.now().isoformat()
            }

            with open(file_path, 'w', encoding='utf-8') as f:
                json.dump(cache_data, f, ensure_ascii=False, indent=2)

            print(f"[FileCache] Saved cache: {cache_key}")
        except Exception as e:
            print(f"[FileCache] Set error for {cache_key}: {e}")

    async def delete(self, cache_key: str):
        """删除缓存"""
        try:
            file_path = self._get_file_path(cache_key)
            file_path.unlink(missing_ok=True)
        except Exception as e:
            print(f"[FileCache] Delete error: {e}")

    async def cleanup_expired(self):
        """清理过期缓存"""
        try:
            if not CACHE_DIR.exists():
                return

            deleted = 0
            for file_path in CACHE_DIR.glob("*.json"):
                try:
                    with open(file_path, 'r', encoding='utf-8') as f:
                        cache_data = json.load(f)
                    expires_at = datetime.fromisoformat(cache_data.get('expires_at', '2000-01-01'))
                    if expires_at < datetime.now():
                        file_path.unlink()
                        deleted += 1
                except Exception:
                    pass

            if deleted > 0:
                print(f"[FileCache] Cleaned up {deleted} expired entries")
        except Exception as e:
            print(f"[FileCache] Cleanup error: {e}")


class DBCacheService:
    """
    持久化缓存服务
    优先尝试 MySQL，失败时回退到文件缓存
    """

    def __init__(self):
        self._pool = None
        self._mysql_available = None  # None = 未检测, True/False = 检测结果
        self._file_cache = FileCacheService()

    async def _try_mysql(self) -> bool:
        """尝试连接 MySQL"""
        if self._mysql_available is not None:
            return self._mysql_available

        try:
            import aiomysql
            from ..config import settings

            self._pool = await aiomysql.create_pool(
                host=settings.mysql_host,
                port=settings.mysql_port,
                user=settings.mysql_user,
                password=settings.mysql_password,
                db=settings.mysql_database,
                charset='utf8mb4',
                autocommit=True,
                minsize=1,
                maxsize=5,
                connect_timeout=5
            )

            # 创建表
            async with self._pool.acquire() as conn:
                async with conn.cursor() as cur:
                    await cur.execute("""
                        CREATE TABLE IF NOT EXISTS ai_analysis_cache (
                            id INT AUTO_INCREMENT PRIMARY KEY,
                            cache_key VARCHAR(255) UNIQUE NOT NULL,
                            data JSON NOT NULL,
                            expires_at DATETIME NOT NULL,
                            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                            INDEX idx_cache_key (cache_key),
                            INDEX idx_expires_at (expires_at)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """)

            self._mysql_available = True
            print("[DBCache] MySQL connected successfully")
            return True
        except Exception as e:
            print(f"[DBCache] MySQL not available: {e}, using file cache")
            self._mysql_available = False
            return False

    async def get(self, cache_key: str) -> Optional[Dict[str, Any]]:
        """获取缓存数据"""
        # 尝试 MySQL
        if await self._try_mysql():
            try:
                import aiomysql
                async with self._pool.acquire() as conn:
                    async with conn.cursor(aiomysql.DictCursor) as cur:
                        await cur.execute("""
                            SELECT data, expires_at FROM ai_analysis_cache
                            WHERE cache_key = %s AND expires_at > NOW()
                        """, (cache_key,))
                        row = await cur.fetchone()

                        if row:
                            data = row['data']
                            if isinstance(data, str):
                                return json.loads(data)
                            return data
                return None
            except Exception as e:
                print(f"[DBCache] MySQL get error: {e}")

        # 回退到文件缓存
        return await self._file_cache.get(cache_key)

    async def set(self, cache_key: str, data: Dict[str, Any], ttl_seconds: int = 86400):
        """设置缓存数据"""
        # 尝试 MySQL
        if await self._try_mysql():
            try:
                expires_at = datetime.now() + timedelta(seconds=ttl_seconds)
                data_json = json.dumps(data, ensure_ascii=False)

                async with self._pool.acquire() as conn:
                    async with conn.cursor() as cur:
                        await cur.execute("""
                            INSERT INTO ai_analysis_cache (cache_key, data, expires_at)
                            VALUES (%s, %s, %s)
                            ON DUPLICATE KEY UPDATE
                                data = VALUES(data),
                                expires_at = VALUES(expires_at)
                        """, (cache_key, data_json, expires_at))
                print(f"[DBCache] MySQL saved: {cache_key}")
                return
            except Exception as e:
                print(f"[DBCache] MySQL set error: {e}")

        # 回退到文件缓存
        await self._file_cache.set(cache_key, data, ttl_seconds)

    async def delete(self, cache_key: str):
        """删除缓存"""
        if await self._try_mysql():
            try:
                async with self._pool.acquire() as conn:
                    async with conn.cursor() as cur:
                        await cur.execute(
                            "DELETE FROM ai_analysis_cache WHERE cache_key = %s",
                            (cache_key,)
                        )
                return
            except Exception as e:
                print(f"[DBCache] MySQL delete error: {e}")

        await self._file_cache.delete(cache_key)

    async def cleanup_expired(self):
        """清理过期缓存"""
        if await self._try_mysql():
            try:
                async with self._pool.acquire() as conn:
                    async with conn.cursor() as cur:
                        await cur.execute(
                            "DELETE FROM ai_analysis_cache WHERE expires_at < NOW()"
                        )
                        deleted = cur.rowcount
                        if deleted > 0:
                            print(f"[DBCache] Cleaned up {deleted} expired MySQL entries")
            except Exception as e:
                print(f"[DBCache] MySQL cleanup error: {e}")

        await self._file_cache.cleanup_expired()

    async def close(self):
        """关闭连接池"""
        if self._pool:
            self._pool.close()
            await self._pool.wait_closed()
            self._pool = None


# 单例实例
db_cache = DBCacheService()
