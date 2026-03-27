"""
市场服务 - 聚合多平台数据
"""
from typing import Optional, List, Dict, Any
from app.adapters import get_adapter, get_all_adapters, is_platform_registered
from app.services.config_service import config_service
from app.services.cache_service import cache_service
from app.config import get_settings

settings = get_settings()


class MarketService:
    """市场数据服务"""

    def __init__(self):
        self.adapters = get_all_adapters()

    def _build_cache_key(
        self,
        category: Optional[str],
        platform: Optional[str],
        search: Optional[str],
        tag_slug: Optional[str],
        limit: int,
        offset: int,
        order_by: str,
        locale: Optional[str] = None
    ) -> str:
        """构建缓存 key"""
        return f"markets:{platform or 'all'}:{category or 'all'}:{order_by}:{tag_slug or 'none'}:{search or 'none'}:{offset}:{limit}:{locale or 'en'}"

    async def get_markets(
        self,
        category: Optional[str] = None,
        platform: Optional[str] = None,
        search: Optional[str] = None,
        tag_slug: Optional[str] = None,
        limit: int = 20,
        offset: int = 0,
        order_by: str = "volume24hr",
        locale: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        获取市场列表

        聚合 Platform A 和 Platform B 数据
        order_by: volume24hr, liquidity, volume, startDate
        locale: 语言设置，如 'zh' 用于 Platform A 中文翻译
        """
        import asyncio

        # 尝试从缓存获取
        cache_key = self._build_cache_key(category, platform, search, tag_slug, limit, offset, order_by, locale)
        cached = cache_service.get(cache_key)
        if cached:
            return cached
        markets = []

        # 确定要查询的适配器
        if platform and is_platform_registered(platform):
            adapters_to_query = {platform: self.adapters[platform]}
        else:
            adapters_to_query = self.adapters

        # 从各平台并行获取数据
        async def fetch_from_adapter(platform_id, adapter):
            try:
                # When sorting by endDate, fetch more markets to find ones ending soon
                # For normal queries, fetch just enough for current page + small buffer
                if order_by == "endDate":
                    fetch_limit = 200  # Reduced from 500
                else:
                    # Only fetch what we need: requested amount + small buffer for filtering
                    fetch_limit = limit + offset + 20  # Reduced from +50

                result = await adapter.get_markets(
                    limit=fetch_limit,
                    offset=0,
                    order_by=order_by,
                    search=search,
                    tag_slug=tag_slug,
                    locale=locale
                )
                return result
            except Exception as e:
                print(f"Failed to fetch {platform_id} markets: {e}")
                import traceback
                traceback.print_exc()
                return []

        # Fetch from all adapters in parallel
        tasks = [fetch_from_adapter(pid, adapter) for pid, adapter in adapters_to_query.items()]
        results = await asyncio.gather(*tasks)

        # Combine results
        for result in results:
            markets.extend(result)

        # 分类筛选
        if category:
            markets = [m for m in markets if m.get("category") == category]

        # 排序
        sort_key_map = {
            "volume24hr": "volume_24h",
            "liquidity": "liquidity",
            "volume": "total_volume",
            "startDate": "end_date",
            "endDate": "end_date"  # New: sort by end date for "Ending Soon"
        }
        sort_key = sort_key_map.get(order_by, "volume_24h")

        # Sort markets (handle None values)
        # For endDate, filter out markets without end_date and sort by date ascending
        if order_by == "endDate":
            # Filter out markets without end_date
            markets = [m for m in markets if m.get(sort_key) is not None]

            # Sort by end_date ascending (soonest first)
            markets.sort(
                key=lambda x: x.get(sort_key) or "9999-12-31",
                reverse=False
            )
        elif order_by == "startDate":
            # For startDate (newest), Platform B API already returns sorted by newest
            # For other platforms, sort by end_date descending (newest first)
            # Use string comparison for ISO dates, filter out None values
            # Also handle mixed types (int timestamps vs string ISO dates)
            def safe_date_key(m):
                val = m.get(sort_key)
                if val is None:
                    return "0000-01-01"
                if isinstance(val, (int, float)):
                    # Convert timestamp to ISO string
                    from datetime import datetime
                    try:
                        return datetime.fromtimestamp(val).isoformat()
                    except:
                        return "0000-01-01"
                return str(val)

            markets_with_date = [m for m in markets if m.get(sort_key) is not None]
            markets_without_date = [m for m in markets if m.get(sort_key) is None]
            markets_with_date.sort(key=safe_date_key, reverse=True)  # Newest first
            markets = markets_with_date + markets_without_date
        else:
            # For volume/liquidity, sort descending
            markets.sort(
                key=lambda x: x.get(sort_key) or 0,
                reverse=True
            )

        # Deduplicate by market id
        seen_ids = set()
        unique_markets = []
        for market in markets:
            market_id = market.get("id")
            if market_id and market_id not in seen_ids:
                seen_ids.add(market_id)
                unique_markets.append(market)

        result = unique_markets[offset:offset + limit]

        # 保存到缓存
        cache_service.set(cache_key, result, ttl=settings.cache_ttl)

        return result

    async def get_market_detail(self, market_id: str) -> Optional[Dict[str, Any]]:
        """
        获取市场详情
        """
        market = None

        # 从market_id解析平台
        platform_id = market_id.split("_")[0] if "_" in market_id else "platform_a"

        if is_platform_registered(platform_id):
            adapter = get_adapter(platform_id)
            actual_id = market_id.replace(f"{platform_id}_", "") if "_" in market_id else market_id
            market = await adapter.get_market_detail(actual_id)

        if market:
            # Get price info
            prices = await self.get_market_prices(market_id)
            market["platform_prices"] = prices
            return market

        return None

    async def get_market_prices(self, market_id: str) -> List[Dict[str, Any]]:
        """
        获取市场在各平台的价格
        """
        prices = []

        # 从market_id解析平台
        platform_id = market_id.split("_")[0] if "_" in market_id else "platform_a"

        if is_platform_registered(platform_id):
            adapter = get_adapter(platform_id)
            actual_id = market_id.replace(f"{platform_id}_", "") if "_" in market_id else market_id
            price = await adapter.get_price(actual_id)
            if price:
                prices.append({
                    "platform": platform_id,
                    "platform_name": adapter.platform_name,
                    **price
                })

        return prices

    async def get_categories(self) -> List[Dict[str, Any]]:
        """
        获取所有分类 (从数据库)
        """
        return await config_service.get_categories()

    async def get_platforms(self) -> List[Dict[str, Any]]:
        """
        获取所有平台 (从数据库)
        """
        return await config_service.get_platforms()

    async def get_tags(self, platform_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        获取标签 (从平台API动态获取)
        """
        tags = []

        # 确定要查询的适配器
        if platform_id and is_platform_registered(platform_id):
            adapters_to_query = {platform_id: self.adapters[platform_id]}
        else:
            adapters_to_query = self.adapters

        # 从各平台获取标签
        for pid, adapter in adapters_to_query.items():
            try:
                if hasattr(adapter, 'get_tags'):
                    platform_tags = await adapter.get_tags()
                    tags.extend(platform_tags)
            except Exception as e:
                print(f"Failed to fetch {pid} tags: {e}")

        return tags

    async def get_hierarchical_tags(self, platform_id: Optional[str] = None) -> Dict[str, Any]:
        """
        获取分层标签结构
        """
        result = {
            "platform_a": None,
            "platform_b": None,
            "platform_c": None,
            "platform_e": None,
        }

        # 确定要查询的适配器
        if platform_id and is_platform_registered(platform_id):
            adapters_to_query = {platform_id: self.adapters[platform_id]}
        else:
            adapters_to_query = self.adapters

        # 获取分层标签
        for pid, adapter in adapters_to_query.items():
            try:
                if hasattr(adapter, 'get_hierarchical_tags'):
                    hierarchical = await adapter.get_hierarchical_tags()
                    result[pid] = hierarchical
                elif hasattr(adapter, 'get_tags'):
                    # 对于不支持分层的平台，从tags中构建层级结构
                    tags = await adapter.get_tags()

                    # 分离顶级标签和子标签
                    top_level = []
                    sub_tags = {}

                    for tag in tags:
                        parent_value = tag.get('parent')

                        if parent_value is None:
                            # 这是顶级标签
                            top_level.append(tag)
                        else:
                            # 这是子标签
                            parent = parent_value
                            if parent not in sub_tags:
                                sub_tags[parent] = []
                            sub_tags[parent].append(tag)

                    result[pid] = {
                        "top_level": top_level,
                        "sub_tags": sub_tags
                    }
            except Exception as e:
                print(f"Failed to fetch {pid} hierarchical tags: {e}")

        return result

    async def compare_markets(
        self,
        platform: str,
        market_id: str,
        title: str,
        description: Optional[str] = None,
        outcomes: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        比较市场价格

        在其他平台搜索相似的市场，并返回价格对比
        """
        import asyncio
        import re
        from datetime import datetime

        # 提取关键词（简单实现：去除常见词并分词）
        def extract_keywords(text: str) -> str:
            # 去除特殊字符，保留字母、数字和空格
            cleaned = re.sub(r'[^\w\s]', ' ', text.lower())
            # 常见停用词
            stop_words = {'will', 'the', 'be', 'a', 'an', 'in', 'on', 'at', 'by', 'for', 'to', 'of', 'and', 'or', 'is', 'are'}
            words = [w for w in cleaned.split() if w not in stop_words and len(w) > 2]
            # 返回前10个关键词
            return ' '.join(words[:10])

        search_query = extract_keywords(title)
        print(f"\n{'='*60}")

        # 获取当前市场的详细信息
        original_market = None
        if is_platform_registered(platform):
            adapter = get_adapter(platform)
            actual_id = market_id.replace(f"{platform}_", "") if "_" in market_id else market_id
            try:
                original_market = await adapter.get_market_detail(actual_id)
            except Exception as e:
                print(f"Failed to get original market: {e}")

        # 检测是否为多选市场
        # 优先使用original_market的最新数据，fallback到传入的outcomes参数
        if original_market and original_market.get('outcomes'):
            original_outcomes = original_market.get('outcomes', [])
        elif outcomes:
            original_outcomes = outcomes
        else:
            original_outcomes = []

        # Binary market outcomes - these are all considered binary (not multi-choice)
        binary_outcome_names = ['yes', 'no', 'up', 'down', 'higher', 'lower', 'over', 'under', 'true', 'false']
        is_multi_choice = len(original_outcomes) > 2 or (
            len(original_outcomes) > 0 and
            not any(o.get('name', '').lower() in binary_outcome_names for o in original_outcomes)
        )

        # 在其他平台搜索（排除Platform D）
        other_platforms = [p for p in self.adapters.keys() if p != platform and p != 'platform_d']
        matches = []
        outcome_matches = {}  # For multi-choice markets: {outcome_name: [markets]}

        async def search_platform(platform_id: str):
            try:
                adapter = self.adapters[platform_id]

                # For multi-choice markets, search for each outcome separately
                # But limit to top outcomes by price to avoid timeout on large markets (e.g., 143 football teams)
                all_results = []
                if is_multi_choice and original_outcomes:
                    # Sort outcomes by price (highest first) and limit to top 10
                    sorted_outcomes = sorted(original_outcomes, key=lambda o: o.get('price', 0), reverse=True)
                    top_outcomes = sorted_outcomes[:10]  # Only search for top 10 outcomes
                    for outcome in top_outcomes:
                        outcome_name = outcome.get('name', '')
                        # Search with outcome name + main topic (e.g., "Spain 2026 FIFA World Cup")
                        search_query = f"{outcome_name} {title}"

                        outcome_results = await adapter.get_markets(
                            limit=5,  # Fewer per outcome
                            offset=0,
                            search=search_query,
                            order_by="volume24hr",
                            include_all_event_markets=True  # Get all markets from matching events
                        )
                        all_results.extend(outcome_results)

                    # Also search with main title to catch series markets (like Platform C)
                    main_results = await adapter.get_markets(
                        limit=5,
                        offset=0,
                        search=title,
                        order_by="volume24hr",
                        include_all_event_markets=True  # Get all markets from matching events
                    )
                    all_results.extend(main_results)
                else:
                    # For binary markets, just search with title
                    all_results = await adapter.get_markets(
                        limit=10,
                        offset=0,
                        search=title,
                        order_by="volume24hr",
                        include_all_event_markets=True  # Get all markets from matching events
                    )

                # Deduplicate by market id
                seen_ids = set()
                results = []
                for market in all_results:
                    market_id = market.get('id')
                    if market_id and market_id not in seen_ids:
                        seen_ids.add(market_id)
                        results.append(market)
                for market in results:
                    # Skip closed/resolved markets (price = 0 or 100, or past end_date)
                    end_date = market.get('end_date')
                    if end_date:
                        try:
                            # Parse ISO format date
                            end_dt = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
                            now = datetime.now(end_dt.tzinfo)
                            if end_dt < now:
                                continue
                        except Exception as e:
                            pass  # If parsing fails, continue with the market

                    # Skip markets with 0% or 100% (likely resolved)
                    outcomes = market.get('outcomes', [])
                    if outcomes:
                        yes_outcome = next((o for o in outcomes if o.get('name', '').lower() == 'yes'), None)
                        if yes_outcome:
                            price = yes_outcome.get('price', -1)
                            if price == 0 or price == 1:
                                continue

                    # 计算简单的相似度（标题匹配）
                    market_title_lower = market.get('title', '').lower()
                    title_lower = title.lower()

                    # 计算关键词重叠度
                    title_words = set(re.sub(r'[^\w\s]', ' ', title_lower).split())
                    market_words = set(re.sub(r'[^\w\s]', ' ', market_title_lower).split())
                    common_words = title_words & market_words
                    if len(title_words) > 0:
                        similarity = len(common_words) / len(title_words)
                    else:
                        similarity = 0

                    # 对于多选市场,尝试匹配outcome名称
                    matched_outcome = None
                    if is_multi_choice:
                        for outcome in original_outcomes:
                            outcome_name = outcome.get('name', '').lower()

                            # For Platform A markets, check group_item_title first (e.g., "Spain", "England")
                            # But ONLY if the market's event_title has high similarity to original title
                            # This prevents matching "Stable FDV >$2B" with "Monad FDV >$2B"
                            group_item_title = market.get('group_item_title', '').lower()
                            event_title = market.get('event_title', '').lower()

                            # Normalize outcome names for comparison (handle ">$2B" vs "$2B" variations)
                            outcome_name_normalized = outcome_name.lstrip('>').strip()
                            group_item_normalized = group_item_title.lstrip('>').strip()

                            outcome_matches_group = (
                                (outcome_name == group_item_title) or  # Exact match
                                (outcome_name_normalized == group_item_normalized)  # Normalized match (without >)
                            )

                            # Check if the event_title subject matches the original title subject
                            # Extract the subject (usually the first word/phrase before common words like "FDV", "market", etc.)
                            def extract_subject(text):
                                """Extract the subject/project name from a title"""
                                text = text.lower()
                                # Common patterns to split on
                                split_patterns = [' fdv ', ' market cap', ' market ', ' price ', ' above ', ' launch']
                                for pattern in split_patterns:
                                    if pattern in text:
                                        subject = text.split(pattern)[0].strip()
                                        # Remove common prefixes
                                        subject = subject.replace('what will ', '').replace('will ', '').strip()
                                        return subject
                                return text.split()[0] if text.split() else ''

                            title_subject = extract_subject(title_lower)
                            event_subject = extract_subject(event_title) if event_title else ''

                            # Check if subjects match (either exact or one contains the other)
                            subjects_match = (
                                title_subject == event_subject or
                                title_subject in event_subject or
                                event_subject in title_subject
                            ) if title_subject and event_subject else False

                            # Only accept match if subjects are the same (e.g., "Stable" == "Stable")
                            if group_item_title and outcome_matches_group and subjects_match:
                                matched_outcome = outcome.get('name')
                                if matched_outcome not in outcome_matches:
                                    outcome_matches[matched_outcome] = []
                                outcome_matches[matched_outcome].append({
                                    'platform': platform_id,
                                    'market': market,
                                    'outcome_name': outcome.get('name'),
                                    'original_price': outcome.get('price', 0)
                                })
                                # 提高相似度,因为找到了exact outcome匹配
                                similarity = max(similarity, 0.9)
                                break

                            # 检查市场标题中是否包含outcome名称
                            # Also require subject match to avoid false matches (e.g., Stable vs Monad)
                            market_subject = extract_subject(market_title_lower)
                            title_market_subjects_match = (
                                title_subject == market_subject or
                                title_subject in market_subject or
                                market_subject in title_subject
                            ) if title_subject and market_subject else False

                            if outcome_name in market_title_lower and len(outcome_name) > 2 and similarity >= 0.4 and title_market_subjects_match:
                                matched_outcome = outcome.get('name')
                                if matched_outcome not in outcome_matches:
                                    outcome_matches[matched_outcome] = []
                                outcome_matches[matched_outcome].append({
                                    'platform': platform_id,
                                    'market': market,
                                    'outcome_name': outcome.get('name'),
                                    'original_price': outcome.get('price', 0)
                                })
                                # 提高相似度,因为找到了outcome匹配
                                similarity = max(similarity, 0.75)
                                break

                    # 只返回相似度 > 0.3 的市场
                    # For multi-choice markets, only markets with matched outcomes should be 'exact'
                    # Markets without outcome match should be 'related' at most (to avoid false positives)
                    if similarity > 0.3:
                        if is_multi_choice and not matched_outcome:
                            # For multi-choice markets, downgrade non-matching markets to 'related'
                            match_type = 'related' if similarity > 0.5 else 'loose'
                        else:
                            match_type = 'exact' if similarity > 0.7 else 'related' if similarity > 0.5 else 'loose'
                        match_data = {
                            'platform': platform_id,
                            'market': market,
                            'similarity': similarity,
                            'match_type': match_type
                        }
                        if matched_outcome:
                            match_data['matched_outcome'] = matched_outcome
                        matches.append(match_data)

            except Exception as e:
                print(f"Failed to search {platform_id}: {e}")
                import traceback
                traceback.print_exc()

        # 并行搜索所有平台
        await asyncio.gather(*[search_platform(pid) for pid in other_platforms])

        # 按相似度排序
        matches.sort(key=lambda x: x['similarity'], reverse=True)

        # 分类匹配结果
        exact_matches = [m for m in matches if m['match_type'] == 'exact']
        related_matches = [m for m in matches if m['match_type'] == 'related']
        loose_matches = [m for m in matches if m['match_type'] == 'loose']

        # For multi-choice markets, return more matches to cover all outcomes
        exact_match_limit = 50 if is_multi_choice else 5

        result = {
            'original_market': original_market,
            'search_query': search_query,
            'exact_matches': [{'platform': m['platform'], **m['market'], 'similarity_score': m['similarity'], 'matched_outcome': m.get('matched_outcome')} for m in exact_matches[:exact_match_limit]],
            'related_matches': [{'platform': m['platform'], **m['market'], 'similarity_score': m['similarity'], 'matched_outcome': m.get('matched_outcome')} for m in related_matches[:5]],
            'loose_matches': [{'platform': m['platform'], **m['market'], 'similarity_score': m['similarity']} for m in loose_matches[:3]],
            'total_matches': len(exact_matches),
            'is_multi_choice': is_multi_choice
        }

        # 对于多选市场,添加outcome_matches
        if is_multi_choice and outcome_matches:
            result['outcome_matches'] = outcome_matches

        return result
