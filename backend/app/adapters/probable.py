"""
Platform E Markets platform adapter
BNB Chain (BSC) prediction market - https://platform_e.markets
API Docs: https://developer.platform_e.markets
"""
import asyncio
import json
import time
import httpx
from typing import Optional, List, Dict, Any


# 内存缓存
_cache: Dict[str, Dict[str, Any]] = {}


def _get_cache(key: str, ttl: int = 300) -> Optional[Any]:
    """从内存缓存获取"""
    if key in _cache:
        entry = _cache[key]
        if time.time() - entry["ts"] < ttl:
            return entry["data"]
        del _cache[key]
    return None


def _set_cache(key: str, data: Any):
    """写入内存缓存"""
    _cache[key] = {"data": data, "ts": time.time()}


# Category 映射: Platform E tag slug → 统一 category
TAG_TO_CATEGORY = {
    "crypto": "crypto",
    "bitcoin": "crypto",
    "bnb": "crypto",
    "ethereum": "crypto",
    "solana": "crypto",
    "binance": "crypto",
    "binance-alpha": "crypto",
    "defi": "crypto",
    "meme-coins": "crypto",
    "tokenomics": "crypto",
    "basketball": "sports",
    "soccer": "sports",
    "baseball": "sports",
    "mma": "sports",
    "tennis": "sports",
    "esports": "sports",
    "formula-1": "sports",
    "politics": "politics",
    "us-politics": "politics",
    "geopolitics": "politics",
    "ai": "tech",
    "big-tech": "tech",
    "entertainment": "entertainment",
    "culture": "entertainment",
    "music": "entertainment",
    "economy": "economics",
    "weather": "science",
    "science": "science",
}


class Platform EAdapter:
    """Platform E Markets API adapter"""

    platform_id: str = "platform_e"
    platform_name: str = "Platform E"

    def __init__(self):
        self.market_api = "https://market-api.platform_e.markets"
        self.orderbook_api = "https://api.platform_e.markets"
        self._client: Optional[httpx.AsyncClient] = None

    def _get_client(self) -> httpx.AsyncClient:
        """复用 HTTP client"""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(20.0, connect=10.0),
                limits=httpx.Limits(max_keepalive_connections=10, max_connections=30),
                trust_env=True,
            )
        return self._client

    # ==================== 聚合市场接口 ====================

    async def get_markets(
        self,
        limit: int = 20,
        offset: int = 0,
        order_by: str = "volume24hr",
        search: str = None,
        tag_slug: str = None,
        category: str = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        获取市场列表 — 聚合市场主接口
        """
        try:
            # 搜索走单独接口
            if search:
                return await self._search_markets(search, limit, offset)

            # 排序映射
            sort_map = {
                "volume24hr": "volume",
                "volume": "volume",
                "liquidity": "volume",
                "startDate": "created_at",
                "endDate": "volume",
            }
            sort = sort_map.get(order_by, "volume")
            ascending = order_by == "startDate"

            # 计算分页
            page = (offset // limit) + 1 if limit > 0 else 1
            fetch_limit = min(limit * 2, 100)  # 多拿一些，因为展开后可能有多 market

            params = {
                "page": page,
                "limit": fetch_limit,
                "status": "active",
                "sort": sort,
            }
            if ascending:
                params["ascending"] = "true"
            if tag_slug:
                params["tag_slug"] = tag_slug

            client = self._get_client()
            resp = await client.get(f"{self.market_api}/public/api/v1/events/", params=params)
            resp.raise_for_status()
            data = resp.json()

            # API 返回的可能是 list 或 {"events": [...]}
            events = data if isinstance(data, list) else data.get("events", [])
            if not events:
                return []

            # 展开 events → markets，同时收集 token_ids 用于批量查价
            raw_markets = []
            token_ids_map = {}  # token_id → (market_index, outcome_index)

            for event in events:
                markets = event.get("markets", [])
                for market in markets:
                    if not market.get("active", True):
                        continue

                    idx = len(raw_markets)
                    raw_markets.append((event, market))

                    # 收集 token IDs
                    clob_str = market.get("clobTokenIds", "[]")
                    try:
                        token_ids = json.loads(clob_str) if isinstance(clob_str, str) else clob_str
                    except:
                        token_ids = []

                    tokens = market.get("tokens", [])
                    for i, token in enumerate(tokens):
                        tid = token.get("token_id")
                        if tid:
                            token_ids_map[tid] = (idx, i)

            # 批量查价格
            prices_data = await self._fetch_prices_batch(list(token_ids_map.keys()))

            # 归一化
            normalized = []
            for idx, (event, market) in enumerate(raw_markets):
                # 组装价格
                tokens = market.get("tokens", [])
                prices = {}
                for i, token in enumerate(tokens):
                    tid = token.get("token_id")
                    outcome = token.get("outcome", f"Outcome_{i}")
                    if tid and tid in prices_data:
                        # 用 BUY 价格作为显示价格
                        price_str = prices_data[tid].get("BUY", "0")
                        prices[outcome] = float(price_str)
                    else:
                        prices[outcome] = 0.0

                m = self._normalize_market(event, market, prices)
                if m:
                    # category 过滤
                    if category and m.get("category", "").lower() != category.lower():
                        continue
                    normalized.append(m)

            # 同一事件去重：只保留流动性最高的子市场
            seen_events = {}
            deduped = []
            for m in normalized:
                eid = m.get("metadata", {}).get("event_id")
                if eid in seen_events:
                    # 如果当前市场的流动性更高，替换
                    if m.get("liquidity", 0) > seen_events[eid].get("liquidity", 0):
                        deduped = [m if x is seen_events[eid] else x for x in deduped]
                        seen_events[eid] = m
                else:
                    seen_events[eid] = m
                    deduped.append(m)

            # 排序（API 已排序，但展开后可能乱序）
            if order_by in ("volume24hr", "volume"):
                deduped.sort(key=lambda x: x.get("total_volume", 0), reverse=True)
            elif order_by == "startDate":
                deduped.sort(key=lambda x: x.get("start_date") or "", reverse=False)

            return deduped[:limit]

        except Exception as e:
            print(f"[Platform E] get_markets error: {e}")
            import traceback
            traceback.print_exc()
            return []

    async def _search_markets(self, query: str, limit: int, offset: int) -> List[Dict[str, Any]]:
        """搜索市场"""
        try:
            page = (offset // limit) + 1 if limit > 0 else 1
            client = self._get_client()
            resp = await client.get(
                f"{self.market_api}/public/api/v1/public-search/",
                params={
                    "q": query,
                    "page": page,
                    "limit": limit,
                    "events_status": "active",
                    "cache": "true",
                }
            )
            resp.raise_for_status()
            data = resp.json()

            events = data.get("events", [])
            # 收集 token IDs
            all_token_ids = []
            raw_markets = []
            token_ids_map = {}

            for event in events:
                for market in event.get("markets", []):
                    if not market.get("active", True):
                        continue
                    idx = len(raw_markets)
                    raw_markets.append((event, market))
                    tokens = market.get("tokens", [])
                    for i, token in enumerate(tokens):
                        tid = token.get("token_id")
                        if tid:
                            token_ids_map[tid] = (idx, i)
                            all_token_ids.append(tid)

            # 批量查价格
            prices_data = await self._fetch_prices_batch(all_token_ids)

            normalized = []
            for idx, (event, market) in enumerate(raw_markets):
                tokens = market.get("tokens", [])
                prices = {}
                for i, token in enumerate(tokens):
                    tid = token.get("token_id")
                    outcome = token.get("outcome", f"Outcome_{i}")
                    if tid and tid in prices_data:
                        prices[outcome] = float(prices_data[tid].get("BUY", "0"))
                    else:
                        prices[outcome] = 0.0
                m = self._normalize_market(event, market, prices)
                if m:
                    normalized.append(m)

            return normalized[:limit]

        except Exception as e:
            print(f"[Platform E] search error: {e}")
            return []

    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """获取市场详情 — market_id 为 event slug"""
        try:
            client = self._get_client()
            resp = await client.get(f"{self.market_api}/public/api/v1/events/slug/{market_id}")
            resp.raise_for_status()
            event = resp.json()

            markets = event.get("markets", [])
            if not markets:
                return None

            # 查价格
            all_token_ids = []
            for market in markets:
                tokens = market.get("tokens", [])
                for t in tokens:
                    tid = t.get("token_id")
                    if tid:
                        all_token_ids.append(tid)

            prices_data = await self._fetch_prices_batch(all_token_ids)

            # 取第一个 market 作为主市场
            market = markets[0]
            tokens = market.get("tokens", [])
            prices = {}
            for i, token in enumerate(tokens):
                tid = token.get("token_id")
                outcome = token.get("outcome", f"Outcome_{i}")
                if tid and tid in prices_data:
                    prices[outcome] = float(prices_data[tid].get("BUY", "0"))
                else:
                    prices[outcome] = 0.0

            return self._normalize_market(event, market, prices)

        except Exception as e:
            print(f"[Platform E] get_market_detail error for {market_id}: {e}")
            return None

    async def get_price(self, market_id: str) -> Optional[Dict[str, Any]]:
        """获取价格信息"""
        detail = await self.get_market_detail(market_id)
        if not detail:
            return None
        outcomes = detail.get("outcomes", [])
        if len(outcomes) >= 2:
            return {
                "yes_price": outcomes[0].get("price", 0),
                "no_price": outcomes[1].get("price", 0),
                "volume_24h": detail.get("volume_24h", 0),
                "liquidity": detail.get("liquidity", 0),
            }
        return None

    # ==================== 详情页扩展接口 ====================

    async def get_market_detail_full(self, slug: str) -> Optional[Dict[str, Any]]:
        """
        获取完整市场详情 — 给 market_detail.py 路由用
        包含子市场列表、outcomes、token_ids 等
        """
        try:
            client = self._get_client()
            resp = await client.get(f"{self.market_api}/public/api/v1/events/slug/{slug}")
            resp.raise_for_status()
            event = resp.json()

            markets = event.get("markets", [])
            if not markets:
                return None

            # 收集所有 token IDs
            all_token_ids = []
            for market in markets:
                tokens = market.get("tokens", [])
                for t in tokens:
                    tid = t.get("token_id")
                    if tid:
                        all_token_ids.append(tid)

            # 查价格
            prices_data = await self._fetch_prices_batch(all_token_ids)

            # 构建子市场列表
            sub_markets = []
            for market in markets:
                tokens = market.get("tokens", [])
                outcomes_str = market.get("outcomes", "[]")
                try:
                    outcome_names = json.loads(outcomes_str) if isinstance(outcomes_str, str) else outcomes_str
                except:
                    outcome_names = ["Yes", "No"]

                market_outcomes = []
                token_ids = []
                for i, token in enumerate(tokens):
                    tid = token.get("token_id", "")
                    outcome_name = token.get("outcome") or (outcome_names[i] if i < len(outcome_names) else f"Outcome_{i}")
                    price = 0.0
                    if tid and tid in prices_data:
                        price = float(prices_data[tid].get("BUY", "0"))
                    market_outcomes.append({
                        "name": outcome_name,
                        "price": price,
                        "token_id": tid,
                    })
                    token_ids.append(tid)

                sub_markets.append({
                    "id": market.get("id"),
                    "question": market.get("question", ""),
                    "market_slug": market.get("market_slug", ""),
                    "condition_id": market.get("condition_id", ""),
                    "outcomes": market_outcomes,
                    "token_ids": token_ids,
                    "volume": market.get("volume24hr", "0"),
                    "liquidity": market.get("liquidity", "0"),
                    "active": market.get("active", True),
                    "closed": market.get("closed", False),
                    "startDate": market.get("startDate"),
                    "endDate": market.get("endDate"),
                })

            # 构建 event 级别数据
            tags = event.get("tags", [])
            category = self._tags_to_category(tags)

            return {
                "id": event.get("id"),
                "slug": event.get("slug", slug),
                "title": event.get("title", ""),
                "description": markets[0].get("description", ""),
                "image": event.get("image"),
                "icon": event.get("icon"),
                "platform": "platform_e",
                "platform_name": "Platform E",
                "category": category,
                "tags": [{"slug": t.get("slug"), "label": t.get("label")} for t in tags],
                "volume": event.get("volume", "0"),
                "volume24hr": event.get("volume24hr", 0),
                "liquidity": event.get("liquidity", "0"),
                "active": event.get("active", True),
                "closed": event.get("closed", False),
                "marketStructure": event.get("marketStructure", "single"),
                "markets": sub_markets,
                "url": f"https://platform_e.markets/event/{slug}",
                # 便捷字段：第一个子市场的 outcomes 和 token_ids
                "outcomes": sub_markets[0]["outcomes"] if sub_markets else [],
                "token_ids": sub_markets[0]["token_ids"] if sub_markets else [],
                "condition_id": sub_markets[0]["condition_id"] if sub_markets else "",
            }

        except httpx.HTTPStatusError as e:
            if e.response.status_code == 404:
                return None
            print(f"[Platform E] get_market_detail_full error for {slug}: {e}")
            return None
        except Exception as e:
            print(f"[Platform E] get_market_detail_full error for {slug}: {e}")
            return None

    async def get_price_history(
        self,
        token_id: str,
        interval: str = "1h",
        start_ts: Optional[int] = None,
        end_ts: Optional[int] = None,
        fidelity: int = 60,
    ) -> Dict[str, Any]:
        """
        获取价格历史

        参数:
        - token_id: clobTokenId
        - interval: 时间间隔 (1m, 5m, 1h, 1d)
        - start_ts: 起始时间戳（秒）
        - end_ts: 结束时间戳（秒）
        - fidelity: 数据密度
        """
        try:
            client = self._get_client()

            # Platform E API interval 是时间范围选择器，不是蜡烛大小
            # 支持: 1h, 6h, 1d, 1w, 1m(1个月), max(全部)
            # fidelity 控制数据密度，不需要 startTs
            actual_interval = interval
            if interval == "all":
                actual_interval = "max"
            # 其他 interval (1h, 6h, 1d, 1w, 1m) 直接传给 API
            # 不使用 startTs，Platform E API 根据 interval 自动确定时间范围

            params = {
                "market": token_id,
                "interval": actual_interval,
                "fidelity": fidelity,
            }
            if start_ts:
                params["startTs"] = start_ts
            if end_ts:
                params["endTs"] = end_ts

            resp = await client.get(
                f"{self.orderbook_api}/public/api/v1/prices-history",
                params=params
            )
            resp.raise_for_status()
            data = resp.json()

            history = data.get("history", [])
            return {
                "token_id": token_id,
                "count": len(history),
                "history": [
                    {"timestamp": point["t"], "price": point["p"]}
                    for point in history
                ]
            }

        except Exception as e:
            print(f"[Platform E] get_price_history error: {e}")
            return {"token_id": token_id, "count": 0, "history": []}

    async def get_orderbook(self, token_id: str) -> Dict[str, Any]:
        """
        获取订单簿
        """
        try:
            client = self._get_client()
            resp = await client.get(
                f"{self.orderbook_api}/public/api/v1/book",
                params={"token_id": token_id}
            )
            resp.raise_for_status()
            data = resp.json()

            bids = [{"price": float(b["price"]), "size": float(b["size"])} for b in data.get("bids", [])]
            asks = [{"price": float(a["price"]), "size": float(a["size"])} for a in data.get("asks", [])]

            # 计算 spread 和 mid_price
            best_bid = max((b["price"] for b in bids), default=0)
            best_ask = min((a["price"] for a in asks), default=1)
            spread = best_ask - best_bid if best_ask > best_bid else 0
            mid_price = (best_bid + best_ask) / 2 if (best_bid + best_ask) > 0 else 0

            return {
                "token_id": token_id,
                "market": data.get("market", ""),
                "bids": sorted(bids, key=lambda x: x["price"], reverse=True),
                "asks": sorted(asks, key=lambda x: x["price"]),
                "spread": round(spread, 6),
                "mid_price": round(mid_price, 6),
                "tick_size": float(data.get("tick_size", "0.01")),
                "min_order_size": float(data.get("min_order_size", "1")),
                "timestamp": data.get("timestamp"),
            }

        except Exception as e:
            print(f"[Platform E] get_orderbook error: {e}")
            return {
                "token_id": token_id,
                "bids": [],
                "asks": [],
                "spread": 0,
                "mid_price": 0,
                "tick_size": 0.01,
                "min_order_size": 1,
            }

    async def get_recent_trades(
        self,
        token_id: str,
        limit: int = 20,
    ) -> Dict[str, Any]:
        """
        获取最近交易
        """
        try:
            client = self._get_client()
            resp = await client.get(
                f"{self.orderbook_api}/public/api/v1/trades",
                params={"market": token_id, "limit": limit}
            )
            resp.raise_for_status()
            data = resp.json()

            # API 返回的是数组
            trades_raw = data if isinstance(data, list) else data.get("trades", [])

            trades = []
            for t in trades_raw:
                trades.append({
                    "price": t.get("price", 0),
                    "size": t.get("size", 0),
                    "side": t.get("side", ""),
                    "outcome": t.get("outcome", ""),
                    "outcome_index": t.get("outcomeIndex", 0),
                    "timestamp": t.get("timestamp", 0),
                    "title": t.get("title", ""),
                    "slug": t.get("slug", ""),
                    "event_slug": t.get("eventSlug", ""),
                    "trader": {
                        "wallet": t.get("proxyWallet", ""),
                        "name": t.get("name") or t.get("pseudonym") or "",
                        "profile_image": t.get("profileImage", ""),
                    },
                    "tx_hash": t.get("transactionHash", ""),
                })

            return {
                "count": len(trades),
                "trades": trades,
            }

        except Exception as e:
            print(f"[Platform E] get_recent_trades error: {e}")
            return {"count": 0, "trades": []}

    async def get_tags(self) -> List[Dict[str, Any]]:
        """获取标签列表"""
        cache_key = "platform_e_tags"
        cached = _get_cache(cache_key, ttl=3600)
        if cached:
            return cached

        try:
            client = self._get_client()
            resp = await client.get(
                f"{self.market_api}/public/api/v1/tags/",
                params={"limit": 100, "sort": "label", "order": "asc"}
            )
            resp.raise_for_status()
            data = resp.json()

            tags = []
            for t in data.get("tags", []):
                # 只返回有活跃事件的标签
                if t.get("event_count", 0) > 0:
                    tags.append({
                        "id": t["slug"],
                        "slug": t["slug"],
                        "label": t["label"],
                        "platform_id": self.platform_id,
                        "platform_name": self.platform_name,
                        "count": t.get("event_count", 0),
                    })

            _set_cache(cache_key, tags)
            return tags

        except Exception as e:
            print(f"[Platform E] get_tags error: {e}")
            return []

    async def get_market_by_platform_a_id(self, platform_a_id: str) -> Optional[Dict[str, Any]]:
        """
        用 Platform A 的 market ID 反查 Platform E 上的对应市场
        用于跨平台比价
        """
        try:
            client = self._get_client()
            resp = await client.get(
                f"{self.market_api}/public/api/v1/markets/platform_a/{platform_a_id}"
            )
            if resp.status_code == 404:
                return None
            resp.raise_for_status()
            return resp.json()

        except Exception as e:
            print(f"[Platform E] get_market_by_platform_a_id error: {e}")
            return None

    # ==================== 内部方法 ====================

    async def _fetch_prices_batch(self, token_ids: List[str]) -> Dict[str, Dict[str, str]]:
        """
        批量获取价格
        返回: {token_id: {"BUY": "0.65", "SELL": "0.60"}}
        """
        if not token_ids:
            return {}

        # 检查缓存
        cache_key = f"platform_e_prices_{hash(tuple(sorted(token_ids[:20])))}"
        cached = _get_cache(cache_key, ttl=30)
        if cached:
            return cached

        try:
            client = self._get_client()
            # 构造请求体
            body = [{"token_id": tid, "side": "BUY"} for tid in token_ids]

            resp = await client.post(
                f"{self.orderbook_api}/public/api/v1/prices",
                json=body,
                headers={"Content-Type": "application/json"},
            )
            resp.raise_for_status()
            data = resp.json()

            # 响应格式: {"token_id": {"BUY": "0.65"}}
            _set_cache(cache_key, data)
            return data

        except Exception as e:
            print(f"[Platform E] _fetch_prices_batch error: {e}")
            return {}

    def _normalize_market(
        self, event: Dict, market: Dict, prices: Dict[str, float]
    ) -> Optional[Dict[str, Any]]:
        """归一化为统一市场格式"""
        try:
            # 解析 outcomes
            outcomes_str = market.get("outcomes", "[]")
            try:
                outcome_names = json.loads(outcomes_str) if isinstance(outcomes_str, str) else outcomes_str
            except:
                outcome_names = ["Yes", "No"]

            tokens = market.get("tokens", [])

            # 构建 outcomes 列表
            outcomes = []
            for i, token in enumerate(tokens):
                name = token.get("outcome") or (outcome_names[i] if i < len(outcome_names) else f"Outcome_{i}")
                price = prices.get(name, 0.0)
                outcomes.append({"name": name, "price": price})

            # 如果没有 token 数据，用 outcome_names 构建
            if not outcomes and outcome_names:
                for name in outcome_names:
                    outcomes.append({"name": name, "price": prices.get(name, 0.0)})

            # 解析 token_ids
            clob_str = market.get("clobTokenIds", "[]")
            try:
                clob_token_ids = json.loads(clob_str) if isinstance(clob_str, str) else clob_str
            except:
                clob_token_ids = []

            # 获取 category
            tags = event.get("tags", [])
            category = self._tags_to_category(tags)

            # Volume — Platform E API 注意：
            # - event.volume = 所有子市场累计总量
            # - market.volume24hr = 该子市场累计总量（字段名有误导性，不是真正的24h量）
            # - event.volume24hr = 始终为0（API不提供此数据）
            # - market.liquidity = 当前活跃流动性（可靠）
            # 因为没有真正的24h量，用 liquidity 作为 volume_24h 的代理指标
            # 这样在聚合排序中 Platform E 市场会出现在合理位置
            try:
                total_volume = float(event.get("volume", "0"))
            except:
                total_volume = 0

            try:
                liquidity = float(market.get("liquidity", "0"))
            except:
                liquidity = 0

            slug = event.get("slug", "")

            return {
                "id": f"platform_e_{market.get('id', '')}",
                "platform": "platform_e",
                "platform_name": "Platform E",
                "title": market.get("question") or event.get("title", ""),
                "event_title": event.get("title", ""),
                "description": market.get("description", ""),
                "slug": slug,
                "category": category,
                "image_url": event.get("image") or market.get("icon"),
                "end_date": market.get("endDate"),
                "start_date": market.get("startDate") or event.get("createdAt"),
                "outcomes": outcomes,
                "volume_24h": liquidity,  # 用 liquidity 代替（Platform E 无真实24h量）
                "total_volume": total_volume,
                "liquidity": liquidity,
                "url": f"https://platform_e.markets/event/{slug}",
                "token_ids": clob_token_ids,
                "condition_id": market.get("condition_id", ""),
                "metadata": {
                    "event_id": event.get("id"),
                    "market_id": market.get("id"),
                    "market_slug": market.get("market_slug"),
                    "marketStructure": event.get("marketStructure", "single"),
                    "tags": [t.get("slug") for t in tags],
                },
            }

        except Exception as e:
            print(f"[Platform E] _normalize_market error: {e}")
            return None

    def _tags_to_category(self, tags: List[Dict]) -> str:
        """将 Platform E 标签映射到统一分类"""
        for tag in tags:
            slug = tag.get("slug", "")
            cat = TAG_TO_CATEGORY.get(slug)
            if cat:
                return cat
        return "other"
