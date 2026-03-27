"""
Platform B.Trade Platform Adapter
"""
import httpx
from typing import Optional, List, Dict, Any
from app.config import get_settings

settings = get_settings()


class Platform BAdapter:
    """Platform B.Trade API Adapter"""

    # Required class attributes for adapter registry
    platform_id: str = "platform_b"
    platform_name: str = "Platform B.Trade"

    def __init__(self):
        self.base_url = "https://proxy.platform_b.trade:8443"
        self.api_key = settings.platform_b_api_key
        self.chain_id = settings.platform_b_chain_id
        # Use frontend API for richer data (has images)
        self.frontend_api_url = "https://proxy.platform_b.trade:8443/api/bsc/api/v2/topic"

    def _get_headers(self) -> Dict[str, str]:
        """Get request headers with API key"""
        headers = {
            "Content-Type": "application/json",
        }
        if self.api_key:
            headers["apikey"] = self.api_key
        return headers

    async def get_markets(
        self,
        limit: int = 200,
        page: int = 1,
        status: str = None,  # Changed: fetch all markets by default
        offset: int = 0,
        order_by: str = "volume24hr",
        search: str = None,
        tag_slug: str = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        Get markets list using frontend API (has images).

        order_by options:
        - volume24hr: Sort by trading volume (indicatorType=2)
        - startDate: Sort by newest/latest (indicatorType=0)
        - endDate: Sort by ending soon
        - liquidity: Sort by liquidity
        """
        import asyncio

        async with httpx.AsyncClient(trust_env=True, timeout=30.0, verify=False) as client:
            try:
                all_markets = []
                per_page = 20  # Platform B API limits actual results per page

                # Map order_by to Platform B's indicatorType
                # indicatorType=0: newest (最新)
                # indicatorType=2: hot/volume (热门)
                indicator_type = 0 if order_by == "startDate" else 2

                # Use frontend API which has thumbnailUrl
                # Match official API parameters exactly
                # Note: Platform B API's keywords parameter doesn't work reliably,
                # so we'll fetch more markets and filter client-side
                params = {
                    "page": 1,
                    "limit": per_page,
                    "chainId": 56,
                    "sortBy": 1,  # Sort by volume
                    "isShow": 1,
                    "topicType": 2,  # Important: official API uses this
                    "indicatorType": indicator_type,  # 0=newest, 2=hot/volume
                    "labelId": tag_slug or "",
                    # Don't use keywords parameter - it doesn't work
                    # "keywords": search or "",
                }
                # Status: 2 = activated
                if status == "activated" or status is None:
                    params["status"] = 2

                response = await client.get(
                    self.frontend_api_url,
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    },
                    params=params
                )
                response.raise_for_status()
                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B API error: {data.get('errmsg', 'Unknown error')}")
                    return []

                total = data.get("result", {}).get("total", 0)
                markets = data.get("result", {}).get("list", [])
                actual_per_page = len(markets) if markets else per_page
                all_markets.extend(markets)

                # Fetch all remaining pages until we get empty result or reach limit
                if actual_per_page > 0 and len(all_markets) < limit:
                    # Estimate max pages needed
                    max_pages = min(20, (limit + actual_per_page - 1) // actual_per_page)

                    page_tasks = []
                    for p in range(2, max_pages + 1):
                        page_tasks.append(self._fetch_market_page_frontend(client, p, actual_per_page, params))

                    page_results = await asyncio.gather(*page_tasks, return_exceptions=True)

                    for result in page_results:
                        if result and not isinstance(result, Exception) and len(result) > 0:
                            all_markets.extend(result)
                        elif not result or len(result) == 0:
                            # Stop if we get empty page
                            break

                # Normalize all markets (frontend API format)
                normalized = [self._normalize_market_frontend(m) for m in all_markets]

                # Client-side search filtering (since Platform B API keywords don't work)
                if search:
                    search_lower = search.lower()
                    filtered = []
                    for market in normalized:
                        # Search in title and description
                        title = market.get('title', '').lower()
                        description = market.get('description', '').lower()
                        if search_lower in title or search_lower in description:
                            filtered.append(market)
                    print(f"[Platform B Search] Query: '{search}', Before filter: {len(normalized)}, After filter: {len(filtered)}")
                    normalized = filtered

                # Limit results after filtering
                normalized = normalized[:limit]

                return normalized

            except Exception as e:
                print(f"Failed to fetch Platform B markets: {e}")
                import traceback
                traceback.print_exc()
                return []

    async def _fetch_market_page_frontend(
        self,
        client: httpx.AsyncClient,
        page: int,
        limit: int,
        base_params: dict
    ) -> List[Dict[str, Any]]:
        """Fetch a single page of markets from frontend API"""
        try:
            params = {**base_params, "page": page, "limit": limit}

            response = await client.get(
                self.frontend_api_url,
                headers={
                    "accept": "application/json",
                    "x-device-kind": "web"
                },
                params=params
            )
            response.raise_for_status()
            data = response.json()

            if data.get("errno") == 0:
                return data.get("result", {}).get("list", [])
            return []
        except Exception as e:
            print(f"Failed to fetch page {page}: {e}")
            return []

    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取市场详情

        Args:
            market_id: 市场ID (格式: "platform_b_{topicId}" 或 "{topicId}")

        Returns:
            Market detail dictionary or None
        """
        # Extract topicId from market_id
        # Convert to string first in case market_id is an integer
        market_id_str = str(market_id)
        topic_id = market_id_str.replace("platform_b_", "") if "platform_b_" in market_id_str else market_id_str

        async with httpx.AsyncClient(trust_env=True, timeout=15.0, verify=False) as client:
            try:
                # Platform B API's topic_id filter doesn't work reliably
                # We need to fetch markets and find by topicId
                # First try to fetch a few pages to find the market
                target_topic_id = int(topic_id) if topic_id.isdigit() else topic_id

                for page in range(1, 10):  # Search up to 10 pages
                    response = await client.get(
                        f"{self.frontend_api_url}",
                        headers={
                            "accept": "application/json",
                            "x-device-kind": "web"
                        },
                        params={
                            "page": page,
                            "limit": 20,
                            "chainId": 56,
                            "sortBy": 1,
                            "isShow": 1,
                            "topicType": 2,
                            "indicatorType": 2,
                            "status": 2
                        }
                    )
                    response.raise_for_status()
                    data = response.json()

                    if data.get("errno") != 0:
                        continue

                    markets = data.get("result", {}).get("list", [])
                    if not markets:
                        break  # No more markets

                    # Find market by topicId
                    for market in markets:
                        if market.get("topicId") == target_topic_id:
                            # Found it! Normalize and return
                            return self._normalize_market_frontend(market)

                # Market not found in active markets
                return None

            except Exception as e:
                print(f"Failed to fetch Platform B market detail for {topic_id}: {e}")
                import traceback
                traceback.print_exc()
                return None

    async def get_price(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取价格信息

        Args:
            market_id: 市场ID (不包含平台前缀)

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
                    "yes_bid": yes_outcome.get("price"),
                    "yes_ask": yes_outcome.get("price"),
                    "last_price": yes_outcome.get("price"),
                    "price_delta": 0
                }
            elif len(outcomes) == 1:
                return {
                    "yes_bid": outcomes[0].get("price"),
                    "yes_ask": outcomes[0].get("price"),
                    "last_price": outcomes[0].get("price"),
                    "price_delta": 0
                }
            return None
        except Exception as e:
            print(f"Failed to fetch Platform B price for {market_id}: {e}")
            return None

    async def get_tags(self) -> List[Dict[str, Any]]:
        """
        获取平台标签列表 (Platform B称为labels)
        """
        async with httpx.AsyncClient(trust_env=True, timeout=10.0, verify=False) as client:
            try:
                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/label",
                    params={"is_show": 1},
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    }
                )
                response.raise_for_status()
                data = response.json()

                if data.get("errno") == 0:
                    labels = data.get("result", {}).get("label_list", [])
                    return [
                        {
                            "id": label.get("label_id"),
                            "slug": str(label.get("label_id")),  # Platform B uses label_id as slug
                            "label": label.get("label_name", ""),
                            "platform_id": self.platform_id,
                            "platform_name": self.platform_name
                        }
                        for label in labels
                    ]
                return []
            except Exception as e:
                print(f"Failed to fetch Platform B labels: {e}")
                return []

    def _normalize_market_detail(self, market: Dict[str, Any]) -> Dict[str, Any]:
        """
        Normalize market data from detail API (/mutil endpoint)
        Uses yesMarketPrice/noMarketPrice from childList
        """
        topic_id = str(market.get("topicId", ""))
        market_title = market.get("title", "")

        # Get token IDs
        yes_token_id = market.get("yesPos", "")
        no_token_id = market.get("noPos", "")

        # Get image from thumbnailUrl
        image_url = market.get("thumbnailUrl", "")

        # Check if multi-choice market (has childList)
        child_list = market.get("childList")
        is_multi = child_list is not None and len(child_list) > 0

        # Build URL with type=multi for multi-choice markets
        if is_multi:
            url = f"https://app.platform_b.trade/detail?topicId={topic_id}&type=multi"
        else:
            url = f"https://app.platform_b.trade/detail?topicId={topic_id}"

        # Detect category
        category = self._detect_category({"marketTitle": market_title, "description": market.get("abstract", "")})

        # Parse outcomes with prices from detail API
        outcomes = []

        if is_multi and child_list:
            # Multi-choice market: extract options from childList
            # Detail API uses yesMarketPrice instead of yesBuyPrice
            for child in child_list:
                # Use yesMarketPrice from detail API
                price_str = child.get("yesMarketPrice", "0")
                try:
                    child_price = float(price_str) if price_str else 0
                except (ValueError, TypeError):
                    child_price = 0
                child_title = child.get("title", "Option")
                child_token_id = child.get("yesPos", "")
                outcomes.append({
                    "name": child_title,
                    "token_id": child_token_id,
                    "price": child_price
                })
            # Sort by price descending to show leading option first
            outcomes.sort(key=lambda x: x["price"], reverse=True)
        else:
            # Binary market: Yes/No
            # Use yesMarketPrice/noMarketPrice from detail API
            yes_price = float(market.get("yesMarketPrice", 0)) if market.get("yesMarketPrice") else 0
            no_price = float(market.get("noMarketPrice", 0)) if market.get("noMarketPrice") else 0

            if yes_token_id:
                outcomes.append({
                    "name": market.get("yesLabel", "Yes"),
                    "token_id": yes_token_id,
                    "price": yes_price
                })
            if no_token_id:
                outcomes.append({
                    "name": market.get("noLabel", "No"),
                    "token_id": no_token_id,
                    "price": no_price
                })

        # Get volume - Platform B API provides volume24h and volume7d
        total_volume = float(market.get("volume", 0)) if market.get("volume") else 0
        volume_24h = float(market.get("volume24h", 0)) if market.get("volume24h") else total_volume
        volume_7d = float(market.get("volume7d", 0)) if market.get("volume7d") else total_volume
        liquidity = total_volume  # Use total volume as liquidity estimate

        # Parse end_date from cutoffTime timestamp (seconds, not milliseconds)
        end_date = None
        cutoff_time = market.get("cutoffTime")
        if cutoff_time and cutoff_time > 0:  # cutoffTime=0 means no deadline
            # Convert second timestamp to ISO format
            from datetime import datetime
            end_date = datetime.fromtimestamp(cutoff_time).isoformat() + "Z"

        return {
            "id": f"platform_b_{topic_id}",
            "platform": "platform_b",
            "title": market_title,
            "description": market.get("abstract", "") or market.get("rules", ""),
            "category": category,
            "image_url": image_url if image_url else None,
            "end_date": end_date,
            "liquidity": liquidity,
            "volume_24h": volume_24h,
            "volume_7d": volume_7d,
            "total_volume": total_volume,
            "token_id": yes_token_id,
            "outcomes": outcomes,
            "url": url,
            "condition_id": market.get("conditionId", ""),
            "event_title": market_title,
            "chain_id": market.get("chainId", self.chain_id)
        }

    def _normalize_market_frontend(self, market: Dict[str, Any]) -> Dict[str, Any]:
        """
        Normalize market data from frontend API format (list API)
        Uses yesBuyPrice/noBuyPrice
        """
        topic_id = str(market.get("topicId", ""))  # Frontend uses topicId
        market_title = market.get("title", "")

        # Get token IDs from frontend API format (yesPos/noPos)
        yes_token_id = market.get("yesPos", "")
        no_token_id = market.get("noPos", "")

        # Get image from thumbnailUrl
        image_url = market.get("thumbnailUrl", "")

        # Check if multi-choice market (has childList)
        child_list = market.get("childList")
        is_multi = child_list is not None and len(child_list) > 0

        # Build URL with type=multi for multi-choice markets
        if is_multi:
            url = f"https://app.platform_b.trade/detail?topicId={topic_id}&type=multi"
        else:
            url = f"https://app.platform_b.trade/detail?topicId={topic_id}"

        # Detect category
        category = self._detect_category({"marketTitle": market_title, "description": market.get("abstract", "")})

        # Parse outcomes with prices from frontend API
        outcomes = []

        if is_multi and child_list:
            # Multi-choice market: extract options from childList
            for child in child_list:
                # Use yesMarketPrice (market price) instead of yesBuyPrice (buy price with spread)
                # Fall back to yesBuyPrice if yesMarketPrice not available
                price_str = child.get("yesMarketPrice") or child.get("yesBuyPrice", "0")
                try:
                    child_price = float(price_str) if price_str else 0
                except (ValueError, TypeError):
                    child_price = 0
                child_title = child.get("title", "Option")
                child_token_id = child.get("yesPos", "")
                outcomes.append({
                    "name": child_title,
                    "token_id": child_token_id,
                    "price": child_price
                })
            # Sort by price descending to show leading option first
            outcomes.sort(key=lambda x: x["price"], reverse=True)
        else:
            # Binary market: Yes/No
            # Use yesMarketPrice/noMarketPrice (market price) instead of yesBuyPrice/noBuyPrice (buy price with spread)
            yes_price = float(market.get("yesMarketPrice") or market.get("yesBuyPrice", 0) or 0)
            no_price = float(market.get("noMarketPrice") or market.get("noBuyPrice", 0) or 0)

            if yes_token_id:
                outcomes.append({
                    "name": market.get("yesLabel", "Yes"),
                    "token_id": yes_token_id,
                    "price": yes_price
                })
            if no_token_id:
                outcomes.append({
                    "name": market.get("noLabel", "No"),
                    "token_id": no_token_id,
                    "price": no_price
                })

        # Get volume - Platform B list API provides volume24h and volume7d
        total_volume = float(market.get("volume", 0)) if market.get("volume") else 0
        volume_24h = float(market.get("volume24h", 0)) if market.get("volume24h") else total_volume
        volume_7d = float(market.get("volume7d", 0)) if market.get("volume7d") else total_volume
        liquidity = total_volume  # Use total volume as liquidity estimate

        # Parse end_date from cutoffTime timestamp (seconds, not milliseconds)
        end_date = None
        cutoff_time = market.get("cutoffTime")
        if cutoff_time and cutoff_time > 0:  # cutoffTime=0 means no deadline
            # Convert second timestamp to ISO format
            from datetime import datetime
            end_date = datetime.fromtimestamp(cutoff_time).isoformat() + "Z"

        return {
            "id": f"platform_b_{topic_id}",
            "platform": "platform_b",
            "title": market_title,
            "description": market.get("abstract", "") or market.get("rules", ""),
            "category": category,
            "image_url": image_url if image_url else None,
            "end_date": end_date,  # Now includes parsed end date
            "liquidity": liquidity,
            "volume_24h": volume_24h,
            "volume_7d": volume_7d,
            "total_volume": total_volume,
            "token_id": yes_token_id,
            "outcomes": outcomes,
            "url": url,
            "condition_id": market.get("conditionId", ""),
            "event_title": market_title,
            "chain_id": market.get("chainId", self.chain_id)
        }

    def _detect_category(self, market: Dict[str, Any]) -> str:
        """
        Detect category from market content
        """
        title = market.get("marketTitle", "").lower()
        description = market.get("description", "").lower()
        text = f"{title} {description}"

        # Crypto keywords
        crypto_keywords = ["bitcoin", "btc", "eth", "ethereum", "crypto", "token", "solana", "doge", "xrp", "coin", "defi", "nft", "bnb"]
        if any(k in text for k in crypto_keywords):
            return "crypto"

        # Sports keywords
        sports_keywords = ["nfl", "nba", "mlb", "nhl", "soccer", "football", "basketball", "baseball", "game", "match", "team"]
        if any(k in text for k in sports_keywords):
            return "sports"

        # Politics keywords - check before science to avoid false matches
        politics_keywords = ["trump", "biden", "election", "president", "congress", "senate", "democrat", "republican", "vote", "fed", "tariff", "russia", "ukraine", "ceasefire", "war", "military", "government", "policy", "politician"]
        if any(k in text for k in politics_keywords):
            return "politics"

        # Entertainment keywords
        entertainment_keywords = ["movie", "oscar", "grammy", "emmy", "film", "album", "song", "actor", "actress", "celebrity", "searched person", "famous", "viral"]
        if any(k in text for k in entertainment_keywords):
            return "entertainment"

        # Science/Tech keywords - be more specific to avoid false matches
        science_keywords = ["spacex", "nasa", "tesla", "apple", "microsoft", "technology", "science", "research", "ai model", "artificial intelligence", "machine learning"]
        if any(k in text for k in science_keywords):
            return "science"

        return "other"

    async def get_leaderboard(
        self,
        limit: int = 100,
        data_type: str = "volume",  # volume, profit, points
        period: int = 0,  # 0=all, 1=24h, 7=7d, 30=30d
    ) -> List[Dict[str, Any]]:
        """
        Get Platform B leaderboard
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                params = {
                    "limit": limit,
                    "dataType": data_type,
                    "chainId": self.chain_id,
                    "period": period,
                }

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/leaderboard",
                    params=params,
                )
                response.raise_for_status()
                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B API error: {data.get('errmsg')}")
                    return []

                traders = []
                for trader in data.get("result", {}).get("list", []):
                    traders.append({
                        "address": trader.get("walletAddress"),
                        "name": trader.get("userName", "Unknown"),
                        "avatar": trader.get("avatar"),
                        "ranking_value": trader.get("rankingValue"),
                        "ranking_change": trader.get("rankingChange", 0),
                        "rank": trader.get("id", 0) + 1,
                        "twitter_username": trader.get("xUsername"),
                        "twitter_id": trader.get("xUserId"),
                    })

                return traders
            except Exception as e:
                print(f"Failed to fetch Platform B leaderboard: {e}")
                return []

    async def get_portfolio(
        self,
        wallet_address: str,
        page: int = 1,
        limit: int = 100,
    ) -> Dict[str, Any]:
        """
        Get user portfolio by wallet address
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                params = {
                    "page": page,
                    "limit": limit,
                    "walletAddress": wallet_address,
                    "chainId": self.chain_id,
                }

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/portfolio",
                    params=params,
                )
                response.raise_for_status()
                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B API error: {data.get('errmsg')}")
                    return {"positions": [], "total": 0}

                positions = []
                for pos in data.get("result", {}).get("list", []):
                    positions.append({
                        "market_title": pos.get("topicTitle", "Unknown"),
                        "multi_title": pos.get("mutilTitle", ""),
                        "outcome": pos.get("outcome", ""),
                        "outcome_side": pos.get("outcomeSide", 0),
                        "token_amount": pos.get("tokenAmount", "0"),
                        "position_avg_price": pos.get("positionAvgPrice", "0"),
                        "last_price": pos.get("lastPrice", "0"),
                        "value": pos.get("value", "0"),
                        "profit": pos.get("profit", "0"),
                        "profit_rate": pos.get("profitRate", "0"),
                        "market_status": pos.get("topicStatus", 0),
                        "condition_id": pos.get("conditionId", ""),
                        "market_id": pos.get("topicId", 0),
                    })

                return {
                    "positions": positions,
                    "total": data.get("result", {}).get("total", 0),
                }
            except Exception as e:
                print(f"Failed to fetch Platform B portfolio: {e}")
                return {"positions": [], "total": 0}

    async def get_user_profile(
        self,
        wallet_address: str,
    ) -> Dict[str, Any]:
        """
        Get user profile with statistics
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                params = {
                    "chainId": self.chain_id,
                }

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/user/{wallet_address}/profile",
                    params=params,
                )
                response.raise_for_status()
                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B API error: {data.get('errmsg')}")
                    return {}

                result = data.get("result", {})
                return {
                    "volume": result.get("Volume", "0"),
                    "volume_inc_rate": result.get("VolumeIncRate", "0"),
                    "total_profit": result.get("totalProfit", "0"),
                    "profit_inc_rate": result.get("profitIncRate", "0"),
                    "net_worth": result.get("netWorth", "0"),
                    "portfolio": result.get("portfolio", "0"),
                    "follower": result.get("follower", 0),
                    "following": result.get("following", 0),
                    "followed": result.get("followed", False),
                    "rank_the_week": result.get("rankTheWeek", 0),
                    "user_name": result.get("userName", "Unknown"),
                    "avatar_url": result.get("avatarUrl", ""),
                    "twitter_username": result.get("xUsername", ""),
                    "twitter_id": result.get("xUserId", ""),
                    "introduction": result.get("introduction", ""),
                }
            except Exception as e:
                print(f"Failed to fetch Platform B user profile: {e}")
                return {}

    async def get_price_history(
        self,
        token_id: str,
        question_id: str,
        period: str = "1h",
        timeframe: str = "1w"
    ) -> Dict[str, Any]:
        """
        获取详细价格历史 (K线数据)

        Args:
            token_id: 代币 ID (yesPos)
            question_id: 问题/条件 ID (conditionId)
            period: K线周期 ("1min", "5min", "15min", "30min", "1h", "4h", "1d", "1w")
            timeframe: 时间范围 ("1d", "1w", "1m", "3m", "all")

        Returns:
            价格历史数据
        """
        import time

        # 计算时间范围
        now = int(time.time())
        timeframe_map = {
            "1d": (now - 24 * 3600, "15min", 96),       # 15分钟周期，96个点
            "1w": (now - 7 * 24 * 3600, "1h", 168),     # 1小时周期，168个点
            "1m": (now - 30 * 24 * 3600, "4h", 180),    # 4小时周期，180个点
            "3m": (now - 90 * 24 * 3600, "1d", 90),     # 1天周期，90个点
            "all": (now - 365 * 24 * 3600, "1d", 365),  # 1天周期，365个点
        }

        start_time, period, size = timeframe_map.get(timeframe, timeframe_map["1w"])

        async with httpx.AsyncClient(trust_env=False, timeout=30.0, verify=False) as client:
            try:
                # K-line API requires question_id parameter
                params = {
                    "symbol": token_id,
                    "period": period,
                    "start_time": start_time,
                    "end_time": now,
                    "size": size,
                    "chainId": self.chain_id,
                    "question_id": question_id,
                    "symbol_types": 0  # 0 for YES token
                }

                print(f"[Platform B K-line] Requesting: symbol={token_id[:50]}..., question_id={question_id[:50]}...")

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/order/kline",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    },
                    params=params
                )

                # Don't raise for status - handle errors gracefully
                if response.status_code != 200:
                    print(f"[Platform B K-line] HTTP {response.status_code}: {response.text[:200]}")
                    return {"history": [], "error": f"HTTP {response.status_code}"}
                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B K-line API error: {data.get('errmsg', 'Unknown error')}")
                    return {"history": [], "error": data.get("errmsg")}

                kline_data = data.get("result", {}).get("data", [])

                # 转换为标准格式
                history = []
                for kline in kline_data:
                    if kline.get("id") and kline.get("close"):
                        try:
                            history.append({
                                "timestamp": kline["id"],
                                "price": float(kline["close"]),
                                "open": float(kline.get("open", kline["close"])),
                                "high": float(kline.get("high", kline["close"])),
                                "low": float(kline.get("low", kline["close"])),
                                "volume": float(kline.get("vol", 0))
                            })
                        except (ValueError, TypeError):
                            pass

                # 按时间排序（从旧到新）
                history.sort(key=lambda x: x["timestamp"])

                return {
                    "token_id": token_id,
                    "period": period,
                    "timeframe": timeframe,
                    "count": len(history),
                    "history": history
                }

            except Exception as e:
                print(f"Failed to fetch Platform B price history: {e}")
                import traceback
                traceback.print_exc()
                return {"history": [], "error": str(e)}

    async def get_orderbook(
        self,
        token_id: str,
        question_id: str,
        symbol_type: int = 0
    ) -> Dict[str, Any]:
        """
        获取订单簿数据

        Args:
            token_id: 代币 ID (yesPos 或 noPos)
            question_id: 问题/条件 ID (conditionId)
            symbol_type: 0 for YES, 1 for NO

        Returns:
            订单簿数据
        """
        async with httpx.AsyncClient(trust_env=False, timeout=30.0, verify=False) as client:
            try:
                # Note: Platform B API returns empty orderbook when question_id is passed
                # Only pass symbol, chainId, and symbol_types
                params = {
                    "symbol": token_id,
                    "chainId": self.chain_id,
                    "symbol_types": symbol_type
                }

                print(f"[Platform B Orderbook] Requesting: symbol={token_id[:30]}...")

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/order/market/depth",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    },
                    params=params
                )

                # Handle errors gracefully
                if response.status_code != 200:
                    print(f"[Platform B Orderbook] HTTP {response.status_code}: {response.text[:200]}")
                    return {"bids": [], "asks": [], "error": f"HTTP {response.status_code}"}

                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B orderbook API error: {data.get('errmsg', 'Unknown error')}")
                    return {"bids": [], "asks": [], "error": data.get("errmsg")}

                result = data.get("result", {})

                # 解析买单 (bids) - 价格从高到低
                bids = []
                for bid in result.get("bids", []):
                    if isinstance(bid, list) and len(bid) >= 2:
                        try:
                            price = float(bid[0])
                            size = float(bid[1])
                            bids.append({"price": price, "size": size})
                        except (ValueError, TypeError):
                            pass
                bids.sort(key=lambda x: x["price"], reverse=True)

                # 解析卖单 (asks) - 价格从低到高
                asks = []
                for ask in result.get("asks", []):
                    if isinstance(ask, list) and len(ask) >= 2:
                        try:
                            price = float(ask[0])
                            size = float(ask[1])
                            asks.append({"price": price, "size": size})
                        except (ValueError, TypeError):
                            pass
                asks.sort(key=lambda x: x["price"])

                # 计算最佳买卖价和价差
                best_bid = bids[0]["price"] if bids else 0
                best_ask = asks[0]["price"] if asks else 1
                spread = best_ask - best_bid if best_bid > 0 and best_ask < 1 else 0
                mid_price = (best_bid + best_ask) / 2 if best_bid > 0 and best_ask < 1 else 0

                # Get last_price from API response
                last_price = 0
                try:
                    last_price = float(result.get("last_price", 0))
                except (ValueError, TypeError):
                    pass

                # Determine pricing type based on orderbook data
                # If there are bids/asks, it's a hybrid orderbook
                # If empty, it's pure AMM pricing
                has_orderbook = len(bids) > 0 or len(asks) > 0
                pricing_type = "orderbook" if has_orderbook else "amm"

                return {
                    "token_id": token_id,
                    "bids": bids[:20],  # 限制深度
                    "asks": asks[:20],
                    "best_bid": best_bid,
                    "best_ask": best_ask,
                    "spread": spread,
                    "mid_price": mid_price,
                    "last_price": last_price,
                    "pricing_type": pricing_type,
                    "timestamp": result.get("ts")
                }

            except Exception as e:
                print(f"Failed to fetch Platform B orderbook: {e}")
                import traceback
                traceback.print_exc()
                return {"bids": [], "asks": [], "error": str(e)}

    async def get_single_topic_detail(self, topic_id: str) -> Optional[Dict[str, Any]]:
        """
        获取单个主题详情（使用单个主题 API，返回更多 K 线数据点）

        Args:
            topic_id: 市场ID (格式: "platform_b_{topicId}" 或 "{topicId}")

        Returns:
            原始 API 响应数据或 None
        """
        topic_id_str = str(topic_id)
        topic_id_clean = topic_id_str.replace("platform_b_", "") if "platform_b_" in topic_id_str else topic_id_str

        async with httpx.AsyncClient(trust_env=False, timeout=15.0, verify=False) as client:
            try:
                # Use the single topic endpoint for more kline data
                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/topic/{topic_id_clean}",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    }
                )

                if response.status_code != 200:
                    print(f"[Platform B Single Topic] HTTP {response.status_code}")
                    return None

                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B single topic API error: {data.get('errmsg', 'Unknown error')}")
                    return None

                return data.get("result", {}).get("data", {})

            except Exception as e:
                print(f"Failed to fetch Platform B single topic for {topic_id_clean}: {e}")
                import traceback
                traceback.print_exc()
                return None

    async def get_holders(
        self,
        topic_id: str,
        holder_type: str = "yes",  # "yes" or "no"
        page: int = 1,
        limit: int = 50
    ) -> Dict[str, Any]:
        """
        获取持仓者列表

        Args:
            topic_id: 市场ID
            holder_type: "yes" 或 "no"
            page: 页码
            limit: 每页数量

        Returns:
            持仓者数据
        """
        topic_id_str = str(topic_id)
        topic_id_clean = topic_id_str.replace("platform_b_", "") if "platform_b_" in topic_id_str else topic_id_str

        async with httpx.AsyncClient(trust_env=False, timeout=15.0, verify=False) as client:
            try:
                params = {
                    "type": holder_type,
                    "chainId": self.chain_id,
                    "page": page,
                    "limit": limit
                }

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/topic/{topic_id_clean}/holder",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    },
                    params=params
                )

                if response.status_code != 200:
                    print(f"[Platform B Holders] HTTP {response.status_code}")
                    return {"holders": [], "total": 0, "error": f"HTTP {response.status_code}"}

                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B holders API error: {data.get('errmsg', 'Unknown error')}")
                    return {"holders": [], "total": 0, "error": data.get("errmsg")}

                result = data.get("result", {})
                holder_list = result.get("list", [])
                total = result.get("total", 0)

                # 标准化持仓者数据
                holders = []
                for holder in holder_list:
                    try:
                        shares_amount = float(holder.get("sharesAmount", 0))
                        profit = float(holder.get("profit", 0))
                    except (ValueError, TypeError):
                        shares_amount = 0
                        profit = 0

                    holders.append({
                        "wallet": holder.get("walletAddress", ""),
                        "name": holder.get("userName", "Unknown"),
                        "avatar": holder.get("avatar", ""),
                        "shares": shares_amount,
                        "profit": profit,
                        "verified": False  # Platform B doesn't provide this
                    })

                return {
                    "holders": holders,
                    "total": total,
                    "type": holder_type,
                    "page": page,
                    "limit": limit
                }

            except Exception as e:
                print(f"Failed to fetch Platform B holders: {e}")
                import traceback
                traceback.print_exc()
                return {"holders": [], "total": 0, "error": str(e)}

    async def get_activity(
        self,
        topic_id: str,
        page: int = 1,
        limit: int = 20,
        sub_market_name: str = None,
        max_pages: int = 10
    ) -> Dict[str, Any]:
        """
        获取市场交易活动记录

        Args:
            topic_id: 市场 ID
            page: 页码
            limit: 每页数量
            sub_market_name: 可选，子市场名称，用于过滤特定子市场的交易
            max_pages: 当指定 sub_market_name 时，最多获取的页数

        Returns:
            交易活动数据

        Note:
            当指定 sub_market_name 时，会自动分页获取更多交易以确保
            冷门子选项也能获取足够的交易记录（与 Platform A/Platform C 实现一致）
        """
        topic_id_str = str(topic_id)
        topic_id_clean = topic_id_str.replace("platform_b_", "") if "platform_b_" in topic_id_str else topic_id_str

        async with httpx.AsyncClient(trust_env=False, timeout=15.0, verify=False) as client:
            try:
                # If sub_market_name is specified, fetch multiple pages to find trades for that sub-market
                if sub_market_name:
                    all_trades = []
                    page_size = 50  # Fetch more per page for efficiency
                    matching_count = 0

                    for current_page in range(1, max_pages + 1):
                        params = {
                            "topicId": topic_id_clean,
                            "chainId": self.chain_id,
                            "page": current_page,
                            "limit": page_size
                        }

                        response = await client.get(
                            f"{self.base_url}/api/bsc/api/v2/activity",
                            headers={
                                "accept": "application/json",
                                "x-device-kind": "web"
                            },
                            params=params
                        )

                        if response.status_code != 200:
                            print(f"[Platform B Activity] Page {current_page} HTTP {response.status_code}")
                            break

                        data = response.json()
                        if data.get("errno") != 0:
                            print(f"[Platform B Activity] Page {current_page} error: {data.get('errmsg')}")
                            break

                        activity_list = data.get("result", {}).get("list", [])
                        if not activity_list:
                            break  # No more trades

                        # Parse trades from this page
                        page_trades = self._parse_activity_trades(activity_list)
                        all_trades.extend(page_trades)

                        # Count matching trades
                        page_matching = sum(1 for t in page_trades if sub_market_name.lower() in t.get("outcome", "").lower())
                        matching_count += page_matching

                        print(f"[Platform B Activity] Page {current_page}: {len(page_trades)} trades, {page_matching} matching '{sub_market_name}'")

                        # Early exit if we have enough matching trades
                        if matching_count >= limit:
                            break

                        # Early exit if page is not full (no more data)
                        if len(activity_list) < page_size:
                            break

                    # Filter trades by sub_market_name
                    filtered_trades = [t for t in all_trades if sub_market_name.lower() in t.get("outcome", "").lower()]

                    print(f"[Platform B Activity] Total: {len(all_trades)} trades, {len(filtered_trades)} matching '{sub_market_name}'")

                    return {
                        "trades": filtered_trades[:limit],
                        "total": len(filtered_trades),
                        "page": 1,
                        "limit": limit,
                        "sub_market_name": sub_market_name,
                        "pages_fetched": min(current_page, max_pages)
                    }

                # Standard single-page fetch (no filtering)
                params = {
                    "topicId": topic_id_clean,
                    "chainId": self.chain_id,
                    "page": page,
                    "limit": limit
                }

                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/activity",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    },
                    params=params
                )

                if response.status_code != 200:
                    print(f"[Platform B Activity] HTTP {response.status_code}")
                    return {"trades": [], "total": 0, "error": f"HTTP {response.status_code}"}

                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B activity API error: {data.get('errmsg', 'Unknown error')}")
                    return {"trades": [], "total": 0, "error": data.get("errmsg")}

                result = data.get("result", {})
                activity_list = result.get("list", [])
                total = result.get("total", 0)

                trades = self._parse_activity_trades(activity_list)

                return {
                    "trades": trades,
                    "total": total,
                    "page": page,
                    "limit": limit
                }

            except Exception as e:
                print(f"Failed to fetch Platform B activity: {e}")
                import traceback
                traceback.print_exc()
                return {"trades": [], "total": 0, "error": str(e)}

    def _parse_activity_trades(self, activity_list: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        解析交易活动列表

        Args:
            activity_list: 原始 API 返回的活动列表

        Returns:
            标准化的交易列表
        """
        trades = []
        for activity in activity_list:
            try:
                amount = float(activity.get("amount", 0))
                price = float(activity.get("price", 0))
                total_price = float(activity.get("totalPrice", 0))
                tx_type = activity.get("txType", "1")  # 1=buy, 2=sell

                trades.append({
                    "timestamp": activity.get("createTime", 0),
                    "side": "buy" if tx_type == "1" else "sell",
                    "outcome": activity.get("txObject", "YES"),
                    "price": price,
                    "shares": amount,
                    "value": total_price,
                    "user": activity.get("userName", ""),
                    "user_avatar": activity.get("userAvatar", ""),
                    "wallet": activity.get("walletAddress", ""),
                    "whale": total_price >= 1000  # Mark as whale if >= $1000
                })
            except (ValueError, TypeError) as e:
                print(f"[Platform B Activity] Parse error: {e}")
                continue
        return trades

    async def get_market_detail_full(self, topic_id: str) -> Optional[Dict[str, Any]]:
        """
        获取市场完整详情（优先使用 single topic API，回退到 mutil API）

        Args:
            topic_id: 市场ID (格式: "platform_b_{topicId}" 或 "{topicId}")

        Returns:
            Market detail dictionary with K-line data or None
        """
        # Extract topicId
        topic_id_str = str(topic_id)
        topic_id_clean = topic_id_str.replace("platform_b_", "") if "platform_b_" in topic_id_str else topic_id_str

        async with httpx.AsyncClient(trust_env=False, timeout=15.0, verify=False) as client:
            try:
                # First try single topic API (has more kline data and works for binary markets)
                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/topic/{topic_id_clean}",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    }
                )

                if response.status_code == 200:
                    data = response.json()
                    if data.get("errno") == 0:
                        market_data = data.get("result", {}).get("data", {})
                        if market_data:
                            print(f"[Platform B] Using single topic API for {topic_id_clean}")
                            return self._normalize_market_detail_full(market_data)

                # Fallback to mutil API for multi-choice markets
                print(f"[Platform B] Single topic API failed, trying mutil API for {topic_id_clean}")
                response = await client.get(
                    f"{self.base_url}/api/bsc/api/v2/topic/mutil/{topic_id_clean}",
                    headers={
                        "accept": "application/json",
                        "x-device-kind": "web"
                    }
                )

                if response.status_code != 200:
                    print(f"[Platform B] mutil API HTTP {response.status_code}")
                    return None

                data = response.json()

                if data.get("errno") != 0:
                    print(f"Platform B mutil API error: {data.get('errmsg', 'Unknown error')}")
                    return None

                market_data = data.get("result", {}).get("data", {})
                if not market_data:
                    print(f"[Platform B] No data from both APIs for {topic_id_clean}")
                    return None

                return self._normalize_market_detail_full(market_data)

            except Exception as e:
                print(f"Failed to fetch Platform B market detail full for {topic_id_clean}: {e}")
                import traceback
                traceback.print_exc()
                return None

    def _normalize_market_detail_full(self, market: Dict[str, Any]) -> Dict[str, Any]:
        """
        标准化市场详情数据（包含 K 线和子选项）
        """
        topic_id = str(market.get("topicId", ""))
        market_title = market.get("title", "")

        # Get image from thumbnailUrl
        image_url = market.get("thumbnailUrl", "")

        # Check if multi-choice market (has childList)
        child_list = market.get("childList")
        is_multi = child_list is not None and len(child_list) > 0

        # Build URL with type=multi for multi-choice markets
        if is_multi:
            url = f"https://app.platform_b.trade/detail?topicId={topic_id}&type=multi"
        else:
            url = f"https://app.platform_b.trade/detail?topicId={topic_id}"

        # Detect category
        category = self._detect_category({"marketTitle": market_title, "description": market.get("abstract", "")})

        # Parse outcomes with prices and K-line data
        outcomes = []
        markets = []  # Similar to Platform C's markets list

        # For multi-choice markets, get conditionId from first child
        # For binary markets, get from market itself
        condition_id = market.get("conditionId", "")

        if is_multi and child_list:
            # Multi-choice market: extract options from childList
            # Get conditionId from first child if parent doesn't have one
            if not condition_id and child_list[0].get("conditionId"):
                condition_id = child_list[0].get("conditionId", "")

            for child in child_list:
                # Use yesMarketPrice from detail API
                price_str = child.get("yesMarketPrice", "0")
                try:
                    yes_price = float(price_str) if price_str else 0
                except (ValueError, TypeError):
                    yes_price = 0

                no_price_str = child.get("noMarketPrice", "0")
                try:
                    no_price = float(no_price_str) if no_price_str else 0
                except (ValueError, TypeError):
                    no_price = 1 - yes_price

                child_title = child.get("title", "Option")
                child_topic_id = child.get("topicId", "")
                child_volume = float(child.get("volume", 0)) if child.get("volume") else 0
                child_volume_24h = float(child.get("volume24h", 0)) if child.get("volume24h") else child_volume
                child_volume_7d = float(child.get("volume7d", 0)) if child.get("volume7d") else child_volume
                child_thumbnail = child.get("thumbnailUrl", "")
                child_yes_pos = child.get("yesPos", "")
                child_condition_id = child.get("conditionId", "")

                # Extract K-line data for price history
                kline_data = child.get("klineThumbnail", [])

                outcomes.append({
                    "name": child_title,
                    "token_id": str(child_topic_id),
                    "price": yes_price
                })

                markets.append({
                    "id": str(child_topic_id),
                    "ticker": str(child_topic_id),
                    "title": child_title,
                    "name": child_title,
                    "last_price": yes_price,
                    "yes_price": yes_price,
                    "no_price": no_price,
                    "volume": child_volume,
                    "volume_24h": child_volume_24h,
                    "volume_7d": child_volume_7d,
                    "image_url": child_thumbnail,
                    "kline": kline_data,  # K-line data for charting
                    "status": "active",
                    "yes_pos": child_yes_pos,  # Token ID for K-line API
                    "condition_id": child_condition_id  # Condition ID for K-line API
                })

            # Sort by price descending
            outcomes.sort(key=lambda x: x["price"], reverse=True)
            markets.sort(key=lambda x: x["last_price"], reverse=True)
        else:
            # Binary market: Yes/No
            yes_price = float(market.get("yesMarketPrice", 0)) if market.get("yesMarketPrice") else 0
            no_price = float(market.get("noMarketPrice", 0)) if market.get("noMarketPrice") else 0

            outcomes.append({"name": market.get("yesLabel", "Yes"), "token_id": market.get("yesPos", ""), "price": yes_price})
            outcomes.append({"name": market.get("noLabel", "No"), "token_id": market.get("noPos", ""), "price": no_price})

            # Extract K-line data for binary market
            kline_data = market.get("klineThumbnail", [])

            markets.append({
                "id": topic_id,
                "ticker": topic_id,
                "title": market_title,
                "name": "Yes",
                "last_price": yes_price,
                "yes_price": yes_price,
                "no_price": no_price,
                "volume": float(market.get("volume", 0)) if market.get("volume") else 0,
                "kline": kline_data,
                "status": "active",
                "yes_pos": market.get("yesPos", ""),  # Token ID for orderbook/K-line API
                "condition_id": market.get("conditionId", "")  # Condition ID for API
            })

        # Calculate total volume
        total_volume = sum(m.get("volume", 0) for m in markets) if markets else float(market.get("volume", 0))

        # Parse end_date from cutoffTime
        end_date = None
        cutoff_time = market.get("cutoffTime")
        if cutoff_time and cutoff_time > 0:
            from datetime import datetime
            end_date = datetime.fromtimestamp(cutoff_time).isoformat() + "Z"

        # Extract price history from the first market's K-line data
        price_history = []
        if markets and markets[0].get("kline"):
            for kline in markets[0]["kline"]:
                if kline.get("id") and kline.get("close"):
                    try:
                        price_history.append({
                            "timestamp": kline["id"],
                            "price": float(kline["close"])
                        })
                    except (ValueError, TypeError):
                        pass

        return {
            "id": f"platform_b_{topic_id}",
            "platform": "platform_b",
            "type": "multi" if is_multi else "binary",
            "title": market_title,
            "description": market.get("abstract", "") or market.get("rules", ""),
            "category": category,
            "image_url": image_url if image_url else None,
            "end_date": end_date,
            "total_volume": total_volume,
            "volume_24h": float(market.get("volume24h", 0)) if market.get("volume24h") else total_volume,
            "volume_7d": float(market.get("volume7d", 0)) if market.get("volume7d") else total_volume,
            "liquidity": total_volume,   # Platform B doesn't provide liquidity
            "outcomes": outcomes,
            "markets": markets,  # List of options with K-line data
            "price_history": price_history,  # Extracted from K-line
            "url": url,
            "condition_id": market.get("conditionId", ""),
            "chain_id": market.get("chainId", self.chain_id)
        }
