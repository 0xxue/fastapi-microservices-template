import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createChart, ColorType, AreaSeries } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, LineData, Time } from 'lightweight-charts';
import { TrendingUp, TrendingDown, Clock, RefreshCw, ChevronLeft, ChevronRight, ExternalLink, Users, Activity } from 'lucide-react';
import { cryptoApi, marketApi, getPlatform AUrl } from '../api';
import type { CryptoMarketEvent, CryptoPastResult } from '../api';
import ManualTradeModal from '../components/ManualTradeModal';

// Crypto icons
const CRYPTO_ICONS: Record<string, string> = {
  BTC: 'https://cryptologos.cc/logos/bitcoin-btc-logo.png',
  ETH: 'https://cryptologos.cc/logos/ethereum-eth-logo.png',
  SOL: 'https://cryptologos.cc/logos/solana-sol-logo.png',
  XRP: 'https://cryptologos.cc/logos/xrp-xrp-logo.png',
};

const CRYPTO_NAMES: Record<string, string> = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  XRP: 'XRP',
};

// Trade item type
interface TradeItem {
  id: string;
  type: 'buy' | 'sell';
  outcome: string;
  price: number;
  amount: number;
  wallet: string;
  whale: boolean;
  timestamp: number;
}

// Holder item type
interface HolderInfo {
  wallet: string;
  name: string;
  shares: number;
  profile_image?: string;
  verified: boolean;
}

export default function CryptoMarketDetail() {
  const { symbol } = useParams<{ symbol: string }>();
  const navigate = useNavigate();

  // State
  const [events, setEvents] = useState<CryptoMarketEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<CryptoMarketEvent | null>(null);
  const [pastResults, setPastResults] = useState<CryptoPastResult[]>([]);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [openPrice, setOpenPrice] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<{ mins: number; secs: number }>({ mins: 0, secs: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Trades and Holders
  const [trades, setTrades] = useState<TradeItem[]>([]);
  const [holders, setHolders] = useState<{ up: HolderInfo[]; down: HolderInfo[] }>({ up: [], down: [] });
  const [tradesLoading, setTradesLoading] = useState(false);
  const [holdersLoading, setHoldersLoading] = useState(false);

  // Trade modal
  const [tradeModalOpen, setTradeModalOpen] = useState(false);

  // Refs
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tradesIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Chart refs
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Area'> | null>(null);
  const priceLineRef = useRef<ReturnType<ISeriesApi<'Area'>['createPriceLine']> | null>(null);

  const symbolUpper = symbol?.toUpperCase() || 'ETH';

  // Format helpers
  const formatTimeAgo = (ts: number) => {
    if (!ts || isNaN(ts) || ts <= 0) return '-';
    const seconds = Math.floor((Date.now() / 1000) - (ts / 1000));
    if (seconds < 0 || isNaN(seconds)) return '-';
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    return `${Math.floor(seconds / 86400)}d`;
  };

  // Load initial data
  useEffect(() => {
    const loadData = async () => {
      if (!symbol) return;

      setLoading(true);
      setError(null);

      try {
        // Load full data
        const data = await cryptoApi.getFullData(symbolUpper, 15, 10);

        if (data.events?.events) {
          setEvents(data.events.events);
          // Find and select LIVE event
          const liveEvent = data.events.events.find(e => e.status === 'LIVE');
          if (liveEvent) {
            setSelectedEvent(liveEvent);
          } else if (data.events.events.length > 0) {
            // Select first upcoming event
            const upcoming = data.events.events.find(e => e.status === 'UPCOMING');
            setSelectedEvent(upcoming || data.events.events[0]);
          }
        }

        if (data.past_results?.results) {
          setPastResults(data.past_results.results);
        }

        if (data.binance_price) {
          setCurrentPrice(data.binance_price.price);
        }

        setLoading(false);
      } catch (err) {
        console.error('Failed to load crypto data:', err);
        setError('Failed to load market data');
        setLoading(false);
      }
    };

    loadData();
  }, [symbol, symbolUpper]);

  // Load klines, price, trades and holders when selected event changes
  useEffect(() => {
    if (!selectedEvent || !symbolUpper) return;

    const loadPriceData = async () => {
      try {
        // Load open price from Platform A
        const priceData = await cryptoApi.getPrice(
          symbolUpper,
          selectedEvent.start_time,
          selectedEvent.end_date
        );
        setOpenPrice(priceData.open_price);
      } catch (err) {
        console.error('Failed to load price data:', err);
      }
    };

    const loadTrades = async () => {
      if (!selectedEvent.event_id || !selectedEvent.condition_id) return;

      setTradesLoading(true);
      try {
        const tradesRes = await marketApi.marketDetail.getTrades(
          selectedEvent.slug,
          selectedEvent.event_id,
          30,
          0,
          1,
          selectedEvent.condition_id,
          selectedEvent.slug
        );

        const formattedTrades: TradeItem[] = (tradesRes.trades || []).map((trade: any) => {
          let ts = trade.timestamp;
          if (typeof ts === 'string') {
            ts = new Date(ts).getTime();
          } else if (typeof ts === 'number') {
            ts = ts < 1e12 ? ts * 1000 : ts;
          }
          return {
            id: trade.trade_id || String(Date.now()),
            type: (trade.side?.toLowerCase() === 'buy' ? 'buy' : 'sell') as 'buy' | 'sell',
            outcome: trade.outcome || 'Up',
            price: Math.round(trade.price * 100),
            amount: trade.value || Math.round(trade.shares * trade.price * 100) / 100,
            wallet: trade.trader?.name || 'Anonymous',
            whale: (trade.value || 0) >= 500,
            timestamp: ts
          };
        });
        setTrades(formattedTrades);
      } catch (err) {
        console.error('Failed to load trades:', err);
      } finally {
        setTradesLoading(false);
      }
    };

    const loadHolders = async () => {
      if (!selectedEvent.condition_id) return;

      setHoldersLoading(true);
      try {
        const holdersRes = await marketApi.marketDetail.getHolders(
          selectedEvent.slug,
          selectedEvent.condition_id,
          20
        );

        setHolders({
          up: (holdersRes.yes?.holders || []).map((h: any) => ({
            wallet: h.wallet || '',
            name: h.name || 'Anonymous',
            shares: h.shares || 0,
            profile_image: h.profile_image,
            verified: h.verified || false
          })),
          down: (holdersRes.no?.holders || []).map((h: any) => ({
            wallet: h.wallet || '',
            name: h.name || 'Anonymous',
            shares: h.shares || 0,
            profile_image: h.profile_image,
            verified: h.verified || false
          }))
        });
      } catch (err) {
        console.error('Failed to load holders:', err);
      } finally {
        setHoldersLoading(false);
      }
    };

    loadPriceData();
    loadTrades();
    loadHolders();

    // Poll trades every 10 seconds
    tradesIntervalRef.current = setInterval(loadTrades, 10000);

    return () => {
      if (tradesIntervalRef.current) {
        clearInterval(tradesIntervalRef.current);
      }
    };
  }, [selectedEvent, symbolUpper]);

  // WebSocket ref
  const wsRef = useRef<WebSocket | null>(null);

  // Real-time price update via WebSocket (丝滑实时更新)
  useEffect(() => {
    if (!symbolUpper || !selectedEvent) return;

    const binanceSymbol = `${symbolUpper.toLowerCase()}usdt`;

    // 连接 Binance WebSocket - 使用 trade stream 获取每一笔交易
    const connectWebSocket = () => {
      const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${binanceSymbol}@trade`);

      ws.onopen = () => {
        console.log('Binance WebSocket connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const price = parseFloat(data.p); // 'p' 是交易价格

          if (price && !isNaN(price)) {
            setCurrentPrice(price);

            // 更新图表 - 使用交易时间戳
            if (seriesRef.current) {
              const tradeTime = Math.floor(data.T / 1000) as Time; // 'T' 是交易时间
              seriesRef.current.update({ time: tradeTime, value: price });
            }
          }
        } catch (err) {
          console.error('WebSocket message error:', err);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        console.log('WebSocket closed, reconnecting...');
        // 3秒后重连
        setTimeout(connectWebSocket, 3000);
      };

      wsRef.current = ws;
    };

    connectWebSocket();

    // 更新 open price line (只需要设置一次)
    if (seriesRef.current && openPrice && !priceLineRef.current) {
      priceLineRef.current = seriesRef.current.createPriceLine({
        price: openPrice,
        color: '#6b7280',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'Open',
      });
    }

    // 更新 Up/Down 赔率 (每5秒)
    const fetchOutcomes = async () => {
      try {
        const eventsData = await cryptoApi.getEvents(symbolUpper, 5, false);
        if (eventsData.events && eventsData.events.length > 0) {
          const updatedEvent = eventsData.events.find((e: CryptoMarketEvent) => e.id === selectedEvent.id);
          if (updatedEvent && updatedEvent.outcomes) {
            setSelectedEvent(prev => prev ? { ...prev, outcomes: updatedEvent.outcomes } : prev);
          }
          setEvents(eventsData.events);
        }
      } catch (err) {
        console.error('Failed to fetch outcomes:', err);
      }
    };

    fetchOutcomes();
    const outcomesInterval = setInterval(fetchOutcomes, 5000);

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      clearInterval(outcomesInterval);
    };
  }, [symbolUpper, selectedEvent?.id, openPrice]);

  // Countdown timer - 结束时自动切换到下一个市场
  useEffect(() => {
    if (!selectedEvent) return;

    const updateCountdown = async () => {
      const now = new Date().getTime();
      const endTime = new Date(selectedEvent.end_date).getTime();
      const diff = endTime - now;

      if (diff <= 0) {
        setCountdown({ mins: 0, secs: 0 });

        // 市场结束，自动获取并切换到下一个 LIVE 市场
        try {
          const eventsData = await cryptoApi.getEvents(symbolUpper, 10, false);
          if (eventsData.events && eventsData.events.length > 0) {
            // 找到新的 LIVE 市场
            const liveEvent = eventsData.events.find((e: CryptoMarketEvent) => e.status === 'LIVE');
            if (liveEvent) {
              setSelectedEvent(liveEvent);
              setEvents(eventsData.events);
              // 重新加载 open price
              try {
                const priceData = await cryptoApi.getPrice(symbolUpper, liveEvent.start_time, liveEvent.end_date);
                setOpenPrice(priceData.open_price);
              } catch (err) {
                console.error('Failed to load new open price:', err);
              }
            } else {
              // 没有 LIVE 市场，选择第一个 UPCOMING
              const upcomingEvent = eventsData.events.find((e: CryptoMarketEvent) => e.status === 'UPCOMING');
              if (upcomingEvent) {
                setSelectedEvent(upcomingEvent);
                setEvents(eventsData.events);
              }
            }
          }
        } catch (err) {
          console.error('Failed to fetch next market:', err);
        }
        return;
      }

      const mins = Math.floor(diff / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      setCountdown({ mins, secs });
    };

    updateCountdown();
    countdownIntervalRef.current = setInterval(updateCountdown, 1000);

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, [selectedEvent, symbolUpper]);

  // Format price - 根据价格大小决定小数位数
  const formatPrice = (price: number) => {
    if (price >= 10000) {
      // BTC: $88,000.00
      return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } else if (price >= 100) {
      // SOL: $180.50
      return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } else if (price >= 1) {
      // XRP: $1.8675 - 需要4位小数才能看到变化
      return price.toFixed(4);
    } else {
      // 小于1的价格
      return price.toFixed(6);
    }
  };

  // Price change indicator
  const getPriceChange = useCallback(() => {
    if (!currentPrice || !openPrice) return null;
    const change = currentPrice - openPrice;
    const changePercent = (change / openPrice) * 100;
    return { change, changePercent, isUp: change >= 0 };
  }, [currentPrice, openPrice]);

  // Initialize Lightweight Charts
  useEffect(() => {
    if (!chartContainerRef.current || !selectedEvent) return;

    // 清理旧图表
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      seriesRef.current = null;
    }

    const isUp = getPriceChange()?.isUp ?? true;
    const lineColor = isUp ? '#10b981' : '#ef4444';
    const areaTopColor = isUp ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)';
    const areaBottomColor = isUp ? 'rgba(16, 185, 129, 0.0)' : 'rgba(239, 68, 68, 0.0)';

    // 创建图表
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#64748b',
      },
      grid: {
        vertLines: { color: 'rgba(0, 0, 0, 0.05)' },
        horzLines: { color: 'rgba(0, 0, 0, 0.05)' },
      },
      width: chartContainerRef.current.clientWidth,
      height: 300,
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: true,
      },
      crosshair: {
        vertLine: { labelVisible: true },
        horzLine: { labelVisible: true },
      },
    });

    chartRef.current = chart;

    // 根据币种确定小数位数
    const getPrecision = () => {
      if (symbolUpper === 'BTC') return { precision: 2, minMove: 0.01 };
      if (symbolUpper === 'ETH') return { precision: 2, minMove: 0.01 };
      if (symbolUpper === 'SOL') return { precision: 2, minMove: 0.01 };
      // XRP 等低价币需要更多小数位
      return { precision: 4, minMove: 0.0001 };
    };
    const { precision, minMove } = getPrecision();

    // 创建 Area Series (v4 API)
    const series = chart.addSeries(AreaSeries, {
      lineColor: lineColor,
      topColor: areaTopColor,
      bottomColor: areaBottomColor,
      lineWidth: 2,
      priceFormat: {
        type: 'price',
        precision: precision,
        minMove: minMove,
      },
    });

    seriesRef.current = series;

    // 加载初始数据
    const loadInitialData = async () => {
      try {
        const klinesData = await cryptoApi.getBinanceKlines(symbolUpper, '1s', 120);
        const chartData: LineData[] = klinesData.klines.map((k: any) => ({
          time: Math.floor(k.timestamp / 1000) as Time,
          value: k.close,
        }));
        series.setData(chartData);

        // 添加 open price line
        if (openPrice) {
          priceLineRef.current = series.createPriceLine({
            price: openPrice,
            color: '#6b7280',
            lineWidth: 1,
            lineStyle: 2,
            axisLabelVisible: true,
            title: 'Open',
          });
        }

        chart.timeScale().fitContent();
      } catch (err) {
        console.error('Failed to load initial chart data:', err);
      }
    };

    loadInitialData();

    // 响应窗口大小变化
    const handleResize = () => {
      if (chartContainerRef.current && chart) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
        seriesRef.current = null;
      }
    };
  }, [selectedEvent, symbolUpper, openPrice]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (error || !selectedEvent) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">{error || 'Market not found'}</p>
        <button
          onClick={() => navigate(-1)}
          className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          Go Back
        </button>
      </div>
    );
  }

  const priceChange = getPriceChange();

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div className="flex items-start gap-4">
          <img
            src={CRYPTO_ICONS[symbolUpper] || CRYPTO_ICONS.ETH}
            alt={symbolUpper}
            className="w-16 h-16 rounded-full"
          />
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-slate-800">
              {CRYPTO_NAMES[symbolUpper] || symbolUpper} Up or Down
            </h1>
            <p className="text-slate-500 mt-1">
              {selectedEvent.start_time_beijing} - {selectedEvent.end_time_beijing} (UTC+8)
            </p>

            {/* Price indicators */}
            <div className="flex items-center gap-8 mt-4">
              <div>
                <p className="text-xs text-slate-500 uppercase">Price to Beat</p>
                <p className="text-xl font-bold text-slate-800">
                  ${openPrice ? formatPrice(openPrice) : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Current Price</p>
                <div className="flex items-center gap-2">
                  <p className={`text-xl font-bold ${priceChange?.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                    ${currentPrice ? formatPrice(currentPrice) : '-'}
                  </p>
                  {priceChange && (
                    <span className={`text-sm ${priceChange.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                      {priceChange.isUp ? '+' : ''}{priceChange.changePercent.toFixed(3)}%
                    </span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Time Left</p>
                <div className="flex items-center gap-1">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <p className="text-xl font-bold text-slate-800">
                    {String(countdown.mins).padStart(2, '0')}:{String(countdown.secs).padStart(2, '0')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Status badge */}
          <div className={`px-3 py-1 rounded-full text-sm font-medium ${
            selectedEvent.status === 'LIVE'
              ? 'bg-red-100 text-red-700'
              : selectedEvent.status === 'UPCOMING'
              ? 'bg-blue-100 text-blue-700'
              : 'bg-slate-100 text-slate-700'
          }`}>
            {selectedEvent.status === 'LIVE' && <span className="inline-block w-2 h-2 bg-red-500 rounded-full mr-2 animate-pulse" />}
            {selectedEvent.status}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Chart + Time Slots + Past Results */}
        <div className="lg:col-span-2 space-y-6">
          {/* Price Chart - TradingView Style */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-800">Real-time Price Chart</h3>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-500">Current:</span>
                <span className={`font-bold ${getPriceChange()?.isUp ? 'text-emerald-600' : 'text-red-600'}`}>
                  ${currentPrice ? formatPrice(currentPrice) : '-'}
                </span>
              </div>
            </div>
            <div ref={chartContainerRef} className="h-[300px]" />
          </div>

          {/* Time Slot Selector */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              <button
                className="flex-shrink-0 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
                onClick={() => {
                  cryptoApi.getEvents(symbolUpper, 20, true).then(data => {
                    if (data.events) setEvents(data.events);
                  });
                }}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {events.map((event) => (
                <button
                  key={event.id}
                  onClick={() => setSelectedEvent(event)}
                  className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    selectedEvent?.id === event.id
                      ? 'bg-blue-500 text-white'
                      : event.status === 'LIVE'
                      ? 'bg-red-50 text-red-700 hover:bg-red-100'
                      : event.closed
                      ? 'bg-slate-50 text-slate-500'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    {event.status === 'LIVE' && (
                      <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    )}
                    {event.end_time_beijing}
                    {event.closed && event.winner && (
                      <span className={event.winner === 'Up' ? 'text-emerald-600' : 'text-red-600'}>
                        {event.winner === 'Up' ? '↑' : '↓'}
                      </span>
                    )}
                  </div>
                </button>
              ))}

              <button className="flex-shrink-0 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Past Results */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h3 className="text-lg font-semibold text-slate-800 mb-4">Past Results</h3>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {pastResults.slice(0, 10).map((result, idx) => (
                <div
                  key={idx}
                  className={`flex-shrink-0 w-20 p-3 rounded-lg text-center ${
                    result.outcome === 'up'
                      ? 'bg-emerald-50 border border-emerald-200'
                      : 'bg-red-50 border border-red-200'
                  }`}
                >
                  <div className={`text-2xl ${result.outcome === 'up' ? 'text-emerald-600' : 'text-red-600'}`}>
                    {result.outcome === 'up' ? <TrendingUp className="w-6 h-6 mx-auto" /> : <TrendingDown className="w-6 h-6 mx-auto" />}
                  </div>
                  <p className={`text-sm font-medium mt-1 ${
                    result.outcome === 'up' ? 'text-emerald-700' : 'text-red-700'
                  }`}>
                    {result.percent_change >= 0 ? '+' : ''}{result.percent_change.toFixed(2)}%
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {new Date(result.end_time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Trading + Trades + Holders */}
        <div className="space-y-6">
          {/* Trading Panel */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h3 className="text-lg font-semibold text-slate-800 mb-4">Trade</h3>
            <div className="space-y-3">
              <button
                onClick={() => setTradeModalOpen(true)}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl p-4 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5" />
                    <span className="font-bold">Buy Up</span>
                  </div>
                  <span className="text-2xl font-bold">
                    {selectedEvent.outcomes.find(o => o.name === 'Up')?.price
                      ? `${(selectedEvent.outcomes.find(o => o.name === 'Up')!.price * 100).toFixed(0)}%`
                      : '-'}
                  </span>
                </div>
              </button>

              <button
                onClick={() => setTradeModalOpen(true)}
                className="w-full bg-red-500 hover:bg-red-600 text-white rounded-xl p-4 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-5 h-5" />
                    <span className="font-bold">Buy Down</span>
                  </div>
                  <span className="text-2xl font-bold">
                    {selectedEvent.outcomes.find(o => o.name === 'Down')?.price
                      ? `${(selectedEvent.outcomes.find(o => o.name === 'Down')!.price * 100).toFixed(0)}%`
                      : '-'}
                  </span>
                </div>
              </button>
            </div>

            <a
              href={getPlatform AUrl(`/event/${selectedEvent.slug}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800"
            >
              Trade on Platform A
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {/* Live Trades */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <Activity className="w-5 h-5" />
                Live Trades
              </h3>
              {tradesLoading && <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />}
            </div>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {trades.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4">No trades yet</p>
              ) : (
                trades.map((trade) => (
                  <div key={trade.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        trade.type === 'buy' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {trade.type.toUpperCase()}
                      </span>
                      <span className={`text-sm font-medium ${
                        trade.outcome === 'Up' ? 'text-emerald-600' : 'text-red-600'
                      }`}>
                        {trade.outcome}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">${trade.amount.toFixed(0)}</p>
                      <p className="text-xs text-slate-500">{formatTimeAgo(trade.timestamp)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Holders */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <Users className="w-5 h-5" />
                Top Holders
              </h3>
              {holdersLoading && <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />}
            </div>

            <div className="space-y-4">
              {/* Up Holders */}
              <div>
                <p className="text-sm font-medium text-emerald-600 mb-2 flex items-center gap-1">
                  <TrendingUp className="w-4 h-4" /> Up Holders
                </p>
                <div className="space-y-1">
                  {holders.up.length === 0 ? (
                    <p className="text-xs text-slate-500">No holders</p>
                  ) : (
                    holders.up.slice(0, 5).map((holder, idx) => (
                      <div key={idx} className="flex items-center justify-between text-sm">
                        <span className="text-slate-600 truncate max-w-[120px]">{holder.name}</span>
                        <span className="font-medium">{holder.shares.toFixed(0)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Down Holders */}
              <div>
                <p className="text-sm font-medium text-red-600 mb-2 flex items-center gap-1">
                  <TrendingDown className="w-4 h-4" /> Down Holders
                </p>
                <div className="space-y-1">
                  {holders.down.length === 0 ? (
                    <p className="text-xs text-slate-500">No holders</p>
                  ) : (
                    holders.down.slice(0, 5).map((holder, idx) => (
                      <div key={idx} className="flex items-center justify-between text-sm">
                        <span className="text-slate-600 truncate max-w-[120px]">{holder.name}</span>
                        <span className="font-medium">{holder.shares.toFixed(0)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trade Modal */}
      <ManualTradeModal
        open={tradeModalOpen}
        onOpenChange={setTradeModalOpen}
        market={{
          id: selectedEvent.market_id || selectedEvent.id,
          platform: 'Platform A',
          title: `${CRYPTO_NAMES[symbolUpper]} Up or Down - ${selectedEvent.end_time_beijing}`,
          description: '',
          category: 'crypto',
          image_url: CRYPTO_ICONS[symbolUpper] || null,
          end_date: selectedEvent.end_date,
          liquidity: selectedEvent.liquidity,
          volume_24h: 0,
          total_volume: 0,
          token_id: null,
          url: getPlatform AUrl(`/event/${selectedEvent.slug}`),
          // Crypto markets: use slug for settlement (condition_id from Gamma API is unreliable)
          condition_id: selectedEvent.condition_id,
          slug: selectedEvent.slug,
          outcomes: selectedEvent.outcomes.map(o => ({
            name: o.name,
            price: o.price,
            token_id: o.token_id || ''
          }))
        }}
      />
    </div>
  );
}
