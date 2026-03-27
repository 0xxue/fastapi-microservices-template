import { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  TrendingUp,
  TrendingDown,
  Zap,
  AlertTriangle,
  Clock,
  RefreshCw,
  ExternalLink,
  BarChart3,
  Scale,
  Flame,
} from 'lucide-react';
import { marketApi, getPlatform AUrl } from '../api';
import type { AnomalyEvent, MarketRadarResponse } from '../api';
import { useLanguage } from '../i18n';

// Anomaly type config - dark theme
const ANOMALY_CONFIG: Record<string, { icon: string; color: string; bgColor: string }> = {
  volume_spike: { icon: '📈', color: 'text-emerald-400', bgColor: 'bg-emerald-500/20 border-emerald-500/30' },
  whale_trade: { icon: '🐋', color: 'text-blue-400', bgColor: 'bg-blue-500/20 border-blue-500/30' },
  imbalance: { icon: '⚖️', color: 'text-amber-400', bgColor: 'bg-amber-500/20 border-amber-500/30' },
  price_move: { icon: '💹', color: 'text-pink-400', bgColor: 'bg-pink-500/20 border-pink-500/30' },
  high_frequency: { icon: '⚡', color: 'text-red-400', bgColor: 'bg-red-500/20 border-red-500/30' },
};

// Market type config - dark theme
const MARKET_TYPE_CONFIG: Record<string, { color: string }> = {
  short_term: { color: 'bg-blue-500/20 text-blue-400 border border-blue-500/30' },
  sports: { color: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' },
  general: { color: 'bg-purple-500/20 text-purple-400 border border-purple-500/30' },
};

export default function MarketRadar() {
  const { t, language } = useLanguage();
  const [data, setData] = useState<MarketRadarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(30);

  // Filters
  const [timeRange, setTimeRange] = useState<'1h' | '6h' | '24h' | 'all'>('1h');
  const [anomalyType, setAnomalyType] = useState<string>('');
  const [minScore, setMinScore] = useState<number>(0);
  const [marketType, setMarketType] = useState<'short_term' | 'sports' | 'general' | 'all'>('all');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await marketApi.marketRadar.getEvents({
        time_range: timeRange,
        anomaly_type: anomalyType || undefined,
        min_score: minScore,
        market_type: marketType,
        limit: 100,
      });
      setData(response);
      setError(null);
      setCountdown(30);
    } catch (err) {
      console.error('Failed to fetch market radar data:', err);
      setError(t.marketRadar.error);
    } finally {
      setLoading(false);
    }
  }, [timeRange, anomalyType, minScore, marketType, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto refresh countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchData();
          return 30;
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

  const formatTimeAgo = (timestamp: number) => {
    const now = Date.now() / 1000;
    const diff = now - timestamp;
    if (diff < 60) return language === 'zh' ? '刚刚' : 'Just now';
    if (diff < 3600) return language === 'zh' ? `${Math.floor(diff / 60)}分钟前` : `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return language === 'zh' ? `${Math.floor(diff / 3600)}小时前` : `${Math.floor(diff / 3600)}h ago`;
    return language === 'zh' ? `${Math.floor(diff / 86400)}天前` : `${Math.floor(diff / 86400)}d ago`;
  };

  const getScoreColor = (score: number) => {
    if (score >= 70) return 'text-red-400 bg-red-500/20 border border-red-500/30';
    if (score >= 40) return 'text-amber-400 bg-amber-500/20 border border-amber-500/30';
    return 'text-gray-400 bg-white/10 border border-white/10';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 70) return language === 'zh' ? '强' : 'Strong';
    if (score >= 40) return language === 'zh' ? '中' : 'Medium';
    return language === 'zh' ? '弱' : 'Weak';
  };

  const getSentimentIcon = (label: string) => {
    switch (label) {
      case 'bullish': return '🚀';
      case 'slightly_bullish': return '📈';
      case 'bearish': return '📉';
      case 'slightly_bearish': return '⬇️';
      default: return '➡️';
    }
  };

  const getSentimentLabel = (label: string) => {
    const labels: Record<string, { zh: string; en: string }> = {
      bullish: { zh: '强烈看涨', en: 'Strongly Bullish' },
      slightly_bullish: { zh: '偏向看涨', en: 'Slightly Bullish' },
      bearish: { zh: '强烈看跌', en: 'Strongly Bearish' },
      slightly_bearish: { zh: '偏向看跌', en: 'Slightly Bearish' },
      neutral: { zh: '中性', en: 'Neutral' },
    };
    return labels[label]?.[language] || label;
  };

  const getSentimentColor = (label: string) => {
    if (label.includes('bullish')) return 'text-emerald-400';
    if (label.includes('bearish')) return 'text-red-400';
    return 'text-gray-400';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Activity className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {t.marketRadar.title}
            </h1>
            <p className="text-gray-400 mt-1">{t.marketRadar.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10">
            <Clock className="w-4 h-4 text-indigo-400" />
            <span className="text-white font-medium">{countdown}s</span>
          </div>
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 transition-all shadow-lg shadow-indigo-500/30"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {t.marketRadar.refresh}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl p-4 bg-white/5 border border-white/10 space-y-4">
        {/* Time Range */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-gray-400 min-w-[70px]">
            {t.marketRadar.timeRange}:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: '1h', label: `1${language === 'zh' ? '小时' : 'h'}` },
              { value: '6h', label: `6${language === 'zh' ? '小时' : 'h'}` },
              { value: '24h', label: `24${language === 'zh' ? '小时' : 'h'}` },
              { value: 'all', label: language === 'zh' ? '全部' : 'All' },
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={() => setTimeRange(opt.value as typeof timeRange)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  timeRange === opt.value
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                    : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Anomaly Type */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-gray-400 min-w-[70px]">
            {t.marketRadar.anomalyType}:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: '', label: language === 'zh' ? '全部' : 'All', icon: '📊' },
              { value: 'volume_spike', label: t.marketRadar.anomalies.volumeSpike, icon: '📈' },
              { value: 'whale_trade', label: t.marketRadar.anomalies.whaleTrade, icon: '🐋' },
              { value: 'imbalance', label: t.marketRadar.anomalies.imbalance, icon: '⚖️' },
              { value: 'price_move', label: t.marketRadar.anomalies.priceMove, icon: '💹' },
              { value: 'high_frequency', label: t.marketRadar.anomalies.highFrequency, icon: '⚡' },
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={() => setAnomalyType(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  anomalyType === opt.value
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                    : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
              >
                {opt.icon} {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Min Score & Market Type */}
        <div className="flex flex-wrap gap-6">
          {/* Min Score */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-gray-400 min-w-[70px]">
              {t.marketRadar.minScore}:
            </span>
            <div className="flex gap-1.5">
              {[
                { value: 0, label: language === 'zh' ? '全部' : 'All' },
                { value: 40, label: '40+' },
                { value: 70, label: '70+' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setMinScore(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    minScore === opt.value
                      ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white border border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Market Type */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-gray-400 min-w-[70px]">
              {t.marketRadar.marketType}:
            </span>
            <div className="flex gap-1.5">
              {[
                { value: 'all', label: language === 'zh' ? '全部' : 'All' },
                { value: 'short_term', label: t.marketRadar.marketTypes.shortTerm },
                { value: 'sports', label: t.marketRadar.marketTypes.sports },
                { value: 'general', label: t.marketRadar.marketTypes.general },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setMarketType(opt.value as typeof marketType)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    marketType === opt.value
                      ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white border border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5" />
          {error}
        </div>
      )}

      {/* Stats Cards */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-colors">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center">
                <BarChart3 className="w-4 h-4 text-indigo-400" />
              </div>
              {t.marketRadar.stats.marketsAnalyzed}
            </div>
            <div className="text-2xl font-bold text-white">
              {data.stats.markets_analyzed}
            </div>
          </div>
          <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-colors">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
              <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
                <Zap className="w-4 h-4 text-purple-400" />
              </div>
              {t.marketRadar.stats.totalEvents}
            </div>
            <div className="text-2xl font-bold text-white">
              {data.total_count}
            </div>
          </div>
          <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-colors">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                <Scale className="w-4 h-4 text-emerald-400" />
              </div>
              {t.marketRadar.stats.totalVolume}
            </div>
            <div className="text-2xl font-bold text-emerald-400">
              {formatCurrency(data.stats.total_volume)}
            </div>
          </div>
          <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-colors">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-2">
              <div className="w-8 h-8 rounded-lg bg-red-500/20 flex items-center justify-center">
                <Flame className="w-4 h-4 text-red-400" />
              </div>
              {t.marketRadar.stats.strongSignals}
            </div>
            <div className="text-2xl font-bold text-red-400">
              {data.events.filter(e => e.score >= 70).length}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Event Feed */}
        <div className="lg:col-span-2 rounded-xl bg-white/5 border border-white/10 overflow-hidden">
          <div className="p-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-indigo-400" />
              {t.marketRadar.eventFeed}
            </h2>
            <span className="text-sm text-gray-400 px-2 py-1 rounded-lg bg-white/5">
              {data?.events.length || 0} {language === 'zh' ? '个事件' : 'events'}
            </span>
          </div>
          <div className="divide-y divide-white/5 max-h-[600px] overflow-y-auto">
            {loading && !data ? (
              <div className="p-8 text-center text-gray-400">
                <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-indigo-400" />
                {t.marketRadar.loading}
              </div>
            ) : data?.events.length === 0 ? (
              <div className="p-8 text-center text-gray-400">
                {t.marketRadar.noEvents}
              </div>
            ) : (
              data?.events.map((event) => (
                <EventItem
                  key={event.id}
                  event={event}
                  language={language}
                  formatCurrency={formatCurrency}
                  formatTimeAgo={formatTimeAgo}
                  getScoreColor={getScoreColor}
                  getScoreLabel={getScoreLabel}
                  t={t}
                />
              ))
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Market Sentiment */}
          {data && (
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-400" />
                {t.marketRadar.sentiment.title}
              </h3>
              <div className="text-center mb-4">
                <span className="text-4xl">{getSentimentIcon(data.sentiment.label)}</span>
                <div className={`text-lg font-bold mt-2 ${getSentimentColor(data.sentiment.label)}`}>
                  {getSentimentLabel(data.sentiment.label)}
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-emerald-400">{t.marketRadar.sentiment.buy} {data.sentiment.buy_pct}%</span>
                  <span className="text-red-400">{t.marketRadar.sentiment.sell} {data.sentiment.sell_pct}%</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400"
                    style={{ width: `${data.sentiment.buy_pct}%` }}
                  />
                  <div
                    className="h-full bg-gradient-to-r from-red-400 to-red-500"
                    style={{ width: `${data.sentiment.sell_pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-gray-500">
                  <span>{data.sentiment.buy_count} {language === 'zh' ? '事件' : 'events'}</span>
                  <span>{data.sentiment.sell_count} {language === 'zh' ? '事件' : 'events'}</span>
                </div>
                <div className="pt-3 border-t border-white/10 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">{t.marketRadar.sentiment.buyVolume}</span>
                    <span className="text-emerald-400 font-medium">{formatCurrency(data.sentiment.buy_volume)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">{t.marketRadar.sentiment.sellVolume}</span>
                    <span className="text-red-400 font-medium">{formatCurrency(data.sentiment.sell_volume)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Anomaly Types */}
          {data && (
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-indigo-400" />
                {t.marketRadar.anomalyDistribution}
              </h3>
              <div className="space-y-3">
                {Object.entries(data.stats.anomaly_types)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => {
                    const total = Object.values(data.stats.anomaly_types).reduce((a, b) => a + b, 0);
                    const pct = total > 0 ? (count / total * 100) : 0;
                    const config = ANOMALY_CONFIG[type];
                    return (
                      <div key={type} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span>{config?.icon || '•'}</span>
                          <span className="text-sm text-gray-300">
                            {t.marketRadar.anomalies[type as keyof typeof t.marketRadar.anomalies] || type}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-500">{pct.toFixed(0)}%</span>
                          <span className={`text-sm font-medium ${config?.color || 'text-gray-400'}`}>{count}</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Market Types */}
          {data && (
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-400" />
                {t.marketRadar.marketTypeDistribution}
              </h3>
              <div className="space-y-3">
                {Object.entries(data.stats.market_types)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => {
                    const total = Object.values(data.stats.market_types).reduce((a, b) => a + b, 0);
                    const pct = total > 0 ? (count / total * 100) : 0;
                    return (
                      <div key={type}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-gray-300">
                            {t.marketRadar.marketTypes[type as keyof typeof t.marketRadar.marketTypes] || type}
                          </span>
                          <span className="font-medium text-white">{count}</span>
                        </div>
                        <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Event Item Component
function EventItem({
  event,
  language,
  formatCurrency,
  formatTimeAgo,
  getScoreColor,
  getScoreLabel: _getScoreLabel,
  t,
}: {
  event: AnomalyEvent;
  language: string;
  formatCurrency: (value: number) => string;
  formatTimeAgo: (timestamp: number) => string;
  getScoreColor: (score: number) => string;
  getScoreLabel: (score: number) => string;
  t: ReturnType<typeof useLanguage>['t'];
}) {
  const marketTypeConfig = MARKET_TYPE_CONFIG[event.market_type] || MARKET_TYPE_CONFIG.general;

  // Background based on score
  const getBgClass = () => {
    if (event.score >= 70) return 'bg-red-500/5 hover:bg-red-500/10';
    if (event.score >= 40) return 'bg-amber-500/5 hover:bg-amber-500/10';
    return 'hover:bg-white/5';
  };

  return (
    <div className={`p-4 transition-colors ${getBgClass()}`}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${getScoreColor(event.score)}`}>
              {event.score}{language === 'zh' ? '分' : 'pt'}
            </span>
            <a
              href={getPlatform AUrl(`/event/${event.market_slug}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-white hover:text-indigo-400 truncate flex items-center gap-1 transition-colors"
            >
              {event.market.length > 50 ? event.market.slice(0, 50) + '...' : event.market}
              <ExternalLink className="w-3 h-3 flex-shrink-0 opacity-50" />
            </a>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs px-2 py-0.5 rounded-full ${marketTypeConfig.color}`}>
              {t.marketRadar.marketTypes[event.market_type as keyof typeof t.marketRadar.marketTypes] || event.market_type}
            </span>
            {event.anomalies.map((type) => {
              const config = ANOMALY_CONFIG[type];
              return (
                <span
                  key={type}
                  className={`text-xs px-2 py-0.5 rounded-full border ${config?.bgColor || 'bg-white/10 border-white/20 text-gray-400'} ${config?.color || ''}`}
                >
                  {config?.icon} {t.marketRadar.anomalies[type as keyof typeof t.marketRadar.anomalies] || type}
                </span>
              );
            })}
          </div>
        </div>
        <span className="text-xs text-gray-500 whitespace-nowrap">
          {formatTimeAgo(event.timestamp)}
        </span>
      </div>
      <div className="flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-3">
          <span title={language === 'zh' ? '5分钟窗口内的总成交金额' : 'Total volume in 5min window'}>
            💰 <span className="text-gray-300">{formatCurrency(event.total_volume)}</span>
          </span>
          <span className={event.is_buy ? 'text-emerald-400' : 'text-red-400'}>
            {event.is_buy ? (
              <><TrendingUp className="w-3 h-3 inline" /> {language === 'zh' ? '买入主导' : 'Buy Dominant'}</>
            ) : (
              <><TrendingDown className="w-3 h-3 inline" /> {language === 'zh' ? '卖出主导' : 'Sell Dominant'}</>
            )}
          </span>
          {event.price_change && (
            <span
              className={event.price_change.direction === 'up' ? 'text-emerald-400' : event.price_change.direction === 'down' ? 'text-red-400' : 'text-gray-500'}
              title={language === 'zh' ? `信号后5分钟价格变化` : 'Price change 5min after signal'}
            >
              {event.price_change.direction === 'up' ? '↑' : event.price_change.direction === 'down' ? '↓' : '→'}
              {Math.abs(event.price_change.change).toFixed(1)}%
            </span>
          )}
        </div>
        <span className="text-indigo-400" title={language === 'zh' ? '成交量是该市场平均水平的倍数' : 'Volume multiple vs average'}>
          {event.volume_ratio.toFixed(1)}x {language === 'zh' ? '均值' : 'avg'}
        </span>
      </div>
    </div>
  );
}
