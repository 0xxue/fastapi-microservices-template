"""
Platform A 平台适配器
"""
import httpx
import time
from typing import Optional, List, Dict, Any
from app.config import get_settings
from app.services.cache_service import cache_service

settings = get_settings()

# ==================== 缓存配置 ====================
# 缓存键前缀
CACHE_PREFIX = "poly:"

# 缓存时间（秒）
CACHE_TTL_BUILD_ID = 3600  # build_id: 1小时
CACHE_TTL_SLUG_MAP = 86400 * 7  # slug映射: 7天（几乎永久）
CACHE_TTL_MARKET_DETAIL = 300  # 市场详情: 5分钟
CACHE_TTL_PRICE_HISTORY = 120  # 价格历史: 2分钟
CACHE_TTL_ORDERBOOK = 15  # 订单簿: 15秒
CACHE_TTL_TRADES = 30  # 交易记录: 30秒
CACHE_TTL_HOLDERS = 300  # 持仓者: 5分钟


def _cache_key(key_type: str, *args) -> str:
    """生成缓存键"""
    return f"{CACHE_PREFIX}{key_type}:" + ":".join(str(a) for a in args)


# 内存缓存 build_id（进程级别，避免频繁访问 Redis）
_build_id_cache = {"value": None, "expires": 0}


async def _get_cached_build_id(client: httpx.AsyncClient) -> Optional[str]:
    """
    获取缓存的 Platform A build_id

    优先级: 内存缓存 -> Redis 缓存 -> 实时获取
    """
    import re

    # 1. 检查内存缓存
    if _build_id_cache["value"] and time.time() < _build_id_cache["expires"]:
        return _build_id_cache["value"]

    # 2. 检查 Redis 缓存
    cache_key = _cache_key("build_id")
    cached = cache_service.get(cache_key)
    if cached:
        # 更新内存缓存
        _build_id_cache["value"] = cached
        _build_id_cache["expires"] = time.time() + 300  # 内存缓存 5 分钟
        print(f"[Cache] build_id from Redis: {cached[:20]}...")
        return cached

    # 3. 实时获取
    try:
        print("[Cache] Fetching build_id from platform_a.com...")
        start = time.time()
        main_page = await client.get("https://platform_a.com/")
        main_page.raise_for_status()

        build_id_match = re.search(r'"buildId":"([^"]+)"', main_page.text)
        if build_id_match:
            build_id = build_id_match.group(1)
            elapsed = time.time() - start
            print(f"[Cache] Got build_id in {elapsed:.2f}s: {build_id[:20]}...")

            # 保存到 Redis 缓存
            cache_service.set(cache_key, build_id, CACHE_TTL_BUILD_ID)

            # 保存到内存缓存
            _build_id_cache["value"] = build_id
            _build_id_cache["expires"] = time.time() + 300

            return build_id
    except Exception as e:
        print(f"[Cache] Failed to get build_id: {e}")

    return None


def _get_cached_slug_mapping(input_slug: str) -> Optional[Dict[str, str]]:
    """
    获取缓存的 slug 映射

    返回: {"market_slug": "xxx", "event_slug": "xxx"} 或 None
    """
    cache_key = _cache_key("slug_map", input_slug)
    return cache_service.get(cache_key)


def _set_cached_slug_mapping(input_slug: str, market_slug: str, event_slug: str):
    """保存 slug 映射到缓存"""
    cache_key = _cache_key("slug_map", input_slug)
    cache_service.set(cache_key, {
        "market_slug": market_slug,
        "event_slug": event_slug
    }, CACHE_TTL_SLUG_MAP)
    print(f"[Cache] Saved slug mapping: {input_slug} -> event:{event_slug}")


# 全局共享的 HTTP 客户端（带连接池和限制）
# 这解决了每次请求都创建新连接导致代理连接饱和的问题
_shared_client: Optional[httpx.AsyncClient] = None


def get_shared_client() -> httpx.AsyncClient:
    """获取共享的 HTTP 客户端"""
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        # 配置连接池限制，防止代理连接饱和
        limits = httpx.Limits(
            max_keepalive_connections=20,  # 最多保持 20 个空闲连接
            max_connections=50,  # 最多 50 个并发连接
            keepalive_expiry=30.0  # 30 秒后关闭空闲连接
        )
        _shared_client = httpx.AsyncClient(
            trust_env=True,  # 使用系统代理
            timeout=httpx.Timeout(30.0, connect=15.0, pool=10.0),  # 总超时 30 秒，连接超时 15 秒，连接池超时 10 秒
            limits=limits,
            http2=False  # 禁用 HTTP/2 避免代理兼容问题
        )
    return _shared_client


async def close_shared_client():
    """关闭共享客户端（在应用关闭时调用）"""
    global _shared_client
    if _shared_client is not None and not _shared_client.is_closed:
        await _shared_client.aclose()
        _shared_client = None


class Platform AAdapter:
    """Platform A API 适配器"""

    # Required class attributes for adapter registry
    platform_id: str = "platform_a"
    platform_name: str = "Platform A"

    def __init__(self):
        self.gamma_url = settings.platform_a_gamma_url
        self.clob_url = settings.platform_a_clob_url

    def _get_client(self) -> httpx.AsyncClient:
        """获取共享 HTTP 客户端"""
        return get_shared_client()

    async def get_markets(
        self,
        limit: int = 20,
        offset: int = 0,
        order_by: str = "volume24hr",
        search: str = None,
        tag_slug: str = None,
        include_all_event_markets: bool = False,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        获取市场列表

        order_by options: volume24hr, liquidity, volume, startDate
        include_all_event_markets: If True, returns ALL markets from matching events (useful for compare)
        """
        client = self._get_client()
        locale = kwargs.get("locale")

        # If search is provided, use the public-search endpoint
        # Note: public-search does NOT support locale parameter
        if search:
            return await self._search_markets_public(client, search, limit, include_all_event_markets)

        # If tag_slug is provided, use events endpoint (it supports tag filtering)
        if tag_slug:
            return await self._get_markets_by_tag(client, tag_slug, limit, offset, order_by, locale=locale)

        # For volume sorting, use events endpoint (markets endpoint has string-based sorting bug)
        # Events endpoint has correct numeric volume sorting
        if order_by == "volume":
            return await self._get_markets_from_events(client, limit, offset, order_by, locale=locale)

        # Otherwise use Gamma API markets endpoint for general listing
        params = {
            "limit": limit,
            "offset": offset,
            "closed": False,
            "order": order_by,
            "ascending": False
        }
        if locale:
            params["locale"] = locale

        response = await client.get(
            f"{self.gamma_url}/markets",
            params=params
        )
        response.raise_for_status()
        markets = response.json()

        # Set end_date_iso before normalization
        for market in markets:
            if "end_date_iso" not in market:
                market["end_date_iso"] = market.get("endDate")

        # 标准化数据格式
        return [self._normalize_market(m) for m in markets]

    async def _get_markets_from_events(
        self,
        client: httpx.AsyncClient,
        limit: int = 20,
        offset: int = 0,
        order_by: str = "volume",
        locale: str = None
    ) -> List[Dict[str, Any]]:
        """
        从 events 端点获取市场列表
        Events 端点的 volume 排序是正确的（数字排序），而 markets 端点是字符串排序
        """
        params = {
            "limit": limit + offset + 20,  # Get extra to account for offset
            "offset": 0,
            "closed": False,
            "order": order_by,
            "ascending": False
        }
        if locale:
            params["locale"] = locale

        response = await client.get(
            f"{self.gamma_url}/events",
            params=params
        )
        response.raise_for_status()
        events = response.json()

        # Extract best market from each event (highest volume, or active with price data)
        markets = []
        for event in events:
            event_markets = event.get("markets", [])
            if event_markets:
                # Find the best market: active with highest volume
                best_market = None
                best_volume = -1

                for m in event_markets:
                    # Prefer active, unclosed markets with volume
                    is_active = m.get("active", True)
                    is_closed = m.get("closed", False)
                    vol = float(m.get("volume", 0) or 0)

                    if is_active and not is_closed and vol > best_volume:
                        best_market = m
                        best_volume = vol

                # If no active market found, take first one
                if best_market is None:
                    best_market = event_markets[0]

                market = best_market
                # Add event info for proper URL and data
                market["events"] = [event]
                # IMPORTANT: Always use event-level volume for sorting
                # Event volume represents total volume across all sub-markets
                # This ensures consistent sorting with Platform A's official site
                market["volume24hr"] = event.get("volume24hr", 0)
                market["volume"] = event.get("volume", 0)
                market["liquidity"] = event.get("liquidity", 0)
                # Copy end date
                if "end_date_iso" not in market:
                    market["end_date_iso"] = market.get("endDate") or event.get("endDate")

                try:
                    normalized = self._normalize_market(market)
                    markets.append(normalized)
                except Exception as e:
                    print(f"Failed to normalize market: {e}")
                    continue

        # Apply offset and limit
        return markets[offset:offset + limit]

    async def _get_markets_by_tag(
        self,
        client: httpx.AsyncClient,
        tag_slug: str,
        limit: int = 20,
        offset: int = 0,
        order_by: str = "volume24hr",
        locale: str = None
    ) -> List[Dict[str, Any]]:
        """
        通过标签筛选市场 - 使用 events 端点
        """
        params = {
            "limit": limit + 50,  # Get extra to account for offset and multi-market events
            "offset": 0,
            "closed": False,
            "order": order_by,
            "ascending": False,
            "tag_slug": tag_slug
        }
        if locale:
            params["locale"] = locale

        response = await client.get(
            f"{self.gamma_url}/events",
            params=params
        )
        response.raise_for_status()
        events = response.json()

        # Extract best market from each event (highest volume, or active with price data)
        markets = []
        for event in events:
            event_markets = event.get("markets", [])
            if event_markets:
                # Find the best market: active with highest volume
                best_market = None
                best_volume = -1

                for m in event_markets:
                    is_active = m.get("active", True)
                    is_closed = m.get("closed", False)
                    vol = float(m.get("volume", 0) or 0)

                    if is_active and not is_closed and vol > best_volume:
                        best_market = m
                        best_volume = vol

                # If no active market found, take first one
                if best_market is None:
                    best_market = event_markets[0]

                market = best_market
                # Add event info for proper URL and data
                market["events"] = [event]
                # Copy volume data from event if not in market
                if "volume24hr" not in market:
                    market["volume24hr"] = event.get("volume24hr", 0)
                if "volume" not in market:
                    market["volume"] = event.get("volume", 0)
                if "liquidity" not in market:
                    market["liquidity"] = event.get("liquidity", 0)
                # Copy end date from event or market if not already set
                if "end_date_iso" not in market:
                    # Try to get from market's endDate first, then from event's endDate
                    market["end_date_iso"] = market.get("endDate") or event.get("endDate")

                try:
                    normalized = self._normalize_market(market)
                    markets.append(normalized)
                except Exception as e:
                    print(f"Failed to normalize market: {e}")
                    continue

        # Apply offset and limit
        return markets[offset:offset + limit]

    async def _search_markets_public(self, client: httpx.AsyncClient, query: str, limit: int = 20, include_all_event_markets: bool = False) -> List[Dict[str, Any]]:
        """
        使用 public-search 端点搜索市场

        Args:
            include_all_event_markets: If True, includes ALL markets from matching events (useful for compare)
        """
        try:
            response = await client.get(
                f"{self.gamma_url}/public-search",
                params={
                    "q": query,
                    "limit_per_type": limit
                }
            )
            response.raise_for_status()
            results = response.json()

            # Extract markets from events
            events = results.get("events", [])
            markets = []

            for event_idx, event in enumerate(events):
                # Each event may have multiple markets
                event_markets = event.get("markets", [])
                if event_markets:
                    # If include_all_event_markets=True, take ALL markets from ONLY the first event
                    # This prevents mixing markets from different events (e.g., main "2026 FIFA World Cup Winner" vs UEFA Group markets)
                    if include_all_event_markets and event_idx == 0:
                        markets_to_add = event_markets
                    elif include_all_event_markets and event_idx > 0:
                        # For subsequent events when include_all_event_markets=True, only take the first market
                        markets_to_add = [event_markets[0]]
                    else:
                        # Normal mode: just take the first market from each event
                        markets_to_add = [event_markets[0]]

                    for market in markets_to_add:
                        # Add event info to market for proper URL generation
                        market["events"] = [event]
                        # Copy volume data from event to market (since public-search has it at event level)
                        if "volume24hr" not in market and "volume24hr" in event:
                            market["volume24hr"] = event.get("volume24hr", 0)
                        if "volume" not in market and "volume" in event:
                            market["volume"] = event.get("volume", 0)
                        if "liquidity" not in market and "liquidity" in event:
                            market["liquidity"] = event.get("liquidity", 0)
                        # Set end_date_iso before normalization
                        if "end_date_iso" not in market:
                            market["end_date_iso"] = market.get("endDate") or event.get("endDate")
                        try:
                            normalized = self._normalize_market(market)
                            markets.append(normalized)
                        except Exception as e:
                            import traceback
                            print(f"Failed to normalize market: {e}")
                            traceback.print_exc()
                            continue

                if not include_all_event_markets and len(markets) >= limit:
                    break

            print(f"Public search returned {len(markets)} markets for query '{query}'")
            return markets[:limit] if not include_all_event_markets else markets

        except Exception as e:
            import traceback
            print(f"Failed to search via public-search: {e}")
            traceback.print_exc()
            # Fallback to gamma text search
            return await self._search_markets_gamma(client, query, limit)

    async def _search_markets_nextjs(self, client: httpx.AsyncClient, query: str, limit: int = 20) -> List[Dict[str, Any]]:
        """
        使用 Next.js 搜索端点获取更准确的搜索结果
        """
        try:
            # First get the build ID from the main page
            main_page = await client.get("https://platform_a.com/")
            main_page.raise_for_status()

            # Extract build ID from page content
            import re
            build_id_match = re.search(r'"buildId":"([^"]+)"', main_page.text)
            if not build_id_match:
                # Fallback to Gamma API if can't get build ID
                return await self._search_markets_gamma(client, query, limit)

            build_id = build_id_match.group(1)

            # Use Next.js search endpoint
            response = await client.get(
                f"https://platform_a.com/_next/data/{build_id}/search.json",
                params={"_q": query},
                headers={
                    "accept": "*/*",
                    "x-nextjs-data": "1"
                }
            )
            response.raise_for_status()
            data = response.json()

            # Extract results from Next.js response
            results = []
            try:
                queries = data.get("pageProps", {}).get("dehydratedState", {}).get("queries", [])
                for q in queries:
                    state_data = q.get("state", {}).get("data", {})
                    # Handle both dict and list formats
                    pages = state_data.get("pages", []) if isinstance(state_data, dict) else []
                    for page in pages:
                        page_results = page.get("results", []) if isinstance(page, dict) else []
                        for result in page_results:
                            if not isinstance(result, dict):
                                continue
                            # Get the first market from the event
                            markets = result.get("markets", [])
                            if markets and len(markets) > 0:
                                market = markets[0]
                                results.append(self._normalize_market(market))

                            if len(results) >= limit:
                                break
                        if len(results) >= limit:
                            break
                    if len(results) >= limit:
                        break
            except Exception as e:
                print(f"Error parsing Next.js search response: {e}")
                import traceback
                traceback.print_exc()

            return results[:limit]

        except Exception as e:
            print(f"Failed to search via Next.js, falling back to Gamma: {e}")
            return await self._search_markets_gamma(client, query, limit)

    async def _search_markets_gamma(self, client: httpx.AsyncClient, query: str, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Fallback to Gamma API for search
        """
        response = await client.get(
            f"{self.gamma_url}/markets",
            params={
                "limit": limit,
                "closed": False,
                "text_search": query
            }
        )
        response.raise_for_status()
        markets = response.json()
        return [self._normalize_market(m) for m in markets]

    async def get_tags(self) -> List[Dict[str, Any]]:
        """
        获取平台标签列表
        """
        client = self._get_client()
        response = await client.get(f"{self.gamma_url}/tags")
        response.raise_for_status()
        tags = response.json()

        # Normalize tags
        return [
            {
                "id": tag.get("id"),
                "slug": tag.get("slug", ""),
                "label": tag.get("label", tag.get("slug", "")).title(),
                "platform_id": self.platform_id,
                "platform_name": self.platform_name
            }
            for tag in tags
        ]

    async def _get_top_level_tags(self, client: httpx.AsyncClient) -> List[Dict[str, Any]]:
        """
        从 Platform A 获取顶级标签
        优先尝试从 Next.js 数据端点获取，失败则返回预定义标签
        """
        import re

        try:
            # Try to get from Platform A's Next.js data
            main_page = await client.get("https://platform_a.com/", timeout=10.0)
            main_page.raise_for_status()

            # Extract build ID
            build_id_match = re.search(r'"buildId":"([^"]+)"', main_page.text)
            if build_id_match:
                build_id = build_id_match.group(1)

                # Fetch the home page data which contains filtered tags
                response = await client.get(
                    f"https://platform_a.com/_next/data/{build_id}/index.json",
                    headers={
                        "accept": "*/*",
                        "x-nextjs-data": "1"
                    },
                    timeout=10.0
                )
                response.raise_for_status()
                data = response.json()

                # Extract tags from dehydrated state
                queries = data.get("pageProps", {}).get("dehydratedState", {}).get("queries", [])
                for query in queries:
                    query_key = query.get("queryKey", [])
                    # Look for the filteredTags query with parent 100221
                    if len(query_key) >= 3 and "/api/tags" in str(query_key[0]) and "100221" in str(query_key):
                        tags_data = query.get("state", {}).get("data", [])
                        if tags_data:
                            top_level_tags = []
                            for tag in tags_data:
                                slug = tag.get("slug", "")
                                if slug and slug != "all":  # Skip "All" tag
                                    top_level_tags.append({
                                        "id": tag.get("id") or slug,  # Use slug as fallback for id
                                        "slug": slug,
                                        "label": tag.get("label", slug).title(),
                                        "platform_id": self.platform_id,
                                        "platform_name": self.platform_name
                                    })
                            if top_level_tags:
                                print(f"Fetched {len(top_level_tags)} top-level tags from Platform A")
                                return top_level_tags

        except Exception as e:
            print(f"Failed to fetch top-level tags from Platform A: {e}")

        # Fallback: Return predefined tags with slugs
        # These are the main navigation categories from Platform A
        # The labels are fetched from the actual API data
        print("Using fallback top-level tags")
        fallback_tags = [
            {"id": "2", "slug": "politics", "label": "Politics"},
            {"id": "1", "slug": "sports", "label": "Sports"},
            {"id": "21", "slug": "crypto", "label": "Crypto"},
            {"id": "120", "slug": "finance", "label": "Finance"},
            {"id": "100265", "slug": "geopolitics", "label": "Geopolitics"},
            {"id": "1401", "slug": "tech", "label": "Tech"},
            {"id": "596", "slug": "pop-culture", "label": "Culture"},
            {"id": "100328", "slug": "economy", "label": "Economy"},
            {"id": "1013", "slug": "earnings", "label": "Earnings"},
            {"id": "101970", "slug": "world", "label": "World"},
            {"id": "144", "slug": "elections", "label": "Elections"},
            {"id": "100343", "slug": "mention-markets", "label": "Mentions"},
        ]

        return [
            {**tag, "platform_id": self.platform_id, "platform_name": self.platform_name}
            for tag in fallback_tags
        ]

    async def get_hierarchical_tags(self) -> Dict[str, Any]:
        """
        获取分层标签结构
        Returns top-level tags and their related sub-tags derived from event data
        """
        import asyncio

        client = self._get_client()

        # Get top-level tags dynamically from Platform A API
        top_level_tags = await self._get_top_level_tags(client)

        # Build hierarchical structure
        result = {
            "top_level": top_level_tags,
            "sub_tags": {}
        }

        # Get all tags for label mapping (used in sub-tag lookup)
        response = await client.get(f"{self.gamma_url}/tags")
        response.raise_for_status()
        all_tags = response.json()
        tag_map = {tag.get("slug", ""): tag for tag in all_tags}

        # Get top-level slugs for filtering
        top_level_slugs = {tag.get("slug") for tag in top_level_tags}

        # Get sub-tags for each top-level tag in parallel
        async def fetch_sub_tags(slug):
            try:
                return slug, await self._get_related_tags(client, slug, tag_map, top_level_slugs)
            except Exception as e:
                print(f"Failed to get sub-tags for {slug}: {e}")
                return slug, []

        # Fetch all sub-tags in parallel
        tasks = [fetch_sub_tags(tag.get("slug")) for tag in top_level_tags]
        sub_tag_results = await asyncio.gather(*tasks)

        # Build sub_tags dict from results
        for slug, sub_tags in sub_tag_results:
            result["sub_tags"][slug] = sub_tags

        return result

    async def _get_related_tags(
        self,
        client: httpx.AsyncClient,
        parent_slug: str,
        tag_map: Dict[str, Any],
        top_level_slugs: set = None,
        limit: int = 50
    ) -> List[Dict[str, Any]]:
        """
        获取与父级标签相关的子标签
        通过查询带有该标签的events，收集其他共同出现的标签
        """
        if top_level_slugs is None:
            top_level_slugs = set()

        try:
            # Query events with this tag
            response = await client.get(
                f"{self.gamma_url}/events",
                params={
                    "tag_slug": parent_slug,
                    "limit": limit,
                    "closed": False
                }
            )
            response.raise_for_status()
            events = response.json()

            # Collect all tags from these events
            tag_counts = {}
            for event in events:
                event_tags = event.get("tags", [])
                for tag in event_tags:
                    tag_slug = tag.get("slug", "")
                    # Skip the parent tag itself and top-level tags
                    if tag_slug and tag_slug != parent_slug and tag_slug not in top_level_slugs:
                        if tag_slug not in tag_counts:
                            tag_counts[tag_slug] = {
                                "count": 0,
                                "tag": tag
                            }
                        tag_counts[tag_slug]["count"] += 1

            # Sort by frequency and return top tags
            sorted_tags = sorted(
                tag_counts.items(),
                key=lambda x: x[1]["count"],
                reverse=True
            )[:20]  # Limit to top 20 sub-tags

            return [
                {
                    "id": item[1]["tag"].get("id"),
                    "slug": item[0],
                    "label": item[1]["tag"].get("label", item[0]).title(),
                    "platform_id": self.platform_id,
                    "platform_name": self.platform_name,
                    "count": item[1]["count"]
                }
                for item in sorted_tags
            ]

        except Exception as e:
            print(f"Error getting related tags for {parent_slug}: {e}")
            return []

    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取单个市场详情

        参数:
        - market_id: 可以是市场 condition_id 或 slug
        """
        client = self._get_client()
        try:
            # 使用 _embed=events 获取完整数据（包含 events 数组）
            response = await client.get(
                f"{self.gamma_url}/markets",
                params={"id": market_id, "_embed": "events"}
            )
            if response.status_code == 200:
                markets = response.json()
                if markets and len(markets) > 0:
                    return self._normalize_market(markets[0])

            # 如果用 id 失败，尝试用 slug 搜索
            search_response = await client.get(
                f"{self.gamma_url}/markets",
                params={"slug": market_id, "_embed": "events"}
            )
            if search_response.status_code == 200:
                markets = search_response.json()
                if markets and len(markets) > 0:
                    return self._normalize_market(markets[0])

            return None
        except httpx.HTTPStatusError as e:
            if e.response.status_code in (404, 422):
                return None
            raise

    async def get_price(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取市场价格 (订单簿)
        """
        # 首先获取market的token_id
        market = await self.get_market_detail(market_id)
        if not market or not market.get("token_id"):
            return None

        token_id = market["token_id"]

        client = self._get_client()
        try:
            response = await client.get(
                f"{self.clob_url}/book",
                params={"token_id": token_id}
            )
            response.raise_for_status()
            book = response.json()

            bids = book.get("bids", [])
            asks = book.get("asks", [])

            result = {
                "token_id": token_id,
                "best_bid": None,
                "best_ask": None,
                "spread": None,
                "bid_depth": len(bids),
                "ask_depth": len(asks)
            }

            if bids:
                result["best_bid"] = float(bids[0]["price"])
            if asks:
                result["best_ask"] = float(asks[0]["price"])
            if result["best_bid"] and result["best_ask"]:
                result["spread"] = result["best_ask"] - result["best_bid"]

            return result

        except Exception:
            return None

    async def search_markets(self, query: str, limit: int = 10) -> List[Dict[str, Any]]:
        """
        搜索市场
        """
        client = self._get_client()
        response = await client.get(
            f"{self.gamma_url}/public-search",
            params={
                "q": query,
                "limit_per_type": limit
            }
        )
        response.raise_for_status()
        results = response.json()

        events = results.get("events", [])
        return [self._normalize_event(e) for e in events]

    def _normalize_market(self, market: Dict[str, Any]) -> Dict[str, Any]:
        """
        标准化市场数据格式
        """
        tokens = market.get("tokens", [])
        token_id = tokens[0].get("token_id") if tokens else None

        # Build correct Platform A URL
        # API uses camelCase: conditionId, not condition_id
        condition_id = market.get("conditionId", "") or market.get("condition_id", "")

        # Use slug as unique ID if id/conditionId are not available (for event markets from public-search)
        market_id = market.get("id") or condition_id or market.get("slug", "")

        # Use event slug for URL, not market slug
        # Markets belong to events, and the URL uses the event's slug
        events = market.get("events", [])
        event_title = ""
        if events and len(events) > 0:
            event_slug = events[0].get("slug", "")
            event_title = events[0].get("title", "")
        else:
            # Fallback to market slug if no event
            event_slug = market.get("slug", "")

        # Platform A URL format - use event slug
        url = f"https://platform_a.com/event/{event_slug}"

        # Parse clob_token_ids from JSON string or list
        clob_token_ids_raw = market.get("clobTokenIds", [])
        if isinstance(clob_token_ids_raw, str):
            try:
                import json
                clob_token_ids = json.loads(clob_token_ids_raw)
            except:
                clob_token_ids = []
        else:
            clob_token_ids = clob_token_ids_raw or []

        # Get event_id from events array
        event_id = None
        if events and len(events) > 0:
            event_id = str(events[0].get("id", ""))

        return {
            "id": market_id,
            "slug": market.get("slug", ""),
            "event_slug": event_slug,
            "platform": "platform_a",
            "title": market.get("question", ""),
            "description": market.get("description", ""),
            "category": self._detect_category(market),
            "image_url": market.get("image"),
            "end_date": market.get("end_date_iso") or market.get("endDate"),
            "liquidity": float(market.get("liquidity") or market.get("liquidityNum") or 0),
            "volume_24h": float(market.get("volume24hr") or 0),
            "total_volume": float(market.get("volume") or market.get("volumeNum") or 0),
            "token_id": token_id,
            "outcomes": self._parse_outcomes(market),
            "url": url,
            "condition_id": condition_id,
            "event_title": event_title,
            "group_item_title": market.get("groupItemTitle", ""),  # e.g., "Spain", "England" for multi-outcome events
            "closed": market.get("closed", False),  # Whether this market is closed (settled/resolved)
            "active": market.get("active", True),  # Whether this market is active
            # 新增字段，用于获取订单簿和价格历史
            "clob_token_ids": clob_token_ids,
            "event_id": event_id,
            # 订单簿价格
            "best_bid": float(market.get("bestBid")) if market.get("bestBid") is not None else None,
            "best_ask": float(market.get("bestAsk")) if market.get("bestAsk") is not None else None,
            "spread": float(market.get("spread")) if market.get("spread") is not None else None,
            "last_trade_price": float(market.get("lastTradePrice")) if market.get("lastTradePrice") is not None else None,
        }

    def _normalize_event(self, event: Dict[str, Any]) -> Dict[str, Any]:
        """
        标准化搜索结果
        """
        return {
            "id": event.get("id"),
            "platform": "platform_a",
            "title": event.get("title", ""),
            "slug": event.get("slug", ""),
            "url": f"https://platform_a.com/event/{event.get('slug', '')}"
        }

    def _detect_category(self, market: Dict[str, Any]) -> str:
        """
        根据市场内容检测分类
        """
        title = market.get("question", "").lower()
        description = market.get("description", "").lower()
        slug = market.get("slug", "").lower()

        # Combine all text for better matching
        text = f"{title} {description} {slug}"

        # Crypto keywords
        crypto_keywords = ["bitcoin", "btc", "eth", "ethereum", "crypto", "token", "solana", "doge", "xrp", "coin", "defi", "nft"]
        if any(k in text for k in crypto_keywords):
            return "crypto"

        # Sports keywords
        sports_keywords = ["nfl", "nba", "mlb", "nhl", "soccer", "football", "basketball", "baseball",
                         "super bowl", "championship", "playoffs", "win", "game", "match", "team",
                         "dolphins", "chiefs", "lakers", "yankees", "messi", "ronaldo"]
        if any(k in text for k in sports_keywords):
            return "sports"

        # Politics keywords
        politics_keywords = ["trump", "biden", "election", "president", "congress", "senate", "democrat",
                           "republican", "vote", "governor", "political", "fed", "interest rate", "tariff"]
        if any(k in text for k in politics_keywords):
            return "politics"

        # Entertainment keywords
        entertainment_keywords = ["movie", "oscar", "grammy", "emmy", "film", "album", "song", "actor",
                                 "actress", "celebrity", "tv", "show", "netflix", "spotify"]
        if any(k in text for k in entertainment_keywords):
            return "entertainment"

        # Science/Tech keywords
        science_keywords = ["ai", "spacex", "nasa", "tesla", "apple", "google", "microsoft", "meta",
                          "technology", "science", "research", "launch", "rocket"]
        if any(k in text for k in science_keywords):
            return "science"

        return "other"

    def _parse_outcomes(self, market: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        解析市场结果选项
        """
        import json

        outcomes_result = []

        # Parse outcomes and prices from JSON strings
        outcomes_str = market.get("outcomes", "[]")
        prices_str = market.get("outcomePrices", "[]")
        token_ids_str = market.get("clobTokenIds", "[]")

        try:
            outcomes = json.loads(outcomes_str) if isinstance(outcomes_str, str) else outcomes_str
            prices = json.loads(prices_str) if isinstance(prices_str, str) else prices_str
            token_ids = json.loads(token_ids_str) if isinstance(token_ids_str, str) else token_ids_str

            for i, outcome in enumerate(outcomes):
                price = float(prices[i]) if i < len(prices) else 0
                token_id = token_ids[i] if i < len(token_ids) else None

                outcomes_result.append({
                    "name": outcome,
                    "token_id": token_id,
                    "price": price
                })
        except (json.JSONDecodeError, ValueError, IndexError):
            pass

        return outcomes_result

    async def get_leaderboard(
        self,
        limit: int = 100,
        time_period: str = "week",  # week, day, all
        order_by: str = "VOL",  # VOL (volume), PNL (profit/loss)
        offset: int = 0,
        category: str = "overall",
    ) -> List[Dict[str, Any]]:
        """
        获取 Platform A 排行榜

        参数:
        - limit: 返回数量 (1-100)
        - time_period: 时间周期 (week, day, all)
        - order_by: 排序方式 (VOL=交易量, PNL=盈亏)
        - offset: 偏移量
        - category: 类别 (overall, 等)
        """
        data_api_url = "https://data-api.platform_a.com"

        client = self._get_client()
        try:
            params = {
                "timePeriod": time_period,
                "orderBy": order_by,
                "limit": limit,
                "offset": offset,
                "category": category,
            }

            response = await client.get(
                f"{data_api_url}/v1/leaderboard",
                params=params,
                headers={
                    "accept": "application/json, text/plain, */*",
                    "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
                }
            )
            response.raise_for_status()
            data = response.json()

            # 标准化数据格式
            normalized = [self._normalize_leaderboard_entry(entry) for entry in data]
            return normalized

        except Exception as e:
            print(f"[ERROR] Failed to fetch Platform A leaderboard: {e}")
            import traceback
            traceback.print_exc()
            return []

    def _normalize_leaderboard_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        """
        标准化排行榜条目数据
        """
        return {
            "rank": int(entry.get("rank", 0)),
            "address": entry.get("proxyWallet", ""),
            "name": entry.get("userName", "Unknown"),
            "twitter_username": entry.get("xUsername", "") or None,
            "verified_badge": entry.get("verifiedBadge", False),
            "volume": float(entry.get("vol", 0)),
            "pnl": float(entry.get("pnl", 0)),
            "profile_image": entry.get("profileImage", "") or None,
            "ranking_value": float(entry.get("vol", 0)),  # 默认使用 volume
            "ranking_change": 0,  # API 不提供变化数据
        }

    async def get_user_positions(
        self,
        user_address: str,
        limit: int = 100
    ) -> List[Dict[str, Any]]:
        """
        获取用户持仓信息
        """
        # TODO: 实现真实 API 调用
        # data_api_url = "https://data-api.platform_a.com"
        # async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
        #     response = await client.get(
        #         f"{data_api_url}/positions",
        #         params={"user": user_address, "limit": limit}
        #     )
        #     data = response.json()
        #     return data

        return []

    async def get_user_profile(
        self,
        user_address: str,
    ) -> Dict[str, Any]:
        """
        获取用户资料统计
        """
        # TODO: 实现真实 API 调用获取用户统计数据
        # 目前返回空数据
        return {
            "address": user_address,
            "pnl": 0,
            "volume": 0,
            "positions_count": 0,
            "win_rate": 0,
        }

    # ==================== 详情页 API ====================

    async def get_price_history(
        self,
        token_id: str,
        start_ts: int = None,
        fidelity: int = 720
    ) -> Dict[str, Any]:
        """
        获取价格历史数据

        参数:
        - token_id: CLOB Token ID (Yes 或 No 的 token)
        - start_ts: 开始时间戳（秒），默认为 7 天前
        - fidelity: 数据密度，值越大数据点越稀疏（默认 720 约 2 分钟一个点）

        返回:
        {
            "history": [{"t": timestamp, "p": price}, ...]
        }
        """
        import time

        if start_ts is None:
            # 默认获取 7 天数据
            start_ts = int(time.time()) - 7 * 24 * 3600

        client = self._get_client()
        try:
            response = await client.get(
                f"{self.clob_url}/prices-history",
                params={
                    "market": token_id,
                    "startTs": start_ts,
                    "fidelity": fidelity
                }
            )
            response.raise_for_status()
            data = response.json()

            # 标准化返回格式
            history = data.get("history", [])
            return {
                "token_id": token_id,
                "start_ts": start_ts,
                "fidelity": fidelity,
                "count": len(history),
                "history": [
                    {
                        "timestamp": point.get("t"),
                        "price": float(point.get("p", 0))
                    }
                    for point in history
                ]
            }

        except Exception as e:
            print(f"[ERROR] Failed to fetch price history: {e}")
            return {
                "token_id": token_id,
                "start_ts": start_ts,
                "fidelity": fidelity,
                "count": 0,
                "history": [],
                "error": str(e)
            }

    async def get_orderbook(
        self,
        token_ids: List[str],
        depth: int = 20
    ) -> List[Dict[str, Any]]:
        """
        获取订单簿数据

        参数:
        - token_ids: CLOB Token ID 列表 (可以同时查询 Yes 和 No)
        - depth: 深度限制（默认 20）

        返回:
        [
            {
                "token_id": "xxx",
                "bids": [{"price": 0.93, "size": 90819.73}, ...],
                "asks": [{"price": 0.94, "size": 39929.15}, ...],
                "spread": 0.01,
                "mid_price": 0.935,
                "tick_size": 0.01,
                "min_order_size": 5
            }
        ]
        """
        client = self._get_client()
        try:
            # CLOB API 使用 POST 请求批量查询
            request_body = [{"token_id": tid} for tid in token_ids]

            response = await client.post(
                f"{self.clob_url}/books",
                params={"token_ids": ""},  # 参数在 URL 中但值为空
                json=request_body
            )
            response.raise_for_status()
            books = response.json()

            result = []
            for book in books:
                raw_bids = book.get("bids", [])
                raw_asks = book.get("asks", [])

                # Sort bids descending (highest price first) and asks ascending (lowest price first)
                sorted_bids = sorted(raw_bids, key=lambda x: float(x["price"]), reverse=True)[:depth]
                sorted_asks = sorted(raw_asks, key=lambda x: float(x["price"]))[:depth]

                # 计算价差和中间价 - use sorted best bid/ask
                best_bid = float(sorted_bids[0]["price"]) if sorted_bids else 0
                best_ask = float(sorted_asks[0]["price"]) if sorted_asks else 0
                spread = best_ask - best_bid if best_bid and best_ask else 0
                mid_price = (best_bid + best_ask) / 2 if best_bid and best_ask else 0

                result.append({
                    "token_id": book.get("asset_id"),
                    "market": book.get("market"),
                    "bids": [
                        {"price": float(b["price"]), "size": float(b["size"])}
                        for b in sorted_bids
                    ],
                    "asks": [
                        {"price": float(a["price"]), "size": float(a["size"])}
                        for a in sorted_asks
                    ],
                    "spread": round(spread, 4),
                    "mid_price": round(mid_price, 4),
                    "tick_size": float(book.get("tick_size", 0.01)),
                    "min_order_size": float(book.get("min_order_size", 5)),
                    "timestamp": book.get("timestamp")
                })

            return result

        except Exception as e:
            print(f"[ERROR] Failed to fetch orderbook: {e}")
            import traceback
            traceback.print_exc()
            return []

    async def get_recent_trades(
        self,
        event_id: str,
        limit: int = 20,
        offset: int = 0,
        min_amount: float = 1,
        condition_id: str = None,
        market_slug: str = None,
        max_pages: int = 5  # 5 pages (500 trades) for better coverage of cold sub-markets
    ) -> Dict[str, Any]:
        """
        获取最近交易记录，支持分页和按子市场过滤

        参数:
        - event_id: 事件 ID (数字)
        - limit: 返回数量（默认 50）
        - offset: 偏移量
        - min_amount: 最小金额过滤（美元）
        - condition_id: 市场条件 ID (0x开头，用于多选市场)
        - market_slug: 子市场的 slug，用于过滤特定子市场的交易
        - max_pages: 当 market_slug 指定时，最多获取的页数（默认 3）

        返回:
        {
            "trades": [
                {
                    "price": 0.994,
                    "value": 55.31,
                    "shares": 55.65,
                    "side": "SELL",
                    "outcome": "No",
                    "time": "2024-12-01T15:28:00Z",
                    "trader": {"name": "xxx", "wallet": "0x..."},
                    "tx_hash": "0x..."
                }
            ]
        }
        """
        data_api_url = "https://data-api.platform_a.com"
        page_size = 100  # Platform A API max page size

        client = self._get_client()
        try:
            all_trades = []

            # Strategy: Use condition_id (market param) if available - this is the MOST RELIABLE filter
            # eventId and slug params are often ignored by Platform A API
            if condition_id:
                print(f"[Platform A] Fetching trades with conditionId: {condition_id[:20]}...")
                response = await client.get(
                    f"{data_api_url}/trades",
                    params={
                        "market": condition_id,
                        "limit": limit,
                        "offset": offset
                    }
                )
                response.raise_for_status()
                trades = response.json()
                print(f"[Platform A] Got {len(trades)} trades for conditionId")
            elif market_slug:
                print(f"[Platform A] Fetching trades with market_slug filter: {market_slug[:40]}...")

                # Fallback: Try eventId first, then global trades with local filtering
                # NOTE: eventId works for some events but returns empty for others (e.g., Super Bowl)
                print(f"[Platform A] Trying eventId={event_id}...")

                use_global_fallback = False
                for page in range(max_pages):
                    current_offset = page * page_size
                    req_url = f"{data_api_url}/trades"

                    # First try with eventId
                    if not use_global_fallback:
                        req_params = {
                            "eventId": event_id,
                            "limit": page_size,
                            "offset": current_offset
                        }
                    else:
                        # Fallback: get global trades (no eventId filter)
                        req_params = {
                            "limit": page_size,
                            "offset": current_offset
                        }

                    # Quick retry for unstable API (backend has stale cache fallback)
                    page_trades = []
                    max_retries = 2  # Only 2 retries - stale cache will handle failures
                    for retry in range(max_retries):
                        try:
                            response = await client.get(req_url, params=req_params)
                            response.raise_for_status()
                            page_trades = response.json()
                            if page_trades or current_offset > 0:
                                break
                            # First page empty - quick retry
                            if retry < max_retries - 1:
                                print(f"[Platform A] Page 1 empty, retry {retry + 1}/{max_retries}...")
                                import asyncio
                                await asyncio.sleep(0.3)  # Quick 300ms retry
                        except Exception as e:
                            if retry < max_retries - 1:
                                print(f"[Platform A] Request error: {e}, retry {retry + 1}/{max_retries}")
                                import asyncio
                                await asyncio.sleep(0.3)

                    if not page_trades:
                        if current_offset == 0 and not use_global_fallback:
                            # eventId returned empty on first page - try global fallback
                            print(f"[Platform A] eventId={event_id} returned empty, falling back to global trades...")
                            use_global_fallback = True
                            continue  # Retry this page with global fallback
                        elif current_offset == 0:
                            print(f"[Platform A] Page 1: No trades after retries")
                        else:
                            print(f"[Platform A] Page {page + 1}: No more trades")
                        break

                    all_trades.extend(page_trades)

                    # Count how many trades match the target slug
                    matching_count = len([t for t in all_trades if t.get("slug") == market_slug])
                    print(f"[Platform A] Page {page + 1}: {len(page_trades)} trades, {matching_count} matching {market_slug[:30]}...")

                    # Early exit if we have enough matching trades
                    if matching_count >= limit:
                        break

                    # Early exit if page is not full (no more data)
                    if len(page_trades) < page_size:
                        break

                # Filter trades by market_slug
                trades = [t for t in all_trades if t.get("slug") == market_slug]
                print(f"[Platform A] Total: {len(all_trades)} fetched, {len(trades)} matching slug (global_fallback={use_global_fallback})")
            else:
                # No market_slug filter - just fetch one page
                response = await client.get(
                    f"{data_api_url}/trades",
                    params={
                        "eventId": event_id,
                        "limit": limit,
                        "offset": offset
                    }
                )
                response.raise_for_status()
                trades = response.json()

                # If no trades found and condition_id is provided, try with market parameter
                if not trades and condition_id:
                    print(f"[INFO] No trades with eventId={event_id}, trying with condition_id={condition_id[:20]}...")
                    response = await client.get(
                        f"{data_api_url}/trades",
                        params={
                            "market": condition_id,
                            "limit": limit,
                            "offset": offset
                        }
                    )
                    response.raise_for_status()
                    trades = response.json()

            # 标准化交易数据
            result = []
            for trade in trades[:limit]:  # Limit final result
                price = float(trade.get("price", 0))
                size = float(trade.get("size", 0))
                value = price * size

                result.append({
                    "price": price,
                    "value": round(value, 2),
                    "shares": size,
                    "side": trade.get("side"),  # BUY or SELL
                    "outcome": trade.get("outcome"),  # Yes or No
                    "outcome_index": trade.get("outcomeIndex"),
                    "timestamp": trade.get("timestamp"),
                    "trader": {
                        "name": trade.get("name") or trade.get("pseudonym") or "Anonymous",
                        "wallet": trade.get("proxyWallet", ""),
                        "profile_image": trade.get("profileImage", "")
                    },
                    "tx_hash": trade.get("transactionHash", ""),
                    "market_title": trade.get("title", ""),
                    "market_slug": trade.get("slug", "")
                })

            return {
                "event_id": event_id,
                "count": len(result),
                "trades": result
            }

        except Exception as e:
            print(f"[ERROR] Failed to fetch recent trades: {e}")
            import traceback
            traceback.print_exc()
            return {
                "event_id": event_id,
                "count": 0,
                "trades": [],
                "error": str(e)
            }

    async def get_holders(
        self,
        condition_id: str,
        limit: int = 30
    ) -> Dict[str, Any]:
        """
        获取持仓者列表

        参数:
        - condition_id: 市场条件 ID (0x 开头的 hex)
        - limit: 返回数量（最大 30）

        返回:
        {
            "yes": {
                "total_holders": 20,
                "holders": [{"wallet": "...", "name": "...", "shares": 1967300.54, ...}]
            },
            "no": {...}
        }
        """
        data_api_url = "https://data-api.platform_a.com"

        client = self._get_client()
        try:
            response = await client.get(
                f"{data_api_url}/holders",
                params={
                    "market": condition_id,
                    "limit": min(limit, 30)  # 最大 30
                }
            )
            response.raise_for_status()
            data = response.json()

            # API 返回按 token 分组的持仓者
            # outcomeIndex: 0=Yes, 1=No
            yes_holders = []
            no_holders = []

            for token_data in data:
                token_id = token_data.get("token")
                holders = token_data.get("holders", [])

                for holder in holders:
                    holder_info = {
                        "wallet": holder.get("proxyWallet", ""),
                        "name": holder.get("name") or holder.get("pseudonym") or "Anonymous",
                        "pseudonym": holder.get("pseudonym", ""),
                        "bio": holder.get("bio", ""),
                        "shares": float(holder.get("amount", 0)),
                        "profile_image": holder.get("profileImage", ""),
                        "verified": holder.get("verified", False),
                        "token_id": token_id
                    }

                    outcome_index = holder.get("outcomeIndex", 0)
                    if outcome_index == 0:
                        yes_holders.append(holder_info)
                    else:
                        no_holders.append(holder_info)

            # 按持仓量排序
            yes_holders.sort(key=lambda x: x["shares"], reverse=True)
            no_holders.sort(key=lambda x: x["shares"], reverse=True)

            return {
                "condition_id": condition_id,
                "yes": {
                    "total_holders": len(yes_holders),
                    "holders": yes_holders[:limit]
                },
                "no": {
                    "total_holders": len(no_holders),
                    "holders": no_holders[:limit]
                }
            }

        except Exception as e:
            print(f"[ERROR] Failed to fetch holders: {e}")
            import traceback
            traceback.print_exc()
            return {
                "condition_id": condition_id,
                "yes": {"total_holders": 0, "holders": []},
                "no": {"total_holders": 0, "holders": []},
                "error": str(e)
            }

    async def get_last_trade_prices(
        self,
        token_ids: List[str]
    ) -> List[Dict[str, Any]]:
        """
        获取最新成交价格

        参数:
        - token_ids: CLOB Token ID 列表

        返回:
        [
            {"token_id": "xxx", "price": 0.94, "side": "BUY"}
        ]
        """
        client = self._get_client()
        try:
            request_body = [{"token_id": tid} for tid in token_ids]

            response = await client.post(
                f"{self.clob_url}/last-trades-prices",
                json=request_body
            )
            response.raise_for_status()
            data = response.json()

            return [
                {
                    "token_id": item.get("token_id"),
                    "price": float(item.get("price", 0)),
                    "side": item.get("side")
                }
                for item in data
            ]

        except Exception as e:
            print(f"[ERROR] Failed to fetch last trade prices: {e}")
            return []

    async def get_market_detail_full(
        self,
        slug: str
    ) -> Optional[Dict[str, Any]]:
        """
        获取完整的市场详情（包括价格变化、交易量等）

        直接使用 gamma-api 获取完整数据（Next.js API 已失效）

        参数:
        - slug: 市场 slug (URL 路径) 或 market ID

        返回包含以下额外字段:
        - bestBid, bestAsk, spread
        - lastTradePrice
        - volume24hr, volume1wk, volume1mo
        - clobTokenIds (用于查询 OrderBook)
        - markets: 所有子市场列表（多选市场）
        """
        # 直接使用 gamma-api 获取完整数据（包括所有子市场）
        return await self._get_market_detail_from_gamma_api(slug, None, None)

        # ==================== 检查市场详情缓存 ====================
        cache_key_detail = _cache_key("market_detail", slug)
        cached_detail = cache_service.get(cache_key_detail)
        if cached_detail:
            elapsed = time.time() - start_time
            print(f"[Cache] HIT market_detail for {slug} in {elapsed:.3f}s")
            return cached_detail

        client = self._get_client()
        original_slug = slug  # 保存原始 slug，用于查找特定市场
        event_slug = slug     # 当前尝试的 event slug
        market_slug = None    # 用于在多市场事件中查找特定市场

        try:
            # ==================== 检查 slug 映射缓存 ====================
            slug_mapping = _get_cached_slug_mapping(slug)
            if slug_mapping:
                market_slug = slug_mapping.get("market_slug")
                event_slug = slug_mapping.get("event_slug", slug)
                original_slug = market_slug or slug
                print(f"[Cache] HIT slug_mapping: {slug} -> event:{event_slug}")
            else:
                # 检查输入是否为数字 ID
                is_numeric_id = slug.isdigit()

                if is_numeric_id:
                    print(f"[INFO] Input is numeric ID: {slug}, fetching slug from gamma-api with _embed=events")
                    # 使用 _embed=events 参数获取完整的市场信息（包含 events 数组）
                    market_response = await client.get(
                        f"{self.gamma_url}/markets",
                        params={"id": slug, "_embed": "events"}
                    )

                    if market_response.status_code == 200:
                        markets = market_response.json()
                        if markets and len(markets) > 0:
                            market_info = markets[0]
                            market_slug = market_info.get("slug")
                            original_slug = market_slug

                            # 从 events 数组获取 event slug（_embed=events 确保返回完整的 events 数据）
                            events = market_info.get("events", [])
                            if events and len(events) > 0:
                                event_ticker = events[0].get("slug") or events[0].get("ticker")
                                if event_ticker:
                                    event_slug = event_ticker
                                    # 保存 slug 映射到缓存
                                    _set_cached_slug_mapping(slug, market_slug, event_slug)
                                    print(f"[INFO] Found slug: {market_slug}, event_slug: {event_slug}")
                                else:
                                    print(f"[WARN] events array exists but no slug found for market ID: {slug}")
                            else:
                                # 回退：尝试从 eventSlug 字段获取
                                event_ticker = market_info.get("eventSlug") or market_info.get("event_slug")
                                if event_ticker:
                                    event_slug = event_ticker
                                    _set_cached_slug_mapping(slug, market_slug, event_slug)
                                    print(f"[INFO] Found slug: {market_slug}, event_slug (from field): {event_slug}")
                                else:
                                    print(f"[WARN] Could not find event_slug for market ID: {slug}")
                        else:
                            print(f"[WARN] No market found for ID {slug}")
                    else:
                        print(f"[WARN] Failed to fetch market info for ID {slug}: {market_response.status_code}")

            # ==================== 获取缓存的 build ID ====================
            build_id = await _get_cached_build_id(client)
            if not build_id:
                print("[WARN] Could not get build ID, falling back to basic API")
                return await self.get_market_detail(slug)

            # build_id 已通过缓存获取，无需再次提取

            # 尝试获取完整市场数据
            response = await client.get(
                f"https://platform_a.com/_next/data/{build_id}/event/{event_slug}.json",
                params={"slug": event_slug},
                headers={
                    "accept": "*/*",
                    "x-nextjs-data": "1"
                }
            )

            # 检查是否返回 404 或 notFound
            is_not_found = False
            if response.status_code == 404:
                is_not_found = True
            else:
                response.raise_for_status()
                data = response.json()
                if data.get("notFound") or data.get("pageProps", {}).get("notFound"):
                    is_not_found = True

            if is_not_found:
                print(f"[INFO] Event not found for slug: {event_slug}, trying to find event_slug via gamma-api")

                # 使用 gamma-api 搜索市场 (使用 _embed=events 获取事件信息)
                search_response = await client.get(
                    f"{self.gamma_url}/markets",
                    params={"slug": original_slug, "_embed": "events"}
                )

                if search_response.status_code == 200:
                    markets = search_response.json()
                    if markets and len(markets) > 0:
                        market = markets[0]
                        # 从市场数据中获取 event_slug (优先从 events 数组获取)
                        event_ticker = None
                        events = market.get("events", [])
                        if events and len(events) > 0:
                            event_ticker = events[0].get("slug") or events[0].get("ticker")
                        if not event_ticker:
                            event_ticker = market.get("eventSlug") or market.get("event_slug")
                        if event_ticker and event_ticker != original_slug:
                            print(f"[INFO] Found event_slug: {event_ticker}")
                            event_slug = event_ticker
                            # 保存 slug 映射到缓存
                            _set_cached_slug_mapping(slug, market.get("slug", original_slug), event_slug)

                            # 重新尝试获取 Next.js 数据
                            response = await client.get(
                                f"https://platform_a.com/_next/data/{build_id}/event/{event_slug}.json",
                                params={"slug": event_slug},
                                headers={
                                    "accept": "*/*",
                                    "x-nextjs-data": "1"
                                }
                            )

                            if response.status_code == 404:
                                print(f"[WARN] Event still not found after retry (404): {event_slug}")
                                return await self.get_market_detail(original_slug)

                            response.raise_for_status()
                            data = response.json()

                            if data.get("notFound") or data.get("pageProps", {}).get("notFound"):
                                print(f"[WARN] Event still not found after retry: {event_slug}")
                                return await self.get_market_detail(original_slug)
                        else:
                            print(f"[WARN] Could not find event_slug from gamma-api")
                            return await self.get_market_detail(original_slug)
                    else:
                        print(f"[WARN] No markets found in gamma-api for slug: {original_slug}")
                        return await self.get_market_detail(original_slug)
                else:
                    print(f"[WARN] Gamma-api search failed with status: {search_response.status_code}")
                    return await self.get_market_detail(original_slug)

            # 从 dehydratedState 中提取市场数据
            queries = data.get("pageProps", {}).get("dehydratedState", {}).get("queries", [])

            market_data = None
            event_data = None
            event_id = None
            all_markets = []

            # 首先找到包含 markets 数组的 event 数据
            for query in queries:
                state_data = query.get("state", {}).get("data", {})
                if isinstance(state_data, dict) and "markets" in state_data and isinstance(state_data.get("markets"), list):
                    event_data = state_data
                    event_id = str(state_data.get("id", ""))
                    all_markets = state_data.get("markets", [])
                    break

            # 如果找到 event 数据和市场列表
            if all_markets:
                # 按概率（价格）排序，概率高的在前
                def get_yes_price(m):
                    prices = m.get("outcomePrices")
                    if isinstance(prices, str):
                        try:
                            import json
                            prices = json.loads(prices)
                        except:
                            return 0
                    if isinstance(prices, list) and len(prices) > 0:
                        try:
                            return float(prices[0])
                        except:
                            return 0
                    return 0

                all_markets = sorted(
                    all_markets,
                    key=get_yes_price,
                    reverse=True
                )

                # 如果有多个市场，尝试找到匹配 original_slug 的市场
                if len(all_markets) > 1 and original_slug != event_slug:
                    for m in all_markets:
                        m_slug = m.get("slug", "")
                        if m_slug == original_slug:
                            market_data = m
                            print(f"[INFO] Found specific market in event: {m_slug}")
                            break

                # 如果没找到特定市场，取交易量最大的第一个
                if not market_data:
                    market_data = all_markets[0]
                    print(f"[INFO] Using highest volume market: {market_data.get('slug')}")

            # 如果没找到 event 结构，尝试旧的逻辑（直接查找 outcomePrices）
            if not market_data:
                for query in queries:
                    state_data = query.get("state", {}).get("data", {})
                    if isinstance(state_data, dict) and "outcomePrices" in state_data:
                        market_data = state_data
                        break

            if not market_data:
                print(f"[WARN] Could not find market data in Next.js API for slug: {original_slug}, trying gamma-api events")
                # 使用 gamma-api 获取完整的事件数据（包含所有子市场）
                return await self._get_market_detail_from_gamma_api(original_slug, event_slug, event_id)

            # 解析数据 - outcomePrices 等可能是列表或 JSON 字符串
            def parse_json_or_list(value, default=None):
                if default is None:
                    default = []
                if value is None:
                    return default
                if isinstance(value, list):
                    return value
                if isinstance(value, str):
                    try:
                        return json.loads(value)
                    except:
                        return default
                return default

            outcome_prices = parse_json_or_list(market_data.get("outcomePrices"))
            clob_token_ids = parse_json_or_list(market_data.get("clobTokenIds"))
            outcomes = parse_json_or_list(market_data.get("outcomes"))

            # 从 event_data 或 market_data 获取交易量和流动性数据
            # event_data 包含 volume24hr 等事件级别的数据
            vol_source = event_data if event_data else market_data

            # 获取市场的 slug (用于构建正确的 URL)
            market_slug = market_data.get("slug", original_slug)

            # 构建正确的 URL (如果有市场 slug，使用完整路径)
            if market_slug and market_slug != event_slug:
                market_url = f"https://platform_a.com/event/{event_slug}/{market_slug}"
            else:
                market_url = f"https://platform_a.com/event/{event_slug}"

            result = {
                "id": market_data.get("id", ""),
                "slug": market_slug,  # 市场 slug
                "event_slug": event_slug,  # 事件 slug (用于 API 调用)
                "platform": "platform_a",
                "title": market_data.get("question", ""),
                "description": market_data.get("description", ""),
                "image_url": market_data.get("image", "") or (event_data.get("image", "") if event_data else ""),
                "end_date": market_data.get("endDate", ""),
                "url": market_url,
                "condition_id": market_data.get("conditionId", ""),
                "event_id": event_id,  # 用于获取交易记录

                # 价格数据
                "outcomes": [
                    {
                        "name": outcomes[i] if i < len(outcomes) else f"Outcome {i}",
                        "price": float(outcome_prices[i]) if i < len(outcome_prices) else 0,
                        "token_id": clob_token_ids[i] if i < len(clob_token_ids) else None
                    }
                    for i in range(len(outcome_prices))
                ],
                "best_bid": market_data.get("bestBid"),
                "best_ask": market_data.get("bestAsk"),
                "spread": market_data.get("spread"),
                "last_trade_price": market_data.get("lastTradePrice"),

                # 价格变化 (尝试从 market_data 和 event_data 获取)
                "price_change_24h": market_data.get("oneDayPriceChange") or (vol_source.get("oneDayPriceChange") if vol_source else None),
                "price_change_1w": market_data.get("oneWeekPriceChange") or (vol_source.get("oneWeekPriceChange") if vol_source else None),
                "price_change_1m": market_data.get("oneMonthPriceChange") or (vol_source.get("oneMonthPriceChange") if vol_source else None),

                # 交易量 (优先从 vol_source/event_data 获取事件级别数据，其次从 market_data)
                # 对于多选市场，event_data 包含所有子市场的总交易量
                "total_volume": float(vol_source.get("volume") or market_data.get("volume") or 0),
                "volume_24h": float(vol_source.get("volume24hr") or market_data.get("volume24hr") or 0),
                "volume_1w": float(vol_source.get("volume1wk") or market_data.get("volume1wk") or 0),
                "volume_1m": float(vol_source.get("volume1mo") or market_data.get("volume1mo") or 0),

                # 流动性 - 优先从 vol_source/event_data 获取
                "liquidity": float(vol_source.get("liquidity") or market_data.get("liquidity") or 0),

                # Token IDs (用于查询 OrderBook)
                "clob_token_ids": clob_token_ids,

                # Market status
                "closed": market_data.get("closed", False),  # Whether this market is closed/resolved
                "active": market_data.get("active", True),   # Whether this market is active

                # 所有子市场 (多选市场)
                "markets": [
                    {
                        "id": m.get("id", ""),
                        "slug": m.get("slug", ""),
                        "title": m.get("groupItemTitle") or m.get("question", ""),
                        "question": m.get("question", ""),
                        "image_url": m.get("image", ""),
                        "last_price": float(parse_json_or_list(m.get("outcomePrices"))[0]) if parse_json_or_list(m.get("outcomePrices")) else 0,
                        "volume": float(m.get("volume") or 0),  # Platform A API 返回的已经是美元单位
                        "clob_token_ids": parse_json_or_list(m.get("clobTokenIds")),
                        "condition_id": m.get("conditionId", ""),  # 子市场的 condition_id，用于获取 trades
                        "closed": m.get("closed", False),  # Whether this sub-market is closed
                        # 订单簿价格数据
                        "best_bid": m.get("bestBid"),
                        "best_ask": m.get("bestAsk"),
                        "spread": m.get("spread"),
                        "last_trade_price": m.get("lastTradePrice"),
                        "liquidity": float(m.get("liquidity") or m.get("liquidityNum") or 0),
                    }
                    for m in all_markets
                ] if len(all_markets) > 1 else []
            }

            # ==================== 保存市场详情到缓存 ====================
            elapsed = time.time() - start_time
            cache_service.set(cache_key_detail, result, CACHE_TTL_MARKET_DETAIL)
            print(f"[Cache] SAVED market_detail for {slug} (took {elapsed:.2f}s to fetch)")

            # 同时缓存 slug 映射（如果还没有）
            if not slug_mapping and event_slug != slug:
                _set_cached_slug_mapping(slug, original_slug, event_slug)

            return result

        except Exception as e:
            print(f"[ERROR] Failed to fetch full market detail: {e}")
            import traceback
            traceback.print_exc()
            return await self._get_market_detail_from_gamma_api(slug, None, None)

    async def _get_market_detail_from_gamma_api(
        self,
        original_slug: str,
        event_slug: Optional[str] = None,
        event_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        使用 gamma-api 获取完整的市场详情（包括所有子市场）
        当 Next.js API 失败时作为回退方案
        """
        import json
        client = self._get_client()

        try:
            # 首先获取市场信息以确定 event_id
            if not event_id:
                market_response = await client.get(
                    f"{self.gamma_url}/markets",
                    params={"slug": original_slug, "_embed": "events"} if not original_slug.isdigit()
                           else {"id": original_slug, "_embed": "events"}
                )
                if market_response.status_code == 200:
                    markets = market_response.json()
                    if markets and len(markets) > 0:
                        market_info = markets[0]
                        events = market_info.get("events", [])
                        if events:
                            event_id = str(events[0].get("id", ""))
                            event_slug = events[0].get("slug") or events[0].get("ticker")

            if not event_id:
                print(f"[WARN] Could not find event_id for: {original_slug}")
                return await self.get_market_detail(original_slug)

            # 使用 events API 获取完整的事件数据（包含所有子市场）
            event_response = await client.get(
                f"{self.gamma_url}/events",
                params={"id": event_id}
            )

            if event_response.status_code != 200:
                print(f"[WARN] Failed to fetch event {event_id}: {event_response.status_code}")
                return await self.get_market_detail(original_slug)

            events = event_response.json()
            if not events or len(events) == 0:
                print(f"[WARN] No event data for id: {event_id}")
                return await self.get_market_detail(original_slug)

            event_data = events[0]
            all_markets = event_data.get("markets", [])

            if not all_markets:
                print(f"[WARN] No markets in event {event_id}")
                return await self.get_market_detail(original_slug)

            # 解析 JSON 字符串的辅助函数
            def parse_json_or_list(value, default=None):
                if default is None:
                    default = []
                if value is None:
                    return default
                if isinstance(value, list):
                    return value
                if isinstance(value, str):
                    try:
                        return json.loads(value)
                    except:
                        return default
                return default

            # 按价格排序（高价在前）
            def get_yes_price(m):
                prices = parse_json_or_list(m.get("outcomePrices"))
                if prices and len(prices) > 0:
                    try:
                        return float(prices[0])
                    except:
                        return 0
                return 0

            all_markets = sorted(all_markets, key=get_yes_price, reverse=True)

            # 找到匹配的市场或使用第一个
            market_data = None
            for m in all_markets:
                m_slug = m.get("slug", "")
                m_id = str(m.get("id", ""))
                if m_slug == original_slug or m_id == original_slug:
                    market_data = m
                    break

            if not market_data:
                market_data = all_markets[0]

            # 构建结果
            outcome_prices = parse_json_or_list(market_data.get("outcomePrices"))
            clob_token_ids = parse_json_or_list(market_data.get("clobTokenIds"))
            outcomes = parse_json_or_list(market_data.get("outcomes"))

            market_slug = market_data.get("slug", original_slug)
            if not event_slug:
                event_slug = event_data.get("slug") or event_data.get("ticker", "")

            if market_slug and market_slug != event_slug:
                market_url = f"https://platform_a.com/event/{event_slug}/{market_slug}"
            else:
                market_url = f"https://platform_a.com/event/{event_slug}"

            result = {
                "id": str(market_data.get("id", "")),
                "slug": market_slug,
                "event_slug": event_slug,
                "platform": "platform_a",
                "title": market_data.get("question", ""),
                "description": market_data.get("description", ""),
                "category": event_data.get("category", ""),
                "image_url": market_data.get("image", "") or event_data.get("image", ""),
                "end_date": market_data.get("endDate", ""),
                "url": market_url,
                "condition_id": market_data.get("conditionId", ""),
                "event_title": event_data.get("title", ""),
                "group_item_title": market_data.get("groupItemTitle", ""),
                "event_id": event_id,

                # 价格数据
                "outcomes": [
                    {
                        "name": outcomes[i] if i < len(outcomes) else f"Outcome {i}",
                        "price": float(outcome_prices[i]) if i < len(outcome_prices) else 0,
                        "token_id": clob_token_ids[i] if i < len(clob_token_ids) else None
                    }
                    for i in range(len(outcome_prices))
                ],
                "best_bid": market_data.get("bestBid"),
                "best_ask": market_data.get("bestAsk"),
                "spread": market_data.get("spread"),
                "last_trade_price": market_data.get("lastTradePrice"),

                # 交易量
                "total_volume": float(event_data.get("volume") or market_data.get("volume") or 0),
                "volume_24h": float(event_data.get("volume24hr") or market_data.get("volume24hr") or 0),
                "volume_1w": float(event_data.get("volume1wk") or market_data.get("volume1wk") or 0),
                "volume_1m": float(event_data.get("volume1mo") or market_data.get("volume1mo") or 0),
                "liquidity": float(event_data.get("liquidity") or market_data.get("liquidity") or 0),

                # Token IDs
                "clob_token_ids": clob_token_ids,

                # Market status
                "closed": market_data.get("closed", False),
                "active": market_data.get("active", True),

                # 所有子市场 (多选市场)
                "markets": [
                    {
                        "id": str(m.get("id", "")),
                        "slug": m.get("slug", ""),
                        "title": m.get("groupItemTitle") or m.get("question", ""),
                        "question": m.get("question", ""),
                        "image_url": m.get("image", ""),
                        "last_price": float(parse_json_or_list(m.get("outcomePrices"))[0]) if parse_json_or_list(m.get("outcomePrices")) else 0,
                        "volume": float(m.get("volume") or 0),
                        "clob_token_ids": parse_json_or_list(m.get("clobTokenIds")),
                        "condition_id": m.get("conditionId", ""),
                        "closed": m.get("closed", False),
                        "best_bid": m.get("bestBid"),
                        "best_ask": m.get("bestAsk"),
                        "spread": m.get("spread"),
                        "last_trade_price": m.get("lastTradePrice"),
                        "liquidity": float(m.get("liquidity") or m.get("liquidityNum") or 0),
                    }
                    for m in all_markets
                ] if len(all_markets) > 1 else []
            }

            print(f"[gamma-api] Successfully fetched market detail with {len(all_markets)} sub-markets")
            return result

        except Exception as e:
            print(f"[ERROR] _get_market_detail_from_gamma_api failed: {e}")
            import traceback
            traceback.print_exc()
            return await self.get_market_detail(original_slug)
