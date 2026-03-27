"""
Platform D Exchange platform adapter
"""
import httpx
from typing import Optional, List, Dict, Any
from datetime import datetime as dt


class Platform DAdapter:
    """Platform D API adapter"""

    # Required class attributes for adapter registry
    platform_id: str = "platform_d"
    platform_name: str = "Platform D"

    def __init__(self):
        self.api_url = "https://api.platform_d.exchange"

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
        Get markets list

        order_by options: volume24hr, newest, liquidity
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                # If search query is provided, use the search API
                if search:
                    page = (offset // limit) + 1
                    params = {
                        "query": search,
                        "page": page,
                        "similarityThreshold": 0.3,
                        "limit": limit
                    }

                    response = await client.get(
                        f"{self.api_url}/markets/search",
                        params=params
                    )
                    response.raise_for_status()
                    data = response.json()

                    # Normalize markets from search results
                    all_markets = []
                    markets_data = data.get("markets", [])
                    for market in markets_data:
                        normalized = self._normalize_market(market)
                        if normalized:
                            all_markets.append(normalized)

                    # Apply category filter if specified
                    if category:
                        all_markets = [m for m in all_markets if m.get("category", "").lower() == category.lower()]

                    return all_markets

                # Otherwise, use the regular active markets API
                # If category filter is applied, fetch more markets to ensure we have enough after filtering
                fetch_multiplier = 5 if category else 1
                total_needed = limit + offset

                # Platform D API has a max limit of 20 per page
                api_limit = 20
                pages_needed = ((total_needed * fetch_multiplier) // api_limit) + 1

                all_markets = []

                # Fetch multiple pages if needed
                for page_num in range(1, min(pages_needed + 1, 11)):  # Cap at 10 pages max (200 markets)
                    params = {
                        "page": page_num,
                        "limit": api_limit,
                        "sortBy": "newest"  # Platform D uses 'newest' for sorting
                    }

                    response = await client.get(
                        f"{self.api_url}/markets/active",
                        params=params
                    )
                    response.raise_for_status()
                    data = response.json()

                    # Normalize markets
                    markets_data = data.get("data", [])
                    if not markets_data:
                        break

                    for market in markets_data:
                        normalized = self._normalize_market(market)
                        if normalized:
                            all_markets.append(normalized)

                    # If we have enough markets after filtering, stop fetching
                    if category:
                        filtered_count = len([m for m in all_markets if m.get("category", "").lower() == category.lower()])
                        if filtered_count >= total_needed:
                            break
                    else:
                        if len(all_markets) >= total_needed:
                            break

                # Apply category filter if specified
                if category:
                    all_markets = [m for m in all_markets if m.get("category", "").lower() == category.lower()]

                # Apply offset and limit
                return all_markets[offset:offset + limit]

            except Exception as e:
                print(f"Failed to fetch Platform D markets: {e}")
                import traceback
                traceback.print_exc()
                return []

    async def get_leaderboard(self, limit: int = 10) -> List[Dict[str, Any]]:
        """
        Get top traders leaderboard from active challenge
        """
        async with httpx.AsyncClient(trust_env=True, timeout=10.0) as client:
            try:
                # First get active challenge ID
                challenges_response = await client.get(f"{self.api_url}/competition/challenges")
                challenges_response.raise_for_status()
                challenges = challenges_response.json()

                # Find active challenge
                active_challenge_id = None
                for challenge in challenges:
                    if challenge.get("metadata", {}).get("active"):
                        active_challenge_id = challenge.get("id")
                        break

                if not active_challenge_id:
                    print("No active Platform D challenge found")
                    return []

                # Get leaderboard from active challenge
                response = await client.get(
                    f"{self.api_url}/competition/challenge/{active_challenge_id}/leaderboard/traders",
                    params={"page": 1, "limit": limit}
                )
                response.raise_for_status()
                data = response.json()

                traders = []
                for trader in data.get("data", []):
                    traders.append({
                        "address": trader.get("wallet_address"),
                        "name": trader.get("display_name"),
                        "roi": trader.get("total_roi_score"),
                        "pfp": trader.get("pfp_url")
                    })

                return traders

            except Exception as e:
                print(f"Failed to fetch Platform D leaderboard: {e}")
                return []

    async def get_total_volume(self) -> Optional[float]:
        """
        Get platform total volume
        """
        async with httpx.AsyncClient(trust_env=True, timeout=10.0) as client:
            try:
                response = await client.get(f"{self.api_url}/widgets/total-volume")
                response.raise_for_status()
                data = response.json()
                return data.get("totalVolume", 0)

            except Exception as e:
                print(f"Failed to fetch Platform D total volume: {e}")
                return None

    async def get_simple_trading_markets(self) -> List[Dict[str, Any]]:
        """
        Get Simple Trading markets (BTC/ETH/SOL etc)
        """
        async with httpx.AsyncClient(trust_env=True, timeout=10.0) as client:
            try:
                response = await client.get(f"{self.api_url}/markets/simple-trading")
                response.raise_for_status()
                data = response.json()

                markets = []
                for item in data:
                    if item.get("isActive"):
                        markets.append({
                            "ticker": item.get("ticker"),
                            "name": item.get("name"),
                            "priceOracleId": item.get("priceOracleId"),
                            "isClob": item.get("isClob", False)
                        })

                return markets

            except Exception as e:
                print(f"Failed to fetch Simple Trading markets: {e}")
                return []

    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        Get market detail by slug or address
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(f"{self.api_url}/markets/{market_id}")
                response.raise_for_status()
                data = response.json()
                return self._normalize_market(data)

            except Exception as e:
                print(f"Failed to fetch Platform D market detail for {market_id}: {e}")
                return None

    def _normalize_market(self, market: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """
        Normalize Platform D market data to standard format
        """
        try:
            # Extract market type
            market_type = market.get("type", "single-clob")

            # Handle group markets (has multiple sub-markets)
            if market_type == "group-negrisk":
                return self._normalize_group_market(market)

            # Handle single markets
            slug = market.get("slug", "")
            title = market.get("title", "")
            description = market.get("description", "")

            # Get image - try ogImageURI first, then logo
            image_url = market.get("ogImageURI") or market.get("logo")

            # Get deadline - use expirationTimestamp
            expiration_timestamp = market.get("expirationTimestamp")
            deadline = None
            if expiration_timestamp:
                deadline = dt.fromtimestamp(expiration_timestamp / 1000).isoformat()

            # Get prices from prices array [yes_price, no_price]
            # Note: Platform D API returns different formats for different markets:
            # - Most markets: decimal 0-1 (e.g., 0.92 = 92%)
            # - Korean/Chinese markets: percentage 0-100 (e.g., 50 = 50%)
            prices = market.get("prices", [0.5, 0.5])
            if isinstance(prices, list) and len(prices) >= 2:
                yes_price = float(prices[0])
                no_price = float(prices[1])
                # If prices are > 1, they're in percentage format, convert to decimal
                if yes_price > 1 or no_price > 1:
                    yes_price = yes_price / 100.0
                    no_price = no_price / 100.0
            else:
                yes_price = 0.5
                no_price = 0.5

            # Get volume and liquidity
            volume_24h = 0  # Not directly available in API response
            total_volume = float(market.get("volumeFormatted", 0))
            liquidity = float(market.get("liquidityFormatted", 0))

            # Get category - categories is an array
            categories = market.get("categories", [])
            category_name = categories[0] if categories else "Other"

            # Build market URL
            url = f"https://platform_d.exchange/markets/{slug}"

            # Get market address for WebSocket subscription
            market_address = market.get("address", "")

            return {
                "id": f"platform_d_{slug}",
                "platform": "platform_d",
                "type": market_type,
                "title": title,
                "description": description,
                "category": category_name,
                "image_url": image_url,
                "end_date": deadline,
                "liquidity": liquidity,
                "volume_24h": volume_24h,
                "total_volume": total_volume,
                "outcomes": [
                    {"name": "YES", "price": yes_price},
                    {"name": "NO", "price": no_price}
                ],
                "url": url,
                "slug": slug,
                "address": market_address,  # For WebSocket
                "metadata": {
                    "isClob": market_type == "single-clob",
                    "fee": market.get("fee", False)
                }
            }

        except Exception as e:
            print(f"Error normalizing Platform D market: {e}")
            import traceback
            traceback.print_exc()
            return None

    def _normalize_group_market(self, market: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """
        Normalize group market (multiple outcomes)
        """
        try:
            slug = market.get("slug", "")
            title = market.get("title", "")
            description = market.get("description", "")
            image_url = market.get("ogImageUrl") or market.get("bannerUrl")
            deadline = market.get("deadline")

            # Get sub-markets
            markets = market.get("markets", [])
            outcomes = []

            for sub_market in markets:
                outcome_title = sub_market.get("title", "")
                prices = sub_market.get("prices", [0, 0])
                if isinstance(prices, list) and len(prices) >= 1:
                    yes_price = float(prices[0])
                    # If price > 1, it's in percentage format, convert to decimal
                    if yes_price > 1:
                        yes_price = yes_price / 100.0
                else:
                    yes_price = 0.0

                outcomes.append({
                    "name": outcome_title,
                    "price": yes_price,
                    "address": sub_market.get("address", "")
                })

            # Calculate total volume
            total_volume = sum(float(m.get("totalVolume", 0)) for m in markets)
            volume_24h = sum(float(m.get("volume24h", 0)) for m in markets)
            liquidity = sum(float(m.get("liquidity", 0)) for m in markets)

            category = market.get("category", {})
            category_name = category.get("name", "Other") if isinstance(category, dict) else "Other"

            url = f"https://platform_d.exchange/markets/{slug}"

            return {
                "id": f"platform_d_{slug}",
                "platform": "platform_d",
                "type": "group",
                "title": title,
                "description": description,
                "category": category_name,
                "image_url": image_url,
                "end_date": deadline,
                "liquidity": liquidity,
                "volume_24h": volume_24h,
                "total_volume": total_volume,
                "outcomes": outcomes,
                "url": url,
                "slug": slug,
                "metadata": {
                    "isGroup": True,
                    "marketCount": len(markets)
                }
            }

        except Exception as e:
            print(f"Error normalizing Platform D group market: {e}")
            return None

    async def get_price(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        Get price info for a market
        """
        market = await self.get_market_detail(market_id)
        if not market:
            return None

        outcomes = market.get("outcomes", [])
        if len(outcomes) >= 2:
            return {
                "yes_price": outcomes[0].get("price"),
                "no_price": outcomes[1].get("price") if len(outcomes) > 1 else None,
                "volume_24h": market.get("volume_24h", 0),
                "liquidity": market.get("liquidity", 0)
            }
        return None

    async def get_trader_positions(self, address: str) -> Optional[Dict[str, Any]]:
        """
        Get trader's positions (holdings)
        """
        async with httpx.AsyncClient(trust_env=True, timeout=15.0) as client:
            try:
                response = await client.get(
                    f"{self.api_url}/portfolio/{address}/positions"
                )
                response.raise_for_status()
                return response.json()
            except Exception as e:
                print(f"Failed to fetch trader positions for {address}: {e}")
                return None

    async def get_tags(self) -> List[Dict[str, Any]]:
        """
        Get platform tags/categories - dynamically fetch from markets
        """
        async with httpx.AsyncClient(trust_env=True, timeout=10.0) as client:
            try:
                # Extract unique categories from multiple pages
                categories_set = set()

                # Fetch first 3 pages (60 markets) in parallel to capture most categories
                import asyncio

                async def fetch_page(page_num):
                    response = await client.get(
                        f"{self.api_url}/markets/active",
                        params={"page": page_num, "limit": 20}
                    )
                    response.raise_for_status()
                    return response.json()

                # Fetch all pages concurrently
                results = await asyncio.gather(
                    fetch_page(1),
                    fetch_page(2),
                    fetch_page(3),
                    return_exceptions=True
                )

                # Process all results
                for data in results:
                    if isinstance(data, dict):
                        markets = data.get("data", [])
                        for market in markets:
                            market_categories = market.get("categories", [])
                            if market_categories:
                                # Add first category (primary category)
                                categories_set.add(market_categories[0])

                # Convert to tag format and sort
                tags = []
                for cat in sorted(categories_set):
                    tags.append({
                        "id": cat.lower().replace(" ", "_"),
                        "slug": cat,
                        "label": cat,
                        "platform_id": self.platform_id,
                        "platform_name": self.platform_name
                    })

                return tags

            except Exception as e:
                print(f"Failed to fetch Platform D categories: {e}")
                import traceback
                traceback.print_exc()
                # Fallback to common categories
                return [
                    {"id": "crypto", "slug": "Crypto", "label": "Crypto", "platform_id": self.platform_id, "platform_name": self.platform_name},
                    {"id": "hourly", "slug": "Hourly", "label": "Hourly", "platform_id": self.platform_id, "platform_name": self.platform_name},
                    {"id": "daily", "slug": "Daily", "label": "Daily", "platform_id": self.platform_id, "platform_name": self.platform_name},
                ]
