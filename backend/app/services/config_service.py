"""
配置服务 - 从数据库读取平台、分类等配置
"""
from typing import List, Dict, Any, Optional
from sqlalchemy import text
from database.connection import async_session_maker


class ConfigService:
    """配置数据服务"""

    async def get_platforms(self) -> List[Dict[str, Any]]:
        """获取所有活跃平台"""
        async with async_session_maker() as session:
            result = await session.execute(
                text("SELECT * FROM v_active_platforms ORDER BY sort_order")
            )
            rows = result.fetchall()
            return [
                {
                    "id": row.id,
                    "name": row.name,
                    "adapter_class": row.adapter_class,
                    "api_base_url": row.api_base_url,
                    "website_url": row.website_url,
                    "config": row.config,
                    "sort_order": row.sort_order
                }
                for row in rows
            ]

    async def get_platform(self, platform_id: str) -> Optional[Dict[str, Any]]:
        """获取单个平台配置"""
        async with async_session_maker() as session:
            result = await session.execute(
                text("SELECT * FROM platforms WHERE id = :id AND is_active = 1"),
                {"id": platform_id}
            )
            row = result.fetchone()
            if row:
                return {
                    "id": row.id,
                    "name": row.name,
                    "adapter_class": row.adapter_class,
                    "api_base_url": row.api_base_url,
                    "website_url": row.website_url,
                    "config": row.config
                }
            return None

    async def get_categories(self) -> List[Dict[str, Any]]:
        """获取所有活跃分类"""
        async with async_session_maker() as session:
            result = await session.execute(
                text("SELECT * FROM v_active_categories")
            )
            rows = result.fetchall()
            return [
                {
                    "id": row.id,
                    "name": row.name,
                    "name_zh": row.name_zh,
                    "color": row.color,
                    "icon": row.icon
                }
                for row in rows
            ]

    async def get_category_keywords(self) -> Dict[str, List[str]]:
        """获取分类关键词映射"""
        async with async_session_maker() as session:
            result = await session.execute(
                text("SELECT category_id, keyword, weight FROM category_keywords ORDER BY weight DESC")
            )
            rows = result.fetchall()

            keywords = {}
            for row in rows:
                if row.category_id not in keywords:
                    keywords[row.category_id] = []
                keywords[row.category_id].append(row.keyword)
            return keywords

    async def get_tags_by_platform(self, platform_id: str) -> List[Dict[str, Any]]:
        """获取平台的所有标签"""
        async with async_session_maker() as session:
            result = await session.execute(
                text("""
                    SELECT t.*, c.name as category_name
                    FROM tags t
                    LEFT JOIN categories c ON t.category_id = c.id
                    WHERE t.platform_id = :platform_id
                    ORDER BY t.is_featured DESC, t.sort_order DESC
                """),
                {"platform_id": platform_id}
            )
            rows = result.fetchall()
            return [
                {
                    "id": row.id,
                    "slug": row.slug,
                    "label": row.label,
                    "category_id": row.category_id,
                    "category_name": row.category_name,
                    "is_featured": row.is_featured
                }
                for row in rows
            ]

    async def get_featured_tags(self, platform_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """获取热门标签"""
        async with async_session_maker() as session:
            if platform_id:
                result = await session.execute(
                    text("""
                        SELECT * FROM v_featured_tags
                        WHERE platform_id = :platform_id
                        ORDER BY sort_order DESC
                    """),
                    {"platform_id": platform_id}
                )
            else:
                result = await session.execute(
                    text("SELECT * FROM v_featured_tags ORDER BY sort_order DESC")
                )
            rows = result.fetchall()
            return [
                {
                    "id": row.id,
                    "slug": row.slug,
                    "label": row.label,
                    "platform_id": row.platform_id,
                    "platform_name": row.platform_name,
                    "category_id": row.category_id,
                    "category_name": row.category_name
                }
                for row in rows
            ]


# 单例实例
config_service = ConfigService()
