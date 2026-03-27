import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  AlertTriangle,
  Timer,
  TrendingUp,
  DollarSign,
  ExternalLink,
  RefreshCw,
  Filter,
  Search,
} from 'lucide-react';
import { marketApi, getPlatform AUrl } from '../api';
import type { LastChanceResponse, LastChanceMarket } from '../api';
import { useLanguage } from '../i18n';

export default function LastChance() {
  const { language } = useLanguage();
  const [data, setData] = useState<LastChanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(60);

  // Filters
  const [urgencyFilter, setUrgencyFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await marketApi.lastChance.getMarkets({
        urgency: urgencyFilter === 'all' ? undefined : urgencyFilter as any,
        search: searchQuery || undefined,
        limit: 100,
      });
      setData(response);
      setError(null);
      setCountdown(60);
    } catch (err) {
      console.error('Failed to fetch last chance data:', err);
      setError(language === 'zh' ? '加载数据失败' : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [urgencyFilter, searchQuery, language]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto refresh & countdown update
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchData();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const formatCurrency = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  const getUrgencyStyle = (level: string) => {
    switch (level) {
      case 'critical':
        return 'bg-rose-500/10 border-rose-500/30 hover:border-rose-500/50';
      case 'urgent':
        return 'bg-orange-500/10 border-orange-500/30 hover:border-orange-500/50';
      case 'soon':
        return 'bg-amber-500/10 border-amber-500/30 hover:border-amber-500/50';
      default:
        return 'bg-white/5 border-white/10 hover:border-white/20';
    }
  };

  const getUrgencyBadge = (level: string) => {
    switch (level) {
      case 'critical':
        return 'bg-rose-500 text-white animate-pulse shadow-[0_0_10px_rgba(244,63,94,0.5)]';
      case 'urgent':
        return 'bg-orange-500 text-white';
      case 'soon':
        return 'bg-amber-500 text-black';
      default:
        return 'bg-gray-600 text-white';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-orange-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(244,63,94,0.4)]">
              <Timer className="w-5 h-5" />
            </div>
            {language === 'zh' ? '即将结束' : 'Last Chance'}
          </h1>
          <p className="text-gray-400 mt-1 text-sm">
            {language === 'zh' ? '追踪即将到期的市场，抓住最后机会' : 'Track ending markets, seize last opportunities'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-white/5 rounded-xl text-sm text-gray-400 border border-white/10">
            <Clock className="w-4 h-4" />
            <span className="font-medium tabular-nums">{countdown}s</span>
          </div>
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl hover:bg-rose-500 disabled:opacity-50 transition-all shadow-[0_0_15px_rgba(244,63,94,0.3)]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {language === 'zh' ? '刷新' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl p-4 border border-white/10 bg-white/5">
            <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
              <Clock className="w-4 h-4" />
              {language === 'zh' ? '活跃市场' : 'Active Markets'}
            </div>
            <div className="text-2xl font-bold text-white">{data.stats.total}</div>
          </div>
          <div className="rounded-xl p-4 border border-rose-500/30 bg-rose-500/10">
            <div className="flex items-center gap-2 text-rose-400 text-xs mb-1">
              <AlertTriangle className="w-4 h-4" />
              {language === 'zh' ? '紧急 (1h内)' : 'Critical (< 1h)'}
            </div>
            <div className="text-2xl font-bold text-rose-400">{data.stats.critical}</div>
          </div>
          <div className="rounded-xl p-4 border border-orange-500/30 bg-orange-500/10">
            <div className="flex items-center gap-2 text-orange-400 text-xs mb-1">
              <Timer className="w-4 h-4" />
              {language === 'zh' ? '24小时内' : '< 24 hours'}
            </div>
            <div className="text-2xl font-bold text-orange-400">{data.stats.urgent}</div>
          </div>
          <div className="rounded-xl p-4 border border-amber-500/30 bg-amber-500/10">
            <div className="flex items-center gap-2 text-amber-400 text-xs mb-1">
              <Clock className="w-4 h-4" />
              {language === 'zh' ? '7天内' : '< 7 days'}
            </div>
            <div className="text-2xl font-bold text-amber-400">{data.stats.soon}</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl p-4 border border-white/10 bg-white/5">
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Urgency Filter Buttons */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-500" />
            <div className="flex gap-1.5">
              {[
                { value: 'all', label: language === 'zh' ? '全部' : 'All', color: 'gray' },
                { value: 'critical', label: language === 'zh' ? '紧急' : 'Critical', color: 'rose' },
                { value: 'urgent', label: language === 'zh' ? '24h内' : '<24h', color: 'orange' },
                { value: 'soon', label: language === 'zh' ? '7天内' : '<7d', color: 'amber' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setUrgencyFilter(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    urgencyFilter === opt.value
                      ? opt.color === 'rose' ? 'bg-rose-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.4)]'
                        : opt.color === 'orange' ? 'bg-orange-500 text-white shadow-[0_0_10px_rgba(249,115,22,0.4)]'
                        : opt.color === 'amber' ? 'bg-amber-500 text-black shadow-[0_0_10px_rgba(245,158,11,0.4)]'
                        : 'bg-white/20 text-white'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search */}
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'zh' ? '搜索市场...' : 'Search markets...'}
                className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500/50"
              />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-rose-400">
          <AlertTriangle className="w-5 h-5 inline mr-2" />
          {error}
        </div>
      )}

      {/* Markets Grid */}
      <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
        <div className="p-3 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Timer className="w-5 h-5 text-rose-400" />
            {language === 'zh' ? '即将结束的市场' : 'Ending Markets'}
          </h2>
          <span className="text-sm text-gray-400">
            {data?.total_count || 0} {language === 'zh' ? '个市场' : 'markets'}
          </span>
        </div>

        {loading && !data ? (
          <div className="p-8 text-center text-gray-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2" />
            {language === 'zh' ? '加载中...' : 'Loading...'}
          </div>
        ) : data?.markets.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            {language === 'zh' ? '暂无即将结束的市场' : 'No ending markets found'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
            {data?.markets.map((market) => (
              <MarketCard key={market.id} market={market} language={language} formatCurrency={formatCurrency} getUrgencyStyle={getUrgencyStyle} getUrgencyBadge={getUrgencyBadge} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Market Card Component
function MarketCard({
  market,
  language,
  formatCurrency,
  getUrgencyStyle,
  getUrgencyBadge,
}: {
  market: LastChanceMarket;
  language: string;
  formatCurrency: (value: number) => string;
  getUrgencyStyle: (level: string) => string;
  getUrgencyBadge: (level: string) => string;
}) {
  // Live countdown state
  const [countdown, setCountdown] = useState(market.countdown);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev.total_seconds <= 0) return prev;
        const newTotal = prev.total_seconds - 1;
        const days = Math.floor(newTotal / 86400);
        const hours = Math.floor((newTotal % 86400) / 3600);
        const minutes = Math.floor((newTotal % 3600) / 60);
        const seconds = newTotal % 60;
        return { ...prev, days, hours, minutes, seconds, total_seconds: newTotal };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <a
      href={getPlatform AUrl(`/event/${market.slug}`)}
      target="_blank"
      rel="noopener noreferrer"
      className={`block p-4 rounded-xl border transition-all hover:shadow-lg group ${getUrgencyStyle(market.urgency.level)}`}
    >
      {/* Urgency Badge */}
      <div className="flex items-center justify-between mb-3">
        <span className={`text-xs font-bold px-2 py-1 rounded ${getUrgencyBadge(market.urgency.level)}`}>
          {language === 'zh' ? market.urgency.label : market.urgency.label_en}
        </span>
        {market.category && (
          <span className="text-xs text-gray-400 bg-white/5 border border-white/10 px-2 py-1 rounded">
            {market.category}
          </span>
        )}
      </div>

      {/* Question */}
      <h3 className="font-medium text-white mb-3 line-clamp-2 min-h-[2.5rem] group-hover:text-rose-300 transition-colors">
        {market.question}
      </h3>

      {/* Countdown */}
      <div className="grid grid-cols-4 gap-2 mb-3">
        {countdown.days > 0 && (
          <div className="text-center bg-white/5 border border-white/10 rounded-lg py-2">
            <div className="text-lg font-bold text-white tabular-nums">{countdown.days}</div>
            <div className="text-xs text-gray-500">{language === 'zh' ? '天' : 'd'}</div>
          </div>
        )}
        <div className="text-center bg-white/5 border border-white/10 rounded-lg py-2">
          <div className="text-lg font-bold text-white tabular-nums">{countdown.hours.toString().padStart(2, '0')}</div>
          <div className="text-xs text-gray-500">{language === 'zh' ? '时' : 'h'}</div>
        </div>
        <div className="text-center bg-white/5 border border-white/10 rounded-lg py-2">
          <div className="text-lg font-bold text-white tabular-nums">{countdown.minutes.toString().padStart(2, '0')}</div>
          <div className="text-xs text-gray-500">{language === 'zh' ? '分' : 'm'}</div>
        </div>
        <div className="text-center bg-white/5 border border-white/10 rounded-lg py-2">
          <div className="text-lg font-bold text-white tabular-nums">{countdown.seconds.toString().padStart(2, '0')}</div>
          <div className="text-xs text-gray-500">{language === 'zh' ? '秒' : 's'}</div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div>
          <div className="flex items-center justify-center gap-1 text-gray-500 mb-1">
            <TrendingUp className="w-3 h-3" />
            <span>Yes</span>
          </div>
          <div className="font-bold text-emerald-400">{(market.price * 100).toFixed(0)}%</div>
        </div>
        <div>
          <div className="flex items-center justify-center gap-1 text-gray-500 mb-1">
            <DollarSign className="w-3 h-3" />
            <span>{language === 'zh' ? '流动性' : 'Liq'}</span>
          </div>
          <div className="font-bold text-white">{formatCurrency(market.liquidity)}</div>
        </div>
        <div>
          <div className="flex items-center justify-center gap-1 text-gray-500 mb-1">
            <DollarSign className="w-3 h-3" />
            <span>{language === 'zh' ? '交易量' : 'Vol'}</span>
          </div>
          <div className="font-bold text-white">{formatCurrency(market.volume)}</div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-gray-500">
        <span>{market.end_date_formatted}</span>
        <span className="flex items-center gap-1 text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity">
          {language === 'zh' ? '查看' : 'View'}
          <ExternalLink className="w-3 h-3" />
        </span>
      </div>
    </a>
  );
}
