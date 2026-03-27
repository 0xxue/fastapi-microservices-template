import os
"""
页面访问统计 API
使用 MySQL 存储统计数据
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from typing import Optional, List, Dict
from datetime import datetime, date, timedelta
import hashlib
import re
import aiomysql
import asyncio

router = APIRouter()

# ============ Bot 过滤 ============

BOT_UA_PATTERN = re.compile(
    r'bot|crawler|spider|scraper|headless|playwright|phantomjs|'
    r'semrush|ahrefs|mj12|dotbot|bytespider|petalbot|sogou|dataforseo|'
    r'zoominfobot|megaindex|blexbot|barkrowler|'
    r'censys|netcraft|masscan|zgrab|nmap|nuclei|'
    r'curl/|wget/|python-requests|Go-http-client|java/|httpx|'
    r'bxss\.me|xss\.html|sleep\(',
    re.IGNORECASE
)

# 已知合法页面路径
VALID_PAGES = {
    '/', '/markets', '/platform_d', '/leaderboard', '/smart-money',
    '/market-radar', '/nba', '/epl', '/cs2', '/lol', '/last-chance',
    '/odds-compare', '/latest-markets', '/sim-trade', '/manual-positions',
    '/platform_b-launch', '/platform_b-whale', '/wallet-analyze', '/arbitrage', '/faq',
}


def is_bot_request(request: Request) -> bool:
    """检测是否为 bot 请求"""
    ua = request.headers.get("user-agent", "")
    if not ua or ua == "-":
        return True
    if BOT_UA_PATTERN.search(ua):
        return True
    return False

# MySQL 配置 - 连接到聪明钱服务器的 MySQL
MYSQL_CONFIG = {
    'host': os.getenv('DB_HOST', 'localhost'),
    'port': 3306,
    'user': 'root',
    'password': os.getenv('DB_PASSWORD', ''),
    'db': 'predict_market',
    'charset': 'utf8mb4',
    'autocommit': True,
}

# 连接池
pool: Optional[aiomysql.Pool] = None


async def get_pool():
    """获取数据库连接池"""
    global pool
    if pool is None:
        pool = await aiomysql.create_pool(**MYSQL_CONFIG, minsize=1, maxsize=10)
    return pool


def get_user_id(request: Request, fingerprint: str = None) -> str:
    """根据请求信息生成用户 ID"""
    if fingerprint:
        return fingerprint
    ip = request.client.host if request.client else "unknown"
    ua = request.headers.get("user-agent", "unknown")
    raw = f"{ip}:{ua}"
    return hashlib.md5(raw.encode()).hexdigest()[:16]


# ============ 数据模型 ============

class DeviceInfo(BaseModel):
    browser: Optional[str] = None
    os: Optional[str] = None
    device_type: Optional[str] = None
    screen_width: Optional[int] = None
    screen_height: Optional[int] = None
    language: Optional[str] = None


class PageViewEvent(BaseModel):
    page: str
    referrer: Optional[str] = None
    fingerprint: Optional[str] = None
    session_id: Optional[str] = None
    device_info: Optional[DeviceInfo] = None


# ============ 初始化设备统计表 ============

async def init_device_stats_table():
    """初始化设备统计表"""
    try:
        db_pool = await get_pool()
        async with db_pool.acquire() as conn:
            async with conn.cursor() as cur:
                # 设备信息表
                await cur.execute("""
                    CREATE TABLE IF NOT EXISTS device_stats (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        date DATE NOT NULL,
                        category VARCHAR(20) NOT NULL,
                        value VARCHAR(50) NOT NULL,
                        count INT DEFAULT 0,
                        UNIQUE KEY idx_date_cat_val (date, category, value)
                    )
                """)
                # 会话表
                await cur.execute("""
                    CREATE TABLE IF NOT EXISTS sessions (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        session_id VARCHAR(50) NOT NULL,
                        user_fingerprint VARCHAR(50),
                        start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        page_count INT DEFAULT 1,
                        UNIQUE KEY idx_session (session_id)
                    )
                """)
        print("[Analytics] Device stats tables initialized")
    except Exception as e:
        print(f"[Analytics] Error initializing device stats table: {e}")


# ============ API 路由 ============

@router.post("/analytics/pageview")
async def record_pageview(event: PageViewEvent, request: Request):
    """记录页面访问"""
    # Bot 过滤
    if is_bot_request(request):
        return {"status": "ok"}  # 静默丢弃，不报错

    # 页面路径校验
    if event.page not in VALID_PAGES:
        return {"status": "ok"}

    try:
        user_id = get_user_id(request, event.fingerprint)
        db_pool = await get_pool()

        async with db_pool.acquire() as conn:
            async with conn.cursor() as cur:
                # 插入原始访问记录
                await cur.execute(
                    "INSERT INTO page_views (page, user_fingerprint, referrer) VALUES (%s, %s, %s)",
                    (event.page, user_id, event.referrer)
                )

                # 更新每日统计（使用 INSERT ON DUPLICATE KEY UPDATE）
                today = date.today().isoformat()

                # 更新页面访问数
                await cur.execute("""
                    INSERT INTO daily_stats (date, page, views, users)
                    VALUES (%s, %s, 1, 1)
                    ON DUPLICATE KEY UPDATE views = views + 1
                """, (today, event.page))

                # 计算独立用户数（需要查询）
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint)
                    FROM page_views
                    WHERE DATE(created_at) = %s AND page = %s
                """, (today, event.page))
                user_count = (await cur.fetchone())[0]

                await cur.execute("""
                    UPDATE daily_stats SET users = %s WHERE date = %s AND page = %s
                """, (user_count, today, event.page))

                # 记录会话
                if event.session_id:
                    await cur.execute("""
                        INSERT INTO sessions (session_id, user_fingerprint, page_count)
                        VALUES (%s, %s, 1)
                        ON DUPLICATE KEY UPDATE page_count = page_count + 1, last_activity = NOW()
                    """, (event.session_id, user_id))

                # 记录设备信息（仅首次访问时）
                if event.device_info:
                    device = event.device_info
                    stats_to_update = [
                        ('browser', device.browser),
                        ('os', device.os),
                        ('device_type', device.device_type),
                        ('screen', f"{device.screen_width}x{device.screen_height}" if device.screen_width else None),
                        ('language', device.language),
                    ]
                    for category, value in stats_to_update:
                        if value:
                            await cur.execute("""
                                INSERT INTO device_stats (date, category, value, count)
                                VALUES (%s, %s, %s, 1)
                                ON DUPLICATE KEY UPDATE count = count + 1
                            """, (today, category, value))

        return {"status": "ok"}
    except Exception as e:
        print(f"[Analytics] Error recording pageview: {e}")
        return {"status": "error", "message": str(e)}


@router.get("/analytics/summary")
async def get_analytics_summary():
    """获取统计摘要"""
    try:
        db_pool = await get_pool()
        today = date.today()
        yesterday = today - timedelta(days=1)
        week_ago = today - timedelta(days=7)

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 今日数据
                await cur.execute("""
                    SELECT COALESCE(SUM(views), 0) as views,
                           (SELECT COUNT(DISTINCT user_fingerprint) FROM page_views WHERE DATE(created_at) = %s) as users
                    FROM daily_stats WHERE date = %s
                """, (today.isoformat(), today.isoformat()))
                today_data = await cur.fetchone()
                today_views = today_data['views'] or 0
                today_users = today_data['users'] or 0

                # 昨日数据
                await cur.execute("""
                    SELECT COALESCE(SUM(views), 0) as views,
                           (SELECT COUNT(DISTINCT user_fingerprint) FROM page_views WHERE DATE(created_at) = %s) as users
                    FROM daily_stats WHERE date = %s
                """, (yesterday.isoformat(), yesterday.isoformat()))
                yesterday_data = await cur.fetchone()
                yesterday_views = yesterday_data['views'] or 0
                yesterday_users = yesterday_data['users'] or 0

                # 本周数据
                await cur.execute("""
                    SELECT COALESCE(SUM(views), 0) as views,
                           (SELECT COUNT(DISTINCT user_fingerprint) FROM page_views WHERE created_at >= %s) as users
                    FROM daily_stats WHERE date >= %s
                """, (week_ago.isoformat(), week_ago.isoformat()))
                week_data = await cur.fetchone()
                week_views = week_data['views'] or 0
                week_users = week_data['users'] or 0

                # Top 页面（本周）
                await cur.execute("""
                    SELECT page, SUM(views) as total_views
                    FROM daily_stats
                    WHERE date >= %s
                    GROUP BY page
                    ORDER BY total_views DESC
                    LIMIT 10
                """, (week_ago.isoformat(),))
                top_pages_raw = await cur.fetchall()
                top_pages = [{"page": r['page'], "views": int(r['total_views'])} for r in top_pages_raw]

                # 今日小时趋势
                await cur.execute("""
                    SELECT HOUR(created_at) as hour, COUNT(*) as views
                    FROM page_views
                    WHERE DATE(created_at) = %s
                    GROUP BY HOUR(created_at)
                """, (today.isoformat(),))
                hourly_raw = await cur.fetchall()
                hourly_map = {r['hour']: r['views'] for r in hourly_raw}
                hourly_data = [{"hour": h, "views": hourly_map.get(h, 0)} for h in range(24)]

                # 7天趋势
                await cur.execute("""
                    SELECT date, SUM(views) as views,
                           (SELECT COUNT(DISTINCT user_fingerprint) FROM page_views WHERE DATE(created_at) = daily_stats.date) as users
                    FROM daily_stats
                    WHERE date >= %s
                    GROUP BY date
                    ORDER BY date
                """, (week_ago.isoformat(),))
                daily_raw = await cur.fetchall()
                daily_map = {str(r['date']): {'views': int(r['views']), 'users': int(r['users'] or 0)} for r in daily_raw}

                daily_trend = []
                for i in range(6, -1, -1):
                    day = today - timedelta(days=i)
                    day_str = day.isoformat()
                    data = daily_map.get(day_str, {'views': 0, 'users': 0})
                    daily_trend.append({
                        "date": day_str,
                        "views": data['views'],
                        "users": data['users']
                    })

        return {
            "last_hour_views": hourly_map.get(datetime.now().hour, 0),
            "today_views": int(today_views),
            "today_users": int(today_users),
            "yesterday_views": int(yesterday_views),
            "yesterday_users": int(yesterday_users),
            "week_views": int(week_views),
            "week_users": int(week_users),
            "top_pages": top_pages,
            "hourly_trend": hourly_data,
            "daily_trend": daily_trend
        }
    except Exception as e:
        print(f"[Analytics] Error getting summary: {e}")
        return {
            "last_hour_views": 0,
            "today_views": 0,
            "today_users": 0,
            "yesterday_views": 0,
            "yesterday_users": 0,
            "week_views": 0,
            "week_users": 0,
            "top_pages": [],
            "hourly_trend": [{"hour": h, "views": 0} for h in range(24)],
            "daily_trend": []
        }


@router.get("/analytics/realtime")
async def get_realtime_stats():
    """获取实时统计"""
    try:
        db_pool = await get_pool()
        today = date.today().isoformat()
        current_hour = datetime.now().hour

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 最近1小时访问量
                await cur.execute("""
                    SELECT COUNT(*) as cnt FROM page_views
                    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
                """)
                last_hour = (await cur.fetchone())['cnt']

                # 今日总访问
                await cur.execute("""
                    SELECT COUNT(*) as cnt FROM page_views WHERE DATE(created_at) = %s
                """, (today,))
                today_views = (await cur.fetchone())['cnt']

                # 今日独立用户
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as cnt FROM page_views WHERE DATE(created_at) = %s
                """, (today,))
                today_users = (await cur.fetchone())['cnt']

                # 当前活跃用户（5分钟内）
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as cnt FROM page_views
                    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
                """)
                active_users = (await cur.fetchone())['cnt']

                # 最近访问记录
                await cur.execute("""
                    SELECT page, created_at, user_fingerprint, referrer
                    FROM page_views
                    ORDER BY created_at DESC
                    LIMIT 20
                """)
                recent = await cur.fetchall()
                recent_pageviews = [{
                    "page": r['page'],
                    "timestamp": r['created_at'].strftime('%H:%M:%S'),
                    "user_id": r['user_fingerprint'][:8] + '...' if r['user_fingerprint'] else '',
                    "referrer": r['referrer'] or ''
                } for r in recent]

        return {
            "active_users": active_users,
            "last_hour_views": last_hour,
            "today_views": today_views,
            "today_users": today_users,
            "recent_pageviews": recent_pageviews,
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        print(f"[Analytics] Error getting realtime: {e}")
        return {
            "active_users": 0,
            "last_hour_views": 0,
            "today_views": 0,
            "today_users": 0,
            "recent_pageviews": [],
            "timestamp": datetime.now().isoformat()
        }


@router.get("/analytics/pages")
async def get_page_stats(days: int = 7):
    """获取页面访问统计"""
    try:
        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute("""
                    SELECT page, SUM(views) as total_views
                    FROM daily_stats
                    WHERE date >= %s
                    GROUP BY page
                    ORDER BY total_views DESC
                """, (start_date,))
                pages = await cur.fetchall()

        return {
            "days": days,
            "pages": [{"page": r['page'], "views": int(r['total_views'])} for r in pages]
        }
    except Exception as e:
        print(f"[Analytics] Error getting pages: {e}")
        return {"days": days, "pages": []}


@router.get("/analytics/referrers")
async def get_referrer_stats(days: int = 7):
    """获取来源渠道统计"""
    try:
        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 获取来源统计
                await cur.execute("""
                    SELECT
                        CASE
                            WHEN referrer IS NULL OR referrer = '' THEN 'direct'
                            WHEN referrer LIKE '%google%' THEN 'google'
                            WHEN referrer LIKE '%bing%' THEN 'bing'
                            WHEN referrer LIKE '%baidu%' THEN 'baidu'
                            WHEN referrer LIKE '%twitter%' OR referrer LIKE '%x.com%' THEN 'twitter'
                            WHEN referrer LIKE '%facebook%' THEN 'facebook'
                            WHEN referrer LIKE '%telegram%' OR referrer LIKE '%t.me%' THEN 'telegram'
                            WHEN referrer LIKE '%reddit%' THEN 'reddit'
                            WHEN referrer LIKE '%discord%' THEN 'discord'
                            WHEN referrer LIKE '%youtube%' THEN 'youtube'
                            ELSE 'other'
                        END as source,
                        COUNT(*) as count
                    FROM page_views
                    WHERE DATE(created_at) >= %s
                    GROUP BY source
                    ORDER BY count DESC
                """, (start_date,))
                referrers = await cur.fetchall()

        # 格式化来源名称
        source_names = {
            'direct': '直接访问',
            'google': 'Google',
            'bing': 'Bing',
            'baidu': '百度',
            'twitter': 'Twitter/X',
            'facebook': 'Facebook',
            'telegram': 'Telegram',
            'reddit': 'Reddit',
            'discord': 'Discord',
            'youtube': 'YouTube',
            'other': '其他'
        }

        return {
            "days": days,
            "referrers": [
                {
                    "source": r['source'],
                    "name": source_names.get(r['source'], r['source']),
                    "count": int(r['count'])
                }
                for r in referrers
            ]
        }
    except Exception as e:
        print(f"[Analytics] Error getting referrers: {e}")
        return {"days": days, "referrers": []}


@router.get("/analytics/retention")
async def get_retention_stats():
    """获取用户留存统计（新用户 vs 回访用户）"""
    try:
        db_pool = await get_pool()
        today = date.today().isoformat()
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        week_ago = (date.today() - timedelta(days=7)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 今日新用户（首次访问在今天的用户）
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as new_users
                    FROM page_views
                    WHERE DATE(created_at) = %s
                    AND user_fingerprint NOT IN (
                        SELECT DISTINCT user_fingerprint FROM page_views WHERE DATE(created_at) < %s
                    )
                """, (today, today))
                today_new = (await cur.fetchone())['new_users'] or 0

                # 今日回访用户
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as returning_users
                    FROM page_views
                    WHERE DATE(created_at) = %s
                    AND user_fingerprint IN (
                        SELECT DISTINCT user_fingerprint FROM page_views WHERE DATE(created_at) < %s
                    )
                """, (today, today))
                today_returning = (await cur.fetchone())['returning_users'] or 0

                # 昨日数据
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as new_users
                    FROM page_views
                    WHERE DATE(created_at) = %s
                    AND user_fingerprint NOT IN (
                        SELECT DISTINCT user_fingerprint FROM page_views WHERE DATE(created_at) < %s
                    )
                """, (yesterday, yesterday))
                yesterday_new = (await cur.fetchone())['new_users'] or 0

                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as returning_users
                    FROM page_views
                    WHERE DATE(created_at) = %s
                    AND user_fingerprint IN (
                        SELECT DISTINCT user_fingerprint FROM page_views WHERE DATE(created_at) < %s
                    )
                """, (yesterday, yesterday))
                yesterday_returning = (await cur.fetchone())['returning_users'] or 0

                # 本周汇总
                await cur.execute("""
                    SELECT COUNT(DISTINCT user_fingerprint) as total_users
                    FROM page_views WHERE DATE(created_at) >= %s
                """, (week_ago,))
                week_total = (await cur.fetchone())['total_users'] or 0

        return {
            "today": {
                "new_users": today_new,
                "returning_users": today_returning,
                "total": today_new + today_returning
            },
            "yesterday": {
                "new_users": yesterday_new,
                "returning_users": yesterday_returning,
                "total": yesterday_new + yesterday_returning
            },
            "week_total_users": week_total
        }
    except Exception as e:
        print(f"[Analytics] Error getting retention: {e}")
        return {
            "today": {"new_users": 0, "returning_users": 0, "total": 0},
            "yesterday": {"new_users": 0, "returning_users": 0, "total": 0},
            "week_total_users": 0
        }


@router.get("/analytics/heatmap")
async def get_page_heatmap():
    """获取页面热力图数据（最近24小时各页面每小时访问量）"""
    try:
        db_pool = await get_pool()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 获取最近24小时各页面每小时的访问量
                await cur.execute("""
                    SELECT
                        page,
                        HOUR(created_at) as hour,
                        COUNT(*) as views
                    FROM page_views
                    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
                    GROUP BY page, HOUR(created_at)
                    ORDER BY views DESC
                """)
                data = await cur.fetchall()

                # 获取当前活跃页面（5分钟内）
                await cur.execute("""
                    SELECT page, COUNT(*) as views
                    FROM page_views
                    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
                    GROUP BY page
                    ORDER BY views DESC
                    LIMIT 10
                """)
                active_pages = await cur.fetchall()

        # 构建热力图数据
        heatmap = {}
        for row in data:
            page = row['page']
            if page not in heatmap:
                heatmap[page] = [0] * 24
            heatmap[page][row['hour']] = row['views']

        return {
            "heatmap": [
                {"page": page, "hours": hours}
                for page, hours in sorted(heatmap.items(), key=lambda x: sum(x[1]), reverse=True)[:10]
            ],
            "active_now": [
                {"page": r['page'], "views": r['views']}
                for r in active_pages
            ]
        }
    except Exception as e:
        print(f"[Analytics] Error getting heatmap: {e}")
        return {"heatmap": [], "active_now": []}


# ============ Dashboard 统计 API ============

import httpx

# 缓存 dashboard 统计数据
_dashboard_cache = {
    "data": None,
    "timestamp": None
}
DASHBOARD_CACHE_TTL = 300  # 5 分钟缓存


async def init_platform_stats_table():
    """初始化平台统计表"""
    try:
        db_pool = await get_pool()
        async with db_pool.acquire() as conn:
            async with conn.cursor() as cur:
                await cur.execute("""
                    CREATE TABLE IF NOT EXISTS platform_stats (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        platform VARCHAR(50) NOT NULL,
                        total_markets INT DEFAULT 0,
                        active_markets INT DEFAULT 0,
                        volume_24h DECIMAL(20, 2) DEFAULT 0,
                        total_volume DECIMAL(20, 2) DEFAULT 0,
                        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        UNIQUE KEY idx_platform (platform)
                    )
                """)
                # 插入初始数据
                for platform in ['platform_a', 'platform_c', 'platform_b', 'platform_d', 'total']:
                    await cur.execute("""
                        INSERT IGNORE INTO platform_stats (platform, total_markets, active_markets, volume_24h)
                        VALUES (%s, 0, 0, 0)
                    """, (platform,))
        print("[Analytics] Platform stats table initialized")
    except Exception as e:
        print(f"[Analytics] Error initializing platform stats table: {e}")


async def fetch_platform_total_markets(platform: str) -> dict:
    """分页获取平台真实市场总数"""
    total_markets = 0
    active_markets = 0
    volume_24h = 0.0

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            if platform == "platform_a":
                # Platform A: 使用 gamma API 分页
                offset = 0
                while True:
                    resp = await client.get(
                        "https://gamma-api.platform_a.com/events",
                        params={"closed": "false", "limit": 500, "offset": offset}
                    )
                    if resp.status_code != 200:
                        break
                    data = resp.json()
                    count = len(data)
                    total_markets += count
                    # 统计活跃市场和交易量
                    for event in data:
                        vol = event.get("volume24hr") or event.get("volume") or 0
                        if vol > 0:
                            active_markets += 1
                            volume_24h += float(vol)
                    if count < 500:
                        break
                    offset += 500

            elif platform == "platform_c":
                # Platform C: 使用官方 API
                cursor = None
                while True:
                    params = {"status": "open", "limit": 200}
                    if cursor:
                        params["cursor"] = cursor
                    resp = await client.get(
                        "https://api.elections.platform_c.com/trade-api/v2/markets",
                        params=params
                    )
                    if resp.status_code != 200:
                        break
                    data = resp.json()
                    markets = data.get("markets", [])
                    total_markets += len(markets)
                    for m in markets:
                        vol = m.get("volume_24h") or m.get("volume") or 0
                        if vol > 0:
                            active_markets += 1
                            volume_24h += float(vol)
                    cursor = data.get("cursor")
                    if not cursor or len(markets) < 200:
                        break

            elif platform == "platform_b":
                # Platform B: 使用代理 API（正确路径是 topic 不是 topics）
                resp = await client.get(
                    "https://proxy.platform_b.trade:8443/api/bsc/api/v2/topic",
                    params={"chainId": 56, "topicType": 2, "status": 2, "pageNumber": 1, "pageSize": 1000}
                )
                if resp.status_code == 200:
                    data = resp.json()
                    markets = data.get("result", {}).get("list", [])
                    total_markets = len(markets)
                    for m in markets:
                        vol = m.get("volume") or 0
                        if vol > 0:
                            active_markets += 1
                            volume_24h += float(vol)

            elif platform == "platform_d":
                # Platform D: 使用 /markets/active 端点
                resp = await client.get(
                    "https://api.platform_d.exchange/markets/active"
                )
                if resp.status_code == 200:
                    data = resp.json()
                    markets = data if isinstance(data, list) else data.get("markets", [])
                    total_markets = len(markets)
                    for m in markets:
                        vol = m.get("volume_24h") or m.get("volume") or m.get("volumeFormatted") or 0
                        if vol and str(vol) != '0':
                            active_markets += 1
                            try:
                                volume_24h += float(str(vol).replace(',', ''))
                            except:
                                pass

    except Exception as e:
        print(f"[Analytics] Error fetching {platform} markets: {e}")

    return {
        "platform": platform,
        "total_markets": total_markets,
        "active_markets": active_markets,
        "volume_24h": volume_24h
    }


@router.post("/analytics/update-stats")
async def update_platform_stats():
    """
    更新各平台统计数据（建议每天定时调用一次）
    分页获取各平台真实市场总数并存入数据库
    """
    try:
        # 确保表存在
        await init_platform_stats_table()

        # 并行获取各平台数据
        results = await asyncio.gather(
            fetch_platform_total_markets("platform_a"),
            fetch_platform_total_markets("platform_c"),
            fetch_platform_total_markets("platform_b"),
            fetch_platform_total_markets("platform_d"),
            return_exceptions=True
        )

        # 汇总数据
        total_all = {"total_markets": 0, "active_markets": 0, "volume_24h": 0}
        platform_results = []

        db_pool = await get_pool()
        async with db_pool.acquire() as conn:
            async with conn.cursor() as cur:
                for r in results:
                    if isinstance(r, Exception):
                        continue
                    platform_results.append(r)
                    total_all["total_markets"] += r["total_markets"]
                    total_all["active_markets"] += r["active_markets"]
                    total_all["volume_24h"] += r["volume_24h"]

                    # 更新数据库
                    await cur.execute("""
                        INSERT INTO platform_stats (platform, total_markets, active_markets, volume_24h)
                        VALUES (%s, %s, %s, %s)
                        ON DUPLICATE KEY UPDATE
                            total_markets = VALUES(total_markets),
                            active_markets = VALUES(active_markets),
                            volume_24h = VALUES(volume_24h),
                            updated_at = NOW()
                    """, (r["platform"], r["total_markets"], r["active_markets"], r["volume_24h"]))

                # 更新总计
                await cur.execute("""
                    INSERT INTO platform_stats (platform, total_markets, active_markets, volume_24h)
                    VALUES ('total', %s, %s, %s)
                    ON DUPLICATE KEY UPDATE
                        total_markets = VALUES(total_markets),
                        active_markets = VALUES(active_markets),
                        volume_24h = VALUES(volume_24h),
                        updated_at = NOW()
                """, (total_all["total_markets"], total_all["active_markets"], total_all["volume_24h"]))

        # 清除缓存
        global _dashboard_cache
        _dashboard_cache = {"data": None, "timestamp": None}

        return {
            "success": True,
            "platforms": platform_results,
            "total": total_all,
            "timestamp": datetime.now().isoformat()
        }

    except Exception as e:
        print(f"[Analytics] Error updating stats: {e}")
        import traceback
        traceback.print_exc()
        return {"success": False, "error": str(e)}


@router.get("/analytics/dashboard")
async def get_dashboard_stats():
    """
    获取 Dashboard 统计数据（从数据库读取）
    """
    global _dashboard_cache

    # 检查缓存
    now = datetime.now()
    if _dashboard_cache["data"] and _dashboard_cache["timestamp"]:
        age = (now - _dashboard_cache["timestamp"]).total_seconds()
        if age < DASHBOARD_CACHE_TTL:
            return _dashboard_cache["data"]

    try:
        # 确保表存在
        await init_platform_stats_table()

        db_pool = await get_pool()
        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 获取总计数据
                await cur.execute("""
                    SELECT total_markets, active_markets, volume_24h, updated_at
                    FROM platform_stats WHERE platform = 'total'
                """)
                total_row = await cur.fetchone()

                # 如果没有数据，返回默认值并提示需要更新
                if not total_row or total_row['total_markets'] == 0:
                    return {
                        "total_markets": 0,
                        "market_change": "+0%",
                        "volume_24h": 0,
                        "volume_change": "+0%",
                        "active_markets": 0,
                        "active_change": "+0%",
                        "arbitrage_count": 0,
                        "needs_update": True,
                        "message": "请先调用 POST /analytics/update-stats 更新统计数据",
                        "timestamp": now.isoformat()
                    }

        # 获取套利机会数量
        arbitrage_count = 0
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get("http://localhost:8001/api/v1/odds-compare/arbitrage")
                if resp.status_code == 200:
                    arb_data = resp.json()
                    arbitrage_count = len(arb_data.get("opportunities", []))
        except:
            pass

        # 获取 Dune 实时数据（24h交易量、变化率、活跃用户）
        dune_stats = None
        try:
            from ..services.dune_service import get_dashboard_dune_stats
            dune_stats = await get_dashboard_dune_stats()
        except Exception as e:
            print(f"[Analytics] Error getting dune stats: {e}")

        # 使用 Dune 数据，如果没有则使用数据库数据
        if dune_stats and dune_stats.get("volume_24h", 0) > 0:
            volume_24h = dune_stats["volume_24h"]
            volume_change = dune_stats["volume_change"]
            active_users = dune_stats["active_users"]
            volume_platforms = dune_stats.get("volume_platforms", [])
            user_platforms = dune_stats.get("user_platforms", [])
            weekly_volume = dune_stats.get("weekly_volume", 0)
            weekly_platforms = dune_stats.get("weekly_platforms", [])
        else:
            volume_24h = float(total_row['volume_24h'])
            volume_change = "+0%"
            active_users = int(total_row['active_markets'])
            volume_platforms = []
            user_platforms = []
            weekly_volume = 0
            weekly_platforms = []

        # 市场数量变化（暂用固定值，后续可优化）
        market_change = "+2.5%"
        active_change = "+3.2%"

        result = {
            "total_markets": int(total_row['total_markets']),
            "market_change": market_change,
            "volume_24h": volume_24h,
            "volume_change": volume_change,
            "volume_platforms": volume_platforms,  # 各平台交易量详情
            "weekly_volume": weekly_volume,  # 周交易量
            "weekly_platforms": weekly_platforms,  # 各平台周交易量详情
            "active_markets": int(total_row['active_markets']),
            "active_users": active_users,  # 周活跃用户
            "user_platforms": user_platforms,  # 各平台用户详情
            "active_change": active_change,
            "arbitrage_count": arbitrage_count,
            "last_updated": total_row['updated_at'].isoformat() if total_row['updated_at'] else None,
            "dune_updated": dune_stats.get("last_updated") if dune_stats else None,
            "timestamp": now.isoformat()
        }

        # 更新缓存
        _dashboard_cache = {
            "data": result,
            "timestamp": now
        }

        return result

    except Exception as e:
        print(f"[Analytics] Error getting dashboard stats: {e}")
        import traceback
        traceback.print_exc()
        return {
            "total_markets": 0,
            "market_change": "+0%",
            "volume_24h": 0,
            "volume_change": "+0%",
            "active_markets": 0,
            "active_change": "+0%",
            "arbitrage_count": 0,
            "timestamp": now.isoformat()
        }


@router.post("/analytics/update-dune")
async def update_dune_stats():
    """
    手动触发 Dune 数据更新
    - 调用 Dune API 获取最新数据
    - 存入数据库
    """
    try:
        from ..services.dune_service import update_all_dune_stats
        result = await update_all_dune_stats()
        return result
    except Exception as e:
        print(f"[Analytics] Error updating dune stats: {e}")
        import traceback
        traceback.print_exc()
        return {"success": False, "error": str(e)}


@router.get("/analytics/devices")
async def get_device_stats(days: int = 7):
    """获取设备统计数据"""
    try:
        # 确保表存在
        await init_device_stats_table()

        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 获取各分类统计
                result = {}
                for category in ['browser', 'os', 'device_type', 'screen', 'language']:
                    await cur.execute("""
                        SELECT value, SUM(count) as total
                        FROM device_stats
                        WHERE date >= %s AND category = %s
                        GROUP BY value
                        ORDER BY total DESC
                        LIMIT 10
                    """, (start_date, category))
                    rows = await cur.fetchall()
                    result[category] = [{"name": r['value'], "count": int(r['total'])} for r in rows]

        return {
            "days": days,
            "browsers": result.get('browser', []),
            "operating_systems": result.get('os', []),
            "device_types": result.get('device_type', []),
            "screen_resolutions": result.get('screen', []),
            "languages": result.get('language', []),
        }
    except Exception as e:
        print(f"[Analytics] Error getting device stats: {e}")
        return {
            "days": days,
            "browsers": [],
            "operating_systems": [],
            "device_types": [],
            "screen_resolutions": [],
            "languages": [],
        }


@router.get("/analytics/sessions")
async def get_session_stats(days: int = 7):
    """获取会话统计数据"""
    try:
        # 确保表存在
        await init_device_stats_table()

        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 总会话数
                await cur.execute("""
                    SELECT COUNT(*) as total FROM sessions WHERE DATE(start_time) >= %s
                """, (start_date,))
                total_sessions = (await cur.fetchone())['total']

                # 平均每会话页面数
                await cur.execute("""
                    SELECT AVG(page_count) as avg_pages FROM sessions WHERE DATE(start_time) >= %s
                """, (start_date,))
                avg_pages = (await cur.fetchone())['avg_pages'] or 0

                # 平均会话时长（分钟）
                await cur.execute("""
                    SELECT AVG(TIMESTAMPDIFF(SECOND, start_time, last_activity)) as avg_duration
                    FROM sessions WHERE DATE(start_time) >= %s AND last_activity > start_time
                """, (start_date,))
                avg_duration_sec = (await cur.fetchone())['avg_duration'] or 0
                avg_duration_min = avg_duration_sec / 60 if avg_duration_sec else 0

                # 跳出率（只访问1个页面的会话比例）
                await cur.execute("""
                    SELECT
                        COUNT(CASE WHEN page_count = 1 THEN 1 END) as bounced,
                        COUNT(*) as total
                    FROM sessions WHERE DATE(start_time) >= %s
                """, (start_date,))
                bounce_data = await cur.fetchone()
                bounce_rate = (bounce_data['bounced'] / bounce_data['total'] * 100) if bounce_data['total'] > 0 else 0

        return {
            "days": days,
            "total_sessions": total_sessions,
            "avg_pages_per_session": round(float(avg_pages), 2),
            "avg_session_duration_min": round(float(avg_duration_min), 2),
            "bounce_rate": round(float(bounce_rate), 1),
        }
    except Exception as e:
        print(f"[Analytics] Error getting session stats: {e}")
        return {
            "days": days,
            "total_sessions": 0,
            "avg_pages_per_session": 0,
            "avg_session_duration_min": 0,
            "bounce_rate": 0,
        }
