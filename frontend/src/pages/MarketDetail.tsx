import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { LineChart, ExternalLink } from 'lucide-react';
import { marketApi, marketStreamApi, getPlatform AUrl } from '../api';
import type { Platform CMarketDetailData, Platform CMarketInfo, Platform BMarketDetailData, Platform BMarketInfo, MarketStreamMessage, Market, CommentItem } from '../api';
import { useLanguage } from '../i18n';
import VolumeFlowChart from '../components/VolumeFlowChart';
import PriceChart from '../components/PriceChart';
import ManualTradeModal from '../components/ManualTradeModal';
import Platform EDetailView from '../components/Platform EDetailView';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

// Types
interface OutcomeInfo {
  name: string;
  price: number;
  token_id?: string;
}

interface MarketDetailData {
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
  outcomes: OutcomeInfo[];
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
  }>;
}

interface PricePoint {
  timestamp: number;
  price: number;
  volume?: number;
  open?: number;
  high?: number;
  low?: number;
}

interface OrderBookLevel {
  price: number;
  size: number;
}

interface OrderBookData {
  token_id: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  spread: number;
  mid_price: number;
  last_price?: number;
  pricing_type?: 'orderbook' | 'amm';
}

interface TraderInfo {
  name: string;
  wallet: string;
  profile_image?: string;
}

interface TradeItem {
  price: number;
  value: number;
  shares: number;
  side: string;
  outcome: string;
  timestamp: number;
  trader: TraderInfo;
  tx_hash: string;
}

interface HolderInfo {
  wallet: string;
  name: string;
  shares: number;
  profile_image?: string;
  verified: boolean;
}

// Cross-platform data type
interface CrossPlatformItem {
  platform: string;
  logo: string;
  color: string;
  yesPrice: number;
  noPrice: number;
  spread: number | null;
  url?: string;
}

// Related market type
interface RelatedMarket {
  title: string;
  slug: string;
  platform: string;
  price: number;
  volume: number;
  spread?: number;
}

export default function MarketDetail() {
  const { platform, slug } = useParams<{ platform: string; slug: string }>();
  const { t } = useLanguage();

  // Determine platform type
  const isPlatform C = platform?.toLowerCase() === 'platform_c';
  const isPlatform B = platform?.toLowerCase() === 'platform_b';
  const isPlatform A = platform?.toLowerCase() === 'platform_a';
  const isPlatform E = platform?.toLowerCase() === 'platform_e';

  // State
  const [market, setMarket] = useState<MarketDetailData | null>(null);
  const [platform_cMarket, setPlatform CMarket] = useState<Platform CMarketDetailData | null>(null);
  const [selectedPlatform CMarket, setSelectedPlatform CMarket] = useState<Platform CMarketInfo | null>(null);
  const [platform_bMarket, setPlatform BMarket] = useState<Platform BMarketDetailData | null>(null);
  const [selectedPlatform BMarket, setSelectedPlatform BMarket] = useState<Platform BMarketInfo | null>(null);
  const [selectedPolyMarket, setSelectedPolyMarket] = useState<any | null>(null);
  const [selectedPlatform ESubMarket, setSelectedPlatform ESubMarket] = useState<any | null>(null);
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);
  const [multiSeriesPriceHistory, setMultiSeriesPriceHistory] = useState<{ name: string; data: PricePoint[]; color: string }[]>([]);
  const [orderbook, setOrderbook] = useState<OrderBookData[]>([]);
  const [_trades, _setTrades] = useState<TradeItem[]>([]);
  const [holders, setHolders] = useState<{ yes: HolderInfo[]; no: HolderInfo[] }>({ yes: [], no: [] });
  const [crossPlatformData, setCrossPlatformData] = useState<CrossPlatformItem[]>([]);
  const [relatedMarkets, setRelatedMarkets] = useState<RelatedMarket[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [hasMoreComments, setHasMoreComments] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Chart settings
  const [priceTimeframe, setPriceTimeframe] = useState<'1H' | '6H' | '1D' | '1W' | '1M' | 'ALL'>('ALL');
  const [orderbookSide, setOrderbookSide] = useState<'Yes' | 'No'>('Yes');
  const [tradeFilter, setTradeFilter] = useState<'all' | 'buy' | 'sell' | 'whale'>('all');
  const [platform_bSubMarketFilter, setPlatform BSubMarketFilter] = useState<string>('all'); // Filter Platform B trades by sub-market name

  // Contract selector expansion
  const [contractsExpanded, setContractsExpanded] = useState(false);

  // Sim Trade Modal
  const [tradeModalOpen, setTradeModalOpen] = useState(false);

  // Live trade stream (SSE mode)
  const [liveTradesEnabled, _setLiveTradesEnabled] = useState(true);
  const [liveTrades, setLiveTrades] = useState<any[]>([]);
  const [tradesCountdown, setTradesCountdown] = useState(10);
  const [isRefreshingTrades, setIsRefreshingTrades] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [sseSubscribers, setSseSubscribers] = useState(0);
  const tradeStreamRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const TRADES_REFRESH_INTERVAL = 10; // seconds (used as fallback)

  // Real-time price from SSE (overrides static market data when available)
  const [livePrice, setLivePrice] = useState<{ yes: number; no: number; spread: number } | null>(null);

  // Format helpers
  const formatVolume = (vol: number) => {
    if (vol >= 1000000) return `$${(vol / 1000000).toFixed(1)}M`;
    if (vol >= 1000) return `$${(vol / 1000).toFixed(1)}K`;
    return `$${vol.toFixed(0)}`;
  };
  const formatTimeAgo = (ts: number) => {
    if (!ts || isNaN(ts) || ts <= 0) return '-';
    const seconds = Math.floor((Date.now() / 1000) - ts);
    if (seconds < 0 || isNaN(seconds)) return '-';
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    return `${Math.floor(seconds / 86400)}d`;
  };

  // Comments pagination state
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [nextOffset, setNextOffset] = useState<number | undefined>(undefined);
  const [nextPage, setNextPage] = useState<number | undefined>(undefined);

  // Fetch comments (initial load or refresh)
  const fetchComments = useCallback(async () => {
    if (!slug) return;
    setCommentsLoading(true);
    try {
      let res;
      if (isPlatform C) {
        res = await marketApi.marketDetail.getPlatform CComments(slug, 20);
      } else if (isPlatform B) {
        const topicId = slug.startsWith('platform_b_') ? slug : slug;
        res = await marketApi.marketDetail.getPlatform BComments(topicId, 20, 1);
      } else if (market?.event_id) {
        res = await marketApi.marketDetail.getPlatform AComments(slug, market.event_id, 20, 0);
      }

      if (res) {
        setComments(res.comments || []);
        setCommentsTotal(res.total || 0);
        setHasMoreComments(res.has_more || false);
        setNextCursor(res.next_cursor);
        setNextOffset(res.next_offset);
        setNextPage(res.next_page);
      }
    } catch (err) {
      console.error('Failed to fetch comments:', err);
    } finally {
      setCommentsLoading(false);
    }
  }, [slug, isPlatform C, isPlatform B, market?.event_id]);

  // Load more comments
  const loadMoreComments = useCallback(async () => {
    if (!slug || commentsLoading || !hasMoreComments) return;
    setCommentsLoading(true);
    try {
      let res;
      if (isPlatform C && nextCursor) {
        res = await marketApi.marketDetail.getPlatform CComments(slug, 20, nextCursor);
      } else if (isPlatform B && nextPage) {
        const topicId = slug.startsWith('platform_b_') ? slug : slug;
        res = await marketApi.marketDetail.getPlatform BComments(topicId, 20, nextPage);
      } else if (market?.event_id && nextOffset !== undefined) {
        res = await marketApi.marketDetail.getPlatform AComments(slug, market.event_id, 20, nextOffset);
      }

      if (res) {
        setComments(prev => [...prev, ...(res.comments || [])]);
        setHasMoreComments(res.has_more || false);
        setNextCursor(res.next_cursor);
        setNextOffset(res.next_offset);
        setNextPage(res.next_page);
      }
    } catch (err) {
      console.error('Failed to load more comments:', err);
    } finally {
      setCommentsLoading(false);
    }
  }, [slug, isPlatform C, isPlatform B, market?.event_id, nextCursor, nextOffset, nextPage, commentsLoading, hasMoreComments]);

  // Fetch market data
  const fetchMarketData = useCallback(async () => {
    if (!slug) return;

    setLoading(true);
    setError(null);

    try {
      // ==================== Platform C Platform ====================
      if (isPlatform C) {
        const platform_cRes = await marketApi.marketDetail.getPlatform CMarketDetail(slug);
        setPlatform CMarket(platform_cRes);

        // Set first market as selected
        if (platform_cRes.markets && platform_cRes.markets.length > 0) {
          setSelectedPlatform CMarket(platform_cRes.markets[0]);
        }

        // Set initial cross-platform data
        // Get Yes price from first market or outcomes
        const platform_cYesPrice = platform_cRes.outcomes?.[0]?.price || platform_cRes.markets?.[0]?.last_price || 0;
        const platform_cNoPrice = Math.round((1 - platform_cYesPrice) * 100) / 100;
        setCrossPlatformData([{
          platform: 'Platform C',
          logo: 'K',
          color: 'emerald',
          yesPrice: Math.round(platform_cYesPrice * 100),
          noPrice: Math.round(platform_cNoPrice * 100),
          spread: null,
          url: platform_cRes.url
        }]);

        // Fetch additional data in parallel for better performance
        const firstMarket = platform_cRes.markets?.[0];
        if (firstMarket) {
          const timeframeMap: Record<string, string> = {
            '1H': '1h', '6H': '6h', '1D': '1d', '1W': '1w', '1M': '1m', 'ALL': 'all'
          };

          // Execute all requests in parallel
          const [priceRes, orderbookRes, tradesRes] = await Promise.all([
            // Price history
            marketApi.marketDetail.getPlatform CPriceHistory(
              slug,
              firstMarket.id,
              timeframeMap[priceTimeframe]
            ).catch(e => { console.error('Failed to fetch Platform C price history:', e); return null; }),

            // Orderbook
            marketApi.marketDetail.getPlatform COrderbook(
              slug,
              firstMarket.ticker
            ).catch(e => { console.error('Failed to fetch Platform C orderbook:', e); return null; }),

            // Trades - pass ticker for backend filtering
            marketApi.marketDetail.getPlatform CTrades(slug, 20, firstMarket.ticker)
              .catch(e => { console.error('Failed to fetch Platform C trades:', e); return null; })
          ]);

          // Process price history
          if (priceRes) {
            setPriceHistory(priceRes.history || []);
          }

          // Process orderbook
          if (orderbookRes && !orderbookRes.error) {
            const yesPrice = firstMarket.last_price || 0;
            setOrderbook([{
              token_id: firstMarket.ticker,
              bids: orderbookRes.bids || [],
              asks: orderbookRes.asks || [],
              spread: orderbookRes.spread || 0,
              mid_price: orderbookRes.mid_price || yesPrice,
              last_price: yesPrice,
              pricing_type: 'orderbook'
            }]);
          }

          // Process trades (already filtered by backend)
          if (tradesRes) {
            const formattedTrades = (tradesRes.trades || []).map((trade: any) => {
              // Handle ISO string or Unix timestamp
              let ts = trade.timestamp;
              if (typeof ts === 'string') {
                ts = new Date(ts).getTime();
              } else if (typeof ts === 'number') {
                ts = ts < 1e12 ? ts * 1000 : ts; // Convert seconds to ms if needed
              }
              return {
                id: trade.trade_id || Date.now(),
                type: trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell',
                outcome: trade.outcome || 'Yes',
                price: Math.round(trade.price * 100),
                amount: trade.value || Math.round(trade.shares * trade.price * 100) / 100,
                wallet: trade.trader?.name || 'Anonymous',
                whale: (trade.value || 0) >= 1000,
                timestamp: ts,
                ticker: trade.ticker
              };
            });
            setLiveTrades(formattedTrades.slice(0, 20));
          }
        }

        setLoading(false);
        return;
      }

      // ==================== Platform B Platform ====================
      if (isPlatform B) {
        // Get timeframe for price history
        const timeframeMap: Record<string, string> = {
          '1H': '1h',
          '6H': '6h',
          '1D': '1d',
          '1W': '1w',
          '1M': '1m',
          'ALL': 'all'
        };
        const timeframe = timeframeMap[priceTimeframe] || '1w';

        // Fetch full data including detailed price history and orderbook
        const fullDataRes = await marketApi.marketDetail.getPlatform BFullData(slug, timeframe);
        const platform_bRes = fullDataRes.market;
        setPlatform BMarket(platform_bRes);

        // Set first market as selected (for multi-choice markets)
        if (platform_bRes.markets && platform_bRes.markets.length > 0) {
          setSelectedPlatform BMarket(platform_bRes.markets[0]);
        }

        // Set price history from detailed API response (not klineThumbnail)
        if (fullDataRes.price_history?.history && fullDataRes.price_history.history.length > 0) {
          setPriceHistory(fullDataRes.price_history.history);
        } else if (platform_bRes.price_history && platform_bRes.price_history.length > 0) {
          // Fallback to basic price history
          setPriceHistory(platform_bRes.price_history);
        }

        // Set orderbook data if available
        if (fullDataRes.orderbook && !fullDataRes.orderbook.error) {
          setOrderbook([{
            token_id: fullDataRes.orderbook.token_id || 'YES',
            bids: fullDataRes.orderbook.bids || [],
            asks: fullDataRes.orderbook.asks || [],
            spread: fullDataRes.orderbook.spread || 0,
            mid_price: fullDataRes.orderbook.mid_price || 0,
            last_price: fullDataRes.orderbook.last_price || 0,
            pricing_type: fullDataRes.orderbook.pricing_type || 'orderbook'
          }]);
        }

        // Set holders data if available
        if (fullDataRes.holders) {
          setHolders({
            yes: fullDataRes.holders.yes?.holders?.map((h: any) => ({
              wallet: h.wallet || '',
              name: h.name || 'Unknown',
              shares: h.shares || 0,
              profile_image: h.avatar || h.profile_image || null,
              verified: h.verified || false
            })) || [],
            no: fullDataRes.holders.no?.holders?.map((h: any) => ({
              wallet: h.wallet || '',
              name: h.name || 'Unknown',
              shares: h.shares || 0,
              profile_image: h.avatar || h.profile_image || null,
              verified: h.verified || false
            })) || []
          });
        }

        // Set trades data if available (Platform B activity API)
        if (fullDataRes.trades?.trades && fullDataRes.trades.trades.length > 0) {
          const formattedTrades = fullDataRes.trades.trades.map((trade: any) => ({
            id: trade.timestamp || Date.now(),
            type: trade.side || 'buy',
            outcome: trade.outcome || 'Yes',
            price: Math.round((trade.price || 0) * 100),
            amount: trade.value || 0,
            timestamp: (trade.timestamp || 0) * 1000,
            whale: trade.whale || false
          }));
          setLiveTrades(formattedTrades);
        }

        // Set initial cross-platform data
        const platform_bYesPrice = platform_bRes.outcomes?.[0]?.price || platform_bRes.markets?.[0]?.last_price || 0;
        const platform_bNoPrice = 1 - platform_bYesPrice;
        setCrossPlatformData([{
          platform: 'Platform B',
          logo: 'O',
          color: 'orange',
          yesPrice: Math.round(platform_bYesPrice * 100),
          noPrice: Math.round(platform_bNoPrice * 100),
          spread: fullDataRes.orderbook?.spread ? Math.round(fullDataRes.orderbook.spread * 100) : null,
          url: platform_bRes.url
        }]);

        setLoading(false);
        return;
      }

      // ==================== Platform E Platform ====================
      if (isPlatform E) {
        const timeframeMap: Record<string, string> = {
          '1H': '1h', '6H': '6h', '1D': '1d', '1W': '1w', '1M': '1m', 'ALL': 'all'
        };

        // Fetch full data (market + orderbook + trades)
        const fullDataRes = await marketApi.marketDetail.getPlatform EFullData(slug);
        const platform_eMarket = fullDataRes.market;

        if (!platform_eMarket) {
          setError('Market not found');
          setLoading(false);
          return;
        }

        // Set market state (convert to MarketDetailData format)
        const outcomes = platform_eMarket.outcomes || [];
        const tokenIds = platform_eMarket.token_ids || [];
        setMarket({
          id: platform_eMarket.id?.toString() || slug,
          slug: platform_eMarket.slug || slug,
          platform: 'platform_e',
          title: platform_eMarket.title || '',
          description: platform_eMarket.description || '',
          image_url: platform_eMarket.image || platform_eMarket.icon || '',
          end_date: platform_eMarket.markets?.[0]?.endDate || '',
          url: platform_eMarket.url || `https://platform_e.markets/event/${slug}`,
          condition_id: platform_eMarket.condition_id || '',
          total_volume: parseFloat(platform_eMarket.volume || '0'),
          volume_24h: parseFloat(platform_eMarket.liquidity || '0'), // Platform E 无真实24h量，用 liquidity 代替
          liquidity: parseFloat(platform_eMarket.liquidity || '0'),
          outcomes: outcomes.map((o: any) => ({
            name: o.name,
            price: o.price,
            token_id: o.token_id || '',
          })),
          clob_token_ids: tokenIds,
          markets: platform_eMarket.markets?.map((m: any) => ({
            ...m,
            title: m.question,
            slug: m.market_slug,
            clob_token_ids: m.token_ids,
            outcomes: m.outcomes?.map((o: any) => ({ name: o.name, price: o.price })),
          })),
        } as any);

        // Set first sub-market as selected for Platform E (if multiple)
        const subMarkets = platform_eMarket.markets || [];
        if (subMarkets.length > 0) {
          const firstSub = {
            ...subMarkets[0],
            title: subMarkets[0].question || subMarkets[0].groupItemTitle,
            slug: subMarkets[0].market_slug,
            clob_token_ids: subMarkets[0].token_ids,
            outcomes: subMarkets[0].outcomes?.map((o: any) => ({ name: o.name, price: o.price })),
          };
          setSelectedPlatform ESubMarket(firstSub);
        }

        // Set cross-platform data
        const yesPrice = outcomes[0]?.price || 0;
        const noPrice = outcomes[1]?.price || (1 - yesPrice);
        setCrossPlatformData([{
          platform: 'Platform E',
          logo: 'Pr',
          color: 'orange',
          yesPrice: Math.round(yesPrice * 100),
          noPrice: Math.round(noPrice * 100),
          spread: fullDataRes.orderbook?.spread ? Math.round(fullDataRes.orderbook.spread * 10000) / 100 : null,
          url: platform_eMarket.url || `https://platform_e.markets/event/${slug}`,
        }]);

        // Set orderbook
        if (fullDataRes.orderbook && fullDataRes.orderbook.bids?.length > 0) {
          setOrderbook([{
            token_id: tokenIds[0] || 'YES',
            bids: fullDataRes.orderbook.bids || [],
            asks: fullDataRes.orderbook.asks || [],
            spread: fullDataRes.orderbook.spread || 0,
            mid_price: fullDataRes.orderbook.mid_price || 0,
            last_price: yesPrice,
            pricing_type: 'orderbook',
          }]);
        }

        // Set trades
        if (fullDataRes.trades?.trades?.length > 0) {
          const formattedTrades = fullDataRes.trades.trades.map((trade: any) => ({
            id: trade.tx_hash || trade.timestamp || Date.now(),
            type: trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell',
            outcome: trade.outcome || 'Yes',
            price: Math.round((trade.price || 0) * 100),
            amount: trade.size || 0,
            wallet: trade.trader?.name || trade.trader?.wallet?.slice(0, 8) || 'Anonymous',
            whale: (trade.size || 0) >= 1000,
            timestamp: trade.timestamp || 0,
          }));
          setLiveTrades(formattedTrades.slice(0, 20));
        }

        // Fetch price history for all sub-markets (multi-line chart)
        const MULTI_LINE_COLORS = ['#3B82F6', '#F97316', '#8B5CF6', '#10B981', '#EF4444', '#EC4899', '#14B8A6', '#F59E0B'];
        if (subMarkets.length > 1) {
          try {
            const histories = await Promise.all(
              subMarkets.slice(0, 8).map((m: any) =>
                m.token_ids?.[0]
                  ? marketApi.marketDetail.getPlatform EPriceHistory(slug, m.token_ids[0], timeframeMap[priceTimeframe] || '1h', 60)
                      .catch(() => null)
                  : Promise.resolve(null)
              )
            );
            const multiSeries = subMarkets.slice(0, 8).map((m: any, i: number) => ({
              name: m.groupItemTitle || m.question || `Market ${i + 1}`,
              data: histories[i]?.history || [],
              color: MULTI_LINE_COLORS[i % MULTI_LINE_COLORS.length],
            })).filter((s: any) => s.data.length > 0);
            setMultiSeriesPriceHistory(multiSeries);
            // Also set single price history for the first sub-market
            if (histories[0]?.history?.length > 0) {
              setPriceHistory(histories[0].history);
            }
          } catch (e) {
            console.error('Failed to fetch Platform E multi-line price history:', e);
          }
        } else if (tokenIds[0]) {
          // Single sub-market - fetch normally
          try {
            const priceRes = await marketApi.marketDetail.getPlatform EPriceHistory(
              slug, tokenIds[0], timeframeMap[priceTimeframe] || '1h', 60
            );
            if (priceRes?.history?.length > 0) {
              setPriceHistory(priceRes.history);
            }
          } catch (e) {
            console.error('Failed to fetch Platform E price history:', e);
          }
        }

        setLoading(false);
        return;
      }

      // ==================== Platform A Platform ====================
      // Fetch market detail
      const marketRes = await marketApi.marketDetail.getMarketDetail(slug);
      setMarket(marketRes);

      // If this is a multi-choice market, set the first (highest probability) as default
      if (marketRes.markets && marketRes.markets.length > 0) {
        setSelectedPolyMarket(marketRes.markets[0]);
      }

      // Set initial cross-platform data with current market
      const initialCrossPlatform: CrossPlatformItem[] = [{
        platform: 'Platform A',
        logo: 'P',
        color: 'violet',
        yesPrice: (marketRes.outcomes?.[0]?.price || 0) * 100,
        noPrice: (marketRes.outcomes?.[1]?.price || 0) * 100,
        spread: null,
        url: marketRes.url
      }];
      setCrossPlatformData(initialCrossPlatform);

      // ==================== Parallel fetch for better performance ====================
      // Prepare timeframe map
      const timeframeMap: Record<string, string> = {
        '1H': '1h',
        '6H': '6h',
        '1D': '1d',
        '1W': '1w',
        '1M': '1m',
        'ALL': 'all'
      };

      // Prepare condition_id and market_slug for trades
      const firstSubMarket = marketRes.markets?.[0];
      const conditionId = (firstSubMarket?.condition_id) || marketRes.condition_id;
      const marketSlug = firstSubMarket?.slug;  // For sub-market filtering

      // For multi-choice markets, use the first sub-market's token IDs instead of main market's
      const tokenIdsToUse = (firstSubMarket?.clob_token_ids && firstSubMarket.clob_token_ids.length > 0)
        ? firstSubMarket.clob_token_ids
        : marketRes.clob_token_ids;

      // Build parallel request array
      const parallelRequests: Promise<any>[] = [];
      const requestTypes: string[] = [];

      // 1. Price history (if we have token IDs)
      if (tokenIdsToUse && tokenIdsToUse.length > 0) {
        parallelRequests.push(
          marketApi.marketDetail.getPriceHistory(
            firstSubMarket?.slug || slug,
            tokenIdsToUse[0],
            timeframeMap[priceTimeframe]
          ).catch(e => { console.error('Failed to fetch price history:', e); return null; })
        );
        requestTypes.push('priceHistory');

        // 2. Orderbook
        parallelRequests.push(
          marketApi.marketDetail.getOrderbook(
            firstSubMarket?.slug || slug,
            tokenIdsToUse.join(',')
          ).catch(e => { console.error('Failed to fetch orderbook:', e); return null; })
        );
        requestTypes.push('orderbook');
      }

      // 3. Holders (if we have condition_id)
      if (marketRes.condition_id) {
        parallelRequests.push(
          marketApi.marketDetail.getHolders(slug, marketRes.condition_id, 30)
            .catch(e => { console.error('Failed to fetch holders:', e); return null; })
        );
        requestTypes.push('holders');
      }

      // 4. Trades (if we have event_id) - pass market_slug for sub-market filtering
      if (marketRes.event_id) {
        console.log('[Platform A] Initial trades fetch, condition_id:', conditionId, 'market_slug:', marketSlug);
        parallelRequests.push(
          marketApi.marketDetail.getTrades(slug, marketRes.event_id, 20, 0, 1, conditionId, marketSlug)
            .catch(e => { console.error('Failed to fetch trades:', e); return null; })
        );
        requestTypes.push('trades');
      }

      // 5. Cross-platform comparison
      parallelRequests.push(
        marketApi.compareMarkets({
          platform: 'platform_a',
          market_id: marketRes.id,
          title: marketRes.title,
          outcomes: marketRes.outcomes?.map(o => ({
            name: o.name,
            token_id: o.token_id || '',
            price: o.price
          }))
        }).catch(e => { console.error('Failed to fetch cross-platform:', e); return null; })
      );
      requestTypes.push('compare');

      // Execute all requests in parallel
      const results = await Promise.all(parallelRequests);

      // Process results based on request type
      results.forEach((result, index) => {
        if (!result) return;

        const type = requestTypes[index];
        switch (type) {
          case 'priceHistory':
            setPriceHistory(result.history || []);
            break;
          case 'orderbook':
            setOrderbook(result.orderbooks || []);
            break;
          case 'holders':
            setHolders({
              yes: result.yes?.holders || [],
              no: result.no?.holders || []
            });
            break;
          case 'trades':
            const formattedTrades = (result.trades || []).map((trade: any) => ({
              id: trade.tx_hash || Date.now(),
              type: trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell',
              outcome: trade.outcome || 'Yes',
              price: Math.round(trade.price * 100),
              amount: trade.value || Math.round(trade.shares * trade.price * 100) / 100,
              wallet: trade.trader?.name || trade.trader?.wallet?.slice(0, 8) + '...',
              whale: (trade.value || 0) >= 1000,
              timestamp: trade.timestamp * 1000,
              market_slug: trade.market_slug || ''
            }));
            setLiveTrades(formattedTrades);
            break;
          case 'compare':
            // Build cross-platform data from comparison results
            // Prefer OTHER platforms (Platform C, Platform B), fallback to current platform if no matches
            const crossPlatform: CrossPlatformItem[] = [];

            // Get base price from first sub-market (same as header display)
            const firstSubMarket = marketRes.markets?.[0];
            const baseYesPrice = (firstSubMarket?.last_price || marketRes.outcomes?.[0]?.price || 0) * 100;
            const baseNoPrice = 100 - baseYesPrice;

            // Add exact matches from other platforms
            const exactMatches = result.data?.exact_matches || [];
            for (const match of exactMatches) {
              // Skip current platform - prioritize cross-platform comparison
              if (match.platform.toLowerCase() === 'platform_a') continue;

              const yesOutcome = match.outcomes?.find((o: any) => o.name.toLowerCase() === 'yes');
              const noOutcome = match.outcomes?.find((o: any) => o.name.toLowerCase() === 'no');
              const yesPrice = (yesOutcome?.price || 0) * 100;

              crossPlatform.push({
                platform: match.platform.charAt(0).toUpperCase() + match.platform.slice(1),
                logo: match.platform.charAt(0).toUpperCase(),
                color: match.platform === 'platform_c' ? 'blue' : match.platform === 'platform_b' ? 'pink' : 'orange',
                yesPrice,
                noPrice: (noOutcome?.price || 0) * 100,
                spread: Math.abs(yesPrice - baseYesPrice),
                url: match.url
              });
            }

            // If no other platform matches, show current platform data (consistent with header)
            if (crossPlatform.length === 0) {
              crossPlatform.push({
                platform: 'Platform A',
                logo: 'P',
                color: 'violet',
                yesPrice: baseYesPrice,
                noPrice: baseNoPrice,
                spread: null,
                url: marketRes.url
              });
            }

            setCrossPlatformData(crossPlatform);

            // Set related markets
            const related: RelatedMarket[] = [];
            const relatedMatches = result.data?.related_matches || [];
            for (const match of relatedMatches.slice(0, 5)) {
              const yesOutcome = match.outcomes?.find((o: any) => o.name.toLowerCase() === 'yes');
              related.push({
                title: match.title,
                slug: match.id,
                platform: match.platform,
                price: (yesOutcome?.price || 0) * 100,
                volume: match.total_volume || 0,
                spread: match.similarity_score ? (100 - match.similarity_score * 100) : undefined
              });
            }
            setRelatedMarkets(related);
            break;
        }
      });

    } catch (err) {
      console.error('Failed to fetch market data:', err);
      setError('Failed to load market data');
    } finally {
      setLoading(false);
    }
  }, [slug, isPlatform C, isPlatform B]); // Removed priceTimeframe - handled separately

  useEffect(() => {
    fetchMarketData();
  }, [fetchMarketData]);

  // Fetch comments when market data is available
  useEffect(() => {
    if (!loading && slug) {
      // For Platform A, wait for market.event_id; for Platform C/Platform B, fetch immediately
      if (isPlatform A && market?.event_id) {
        fetchComments();
      } else if (isPlatform C || isPlatform B) {
        fetchComments();
      }
    }
  }, [loading, slug, isPlatform A, isPlatform C, isPlatform B, market?.event_id, fetchComments]);

  // Separate effect for price history when timeframe changes (async, won't reload all data)
  useEffect(() => {
    const fetchPriceHistoryOnly = async () => {
      if (!slug) return;

      const timeframeMap: Record<string, string> = { '1H': '1h', '6H': '6h', '1D': '1d', '1W': '1w', '1M': '1m', 'ALL': 'all' };
      const tf = timeframeMap[priceTimeframe] || '1w';

      try {
        if (isPlatform C && selectedPlatform CMarket) {
          const priceRes = await marketApi.marketDetail.getPlatform CPriceHistory(slug, selectedPlatform CMarket.ticker, tf);
          setPriceHistory(priceRes.history || []);
        } else if (isPlatform B) {
          // Platform B uses market data, handled in main fetch
        } else if (isPlatform E) {
          // Platform E timeframe changes are handled in the dedicated Platform E sub-market useEffect below
          // to avoid race conditions between two competing effects
          return;
        } else if (selectedPolyMarket?.clob_token_ids?.[0]) {
          // Use selected sub-market's token ID for multi-choice markets
          const priceRes = await marketApi.marketDetail.getPriceHistory(
            selectedPolyMarket.slug || slug,
            selectedPolyMarket.clob_token_ids[0],
            tf
          );
          setPriceHistory(priceRes.history || []);
        } else if (market?.clob_token_ids?.[0]) {
          const priceRes = await marketApi.marketDetail.getPriceHistory(slug, market.clob_token_ids[0], tf);
          setPriceHistory(priceRes.history || []);
        }
      } catch (e) {
        console.error('Failed to fetch price history:', e);
      }
    };

    // Only run after initial load (when market data exists)
    if (market || platform_cMarket || platform_bMarket) {
      fetchPriceHistoryOnly();
    }
  }, [priceTimeframe, slug, isPlatform C, isPlatform B, selectedPlatform CMarket, selectedPolyMarket, market?.clob_token_ids, platform_cMarket, platform_bMarket]);

  // Update crossPlatformData when selected Platform C market changes
  useEffect(() => {
    if (isPlatform C && selectedPlatform CMarket) {
      const yesPrice = selectedPlatform CMarket.last_price || 0;
      const noPrice = Math.round((1 - yesPrice) * 100) / 100;
      setCrossPlatformData([{
        platform: 'Platform C',
        logo: 'K',
        color: 'emerald',
        yesPrice: Math.round(yesPrice * 100),
        noPrice: Math.round(noPrice * 100),
        spread: null,
        url: platform_cMarket?.url || '#'
      }]);
    }
  }, [isPlatform C, selectedPlatform CMarket, platform_cMarket?.url]);

  // Update data when selected Platform C sub-market changes
  useEffect(() => {
    if (!isPlatform C || !selectedPlatform CMarket || !platform_cMarket) return;

    // 清空旧的实时数据，让 UI 显示静态数据直到 SSE 重新连接
    setLivePrice(null);
    setLiveTrades([]);

    const fetchPlatform CSubMarketData = async () => {
      console.log('[Platform C] Sub-market changed:', selectedPlatform CMarket.ticker);

      // Update cross-platform data
      const yesPrice = selectedPlatform CMarket.last_price || 0;
      const noPrice = 1 - yesPrice;
      setCrossPlatformData([{
        platform: 'Platform C',
        logo: 'K',
        color: 'emerald',
        yesPrice: Math.round(yesPrice * 100),
        noPrice: Math.round(noPrice * 100),
        spread: null,
        url: platform_cMarket.url || '#'
      }]);

      if (!slug || !selectedPlatform CMarket.ticker) return;

      // Fetch orderbook for the selected contract
      try {
        console.log('[Platform C] Fetching orderbook for ticker:', selectedPlatform CMarket.ticker);
        const orderbookRes = await marketApi.marketDetail.getPlatform COrderbook(slug, selectedPlatform CMarket.ticker);
        console.log('[Platform C] Orderbook response:', orderbookRes);
        if (orderbookRes && !orderbookRes.error) {
          setOrderbook([{
            token_id: selectedPlatform CMarket.ticker,
            bids: orderbookRes.bids || [],
            asks: orderbookRes.asks || [],
            spread: orderbookRes.spread || 0,
            mid_price: orderbookRes.mid_price || yesPrice,
            last_price: yesPrice,
            pricing_type: 'orderbook'
          }]);
          console.log('[Platform C] Orderbook updated successfully');
        } else {
          console.log('[Platform C] Orderbook response has error or empty:', orderbookRes?.error);
        }
      } catch (e) {
        console.error('[Platform C] Failed to fetch orderbook:', e);
        setOrderbook([]);
      }

      // Fetch price history for the selected contract (uses market id, not ticker)
      try {
        const timeframeMap: Record<string, string> = { '1H': '1h', '6H': '6h', '1D': '1d', '1W': '1w', '1M': '1m', 'ALL': 'all' };
        const tf = timeframeMap[priceTimeframe] || 'all';
        console.log('[Platform C] Fetching price history for market id:', selectedPlatform CMarket.id);
        const priceRes = await marketApi.marketDetail.getPlatform CPriceHistory(slug, selectedPlatform CMarket.id, tf);
        console.log('[Platform C] Price history response:', priceRes);
        if (priceRes.history) {
          setPriceHistory(priceRes.history);
        }
      } catch (e) {
        console.error('[Platform C] Failed to fetch price history:', e);
      }

      // Note: Platform C trades are series-level, not market-level, so we keep them
    };

    fetchPlatform CSubMarketData();
  }, [selectedPlatform CMarket?.ticker, isPlatform C, platform_cMarket, slug, priceTimeframe]);

  // Update data when selected Platform B sub-market changes
  useEffect(() => {
    if (!isPlatform B || !selectedPlatform BMarket || !platform_bMarket) return;

    // Track if this effect is still active (for race condition prevention)
    let isActive = true;
    const currentSubMarketId = selectedPlatform BMarket.id;

    const fetchPlatform BSubMarketData = async () => {
      console.log('[Platform B] Sub-market changed:', selectedPlatform BMarket.id);

      // IMPORTANT: Clear old data immediately to show loading state
      setLiveTrades([]);
      setOrderbook([]);

      // Use kline fallback immediately for price history (fast, no API call)
      if (selectedPlatform BMarket.kline && selectedPlatform BMarket.kline.length > 0) {
        const fallbackHistory = selectedPlatform BMarket.kline
          .filter(k => k.id && k.close)
          .map(k => ({
            timestamp: k.id,
            price: parseFloat(k.close),
            volume: parseFloat(k.vol || '0')
          }))
          .sort((a, b) => a.timestamp - b.timestamp);
        if (fallbackHistory.length > 0) {
          setPriceHistory(fallbackHistory);
          console.log('[Platform B] Immediate kline fallback:', fallbackHistory.length, 'points');
        }
      }

      // Update cross-platform data
      const yesPrice = selectedPlatform BMarket.last_price || 0;
      const noPrice = 1 - yesPrice;
      setCrossPlatformData([{
        platform: 'Platform B',
        logo: 'O',
        color: 'orange',
        yesPrice: Math.round(yesPrice * 100),
        noPrice: Math.round(noPrice * 100),
        spread: null,
        url: platform_bMarket.url || '#'
      }]);

      // Fetch data in parallel for better performance
      const tokenId = selectedPlatform BMarket.yes_pos || selectedPlatform BMarket.id;
      const questionId = selectedPlatform BMarket.condition_id || platform_bMarket.condition_id;
      const topicId = slug?.replace('platform_b_', '') || '';

      console.log('[Platform B] Sub-market IDs:', {
        tokenId: tokenId?.slice(0, 30),
        questionId: questionId?.slice(0, 30),
        subMarketId: selectedPlatform BMarket.id,
        subMarketName: selectedPlatform BMarket.name
      });

      if (!topicId || !tokenId) return;

      // Parallel API calls
      // NOTE: For trades, use sub-market ID and pass subMarketName for backend filtering
      // Backend will paginate and filter trades for the specific sub-market
      const subMarketId = selectedPlatform BMarket.id;
      const subMarketName = selectedPlatform BMarket.name || selectedPlatform BMarket.title;

      const [orderbookResult, tradesResult] = await Promise.allSettled([
        // Orderbook - use sub-market's token
        marketApi.marketDetail.getPlatform BOrderbook(topicId, tokenId, questionId),
        // Trades - backend handles pagination and filtering by subMarketName
        marketApi.marketDetail.getPlatform BTrades(subMarketId, 1, 50, subMarketName)
      ]);

      // Check if this effect is still active (user didn't switch to another sub-market)
      if (!isActive) {
        console.log('[Platform B] Ignoring stale response for:', currentSubMarketId);
        return;
      }

      // Process orderbook result
      if (orderbookResult.status === 'fulfilled' && orderbookResult.value && !orderbookResult.value.error) {
        const orderbookRes = orderbookResult.value;
        setOrderbook([{
          token_id: tokenId,
          bids: orderbookRes.bids || [],
          asks: orderbookRes.asks || [],
          spread: orderbookRes.spread || 0,
          mid_price: orderbookRes.mid_price || yesPrice,
          last_price: orderbookRes.last_price || yesPrice,
          pricing_type: orderbookRes.pricing_type || 'orderbook'
        }]);
        console.log('[Platform B] Orderbook loaded');
      }

      // Process trades result
      // Backend already filtered by subMarketName, no need for UI filtering
      const mapTrade = (trade: any) => ({
        id: trade.timestamp || Date.now(),
        type: trade.side || 'buy',
        outcome: trade.outcome || 'Yes',
        price: Math.round((trade.price || 0) * 100),
        amount: trade.value || 0,
        wallet: trade.user || 'Unknown',
        whale: trade.whale || false,
        timestamp: (trade.timestamp || 0) * 1000,
        outcome_name: trade.outcome || ''
      });

      if (tradesResult.status === 'fulfilled' && tradesResult.value) {
        const trades = (tradesResult.value.trades || []).map(mapTrade);
        setLiveTrades(trades);
        // Debug: log trade types distribution
        const buyCount = trades.filter((t: any) => t.type === 'buy').length;
        const sellCount = trades.filter((t: any) => t.type === 'sell').length;
        console.log('[Platform B] Trades loaded for sub-market:', subMarketName, '- total:', trades.length, '(buy:', buyCount, 'sell:', sellCount, ')');
        if (trades.length > 0) {
          console.log('[Platform B] Sample trade:', JSON.stringify(trades[0]));
        }
      }
    };

    fetchPlatform BSubMarketData();

    // Cleanup function to prevent race conditions
    return () => {
      isActive = false;
    };
  }, [selectedPlatform BMarket?.id, isPlatform B, platform_bMarket, slug, priceTimeframe]);

  // Update data when selected Platform E sub-market changes
  useEffect(() => {
    if (!isPlatform E || !selectedPlatform ESubMarket || !market || !slug) return;

    const fetchPlatform ESubMarketData = async () => {
      const tokenIds = selectedPlatform ESubMarket.clob_token_ids || selectedPlatform ESubMarket.token_ids;
      const tokenId = tokenIds?.[0];
      if (!tokenId) return;

      console.log('[Platform E] Switching to sub-market:', selectedPlatform ESubMarket.title, 'tokenId:', tokenId);

      // Update Yes/No prices from selected sub-market outcomes
      const subOutcomes = selectedPlatform ESubMarket.outcomes || [];
      const subYesPrice = subOutcomes[0]?.price || 0;

      // Fetch orderbook for the selected sub-market
      try {
        const orderbookRes = await marketApi.marketDetail.getPlatform EOrderbook(slug, tokenId);
        if (orderbookRes && orderbookRes.bids?.length > 0) {
          setOrderbook([{
            token_id: tokenId,
            bids: orderbookRes.bids || [],
            asks: orderbookRes.asks || [],
            spread: orderbookRes.spread || 0,
            mid_price: orderbookRes.mid_price || 0,
            last_price: subYesPrice,
            pricing_type: 'orderbook',
          }]);
        }
      } catch (e) {
        console.error('Failed to fetch Platform E orderbook for sub-market:', e);
      }

      // Fetch trades for the selected sub-market
      try {
        const tradesRes = await marketApi.marketDetail.getPlatform ETrades(slug, tokenId, 20);
        if (tradesRes?.trades?.length > 0) {
          const formattedTrades = tradesRes.trades.map((trade: any) => ({
            id: trade.tx_hash || trade.timestamp || Date.now(),
            type: trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell',
            outcome: trade.outcome || 'Yes',
            price: Math.round((trade.price || 0) * 100),
            amount: trade.size || 0,
            wallet: trade.trader?.name || trade.trader?.wallet?.slice(0, 8) || 'Anonymous',
            whale: (trade.size || 0) >= 1000,
            timestamp: trade.timestamp || 0,
          }));
          setLiveTrades(formattedTrades.slice(0, 20));
        }
      } catch (e) {
        console.error('Failed to fetch Platform E trades for sub-market:', e);
      }

      // Fetch price history for the selected sub-market
      const timeframeMap: Record<string, string> = { '1H': '1h', '6H': '6h', '1D': '1d', '1W': '1w', '1M': '1m', 'ALL': 'all' };
      const tf = timeframeMap[priceTimeframe] || '1h';
      try {
        const priceRes = await marketApi.marketDetail.getPlatform EPriceHistory(
          slug, tokenId, tf, 60
        );
        // Always update priceHistory (including empty) to avoid stale data
        setPriceHistory(priceRes?.history || []);
      } catch (e) {
        console.error('Failed to fetch Platform E price history for sub-market:', e);
      }

      // Also refetch multi-series price history for multi-market events
      const subMarkets = (market as any)?.markets || [];
      if (subMarkets.length > 1) {
        const MULTI_LINE_COLORS = ['#3B82F6', '#F97316', '#8B5CF6', '#10B981', '#EF4444', '#EC4899', '#14B8A6', '#F59E0B'];
        try {
          const histories = await Promise.all(
            subMarkets.slice(0, 8).map((m: any) =>
              m.token_ids?.[0]
                ? marketApi.marketDetail.getPlatform EPriceHistory(slug, m.token_ids[0], tf, 60)
                    .catch(() => null)
                : Promise.resolve(null)
            )
          );
          const multiSeries = subMarkets.slice(0, 8).map((m: any, i: number) => ({
            name: m.groupItemTitle || m.question || `Market ${i + 1}`,
            data: histories[i]?.history || [],
            color: MULTI_LINE_COLORS[i % MULTI_LINE_COLORS.length],
          })).filter((s: any) => s.data.length > 0);
          setMultiSeriesPriceHistory(multiSeries);
        } catch (e) {
          console.error('Failed to refetch Platform E multi-line price history:', e);
        }
      }
    };

    fetchPlatform ESubMarketData();
  }, [selectedPlatform ESubMarket?.id, isPlatform E, market, slug, priceTimeframe]);

  // Update data when selected Platform A sub-market changes
  useEffect(() => {
    if (isPlatform C || isPlatform B || !selectedPolyMarket || !market) return;

    // 注意：不要清空数据，让 SSE 和 REST API 自己更新
    // 清空会导致短暂的空白状态，而且可能和 SSE 数据产生竞争

    const fetchSubMarketData = async () => {
      const tokenIds = selectedPolyMarket.clob_token_ids;
      console.log('[Platform A] Switching to sub-market:', selectedPolyMarket.slug, 'tokenIds:', tokenIds);

      // Update cross-platform data based on new sub-market price
      const baseYesPrice = (selectedPolyMarket.last_price ?? 0) * 100;
      const baseNoPrice = 100 - baseYesPrice;
      setCrossPlatformData(prev => {
        return prev.map(item => {
          if (item.platform === 'Platform A') {
            // Update Platform A entry to match header (for fallback case)
            return {
              ...item,
              yesPrice: baseYesPrice,
              noPrice: baseNoPrice,
              spread: null
            };
          } else {
            // Update spread for other platforms
            return {
              ...item,
              spread: Math.abs(item.yesPrice - baseYesPrice)
            };
          }
        });
      });

      // Fetch orderbook for the selected sub-market
      if (tokenIds && tokenIds.length > 0) {
        try {
          console.log('[Platform A] Fetching orderbook for:', selectedPolyMarket.slug);
          const orderbookRes = await marketApi.marketDetail.getOrderbook(
            selectedPolyMarket.slug || slug,
            tokenIds.join(',')
          );
          console.log('[Platform A] Orderbook response:', orderbookRes);
          setOrderbook(orderbookRes.orderbooks || []);
        } catch (e) {
          console.error('Failed to fetch orderbook for sub-market:', e);
          setOrderbook([]);
        }

        // Fetch price history for the selected sub-market
        try {
          console.log('[Platform A] Fetching price history for:', selectedPolyMarket.slug, 'token:', tokenIds[0]);
          const priceRes = await marketApi.marketDetail.getPriceHistory(
            selectedPolyMarket.slug || slug,
            tokenIds[0],
            '1w'
          );
          console.log('[Platform A] Price history response:', priceRes?.history?.length || 0, 'points');
          setPriceHistory(priceRes.history || []);
        } catch (e) {
          console.error('Failed to fetch price history for sub-market:', e);
        }
      } else {
        console.warn('[Platform A] No tokenIds for sub-market:', selectedPolyMarket.slug);
      }

      // Fetch holders for the selected sub-market (use the sub-market's slug to get correct data)
      try {
        const holdersRes = await marketApi.marketDetail.getHolders(
          selectedPolyMarket.slug || slug,
          selectedPolyMarket.id || market.condition_id || '',
          30
        );
        setHolders({
          yes: holdersRes.yes?.holders || [],
          no: holdersRes.no?.holders || []
        });
      } catch (e) {
        console.error('Failed to fetch holders for sub-market:', e);
      }

      // Note: Trades are fetched via SSE when liveTradesEnabled is true
      // Only fetch trades via REST API if SSE is disabled
      if (!liveTradesEnabled && market.event_id && slug) {
        try {
          // Use selected sub-market's condition_id if available, otherwise use main market's
          const conditionId = selectedPolyMarket.condition_id || market.condition_id;
          const subMarketSlug = selectedPolyMarket.slug;  // Pass slug for backend filtering
          console.log('[Platform A] Fetching trades for sub-market (REST):', subMarketSlug, 'condition_id:', conditionId);
          const tradesRes = await marketApi.marketDetail.getTrades(slug, market.event_id, 50, 0, 1, conditionId, subMarketSlug);
          const formattedTrades = (tradesRes.trades || []).map((trade: any) => ({
            id: trade.tx_hash || Date.now(),
            type: trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell',
            outcome: trade.outcome || 'Yes',
            price: Math.round(trade.price * 100),
            amount: trade.value || Math.round(trade.shares * trade.price * 100) / 100,
            wallet: trade.trader?.name || trade.trader?.wallet?.slice(0, 8) + '...',
            whale: (trade.value || 0) >= 1000,
            timestamp: trade.timestamp * 1000,
            market_slug: trade.market_slug || '' // Keep market_slug for sub-market filtering
          }));
          setLiveTrades(formattedTrades);
          console.log('[Platform A] Trades loaded (REST):', formattedTrades.length);
        } catch (e) {
          console.error('Failed to fetch trades for sub-market:', e);
        }
      }
    };

    fetchSubMarketData();
  }, [selectedPolyMarket?.id, isPlatform C, isPlatform B, market, slug, liveTradesEnabled]); // Removed priceTimeframe - handled separately

  // Fetch trades function - supports all platforms
  const fetchLatestTrades = useCallback(async (showLoading = false) => {
    if (!slug) return;

    if (showLoading) setIsRefreshingTrades(true);

    try {
      if (isPlatform B && platform_bMarket) {
        // Platform B platform - pass subMarketName for backend filtering
        const subMarketId = selectedPlatform BMarket?.id || slug.replace('platform_b_', '');
        const subMarketName = selectedPlatform BMarket?.name || selectedPlatform BMarket?.title;

        const mapTrade = (trade: any) => ({
          id: trade.timestamp || Date.now(),
          type: trade.side || 'buy',
          outcome: trade.outcome || 'Yes',
          price: Math.round((trade.price || 0) * 100),
          amount: trade.value || 0,
          wallet: trade.user || 'Unknown',
          whale: trade.whale || false,
          timestamp: (trade.timestamp || 0) * 1000,
          outcome_name: trade.outcome || ''
        });

        // Backend handles pagination and filtering by subMarketName
        const tradesRes = await marketApi.marketDetail.getPlatform BTrades(subMarketId, 1, 50, subMarketName);
        const trades = (tradesRes.trades || []).map(mapTrade);
        setLiveTrades(trades);
      } else if (isPlatform C && platform_cMarket) {
        // Platform C platform - pass ticker for backend filtering
        const ticker = selectedPlatform CMarket?.ticker || platform_cMarket.markets?.[0]?.ticker;
        const tradesRes = await marketApi.marketDetail.getPlatform CTrades(slug, 20, ticker);
        const formattedTrades = (tradesRes.trades || []).map((trade: any) => ({
          id: trade.trade_id || Date.now(),
          type: trade.side === 'BUY' ? 'buy' : 'sell',
          outcome: trade.outcome || 'Yes',
          price: Math.round((trade.price || 0) * 100),
          amount: trade.value || (trade.shares || 0) * (trade.price || 0),
          wallet: trade.trader?.name || 'Platform C User',
          whale: (trade.shares || 0) >= 100,
          timestamp: new Date(trade.timestamp || 0).getTime(),
          ticker: trade.ticker
        }));
        setLiveTrades(formattedTrades);
      } else if (market?.event_id) {
        // Platform A platform - use selected sub-market's condition_id and slug for filtering
        const conditionId = selectedPolyMarket?.condition_id || market.condition_id;
        const subMarketSlug = selectedPolyMarket?.slug;  // Pass slug for backend filtering
        const tradesRes = await marketApi.marketDetail.getTrades(slug, market.event_id, 20, 0, 1, conditionId, subMarketSlug);
        const formattedTrades = (tradesRes.trades || []).map((trade: any) => ({
          id: trade.tx_hash || Date.now(),
          type: trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell',
          outcome: trade.outcome || 'Yes',
          price: Math.round(trade.price * 100),
          amount: trade.value || Math.round(trade.shares * trade.price * 100) / 100,
          wallet: trade.trader?.name || trade.trader?.wallet?.slice(0, 8) + '...',
          whale: (trade.value || 0) >= 1000,
          timestamp: trade.timestamp * 1000,
          market_slug: trade.market_slug || ''  // Keep for filtering
        }));
        setLiveTrades(formattedTrades);
      }
    } catch (e) {
      console.error('Failed to refresh trades:', e);
    } finally {
      if (showLoading) setIsRefreshingTrades(false);
      setTradesCountdown(TRADES_REFRESH_INTERVAL);
    }
  }, [slug, isPlatform B, isPlatform C, platform_bMarket, platform_cMarket, selectedPlatform CMarket, selectedPlatform BMarket, selectedPolyMarket, market?.event_id, market?.condition_id]);

  // SSE connection for real-time data (trades, price, orderbook, holders)
  useEffect(() => {
    if (!liveTradesEnabled || !slug) return;

    // 切换子市场时清空旧数据，确保 UI 显示加载状态
    setLiveTrades([]);
    setLivePrice(null);
    // 不清空 orderbook 和 priceHistory，因为它们由 REST API 单独获取

    // Determine platform and market IDs for SSE
    let platform: 'platform_a' | 'platform_c' | 'platform_b' = 'platform_a';
    let marketId = '';
    let tokenIds = '';
    let conditionId = '';
    let options: {
      subMarketId?: string;
      subMarketName?: string;
      conditionId?: string;
      marketSlug?: string;
      tokenIds?: string;
      includeTrades?: boolean;
      includePrice?: boolean;
      includeOrderbook?: boolean;
      includeHolders?: boolean;
    } = {
      includeTrades: true,
      includePrice: true,
      includeOrderbook: true,
      includeHolders: true
    };

    if (isPlatform B && platform_bMarket) {
      platform = 'platform_b';
      marketId = slug.replace('platform_b_', '');
      options.subMarketId = selectedPlatform BMarket?.id;
      options.subMarketName = selectedPlatform BMarket?.title;
    } else if (isPlatform C && platform_cMarket) {
      platform = 'platform_c';
      marketId = slug.replace('platform_c_', '');
      options.subMarketId = selectedPlatform CMarket?.ticker || platform_cMarket.markets?.[0]?.ticker;
    } else if (market?.event_id) {
      platform = 'platform_a';
      marketId = market.event_id;
      // For multi-choice markets, use first sub-market if none selected
      const effectiveSubMarket = selectedPolyMarket || market.markets?.[0];
      conditionId = effectiveSubMarket?.condition_id || market.condition_id || '';
      options.conditionId = conditionId;
      options.marketSlug = effectiveSubMarket?.slug;
      // Get token IDs for price/orderbook
      tokenIds = effectiveSubMarket?.clob_token_ids?.join(',') || market.clob_token_ids?.join(',') || '';
      options.tokenIds = tokenIds;
      console.log('[SSE] Using sub-market:', effectiveSubMarket?.slug, 'conditionId:', conditionId);
    }

    if (!marketId) {
      // Fallback to polling if we can't determine market ID
      const countdownInterval = setInterval(() => {
        setTradesCountdown(prev => {
          if (prev <= 1) {
            fetchLatestTrades();
            return TRADES_REFRESH_INTERVAL;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(countdownInterval);
    }

    // Setup SSE connection with full data
    const sseUrl = marketStreamApi.getFullStreamUrl(platform, marketId, options);
    console.log('[SSE] Connecting to full stream:', sseUrl);

    const eventSource = new EventSource(sseUrl);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => {
      console.log('[SSE] Connected');
      setSseConnected(true);
      setIsRefreshingTrades(false);
    };

    eventSource.onmessage = (event) => {
      try {
        const message: MarketStreamMessage = JSON.parse(event.data);

        if (message.type === 'init') {
          // Initial data load - update all data types
          const data = message.data;

          // Update trades - always set, even if empty array
          if (data.trades !== undefined) {
            setLiveTrades(data.trades || []);
            console.log('[SSE] Trades set:', data.trades?.length || 0);
          }

          // Update real-time price
          if (data.price) {
            setLivePrice({
              yes: data.price.yes_price,
              no: data.price.no_price,
              spread: data.price.spread
            });
            console.log('[SSE] Price received:', data.price);
          }

          // Update orderbook - backend returns array matching OrderBookData[]
          if (data.orderbook && Array.isArray(data.orderbook) && data.orderbook.length > 0) {
            setOrderbook(data.orderbook.map((book: any) => ({
              token_id: book.token_id || '',
              bids: (book.bids || []).map((b: any) => ({
                price: typeof b.price === 'string' ? parseFloat(b.price) : (b.price || 0),
                size: typeof b.size === 'string' ? parseFloat(b.size) : (b.size || 0)
              })),
              asks: (book.asks || []).map((a: any) => ({
                price: typeof a.price === 'string' ? parseFloat(a.price) : (a.price || 0),
                size: typeof a.size === 'string' ? parseFloat(a.size) : (a.size || 0)
              })),
              spread: book.spread || 0,
              mid_price: book.mid_price || 0.5
            })));
            console.log('[SSE] Orderbook received:', data.orderbook.length, 'token(s)');
          }

          // Update holders - convert flat array to yes/no structure
          if (data.holders && Array.isArray(data.holders)) {
            const yesHolders: HolderInfo[] = [];
            const noHolders: HolderInfo[] = [];
            data.holders.forEach((h: any) => {
              const holder: HolderInfo = {
                wallet: h.address || h.wallet || '',
                name: h.name || '',
                shares: h.position || h.shares || 0,
                profile_image: h.profile_image,
                verified: h.verified || false
              };
              if (h.side === 'yes' || h.side === 'Yes') {
                yesHolders.push(holder);
              } else {
                noHolders.push(holder);
              }
            });
            if (yesHolders.length > 0 || noHolders.length > 0) {
              setHolders({ yes: yesHolders, no: noHolders });
            }
            console.log('[SSE] Holders received:', data.holders.length);
          }

          setTradesCountdown(TRADES_REFRESH_INTERVAL);
          console.log('[SSE] Init received: trades=', data.trades?.length || 0);
        } else if (message.type === 'update') {
          // Incremental update
          console.log('[SSE] Update received:', { subscribers: message.subscribers, hasPrice: !!message.price, hasOrderbook: !!message.orderbook, newTrades: message.new_trades?.length || 0 });
          setSseSubscribers(message.subscribers);

          // Update trades if new ones arrived
          if (message.new_trades && message.new_trades.length > 0) {
            setLiveTrades(prev => [...message.new_trades!, ...prev].slice(0, 50));
            console.log('[SSE] New trades:', message.new_trades.length);
          }

          // Update real-time price (every update)
          if (message.price) {
            setLivePrice({
              yes: message.price.yes_price,
              no: message.price.no_price,
              spread: message.price.spread
            });
          }

          // Update orderbook (every update)
          if (message.orderbook && Array.isArray(message.orderbook) && message.orderbook.length > 0) {
            setOrderbook(message.orderbook.map((book: any) => ({
              token_id: book.token_id || '',
              bids: (book.bids || []).map((b: any) => ({
                price: typeof b.price === 'string' ? parseFloat(b.price) : (b.price || 0),
                size: typeof b.size === 'string' ? parseFloat(b.size) : (b.size || 0)
              })),
              asks: (book.asks || []).map((a: any) => ({
                price: typeof a.price === 'string' ? parseFloat(a.price) : (a.price || 0),
                size: typeof a.size === 'string' ? parseFloat(a.size) : (a.size || 0)
              })),
              spread: book.spread || 0,
              mid_price: book.mid_price || 0.5
            })));
          }

          // Update holders (every update, if included)
          if (message.holders && Array.isArray(message.holders) && message.holders.length > 0) {
            const yesHolders: HolderInfo[] = [];
            const noHolders: HolderInfo[] = [];
            message.holders.forEach((h: any) => {
              const holder: HolderInfo = {
                wallet: h.address || h.wallet || '',
                name: h.name || '',
                shares: h.position || h.shares || 0,
                profile_image: h.profile_image,
                verified: h.verified || false
              };
              if (h.side === 'yes' || h.side === 'Yes') {
                yesHolders.push(holder);
              } else {
                noHolders.push(holder);
              }
            });
            setHolders({ yes: yesHolders, no: noHolders });
          }

          setTradesCountdown(TRADES_REFRESH_INTERVAL);
        } else if (message.type === 'heartbeat') {
          // Heartbeat - update countdown and subscriber count
          setSseSubscribers(message.subscribers);
          setTradesCountdown(prev => prev > 1 ? prev - 1 : TRADES_REFRESH_INTERVAL);
        }
      } catch (e) {
        console.error('[SSE] Parse error:', e);
      }
    };

    eventSource.onerror = (error) => {
      console.error('[SSE] Error:', error);
      setSseConnected(false);
      // SSE will auto-reconnect, but we show error state
    };

    // Countdown timer for visual feedback (SSE handles actual refresh)
    const countdownInterval = setInterval(() => {
      setTradesCountdown(prev => prev > 1 ? prev - 1 : TRADES_REFRESH_INTERVAL);
    }, 1000);

    return () => {
      console.log('[SSE] Disconnecting');
      eventSource.close();
      eventSourceRef.current = null;
      setSseConnected(false);
      clearInterval(countdownInterval);
    };
  }, [liveTradesEnabled, slug, isPlatform B, isPlatform C, platform_bMarket, platform_cMarket, selectedPlatform CMarket, selectedPlatform BMarket, selectedPolyMarket, market?.event_id, market?.condition_id, market?.clob_token_ids, fetchLatestTrades]);

  // Manual refresh handler - reconnect SSE
  const handleManualRefreshTrades = () => {
    // Close and reopen SSE to force refresh
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsRefreshingTrades(true);
    // The useEffect will recreate the connection
    fetchLatestTrades(true);
  };

  // Chart data - only show real data, no mock fallback
  const hasPriceHistory = priceHistory.length > 0;

  // Loading state - 骨架屏加载动画
  if (loading) {
    return (
      <div className="max-w-[1600px] mx-auto p-4 md:p-6">
        {/* 加载指示器 */}
        <div className="flex items-center justify-center mb-6">
          <div className="relative">
            <div className="w-12 h-12 border-4 border-white/10 border-t-indigo-500 rounded-full animate-spin"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-6 h-6 bg-indigo-500/20 rounded-full animate-pulse"></div>
            </div>
          </div>
          <span className="ml-3 text-gray-400 text-sm">{t.common.loading}</span>
        </div>

        <div className="space-y-4">
          {/* 头部信息骨架 */}
          <div className="bg-white/5 rounded-2xl p-4 md:p-6 border border-white/10">
            <div className="flex items-start gap-4">
              {/* 图片骨架 */}
              <div className="w-16 h-16 md:w-20 md:h-20 bg-gradient-to-br from-white/5 to-white/10 rounded-xl animate-pulse flex-shrink-0"></div>
              <div className="flex-1 space-y-3">
                {/* 标题骨架 */}
                <div className="h-6 bg-gradient-to-r from-white/5 via-white/10 to-white/5 rounded-lg w-3/4 animate-pulse"></div>
                <div className="h-4 bg-white/5 rounded w-1/2 animate-pulse"></div>
                {/* 平台标签骨架 */}
                <div className="flex gap-2">
                  <div className="h-6 w-20 bg-white/5 rounded-full animate-pulse"></div>
                  <div className="h-6 w-16 bg-white/5 rounded-full animate-pulse"></div>
                </div>
              </div>
            </div>
          </div>

          {/* 价格卡片骨架 */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gradient-to-br from-emerald-500/10 to-white/5 rounded-2xl p-4 border border-emerald-500/20">
              <div className="h-4 w-12 bg-emerald-500/20 rounded mb-2 animate-pulse"></div>
              <div className="h-8 w-20 bg-emerald-500/20 rounded animate-pulse"></div>
            </div>
            <div className="bg-gradient-to-br from-rose-500/10 to-white/5 rounded-2xl p-4 border border-rose-500/20">
              <div className="h-4 w-12 bg-rose-500/20 rounded mb-2 animate-pulse"></div>
              <div className="h-8 w-20 bg-rose-500/20 rounded animate-pulse"></div>
            </div>
          </div>

          {/* 统计数据骨架 */}
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white/5 rounded-xl p-3 border border-white/10">
                <div className="h-3 w-12 bg-white/10 rounded mb-2 animate-pulse"></div>
                <div className="h-5 w-16 bg-white/10 rounded animate-pulse"></div>
              </div>
            ))}
          </div>

          {/* 图表区域骨架 */}
          <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
            <div className="flex justify-between items-center mb-4">
              <div className="h-5 w-24 bg-white/10 rounded animate-pulse"></div>
              <div className="flex gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-7 w-10 bg-white/10 rounded animate-pulse"></div>
                ))}
              </div>
            </div>
            <div className="h-48 bg-gradient-to-t from-white/5 to-transparent rounded-xl relative overflow-hidden">
              {/* 模拟图表线条 */}
              <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 400 150">
                <path
                  d="M0,100 Q50,80 100,90 T200,70 T300,85 T400,60"
                  fill="none"
                  stroke="rgb(99, 102, 241)"
                  strokeWidth="2"
                  className="animate-pulse"
                />
              </svg>
            </div>
          </div>

          {/* 底部信息骨架 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <div className="h-5 w-20 bg-white/10 rounded mb-3 animate-pulse"></div>
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex justify-between">
                    <div className="h-4 w-24 bg-white/10 rounded animate-pulse"></div>
                    <div className="h-4 w-16 bg-white/10 rounded animate-pulse"></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <div className="h-5 w-20 bg-white/10 rounded mb-3 animate-pulse"></div>
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex justify-between">
                    <div className="h-4 w-24 bg-white/10 rounded animate-pulse"></div>
                    <div className="h-4 w-16 bg-white/10 rounded animate-pulse"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="max-w-[1600px] mx-auto p-4 md:p-6">
        <div className="glass card-shadow rounded-2xl p-8 text-center">
          <div className="text-4xl mb-4">:(</div>
          <h2 className="text-xl font-bold mb-2 text-white">Failed to Load Market</h2>
          <p className="text-gray-400 mb-4">{error}</p>
          <button
            onClick={fetchMarketData}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ==================== Platform E: use dedicated view ====================
  if (isPlatform E && market) {
    return (
      <Platform EDetailView
        market={market}
        selectedSubMarket={selectedPlatform ESubMarket}
        onSelectSubMarket={setSelectedPlatform ESubMarket}
        priceHistory={priceHistory}
        multiSeriesPriceHistory={multiSeriesPriceHistory}
        priceTimeframe={priceTimeframe}
        onTimeframeChange={(tf) => setPriceTimeframe(tf as '1H' | '6H' | '1D' | '1W' | '1M' | 'ALL')}
        orderbook={orderbook}
        liveTrades={liveTrades}
        formatVolume={formatVolume}
      />
    );
  }

  // Filter trades by selected sub-market:
  // - Platform C: filter by ticker field
  // - Platform A: filter by market_slug field (for multi-choice markets)
  // - Platform B: filter by dropdown selector (platform_bSubMarketFilter)
  const filteredLiveTrades = (() => {
    let trades = liveTrades;

    // Platform C filtering
    if (isPlatform C && selectedPlatform CMarket?.ticker) {
      trades = trades.filter(t => !t.ticker || t.ticker === selectedPlatform CMarket.ticker);
    }
    // Platform A filtering
    else if (!isPlatform C && !isPlatform B && selectedPolyMarket?.slug && market?.markets && market.markets.length > 1) {
      trades = trades.filter(t => !t.market_slug || t.market_slug === selectedPolyMarket.slug);
    }
    // Platform B filtering by sub-market dropdown
    else if (isPlatform B && platform_bSubMarketFilter !== 'all') {
      trades = trades.filter(t => t.outcome_name && t.outcome_name.includes(platform_bSubMarketFilter));
    }

    return trades;
  })();

  // Fallback market data when API hasn't loaded
  const displayMarket = isPlatform C
    ? {
        title: platform_cMarket?.title || 'Loading...',
        description: platform_cMarket?.description || '',
        platform: 'Platform C',
        end_date: platform_cMarket?.end_date || '',
        total_volume: selectedPlatform CMarket?.volume || platform_cMarket?.total_volume || 0,
        volume_24h: platform_cMarket?.volume_24h || 0,
        liquidity: platform_cMarket?.liquidity || 0,
        open_interest: selectedPlatform CMarket?.open_interest || 0,
        url: platform_cMarket?.url || '#',
        image_url: platform_cMarket?.image_url || '',
        outcomes: [
          { name: 'Yes', price: selectedPlatform CMarket?.last_price ?? platform_cMarket?.outcomes?.[0]?.price ?? 0.5 },
          { name: 'No', price: Math.round((1 - (selectedPlatform CMarket?.last_price ?? platform_cMarket?.outcomes?.[0]?.price ?? 0.5)) * 100) / 100 },
        ],
        price_change_24h: platform_cMarket?.price_change_24h || 0,
      }
    : isPlatform B
    ? {
        title: platform_bMarket?.title || 'Loading...',
        description: platform_bMarket?.description || '',
        platform: 'Platform B',
        end_date: platform_bMarket?.end_date || '',
        total_volume: platform_bMarket?.total_volume || 0,
        volume_24h: platform_bMarket?.volume_24h || 0,
        liquidity: platform_bMarket?.liquidity || 0,
        url: platform_bMarket?.url || '#',
        image_url: platform_bMarket?.image_url || '',
        outcomes: [
          { name: 'Yes', price: selectedPlatform BMarket?.last_price ?? platform_bMarket?.outcomes?.[0]?.price ?? 0.5 },
          { name: 'No', price: Math.round((1 - (selectedPlatform BMarket?.last_price ?? platform_bMarket?.outcomes?.[0]?.price ?? 0.5)) * 100) / 100 },
        ],
        price_change_24h: 0, // Platform B doesn't provide price change
      }
    : isPlatform E
    ? {
        title: selectedPlatform ESubMarket?.title || selectedPlatform ESubMarket?.question || market?.title || 'Loading...',
        description: market?.description || '',
        platform: 'Platform E',
        end_date: market?.end_date || '',
        total_volume: (market as any)?.total_volume || 0,
        volume_24h: (market as any)?.volume_24h || 0,
        liquidity: (market as any)?.liquidity || 0,
        url: market?.url || '#',
        image_url: market?.image_url || '',
        outcomes: selectedPlatform ESubMarket?.outcomes || market?.outcomes || [
          { name: 'Yes', price: 0.5 },
          { name: 'No', price: 0.5 },
        ],
        price_change_24h: (() => {
          // Calculate price change from price history for Platform E
          if (priceHistory.length >= 2) {
            const currentPrice = priceHistory[priceHistory.length - 1].price;
            const oldPrice = priceHistory[0].price;
            if (oldPrice > 0) return (currentPrice - oldPrice) / oldPrice;
          }
          return 0;
        })(),
        event_title: market?.title || '',
      }
    : {
        title: selectedPolyMarket?.title || selectedPolyMarket?.question || market?.title || 'Loading...',
        description: market?.description || '',
        platform: 'Platform A',
        end_date: market?.end_date || '',
        total_volume: selectedPolyMarket?.volume || market?.total_volume || 0,
        volume_24h: market?.volume_24h || 0,
        liquidity: market?.liquidity || 0,
        url: market?.url || '#',
        image_url: selectedPolyMarket?.image_url || market?.image_url || '',
        outcomes: [
          { name: 'Yes', price: selectedPolyMarket?.last_price ?? market?.outcomes?.[0]?.price ?? 0.5 },
          { name: 'No', price: Math.round((1 - (selectedPolyMarket?.last_price ?? market?.outcomes?.[0]?.price ?? 0.5)) * 100) / 100 },
        ],
        price_change_24h: market?.price_change_24h || 0,
        event_title: (market as any)?.event_title || '',
      };

  // 处理外链 URL（Platform A 加推荐码）
  const marketUrl = isPlatform A && displayMarket.url?.includes('platform_a.com')
    ? getPlatform AUrl(displayMarket.url)
    : displayMarket.url;

  // Use real-time price from SSE if available, otherwise fall back to static market data
  // NOTE: For Platform C/Platform A/Platform B multi-outcome markets, SSE price is event-level (generic 50/50),
  // so we use selected sub-market price instead
  const isPolyMultiOutcome = isPlatform A && market?.markets && market.markets.length > 1;
  // Platform B: always use selectedPlatform BMarket price (even for binary markets with 1 market entry)
  const yesPrice = isPlatform C
    ? (selectedPlatform CMarket?.last_price ?? displayMarket.outcomes?.[0]?.price ?? 0.5)
    : isPlatform B
      ? (selectedPlatform BMarket?.last_price ?? platform_bMarket?.outcomes?.[0]?.price ?? 0.5)
      : isPlatform E
        ? (selectedPlatform ESubMarket?.outcomes?.[0]?.price ?? displayMarket.outcomes?.[0]?.price ?? 0.5)
        : isPolyMultiOutcome
          ? (selectedPolyMarket?.last_price ?? displayMarket.outcomes?.[0]?.price ?? 0.5)
          : (livePrice ? livePrice.yes / 100 : (displayMarket.outcomes?.[0]?.price ?? 0.5));
  const noPrice = isPlatform C
    ? (1 - (selectedPlatform CMarket?.last_price ?? displayMarket.outcomes?.[0]?.price ?? 0.5))
    : isPlatform B
      ? (1 - (selectedPlatform BMarket?.last_price ?? platform_bMarket?.outcomes?.[0]?.price ?? 0.5))
      : isPlatform E
        ? (selectedPlatform ESubMarket?.outcomes?.[1]?.price ?? (1 - (selectedPlatform ESubMarket?.outcomes?.[0]?.price ?? displayMarket.outcomes?.[0]?.price ?? 0.5)))
        : isPolyMultiOutcome
          ? (1 - (selectedPolyMarket?.last_price ?? displayMarket.outcomes?.[0]?.price ?? 0.5))
          : (livePrice ? livePrice.no / 100 : (displayMarket.outcomes?.[1]?.price ?? 0.5));
  const priceChange = displayMarket.price_change_24h || 0;

  // 订单簿实际价格 (bestBid/bestAsk)
  const orderbookData = isPolyMultiOutcome
    ? selectedPolyMarket
    : market;
  const bestBid = orderbookData?.best_bid;
  const bestAsk = orderbookData?.best_ask;
  const spread = orderbookData?.spread;
  const hasOrderbookPrices = bestBid !== undefined && bestAsk !== undefined && bestBid !== null && bestAsk !== null;
  const orderbookMidPrice = hasOrderbookPrices ? (bestBid + bestAsk) / 2 : null;
  const isLargeSpread = spread !== undefined && spread !== null && spread > 0.1; // 价差>10%视为大价差
  const isVeryLargeSpread = spread !== undefined && spread !== null && spread > 0.5; // 价差>50%视为极大价差

  // 判断官方价格与订单簿价格是否有显著差异 (>5%)
  const priceDifference = hasOrderbookPrices && orderbookMidPrice
    ? Math.abs(yesPrice - orderbookMidPrice)
    : 0;
  const hasPriceDiscrepancy = priceDifference > 0.05;

  return (
    <div className="max-w-[1600px] mx-auto space-y-4">
      {/* Header */}
      <header className="glass card-shadow rounded-2xl p-4 md:p-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className={`h-12 w-12 rounded-2xl ${
            isPlatform C ? 'bg-gradient-to-br from-emerald-500 to-teal-600' :
            isPlatform B ? 'bg-gradient-to-br from-orange-500 to-amber-600' :
            isPlatform E ? 'bg-gradient-to-br from-orange-500 to-red-600' :
            'bg-gradient-to-br from-violet-500 to-indigo-600'
          } text-white font-black text-xl flex items-center justify-center`}>
            {isPlatform C ? 'K' : isPlatform B ? 'O' : isPlatform E ? 'Pr' : 'P'}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`px-2 py-1 rounded-full font-medium ${
                isPlatform C ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                isPlatform B ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' :
                isPlatform E ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' :
                'bg-violet-500/20 text-violet-400 border border-violet-500/30'
              }`}>
                {isPlatform C ? 'Platform C' : isPlatform E ? 'Platform E' : (platform || 'Platform A')}
              </span>
              <span className="px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-medium">
                {t.marketDetail.active}
              </span>
              {crossPlatformData.some(p => p.spread && p.spread > 1) && (
                <span className="px-2 py-1 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-medium">
                  {t.marketDetail.arbitrage}
                </span>
              )}
            </div>
            {/* 多选市场显示系列标题 */}
            {(displayMarket as any).event_title && (displayMarket as any).event_title !== displayMarket.title && (
              <div className="text-sm text-violet-400 font-medium mb-1">
                {(displayMarket as any).event_title}
              </div>
            )}
            <h1 className="text-2xl md:text-3xl font-bold mt-1 text-white">{displayMarket.title}</h1>
            <div className="flex flex-wrap gap-4 text-xs text-gray-400 mt-2">
              {displayMarket.end_date && (
                <span>{t.marketDetail.endDate}: {new Date(displayMarket.end_date).toLocaleDateString()}</span>
              )}
              {displayMarket.total_volume && (
                <span>{t.marketDetail.totalVolume}: {formatVolume(displayMarket.total_volume)}</span>
              )}
              {(holders.yes.length > 0 || holders.no.length > 0) && (
                <span>{t.marketDetail.participants}: {(holders.yes.length + holders.no.length).toLocaleString()}+</span>
              )}
              <a
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white font-medium rounded-lg transition-colors shadow-lg shadow-violet-500/20"
                href={marketUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t.marketDetail.viewOriginal}
              </a>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/markets"
            className="px-3 py-1.5 rounded-lg bg-white/10 text-gray-300 text-sm hover:bg-white/20"
          >
            {t.marketDetail.backToMarkets}
          </Link>
          {/* Sim Trade - for all Platform A markets */}
          {!isPlatform C && !isPlatform B && market && (
            <button
              onClick={() => setTradeModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 flex items-center gap-1.5"
            >
              <LineChart className="w-4 h-4" />
              {t.simTrade.title}
            </button>
          )}
          <a
            href={marketUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700"
          >
            {t.marketDetail.tradeNow}
          </a>
        </div>
      </header>

      {/* Low Liquidity / Large Spread Warning */}
      {isLargeSpread && !isPlatform C && !isPlatform B && (
        <div className={`rounded-xl p-3 flex items-center gap-3 ${isVeryLargeSpread ? 'bg-rose-500/10 border border-rose-500/30' : 'bg-amber-500/10 border border-amber-500/30'}`}>
          <div className={`p-2 rounded-lg ${isVeryLargeSpread ? 'bg-rose-500/20' : 'bg-amber-500/20'}`}>
            <svg className={`w-5 h-5 ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="flex-1">
            <div className={`font-semibold text-sm ${isVeryLargeSpread ? 'text-rose-300' : 'text-amber-300'}`}>
              {isVeryLargeSpread ? '⚠️ 极低流动性' : '⚠️ 低流动性警告'}
            </div>
            <div className={`text-xs ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`}>
              价差 {((spread || 0) * 100).toFixed(0)}% | 买入价 {((bestAsk || 0) * 100).toFixed(0)}¢ | 卖出价 {((bestBid || 0) * 100).toFixed(0)}¢
              {isVeryLargeSpread && ' | 显示价格可能不准确'}
            </div>
          </div>
        </div>
      )}

      {/* Price Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="glass card-shadow rounded-2xl p-4">
          <div className="flex items-center justify-between text-sm text-gray-400 mb-1">
            <span>{t.common.yes}</span>
            <span className={priceChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {priceChange >= 0 ? '+' : ''}{(priceChange * 100).toFixed(1)}%
            </span>
          </div>
          <div className="text-3xl font-bold text-emerald-400">{(yesPrice * 100).toFixed(1)}¢</div>
          <div className="text-xs text-gray-500">≈ {(yesPrice * 100).toFixed(1)}% {t.marketDetail.probability}</div>
          {/* 显示实际订单簿价格 */}
          {hasOrderbookPrices && hasPriceDiscrepancy && (
            <div className="mt-2 pt-2 border-t border-white/10">
              <div className="text-xs text-gray-400">实际买入: <span className="font-semibold text-emerald-400">{((bestAsk || 0) * 100).toFixed(0)}¢</span></div>
            </div>
          )}
        </div>
        <div className="glass card-shadow rounded-2xl p-4">
          <div className="flex items-center justify-between text-sm text-gray-400 mb-1">
            <span>{t.common.no}</span>
            <span className={-priceChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {-priceChange >= 0 ? '+' : ''}{(-priceChange * 100).toFixed(1)}%
            </span>
          </div>
          <div className="text-3xl font-bold text-rose-400">{(noPrice * 100).toFixed(1)}¢</div>
          <div className="text-xs text-gray-500">≈ {(noPrice * 100).toFixed(1)}% {t.marketDetail.probability}</div>
          {/* 显示实际订单簿价格 */}
          {hasOrderbookPrices && hasPriceDiscrepancy && (
            <div className="mt-2 pt-2 border-t border-white/10">
              <div className="text-xs text-gray-400">实际买入: <span className="font-semibold text-rose-400">{((1 - (bestBid || 0)) * 100).toFixed(0)}¢</span></div>
            </div>
          )}
        </div>
      </div>

      {/* Platform C Market Selector - Card Grid Style */}
      {isPlatform C && platform_cMarket?.markets && platform_cMarket.markets.length > 1 && (
        <div className="glass card-shadow rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm text-white">Select Contract</h3>
            <span className="text-xs text-gray-400">{platform_cMarket.markets.length} contracts</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-64 overflow-y-auto scrollbar-thin pr-1">
            {(contractsExpanded
              ? platform_cMarket.markets
              : platform_cMarket.markets.slice(0, 8)
            ).map((m) => {
              const yesPrice = Math.round((m.last_price || m.yes_bid || 0) * 100);
              const noPrice = 100 - yesPrice;
              const isSelected = selectedPlatform CMarket?.ticker === m.ticker;
              return (
                <div
                  key={m.ticker}
                  onClick={() => setSelectedPlatform CMarket(m)}
                  className={`p-3 rounded-xl cursor-pointer transition-all border ${
                    isSelected
                      ? 'bg-emerald-500/10 border-emerald-500/50 shadow-sm shadow-emerald-500/10'
                      : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    {(m.image_url || platform_cMarket.image_url) && (
                      <img src={m.image_url || platform_cMarket.image_url} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    )}
                    <div className="text-sm font-medium text-gray-200 truncate" title={m.title || m.name}>
                      {m.name || m.title}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedPlatform CMarket(m); }}
                      className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                    >
                      Yes {yesPrice}¢
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedPlatform CMarket(m); }}
                      className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-gray-300 hover:bg-white/20 transition-colors"
                    >
                      No {noPrice}¢
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {platform_cMarket.markets.length > 8 && (
            <button
              onClick={() => setContractsExpanded(!contractsExpanded)}
              className="mt-2 w-full py-1.5 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors flex items-center justify-center gap-1"
            >
              {contractsExpanded ? (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                  Show less
                </>
              ) : (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  +{platform_cMarket.markets.length - 8} more
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Platform A Multi-Choice Selector - Card Grid Style */}
      {!isPlatform C && !isPlatform B && !isPlatform E && market?.markets && market.markets.length > 1 && (
        <div className="glass card-shadow rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm text-white">Select Outcome</h3>
            <span className="text-xs text-gray-400">{market.markets.length} outcomes</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-64 overflow-y-auto scrollbar-thin pr-1">
            {(contractsExpanded
              ? market.markets
              : market.markets.slice(0, 8)
            ).map((m: any) => {
              const yesPrice = Math.round((m.last_price ?? 0) * 100);
              const noPrice = 100 - yesPrice;
              const isSelected = selectedPolyMarket?.id === m.id;
              const isClosed = m.closed === true;
              return (
                <div
                  key={m.id || m.slug}
                  onClick={() => setSelectedPolyMarket(m)}
                  className={`p-3 rounded-xl cursor-pointer transition-all border ${
                    isClosed
                      ? isSelected
                        ? 'bg-gray-500/20 border-gray-500/50 shadow-sm opacity-75'
                        : 'bg-gray-500/10 border-gray-500/30 opacity-60 hover:opacity-75'
                      : isSelected
                        ? 'bg-violet-500/10 border-violet-500/50 shadow-sm shadow-violet-500/10'
                        : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    {m.image_url && (
                      <img src={m.image_url} alt="" className={`w-10 h-10 rounded-lg object-cover flex-shrink-0 ${isClosed ? 'grayscale' : ''}`} />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-200 truncate" title={m.title || m.question}>
                        {m.title || m.question}
                      </div>
                      {isClosed && (
                        <div className="text-[10px] text-red-400 font-medium">Resolved: No</div>
                      )}
                    </div>
                  </div>
                  {isClosed ? (
                    <div className="text-center py-1.5 rounded-lg text-xs font-semibold bg-gray-500/20 text-gray-400">
                      Settled
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedPolyMarket(m); }}
                        className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700 transition-colors"
                      >
                        Yes {yesPrice}¢
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedPolyMarket(m); }}
                        className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-gray-300 hover:bg-white/20 transition-colors"
                      >
                        No {noPrice}¢
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {market.markets.length > 8 && (
            <button
              onClick={() => setContractsExpanded(!contractsExpanded)}
              className="mt-2 w-full py-1.5 text-xs font-medium text-violet-400 hover:bg-violet-500/10 rounded-lg transition-colors flex items-center justify-center gap-1"
            >
              {contractsExpanded ? (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                  Show less
                </>
              ) : (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  +{market.markets.length - 8} more
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Platform B Market Selector - Card Grid Style */}
      {isPlatform B && platform_bMarket?.markets && platform_bMarket.markets.length > 1 && (
        <div className="glass card-shadow rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm text-white">Select Option</h3>
            <span className="text-xs text-gray-400">{platform_bMarket.markets.length} options</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-64 overflow-y-auto scrollbar-thin pr-1">
            {(contractsExpanded
              ? platform_bMarket.markets
              : platform_bMarket.markets.slice(0, 8)
            ).map((m) => {
              const yesPrice = Math.round((m.last_price || 0) * 100);
              const noPrice = 100 - yesPrice;
              const isSelected = selectedPlatform BMarket?.id === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedPlatform BMarket(m)}
                  className={`p-3 rounded-xl cursor-pointer transition-all border ${
                    isSelected
                      ? 'bg-orange-500/10 border-orange-500/50 shadow-sm shadow-orange-500/10'
                      : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    {m.image_url && (
                      <img src={m.image_url} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    )}
                    <div className="text-sm font-medium text-gray-200 truncate" title={m.title || m.name}>
                      {m.name || m.title}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedPlatform BMarket(m); }}
                      className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-orange-600 text-white hover:bg-orange-700 transition-colors"
                    >
                      Yes {yesPrice}¢
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedPlatform BMarket(m); }}
                      className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-gray-300 hover:bg-white/20 transition-colors"
                    >
                      No {noPrice}¢
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {platform_bMarket.markets.length > 8 && (
            <button
              onClick={() => setContractsExpanded(!contractsExpanded)}
              className="mt-2 w-full py-1.5 text-xs font-medium text-orange-400 hover:bg-orange-500/10 rounded-lg transition-colors flex items-center justify-center gap-1"
            >
              {contractsExpanded ? (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                  Show less
                </>
              ) : (
                <>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  +{platform_bMarket.markets.length - 8} more
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Platform E Outcomes Table + Sub-market Selector */}
      {isPlatform E && market?.markets && market.markets.length > 1 && (
        <div className="glass card-shadow rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm text-white">Outcomes</h3>
            <span className="text-xs text-gray-400">{market.markets.length} markets</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-white/10 text-xs">
                  <th className="text-left py-2 px-2">OUTCOME</th>
                  <th className="text-right py-2 px-2">% CHANCE</th>
                  <th className="text-right py-2 px-2 hidden sm:table-cell">VOLUME</th>
                  <th className="text-right py-2 px-2">YES</th>
                  <th className="text-right py-2 px-2">NO</th>
                </tr>
              </thead>
              <tbody>
                {market.markets.map((m: any) => {
                  const mYesPrice = m.outcomes?.[0]?.price ?? m.last_price ?? 0;
                  const mNoPrice = m.outcomes?.[1]?.price ?? (1 - mYesPrice);
                  const mVolume = parseFloat(m.volume || '0');
                  const isSelected = selectedPlatform ESubMarket?.id === m.id;
                  return (
                    <tr
                      key={m.id || m.slug}
                      onClick={() => {
                        setSelectedPlatform ESubMarket({
                          ...m,
                          title: m.question || m.groupItemTitle || m.title,
                          slug: m.market_slug || m.slug,
                          clob_token_ids: m.token_ids || m.clob_token_ids,
                          outcomes: m.outcomes?.map((o: any) => ({ name: o.name, price: o.price })),
                        });
                      }}
                      className={`border-b border-white/5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-orange-500/10'
                          : 'hover:bg-white/5'
                      }`}
                    >
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2">
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 flex-shrink-0"></span>
                          )}
                          <span className={`font-medium ${isSelected ? 'text-orange-300' : 'text-gray-200'}`}>
                            {m.groupItemTitle || m.question || m.title}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <span className="font-semibold text-white">{(mYesPrice * 100).toFixed(0)}%</span>
                      </td>
                      <td className="py-3 px-2 text-right hidden sm:table-cell">
                        <span className="text-gray-400">{formatVolume(mVolume)}</span>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlatform ESubMarket({
                              ...m,
                              title: m.question || m.groupItemTitle || m.title,
                              slug: m.market_slug || m.slug,
                              clob_token_ids: m.token_ids || m.clob_token_ids,
                              outcomes: m.outcomes?.map((o: any) => ({ name: o.name, price: o.price })),
                            });
                          }}
                          className="px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-600/80 text-white hover:bg-emerald-600 transition-colors"
                        >
                          Yes {(mYesPrice * 100).toFixed(0)}¢
                        </button>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlatform ESubMarket({
                              ...m,
                              title: m.question || m.groupItemTitle || m.title,
                              slug: m.market_slug || m.slug,
                              clob_token_ids: m.token_ids || m.clob_token_ids,
                              outcomes: m.outcomes?.map((o: any) => ({ name: o.name, price: o.price })),
                            });
                          }}
                          className="px-3 py-1 rounded-lg text-xs font-semibold bg-white/10 text-gray-300 hover:bg-white/20 transition-colors"
                        >
                          No {(mNoPrice * 100).toFixed(0)}¢
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cross-platform & Arbitrage */}
      <div className="glass card-shadow rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-white">{t.marketDetail.crossPlatform}</h3>
          <div className="text-xs text-gray-400 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            {t.marketDetail.live}
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-white/10">
                  <th className="text-left py-2">{t.common.platform}</th>
                  <th className="text-right py-2 text-emerald-400">{t.common.yes}</th>
                  <th className="text-right py-2 text-rose-400">{t.common.no}</th>
                  <th className="text-right py-2">{t.marketDetail.spread}</th>
                </tr>
              </thead>
              <tbody>
                {crossPlatformData.map((p, i) => (
                  <tr
                    key={p.platform}
                    className={`border-b border-white/5 ${i === 0 ? (isPlatform C ? 'bg-emerald-500/10' : 'bg-violet-500/10') : ''}`}
                  >
                    <td className="py-2 font-medium text-white">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full bg-${p.color}-500 text-white text-xs font-bold flex items-center justify-center`}>
                          {p.logo}
                        </span>
                        {p.platform}
                      </div>
                    </td>
                    <td className="py-2 text-right font-bold text-emerald-400">{p.yesPrice.toFixed(2)}¢</td>
                    <td className="py-2 text-right text-rose-400">{p.noPrice.toFixed(2)}¢</td>
                    <td className="py-2 text-right">
                      {p.spread ? (
                        <span className="text-amber-400 font-bold">{p.spread.toFixed(2)}%</span>
                      ) : (
                        <span className="text-gray-500">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lg:col-span-5 space-y-3 text-sm">
            {/* 动态计算套利策略 */}
            {(() => {
              // 找到价格最低和最高的平台
              const platforms = crossPlatformData.filter(p => p.yesPrice > 0);
              if (platforms.length < 2) {
                return (
                  <div className="p-3 rounded-xl border border-white/10 bg-white/5 text-center text-gray-400">
                    {t.marketDetail.noArbitrageOpportunity}
                  </div>
                );
              }

              const sorted = [...platforms].sort((a, b) => a.yesPrice - b.yesPrice);
              const lowest = sorted[0];
              const highest = sorted[sorted.length - 1];
              const spread = highest.yesPrice - lowest.yesPrice;
              const profitPct = ((spread / lowest.yesPrice) * 100).toFixed(1);

              // 计算对冲成本：买入 Yes（最低价） + 买入 No（最低价）
              const lowestNoPrice = Math.min(...platforms.map(p => p.noPrice).filter(p => p > 0));
              const hedgeCost = lowest.yesPrice + lowestNoPrice;

              return (
                <>
                  {/* 策略1：跨平台套利 */}
                  <div className={`p-3 rounded-xl border-2 ${spread >= 1 ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-white/10 bg-white/5'}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`font-semibold ${spread >= 1 ? 'text-emerald-400' : 'text-gray-300'}`}>
                        {t.marketDetail.strategy} 1 - {t.marketDetail.crossPlatformStrategy}
                      </span>
                      {spread >= 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-xs">{t.marketDetail.recommended}</span>
                      )}
                    </div>
                    <div className="text-xs text-gray-400">
                      {lowest.platform} {t.marketDetail.buy} Yes {lowest.yesPrice.toFixed(1)}¢ → {highest.platform} {t.marketDetail.sell} Yes {highest.yesPrice.toFixed(1)}¢
                    </div>
                    <div className={`text-xs font-semibold mt-1 ${spread >= 1 ? 'text-emerald-400' : 'text-gray-500'}`}>
                      {t.marketDetail.profit} {spread >= 0 ? '+' : ''}{profitPct}% ({spread.toFixed(1)}¢)
                    </div>
                  </div>

                  {/* 策略2：对冲策略 */}
                  <div className="p-3 rounded-xl border border-white/10 bg-white/5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-gray-300">{t.marketDetail.strategy} 2 - {t.marketDetail.hedgeStrategy}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-gray-300 text-xs">{t.marketDetail.alternative}</span>
                    </div>
                    <div className="text-xs text-gray-400">
                      {t.marketDetail.buy} Yes ({lowest.yesPrice.toFixed(1)}¢) + {t.marketDetail.buy} No ({lowestNoPrice.toFixed(1)}¢) = {hedgeCost.toFixed(1)}¢
                    </div>
                    <div className={`text-xs font-semibold mt-1 ${hedgeCost < 100 ? 'text-emerald-400' : hedgeCost > 100 ? 'text-rose-400' : 'text-gray-500'}`}>
                      {hedgeCost < 100 ? `${t.marketDetail.profit} +${(100 - hedgeCost).toFixed(1)}¢` : hedgeCost > 100 ? `Cost ${(hedgeCost - 100).toFixed(1)}¢` : 'Break Even'}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Charts */}
        <div className="lg:col-span-7 space-y-4">
          {/* Price Chart */}
          <PriceChart
            priceHistory={priceHistory}
            timeframe={priceTimeframe}
            onTimeframeChange={(tf) => setPriceTimeframe(tf as '1H' | '6H' | '1D' | '1W' | '1M' | 'ALL')}
            multiSeries={isPlatform E && multiSeriesPriceHistory.length > 1 ? multiSeriesPriceHistory : undefined}
          />

          {/* Cross-Platform Price Comparison Chart */}
          {hasPriceHistory && crossPlatformData.length > 1 && (
            <div className="glass card-shadow rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-white">{t.marketDetail.spreadHistory || 'Spread History'}</h3>
                <div className="flex items-center gap-2 text-xs text-gray-300">
                  {crossPlatformData.map((p, i) => (
                    <span key={i} className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded" style={{ backgroundColor: p.color }}></span>
                      {p.platform}
                    </span>
                  ))}
                </div>
              </div>
              <div className="h-72">
                <Line
                  data={{
                    labels: priceHistory.map(p => {
                      const date = new Date(p.timestamp * 1000);
                      return priceTimeframe === '1D'
                        ? date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                        : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                    }),
                    datasets: [
                      // Platform A price line (from history)
                      {
                        label: 'Platform A',
                        data: priceHistory.map(p => p.price * 100),
                        borderColor: '#8b5cf6',
                        backgroundColor: 'rgba(139, 92, 246, 0.1)',
                        fill: false,
                        tension: 0.35,
                        pointRadius: 0,
                        borderWidth: 2,
                      },
                      // Other platforms as horizontal reference lines
                      ...crossPlatformData.slice(1).filter(p => p.yesPrice > 0).map((platform) => ({
                        label: platform.platform,
                        data: priceHistory.map(() => platform.yesPrice * 100),
                        borderColor: platform.color,
                        backgroundColor: 'transparent',
                        fill: false,
                        tension: 0,
                        pointRadius: 0,
                        borderWidth: 2,
                        borderDash: [5, 5],
                      })),
                      // Spread area (between Poly and best other platform)
                      ...(() => {
                        const otherPlatforms = crossPlatformData.slice(1).filter(p => p.yesPrice > 0);
                        if (otherPlatforms.length === 0) return [];
                        const bestOther = otherPlatforms.reduce((best, p) =>
                          Math.abs(p.yesPrice - 0.5) < Math.abs(best.yesPrice - 0.5) ? p : best
                        , otherPlatforms[0]);
                        return [{
                          label: 'Spread',
                          data: priceHistory.map(p => Math.abs(p.price * 100 - bestOther.yesPrice * 100)),
                          borderColor: 'rgba(251, 146, 60, 0.5)',
                          backgroundColor: 'rgba(251, 146, 60, 0.15)',
                          fill: true,
                          tension: 0.35,
                          pointRadius: 0,
                          borderWidth: 1,
                        }];
                      })(),
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        display: true,
                        position: 'top' as const,
                        labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true },
                      },
                      tooltip: {
                        callbacks: {
                          label: (context: any) => {
                            if (context.dataset.label === 'Spread') {
                              return `Spread: ${context.parsed.y.toFixed(1)}%`;
                            }
                            return `${context.dataset.label}: ${context.parsed.y.toFixed(1)}%`;
                          }
                        }
                      }
                    },
                    scales: {
                      x: { grid: { display: false }, ticks: { maxTicksLimit: 6, font: { size: 10 }, color: 'rgba(255,255,255,0.5)' } },
                      y: {
                        min: 0,
                        max: 100,
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        ticks: { callback: (v: any) => `${v}%`, font: { size: 10 }, color: 'rgba(255,255,255,0.5)' },
                      },
                    },
                  }}
                />
              </div>
              <div className="mt-3 text-xs text-gray-400 text-center">
                {t.marketDetail.spreadHistoryNote || 'Platform A price history vs other platforms current price. Dashed lines show current prices on other platforms.'}
              </div>
            </div>
          )}

          {/* Volume Summary - Real data from trades */}
          <div className="glass card-shadow rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">{t.common.volume}</h3>
            </div>

            {/* Platform C: Show both series-level and contract-level data */}
            {isPlatform C && selectedPlatform CMarket && (
              <>
                {/* Contract-level data */}
                <div className="mb-3">
                  <div className="text-xs text-gray-400 mb-2 font-medium">📍 {t.marketDetail.currentContract}</div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-emerald-500/10 text-center border border-emerald-500/30">
                      <div className="text-2xl font-bold text-emerald-400">
                        {selectedPlatform CMarket.volume ? formatVolume(selectedPlatform CMarket.volume) : '-'}
                      </div>
                      <div className="text-xs text-emerald-400">{t.marketDetail.contractVolume}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-500/10 text-center border border-emerald-500/30">
                      <div className="text-2xl font-bold text-emerald-400">
                        {selectedPlatform CMarket.open_interest ? selectedPlatform CMarket.open_interest.toLocaleString() : '-'}
                      </div>
                      <div className="text-xs text-emerald-400">{t.marketDetail.openInterestLabel}</div>
                    </div>
                  </div>
                </div>
                {/* Series-level data */}
                <div>
                  <div className="text-xs text-gray-400 mb-2 font-medium">📊 {t.marketDetail.seriesTotal}</div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-xl font-bold text-white">
                        {platform_cMarket?.volume_24h ? formatVolume(platform_cMarket.volume_24h) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.volume24h}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-xl font-bold text-white">
                        {platform_cMarket?.total_volume ? formatVolume(platform_cMarket.total_volume) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.seriesTotalVolume}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-xl font-bold text-white">
                        {platform_cMarket?.liquidity ? formatVolume(platform_cMarket.liquidity) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.liquidity}</div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Platform A multi-choice market: Two-level layout like Platform C */}
            {!isPlatform C && !isPlatform B && selectedPolyMarket && market?.markets && market.markets.length > 1 && (
              <>
                {/* Resolved market warning */}
                {selectedPolyMarket.closed && (
                  <div className="mb-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <div className="flex items-center gap-2 text-amber-400">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <div>
                        <div className="font-semibold text-sm">{t.marketDetail.marketSettled}</div>
                        <div className="text-xs text-amber-400/80">{t.marketDetail.settledAsNo}</div>
                      </div>
                    </div>
                  </div>
                )}
                {/* Contract-level data */}
                <div className="mb-3">
                  <div className="text-xs text-gray-400 mb-2 font-medium">📍 {t.marketDetail.currentContract}</div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className={`p-3 rounded-lg text-center border ${selectedPolyMarket.closed ? 'bg-white/5 border-white/10' : 'bg-violet-500/10 border-violet-500/30'}`}>
                      <div className={`text-2xl font-bold ${selectedPolyMarket.closed ? 'text-gray-400' : 'text-violet-400'}`}>
                        {selectedPolyMarket.volume ? formatVolume(selectedPolyMarket.volume) : '-'}
                      </div>
                      <div className={`text-xs ${selectedPolyMarket.closed ? 'text-gray-400' : 'text-violet-400'}`}>{t.marketDetail.contractVolume}</div>
                    </div>
                    <div className={`p-3 rounded-lg text-center border ${selectedPolyMarket.closed ? 'bg-white/5 border-white/10' : 'bg-violet-500/10 border-violet-500/30'}`}>
                      <div className={`text-2xl font-bold ${selectedPolyMarket.closed ? 'text-gray-400' : 'text-violet-400'}`}>
                        {selectedPolyMarket.closed ? 'Settled' : `${Math.round((selectedPolyMarket.last_price || 0) * 100)}¢`}
                      </div>
                      <div className={`text-xs ${selectedPolyMarket.closed ? 'text-gray-400' : 'text-violet-400'}`}>{selectedPolyMarket.closed ? t.marketDetail.finalResult + ': No' : t.marketDetail.currentPriceLabel}</div>
                    </div>
                  </div>
                </div>
                {/* Event-level data */}
                <div>
                  <div className="text-xs text-gray-400 mb-2 font-medium">📊 {t.marketDetail.eventTotal}</div>
                  <div className="grid grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-lg font-bold text-white">
                        {market?.volume_24h ? formatVolume(market.volume_24h) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.volume24h}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-lg font-bold text-white">
                        {market?.total_volume ? formatVolume(market.total_volume) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.totalVolume}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-lg font-bold text-white">
                        {market?.volume_1w ? formatVolume(market.volume_1w) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.volume7d}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-lg font-bold text-white">
                        {market?.liquidity ? formatVolume(market.liquidity) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.liquidity}</div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Platform B multi-choice market: Two-level layout */}
            {isPlatform B && selectedPlatform BMarket && platform_bMarket?.markets && platform_bMarket.markets.length > 1 && (
              <>
                {/* Contract-level data */}
                <div className="mb-3">
                  <div className="text-xs text-gray-400 mb-2 font-medium">📍 {t.marketDetail.currentContract}</div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-orange-500/10 text-center border border-orange-500/30">
                      <div className="text-2xl font-bold text-orange-400">
                        {selectedPlatform BMarket.volume ? formatVolume(selectedPlatform BMarket.volume) : '-'}
                      </div>
                      <div className="text-xs text-orange-400">{t.marketDetail.contractVolume}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-orange-500/10 text-center border border-orange-500/30">
                      <div className="text-2xl font-bold text-orange-400">
                        {Math.round((selectedPlatform BMarket.last_price || 0) * 100)}¢
                      </div>
                      <div className="text-xs text-orange-400">{t.marketDetail.currentPriceLabel}</div>
                    </div>
                  </div>
                </div>
                {/* Market-level data */}
                <div>
                  <div className="text-xs text-gray-400 mb-2 font-medium">📊 {t.marketDetail.marketTotal}</div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-lg font-bold text-white">
                        {platform_bMarket?.volume_24h ? formatVolume(platform_bMarket.volume_24h) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.volume24h}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                      <div className="text-lg font-bold text-white">
                        {platform_bMarket?.total_volume ? formatVolume(platform_bMarket.total_volume) : '-'}
                      </div>
                      <div className="text-xs text-gray-400">{t.marketDetail.totalVolume}</div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Non-Platform C single market or Platform B single outcome: Original layout */}
            {!isPlatform C && !isPlatform B && (!selectedPolyMarket || !market?.markets || market.markets.length <= 1) && (
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-white/5 text-center">
                  <div className="text-2xl font-bold text-white">
                    {displayMarket.volume_24h ? formatVolume(displayMarket.volume_24h) : '-'}
                  </div>
                  <div className="text-xs text-gray-400">{t.marketDetail.volume24h || '24h Volume'}</div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 text-center">
                  <div className="text-2xl font-bold text-white">
                    {displayMarket.total_volume ? formatVolume(displayMarket.total_volume) : '-'}
                  </div>
                  <div className="text-xs text-gray-400">{t.marketDetail.totalVolume}</div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 text-center">
                  <div className="text-2xl font-bold text-white">
                    {market?.volume_1w ? formatVolume(market.volume_1w) : '-'}
                  </div>
                  <div className="text-xs text-gray-400">{t.marketDetail.volume1w || '1W Volume'}</div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 text-center">
                  <div className="text-2xl font-bold text-white">
                    {displayMarket.liquidity ? formatVolume(displayMarket.liquidity) : '-'}
                  </div>
                  <div className="text-xs text-gray-400">{t.marketDetail.liquidity || 'Liquidity'}</div>
                </div>
              </div>
            )}

            {/* Platform B single outcome market */}
            {isPlatform B && (!platform_bMarket?.markets || platform_bMarket.markets.length <= 1) && (
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-white/5 text-center">
                  <div className="text-2xl font-bold text-white">
                    {displayMarket.volume_24h ? formatVolume(displayMarket.volume_24h) : '-'}
                  </div>
                  <div className="text-xs text-gray-400">{t.marketDetail.volume24h || '24h Volume'}</div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 text-center">
                  <div className="text-2xl font-bold text-white">
                    {displayMarket.total_volume ? formatVolume(displayMarket.total_volume) : '-'}
                  </div>
                  <div className="text-xs text-gray-400">{t.marketDetail.totalVolume}</div>
                </div>
              </div>
            )}
          </div>

          {/* Volume Flow Chart - Bento Mesh Style */}
          {filteredLiveTrades.length > 0 ? (
            <VolumeFlowChart trades={filteredLiveTrades} />
          ) : (
            <div className="glass card-shadow rounded-2xl p-5">
              <h3 className="font-semibold text-white mb-3">Trade Flow</h3>
              <div className="h-48 flex items-center justify-center text-gray-400">
                {t.marketDetail.waitingForTrades}
              </div>
            </div>
          )}

        </div>

        {/* Right: Order Book & Trades */}
        <div className="lg:col-span-5 space-y-4">
          {/* Order Book */}
          <div className="glass card-shadow rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">{t.marketDetail.orderbookTitle}</h3>
              <div className="flex gap-2 text-xs">
                {(['Yes', 'No'] as const).map(side => (
                  <button
                    key={side}
                    onClick={() => setOrderbookSide(side)}
                    className={`px-2 py-1 rounded ${
                      orderbookSide === side
                        ? side === 'Yes'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/20 text-rose-400'
                        : 'bg-white/10 text-gray-400'
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto scrollbar-thin text-xs space-y-2">
              {/* Real orderbook data */}
              {(() => {
                // Find the correct orderbook by matching token_id with outcome
                // For Platform A: outcomes[0] is usually Yes, outcomes[1] is No
                // But we need to match by token_id to be sure
                const currentMarket = selectedPolyMarket || market;
                const outcomes = currentMarket?.outcomes || [];

                // Find Yes and No outcomes
                const yesOutcome = outcomes.find((o: any) =>
                  o.name?.toLowerCase() === 'yes' || o.name?.toLowerCase().includes('yes')
                ) || outcomes[0];
                const noOutcome = outcomes.find((o: any) =>
                  o.name?.toLowerCase() === 'no' || o.name?.toLowerCase().includes('no')
                ) || outcomes[1];

                // Find orderbook by token_id
                const targetTokenId = orderbookSide === 'Yes' ? yesOutcome?.token_id : noOutcome?.token_id;
                let selectedOrderbook = orderbook.find(ob => ob.token_id === targetTokenId);

                // Fallback to index-based selection if token_id matching fails
                if (!selectedOrderbook && orderbook.length > 0) {
                  selectedOrderbook = orderbook[orderbookSide === 'Yes' ? 0 : 1] || orderbook[0];
                }

                if (!selectedOrderbook) {
                  return <div className="text-center text-gray-400 py-4">{t.marketDetail.noOrderbookData}</div>;
                }

                // Check if this is an AMM-based market
                if (selectedOrderbook.pricing_type === 'amm') {
                  // Get price from market outcomes (more accurate than orderbook's last_price)
                  const yesOutcome = platform_bMarket?.outcomes?.find(o => o.name === 'YES' || o.name === 'Yes');
                  const noOutcome = platform_bMarket?.outcomes?.find(o => o.name === 'NO' || o.name === 'No');
                  const currentPrice = orderbookSide === 'Yes'
                    ? (yesOutcome?.price || selectedOrderbook.last_price || 0)
                    : (noOutcome?.price || (1 - (selectedOrderbook.last_price || 0)));
                  return (
                    <div className="text-center py-6">
                      <div className="flex items-center justify-center gap-2 mb-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                          <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                          </svg>
                        </div>
                        <span className="font-semibold text-gray-300">{t.marketDetail.ammPricing}</span>
                      </div>
                      <p className="text-gray-400 text-xs mb-4">{t.marketDetail.ammPricingDesc}</p>
                      <div className="bg-white/5 rounded-lg p-3">
                        <div className="text-gray-400 text-xs mb-1">{t.marketDetail.currentPrice}</div>
                        <div className={`text-2xl font-bold ${orderbookSide === 'Yes' ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {((currentPrice || 0) * 100).toFixed(1)}¢
                        </div>
                      </div>
                    </div>
                  );
                }

                const { bids, asks } = selectedOrderbook;

                // Check if orderbook is empty
                if (bids.length === 0 && asks.length === 0) {
                  return <div className="text-center text-gray-400 py-4">{t.marketDetail.noOrderbookData}</div>;
                }

                // Show asks (sells) first, then bids (buys)
                return (
                  <>
                    <div className="flex justify-between text-gray-400 pb-1 border-b border-white/10">
                      <span>{t.marketDetail.price}</span>
                      <span>{t.marketDetail.size}</span>
                    </div>
                    {asks.slice(0, 5).reverse().map((ask, i) => (
                      <div key={`ask-${i}`} className="flex justify-between text-gray-300">
                        <span className="text-rose-400 font-semibold">{(ask.price * 100).toFixed(1)}¢</span>
                        <span>{ask.size.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                      </div>
                    ))}
                    <div className="border-t border-white/10 my-1"></div>
                    {bids.slice(0, 5).map((bid, i) => (
                      <div key={`bid-${i}`} className={`flex justify-between text-gray-300 ${i === 0 ? 'bg-emerald-500/10 px-2 py-1 rounded' : ''}`}>
                        <span className="text-emerald-400 font-semibold">{(bid.price * 100).toFixed(1)}¢</span>
                        <span>{bid.size.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                      </div>
                    ))}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Recent Trades - Real Data from Live Stream */}
          <div className="glass card-shadow rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">{t.marketDetail.recentLargeTrades}</h3>
              <span className="text-xs text-gray-400">{t.marketDetail.live}</span>
            </div>
            <div className="space-y-2 text-xs max-h-32 overflow-y-auto scrollbar-thin">
              {filteredLiveTrades.length > 0 ? (
                filteredLiveTrades.slice(0, 6).map((t, i) => (
                  <div key={i} className="flex justify-between">
                    <span className={`px-2 py-1 rounded ${t.outcome === 'Yes' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                      {t.price}¢ {t.outcome}
                    </span>
                    <span className="font-semibold text-white">${t.amount.toLocaleString()}</span>
                  </div>
                ))
              ) : (
                <div className="text-center text-gray-400 py-2">{t.marketDetail.waitingForTrades}</div>
              )}
            </div>
          </div>

          {/* Live Trade Stream - Fixed height container, allows +1 trade item expansion */}
          <div className="glass card-shadow rounded-2xl p-5 overflow-hidden" style={{ minHeight: '540px', maxHeight: '584px' }}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-white">{t.marketDetail.liveTradeStream}</h3>
                <span className={`px-2 py-0.5 rounded-full text-[11px] flex items-center gap-1 ${
                  sseConnected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${sseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {sseConnected ? t.marketDetail.live : 'Connecting...'}
                </span>
                {sseSubscribers > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-[10px]">
                    {sseSubscribers} viewers
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {/* Countdown timer with circular progress */}
                <div className="flex items-center gap-1.5 text-xs text-gray-400">
                  <div className="relative w-5 h-5">
                    <svg className="w-5 h-5 -rotate-90" viewBox="0 0 20 20">
                      <circle cx="10" cy="10" r="8" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
                      <circle
                        cx="10" cy="10" r="8" fill="none" stroke="#10b981" strokeWidth="2"
                        strokeDasharray={`${(tradesCountdown / TRADES_REFRESH_INTERVAL) * 50.27} 50.27`}
                        strokeLinecap="round"
                        className="transition-all duration-1000"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[9px] font-medium text-gray-300">
                      {tradesCountdown}
                    </span>
                  </div>
                </div>
                {/* Manual refresh button */}
                <button
                  onClick={handleManualRefreshTrades}
                  disabled={isRefreshingTrades}
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-50"
                  title="Refresh now"
                >
                  <svg
                    className={`w-4 h-4 text-gray-400 ${isRefreshingTrades ? 'animate-spin' : ''}`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                </button>
                <select
                  value={tradeFilter}
                  onChange={(e) => setTradeFilter(e.target.value as any)}
                  className="text-xs px-2 py-1 rounded border border-white/10 bg-white/5 text-gray-300"
                >
                  <option value="all">{t.marketDetail.tradeFilter.all}</option>
                  <option value="buy">{t.marketDetail.tradeFilter.buyOnly}</option>
                  <option value="sell">{t.marketDetail.tradeFilter.sellOnly}</option>
                  <option value="whale">{t.marketDetail.tradeFilter.whale}</option>
                </select>
                {/* Platform B sub-market filter dropdown */}
                {isPlatform B && platform_bMarket?.markets && platform_bMarket.markets.length > 1 && (
                  <select
                    value={platform_bSubMarketFilter}
                    onChange={(e) => setPlatform BSubMarketFilter(e.target.value)}
                    className="text-xs px-2 py-1 rounded border border-white/10 bg-white/5 text-gray-300 max-w-[120px]"
                    title="Filter by sub-market"
                  >
                    <option value="all">All Markets</option>
                    {platform_bMarket.markets.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name.length > 15 ? m.name.slice(0, 15) + '...' : m.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Buy/Sell Pressure - 动态计算 */}
            {(() => {
              const buyTrades = filteredLiveTrades.filter(t => t.type === 'buy');
              const sellTrades = filteredLiveTrades.filter(t => t.type === 'sell');
              const buyVolume = buyTrades.reduce((sum, t) => sum + (t.amount || 0), 0);
              const sellVolume = sellTrades.reduce((sum, t) => sum + (t.amount || 0), 0);
              const totalVolume = buyVolume + sellVolume;
              const buyPercent = totalVolume > 0 ? Math.round((buyVolume / totalVolume) * 100) : 50;
              const sellPercent = 100 - buyPercent;
              const isBuyDominant = buyPercent >= 50;

              const formatPressureVolume = (vol: number) => {
                if (vol >= 1000000) return `$${(vol / 1000000).toFixed(1)}M`;
                if (vol >= 1000) return `$${(vol / 1000).toFixed(1)}K`;
                return `$${vol.toFixed(0)}`;
              };

              return (
                <div className="mb-3 p-3 rounded-xl bg-white/5 text-xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-gray-400">{t.marketDetail.buySellPressure}</span>
                    <span className={`font-semibold ${isBuyDominant ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {isBuyDominant ? t.marketDetail.buyDominant : t.marketDetail.sellDominant || 'Sell'} {isBuyDominant ? buyPercent : sellPercent}%
                    </span>
                  </div>
                  <div className="h-2.5 bg-white/10 rounded-full overflow-hidden flex">
                    <div
                      className="bg-gradient-to-r from-emerald-400 to-emerald-500 h-full transition-all duration-500"
                      style={{ width: `${buyPercent}%` }}
                    ></div>
                    <div
                      className="bg-gradient-to-r from-rose-400 to-rose-500 h-full transition-all duration-500"
                      style={{ width: `${sellPercent}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[11px] mt-1.5">
                    <span className="text-emerald-400">{t.marketDetail.buy} {formatPressureVolume(buyVolume)}</span>
                    <span className="text-rose-400">{t.marketDetail.sell} {formatPressureVolume(sellVolume)}</span>
                  </div>
                </div>
              );
            })()}

            {/* Trade Stream - flexible height scrollable area, allows +1 trade item */}
            {/* Key forces React to re-create entire list when filter changes */}
            <div
              key={`trade-stream-${isPlatform B ? platform_bSubMarketFilter : 'default'}-${filteredLiveTrades.length}`}
              ref={tradeStreamRef}
              className="space-y-2 overflow-y-auto scrollbar-thin text-sm"
              style={{ minHeight: '380px', maxHeight: '424px' }}
            >
              {filteredLiveTrades
                .filter(trade => {
                  if (tradeFilter === 'all') return true;
                  if (tradeFilter === 'buy') return trade.type === 'buy';
                  if (tradeFilter === 'sell') return trade.type === 'sell';
                  // Whale: use whale flag OR amount >= 100 (Platform B amounts may be smaller)
                  if (tradeFilter === 'whale') return trade.whale || trade.amount >= 100;
                  return true;
                })
                .map((trade, i) => {
                const isBuy = trade.type === 'buy';
                const bgClass = trade.whale
                  ? 'bg-amber-500/10 border-amber-500'
                  : isBuy
                  ? 'bg-emerald-500/10 border-emerald-500'
                  : 'bg-rose-500/10 border-rose-500';
                const textClass = trade.whale
                  ? 'text-amber-400'
                  : isBuy
                  ? 'text-emerald-400'
                  : 'text-rose-400';
                const icon = trade.whale ? '🐳' : isBuy ? '🟢' : '🔴';

                return (
                  <div
                    key={trade.id || i}
                    className={`flex items-center justify-between p-2 rounded-lg border-l-2 ${bgClass}`}
                    style={{ animation: i === 0 ? 'slideIn 0.3s ease-out' : undefined }}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`${textClass} text-lg`}>{icon}</span>
                      <div>
                        <div className="text-xs font-semibold text-white">
                          {isBuy ? t.marketDetail.buy : t.marketDetail.sell} {trade.outcome} @ {trade.price}¢
                        </div>
                        <div className="text-[11px] text-gray-400">{trade.wallet}</div>
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <div className={`font-bold ${textClass}`}>
                        ${trade.amount.toLocaleString()}
                      </div>
                      <div className="text-gray-400">
                        {formatTimeAgo(trade.timestamp / 1000)}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredLiveTrades.filter(trade => {
                if (tradeFilter === 'all') return true;
                if (tradeFilter === 'buy') return trade.type === 'buy';
                if (tradeFilter === 'sell') return trade.type === 'sell';
                // Whale: use whale flag OR amount >= 100 (Platform B amounts may be smaller)
                if (tradeFilter === 'whale') return trade.whale || trade.amount >= 100;
                return true;
              }).length === 0 && (
                <div className="text-center text-gray-400 py-4">
                  {t.marketDetail.waitingForTrades}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Holders Section */}
      {(holders.yes.length > 0 || holders.no.length > 0) && (
        <div className="glass card-shadow rounded-2xl p-5">
          <h3 className="font-semibold text-white mb-4">{t.marketDetail.holders}</h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Yes Holders */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="px-2 py-1 bg-emerald-500/20 text-emerald-400 text-xs font-semibold rounded">{t.common.yes}</span>
                <span className="text-xs text-gray-400">{holders.yes.length} {t.marketDetail.holders}</span>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
                {holders.yes.slice(0, 10).map((holder, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-white/5 rounded-lg">
                    <div className="flex items-center gap-2">
                      {holder.profile_image ? (
                        <img src={holder.profile_image} alt="" className="w-6 h-6 rounded-full" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center text-xs font-bold text-emerald-400">
                          {(holder.name || 'A')[0].toUpperCase()}
                        </div>
                      )}
                      <span className="text-sm font-medium text-gray-200 truncate max-w-[120px]" title={holder.name}>
                        {holder.name || `${holder.wallet.slice(0, 6)}...`}
                        {holder.verified && <span className="text-blue-400 ml-1">✓</span>}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-emerald-400">
                      {holder.shares >= 1000000
                        ? `${(holder.shares / 1000000).toFixed(1)}M`
                        : holder.shares >= 1000
                        ? `${(holder.shares / 1000).toFixed(1)}K`
                        : holder.shares.toFixed(0)} shares
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* No Holders */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="px-2 py-1 bg-rose-500/20 text-rose-400 text-xs font-semibold rounded">{t.common.no}</span>
                <span className="text-xs text-gray-400">{holders.no.length} {t.marketDetail.holders}</span>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
                {holders.no.slice(0, 10).map((holder, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-white/5 rounded-lg">
                    <div className="flex items-center gap-2">
                      {holder.profile_image ? (
                        <img src={holder.profile_image} alt="" className="w-6 h-6 rounded-full" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-rose-500/20 flex items-center justify-center text-xs font-bold text-rose-400">
                          {(holder.name || 'A')[0].toUpperCase()}
                        </div>
                      )}
                      <span className="text-sm font-medium text-gray-200 truncate max-w-[120px]" title={holder.name}>
                        {holder.name || `${holder.wallet.slice(0, 6)}...`}
                        {holder.verified && <span className="text-blue-400 ml-1">✓</span>}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-rose-400">
                      {holder.shares >= 1000000
                        ? `${(holder.shares / 1000000).toFixed(1)}M`
                        : holder.shares >= 1000
                        ? `${(holder.shares / 1000).toFixed(1)}K`
                        : holder.shares.toFixed(0)} shares
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Comments Section */}
      <div className="glass card-shadow rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-white flex items-center gap-2">
            <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            评论 {commentsTotal > 0 && <span className="text-xs text-gray-400">({commentsTotal})</span>}
          </h3>
          <button
            onClick={fetchComments}
            className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"
            disabled={commentsLoading}
          >
            <svg className={`w-4 h-4 ${commentsLoading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            刷新
          </button>
        </div>

        {commentsLoading && comments.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-violet-500"></div>
          </div>
        ) : comments.length === 0 ? (
          <div className="text-center py-8 text-gray-400 text-sm">
            暂无评论
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto scrollbar-thin pr-1">
            {comments.map((comment) => (
              <div key={comment.id} className="p-3 bg-white/5 rounded-xl hover:bg-white/10 transition">
                <div className="flex items-start gap-3">
                  {comment.user_avatar ? (
                    <img
                      src={comment.user_avatar}
                      alt={comment.user_name}
                      className="w-10 h-10 rounded-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-400 to-indigo-500 flex items-center justify-center text-white font-semibold text-sm">
                      {comment.user_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-white">{comment.user_name}</span>
                      {comment.position && (
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          comment.position.includes('YES') ? 'bg-emerald-500/20 text-emerald-400' :
                          comment.position.includes('NO') ? 'bg-rose-500/20 text-rose-400' :
                          'bg-violet-500/20 text-violet-400'
                        }`}>
                          {comment.position}
                        </span>
                      )}
                      <span className="text-xs text-gray-400">{formatTimeAgo(comment.created_at)}</span>
                    </div>
                    <p className="text-sm text-gray-300 mt-1 whitespace-pre-wrap break-words">{comment.content}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                      {comment.likes_count > 0 && (
                        <span className="flex items-center gap-1">
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                          </svg>
                          {comment.likes_count}
                        </span>
                      )}
                      {comment.replies_count > 0 && (
                        <span className="flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                          </svg>
                          {comment.replies_count}
                        </span>
                      )}
                      {comment.user_wallet && (
                        <span className="text-gray-500 truncate max-w-[100px]" title={comment.user_wallet}>
                          {comment.user_wallet.slice(0, 6)}...{comment.user_wallet.slice(-4)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Load More Button */}
            {hasMoreComments && (
              <div className="flex justify-center pt-3">
                <button
                  onClick={loadMoreComments}
                  disabled={commentsLoading}
                  className="px-4 py-2 text-sm font-medium text-violet-400 hover:text-violet-300 hover:bg-violet-500/10 rounded-lg transition flex items-center gap-2 disabled:opacity-50"
                >
                  {commentsLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-violet-500"></div>
                      加载中...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                      加载更多评论
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Arbitrage Score - Only show when there's cross-platform data */}
      {crossPlatformData.length > 1 && (
        <div className="glass card-shadow rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-400 mb-1">{t.compare.arbitrageScore}</div>
              {(() => {
                const maxSpread = Math.max(...crossPlatformData.map(p => p.spread || 0));
                const score = Math.min(100, Math.round(maxSpread * 25));
                return (
                  <div className="flex items-center gap-4">
                    <div className={`text-3xl font-bold ${score > 50 ? 'text-amber-400' : score > 20 ? 'text-blue-400' : 'text-gray-400'}`}>
                      {score}
                    </div>
                    <div className={`text-sm ${score > 50 ? 'text-amber-400' : 'text-gray-400'}`}>
                      Max Spread: {maxSpread.toFixed(1)}%
                    </div>
                  </div>
                );
              })()}
            </div>
            <div className="text-xs text-gray-400">
              {crossPlatformData.length} platforms compared
            </div>
          </div>
        </div>
      )}

      {/* Related Markets */}
      {relatedMarkets.length > 0 && (
        <div className="glass card-shadow rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-white">{t.marketDetail.relatedMarkets}</h3>
          </div>
          <div className="flex gap-3 overflow-x-auto scrollbar-thin pb-2">
            {relatedMarkets.map((m, i) => (
              <Link
                key={i}
                to={`/market/${m.platform.toLowerCase()}/${m.slug}`}
                className="min-w-[240px] p-3 rounded-xl border border-white/10 hover:border-violet-500/30 hover:bg-violet-500/10 transition cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-sm text-white truncate max-w-[160px]" title={m.title}>{m.title}</span>
                  <span className="text-emerald-400 font-bold text-sm">{m.price.toFixed(1)}%</span>
                </div>
                <div className="text-xs text-gray-400">
                  {formatVolume(m.volume)} volume {m.spread !== undefined && `· ${m.spread.toFixed(1)}% match`}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Custom Styles */}
      <style>{`
        .glass {
          background: rgba(255, 255, 255, 0.05);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.1);
        }
        .card-shadow {
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
        }
        .scrollbar-thin::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .scrollbar-thin::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 6px;
        }
        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.2);
          border-radius: 6px;
        }
        .scrollbar-thin::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.3);
        }
        @keyframes slideIn {
          from {
            transform: translateX(20px);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
      `}</style>

      {/* Sim Trade Modal - for all Platform A markets */}
      {!isPlatform C && !isPlatform B && market && (
        <ManualTradeModal
          open={tradeModalOpen}
          onOpenChange={setTradeModalOpen}
          market={{
            id: selectedPolyMarket?.id || market?.id || slug || '',
            platform: 'Platform A',
            title: selectedPolyMarket?.question || selectedPolyMarket?.title || displayMarket.title,
            description: displayMarket.description || '',
            category: '',
            image_url: selectedPolyMarket?.image_url || displayMarket.image_url || null,
            end_date: displayMarket.end_date || null,
            liquidity: displayMarket.liquidity || 0,
            volume_24h: displayMarket.volume_24h || 0,
            total_volume: selectedPolyMarket?.volume || displayMarket.total_volume || 0,
            token_id: null,
            outcomes: [
              { name: 'Yes', token_id: selectedPolyMarket?.clob_token_ids?.[0] || market?.clob_token_ids?.[0] || '', price: yesPrice },
              { name: 'No', token_id: selectedPolyMarket?.clob_token_ids?.[1] || market?.clob_token_ids?.[1] || '', price: noPrice },
            ],
            url: displayMarket.url,
            slug: selectedPolyMarket?.slug || market?.slug || '',
          } as Market}
          bestBid={bestBid ?? undefined}
          bestAsk={bestAsk ?? undefined}
          spread={spread ?? undefined}
        />
      )}
    </div>
  );
}
