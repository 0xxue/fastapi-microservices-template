import os
#!/usr/bin/env python3
"""
通用 API 代理服务
代理 Platform A、Platform B、Platform D API 请求，提供缓存加速

端口分配：
- 8010: Platform A 代理
- 8011: Platform B 代理
- 8012: Platform D 代理
- 8001: 统一入口（自动路由）
"""
import httpx
import time
import json
import asyncio
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from typing import Dict, Any
import hashlib

app = FastAPI(title="API Proxy Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API 配置
API_CONFIGS = {
    "platform_a": {
        "base_url": "https://gamma-api.platform_a.com",
        "clob_url": "https://clob.platform_a.com",
        "data_url": "https://data-api.platform_a.com",
        "timeout": 15.0,
        "cache_ttl": 30,
    },
    "platform_b": {
        "base_url": "https://api.platform_b.xyz",
        "proxy_url": "https://proxy.platform_b.trade:8443",
        "timeout": 15.0,
        "cache_ttl": 30,
    },
    "platform_d": {
        "base_url": "https://api.platform_d.exchange",
        "timeout": 15.0,
        "cache_ttl": 30,
    },
}

# 简单内存缓存
cache: Dict[str, Any] = {}
cache_timestamps: Dict[str, float] = {}

DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
}


def get_cache_key(platform: str, path: str, params: str) -> str:
    """生成缓存键"""
    raw = f"{platform}:{path}:{params}"
    return hashlib.md5(raw.encode()).hexdigest()


def get_cached(key: str, ttl: int) -> bytes | None:
    """获取缓存"""
    if key in cache:
        if time.time() - cache_timestamps.get(key, 0) < ttl:
            return cache[key]
        else:
            del cache[key]
            del cache_timestamps[key]
    return None


def set_cache(key: str, data: bytes):
    """设置缓存"""
    cache[key] = data
    cache_timestamps[key] = time.time()

    # 简单的缓存清理（保留最近1000个）
    if len(cache) > 1000:
        oldest_keys = sorted(cache_timestamps.keys(), key=lambda k: cache_timestamps[k])[:100]
        for k in oldest_keys:
            cache.pop(k, None)
            cache_timestamps.pop(k, None)


async def proxy_request(
    platform: str,
    url: str,
    params: dict = None,
    headers: dict = None,
    use_cache: bool = True,
) -> tuple:
    """
    代理请求
    Returns: (content, status_code, content_type, upstream_time_ms, cached)
    """
    config = API_CONFIGS.get(platform, {})
    cache_ttl = config.get("cache_ttl", 30)
    timeout = config.get("timeout", 15.0)

    # 检查缓存
    cache_key = get_cache_key(platform, url, json.dumps(params or {}, sort_keys=True))
    if use_cache:
        cached_data = get_cached(cache_key, cache_ttl)
        if cached_data:
            return cached_data, 200, "application/json", 0, True

    request_headers = {**DEFAULT_HEADERS, **(headers or {})}
    start_time = time.time()

    async with httpx.AsyncClient(timeout=timeout, verify=False) as client:
        try:
            response = await client.get(url, params=params, headers=request_headers)
            elapsed_ms = int((time.time() - start_time) * 1000)

            content = response.content

            # 只缓存成功的响应
            if response.status_code == 200 and use_cache:
                set_cache(cache_key, content)

            return content, response.status_code, response.headers.get("content-type", "application/json"), elapsed_ms, False

        except httpx.TimeoutException:
            elapsed_ms = int((time.time() - start_time) * 1000)
            return b'{"error": "timeout"}', 504, "application/json", elapsed_ms, False
        except Exception as e:
            elapsed_ms = int((time.time() - start_time) * 1000)
            return f'{{"error": "{str(e)}"}}'.encode(), 500, "application/json", elapsed_ms, False


def make_response(content: bytes, status: int, content_type: str, upstream_time: int, cached: bool) -> Response:
    """创建响应"""
    response = Response(content=content, status_code=status, media_type=content_type)
    response.headers["X-Upstream-Time"] = str(upstream_time)
    response.headers["X-Cache"] = "HIT" if cached else "MISS"
    return response


# ==================== Platform A 代理 ====================

@app.get("/poly/{path:path}")
async def proxy_platform_a(path: str, request: Request):
    """代理 Platform A API"""
    config = API_CONFIGS["platform_a"]

    # 根据路径选择目标URL
    if path.startswith("clob/"):
        base_url = config["clob_url"]
        path = path[5:]  # 移除 "clob/" 前缀
    elif path.startswith("data/"):
        base_url = config["data_url"]
        path = path[5:]  # 移除 "data/" 前缀
    else:
        base_url = config["base_url"]

    url = f"{base_url}/{path}"
    params = dict(request.query_params)

    content, status, content_type, upstream_time, cached = await proxy_request(
        "platform_a", url, params
    )
    return make_response(content, status, content_type, upstream_time, cached)


# ==================== Platform B 代理 ====================

@app.get("/platform_b/{path:path}")
async def proxy_platform_b(path: str, request: Request):
    """代理 Platform B API"""
    config = API_CONFIGS["platform_b"]

    # Platform B 使用 proxy URL
    if "api/bsc" in path or "api/v2" in path:
        base_url = config["proxy_url"]
    else:
        base_url = config["base_url"]

    url = f"{base_url}/{path}"
    params = dict(request.query_params)

    content, status, content_type, upstream_time, cached = await proxy_request(
        "platform_b", url, params
    )
    return make_response(content, status, content_type, upstream_time, cached)


# ==================== Platform D 代理 ====================

@app.get("/platform_d/{path:path}")
async def proxy_platform_d(path: str, request: Request):
    """代理 Platform D API"""
    config = API_CONFIGS["platform_d"]
    url = f"{config['base_url']}/{path}"
    params = dict(request.query_params)

    content, status, content_type, upstream_time, cached = await proxy_request(
        "platform_d", url, params
    )
    return make_response(content, status, content_type, upstream_time, cached)


# ==================== 健康检查 ====================

@app.get("/")
@app.get("/health")
async def health_check():
    """健康检查"""
    return {
        "status": "ok",
        "service": "api-proxy",
        "version": "1.0.0",
        "cache_size": len(cache),
        "platforms": list(API_CONFIGS.keys()),
    }


@app.get("/cache/stats")
async def cache_stats():
    """缓存统计"""
    return {
        "size": len(cache),
        "keys": list(cache.keys())[:20],
    }


@app.delete("/cache/clear")
async def clear_cache():
    """清空缓存"""
    cache.clear()
    cache_timestamps.clear()
    return {"status": "cleared"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
