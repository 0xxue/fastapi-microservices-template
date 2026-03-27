import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8001/api/v1';

// Platform A 推荐链接
const POLYMARKET_REFERRAL_CODE = 'predict-com-rx3b';

/**
 * 生成 Platform A 链接（带推荐码）
 * @param path - 路径，如 '/event/xxx' 或 '/profile/xxx'，也可以是完整 URL
 */
export function getPlatform AUrl(path: string): string {
  // 如果已经是完整 URL，提取路径部分
  if (path.startsWith('https://platform_a.com')) {
    path = path.replace('https://platform_a.com', '');
  }
  // 确保路径以 / 开头
  if (path && !path.startsWith('/')) {
    path = '/' + path;
  }
  return `https://platform_a.com${path}?via=${POLYMARKET_REFERRAL_CODE}`;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 180000,  // 3 minutes for market radar analysis
});

// ==================== Platform C Market Detail Types ====================

export type Platform CMarketInfo = {
  ticker: string;
  id: string;
  title: string;
  name?: string;
  subtitle?: string;
  status: string;
  yes_bid: number;
  yes_ask: number;
  last_price: number;
  volume: number;
  open_interest: number;
  close_time?: string;
  image_url?: string;
}

export type Platform COutcome = {
  name: string;
  price: number;
  token_id?: string;
  market_id?: string;
}

export type Platform CMarketDetailData = {
  id: string;
  slug: string;
  platform: string;
  series_ticker: string;
  event_ticker: string;
  title: string;
  description: string;
  category: string;
  status?: string;
  image_url: string;
  url: string;
  end_date?: string;
  markets: Platform CMarketInfo[];
  outcomes?: Platform COutcome[];
  total_volume: number;
  volume_24h?: number;
  liquidity?: number;
  best_bid?: number;
  best_ask?: number;
  spread?: number;
  last_trade_price?: number;
  price_change_24h?: number;
  price_change_1w?: number;
}

export type Platform CPriceHistoryResponse = {
  series_ticker: string;
  timeframe: string;
  market_id: string;
  count: number;
  history: Array<{
    timestamp: number;
    price: number;
  }>;
  error?: string;
}

export type Platform COrderbookResponse = {
  series_ticker: string;
  market_ticker: string;
  bids: Array<{ price: number; size: number }>;
  asks: Array<{ price: number; size: number }>;
  spread: number;
  mid_price: number;
  timestamp?: string;
  error?: string;
}

export type Platform CTradesResponse = {
  series_ticker: string;
  count: number;
  trades: Array<{
    price: number;
    value: number;
    shares: number;
    side: string;
    outcome: string;
    timestamp: number;
    trader?: {
      name: string;
      wallet: string;
    };
    trade_id: string;
  }>;
  error?: string;
}

export type Platform CMarketFullDataResponse = {
  market: Platform CMarketDetailData;
  orderbook?: Platform COrderbookResponse;
  trades?: Platform CTradesResponse;
}

// Platform B Types
export type Platform BMarketInfo = {
  id: string;
  ticker: string;
  title: string;
  name: string;
  last_price: number;
  yes_price: number;
  no_price: number;
  volume: number;
  image_url?: string;
  kline?: Array<{
    id: number;
    open: string;
    high: string;
    low: string;
    close: string;
    vol: string;
    amount: string;
    count: number;
  }>;
  status: string;
  yes_pos?: string;  // Token ID for price history/orderbook API
  condition_id?: string;  // Condition ID for K-line API
}

export type Platform BMarketDetailData = {
  id: string;
  platform: string;
  type: string;  // 'multi' or 'binary'
  title: string;
  description: string;
  category: string;
  image_url?: string;
  end_date?: string;
  total_volume: number;
  volume_24h?: number;
  liquidity?: number;
  outcomes: Array<{
    name: string;
    token_id: string;
    price: number;
  }>;
  markets: Platform BMarketInfo[];
  price_history: Array<{
    timestamp: number;
    price: number;
  }>;
  url: string;
  condition_id?: string;
  chain_id?: number;
}

export type Platform BPriceHistoryResponse = {
  topic_id: string;
  timeframe: string;
  token_id: string;
  period: string;
  count: number;
  history: Array<{
    timestamp: number;
    price: number;
    open?: number;
    high?: number;
    low?: number;
    volume?: number;
  }>;
  error?: string;
}

export type Platform BOrderbookResponse = {
  topic_id: string;
  token_id: string;
  bids: Array<{ price: number; size: number }>;
  asks: Array<{ price: number; size: number }>;
  best_bid: number;
  best_ask: number;
  spread: number;
  mid_price: number;
  last_price?: number;
  pricing_type?: 'orderbook' | 'amm';
  timestamp?: number;
  error?: string;
}

export type Platform BHolderInfo = {
  wallet: string;
  name: string;
  avatar?: string;
  shares: number;
  profit: number;
  verified: boolean;
}

export type Platform BHoldersData = {
  yes: {
    total_holders: number;
    holders: Platform BHolderInfo[];
  };
  no: {
    total_holders: number;
    holders: Platform BHolderInfo[];
  };
}

export type Platform BTradesResponse = {
  trades: Array<{
    timestamp: number;
    side: 'buy' | 'sell';
    outcome: string;
    price: number;
    shares: number;
    value: number;
    user: string;
    user_avatar: string;
    wallet: string;
    whale: boolean;
  }>;
  total: number;
  page: number;
  limit: number;
}

export type Platform BMarketFullDataResponse = {
  market: Platform BMarketDetailData;
  orderbook: Platform BOrderbookResponse | null;
  price_history: Platform BPriceHistoryResponse | null;
  trades: Platform BTradesResponse | null;
  holders: Platform BHoldersData | null;
}

// ==================== Comments Types ====================

export type CommentItem = {
  id: string;
  content: string;
  user_name: string;
  user_avatar?: string;
  user_wallet?: string;
  created_at: number;
  likes_count: number;
  replies_count: number;
  position?: string;
  platform: string;
}

export type CommentsResponse = {
  platform: string;
  total: number;
  comments: CommentItem[];
  has_more: boolean;
  next_cursor?: string;  // For Platform C
  next_offset?: number;  // For Platform A
  next_page?: number;    // For Platform B
  error?: string;
}

export type Market = {
  id: string;
  platform: string;
  title: string;
  description: string;
  category: string;
  image_url: string | null;
  end_date: string | null;
  liquidity: number;
  volume_24h: number;
  volume_7d?: number;
  total_volume: number;
  token_id: string | null;
  condition_id?: string;  // Platform A condition_id for settlement
  outcomes: Array<{
    name: string;
    token_id: string;
    price: number;
  }>;
  url: string;
  event_title?: string;
  slug?: string;  // Market slug (for Platform D detail page)
}

export type Category = {
  id: string;
  name: string;
  name_zh: string;
}

export type Tag = {
  id: number | string;
  slug: string;
  label: string;
  platform_id: string;
  platform_name: string;
  count?: number;
}

export type HierarchicalTags = {
  top_level: Tag[];
  sub_tags: Record<string, Tag[]>;
}

export type HierarchicalTagsResponse = {
  platform_a: HierarchicalTags | null;
  platform_b: HierarchicalTags | null;
  platform_c: HierarchicalTags | null;
  platform_e: HierarchicalTags | null;
}

export type Platform DTrader = {
  address: string;
  name: string;
  roi: number;
  pfp: string | null;
  volume?: number;
  marketsTraded?: number;
}

export type Platform DStats = {
  total_volume: number | null;
}

export type SimpleTradingMarket = {
  ticker: string;
  name: string;
  priceOracleId: string;
  isClob: boolean;
}

export type CompareResult = {
  original_market: Market | null;
  search_query: string;
  exact_matches: (Market & { similarity_score: number; matched_outcome?: string })[];
  related_matches: (Market & { similarity_score: number; matched_outcome?: string })[];
  loose_matches: (Market & { similarity_score: number })[];
  total_matches: number;
  is_multi_choice: boolean;
  outcome_matches?: Record<string, Array<{
    platform: string;
    market: Market;
    outcome_name: string;
    original_price: number;
  }>>;
}

// Whale trades types
export type WhaleTrade = {
  id: string;
  platform: 'platform_a' | 'platform_c';
  market: string;
  outcome: string;
  amount: number;
  side: 'BUY' | 'SELL';
  price: number;
  time: string;
  time_ago: string;
  trader_address: string;
  category?: string;
  market_slug?: string;
  transaction_hash?: string;
}

export type WhaleTradesResponse = {
  trades: WhaleTrade[];
  total_count: number;
  total_volume: number;
  avg_amount: number;
  buy_count: number;
  sell_count: number;
  last_updated: string;
}

export type MarketSentiment = {
  buy_volume: number;
  sell_volume: number;
  buy_count: number;
  sell_count: number;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  sentiment_score: number;
}

export const marketApi = {
  // Get markets list
  getMarkets: async (params?: {
    category?: string;
    platform?: string;
    search?: string;
    tag_slug?: string;
    limit?: number;
    offset?: number;
    order_by?: string;
    lang?: string;
  }) => {
    const response = await api.get<{
      success: boolean;
      data: Market[];
      count: number;
      offset: number;
      has_more: boolean;
    }>('/markets', { params });
    return response.data;
  },

  // Compare markets across platforms
  compareMarkets: async (params: {
    platform: string;
    market_id: string;
    title: string;
    description?: string;
    outcomes?: Array<{ name: string; token_id: string; price: number }>;
  }) => {
    // Convert outcomes to JSON string for query parameter
    const queryParams = {
      ...params,
      outcomes: params.outcomes ? JSON.stringify(params.outcomes) : undefined
    };

    const response = await api.post<{
      success: boolean;
      data: CompareResult;
    }>('/markets/compare', null, { params: queryParams });
    return response.data;
  },

  // Get market detail
  getMarketDetail: async (marketId: string) => {
    const response = await api.get<{
      success: boolean;
      data: Market;
    }>(`/markets/${marketId}`);
    return response.data;
  },

  // Get market prices
  getMarketPrices: async (marketId: string) => {
    const response = await api.get<{
      success: boolean;
      data: Array<{
        platform: string;
        platform_name: string;
        best_bid: number | null;
        best_ask: number | null;
        spread: number | null;
      }>;
    }>(`/markets/${marketId}/prices`);
    return response.data;
  },

  // Get categories
  getCategories: async () => {
    const response = await api.get<{
      success: boolean;
      data: Category[];
    }>('/categories');
    return response.data;
  },

  // Get tags
  getTags: async (platform?: string) => {
    const response = await api.get<{
      success: boolean;
      data: Tag[];
    }>('/tags', { params: platform ? { platform } : undefined });
    return response.data;
  },

  // Get hierarchical tags
  getHierarchicalTags: async (platform?: string) => {
    const response = await api.get<{
      success: boolean;
      data: HierarchicalTagsResponse;
    }>('/tags/hierarchical', { params: platform ? { platform } : undefined });
    return response.data;
  },

  // Get platforms
  getPlatforms: async () => {
    const response = await api.get<{
      success: boolean;
      data: Array<{
        id: string;
        name: string;
        adapter_class: string;
        api_base_url: string;
        website_url: string;
        sort_order: number;
      }>;
    }>('/platforms');
    return response.data;
  },

  // Platform D-specific APIs
  platform_d: {
    // Get Platform D markets
    getMarkets: async (params?: {
      limit?: number;
      offset?: number;
      order_by?: string;
      search?: string;
      category?: string;
    }) => {
      const response = await api.get<{
        success: boolean;
        data: Market[];
        count: number;
        offset: number;
        has_more: boolean;
      }>('/platform_d/markets', { params });
      return response.data;
    },

    // Get market detail
    getMarketDetail: async (marketId: string) => {
      const response = await api.get<{
        success: boolean;
        data: Market;
      }>(`/platform_d/markets/${marketId}`);
      return response.data;
    },

    // Get leaderboard
    getLeaderboard: async (limit: number = 10) => {
      const response = await api.get<{
        success: boolean;
        data: Platform DTrader[];
        count: number;
      }>('/platform_d/leaderboard', { params: { limit } });
      return response.data;
    },

    // Get platform stats
    getStats: async () => {
      const response = await api.get<{
        success: boolean;
        data: Platform DStats;
      }>('/platform_d/stats');
      return response.data;
    },

    // Get simple trading markets
    getSimpleTradingMarkets: async () => {
      const response = await api.get<{
        success: boolean;
        data: SimpleTradingMarket[];
        count: number;
      }>('/platform_d/simple-trading');
      return response.data;
    },

    // Get tags
    getTags: async () => {
      const response = await api.get<{
        success: boolean;
        data: Tag[];
      }>('/platform_d/tags');
      return response.data;
    },

    // Get trader positions
    getTraderPositions: async (address: string) => {
      const response = await api.get<{
        success: boolean;
        data: any;
      }>(`/platform_d/positions/${address}`);
      return response.data;
    },
  },

  // Whale trades API
  whaleTrades: {
    // Get whale trades
    getTrades: async (params?: {
      platform?: 'platform_a' | 'platform_c' | 'all';
      threshold?: number;
      category?: string;
      time_range?: '1h' | '24h' | '7d' | 'all';
      limit?: number;
    }) => {
      const response = await api.get<WhaleTradesResponse>('/whale-trades', { params });
      return response.data;
    },

    // Get market sentiment
    getSentiment: async (params?: {
      platform?: 'platform_a' | 'platform_c' | 'all';
      time_range?: '1h' | '24h' | '7d' | 'all';
    }) => {
      const response = await api.get<MarketSentiment>('/whale-trades/sentiment', { params });
      return response.data;
    },

    // Get available categories
    getCategories: async () => {
      const response = await api.get<{ categories: string[] }>('/whale-trades/categories');
      return response.data;
    },
  },

  // Market Radar API
  marketRadar: {
    // Get anomaly events
    getEvents: async (params?: {
      time_range?: '1h' | '6h' | '24h' | 'all';
      anomaly_type?: string;
      min_score?: number;
      market_type?: 'short_term' | 'sports' | 'general' | 'all';
      limit?: number;
    }) => {
      const response = await api.get<MarketRadarResponse>('/market-radar', { params });
      return response.data;
    },

    // Get hot markets
    getHotMarkets: async (params?: {
      time_range?: '1h' | '6h' | '24h' | 'all';
      limit?: number;
    }) => {
      const response = await api.get<HotMarketsResponse>('/market-radar/hot-markets', { params });
      return response.data;
    },

    // Get config
    getConfig: async () => {
      const response = await api.get<MarketRadarConfig>('/market-radar/config');
      return response.data;
    },
  },

  // NBA API
  nba: {
    // Get NBA games
    getGames: async (params?: {
      value_only?: boolean;
      min_volume?: number;
      min_edge?: number;
      limit?: number;
    }) => {
      const response = await api.get<NBAGamesResponse>('/nba/games', { params });
      return response.data;
    },

    // Get value picks
    getValuePicks: async (params?: {
      min_edge?: number;
      limit?: number;
    }) => {
      const response = await api.get<NBAValuePicksResponse>('/nba/value-picks', { params });
      return response.data;
    },

    // Get standings
    getStandings: async () => {
      const response = await api.get<NBAStandingsResponse>('/nba/standings');
      return response.data;
    },

    // Get config
    getConfig: async () => {
      const response = await api.get<NBAConfig>('/nba/config');
      return response.data;
    },
  },

  // Last Chance API
  lastChance: {
    // Get ending markets
    getMarkets: async (params?: {
      urgency?: 'critical' | 'urgent' | 'soon' | 'normal';
      min_liquidity?: number;
      min_volume?: number;
      category?: string;
      search?: string;
      limit?: number;
    }) => {
      const response = await api.get<LastChanceResponse>('/last-chance/markets', { params });
      return response.data;
    },

    // Get stats
    getStats: async () => {
      const response = await api.get<{
        total_markets: number;
        by_urgency: Record<string, { count: number; total_volume: number; total_liquidity: number }>;
        categories: string[];
        last_updated: string;
      }>('/last-chance/stats');
      return response.data;
    },
  },

  // Latest Markets API (4 platforms)
  latestMarkets: {
    // Get latest markets from all 4 platforms
    getMarkets: async (params?: {
      limit?: number;
    }) => {
      const response = await api.get<LatestMarketsResponse>('/latest-markets', { params });
      return response.data;
    },
  },

  // Platform B Launch API - Token Launch Intelligence
  platform_bLaunch: {
    // Get all markets
    getMarkets: async (params?: {
      category?: string;
      search?: string;
      sort_by?: string;
      limit?: number;
      token_launch_only?: boolean;
    }) => {
      const response = await api.get<{
        markets: any[];
        total: number;
        categories: string[];
      }>('/platform_b-launch/markets', { params });
      return response.data;
    },

    // Get token launch markets
    getTokenLaunchMarkets: async (params?: {
      category?: string;
      min_probability?: number;
      limit?: number;
    }) => {
      const response = await api.get<{
        markets: any[];
        hot_markets: any[];
        total: number;
        hot_count: number;
      }>('/platform_b-launch/token-launch', { params });
      return response.data;
    },

    // Get calendar view
    getCalendar: async () => {
      const response = await api.get<{
        calendar: any[];
        total_events: number;
      }>('/platform_b-launch/calendar');
      return response.data;
    },

    // Get stats
    getStats: async () => {
      const response = await api.get<{
        total_markets: number;
        token_launch_markets: number;
        hot_markets: number;
        total_volume: number;
        categories: Record<string, { count: number; volume: number }>;
        updated_at: string | null;
      }>('/platform_b-launch/stats');
      return response.data;
    },

    // Force refresh
    refresh: async () => {
      const response = await api.post<{
        message: string;
        updated_at: string;
      }>('/platform_b-launch/refresh');
      return response.data;
    },

    // Get market detail
    getMarketDetail: async (marketId: number) => {
      const response = await api.get<any>(`/platform_b-launch/market/${marketId}`);
      return response.data;
    },
  },

  // Platform B Whale API - Whale Order Monitoring
  platform_bWhale: {
    // Get markets with orderbook data
    getMarkets: async (params?: { limit?: number }) => {
      const response = await api.get<{
        markets: any[];
        total: number;
        updated_at: string | null;
      }>('/platform_b-whale/markets', { params });
      return response.data;
    },

    // Get whale orders
    getWhales: async (params?: {
      threshold?: number;
      side?: string;
      limit?: number;
    }) => {
      const response = await api.get<{
        whales: any[];
        total: number;
        threshold: number;
        updated_at: string | null;
      }>('/platform_b-whale/whales', { params });
      return response.data;
    },

    // Get stats
    getStats: async () => {
      const response = await api.get<{
        total_markets: number;
        total_volume: number;
        whale_count: number;
        total_bid_depth: number;
        total_ask_depth: number;
        buy_whales: number;
        sell_whales: number;
        top_whales: any[];
        updated_at: string | null;
      }>('/platform_b-whale/stats');
      return response.data;
    },

    // Get orderbook
    getOrderbook: async (tokenId: string) => {
      const response = await api.get<{
        bids: any[];
        asks: any[];
        bid_depth: number;
        ask_depth: number;
      }>(`/platform_b-whale/orderbook/${encodeURIComponent(tokenId)}`);
      return response.data;
    },

    // Force refresh
    refresh: async () => {
      const response = await api.post<{ message: string; updated_at: string }>('/platform_b-whale/refresh');
      return response.data;
    },
  },

  // Market Detail API
  marketDetail: {
    // Get market detail
    getMarketDetail: async (slug: string) => {
      const response = await api.get<MarketDetailData>(`/market-detail/platform_a/${slug}`);
      return response.data;
    },

    // Get price history
    getPriceHistory: async (slug: string, tokenId: string, timeframe: string = '1w', fidelity?: number) => {
      const params: any = { token_id: tokenId, timeframe };
      if (fidelity) params.fidelity = fidelity;
      const response = await api.get<PriceHistoryResponse>(`/market-detail/platform_a/${slug}/price-history`, { params });
      return response.data;
    },

    // Get orderbook
    getOrderbook: async (slug: string, tokenIds: string, depth: number = 20) => {
      const response = await api.get<OrderbookResponse>(`/market-detail/platform_a/${slug}/orderbook`, {
        params: { token_ids: tokenIds, depth }
      });
      return response.data;
    },

    // Get recent trades (with optional market_slug filter for sub-market)
    getTrades: async (slug: string, eventId: string, limit: number = 50, offset: number = 0, minAmount: number = 1, conditionId?: string, marketSlug?: string) => {
      const params: Record<string, any> = { event_id: eventId, limit, offset, min_amount: minAmount };
      if (conditionId) params.condition_id = conditionId;
      if (marketSlug) params.market_slug = marketSlug;
      const response = await api.get<TradesResponse>(`/market-detail/platform_a/${slug}/trades`, { params });
      return response.data;
    },

    // Get holders
    getHolders: async (slug: string, conditionId: string, limit: number = 30) => {
      const response = await api.get<HoldersResponse>(`/market-detail/platform_a/${slug}/holders`, {
        params: { condition_id: conditionId, limit }
      });
      return response.data;
    },

    // Get last prices
    getLastPrices: async (slug: string, tokenIds: string) => {
      const response = await api.get<LastPricesResponse>(`/market-detail/platform_a/${slug}/last-prices`, {
        params: { token_ids: tokenIds }
      });
      return response.data;
    },

    // Get full data (aggregated)
    getFullData: async (slug: string, includeOrderbook: boolean = true, includeTrades: boolean = true, includeHolders: boolean = false) => {
      const response = await api.get<MarketFullDataResponse>(`/market-detail/platform_a/${slug}/full`, {
        params: {
          include_orderbook: includeOrderbook,
          include_trades: includeTrades,
          include_holders: includeHolders
        }
      });
      return response.data;
    },

    // ==================== Platform C Market Detail APIs ====================

    // Get Platform C market detail
    getPlatform CMarketDetail: async (seriesTicker: string) => {
      const response = await api.get<Platform CMarketDetailData>(`/market-detail/platform_c/${seriesTicker}`);
      return response.data;
    },

    // Get Platform C price history
    getPlatform CPriceHistory: async (seriesTicker: string, marketId: string, timeframe: string = '1w', periodInterval?: number) => {
      const params: any = { market_id: marketId, timeframe };
      if (periodInterval) params.period_interval = periodInterval;
      const response = await api.get<Platform CPriceHistoryResponse>(`/market-detail/platform_c/${seriesTicker}/price-history`, { params });
      return response.data;
    },

    // Get Platform C orderbook
    getPlatform COrderbook: async (seriesTicker: string, marketTicker: string) => {
      const response = await api.get<Platform COrderbookResponse>(`/market-detail/platform_c/${seriesTicker}/orderbook`, {
        params: { market_ticker: marketTicker }
      });
      return response.data;
    },

    // Get Platform C recent trades (with optional ticker filter for sub-market)
    getPlatform CTrades: async (seriesTicker: string, limit: number = 50, ticker?: string) => {
      const params: Record<string, any> = { limit };
      if (ticker) {
        params.ticker = ticker;
      }
      const response = await api.get<Platform CTradesResponse>(`/market-detail/platform_c/${seriesTicker}/trades`, {
        params
      });
      return response.data;
    },

    // Get Platform C full data (aggregated)
    getPlatform CFullData: async (seriesTicker: string, includeOrderbook: boolean = true, includeTrades: boolean = true) => {
      const response = await api.get<Platform CMarketFullDataResponse>(`/market-detail/platform_c/${seriesTicker}/full`, {
        params: {
          include_orderbook: includeOrderbook,
          include_trades: includeTrades
        }
      });
      return response.data;
    },

    // ==================== Platform B Market Detail APIs ====================

    // Get Platform B market detail
    getPlatform BMarketDetail: async (topicId: string) => {
      const response = await api.get<Platform BMarketDetailData>(`/market-detail/platform_b/${topicId}`);
      return response.data;
    },

    // Get Platform B price history (detailed K-line data)
    getPlatform BPriceHistory: async (topicId: string, timeframe: string = '1w', tokenId?: string, questionId?: string) => {
      const params: any = { timeframe };
      if (tokenId) params.token_id = tokenId;
      if (questionId) params.question_id = questionId;
      const response = await api.get<Platform BPriceHistoryResponse>(`/market-detail/platform_b/${topicId}/price-history`, { params });
      return response.data;
    },

    // Get Platform B orderbook
    getPlatform BOrderbook: async (topicId: string, tokenId?: string, questionId?: string) => {
      const params: any = {};
      if (tokenId) params.token_id = tokenId;
      if (questionId) params.question_id = questionId;
      const response = await api.get<Platform BOrderbookResponse>(`/market-detail/platform_b/${topicId}/orderbook`, { params });
      return response.data;
    },

    // Get Platform B full data (with orderbook, detailed price history, holders, and trades)
    getPlatform BFullData: async (topicId: string, timeframe: string = '1w') => {
      const response = await api.get<Platform BMarketFullDataResponse>(`/market-detail/platform_b/${topicId}/full`, {
        params: { timeframe, include_orderbook: true, include_price_history: true, include_holders: true, include_trades: true }
      });
      return response.data;
    },

    // Get Platform B trades (with optional sub_market_name filter for sub-market)
    getPlatform BTrades: async (topicId: string, page: number = 1, limit: number = 20, subMarketName?: string) => {
      const params: Record<string, any> = { page, limit };
      if (subMarketName) params.sub_market_name = subMarketName;
      const response = await api.get<{ trades: any[]; total?: number }>(`/market-detail/platform_b/${topicId}/trades`, { params });
      return response.data;
    },

    // ==================== Comments APIs ====================

    // Get Platform A comments
    getPlatform AComments: async (slug: string, seriesId: string, limit: number = 20, offset: number = 0) => {
      const response = await api.get<CommentsResponse>(`/market-detail/platform_a/${slug}/comments`, {
        params: { series_id: seriesId, limit, offset }
      });
      return response.data;
    },

    // Get Platform C comments
    getPlatform CComments: async (seriesTicker: string, limit: number = 20, cursor?: string) => {
      const params: Record<string, any> = { limit };
      if (cursor) params.cursor = cursor;
      const response = await api.get<CommentsResponse>(`/market-detail/platform_c/${seriesTicker}/comments`, { params });
      return response.data;
    },

    // Get Platform B comments
    getPlatform BComments: async (topicId: string, limit: number = 20, page: number = 1, sortBy: number = 1) => {
      const response = await api.get<CommentsResponse>(`/market-detail/platform_b/${topicId}/comments`, {
        params: { limit, page, sort_by: sortBy }
      });
      return response.data;
    },

    // ==================== Platform E Market Detail APIs ====================

    // Get Platform E market detail
    getPlatform EMarketDetail: async (slug: string) => {
      const response = await api.get(`/market-detail/platform_e/${slug}`);
      return response.data;
    },

    // Get Platform E price history
    getPlatform EPriceHistory: async (slug: string, tokenId: string, interval: string = '1h', fidelity: number = 60, startTs?: number, endTs?: number) => {
      const params: any = { token_id: tokenId, interval, fidelity };
      if (startTs) params.start_ts = startTs;
      if (endTs) params.end_ts = endTs;
      const response = await api.get(`/market-detail/platform_e/${slug}/price-history`, { params });
      return response.data;
    },

    // Get Platform E orderbook
    getPlatform EOrderbook: async (slug: string, tokenId: string) => {
      const response = await api.get(`/market-detail/platform_e/${slug}/orderbook`, {
        params: { token_id: tokenId }
      });
      return response.data;
    },

    // Get Platform E trades
    getPlatform ETrades: async (slug: string, tokenId: string, limit: number = 20) => {
      const response = await api.get(`/market-detail/platform_e/${slug}/trades`, {
        params: { token_id: tokenId, limit }
      });
      return response.data;
    },

    // Get Platform E full data (aggregated)
    getPlatform EFullData: async (slug: string, includeOrderbook: boolean = true, includeTrades: boolean = true, tradesLimit: number = 20) => {
      const response = await api.get(`/market-detail/platform_e/${slug}/full`, {
        params: {
          include_orderbook: includeOrderbook,
          include_trades: includeTrades,
          trades_limit: tradesLimit,
        }
      });
      return response.data;
    },

    getPlatform EFeed: async (feedType: 'related' | 'trending' | 'popular', limit: number = 5) => {
      const response = await api.get(`/market-detail/platform_e/feed/${feedType}`, { params: { limit } });
      return response.data;
    },
  },

  // EPL API
  epl: {
    // Get EPL games
    getGames: async (params?: {
      days?: number;
      value_only?: boolean;
      min_volume?: number;
      min_edge?: number;
      limit?: number;
    }) => {
      const response = await api.get<EPLGamesResponse>('/epl/games', { params });
      return response.data;
    },

    // Get value picks
    getValuePicks: async (params?: {
      min_edge?: number;
      limit?: number;
    }) => {
      const response = await api.get<EPLValuePicksResponse>('/epl/value-picks', { params });
      return response.data;
    },

    // Get standings
    getStandings: async () => {
      const response = await api.get<EPLStandingsResponse>('/epl/standings');
      return response.data;
    },

    // Get config
    getConfig: async () => {
      const response = await api.get<EPLConfig>('/epl/config');
      return response.data;
    },
  },

  // CS2 电竞 API
  cs2: {
    // Get overview (homepage data)
    getOverview: async () => {
      const response = await api.get<CS2OverviewResponse>('/cs2/overview');
      return response.data;
    },

    // Get matches
    getMatches: async (params?: {
      status?: 'upcoming' | 'running' | 'all';
      limit?: number;
    }) => {
      const response = await api.get<CS2MatchesResponse>('/cs2/matches', { params });
      return response.data;
    },

    // Get match detail
    getMatchDetail: async (matchId: number) => {
      const response = await api.get<CS2MatchDetailResponse>(`/cs2/matches/${matchId}`);
      return response.data;
    },

    // Get teams
    getTeams: async (params?: { limit?: number }) => {
      const response = await api.get<CS2TeamsResponse>('/cs2/teams', { params });
      return response.data;
    },

    // Get team detail
    getTeamDetail: async (teamId: number) => {
      const response = await api.get<CS2TeamDetailResponse>(`/cs2/teams/${teamId}`);
      return response.data;
    },

    // Get players
    getPlayers: async (params?: { limit?: number }) => {
      const response = await api.get<CS2PlayersResponse>('/cs2/players', { params });
      return response.data;
    },

    // Get player detail
    getPlayerDetail: async (playerId: number) => {
      const response = await api.get<CS2PlayerDetailResponse>(`/cs2/players/${playerId}`);
      return response.data;
    },

    // Get tournaments
    getTournaments: async (params?: { limit?: number }) => {
      const response = await api.get<CS2TournamentsResponse>('/cs2/tournaments', { params });
      return response.data;
    },

    // Get CS2 markets from Platform A
    getMarkets: async () => {
      const response = await api.get<CS2MarketsResponse>('/cs2/markets');
      return response.data;
    },

    // Get market detail
    getMarketDetail: async (marketId: string) => {
      const response = await api.get<CS2MarketDetailResponse>(`/cs2/markets/${marketId}`);
      return response.data;
    },

    // AI match analysis
    analyzeMatch: async (matchData: CS2AIAnalysisRequest) => {
      const response = await api.post<CS2AIAnalysisResponse>('/cs2/ai-analysis', matchData);
      return response.data;
    },
  },
};

// Market Radar types
export type AnomalyEvent = {
  id: string;
  timestamp: number;
  datetime: string;
  market: string;
  market_slug: string;
  condition_id: string;
  market_type: 'short_term' | 'sports' | 'general';
  anomalies: string[];
  score: number;
  total_volume: number;
  net_volume: number;
  volume_ratio: number;
  trade_size: number;
  price_range_pct: number;
  is_buy: boolean;
  trade_count: number;
  wallet_count: number;
  price_change?: {
    change: number;
    direction: 'up' | 'down' | 'flat';
    future_price: number;
    event_price: number;
  };
}

export type MarketRadarResponse = {
  events: AnomalyEvent[];
  total_count: number;
  stats: {
    markets_analyzed: number;
    total_events: number;
    anomaly_types: Record<string, number>;
    market_types: Record<string, number>;
    total_volume: number;
  };
  sentiment: {
    label: string;
    buy_pct: number;
    sell_pct: number;
    buy_volume: number;
    sell_volume: number;
    buy_count: number;
    sell_count: number;
  };
  last_updated: string;
}

export type HotMarketsResponse = {
  hot_markets: {
    market: string;
    market_slug: string;
    market_type: string;
    event_count: number;
    total_volume: number;
    max_score: number;
  }[];
  last_updated: string;
}

export type MarketRadarConfig = {
  anomaly_types: Record<string, {
    name: string;
    name_en: string;
    icon: string;
  }>;
  market_types: Record<string, {
    name: string;
    name_en: string;
  }>;
  score_levels: Record<string, {
    min: number;
    label: string;
    label_en: string;
  }>;
}

// NBA types
export type NBATeamStats = {
  team_name: string;
  abbrev: string;
  wins: number;
  losses: number;
  win_rate: number;
  streak: string;
  last_10: string;
}

export type NBATeamInfo = {
  name: string;
  espn_name: string;
  abbrev: string;
  market_price: number;
  stats?: NBATeamStats;
  predicted_prob?: number;
  value?: number;
}

export type NBAGame = {
  event_id: string;
  event_slug: string;
  title: string;
  team_a: NBATeamInfo;
  team_b: NBATeamInfo;
  market_id: string;
  market_slug: string;
  volume: number;
  liquidity: number;
  start_time: string;
  end_date: string;
  has_value?: boolean;
  value_team?: string;
  value_edge?: number;
}

export type NBAGamesResponse = {
  games: NBAGame[];
  total_count: number;
  stats: {
    total_games: number;
    value_games: number;
    total_volume: number;
    avg_edge: number;
  };
  last_updated: string;
}

export type NBAValuePick = {
  title: string;
  pick: string;
  pick_abbrev: string;
  opponent: string;
  opponent_abbrev: string;
  market_price: number;
  predicted_prob: number;
  edge: number;
  edge_pct: string;
  volume: number;
  pick_stats: NBATeamStats;
  opponent_stats: NBATeamStats;
  market_id: string;
  event_slug: string;
}

export type NBAValuePicksResponse = {
  picks: NBAValuePick[];
  total_count: number;
  min_edge_used: number;
  last_updated: string;
}

export type NBAStandingsResponse = {
  standings: NBATeamStats[];
  total_teams: number;
  last_updated: string;
}

export type NBAConfig = {
  value_threshold: number;
  value_threshold_pct: string;
  description: Record<string, string>;
}

// EPL types
export type EPLTeamStats = {
  team_name: string;
  abbrev: string;
  logo: string;
  rank: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  goals_for: number;
  goals_against: number;
  goal_diff: number;
  win_rate: number;
  form: string;
}

export type EPLTeamInfo = {
  name: string;
  abbrev: string;
  logo: string;
  stats?: EPLTeamStats;
}

export type EPLGame = {
  event_id: string;
  event_slug: string;
  title: string;
  start_time: string;
  end_date: string;
  home_team: EPLTeamInfo;
  away_team: EPLTeamInfo;
  home_price: number;
  draw_price: number;
  away_price: number;
  home_expected: number;
  draw_expected: number;
  away_expected: number;
  home_value: number;
  draw_value: number;
  away_value: number;
  volume: number;
  liquidity: number;
  has_value?: boolean;
  value_pick?: string;
  value_type?: 'home' | 'draw' | 'away';
  value_edge?: number;
}

export type EPLGamesResponse = {
  games: EPLGame[];
  total_count: number;
  stats: {
    total_games: number;
    value_games: number;
    total_volume: number;
    avg_edge: number;
  };
  last_updated: string;
}

export type EPLValuePick = {
  title: string;
  pick: string;
  pick_abbrev: string;
  pick_type: 'home' | 'draw' | 'away';
  home_team: string;
  away_team: string;
  market_price: number;
  expected_prob: number;
  edge: number;
  edge_pct: string;
  volume: number;
  event_slug: string;
}

export type EPLValuePicksResponse = {
  picks: EPLValuePick[];
  total_count: number;
  min_edge_used: number;
  last_updated: string;
}

export type EPLStandingsResponse = {
  standings: EPLTeamStats[];
  total_teams: number;
  last_updated: string;
}

export type EPLConfig = {
  value_threshold: number;
  value_threshold_pct: string;
  teams: string[];
  description: Record<string, string>;
}

// CS2 电竞 types
export type CS2Match = {
  id: number;
  name: string;
  status: 'not_started' | 'running' | 'finished';
  scheduled_at: string;
  begin_at: string | null;
  end_at: string | null;
  number_of_games: number;
  match_type: string;
  league: {
    id: number;
    name: string;
    slug: string;
    image_url: string | null;
  };
  serie: {
    id: number;
    name: string;
    slug: string;
  };
  tournament: {
    id: number;
    name: string;
    slug: string;
  };
  opponents: Array<{
    opponent: {
      id: number;
      name: string;
      acronym: string;
      image_url: string | null;
      slug: string;
    };
    type: string;
  }>;
  results: Array<{
    team_id: number;
    score: number;
  }>;
  winner: {
    id: number;
    name: string;
  } | null;
  streams_list?: Array<{
    main: boolean;
    language: string;
    embed_url: string;
    raw_url: string;
    official?: boolean;
  }>;
};

export type CS2Team = {
  id: number;
  name: string;
  acronym: string;
  slug: string;
  image_url: string | null;
  location: string | null;
  current_videogame?: {
    id: number;
    name: string;
    slug: string;
  };
  players?: Array<{
    id: number;
    name: string;
    role: string | null;
    nationality: string | null;
  }>;
};

export type CS2Player = {
  id: number;
  name: string;
  first_name: string | null;
  last_name: string | null;
  slug: string;
  image_url: string | null;
  role: string | null;
  hometown: string | null;
  nationality: string | null;
  birthday: string | null;
  current_team: {
    id: number;
    name: string;
    acronym: string;
    image_url: string | null;
  } | null;
};

export type CS2Tournament = {
  id: number;
  name: string;
  slug: string;
  tier: string;
  begin_at: string | null;
  end_at: string | null;
  prizepool: string | null;
  league: {
    id: number;
    name: string;
    image_url: string | null;
  };
  serie: {
    id: number;
    name: string;
  };
  videogame: {
    id: number;
    name: string;
  };
};

export type CS2Market = {
  id: string;
  question: string;
  slug: string;
  conditionId: string;
  outcomes: string[];
  outcomePrices: number[];
  volume: number;
  volume24hr: number;
  liquidity: number;
  bestBid: number;
  bestAsk: number;
  spread: number;
  lastTradePrice: number;
  closed: boolean;
  endDate: string | null;
  image: string | null;
  description: string | null;
  category: string | null;
};

export type CS2OverviewResponse = {
  success: boolean;
  data: {
    liveMatches: CS2Match[];
    upcomingMatches: CS2Match[];
    topTeams: CS2Team[];
    tournaments: CS2Tournament[];
    markets: CS2Market[];
  };
};

export type CS2MatchesResponse = {
  success: boolean;
  data: CS2Match[];
  count: number;
};

export type CS2MatchDetailResponse = {
  success: boolean;
  data: CS2Match;
};

export type CS2TeamsResponse = {
  success: boolean;
  data: CS2Team[];
  count: number;
};

export type CS2TeamDetailResponse = {
  success: boolean;
  data: CS2Team;
};

export type CS2PlayersResponse = {
  success: boolean;
  data: CS2Player[];
  count: number;
};

export type CS2PlayerDetailResponse = {
  success: boolean;
  data: CS2Player;
};

export type CS2TournamentsResponse = {
  success: boolean;
  data: CS2Tournament[];
  count: number;
};

export type CS2MarketsResponse = {
  success: boolean;
  data: CS2Market[];
  count: number;
};

export type CS2MarketDetailResponse = {
  success: boolean;
  data: CS2Market;
};

export type CS2AIAnalysisRequest = {
  team1: {
    name: string;
    id?: number;
    ranking?: number;
    winRate?: number;
    recentWinRate?: number;
    roster?: Array<{ nickname: string; role: string; rating: number }>;
    mapStats?: Array<{ map: string; winRate: number }>;
  };
  team2: {
    name: string;
    id?: number;
    ranking?: number;
    winRate?: number;
    recentWinRate?: number;
    roster?: Array<{ nickname: string; role: string; rating: number }>;
    mapStats?: Array<{ map: string; winRate: number }>;
  };
  headToHead?: {
    totalMatches: number;
    team1Wins: number;
    team2Wins: number;
  };
  platform_a?: {
    team1Odds: number;
    team2Odds: number;
    volume: number;
  };
  tournament?: {
    name: string;
    tier: string;
    stage: string;
  };
  bestOf?: number;
};

export type CS2AIAnalysisResponse = {
  success: boolean;
  from_cache?: boolean;
  cache_key?: string;
  cached_at?: string;
  data?: {
    analysis?: {
      prediction?: {
        winner: string;
        confidence: number;
        score?: string;
        reasoning?: string;
      };
      marketAnalysis?: {
        platform_aFair: boolean;
        valueBet: string | null;
        expectedValue: number;
        analysis: string;
      };
      keyMatchups?: string[];
      mapPrediction?: {
        team1Pick: string;
        team2Pick: string;
        decider: string;
        analysis: string;
      };
      riskFactors?: string[];
      summary?: string;
    };
    raw?: string;
    cached?: boolean;
    error?: string;
    generated_at?: string;
    match_id?: number | null;
  };
}

// Last Chance types
export type LastChanceMarket = {
  id: string;
  question: string;
  slug: string;
  category: string;
  end_date: string;
  end_date_formatted: string;
  price: number;
  liquidity: number;
  volume: number;
  urgency: {
    level: 'critical' | 'urgent' | 'soon' | 'normal' | 'expired';
    hours: number;
    label: string;
    label_en: string;
  };
  countdown: {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    total_seconds: number;
    formatted: string;
  };
  image: string;
}

export type LastChanceResponse = {
  markets: LastChanceMarket[];
  total_count: number;
  stats: {
    total: number;
    critical: number;
    urgent: number;
    soon: number;
    total_volume: number;
    total_liquidity: number;
  };
  last_updated: string;
}

// Latest Markets types
export type LatestMarket = {
  id: string;
  title: string;
  slug: string;
  image: string | null;
  created_at: string;
  time_ago: string;
  volume: number;
  liquidity: number;
  yes_price: number;
  no_price: number;
  end_date: string | null;
  url: string;
  category: string;
  external_only?: boolean;  // MVE markets should open in external site
}

export type PlatformMarkets = {
  platform: string;
  platform_name: string;
  color: string;
  markets: LatestMarket[];
  success: boolean;
  error: string | null;
}

export type LatestMarketsResponse = {
  platforms: PlatformMarkets[];
  stats: {
    total_platforms: number;
    successful_platforms: number;
    total_markets: number;
  };
  last_updated: string;
}

// Market Detail types
export type MarketDetailData = {
  id: string;
  slug: string;
  platform: string;
  title: string;
  description?: string;
  image_url?: string;
  end_date?: string;
  url: string;
  condition_id?: string;
  event_id?: string;  // For fetching trades
  outcomes: Array<{
    name: string;
    price: number;
    token_id?: string;
  }>;
  best_bid?: number;
  best_ask?: number;
  spread?: number;
  last_trade_price?: number;
  price_change_24h?: number;
  price_change_1w?: number;
  price_change_1m?: number;
  total_volume?: number;
  volume_24h?: number;
  volume_1w?: number;
  volume_1m?: number;
  liquidity?: number;
  clob_token_ids?: string[];
  // Multi-choice market sub-markets
  markets?: Array<{
    id: string;
    slug: string;
    title: string;
    question?: string;
    image_url?: string;
    last_price: number;
    volume: number;
    clob_token_ids?: string[];
    condition_id?: string;  // Sub-market's condition_id for fetching trades
  }>;
}

export type PriceHistoryResponse = {
  slug: string;
  timeframe: string;
  token_id: string;
  start_ts: number;
  fidelity: number;
  count: number;
  history: Array<{
    timestamp: number;
    price: number;
  }>;
  error?: string;
}

export type OrderbookResponse = {
  slug: string;
  count: number;
  orderbooks: Array<{
    token_id: string;
    market?: string;
    bids: Array<{ price: number; size: number }>;
    asks: Array<{ price: number; size: number }>;
    spread: number;
    mid_price: number;
    tick_size: number;
    min_order_size: number;
    timestamp?: string;
  }>;
}

export type TradesResponse = {
  slug: string;
  event_id: string;
  count: number;
  trades: Array<{
    price: number;
    value: number;
    shares: number;
    side: string;
    outcome: string;
    outcome_index?: number;
    timestamp: number;
    trader: {
      name: string;
      wallet: string;
      profile_image?: string;
    };
    tx_hash: string;
    market_title?: string;
    market_slug?: string;
  }>;
  error?: string;
}

export type HoldersResponse = {
  slug: string;
  condition_id: string;
  yes: {
    total_holders: number;
    holders: Array<{
      wallet: string;
      name: string;
      pseudonym?: string;
      bio?: string;
      shares: number;
      profile_image?: string;
      verified: boolean;
      token_id?: string;
    }>;
  };
  no: {
    total_holders: number;
    holders: Array<{
      wallet: string;
      name: string;
      pseudonym?: string;
      bio?: string;
      shares: number;
      profile_image?: string;
      verified: boolean;
      token_id?: string;
    }>;
  };
  error?: string;
}

export type LastPricesResponse = {
  slug: string;
  count: number;
  prices: Array<{
    token_id: string;
    price: number;
    timestamp?: number;
  }>;
}

export type MarketFullDataResponse = {
  market: MarketDetailData;
  orderbook?: OrderbookResponse['orderbooks'];
  trades?: TradesResponse['trades'];
  holders?: HoldersResponse;
}

// Smart Money Monitor types
export type TradingSignal = {
  id: string;
  signal_type: string;
  timestamp: string;
  trader_address: string;
  trader_name: string;
  market_title: string;
  condition_id: string;
  outcome: string;
  size: number;
  size_change: number;
  avg_price: number;
  current_price: number;
  position_value: number;
  pnl: number;
  pnl_percent: number;
  confidence: number;
  alpha: number;
  risk_level: string;
  strength: number;
  trader_win_rate: number;
  trader_roi: number;
  trader_total_trades: number;
  market_url: string;
  is_read: boolean;
  trader_tags?: string[];  // 从聪明钱系统同步的自动标签
  trader_notes?: string;   // 手动备注
  _isNew?: boolean;  // 前端用于标记新信号的动画效果
};

export type MonitorStatus = {
  is_monitoring: boolean;
  watched_count: number;
  signals_count: number;
  last_check: string | null;
};

// Smart Money Monitor API
// 使用相对路径通过 nginx 代理，避免 HTTPS 混合内容问题
const SMART_MONEY_API_BASE = import.meta.env.VITE_SMART_MONEY_API_URL || '/smart-money-api';

// Platform D Detail Types
export type Platform DAssetPrice = {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  timestamp: string;
  source: string;
};

export type Platform DMarketDetail = {
  slug: string;
  platform: string;
  title: string;
  description: string;
  status: string;
  type: string;
  deadline: string | null;
  yes_price: number;
  no_price: number;
  volume: number;
  liquidity: number;
  target_price: number | null;
  asset_symbol: string | null;
  address: string;
  image_url: string | null;
  categories: string[];
  url: string;
};

export type Platform DPriceHistory = {
  slug: string;
  interval: string;
  title: string;
  status: string;
  count: number;
  history: Array<{
    timestamp: number;
    price: number;
  }>;
};

export type Platform DOrderbook = {
  slug: string;
  bids: Array<{ price: number; size: number; side: string }>;
  asks: Array<{ price: number; size: number; side: string }>;
  midpoint: number;
  max_spread: string;
  min_size: string;
  error?: string;
};

export type Platform DRealtimeData = {
  market: {
    slug: string;
    title: string;
    status: string;
    type: string;
    deadline: string | null;
    yes_price: number;
    no_price: number;
    volume: number;
    liquidity: number;
    address: string;
  };
  target_price: number | null;
  asset_symbol: string | null;
  asset_price: Platform DAssetPrice | null;
  price_gap: number | null;
  price_gap_percent: number | null;
  is_above_target?: boolean;
};

export type Platform DFullData = {
  market: Platform DMarketDetail;
  target_price: number | null;
  asset_symbol: string | null;
  asset_price: Platform DAssetPrice | null;
  price_gap: number | null;
  price_gap_percent: number | null;
  is_above_target: boolean | null;
  orderbook: Platform DOrderbook | null;
  price_history: Platform DPriceHistory | null;
};

// Platform D Detail API
export const platform_dDetailApi = {
  // Get market detail
  getMarketDetail: async (slug: string) => {
    const response = await api.get<Platform DMarketDetail>(`/market-detail/platform_d/${slug}`);
    return response.data;
  },

  // Get price history
  getPriceHistory: async (slug: string, interval: string = '1w') => {
    const response = await api.get<Platform DPriceHistory>(`/market-detail/platform_d/${slug}/price-history`, {
      params: { interval }
    });
    return response.data;
  },

  // Get orderbook
  getOrderbook: async (slug: string) => {
    const response = await api.get<Platform DOrderbook>(`/market-detail/platform_d/${slug}/orderbook`);
    return response.data;
  },

  // Get Pyth realtime price
  getPythPrice: async (symbol: string) => {
    const response = await api.get<Platform DAssetPrice>(`/market-detail/platform_d/pyth/${symbol}`);
    return response.data;
  },

  // Get realtime data (market + asset price)
  getRealtimeData: async (slug: string) => {
    const response = await api.get<Platform DRealtimeData>(`/market-detail/platform_d/${slug}/realtime`);
    return response.data;
  },

  // Get full data (aggregated)
  getFullData: async (slug: string, options?: {
    include_orderbook?: boolean;
    include_price_history?: boolean;
    include_asset_price?: boolean;
    price_history_interval?: string;
  }) => {
    const response = await api.get<Platform DFullData>(`/market-detail/platform_d/${slug}/full`, {
      params: {
        include_orderbook: options?.include_orderbook ?? true,
        include_price_history: options?.include_price_history ?? true,
        include_asset_price: options?.include_asset_price ?? true,
        price_history_interval: options?.price_history_interval ?? '1w'
      }
    });
    return response.data;
  },
};

export const smartMoneyMonitorApi = {
  // Get monitor status
  getStatus: async (): Promise<MonitorStatus> => {
    const response = await fetch(`${SMART_MONEY_API_BASE}/monitor/status`);
    if (!response.ok) throw new Error('Failed to fetch monitor status');
    return response.json();
  },

  // Get signals
  getSignals: async (limit: number = 50): Promise<{ signals: TradingSignal[] }> => {
    const response = await fetch(`${SMART_MONEY_API_BASE}/monitor/signals?limit=${limit}`);
    if (!response.ok) throw new Error('Failed to fetch signals');
    return response.json();
  },

  // Get SSE URL for real-time signals
  getSSEUrl: (): string => {
    return `${SMART_MONEY_API_BASE}/monitor/sse`;
  },
};

// Market Stream SSE API - 实时交易流
export type MarketStreamTrade = {
  id: string;
  type: 'buy' | 'sell';
  outcome: string;
  price: number;
  amount: number;
  wallet: string;
  whale: boolean;
  timestamp: number;
};

export type MarketStreamData = {
  platform: string;
  market_id: string;
  sub_market_id?: string;
  trades: MarketStreamTrade[];
  count: number;
  timestamp: string;
};

// 价格数据
export type MarketStreamPrice = {
  yes_price: number;
  no_price: number;
  spread: number;
};

// 订单簿数据（单个 token）
export type MarketStreamOrderbookItem = {
  token_id: string;
  bids: Array<{ price: number | string; size: number | string }>;
  asks: Array<{ price: number | string; size: number | string }>;
  spread: number;
  mid_price: number;
};

// 订单簿数据（数组）
export type MarketStreamOrderbook = MarketStreamOrderbookItem[];

// 持仓者数据
export type MarketStreamHolder = {
  address: string;
  name: string;
  position: number;
  value: number;
  side: string;
};

// 完整数据（初始化时）
export type MarketStreamFullData = {
  platform: string;
  market_id: string;
  sub_market_id?: string;
  timestamp: string;
  trades?: MarketStreamTrade[];
  price?: MarketStreamPrice;
  orderbook?: MarketStreamOrderbook;
  holders?: MarketStreamHolder[];
};

export type MarketStreamMessage =
  | { type: 'init'; data: MarketStreamFullData }
  | { type: 'update'; new_trades?: MarketStreamTrade[]; price?: MarketStreamPrice; orderbook?: MarketStreamOrderbook; holders?: MarketStreamHolder[]; timestamp: string; subscribers: number }
  | { type: 'heartbeat'; timestamp: string; subscribers: number };

export const marketStreamApi = {
  /**
   * 获取交易流 SSE URL（仅交易数据）
   */
  getTradesStreamUrl: (
    platform: 'platform_a' | 'platform_c' | 'platform_b',
    marketId: string,
    options?: {
      subMarketId?: string;
      subMarketName?: string;
      conditionId?: string;
      marketSlug?: string;
    }
  ): string => {
    const params = new URLSearchParams({
      platform,
      market_id: marketId,
    });
    if (options?.subMarketId) params.set('sub_market_id', options.subMarketId);
    if (options?.subMarketName) params.set('sub_market_name', options.subMarketName);
    if (options?.conditionId) params.set('condition_id', options.conditionId);
    if (options?.marketSlug) params.set('market_slug', options.marketSlug);

    return `${API_BASE_URL}/market-stream/trades?${params.toString()}`;
  },

  /**
   * 获取全数据流 SSE URL（交易+价格+订单簿+持仓者）
   */
  getFullStreamUrl: (
    platform: 'platform_a' | 'platform_c' | 'platform_b',
    marketId: string,
    options?: {
      subMarketId?: string;
      subMarketName?: string;
      conditionId?: string;
      marketSlug?: string;
      tokenIds?: string;
      includeTrades?: boolean;
      includePrice?: boolean;
      includeOrderbook?: boolean;
      includeHolders?: boolean;
    }
  ): string => {
    const params = new URLSearchParams({
      platform,
      market_id: marketId,
    });
    if (options?.subMarketId) params.set('sub_market_id', options.subMarketId);
    if (options?.subMarketName) params.set('sub_market_name', options.subMarketName);
    if (options?.conditionId) params.set('condition_id', options.conditionId);
    if (options?.marketSlug) params.set('market_slug', options.marketSlug);
    if (options?.tokenIds) params.set('token_ids', options.tokenIds);
    if (options?.includeTrades !== undefined) params.set('include_trades', String(options.includeTrades));
    if (options?.includePrice !== undefined) params.set('include_price', String(options.includePrice));
    if (options?.includeOrderbook !== undefined) params.set('include_orderbook', String(options.includeOrderbook));
    if (options?.includeHolders !== undefined) params.set('include_holders', String(options.includeHolders));

    return `${API_BASE_URL}/market-stream/full?${params.toString()}`;
  },

  // 向后兼容旧的 getStreamUrl
  getStreamUrl: (
    platform: 'platform_a' | 'platform_c' | 'platform_b',
    marketId: string,
    options?: {
      subMarketId?: string;
      subMarketName?: string;
      conditionId?: string;
      marketSlug?: string;
    }
  ): string => {
    return marketStreamApi.getTradesStreamUrl(platform, marketId, options);
  },

  /**
   * 获取流统计信息
   */
  getStats: async () => {
    const response = await api.get<{
      active_subscriptions: Record<string, number>;
      cached_markets: string[];
      cache_ttl: number;
      stream_interval: number;
    }>('/market-stream/stats');
    return response.data;
  },
};

// ==================== SimTrade API ====================

// SimTrade 使用独立的 base URL (不带 /api/v1 前缀)
// 所有请求通过网关代理，不暴露内部服务器IP
const SIM_TRADE_BASE = import.meta.env.VITE_API_BASE_URL?.replace('/api/v1', '') || '';

// 不再直接调用扩展服务器，统一通过网关
const EXTENSION_SERVER_BASE = SIM_TRADE_BASE;

export type SimTradeUser = {
  id: string;
  nickname: string;
  initial_balance: number;
  current_balance: number;
  total_pnl: number;
  unrealized_pnl: number;
  trade_mode: 'fixed' | 'ratio';
  trade_amount: number;
  trade_ratio: number;
  follow_count: number;
  win_count: number;
  loss_count: number;
};

export type SimTradeFollow = {
  id: string;
  user_id: string;
  user_nickname: string;
  trader_address: string;
  created_at: string;
  status: string;
  label?: string;  // 用户自定义标签
  trader_position_count?: number;  // 大佬当前持仓数量
  activity_status?: 'active' | 'recent' | 'inactive' | 'unknown';  // 地址活跃状态
  last_activity_time?: string;  // 最后活跃时间
  activity_days_ago?: number;  // 距今天数
};

export type SimTradePosition = {
  id: string;
  follow_id: string;
  user_id: string;
  user_nickname: string;
  trader_address: string;
  condition_id: string;
  market_title: string;
  outcome: string;
  entry_price: number;
  current_price: number;
  amount: number;
  shares: number;
  unrealized_pnl: number;
  realized_pnl: number;
  entry_time: string;
  close_time: string;
  status: string;
  pnl_percent?: number;
  market_url?: string;
};

export type SimTradeHistoryItem = {
  id: string;
  market_title: string;
  outcome: string;
  entry_price: number;
  exit_price: number;
  amount: number;
  shares: number;
  pnl: number;
  pnl_percent: number;
  entry_time: string;
  close_time: string;
  trader_address: string;
};

export type SimTradeRecommendedTrader = {
  address: string;
  name: string;
  description: string;
  win_rate: number;
};

export type SimTradeLeaderboardItem = {
  rank: number;
  nickname: string;
  total_pnl: number;
  pnl_rate: number;  // 收益率百分比
  win_rate: number;
  win_count: number;
  loss_count: number;
};

export type SimTradeStats = {
  total_users: number;
  total_follows: number;
  max_follows: number;
  total_open_positions: number;
  available_slots: number;
};

const getSimTradeToken = (): string | null => {
  return localStorage.getItem('sim_trade_token');
};

const setSimTradeToken = (token: string): void => {
  localStorage.setItem('sim_trade_token', token);
};

const getSimTradeHeaders = (): Record<string, string> => {
  const token = getSimTradeToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
};

export const simTradeApi = {
  // Check if user is logged in
  isLoggedIn: (): boolean => {
    return !!getSimTradeToken();
  },

  // Logout
  logout: (): void => {
    localStorage.removeItem('sim_trade_token');
    localStorage.removeItem('sim_trade_nickname');
    localStorage.removeItem('sim_trade_wallet');
    // Dispatch custom event to notify other components
    window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
  },

  // Get saved nickname
  getSavedNickname: (): string | null => {
    return localStorage.getItem('sim_trade_nickname');
  },

  // Register new user
  register: async (data: {
    nickname: string;
    password: string;
    initial_balance?: number;
    trade_mode?: 'fixed' | 'ratio';
    trade_amount?: number;
    trade_ratio?: number;
  }) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Registration failed');
    }
    if (result.token) {
      setSimTradeToken(result.token);
      localStorage.setItem('sim_trade_nickname', data.nickname);
      // Dispatch custom event to notify other components
      window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
    }
    return result as { success: boolean; user_id: string; token: string; nickname: string };
  },

  // Login with nickname and password
  login: async (nickname: string, password: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname, password }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Login failed');
    }
    // Handle old users who need to set password
    if (result.need_set_password) {
      return result as { success: false; need_set_password: true; message: string };
    }
    if (result.token) {
      setSimTradeToken(result.token);
      localStorage.setItem('sim_trade_nickname', nickname);
      // Dispatch custom event to notify other components
      window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
    }
    return result as { success: boolean; user_id: string; token: string; nickname: string };
  },

  // Set password for old users
  setPassword: async (nickname: string, password: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/set-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname, password }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to set password');
    }
    if (result.token) {
      setSimTradeToken(result.token);
      localStorage.setItem('sim_trade_nickname', nickname);
      // Dispatch custom event to notify other components
      window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
    }
    return result as { success: boolean; user_id: string; token: string; nickname: string };
  },

  // Change password
  changePassword: async (oldPassword: string, newPassword: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to change password');
    }
    return result as { success: boolean; message: string };
  },

  // ==================== 钱包登录 ====================

  // Get wallet nonce (signing message)
  getWalletNonce: async (walletAddress: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/wallet-nonce?wallet_address=${walletAddress}`);
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to get nonce');
    }
    return result as { message: string; timestamp: number; nonce: string };
  },

  // Wallet login (auto-register if new user)
  walletLogin: async (walletAddress: string, message: string, signature: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/wallet-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet_address: walletAddress, message, signature }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Wallet login failed');
    }
    if (result.token) {
      setSimTradeToken(result.token);
      localStorage.setItem('sim_trade_nickname', result.nickname);
      localStorage.setItem('sim_trade_wallet', walletAddress.toLowerCase());
      window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
    }
    return result as { success: boolean; user_id: string; token: string; nickname: string; wallet_address: string };
  },

  // Bind wallet to existing account
  bindWallet: async (walletAddress: string, message: string, signature: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/bind-wallet`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ wallet_address: walletAddress, message, signature }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to bind wallet');
    }
    if (result.wallet_address) {
      localStorage.setItem('sim_trade_wallet', result.wallet_address);
    }
    return result as { success: boolean; message: string; wallet_address: string };
  },

  // Unbind wallet
  unbindWallet: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/unbind-wallet`, {
      method: 'DELETE',
      headers: getSimTradeHeaders(),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to unbind wallet');
    }
    localStorage.removeItem('sim_trade_wallet');
    return result as { success: boolean; message: string };
  },

  // Get saved wallet address
  getSavedWallet: (): string | null => {
    return localStorage.getItem('sim_trade_wallet');
  },

  // Get current user info
  getMe: async () => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/me`, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Session expired');
      }
      throw new Error('Failed to fetch user info');
    }
    return response.json() as Promise<{
      user: SimTradeUser;
      follows: SimTradeFollow[];
      positions: SimTradePosition[];
    }>;
  },

  // Update settings
  updateSettings: async (data: {
    trade_mode?: 'fixed' | 'ratio';
    trade_amount?: number;
    trade_ratio?: number;
  }) => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error('Failed to update settings');
    }
    return response.json();
  },

  // Add follow
  addFollow: async (traderAddress: string) => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/follow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ trader_address: traderAddress }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to add follow');
    }
    return result;
  },

  // Remove follow
  removeFollow: async (followId: string) => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/follow/${followId}`, {
      method: 'DELETE',
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to remove follow');
    }
    return response.json();
  },

  // Update follow label
  updateFollowLabel: async (followId: string, label: string) => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/follow/${followId}/label`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ label }),
    });
    if (!response.ok) {
      throw new Error('Failed to update label');
    }
    return response.json();
  },

  // Get all positions (public, paginated)
  getPositions: async (page: number = 1, pageSize: number = 20) => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/public-positions?page=${page}&page_size=${pageSize}`);
    if (!response.ok) {
      throw new Error('Failed to fetch positions');
    }
    return response.json() as Promise<{
      total_follows: number;
      max_follows: number;
      total_positions: number;
      page: number;
      page_size: number;
      total_pages: number;
      positions: SimTradePosition[];
    }>;
  },

  // Get leaderboard
  getLeaderboard: async (limit: number = 20) => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/leaderboard?limit=${limit}`);
    if (!response.ok) {
      throw new Error('Failed to fetch leaderboard');
    }
    return response.json() as Promise<{
      leaderboard: SimTradeLeaderboardItem[];
    }>;
  },

  // Get stats
  getStats: async () => {
    const response = await fetch(`${EXTENSION_SERVER_BASE}/api/sim-trade/stats`);
    if (!response.ok) {
      throw new Error('Failed to fetch stats');
    }
    return response.json() as Promise<SimTradeStats>;
  },

  // Get recommended traders
  getRecommendedTraders: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/recommended-traders`);
    if (!response.ok) {
      throw new Error('Failed to fetch recommended traders');
    }
    return response.json() as Promise<{
      traders: SimTradeRecommendedTrader[];
    }>;
  },

  // Get history (with pagination)
  getHistory: async (page: number = 1, pageSize: number = 20) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/history?page=${page}&page_size=${pageSize}`, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to fetch history');
    }
    return response.json() as Promise<{
      history: SimTradeHistoryItem[];
      pagination: {
        page: number;
        page_size: number;
        total_count: number;
        total_pages: number;
      };
      stats: {
        total_trades: number;
        total_pnl: number;
        win_count: number;
        loss_count: number;
        win_rate: number;
      };
    }>;
  },

  // Clear history
  clearHistory: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/history`, {
      method: 'DELETE',
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to clear history');
    }
    return response.json();
  },

  // Reset balance
  resetBalance: async (newBalance: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/reset-balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ new_balance: newBalance }),
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.detail || 'Failed to reset balance');
    }
    return response.json() as Promise<{ success: boolean; message: string; new_balance: number }>;
  },
};

// ==================== Manual Trade API ====================

export type ManualPosition = {
  id: string;
  platform: string;
  condition_id: string;
  token_id: string;
  market_slug: string;
  market_title: string;
  market_image: string;
  outcome: string;
  entry_price: number;
  current_price: number;
  amount: number;
  shares: number;
  unrealized_pnl: number;
  realized_pnl: number;
  pnl_percent: number;
  entry_time: string;
  close_time: string;
  status: string;
};

export type ManualTradeHistory = {
  id: string;
  position_id: string;
  market_title: string;
  action: string;
  shares: number;
  price: number;
  amount: number;
  realized_pnl: number;
  created_at: string;
};

export type ManualTradeStats = {
  total_trades: number;
  win_trades: number;
  loss_trades: number;
  win_rate: number;
  total_realized_pnl: number;
  total_unrealized_pnl: number;
  best_trade_pnl: number;
  worst_trade_pnl: number;
};

export const manualTradeApi = {
  // Open position
  openPosition: async (data: {
    platform: string;
    condition_id: string;
    token_id?: string;
    market_slug?: string;
    market_title: string;
    market_image?: string;
    outcome: string;
    amount: number;
    price: number;
  }) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/open`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to open position');
    }
    return result as {
      success: boolean;
      message: string;
      position: ManualPosition;
      new_balance: number;
    };
  },

  // Add to position
  addPosition: async (positionId: string, amount: number, price: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/add/${positionId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ amount, price }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to add position');
    }
    return result as {
      success: boolean;
      message: string;
      position: ManualPosition;
      added_shares: number;
      new_balance: number;
    };
  },

  // Reduce position
  reducePosition: async (positionId: string, shares: number, price: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/reduce/${positionId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ shares, price }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to reduce position');
    }
    return result as {
      success: boolean;
      message: string;
      position: ManualPosition;
      sold_amount: number;
      realized_pnl: number;
      new_balance: number;
    };
  },

  // Close position
  closePosition: async (positionId: string, price: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/close/${positionId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ price }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to close position');
    }
    return result as {
      success: boolean;
      message: string;
      position: { id: string; status: string; close_time: string };
      sold_amount: number;
      total_realized_pnl: number;
      new_balance: number;
    };
  },

  // Get positions
  getPositions: async (status: string = 'open') => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/positions?status=${status}`, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to fetch positions');
    }
    return response.json() as Promise<{
      positions: ManualPosition[];
      summary: {
        total_invested: number;
        total_value: number;
        total_unrealized_pnl: number;
        total_pnl_percent: number;
        position_count: number;
      };
      user_balance: number;
      auto_settled?: {
        count: number;
        results: Array<{
          position_id: string;
          user_nickname: string;
          market_title: string;
          outcome: string;
          winner: string;
          user_won: boolean;
          entry_price: number;
          settle_price: number;
          shares: number;
          pnl: number;
          total_realized_pnl: number;
          close_time: string;
        }>;
      };
    }>;
  },

  // Get history
  getHistory: async (page: number = 1, pageSize: number = 20) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/history?page=${page}&page_size=${pageSize}`, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to fetch history');
    }
    return response.json() as Promise<{
      history: Array<{
        id: string;
        platform: string;
        market_title: string;
        market_slug: string;
        outcome: string;
        entry_price: number;
        close_price: number;
        amount: number;
        shares: number;
        realized_pnl: number;
        pnl_percent: number;
        entry_time: string;
        close_time: string;
      }>;
      total: number;
      page: number;
      page_size: number;
    }>;
  },

  // Get trades
  getTrades: async (positionId?: string, page: number = 1, pageSize: number = 50) => {
    let url = `${SIM_TRADE_BASE}/api/sim-trade/manual/trades?page=${page}&page_size=${pageSize}`;
    if (positionId) {
      url += `&position_id=${positionId}`;
    }
    const response = await fetch(url, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to fetch trades');
    }
    return response.json() as Promise<{
      trades: ManualTradeHistory[];
      total: number;
      page: number;
      page_size: number;
    }>;
  },

  // Get stats
  getStats: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/stats`, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to fetch stats');
    }
    return response.json() as Promise<{
      overview: ManualTradeStats;
      user: {
        nickname: string;
        current_balance: number;
        initial_balance: number;
      };
    }>;
  },

  // Set balance (without clearing positions)
  setBalance: async (newBalance: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/set-balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ new_balance: newBalance }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to set balance');
    }
    return result as {
      success: boolean;
      message: string;
      old_balance: number;
      new_balance: number;
    };
  },

  // Reset balance (clear all positions and history, start fresh)
  resetBalance: async (newBalance: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/reset-balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify({ new_balance: newBalance }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to reset balance');
    }
    return result as {
      success: boolean;
      message: string;
      new_balance: number;
      deleted_positions: number;
      deleted_history: number;
    };
  },

  // Clear history (only delete closed positions, keep stats)
  clearHistory: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/history`, {
      method: 'DELETE',
      headers: getSimTradeHeaders(),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Failed to clear history');
    }
    return result as {
      success: boolean;
      message: string;
      deleted_count: number;
    };
  },

  // Validate trade before opening (orderbook-based validation)
  validateTrade: async (data: {
    token_id: string;
    price: number;
    amount: number;
    outcome: string;
  }) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getSimTradeHeaders(),
      },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Validation failed');
    }
    return result as {
      valid: boolean;
      reason: string;
      market_price: number | null;
      user_price: number;
      deviation: number | null;
      deviation_percent: number | null;
      liquidity_ok: boolean;
      spread_ok: boolean;
      fill_simulation: {
        success: boolean;
        avg_price: number;
        total_shares: number;
        total_cost: number;
        slippage: number;
        slippage_percent: number;
        fill_count: number;
        best_price: number;
        warning: string | null;
      } | null;
    };
  },

  // Get orderbook data for a token
  getOrderbook: async (tokenId: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/manual/orderbook/${tokenId}`, {
      headers: getSimTradeHeaders(),
    });
    if (!response.ok) {
      throw new Error('Failed to fetch orderbook');
    }
    return response.json() as Promise<{
      token_id: string;
      best_bid: number | null;
      best_ask: number | null;
      spread: number | null;
      spread_percent: number | null;
      bid_liquidity: number;
      ask_liquidity: number;
      bids_count: number;
      asks_count: number;
    }>;
  },
};

// ==================== Watchlist API ====================

// Watchlist API - 自选市场 + 价格提醒
export const watchlistApi = {
  // 添加收藏
  add: async (platform: string, marketSlug: string, marketTitle: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getSimTradeHeaders() },
      body: JSON.stringify({ platform, market_slug: marketSlug, market_title: marketTitle }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to add to watchlist');
    }
    return result;
  },

  // 移除收藏
  remove: async (platform: string, marketSlug: string) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/remove`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', ...getSimTradeHeaders() },
      body: JSON.stringify({ platform, market_slug: marketSlug }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || 'Failed to remove from watchlist');
    }
    return result;
  },

  // 获取收藏列表
  list: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/list`, {
      headers: getSimTradeHeaders(),
    });
    return response.json();
  },

  // 获取收藏市场价格
  prices: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/prices`, {
      headers: getSimTradeHeaders(),
    });
    return response.json();
  },

  // 获取大单动态
  whaleTrades: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/whale-trades`, {
      headers: getSimTradeHeaders(),
    });
    return response.json();
  },

  // 创建价格提醒
  createAlert: async (data: {
    platform: string;
    market_slug: string;
    market_title: string;
    outcome: string;
    condition: 'above' | 'below';
    target_price: number;
  }) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/alerts/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getSimTradeHeaders() },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  // 获取提醒列表
  listAlerts: async (status?: string) => {
    let url = `${SIM_TRADE_BASE}/api/sim-trade/watchlist/alerts/list`;
    if (status) url += `?status=${encodeURIComponent(status)}`;
    const response = await fetch(url, { headers: getSimTradeHeaders() });
    return response.json();
  },

  // 删除提醒
  deleteAlert: async (alertId: number) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/alerts/delete`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', ...getSimTradeHeaders() },
      body: JSON.stringify({ alert_id: alertId }),
    });
    return response.json();
  },

  // 标记已读
  markRead: async (alertIds: number[]) => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/alerts/mark-read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getSimTradeHeaders() },
      body: JSON.stringify({ alert_ids: alertIds }),
    });
    return response.json();
  },

  // 检查价格提醒（触发满足条件的提醒）
  checkAlerts: async () => {
    const response = await fetch(`${SIM_TRADE_BASE}/api/sim-trade/watchlist/alerts/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getSimTradeHeaders() },
    });
    return response.json();
  },
};

// ==================== Crypto Up/Down Market API ====================

export type CryptoSeriesInfo = {
  id: string;
  slug: string;
  title: string;
  symbol: string;
  liquidity: number;
  active: boolean;
  binance_symbol: string;
};

export type CryptoOutcomePrice = {
  name: string;
  price: number;
  token_id?: string;
};

export type CryptoMarketEvent = {
  id: string;
  slug: string;
  title: string;
  start_time: string;
  end_date: string;
  start_time_beijing: string;
  end_time_beijing: string;
  liquidity: number;
  outcomes: CryptoOutcomePrice[];
  status: 'LIVE' | 'UPCOMING' | 'ENDED' | 'CLOSED' | 'UNKNOWN';
  closed: boolean;
  winner: 'Up' | 'Down' | null;
  condition_id?: string;
  market_id?: string;
  event_id?: string;
  clob_token_ids?: string[];
};

export type CryptoPastResult = {
  start_time: string;
  end_time: string;
  open_price: number;
  close_price: number;
  outcome: 'up' | 'down';
  percent_change: number;
};

export type CryptoPriceState = {
  symbol: string;
  open_price: number;
  close_price: number | null;
  timestamp: number;
  completed: boolean;
};

export type BinanceKlineData = {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type CryptoFullData = {
  symbol: string;
  series: CryptoSeriesInfo | null;
  events: {
    symbol: string;
    series_id: string;
    count: number;
    events: CryptoMarketEvent[];
  } | null;
  past_results: {
    symbol: string;
    count: number;
    results: CryptoPastResult[];
  } | null;
  binance_price: {
    symbol: string;
    binance_symbol: string;
    price: number;
    timestamp: number;
  } | null;
  live_event: CryptoMarketEvent | null;
};

export const cryptoApi = {
  // Get all supported crypto series
  getSeries: async () => {
    const response = await api.get<{
      count: number;
      series: CryptoSeriesInfo[];
    }>('/crypto/series');
    return response.data;
  },

  // Get single series info
  getSeriesInfo: async (symbol: string) => {
    const response = await api.get<CryptoSeriesInfo>(`/crypto/series/${symbol}`);
    return response.data;
  },

  // Get active events for a crypto series
  getEvents: async (symbol: string, limit: number = 10, includeClosed: boolean = false) => {
    const response = await api.get<{
      symbol: string;
      series_id: string;
      count: number;
      events: CryptoMarketEvent[];
    }>(`/crypto/events/${symbol}`, {
      params: { limit, include_closed: includeClosed }
    });
    return response.data;
  },

  // Get past results
  getPastResults: async (symbol: string, count: number = 10, currentEventStartTime?: string) => {
    const params: Record<string, any> = { count };
    if (currentEventStartTime) params.current_event_start_time = currentEventStartTime;
    const response = await api.get<{
      symbol: string;
      count: number;
      results: CryptoPastResult[];
    }>(`/crypto/past-results/${symbol}`, { params });
    return response.data;
  },

  // Get crypto price state (open/close price for a market)
  getPrice: async (symbol: string, startTime: string, endTime: string) => {
    const response = await api.get<CryptoPriceState>(`/crypto/price/${symbol}`, {
      params: { start_time: startTime, end_time: endTime }
    });
    return response.data;
  },

  // Get Binance realtime price
  getBinancePrice: async (symbol: string) => {
    const response = await api.get<{
      symbol: string;
      binance_symbol: string;
      price: number;
      timestamp: number;
    }>(`/crypto/binance/price/${symbol}`);
    return response.data;
  },

  // Get Binance klines for price chart
  getBinanceKlines: async (symbol: string, interval: string = '1m', limit: number = 15) => {
    const response = await api.get<{
      symbol: string;
      binance_symbol: string;
      interval: string;
      count: number;
      klines: BinanceKlineData[];
    }>(`/crypto/binance/klines/${symbol}`, {
      params: { interval, limit }
    });
    return response.data;
  },

  // Get full aggregated data
  getFullData: async (symbol: string, eventLimit: number = 10, pastResultsCount: number = 10) => {
    const response = await api.get<CryptoFullData>(`/crypto/full/${symbol}`, {
      params: { event_limit: eventLimit, past_results_count: pastResultsCount }
    });
    return response.data;
  },
};

// ==================== Banners API ====================

export type BannerItem = {
  id: number;
  type: 'market' | 'announcement' | 'promo';
  title: string;
  subtitle?: string;
  image_url?: string;
  link_url?: string;
  badge_text?: string;
  button_text?: string;
  // 市场推荐专用
  market_slug?: string;
  platform?: string;
  yes_price?: number;
  no_price?: number;
  yes_label?: string;
  no_label?: string;
  // 公告专用
  content?: string;
  sort_order: number;
  is_active: boolean;
};

export const bannersApi = {
  // Get all active banners
  getBanners: async (activeOnly: boolean = true) => {
    const response = await api.get<{
      banners: BannerItem[];
      total: number;
    }>('/banners', { params: { active_only: activeOnly } });
    return response.data;
  },

  // Get single banner
  getBanner: async (bannerId: number) => {
    const response = await api.get<{
      banner: BannerItem;
    }>(`/banners/${bannerId}`);
    return response.data;
  },

  // Create banner (admin)
  createBanner: async (banner: Omit<BannerItem, 'id'>) => {
    const response = await api.post<{
      success: boolean;
      banner: BannerItem;
    }>('/banners', banner);
    return response.data;
  },

  // Update banner (admin)
  updateBanner: async (bannerId: number, banner: Partial<BannerItem>) => {
    const response = await api.put<{
      success: boolean;
      banner: BannerItem;
    }>(`/banners/${bannerId}`, banner);
    return response.data;
  },

  // Delete banner (admin)
  deleteBanner: async (bannerId: number) => {
    const response = await api.delete<{
      success: boolean;
      message: string;
    }>(`/banners/${bannerId}`);
    return response.data;
  },
};

// ==================== News API (6551.io OpenNews) ====================

export type NewsArticle = {
  id: number;
  text: string;
  description?: string;
  newsType: string;
  engineType: string;
  link: string;
  source?: string;
  coins: Array<{ symbol: string; market_type?: string }>;
  ts: string; // ISO format: "2026-03-02T09:02:26.679957Z"
};

export const newsApi = {
  getLatest: async (limit: number = 20, engineType?: string) => {
    const params: Record<string, any> = { limit };
    if (engineType) params.engine_type = engineType;
    const response = await api.get<{ articles: NewsArticle[]; total: number }>('/news/latest', { params });
    return response.data;
  },

  search: async (keyword: string, limit: number = 20) => {
    const response = await api.get<{ articles: NewsArticle[]; total: number }>('/news/search', {
      params: { keyword, limit },
    });
    return response.data;
  },

  getByCoin: async (coin: string, limit: number = 20) => {
    const response = await api.get<{ articles: NewsArticle[]; total: number }>('/news/by-coin', {
      params: { coin, limit },
    });
    return response.data;
  },

  getSources: async () => {
    const response = await api.get('/news/sources');
    return response.data;
  },
};

// ==================== Twitter API (6551.io OpenTwitter) ====================

export type Tweet = {
  id: string;
  text: string;
  createdAt: string; // "Mon Mar 02 07:52:51 +0000 2026"
  language?: string;
  replyCount: number;
  retweetCount: number;
  favoriteCount: number;
  quoteCount?: number;
  userScreenName: string;
  userName?: string;
  userIdStr?: string;
  userFollowers?: number;
  userVerified?: boolean;
  conversationId?: string;
  hashtags?: string[];
  urls?: Array<{ url: string; displayUrl?: string }>;
  media?: Array<{ type: string; url?: string; thumbUrl?: string; videoUrl?: string; duration?: number }>;
};

export const twitterApi = {
  search: async (keyword: string, limit: number = 20) => {
    const response = await api.get<{ tweets: Tweet[]; total: number }>('/twitter/search', {
      params: { keyword, limit },
    });
    return response.data;
  },

  getUserTweets: async (username: string, limit: number = 20) => {
    const response = await api.get<{ tweets: Tweet[]; total: number }>(`/twitter/user/${username}/tweets`, {
      params: { limit },
    });
    return response.data;
  },

  getUserProfile: async (username: string) => {
    const response = await api.get(`/twitter/user/${username}`);
    return response.data;
  },
};

export default api;
