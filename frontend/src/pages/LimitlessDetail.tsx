import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { platform_dDetailApi } from '../api';
import type { Platform DFullData, Platform DRealtimeData } from '../api';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  TimeScale,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import 'chartjs-adapter-date-fns';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  TimeScale,
  Filler
);

// Chart view mode type
type ChartViewMode = 'live' | '1m' | '5m' | '1h' | '1d';

// Format number with commas
const formatNumber = (num: number, decimals = 2) => {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

// Format price as USD
const formatUSD = (num: number, decimals = 2) => {
  return `$${formatNumber(num, decimals)}`;
};

// Calculate countdown
const calculateCountdown = (deadline: string | null) => {
  if (!deadline) return { hours: 0, minutes: 0, seconds: 0, total: 0 };

  const now = new Date().getTime();
  const target = new Date(deadline).getTime();
  const diff = target - now;

  if (diff <= 0) return { hours: 0, minutes: 0, seconds: 0, total: 0 };

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);

  return { hours, minutes, seconds, total: diff };
};

// Live price point type
interface LivePricePoint {
  timestamp: number;
  yesPrice: number;
  noPrice: number;
  assetPrice: number | null;
}

// Get time range for chart view mode
const getTimeRangeMs = (mode: ChartViewMode): number => {
  switch (mode) {
    case 'live': return 60 * 1000; // 1 minute window
    case '1m': return 60 * 1000;
    case '5m': return 5 * 60 * 1000;
    case '1h': return 60 * 60 * 1000;
    case '1d': return 24 * 60 * 60 * 1000;
    default: return 60 * 60 * 1000;
  }
};

// Get max data points for each mode
const getMaxDataPoints = (mode: ChartViewMode): number => {
  switch (mode) {
    case 'live': return 60; // 60 seconds of data
    case '1m': return 60;
    case '5m': return 150; // 2 seconds per point
    case '1h': return 180; // 20 seconds per point
    case '1d': return 288; // 5 min per point
    default: return 100;
  }
};

export default function Platform DDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<Platform DFullData | null>(null);
  const [realtimeData, setRealtimeData] = useState<Platform DRealtimeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState({ hours: 0, minutes: 0, seconds: 0, total: 0 });
  const [chartViewMode, setChartViewMode] = useState<ChartViewMode>('live');
  const [autoScale, setAutoScale] = useState(false); // Y轴自动缩放

  // Flash effects for price changes
  const [assetPriceFlash, setAssetPriceFlash] = useState<'up' | 'down' | null>(null);
  const [yesPriceFlash, setYesPriceFlash] = useState<'up' | 'down' | null>(null);
  const [noPriceFlash, setNoPriceFlash] = useState<'up' | 'down' | null>(null);

  // Live price history for real-time chart
  const [livePriceHistory, setLivePriceHistory] = useState<LivePricePoint[]>([]);

  // Last update timestamp for display
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  // Refs for tracking previous values
  const prevAssetPriceRef = useRef<number | null>(null);
  const prevYesPriceRef = useRef<number | null>(null);
  const prevNoPriceRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chartRef = useRef<ChartJS<'line'> | null>(null);

  // Fetch initial data
  const fetchData = useCallback(async () => {
    if (!slug) return;

    try {
      setLoading(true);
      // Map chart view mode to API interval
      const apiInterval = chartViewMode === 'live' || chartViewMode === '1m' || chartViewMode === '5m'
        ? '1h'
        : chartViewMode === '1h' ? '1h' : '1d';

      const fullData = await platform_dDetailApi.getFullData(slug, {
        price_history_interval: apiInterval,
      });
      setData(fullData);
      setError(null);

      // Initialize with current price for live chart
      if (fullData.market?.yes_price !== undefined) {
        const now = Date.now();
        const initialPoint: LivePricePoint = {
          timestamp: now,
          yesPrice: fullData.market.yes_price * 100,
          noPrice: (fullData.market.no_price || (1 - fullData.market.yes_price)) * 100,
          assetPrice: fullData.asset_price?.price || null,
        };
        setLivePriceHistory([initialPoint]);
      }
    } catch (err) {
      setError('Failed to load market data');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [slug, chartViewMode]);

  // Fetch realtime data (for polling)
  const fetchRealtimeData = useCallback(async () => {
    if (!slug) return;

    try {
      const rtData = await platform_dDetailApi.getRealtimeData(slug);
      setRealtimeData(rtData);
      setLastUpdate(new Date());

      const now = Date.now();

      // Check asset price change for flash effect
      if (rtData.asset_price && prevAssetPriceRef.current !== null) {
        const newPrice = rtData.asset_price.price;
        if (newPrice > prevAssetPriceRef.current) {
          setAssetPriceFlash('up');
          setTimeout(() => setAssetPriceFlash(null), 500);
        } else if (newPrice < prevAssetPriceRef.current) {
          setAssetPriceFlash('down');
          setTimeout(() => setAssetPriceFlash(null), 500);
        }
      }
      if (rtData.asset_price) {
        prevAssetPriceRef.current = rtData.asset_price.price;
      }

      // Check YES price change
      if (rtData.market?.yes_price !== undefined && prevYesPriceRef.current !== null) {
        if (rtData.market.yes_price > prevYesPriceRef.current) {
          setYesPriceFlash('up');
          setTimeout(() => setYesPriceFlash(null), 500);
        } else if (rtData.market.yes_price < prevYesPriceRef.current) {
          setYesPriceFlash('down');
          setTimeout(() => setYesPriceFlash(null), 500);
        }
      }
      if (rtData.market?.yes_price !== undefined) {
        prevYesPriceRef.current = rtData.market.yes_price;
      }

      // Check NO price change
      if (rtData.market?.no_price !== undefined && prevNoPriceRef.current !== null) {
        if (rtData.market.no_price > prevNoPriceRef.current) {
          setNoPriceFlash('up');
          setTimeout(() => setNoPriceFlash(null), 500);
        } else if (rtData.market.no_price < prevNoPriceRef.current) {
          setNoPriceFlash('down');
          setTimeout(() => setNoPriceFlash(null), 500);
        }
      }
      if (rtData.market?.no_price !== undefined) {
        prevNoPriceRef.current = rtData.market.no_price;
      }

      // Add new point to live price history
      if (rtData.market?.yes_price !== undefined) {
        const yesPrice = rtData.market.yes_price;
        const noPrice = rtData.market.no_price || (1 - yesPrice);

        setLivePriceHistory(prev => {
          const newPoint: LivePricePoint = {
            timestamp: now,
            yesPrice: yesPrice * 100,
            noPrice: noPrice * 100,
            assetPrice: rtData.asset_price?.price || null,
          };

          // Get time range and max points based on view mode
          const timeRange = getTimeRangeMs(chartViewMode);
          const maxPoints = getMaxDataPoints(chartViewMode);
          const cutoffTime = now - timeRange;

          // Filter to time range and add new point
          const filtered = [...prev, newPoint]
            .filter(p => p.timestamp >= cutoffTime)
            .slice(-maxPoints);

          return filtered;
        });
      }
    } catch (err) {
      console.error('Failed to fetch realtime data:', err);
    }
  }, [slug, chartViewMode]);

  // Initial fetch
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Setup polling for realtime data - faster in live mode
  useEffect(() => {
    // Different polling intervals based on view mode
    const getPollingInterval = () => {
      switch (chartViewMode) {
        case 'live': return 1000;  // 1 second for live mode
        case '1m': return 1000;    // 1 second
        case '5m': return 2000;    // 2 seconds
        case '1h': return 5000;    // 5 seconds
        case '1d': return 10000;   // 10 seconds
        default: return 5000;
      }
    };

    fetchRealtimeData();
    intervalRef.current = setInterval(fetchRealtimeData, getPollingInterval());

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [fetchRealtimeData, chartViewMode]);

  // Setup countdown timer
  useEffect(() => {
    const deadline = data?.market?.deadline || realtimeData?.market?.deadline;

    const updateCountdown = () => {
      setCountdown(calculateCountdown(deadline ?? null));
    };

    updateCountdown();
    countdownRef.current = setInterval(updateCountdown, 1000);

    return () => {
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
      }
    };
  }, [data?.market?.deadline, realtimeData?.market?.deadline]);

  // Get display data (prefer realtime, fallback to initial)
  const market = realtimeData?.market || data?.market;
  const assetPrice = realtimeData?.asset_price || data?.asset_price;
  const targetPrice = realtimeData?.target_price || data?.target_price;
  const priceGap = realtimeData?.price_gap || data?.price_gap;
  const priceGapPercent = realtimeData?.price_gap_percent || data?.price_gap_percent;
  const isAboveTarget = realtimeData?.is_above_target ?? data?.is_above_target;
  const assetSymbol = realtimeData?.asset_symbol || data?.asset_symbol;

  // Progress calculation
  const progressPercent = targetPrice && assetPrice
    ? Math.min(100, (assetPrice.price / targetPrice) * 100)
    : 0;

  // Create gradient for chart
  const createGradient = (ctx: CanvasRenderingContext2D, chartArea: any, colorStart: string, colorEnd: string) => {
    const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
    gradient.addColorStop(0, colorEnd);
    gradient.addColorStop(1, colorStart);
    return gradient;
  };

  // Chart data - YES and NO lines with fixed 0-100 Y range
  const chartData = useMemo(() => {
    return {
      labels: livePriceHistory.map(p => new Date(p.timestamp)),
      datasets: [
        {
          label: 'YES',
          data: livePriceHistory.map(p => p.yesPrice),
          borderColor: '#10B981',
          backgroundColor: (context: any) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return 'rgba(16, 185, 129, 0.1)';
            return createGradient(ctx, chartArea, 'rgba(16, 185, 129, 0.3)', 'rgba(16, 185, 129, 0.02)');
          },
          fill: true,
          tension: 0.4,
          pointRadius: chartViewMode === 'live' ? 2 : 0,
          pointBackgroundColor: '#10B981',
          pointBorderColor: '#fff',
          pointBorderWidth: 1,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: '#10B981',
          pointHoverBorderColor: '#fff',
          pointHoverBorderWidth: 2,
          borderWidth: 2.5,
          borderCapStyle: 'round' as const,
          borderJoinStyle: 'round' as const,
        },
        {
          label: 'NO',
          data: livePriceHistory.map(p => p.noPrice),
          borderColor: '#EF4444',
          backgroundColor: (context: any) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return 'rgba(239, 68, 68, 0.1)';
            return createGradient(ctx, chartArea, 'rgba(239, 68, 68, 0.2)', 'rgba(239, 68, 68, 0.02)');
          },
          fill: true,
          tension: 0.4,
          pointRadius: chartViewMode === 'live' ? 2 : 0,
          pointBackgroundColor: '#EF4444',
          pointBorderColor: '#fff',
          pointBorderWidth: 1,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: '#EF4444',
          pointHoverBorderColor: '#fff',
          pointHoverBorderWidth: 2,
          borderWidth: 2.5,
          borderCapStyle: 'round' as const,
          borderJoinStyle: 'round' as const,
        },
      ],
    };
  }, [livePriceHistory, chartViewMode]);

  // Get time unit based on view mode
  const getTimeUnit = (): 'second' | 'minute' | 'hour' | 'day' => {
    switch (chartViewMode) {
      case 'live': return 'second';
      case '1m': return 'second';
      case '5m': return 'minute';
      case '1h': return 'minute';
      case '1d': return 'hour';
      default: return 'minute';
    }
  };

  // Calculate Y-axis range based on data when autoScale is enabled
  const yAxisRange = useMemo(() => {
    if (!autoScale) {
      return { min: 0, max: 100, stepSize: 25 };
    }

    // Get all price values from livePriceHistory
    const allPrices: number[] = [];
    livePriceHistory.forEach(point => {
      allPrices.push(point.yesPrice);
      allPrices.push(point.noPrice);
    });

    if (allPrices.length === 0) {
      return { min: 0, max: 100, stepSize: 25 };
    }

    const minPrice = Math.min(...allPrices);
    const maxPrice = Math.max(...allPrices);
    const range = maxPrice - minPrice;

    // More aggressive scaling - smaller padding for tighter view
    const padding = Math.max(range * 0.15, 0.5); // Only 0.5% minimum padding
    let min = Math.max(0, minPrice - padding);
    let max = Math.min(100, maxPrice + padding);

    // Round to nice numbers
    min = Math.floor(min * 2) / 2; // Round down to nearest 0.5
    max = Math.ceil(max * 2) / 2;  // Round up to nearest 0.5

    // Ensure minimum visible range of 3%
    if (max - min < 3) {
      const center = (minPrice + maxPrice) / 2;
      min = Math.max(0, center - 1.5);
      max = Math.min(100, center + 1.5);
    }

    // Calculate nice step size based on actual range
    const actualRange = max - min;
    let stepSize = 1;
    if (actualRange <= 5) stepSize = 0.5;
    else if (actualRange <= 10) stepSize = 1;
    else if (actualRange <= 20) stepSize = 2;
    else if (actualRange <= 50) stepSize = 5;
    else stepSize = 10;

    return { min, max, stepSize };
  }, [autoScale, livePriceHistory]);

  const chartOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: chartViewMode === 'live' ? 150 : 400,
      easing: 'easeOutQuart' as const,
    },
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },
    plugins: {
      legend: {
        display: true,
        position: 'top' as const,
        align: 'end' as const,
        labels: {
          usePointStyle: true,
          pointStyle: 'circle',
          padding: 20,
          color: '#374151',
          font: {
            size: 13,
            weight: 600,
          },
        },
      },
      tooltip: {
        enabled: true,
        backgroundColor: 'rgba(17, 24, 39, 0.95)',
        titleColor: '#F9FAFB',
        bodyColor: '#D1D5DB',
        borderColor: 'rgba(75, 85, 99, 0.3)',
        borderWidth: 1,
        padding: 14,
        cornerRadius: 8,
        displayColors: true,
        boxPadding: 6,
        titleFont: {
          size: 13,
          weight: 600,
        },
        bodyFont: {
          size: 12,
        },
        callbacks: {
          title: (items: any[]) => {
            if (items.length > 0) {
              const date = new Date(items[0].parsed.x);
              if (chartViewMode === 'live' || chartViewMode === '1m') {
                return date.toLocaleTimeString();
              }
              return date.toLocaleString();
            }
            return '';
          },
          label: (context: any) => {
            const label = context.dataset.label || '';
            const value = context.parsed.y.toFixed(2);
            return ` ${label}: ${value}%`;
          },
        },
      },
    },
    scales: {
      x: {
        type: 'time' as const,
        time: {
          unit: getTimeUnit(),
          displayFormats: {
            second: 'HH:mm:ss',
            minute: 'HH:mm',
            hour: 'HH:mm',
            day: 'MMM d',
          },
        },
        grid: {
          display: true,
          color: 'rgba(156, 163, 175, 0.08)',
          drawTicks: false,
        },
        border: {
          display: false,
        },
        ticks: {
          color: '#9CA3AF',
          maxTicksLimit: chartViewMode === 'live' ? 5 : 7,
          padding: 8,
          font: {
            size: 11,
            weight: 500,
          },
        },
      },
      y: {
        type: 'linear' as const,
        position: 'right' as const,
        min: yAxisRange.min,
        max: yAxisRange.max,
        grid: {
          color: 'rgba(156, 163, 175, 0.1)',
          drawTicks: false,
        },
        border: {
          display: false,
        },
        ticks: {
          color: '#6B7280',
          callback: (value: any) => `${value}%`,
          padding: 10,
          font: {
            size: 12,
            weight: 600,
          },
          stepSize: yAxisRange.stepSize,
        },
      },
    },
  }), [chartViewMode, yAxisRange]);

  // Get max size for orderbook visualization
  const maxBidSize = Math.max(...(data?.orderbook?.bids?.map(b => b.size) || [1]));
  const maxAskSize = Math.max(...(data?.orderbook?.asks?.map(a => a.size) || [1]));
  const maxSize = Math.max(maxBidSize, maxAskSize);

  // Flash effect class helper
  const getFlashClass = (flash: 'up' | 'down' | null) => {
    if (flash === 'up') return 'animate-pulse bg-green-500/20';
    if (flash === 'down') return 'animate-pulse bg-red-500/20';
    return '';
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-purple-900 via-slate-900 to-slate-900 p-4 md:p-6">
        <div className="max-w-6xl mx-auto">
          {/* 加载指示器 */}
          <div className="flex items-center justify-center mb-8">
            <div className="relative">
              <div className="w-14 h-14 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-7 h-7 bg-purple-500/20 rounded-full animate-pulse"></div>
              </div>
            </div>
            <span className="ml-4 text-purple-300 text-sm">Loading market data...</span>
          </div>

          {/* 骨架屏 */}
          <div className="space-y-4">
            {/* 头部骨架 */}
            <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10">
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 bg-purple-500/20 rounded-xl animate-pulse"></div>
                <div className="flex-1 space-y-3">
                  <div className="h-6 bg-white/10 rounded-lg w-3/4 animate-pulse"></div>
                  <div className="h-4 bg-white/10 rounded w-1/2 animate-pulse"></div>
                </div>
              </div>
            </div>

            {/* 价格卡片骨架 */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-emerald-500/10 rounded-2xl p-4 border border-emerald-500/20">
                <div className="h-4 w-12 bg-emerald-500/30 rounded mb-2 animate-pulse"></div>
                <div className="h-8 w-24 bg-emerald-500/30 rounded animate-pulse"></div>
              </div>
              <div className="bg-rose-500/10 rounded-2xl p-4 border border-rose-500/20">
                <div className="h-4 w-12 bg-rose-500/30 rounded mb-2 animate-pulse"></div>
                <div className="h-8 w-24 bg-rose-500/30 rounded animate-pulse"></div>
              </div>
            </div>

            {/* 图表骨架 */}
            <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-4 border border-white/10">
              <div className="h-48 bg-white/5 rounded-xl relative overflow-hidden">
                <svg className="absolute inset-0 w-full h-full opacity-20" viewBox="0 0 400 150">
                  <path
                    d="M0,100 Q50,80 100,90 T200,70 T300,85 T400,60"
                    fill="none"
                    stroke="rgb(168, 85, 247)"
                    strokeWidth="2"
                    className="animate-pulse"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-xl mb-4">{error}</div>
          <button
            onClick={() => navigate(-1)}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-2xl p-4 mb-6 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 hover:bg-white/10 px-3 py-2 rounded-lg transition"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back
            </button>
            <div className="h-6 w-px bg-white/30"></div>
            <div className="flex items-center gap-2">
              <img src="https://platform_d.exchange/assets/images/logo.svg" className="w-6 h-6 rounded" alt="Platform D" />
              <span className="font-semibold">Platform D</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full text-sm">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
              Live
            </span>
          </div>
        </div>
      </div>

      {/* Market Title Section */}
      <div className="bg-white rounded-2xl p-6 mb-6 shadow-lg border border-gray-100">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white text-2xl font-bold shadow-lg">
              {assetSymbol ? assetSymbol.charAt(0) : '?'}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">
                {market?.title || 'Loading...'}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                {data?.market?.categories?.map((cat, i) => (
                  <span key={i} className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium">
                    {cat}
                  </span>
                ))}
                {market?.type === 'single-clob' && (
                  <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                    CLOB
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Countdown */}
          <div className="text-right">
            <div className="text-sm text-gray-500 mb-2">Time Remaining</div>
            <div className="flex items-center gap-2">
              <div className="bg-gray-800 text-white font-bold text-xl px-3 py-2 rounded-lg min-w-[48px] text-center">
                {String(countdown.hours).padStart(2, '0')}
              </div>
              <span className="text-2xl font-bold text-gray-400">:</span>
              <div className="bg-gray-800 text-white font-bold text-xl px-3 py-2 rounded-lg min-w-[48px] text-center">
                {String(countdown.minutes).padStart(2, '0')}
              </div>
              <span className="text-2xl font-bold text-gray-400">:</span>
              <div className="bg-gray-800 text-white font-bold text-xl px-3 py-2 rounded-lg min-w-[48px] text-center">
                {String(countdown.seconds).padStart(2, '0')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Price Cards Row */}
          <div className="grid md:grid-cols-2 gap-4">
            {/* YES/NO Cards */}
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <div className="text-sm text-gray-500 mb-4">Market Prediction</div>
              <div className="grid grid-cols-2 gap-4">
                <div className={`bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-4 border border-green-200 transition-all duration-300 ${getFlashClass(yesPriceFlash)}`}>
                  <div className="text-sm text-green-600 font-medium mb-1">YES</div>
                  <div className="text-3xl font-bold text-green-600">
                    {((market?.yes_price || 0) * 100).toFixed(1)}%
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    ${(market?.yes_price || 0).toFixed(3)}
                  </div>
                </div>
                <div className={`bg-gradient-to-br from-red-50 to-red-100 rounded-xl p-4 border border-red-200 transition-all duration-300 ${getFlashClass(noPriceFlash)}`}>
                  <div className="text-sm text-red-600 font-medium mb-1">NO</div>
                  <div className="text-3xl font-bold text-red-600">
                    {((market?.no_price || 0) * 100).toFixed(1)}%
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    ${(market?.no_price || 0).toFixed(3)}
                  </div>
                </div>
              </div>
            </div>

            {/* Real-time Asset Price */}
            {assetSymbol && targetPrice && (
              <div className={`bg-white rounded-2xl p-6 shadow-lg border transition-all duration-300 ${
                assetPriceFlash === 'up' ? 'border-green-400 shadow-green-100' :
                assetPriceFlash === 'down' ? 'border-red-400 shadow-red-100' :
                isAboveTarget ? 'border-green-200' : 'border-red-200'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm text-gray-500">Current {assetSymbol} Price</div>
                  <div className="flex items-center gap-1 text-xs text-gray-400">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                    Live via Pyth
                  </div>
                </div>
                <div className={`text-4xl font-bold mb-2 transition-colors duration-300 ${
                  assetPriceFlash === 'up' ? 'text-green-600' :
                  assetPriceFlash === 'down' ? 'text-red-600' : 'text-gray-900'
                }`}>
                  {formatUSD(assetPrice?.price || 0)}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-lg font-semibold ${
                    (priceGapPercent || 0) >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {(priceGapPercent || 0) >= 0 ? '+' : ''}{priceGapPercent?.toFixed(2)}%
                  </span>
                  <span className="text-gray-400">vs target</span>
                </div>

                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="text-sm text-gray-500">Target Price</div>
                      <div className="text-xl font-bold text-gray-700">{formatUSD(targetPrice)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-gray-500">Gap</div>
                      <div className={`text-xl font-bold ${
                        (priceGap || 0) >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {(priceGap || 0) >= 0 ? '+' : ''}{formatUSD(priceGap || 0)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>Progress to Target</span>
                    <span>{progressPercent.toFixed(1)}%</span>
                  </div>
                  <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-400 to-orange-600 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(progressPercent, 100)}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Chart Section */}
          <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  Price Chart
                  {chartViewMode === 'live' && (
                    <span className="flex items-center gap-1 bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></span>
                      LIVE
                    </span>
                  )}
                </h2>
                <p className="text-sm text-gray-500">
                  {chartViewMode === 'live'
                    ? `Real-time updates • Last: ${lastUpdate.toLocaleTimeString()}`
                    : `Last ${chartViewMode.toUpperCase()} • ${livePriceHistory.length} data points`
                  }
                </p>
              </div>
              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
                {(['live', '1m', '5m', '1h', '1d'] as ChartViewMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => {
                      setChartViewMode(mode);
                      // Clear history when changing mode for fresh start
                      setLivePriceHistory([]);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                      chartViewMode === mode
                        ? mode === 'live'
                          ? 'bg-red-500 text-white shadow-sm'
                          : 'bg-purple-600 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {mode === 'live' ? '🔴 Live' : mode.toUpperCase()}
                  </button>
                ))}
              </div>
              {/* Auto Scale Toggle */}
              <button
                onClick={() => setAutoScale(!autoScale)}
                className={`ml-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all flex items-center gap-1.5 ${
                  autoScale
                    ? 'bg-blue-500 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                title={autoScale ? 'Auto Scale ON - Y-axis adapts to data range' : 'Auto Scale OFF - Fixed 0-100% range'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                </svg>
                Auto
              </button>
            </div>

            {/* Current Price Summary */}
            <div className="flex items-center justify-between mb-4 p-3 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-sm text-gray-600">YES:</span>
                  <span className={`text-sm font-bold ${yesPriceFlash === 'up' ? 'text-green-600' : yesPriceFlash === 'down' ? 'text-red-600' : 'text-green-600'}`}>
                    {((market?.yes_price || 0) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                  <span className="text-sm text-gray-600">NO:</span>
                  <span className={`text-sm font-bold ${noPriceFlash === 'up' ? 'text-green-600' : noPriceFlash === 'down' ? 'text-red-600' : 'text-red-600'}`}>
                    {((market?.no_price || 0) * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
              {targetPrice && (
                <div className="flex items-center gap-2">
                  <div className="w-6 h-0.5 border-t-2 border-dashed border-orange-400"></div>
                  <span className="text-sm text-gray-600">Target: <span className="font-medium">{formatUSD(targetPrice)}</span></span>
                </div>
              )}
            </div>

            {/* Chart */}
            <div className="h-[320px] relative">
              {livePriceHistory.length > 1 ? (
                <Line
                  ref={chartRef}
                  data={chartData}
                  options={chartOptions}
                />
              ) : (
                <div className="h-full flex items-center justify-center text-gray-400">
                  <div className="text-center">
                    <div className="relative">
                      <div className="animate-spin rounded-full h-12 w-12 border-4 border-purple-200 border-t-purple-600 mx-auto mb-3"></div>
                      {chartViewMode === 'live' && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-3 h-3 bg-red-500 rounded-full animate-ping"></div>
                        </div>
                      )}
                    </div>
                    <p className="text-gray-500">Collecting price data...</p>
                    <p className="text-xs text-gray-400 mt-1">
                      {chartViewMode === 'live' ? 'Updating every second' : `Updating every ${chartViewMode === '1m' ? '1s' : chartViewMode === '5m' ? '2s' : chartViewMode === '1h' ? '5s' : '10s'}`}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Orderbook Section */}
          {data?.orderbook && !data.orderbook.error && (
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Orderbook</h2>
              <div className="grid md:grid-cols-2 gap-6">
                {/* Bids */}
                <div>
                  <div className="text-sm font-medium text-green-600 mb-3">Bids (Buy)</div>
                  <div className="space-y-1">
                    {data.orderbook.bids.slice(0, 8).map((bid, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-sm py-1.5 px-2 rounded"
                        style={{
                          background: `linear-gradient(90deg, rgba(16, 185, 129, 0.1) ${(bid.size / maxSize) * 100}%, transparent ${(bid.size / maxSize) * 100}%)`,
                        }}
                      >
                        <span className="text-green-600 font-medium">
                          ${bid.price.toFixed(3)}
                        </span>
                        <span className="text-gray-600">
                          {formatNumber(bid.size, 0)} USDC
                        </span>
                      </div>
                    ))}
                    {data.orderbook.bids.length === 0 && (
                      <div className="text-gray-400 text-center py-4">No bids</div>
                    )}
                  </div>
                </div>

                {/* Asks */}
                <div>
                  <div className="text-sm font-medium text-red-600 mb-3">Asks (Sell)</div>
                  <div className="space-y-1">
                    {data.orderbook.asks.slice(0, 8).map((ask, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-sm py-1.5 px-2 rounded"
                        style={{
                          background: `linear-gradient(270deg, rgba(239, 68, 68, 0.1) ${(ask.size / maxSize) * 100}%, transparent ${(ask.size / maxSize) * 100}%)`,
                        }}
                      >
                        <span className="text-gray-600">
                          {formatNumber(ask.size, 0)} USDC
                        </span>
                        <span className="text-red-600 font-medium">
                          ${ask.price.toFixed(3)}
                        </span>
                      </div>
                    ))}
                    {data.orderbook.asks.length === 0 && (
                      <div className="text-gray-400 text-center py-4">No asks</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Spread Info */}
              <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-sm">
                <span className="text-gray-500">
                  Midpoint: <span className="font-medium text-gray-700">${data.orderbook.midpoint.toFixed(3)}</span>
                </span>
                <span className="text-gray-500">
                  Max Spread: <span className="font-medium text-gray-700">{data.orderbook.max_spread}</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Market Stats */}
          <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Market Stats</h2>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Volume</span>
                <span className="font-semibold text-gray-900">
                  {formatUSD(Number(market?.volume || 0))}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Liquidity</span>
                <span className="font-semibold text-gray-900">
                  {formatUSD(market?.liquidity || 0)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Status</span>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                  market?.status === 'FUNDED' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                }`}>
                  {market?.status || 'Unknown'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Market Type</span>
                <span className="font-semibold text-gray-900">
                  {market?.type === 'single-clob' ? 'CLOB' : market?.type || 'Unknown'}
                </span>
              </div>
              {assetSymbol && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Data Source</span>
                  <span className="font-semibold text-purple-600">Pyth Network</span>
                </div>
              )}
            </div>
          </div>

          {/* Resolution Criteria */}
          {data?.market?.description && (
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Resolution Criteria</h2>
              <div
                className="text-gray-600 text-sm leading-relaxed prose prose-sm max-w-none prose-a:text-purple-600 prose-a:hover:text-purple-800"
                dangerouslySetInnerHTML={{ __html: data.market.description }}
              />
            </div>
          )}

          {/* Trade Button */}
          <a
            href={data?.market?.url || `https://platform_d.exchange/markets/${slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-center py-4 rounded-xl font-semibold hover:from-purple-700 hover:to-indigo-700 transition shadow-lg hover:shadow-xl"
          >
            Trade on Platform D
          </a>

          {/* Deadline Info */}
          {market?.deadline && (
            <div className="bg-gray-50 rounded-xl p-4 text-center">
              <div className="text-sm text-gray-500 mb-1">Deadline</div>
              <div className="font-medium text-gray-700">
                {new Date(market.deadline).toLocaleString()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
