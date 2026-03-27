import { useState, useEffect, useCallback } from 'react';
import {
  Fish,
  RefreshCw,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  BarChart3,
  DollarSign,
  ChevronDown,
  Check,
  ExternalLink,
  ArrowUpCircle,
  ArrowDownCircle,
} from 'lucide-react';
import { marketApi } from '../api';
import { useLanguage } from '../i18n';

interface WhaleOrder {
  market_id: number;
  market_title: string;
  outcome: string;
  side: 'BUY' | 'SELL';
  price: number;
  size: number;
  value: number;
  image_url?: string;
}

interface Stats {
  total_markets: number;
  total_volume: number;
  whale_count: number;
  total_bid_depth: number;
  total_ask_depth: number;
  buy_whales: number;
  sell_whales: number;
  top_whales: WhaleOrder[];
  updated_at: string | null;
}

export default function Platform BWhale() {
  const { language } = useLanguage();
  const [whales, setWhales] = useState<WhaleOrder[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(500);
  const [sideFilter, setSideFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');
  const [showThresholdDropdown, setShowThresholdDropdown] = useState(false);
  const [countdown, setCountdown] = useState(120);

  const thresholdOptions = [100, 200, 500, 1000, 2000, 5000];

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      const [whalesRes, statsRes] = await Promise.all([
        marketApi.platform_bWhale.getWhales({ threshold, limit: 100 }),
        marketApi.platform_bWhale.getStats(),
      ]);

      setWhales(whalesRes.whales || []);
      setStats(statsRes);
      setError(null);
      setCountdown(120);
    } catch (err) {
      console.error('Failed to fetch Platform B Whale data:', err);
      setError(language === 'zh' ? '加载数据失败' : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [language, threshold]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto refresh countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchData();
          return 120;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const formatValue = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(2)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

  // Filter whales by side
  const filteredWhales = whales.filter((w) => {
    if (sideFilter === 'ALL') return true;
    return w.side === sideFilter;
  });

  // Render whale card
  const renderWhaleCard = (whale: WhaleOrder, index: number) => {
    const isBuy = whale.side === 'BUY';

    return (
      <div
        key={`${whale.market_id}-${whale.outcome}-${whale.side}-${index}`}
        className={`bg-white/5 rounded-xl border-2 p-4 transition-all hover:shadow-lg ${
          isBuy ? 'border-emerald-500/30 hover:border-emerald-500/60 hover:shadow-emerald-500/10' : 'border-rose-500/30 hover:border-rose-500/60 hover:shadow-rose-500/10'
        }`}
      >
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            {isBuy ? (
              <ArrowUpCircle className="w-6 h-6 text-emerald-400" />
            ) : (
              <ArrowDownCircle className="w-6 h-6 text-rose-400" />
            )}
            <span className={`px-2 py-1 text-xs font-bold rounded ${
              isBuy ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
            }`}>
              {isBuy ? (language === 'zh' ? '看涨' : 'BULLISH') : (language === 'zh' ? '看跌' : 'BEARISH')}
            </span>
          </div>
          <div className={`text-xl font-bold ${isBuy ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatValue(whale.value)}
          </div>
        </div>

        <h3 className="font-medium text-white line-clamp-2 mb-2">
          {whale.market_title}
        </h3>

        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="text-gray-400">{language === 'zh' ? '选项' : 'Outcome'}:</span>
            <span className="font-medium text-gray-300">{whale.outcome}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-400">{language === 'zh' ? '价格' : 'Price'}:</span>
            <span className="font-medium text-gray-300">{formatPercent(whale.price)}</span>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/5 flex justify-end">
          <a
            href={`https://app.platform_b.trade/detail?topicId=${whale.market_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
          >
            {language === 'zh' ? '查看市场' : 'View Market'}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  };

  if (error && !loading) {
    return (
      <div className="p-6 flex flex-col items-center justify-center py-12">
        <AlertTriangle className="w-12 h-12 text-amber-400 mb-4" />
        <p className="text-gray-400 mb-4">{error}</p>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          {language === 'zh' ? '重试' : 'Retry'}
        </button>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/30">
              <Fish className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl lg:text-2xl font-bold text-white">
                {language === 'zh' ? 'Platform B 巨鲸监控' : 'Platform B Whale Tracker'}
              </h1>
              <p className="text-xs lg:text-sm text-gray-400">
                {language === 'zh'
                  ? '实时监控高交易量市场，追踪聪明钱布局'
                  : 'Monitor high-volume markets, track smart money moves'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-400">
              {Math.floor(countdown / 60)}:{(countdown % 60).toString().padStart(2, '0')}
            </span>
            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-xl hover:bg-cyan-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              {language === 'zh' ? '刷新' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="flex items-center gap-2 text-sm text-gray-400 mb-1">
              <Fish className="w-4 h-4" />
              {language === 'zh' ? '巨鲸订单' : 'Whale Orders'}
            </div>
            <div className="text-2xl font-bold text-white">{stats.whale_count}</div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-emerald-500/30">
            <div className="flex items-center gap-2 text-sm text-emerald-400 mb-1">
              <TrendingUp className="w-4 h-4" />
              {language === 'zh' ? '看涨信号' : 'Bullish'}
            </div>
            <div className="text-2xl font-bold text-emerald-400">{stats.buy_whales}</div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-rose-500/30">
            <div className="flex items-center gap-2 text-sm text-rose-400 mb-1">
              <TrendingDown className="w-4 h-4" />
              {language === 'zh' ? '看跌信号' : 'Bearish'}
            </div>
            <div className="text-2xl font-bold text-rose-400">{stats.sell_whales}</div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="flex items-center gap-2 text-sm text-gray-400 mb-1">
              <DollarSign className="w-4 h-4" />
              {language === 'zh' ? '总交易量' : 'Total Volume'}
            </div>
            <div className="text-2xl font-bold text-white">{formatValue(stats.total_volume)}</div>
          </div>
        </div>
      )}

      {/* Depth Stats */}
      {stats && (
        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
          <h3 className="font-medium text-white mb-3 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            {language === 'zh' ? '订单簿深度总览' : 'Orderbook Depth Overview'}
          </h3>
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-emerald-400 font-medium">{language === 'zh' ? '看涨金额' : 'Bullish Volume'}</span>
                <span className="text-emerald-400 font-bold">{formatValue(stats.total_bid_depth)}</span>
              </div>
              <div className="h-3 bg-emerald-500/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{
                    width: `${Math.min(100, (stats.total_bid_depth / (stats.total_bid_depth + stats.total_ask_depth)) * 100)}%`
                  }}
                />
              </div>
            </div>
            <div className="flex-1">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-rose-400 font-medium">{language === 'zh' ? '看跌金额' : 'Bearish Volume'}</span>
                <span className="text-rose-400 font-bold">{formatValue(stats.total_ask_depth)}</span>
              </div>
              <div className="h-3 bg-rose-500/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500 rounded-full"
                  style={{
                    width: `${Math.min(100, (stats.total_ask_depth / (stats.total_bid_depth + stats.total_ask_depth)) * 100)}%`
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Threshold Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowThresholdDropdown(!showThresholdDropdown)}
            className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white hover:border-cyan-500/50 transition-colors"
          >
            <DollarSign className="w-4 h-4 text-gray-400" />
            <span>{language === 'zh' ? '阈值' : 'Threshold'}: ${threshold}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showThresholdDropdown ? 'rotate-180' : ''}`} />
          </button>
          {showThresholdDropdown && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowThresholdDropdown(false)} />
              <div className="absolute left-0 mt-2 w-36 bg-[#0A0A0F] rounded-xl shadow-lg border border-white/10 py-1 z-20">
                {thresholdOptions.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => {
                      setThreshold(opt);
                      setShowThresholdDropdown(false);
                    }}
                    className="w-full flex items-center justify-between px-4 py-2 text-sm text-white hover:bg-white/5"
                  >
                    <span>${opt}</span>
                    {threshold === opt && <Check className="w-4 h-4 text-cyan-400" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Side Filter */}
        <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl p-1">
          {(['ALL', 'BUY', 'SELL'] as const).map((side) => (
            <button
              key={side}
              onClick={() => setSideFilter(side)}
              className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                sideFilter === side
                  ? side === 'BUY'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : side === 'SELL'
                    ? 'bg-rose-500/20 text-rose-400'
                    : 'bg-white/10 text-white'
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              {side === 'ALL' ? (language === 'zh' ? '全部' : 'All') :
               side === 'BUY' ? (language === 'zh' ? '看涨' : 'Bullish') :
               (language === 'zh' ? '看跌' : 'Bearish')}
            </button>
          ))}
        </div>

        {/* Results count */}
        <span className="text-sm text-gray-400 ml-auto">
          {filteredWhales.length} {language === 'zh' ? '个结果' : 'results'}
        </span>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
        </div>
      )}

      {/* Whale Orders Grid */}
      {!loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredWhales.map((whale, index) => renderWhaleCard(whale, index))}
        </div>
      )}

      {/* Empty state */}
      {!loading && filteredWhales.length === 0 && (
        <div className="text-center py-12 text-gray-400">
          <Fish className="w-16 h-16 mx-auto mb-4 text-gray-600" />
          <p>{language === 'zh' ? '暂无符合条件的巨鲸订单' : 'No whale orders found'}</p>
          <p className="text-sm mt-2">
            {language === 'zh' ? '尝试降低阈值或更换筛选条件' : 'Try lowering the threshold or changing filters'}
          </p>
        </div>
      )}
    </div>
  );
}
