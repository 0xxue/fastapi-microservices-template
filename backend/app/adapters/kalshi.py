"""
Platform C platform adapter
支持通过美国服务器代理访问 Platform C API，降低延迟
"""
import httpx
from typing import Optional, List, Dict, Any
from datetime import datetime
from ..config import get_settings


class Platform CAdapter:
    """Platform C API adapter"""

    # Required class attributes for adapter registry
    platform_id: str = "platform_c"
    platform_name: str = "Platform C"

    def __init__(self):
        settings = get_settings()
        # 根据配置决定是否使用代理
        if settings.platform_c_use_proxy and settings.platform_c_proxy_url:
            self.api_url = f"{settings.platform_c_proxy_url}/v1"
            self.api_v2_url = f"{settings.platform_c_proxy_url}/v2"
            self.using_proxy = True
            print(f"[Platform C] Using proxy: {settings.platform_c_proxy_url}")
        else:
            self.api_url = "https://api.elections.platform_c.com/v1"
            self.api_v2_url = "https://api.elections.platform_c.com/trade-api/v2"
            self.using_proxy = False

    async def get_markets(
        self,
        limit: int = 20,
        offset: int = 0,
        order_by: str = "volume24hr",
        search: str = None,
        tag_slug: str = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        Get markets list

        order_by options: volume24hr (trending), liquidity, volume, startDate, endDate
        Note: Platform C API only supports 'trending' sort, so we fetch more data and sort client-side for other options
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            # Platform C API only supports trending sort and has a page_size limit of ~100
            # For endDate sort, we need to fetch more markets and sort client-side
            max_page_size = 100  # Platform C API max page_size

            # Build API parameters
            params = {
                "status": "open,unopened",  # Only get active markets
                "page_size": min(limit + offset + 20, max_page_size),
                "with_milestones": "true"
            }

            # When searching, use querymatch ordering, otherwise use trending
            if search:
                params["order_by"] = "querymatch"
                params["query"] = search
                params["fuzzy_threshold"] = 4  # Platform C's fuzzy search threshold
                print(f"[Platform C Search] Using querymatch with query: {search}")
            else:
                params["order_by"] = "trending"

            # Add category/tag filter if tag_slug is specified
            if tag_slug:
                # Check if tag_slug contains subcategory (format: "Category::Subtag")
                if "::" in tag_slug:
                    # Parse category and subtag
                    category, subtag = tag_slug.split("::", 1)
                    params["category"] = category
                    params["tag"] = subtag
                else:
                    # Main category only - use as-is (don't use .title() as it breaks "Climate and Weather")
                    params["category"] = tag_slug

            try:
                response = await client.get(
                    f"{self.api_url}/search/series",
                    params=params
                )
                response.raise_for_status()
                data = response.json()

                # Extract and normalize series (not individual markets)
                series_list = data.get("current_page", [])
                if search:
                    print(f"[Platform C API] Returned {len(series_list)} series for query '{search}'")
                    if series_list:
                        print(f"[Platform C API] First result: {series_list[0].get('event_title', 'N/A')}")
                normalized_series = [self._normalize_series(s) for s in series_list]

                # Client-side sorting if needed (but not when searching - use API's querymatch order)
                if not search and order_by == "volume24hr":
                    # Sort by total_volume descending
                    normalized_series.sort(key=lambda x: x.get("total_volume", 0), reverse=True)
                elif order_by == "endDate":
                    # Filter out series without end_date and sort by end_date ascending
                    normalized_series = [s for s in normalized_series if s.get("end_date")]
                    normalized_series.sort(key=lambda x: x.get("end_date", "9999-12-31"))
                elif order_by == "startDate":
                    # Sort by start_date descending (newest first)
                    normalized_series.sort(key=lambda x: x.get("start_date", ""), reverse=True)

                # Apply offset and limit
                return normalized_series[offset:offset + limit]

            except Exception as e:
                print(f"Failed to fetch Platform C markets: {e}")
                import traceback
                traceback.print_exc()
                return []

    def _map_order_by(self, order_by: str) -> str:
        """Map our standard order_by to Platform C's order_by"""
        mapping = {
            "volume24hr": "trending",
            "liquidity": "liquidity",
            "volume": "volume",
            "startDate": "open_time",
            "endDate": "close_time"
        }
        return mapping.get(order_by, "trending")

    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        Get market detail by series ticker

        Args:
            market_id: series ticker (e.g. KXEPSTEIN)

        Returns:
            Market detail dictionary or None
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                # Use search API with the series ticker as query
                # This allows us to find any series, not just top 100
                params = {
                    "status": "open,unopened",
                    "page_size": 20,
                    "order_by": "querymatch",
                    "query": market_id,
                    "with_milestones": "true"
                }

                response = await client.get(
                    f"{self.api_url}/search/series",
                    params=params
                )
                response.raise_for_status()
                data = response.json()

                series_list = data.get("current_page", [])

                # Find exact match by series_ticker
                for series in series_list:
                    if series.get("series_ticker") == market_id:
                        print(f"[Platform C] Found series {market_id} via search API")
                        return self._normalize_series(series)

                # If no exact match, try the first result if query was close
                if series_list:
                    first_result = series_list[0]
                    if market_id.lower() in first_result.get("series_ticker", "").lower():
                        print(f"[Platform C] Found close match for {market_id}: {first_result.get('series_ticker')}")
                        return self._normalize_series(first_result)

                print(f"[Platform C] Market {market_id} not found via search API")
                return None

            except Exception as e:
                print(f"[Platform C] Failed to fetch market detail for {market_id}: {e}")
                import traceback
                traceback.print_exc()
                return None

    async def get_price(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取价格信息

        Args:
            market_id: 市场ticker

        Returns:
            Price info dictionary or None
        """
        try:
            market = await self.get_market_detail(market_id)
            if not market:
                return None

            outcomes = market.get("outcomes", [])
            if len(outcomes) >= 2:
                yes_outcome = outcomes[0]
                return {
                    "yes_bid": yes_outcome.get("bid"),
                    "yes_ask": yes_outcome.get("ask"),
                    "last_price": yes_outcome.get("price"),
                    "price_delta": 0  # Not available in our normalized format
                }
            return None
        except Exception as e:
            print(f"Failed to fetch Platform C price for {market_id}: {e}")
            return None

    async def get_tags(self) -> List[Dict[str, Any]]:
        """
        获取平台标签列表 (分类)
        """
        async with httpx.AsyncClient(trust_env=True, timeout=10.0) as client:
            try:
                response = await client.get(
                    f"{self.api_url}/search/tags_by_categories"
                )
                response.raise_for_status()
                data = response.json()

                # Convert categories to tags format
                tags = []
                tags_by_categories = data.get("tags_by_categories", {})

                for category, subcategories in tags_by_categories.items():
                    # Add main category as a tag
                    tags.append({
                        "id": category.lower().replace(" ", "-"),
                        "slug": category,
                        "label": category,
                        "platform_id": self.platform_id,
                        "platform_name": self.platform_name,
                        "parent": None  # Main categories have no parent
                    })

                    # Add subcategories/tags under this category
                    if subcategories:
                        for subtag in subcategories:
                            tags.append({
                                "id": f"{category.lower().replace(' ', '-')}-{subtag.lower().replace(' ', '-')}",
                                "slug": f"{category}::{subtag}",  # Encode category and subtag in slug
                                "label": f"{category} - {subtag}",  # Show hierarchy in label
                                "platform_id": self.platform_id,
                                "platform_name": self.platform_name,
                                "parent": category,  # Link to parent category
                                "category": category  # Store parent category for filtering
                            })

                return tags
            except Exception as e:
                print(f"Failed to fetch Platform C tags: {e}")
                # Return default categories
                return [
                    {"id": "politics", "slug": "Politics", "label": "Politics", "platform_id": self.platform_id, "platform_name": self.platform_name},
                    {"id": "crypto", "slug": "Crypto", "label": "Crypto", "platform_id": self.platform_id, "platform_name": self.platform_name},
                    {"id": "economics", "slug": "Economics", "label": "Economics", "platform_id": self.platform_id, "platform_name": self.platform_name},
                    {"id": "entertainment", "slug": "Entertainment", "label": "Entertainment", "platform_id": self.platform_id, "platform_name": self.platform_name},
                    {"id": "financials", "slug": "Financials", "label": "Financials", "platform_id": self.platform_id, "platform_name": self.platform_name}
                ]

    def _normalize_series(self, series: Dict[str, Any]) -> Dict[str, Any]:
        """
        Normalize Platform C series data to our standard format
        A series contains multiple markets (betting options)
        """
        series_ticker = series.get("series_ticker", "")
        event_title = series.get("event_title", "")
        category = series.get("category", "")

        # Extract image URL from product_metadata
        product_metadata = series.get("product_metadata", {})
        custom_image_url = product_metadata.get("custom_image_url")

        # If no custom_image_url, use Platform C's official CDN pattern
        # All series have images at: https://d1lvyva3zy5u58.cloudfront.net/series-images-webp/{TICKER}.webp
        if not custom_image_url:
            custom_image_url = f"https://d1lvyva3zy5u58.cloudfront.net/series-images-webp/{series_ticker}.webp?size=sm"

        # Get total volume for the series
        total_volume = series.get("total_volume", 0)

        # Normalize all markets within this series
        markets_data = series.get("markets", [])
        normalized_markets = []

        # Pre-compute series URL (used for each market)
        series_ticker_lower = series_ticker.lower()

        # Find earliest close_ts and latest open_ts from all markets
        end_date = None
        start_date = None

        for market in markets_data:
            # Parse market data
            ticker = market.get("ticker", "")
            yes_subtitle = market.get("yes_subtitle", "")

            # Calculate current price (use last_price or mid-price)
            last_price = market.get("last_price")
            if last_price is None:
                yes_bid = market.get("yes_bid", 0)
                yes_ask = market.get("yes_ask", 0)
                if yes_bid and yes_ask:
                    last_price = (yes_bid + yes_ask) / 2
                else:
                    last_price = yes_bid or yes_ask or 50

            # Track dates
            close_ts = market.get("close_ts")
            if close_ts:
                if not end_date or close_ts < end_date:
                    end_date = close_ts

            open_ts = market.get("open_ts")
            if open_ts:
                if not start_date or open_ts > start_date:
                    start_date = open_ts

            # Build normalized market
            # Market URL format: /markets/{series_ticker}/{event_slug}
            # Since individual markets don't have a separate page, use series URL
            normalized_markets.append({
                "ticker": ticker,
                "subtitle": yes_subtitle,
                "price": last_price,
                "outcomes": self._parse_outcomes(market),
                "url": f"https://platform_c.com/markets/{series_ticker_lower}"
            })

        # Build series URL
        # Platform C URL format: /markets/{series_ticker_lower}
        url = f"https://platform_c.com/markets/{series_ticker_lower}"

        # Build top-level outcomes for the series
        # For binary markets (1 market in series), use its outcomes directly
        # For multi-choice markets, aggregate from all markets
        if len(normalized_markets) == 1:
            # Single binary market - use its outcomes directly
            outcomes = normalized_markets[0].get("outcomes", [])
        else:
            # Multi-choice market - create outcomes from each market's Yes price
            outcomes = []
            for nm in normalized_markets:
                market_outcomes = nm.get("outcomes", [])
                yes_outcome = next((o for o in market_outcomes if o.get("name") == "Yes"), None)
                if yes_outcome:
                    outcomes.append({
                        "name": nm.get("subtitle") or nm.get("ticker", ""),
                        "price": yes_outcome.get("price", 0)
                    })

        return {
            "id": series_ticker,
            "platform": "platform_c",
            "type": "series",  # Mark this as a series, not a single market
            "title": event_title,
            "description": event_title,
            "category": category,
            "image_url": custom_image_url,
            "end_date": end_date,
            "start_date": start_date,
            "total_volume": float(total_volume),
            "markets": normalized_markets,  # List of markets within this series
            "outcomes": outcomes,  # Top-level outcomes for compare dialog
            "url": url,
            "series_ticker": series_ticker
        }

    def _normalize_market(self, market: Dict[str, Any]) -> Dict[str, Any]:
        """
        标准化市场数据格�?
        """
        # Get series context if available
        series = market.get("_series", {})

        ticker = market.get("ticker", "")
        event_title = series.get("event_title") or market.get("title", "")
        yes_subtitle = market.get("yes_subtitle", "")

        # Build title - combine event title with yes subtitle
        if yes_subtitle:
            title = f"{event_title} - {yes_subtitle}"
        else:
            title = event_title

        # Extract end date from close_ts
        end_date = None
        close_ts = market.get("close_ts")
        if close_ts:
            try:
                # close_ts is already in ISO format like "2026-01-01T15:00:00Z"
                end_date = close_ts
            except Exception as e:
                print(f"Failed to parse Platform C close_ts: {e}")

        # Extract start date from open_ts
        start_date = None
        open_ts = market.get("open_ts")
        if open_ts:
            try:
                start_date = open_ts
            except Exception as e:
                print(f"Failed to parse Platform C open_ts: {e}")

        # Calculate current price (use last_price or mid-price)
        last_price = market.get("last_price")
        if last_price is None:
            yes_bid = market.get("yes_bid", 0)
            yes_ask = market.get("yes_ask", 0)
            if yes_bid and yes_ask:
                last_price = (yes_bid + yes_ask) / 2
            else:
                last_price = yes_bid or yes_ask or 50

        # Convert price from cents to percentage (0-100)
        current_price = last_price

        # Build Platform C URL
        url = f"https://platform_c.com/markets/{ticker}"

        # Use series volume as total volume
        total_volume = series.get("total_volume", 0)

        return {
            "id": ticker,
            "platform": "platform_c",
            "title": title,
            "description": event_title,  # Use event title as description
            "category": series.get("category", ""),
            "image_url": series.get("custom_image_url"),  # Use custom_image_url from series
            "end_date": end_date,
            "start_date": start_date,
            "liquidity": 0,  # Platform C doesn't provide liquidity in search results
            "volume_24h": float(total_volume),  # Use total volume as 24h volume (Platform C doesn't provide 24h separately)
            "total_volume": float(total_volume),
            "outcomes": self._parse_outcomes(market),
            "url": url,
            "ticker": ticker,
            "score": market.get("score", 0)  # Platform C's trending score for sorting
        }

    def _parse_outcomes(self, market: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        解析市场结果选项
        Platform C markets are binary (Yes/No)
        """
        yes_bid = market.get("yes_bid", 0)
        yes_ask = market.get("yes_ask", 0)
        last_price = market.get("last_price")

        if last_price is None:
            if yes_bid and yes_ask:
                last_price = (yes_bid + yes_ask) / 2
            else:
                last_price = yes_bid or yes_ask or 50

        # Convert from cents to decimal (0-1)
        yes_price = last_price / 100
        no_price = 1 - yes_price

        return [
            {
                "name": "Yes",
                "price": yes_price,
                "bid": yes_bid / 100 if yes_bid else None,
                "ask": yes_ask / 100 if yes_ask else None
            },
            {
                "name": "No",
                "price": no_price,
                "bid": (100 - yes_ask) / 100 if yes_ask else None,
                "ask": (100 - yes_bid) / 100 if yes_bid else None
            }
        ]

    async def get_leaderboard(
        self,
        limit: int = 100,
        metric_name: str = "volume",  # volume, projected_pnl, num_markets_traded
        since_day_before: int = 0,  # 0=all time, 6=week, 22=month
        category: str = None,
    ) -> List[Dict[str, Any]]:
        """
        获取 Platform C 排行榜

        参数:
        - limit: 返回数量
        - metric_name: volume (交易量), projected_pnl (盈亏), num_markets_traded (预测数)
        - since_day_before: 0=all time, 6=week, 22=month
        - category: Sports, Politics, Crypto等
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                params = {
                    "metric_name": metric_name,
                    "limit": limit,
                    "since_day_before": since_day_before,
                }

                if category:
                    params["category"] = category

                response = await client.get(
                    f"{self.api_url}/social/leaderboard",
                    params=params,
                    headers={
                        "accept": "application/json",
                    }
                )

                response.raise_for_status()
                data = response.json()

                rank_list = data.get("rank_list", [])

                # 标准化数据格式
                normalized = [self._normalize_leaderboard_entry(entry, metric_name) for entry in rank_list]
                return normalized

            except Exception as e:
                print(f"[ERROR] Failed to fetch Platform C leaderboard: {e}")
                import traceback
                traceback.print_exc()
                return []

    def _normalize_leaderboard_entry(self, entry: Dict[str, Any], metric_name: str) -> Dict[str, Any]:
        """
        标准化排行榜条目数据
        """
        # Platform C uses nickname instead of address
        value = float(entry.get("value", 0))

        # Convert cents to dollars for pnl and volume
        if metric_name in ["projected_pnl", "volume"]:
            value = value / 100  # Platform C stores values in cents

        return {
            "rank": int(entry.get("rank", 0)),
            "nickname": entry.get("nickname", "Unknown"),
            "name": entry.get("nickname", "Unknown"),
            "profile_image": entry.get("profile_image_path", "") or None,
            "value": value,
            "volume": value if metric_name == "volume" else 0,
            "pnl": value if metric_name == "projected_pnl" else 0,
            "num_markets": int(value) if metric_name == "num_markets_traded" else 0,
            "is_anonymous": entry.get("is_anonymous", False),
            "ranking_value": value,
            "ranking_change": 0,
        }

    async def get_profile(self, nickname: str) -> Dict[str, Any]:
        """
        获取用户资料
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(
                    f"{self.api_url}/social/profile",
                    params={"nickname": nickname},
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                data = response.json()
                return data.get("social_profile", {})
            except Exception as e:
                print(f"Failed to fetch Platform C profile: {e}")
                return {}

    async def get_metrics(self, nickname: str, since_day_before: int = 0) -> Dict[str, Any]:
        """
        获取用户统计数据
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(
                    f"{self.api_url}/social/profile/metrics",
                    params={
                        "nickname": nickname,
                        "since_day_before": since_day_before
                    },
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                data = response.json()
                metrics = data.get("metrics", {})

                # Convert cents to dollars
                if "pnl" in metrics and metrics["pnl"] is not None:
                    metrics["pnl"] = metrics["pnl"] / 100
                if "volume" in metrics and metrics["volume"] is not None:
                    metrics["volume"] = metrics["volume"] / 100
                if "open_interest" in metrics and metrics["open_interest"] is not None:
                    metrics["open_interest"] = metrics["open_interest"] / 100

                return metrics
            except Exception as e:
                print(f"Failed to fetch Platform C metrics: {e}")
                return {}

    async def get_category_metrics(self, nickname: str, metric_name: str = "projected_pnl") -> List[Dict[str, Any]]:
        """
        获取用户分类统计数据
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(
                    f"{self.api_url}/social/profile/category_metric",
                    params={
                        "nickname": nickname,
                        "metric_name": metric_name
                    },
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                data = response.json()
                rank_list = data.get("rank_list", [])

                # Convert cents to dollars
                for item in rank_list:
                    if "value" in item and item["value"] is not None:
                        item["value"] = item["value"] / 100

                return rank_list
            except Exception as e:
                print(f"Failed to fetch Platform C category metrics: {e}")
                return []

    # ==================== 详情页 API ====================

    async def get_market_detail_full(self, series_ticker: str) -> Optional[Dict[str, Any]]:
        """
        获取市场完整详情（用于详情页）

        Args:
            series_ticker: 系列ticker（如 KXEPSTEIN）

        Returns:
            完整的市场详情数据
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                # 获取事件详情
                params = {
                    "series_tickers": series_ticker,
                    "single_event_per_series": "false",
                    "status": "open,unopened",
                    "page_size": 100,
                    "page_number": 1
                }

                response = await client.get(
                    f"{self.api_url}/events/",
                    params=params,
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                data = response.json()

                events = data.get("events", [])
                if not events:
                    return None

                event = events[0]
                markets = event.get("markets", [])

                # 找到主市场（通常是第一个或交易量最大的）
                main_market = markets[0] if markets else None

                # 获取图片URL - 优先用 custom_image_url，否则用 CDN 默认图
                custom_image_url = event.get("product_metadata", {}).get("custom_image_url")
                if not custom_image_url:
                    custom_image_url = f"https://d1lvyva3zy5u58.cloudfront.net/series-images-webp/{series_ticker}.webp?size=sm"

                # 构建详情页数据
                return {
                    "id": series_ticker,
                    "slug": series_ticker.lower(),
                    "platform": "platform_c",
                    "title": event.get("title", ""),
                    "description": event.get("settle_details", ""),
                    "image_url": custom_image_url,
                    "end_date": event.get("target_datetime"),
                    "url": f"https://platform_c.com/markets/{series_ticker.lower()}",
                    "category": event.get("category", ""),

                    # 价格数据（从主市场获取）
                    "outcomes": self._build_outcomes(markets),
                    "best_bid": main_market.get("yes_bid", 0) / 100 if main_market else None,
                    "best_ask": main_market.get("yes_ask", 0) / 100 if main_market else None,
                    "spread": ((main_market.get("yes_ask", 0) - main_market.get("yes_bid", 0)) / 100) if main_market else None,
                    "last_trade_price": main_market.get("last_price", 0) / 100 if main_market else None,

                    # 价格变化
                    "price_change_24h": self._calc_price_change(main_market, "previous_day_price") if main_market else None,
                    "price_change_1w": self._calc_price_change(main_market, "previous_week_price") if main_market else None,

                    # 交易量
                    "total_volume": sum(m.get("dollar_volume", 0) for m in markets),
                    "volume_24h": sum(m.get("dollar_recent_volume", 0) for m in markets),
                    "liquidity": sum(m.get("liquidity", 0) for m in markets) / 100,  # 转换为美元

                    # Platform C 特有字段
                    "event_ticker": event.get("ticker"),
                    "series_ticker": series_ticker,
                    "markets": [self._normalize_market_for_detail(m) for m in markets],
                }

            except Exception as e:
                print(f"[Platform C] Failed to get market detail for {series_ticker}: {e}")
                import traceback
                traceback.print_exc()
                return None

    def _build_outcomes(self, markets: List[Dict]) -> List[Dict[str, Any]]:
        """从市场列表构建 outcomes"""
        outcomes = []
        for m in markets:
            last_price = m.get("last_price", 0)
            # 优先使用 name，然后 yes_sub_title，最后 title
            short_name = m.get("name") or m.get("yes_sub_title") or m.get("title", "")
            outcomes.append({
                "name": short_name,
                "price": last_price / 100,
                "token_id": m.get("ticker_name"),
                "market_id": m.get("id"),
            })
        return outcomes

    def _calc_price_change(self, market: Dict, prev_field: str) -> Optional[float]:
        """计算价格变化"""
        if not market:
            return None
        last = market.get("last_price", 0)
        prev = market.get(prev_field, 0)
        if prev == 0:
            return None
        return (last - prev) / 100  # 返回差值，不是百分比

    def _normalize_market_for_detail(self, market: Dict) -> Dict[str, Any]:
        """标准化单个市场数据（用于详情页的 markets 列表）"""
        # 优先使用 name，如果为空则使用 yes_sub_title（简称）
        short_name = market.get("name") or market.get("yes_sub_title") or ""
        return {
            "id": market.get("id"),
            "ticker": market.get("ticker_name"),
            "title": market.get("title"),
            "name": short_name,
            "yes_bid": market.get("yes_bid", 0) / 100,
            "yes_ask": market.get("yes_ask", 0) / 100,
            "last_price": market.get("last_price", 0) / 100,
            "volume": market.get("dollar_volume", 0),
            "open_interest": market.get("dollar_open_interest", 0),
            "status": market.get("status"),
        }

    async def get_orderbook(self, market_ticker: str, depth: int = 20) -> Optional[Dict[str, Any]]:
        """
        获取订单簿 - 使用官方 trade-api/v2 API

        Args:
            market_ticker: 市场ticker（如 KXBTCMINY-25-2-DEC31-80000）
            depth: 订单簿深度，0=全部，1-100

        Returns:
            订单簿数据，包含 yes 和 no 两侧的买单
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(
                    f"{self.api_v2_url}/markets/{market_ticker}/orderbook",
                    params={"depth": depth} if depth > 0 else {},
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                data = response.json()

                ob = data.get("orderbook", {})
                if not ob:
                    return None

                # 官方 API 格式: {"yes": [[price_cents, qty], ...], "no": [[price_cents, qty], ...]}
                # 同时有 yes_dollars 和 no_dollars 字段
                yes_raw = ob.get("yes", [])
                no_raw = ob.get("no", [])
                yes_dollars = ob.get("yes_dollars", [])
                no_dollars = ob.get("no_dollars", [])

                # 转换为标准格式
                bids = []  # Yes 买单
                asks = []  # No 买单转换为 Yes 卖单

                # Yes 买单 - 直接使用
                for i, item in enumerate(yes_raw):
                    price_cents = item[0]
                    size = item[1]
                    # 优先使用 dollars 字段
                    if i < len(yes_dollars):
                        price = float(yes_dollars[i][0])
                    else:
                        price = price_cents / 100
                    bids.append({"price": price, "size": size})

                # No 买单 - 转换为 Yes 卖单 (Yes卖价 = 1 - No买价)
                for i, item in enumerate(no_raw):
                    price_cents = item[0]
                    size = item[1]
                    if i < len(no_dollars):
                        no_price = float(no_dollars[i][0])
                    else:
                        no_price = price_cents / 100
                    # No买单@70¢ = Yes卖单@30¢
                    yes_ask_price = 1 - no_price
                    asks.append({"price": yes_ask_price, "size": size})

                # 排序: bids 从高到低，asks 从低到高
                bids.sort(key=lambda x: x["price"], reverse=True)
                asks.sort(key=lambda x: x["price"])

                # 计算 spread 和 mid_price
                best_bid = bids[0]["price"] if bids else 0
                best_ask = asks[0]["price"] if asks else 1

                return {
                    "market_ticker": market_ticker,
                    "bids": bids,
                    "asks": asks,
                    "spread": round(best_ask - best_bid, 4),
                    "mid_price": round((best_bid + best_ask) / 2, 4),
                    "tick_size": 0.01,
                    "min_order_size": 1,
                    # 新增: 原始 No 侧数据（方便前端展示）
                    "no_bids": [{"price": float(no_dollars[i][0]) if i < len(no_dollars) else no_raw[i][0]/100,
                                 "size": no_raw[i][1]} for i in range(len(no_raw))],
                }

            except Exception as e:
                print(f"[Platform C] Failed to get orderbook for {market_ticker}: {e}")
                return None

    async def get_recent_trades(self, series_ticker: str, limit: int = 50, ticker: str = None, max_pages: int = 3) -> Dict[str, Any]:
        """
        获取最近交易，支持分页和按ticker过滤
        使用并行请求加速多页获取

        Args:
            series_ticker: 系列ticker（如 HOUSETN7S）
            limit: 返回数量
            ticker: 可选，按子市场ticker过滤（如 KXNFLPLAYOFF-26-CHI）
            max_pages: 最大分页数（默认3页，即300条）

        Returns:
            交易列表
        """
        import asyncio

        def parse_trade(t):
            price = float(t.get("price_dollars", "0")) if t.get("price_dollars") else t.get("price", 0) / 100
            count = t.get("count", 1)
            value = price * count
            taker_side = t.get("taker_side", "yes")
            return {
                "trade_id": t.get("trade_id"),
                "price": price,
                "value": value,
                "shares": count,
                "side": "BUY" if taker_side == "yes" else "SELL",
                "outcome": "Yes" if taker_side == "yes" else "No",
                "timestamp": t.get("create_date"),
                "ticker": t.get("ticker"),
                "trader": {
                    "name": t.get("taker_nickname") or t.get("maker_nickname") or "Anonymous",
                    "wallet": t.get("taker_social_id") or t.get("maker_social_id") or "",
                },
            }

        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                # 如果没有ticker过滤，只获取第一页
                if not ticker:
                    response = await client.get(
                        f"{self.api_url}/social/trades",
                        params={"series_ticker": series_ticker},
                        headers={"accept": "application/json"}
                    )
                    response.raise_for_status()
                    data = response.json()
                    trades = [parse_trade(t) for t in data.get("trades", [])[:limit]]
                    return {"series_ticker": series_ticker, "count": len(trades), "trades": trades}

                # 有ticker过滤时，先获取第一页拿到cursor
                response = await client.get(
                    f"{self.api_url}/social/trades",
                    params={"series_ticker": series_ticker},
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                first_data = response.json()
                all_trades = [parse_trade(t) for t in first_data.get("trades", [])]
                first_cursor = first_data.get("cursor")

                # 检查第一页是否已有足够的目标交易
                filtered = [t for t in all_trades if t.get("ticker") == ticker]
                if len(filtered) >= limit or not first_cursor:
                    return {"series_ticker": series_ticker, "count": len(filtered[:limit]), "trades": filtered[:limit]}

                # 并行获取后续页面（需要cursor链，但我们可以尝试并行获取几页）
                # 由于cursor是链式的，我们改用快速顺序获取
                cursor = first_cursor
                for _ in range(max_pages - 1):
                    if not cursor:
                        break
                    response = await client.get(
                        f"{self.api_url}/social/trades",
                        params={"series_ticker": series_ticker, "cursor": cursor},
                        headers={"accept": "application/json"}
                    )
                    response.raise_for_status()
                    data = response.json()
                    page_trades = data.get("trades", [])
                    if not page_trades:
                        break
                    all_trades.extend([parse_trade(t) for t in page_trades])
                    cursor = data.get("cursor")

                    # 检查是否已有足够的目标交易
                    filtered = [t for t in all_trades if t.get("ticker") == ticker]
                    if len(filtered) >= limit:
                        break

                # 最终过滤
                filtered = [t for t in all_trades if t.get("ticker") == ticker]
                return {"series_ticker": series_ticker, "count": len(filtered[:limit]), "trades": filtered[:limit]}

            except Exception as e:
                print(f"[Platform C] Failed to get trades for {series_ticker}: {e}")
                return {"series_ticker": series_ticker, "count": 0, "trades": [], "error": str(e)}

    async def get_price_history(
        self,
        series_ticker: str,
        market_id: str,
        start_ts: int = None,
        end_ts: int = None,
        period_interval: int = 60  # 分钟
    ) -> Dict[str, Any]:
        """
        获取价格历史

        Args:
            series_ticker: 系列ticker（如 HOUSETN7S）
            market_id: 市场UUID
            start_ts: 开始时间戳（秒）
            end_ts: 结束时间戳（秒）
            period_interval: 时间间隔（分钟）

        Returns:
            价格历史数据
        """
        import time

        if not end_ts:
            end_ts = int(time.time())
        if not start_ts:
            start_ts = end_ts - 7 * 24 * 3600  # 默认7天

        # Platform C API 要求时间戳必须对齐到整小时边界
        end_ts = (end_ts // 3600) * 3600
        start_ts = (start_ts // 3600) * 3600

        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(
                    f"{self.api_url}/series/{series_ticker}/markets/{market_id}/forecast_history",
                    params={
                        "start_ts": start_ts,
                        "end_ts": end_ts,
                        "period_interval": period_interval,
                        "candlestick_function": "mean_price"
                    },
                    headers={"accept": "application/json"}
                )
                response.raise_for_status()
                data = response.json()

                history = []
                for item in data.get("forecast_history", []):
                    # numerical_forecast 已经是百分比值(如61.99)，转换为0-1小数
                    price = item.get("numerical_forecast", 0) / 100
                    history.append({
                        "timestamp": item.get("end_period_ts"),
                        "price": price,
                    })

                # 按时间排序
                history.sort(key=lambda x: x["timestamp"])

                return {
                    "series_ticker": series_ticker,
                    "market_id": market_id,
                    "start_ts": start_ts,
                    "end_ts": end_ts,
                    "period_interval": period_interval,
                    "count": len(history),
                    "history": history,
                }

            except Exception as e:
                print(f"[Platform C] Failed to get price history for {series_ticker}/{market_id}: {e}")
                return {
                    "series_ticker": series_ticker,
                    "market_id": market_id,
                    "count": 0,
                    "history": [],
                    "error": str(e)
                }

