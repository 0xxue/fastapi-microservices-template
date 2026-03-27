import os
"""
独立的 Analytics API 服务
部署在 Smart-Money 服务器 (YOUR_SERVER_IP)
端口: 8003
"""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict
from datetime import datetime, date, timedelta
import hashlib
import re
import aiomysql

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

app = FastAPI(title="Analytics API", version="1.0.0")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MySQL 配置 - 本地连接
MYSQL_CONFIG = {
    'host': os.getenv('MYSQL_HOST', 'localhost'),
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


# ============ 初始化表 ============

async def init_tables():
    """初始化数据库表"""
    try:
        db_pool = await get_pool()
        async with db_pool.acquire() as conn:
            async with conn.cursor() as cur:
                # 页面访问表
                await cur.execute("""
                    CREATE TABLE IF NOT EXISTS page_views (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        page VARCHAR(255) NOT NULL,
                        user_fingerprint VARCHAR(50),
                        referrer TEXT,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        INDEX idx_created (created_at),
                        INDEX idx_page (page),
                        INDEX idx_user (user_fingerprint)
                    )
                """)
                # 每日统计表
                await cur.execute("""
                    CREATE TABLE IF NOT EXISTS daily_stats (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        date DATE NOT NULL,
                        page VARCHAR(255) NOT NULL,
                        views INT DEFAULT 0,
                        users INT DEFAULT 0,
                        UNIQUE KEY idx_date_page (date, page)
                    )
                """)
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
        print("[Analytics] Tables initialized")
    except Exception as e:
        print(f"[Analytics] Error initializing tables: {e}")


@app.on_event("startup")
async def startup():
    await init_tables()


# ============ API 路由 ============

@app.get("/health")
async def health():
    return {"status": "healthy", "service": "analytics-api"}


@app.post("/analytics/pageview")
async def record_pageview(event: PageViewEvent, request: Request):
    """记录页面访问"""
    # Bot 过滤
    if is_bot_request(request):
        return {"status": "ok"}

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

                # 更新每日统计
                today = date.today().isoformat()
                await cur.execute("""
                    INSERT INTO daily_stats (date, page, views, users)
                    VALUES (%s, %s, 1, 1)
                    ON DUPLICATE KEY UPDATE views = views + 1
                """, (today, event.page))

                # 计算独立用户数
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

                # 记录设备信息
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


@app.get("/analytics/summary")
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

                # Top 页面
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


@app.get("/analytics/realtime")
async def get_realtime_stats():
    """获取实时统计"""
    try:
        db_pool = await get_pool()
        today = date.today().isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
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
            "recent_pageviews": recent_pageviews,
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        print(f"[Analytics] Error getting realtime: {e}")
        return {
            "active_users": 0,
            "recent_pageviews": [],
            "timestamp": datetime.now().isoformat()
        }


@app.get("/analytics/referrers")
async def get_referrer_stats(days: int = 7):
    """获取来源渠道统计"""
    try:
        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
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


@app.get("/analytics/retention")
async def get_retention_stats():
    """获取用户留存统计"""
    try:
        db_pool = await get_pool()
        today = date.today().isoformat()
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        week_ago = (date.today() - timedelta(days=7)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                # 今日新用户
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


@app.get("/analytics/heatmap")
async def get_page_heatmap():
    """获取页面热力图数据"""
    try:
        db_pool = await get_pool()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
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

                await cur.execute("""
                    SELECT page, COUNT(*) as views
                    FROM page_views
                    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
                    GROUP BY page
                    ORDER BY views DESC
                    LIMIT 10
                """)
                active_pages = await cur.fetchall()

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


@app.get("/analytics/devices")
async def get_device_stats(days: int = 7):
    """获取设备统计数据"""
    try:
        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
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


@app.get("/analytics/sessions")
async def get_session_stats(days: int = 7):
    """获取会话统计数据"""
    try:
        db_pool = await get_pool()
        start_date = (date.today() - timedelta(days=days)).isoformat()

        async with db_pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute("""
                    SELECT COUNT(*) as total FROM sessions WHERE DATE(start_time) >= %s
                """, (start_date,))
                total_sessions = (await cur.fetchone())['total']

                await cur.execute("""
                    SELECT AVG(page_count) as avg_pages FROM sessions WHERE DATE(start_time) >= %s
                """, (start_date,))
                avg_pages = (await cur.fetchone())['avg_pages'] or 0

                await cur.execute("""
                    SELECT AVG(TIMESTAMPDIFF(SECOND, start_time, last_activity)) as avg_duration
                    FROM sessions WHERE DATE(start_time) >= %s AND last_activity > start_time
                """, (start_date,))
                avg_duration_sec = (await cur.fetchone())['avg_duration'] or 0
                avg_duration_min = avg_duration_sec / 60 if avg_duration_sec else 0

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


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8003)
