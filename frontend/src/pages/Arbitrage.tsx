import { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Zap,
  Clock,
  RefreshCw,
  ExternalLink,
  BarChart3,
  Bell,
  Activity,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { getPlatform AUrl } from '../api';

// Types
interface ArbitrageOpportunity {
  type: 'BUY' | 'SELL';
  condition_id: string;
  question: string;
  slug: string;
  event_slug: string;
  yes_price: number;
  no_price: number;
  total: number;
  gross_profit: number;
  net_profit: number;
  max_amount: number;
  liquidity: number;
  url: string;
  detected_at: string;
}

interface NearArbitrageMarket {
  condition_id: string;
  question: string;
  slug: string;
  event_slug: string;
  ask_sum: number;
  bid_sum: number;
  ask_gap: number;
  bid_gap: number;
  liquidity: number;
  url: string;
}

interface ArbitrageStats {
  scan_count: number;
  last_scan_time: string | null;
  scan_duration: number;
  total_markets: number;
  current_opportunities: number;
  near_arbitrage_count: number;
  total_opportunities_found: number;
  is_scanning: boolean;
  config: {
    scan_interval: number;
    market_limit: number;
    min_liquidity: number;
    min_profit_percent: number;
    fee_percent: number;
  };
}

interface ArbitrageData {
  opportunities: ArbitrageOpportunity[];
  near_arbitrage: NearArbitrageMarket[];
  stats: ArbitrageStats;
}

const API_BASE = '/api/v1/arbitrage';

export default function Arbitrage() {
  const { language } = useLanguage();
  const [data, setData] = useState<ArbitrageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(30);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE}/all`);
      if (!response.ok) throw new Error('Failed to fetch');
      const result = await response.json();
      setData(result);
      setError(null);
      setCountdown(30);
    } catch (err) {
      console.error('Failed to fetch arbitrage data:', err);
      setError(language === 'zh' ? '加载数据失败' : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [language]);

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

  const formatPercent = (value: number) => {
    return `${(value * 100).toFixed(2)}%`;
  };

  const formatGap = (value: number) => {
    const prefix = value >= 0 ? '+' : '';
    return `${prefix}${value.toFixed(2)}%`;
  };

  // Separate near arbitrage by type
  const nearBuy = data?.near_arbitrage?.filter(m => m.ask_gap <= 3.0) || [];
  const nearSell = data?.near_arbitrage?.filter(m => m.bid_gap <= 3.0) || [];
  const buyOpportunities = data?.opportunities?.filter(o => o.type === 'BUY') || [];
  const sellOpportunities = data?.opportunities?.filter(o => o.type === 'SELL') || [];

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {language === 'zh' ? '套利雷达' : 'Arbitrage Radar'}
            </h1>
            <p className="text-gray-400 mt-1">
              {language === 'zh' ? 'Platform A 实时套利机会扫描' : 'Platform A real-time arbitrage scanning'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/30">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="text-sm font-medium text-emerald-400">
              {language === 'zh' ? '实时扫描中' : 'Scanning'}
            </span>
          </div>
          <button
            onClick={fetchData}
            className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-all"
          >
            <RefreshCw className={`w-4 h-4 text-gray-400 ${loading ? 'animate-spin' : ''}`} />
            <span className="text-white font-medium">{countdown}s</span>
          </button>
        </div>
      </div>

      {/* Progress Banner */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-cyan-500/20 via-blue-500/20 to-indigo-500/20 border border-cyan-500/30 p-5">
        <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-indigo-500/5"></div>
        <div className="relative">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center justify-center w-11 h-11 bg-cyan-500/20 rounded-xl border border-cyan-500/30">
                <Zap className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <p className="text-gray-400 text-sm">{language === 'zh' ? '扫描进度' : 'Scan Progress'}</p>
                <p className="text-white font-semibold text-lg">
                  {data?.stats?.total_markets || 0} {language === 'zh' ? '个市场' : 'markets'}
                </p>
              </div>
            </div>
            <div className="flex gap-8">
              <div className="text-right">
                <p className="text-gray-500 text-sm">{language === 'zh' ? '扫描次数' : 'Scans'}</p>
                <p className="text-2xl font-bold text-white">{data?.stats?.scan_count || 0}</p>
              </div>
              <div className="text-right">
                <p className="text-gray-500 text-sm">{language === 'zh' ? '上次耗时' : 'Last Duration'}</p>
                <p className="text-2xl font-bold text-cyan-400">{(data?.stats?.scan_duration || 0).toFixed(1)}s</p>
              </div>
            </div>
          </div>
          <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all duration-300" style={{ width: '100%' }}></div>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-all group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-indigo-400" />
            </div>
            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              {language === 'zh' ? '实时' : 'Live'}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-sm text-gray-400">{language === 'zh' ? '扫描市场' : 'Markets Scanned'}</p>
            <p className="text-2xl font-bold text-white mt-1">{data?.stats?.total_markets?.toLocaleString() || 0}</p>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-xs text-gray-500">
              {language === 'zh' ? `按流动性排序前${data?.stats?.config?.market_limit || 200}` : `Top ${data?.stats?.config?.market_limit || 200} by liquidity`}
            </p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-all group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-amber-500/20 text-amber-400 border border-amber-500/30">
              &lt; 3%
            </span>
          </div>
          <div className="mt-3">
            <p className="text-sm text-gray-400">{language === 'zh' ? '接近套利' : 'Near Arbitrage'}</p>
            <p className="text-2xl font-bold text-white mt-1">{data?.stats?.near_arbitrage_count || 0}</p>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-xs text-gray-500">
              {language === 'zh' ? '距离套利点 < 3%' : 'Gap < 3% from arbitrage'}
            </p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-all group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              {language === 'zh' ? '利润' : 'Profit'}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-sm text-gray-400">{language === 'zh' ? '套利机会' : 'Opportunities'}</p>
            <p className="text-2xl font-bold text-emerald-400 mt-1">{data?.stats?.current_opportunities || 0}</p>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-xs text-gray-500">
              {language === 'zh' ? `利润 > ${data?.stats?.config?.min_profit_percent || 0.5}% (扣手续费)` : `Profit > ${data?.stats?.config?.min_profit_percent || 0.5}% (after fees)`}
            </p>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-white/5 border border-white/10 hover:bg-white/[0.07] transition-all group">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-lg bg-rose-500/20 flex items-center justify-center">
              <Bell className="w-5 h-5 text-rose-400" />
            </div>
            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-rose-500/20 text-rose-400 border border-rose-500/30">
              {language === 'zh' ? '累计' : 'Total'}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-sm text-gray-400">{language === 'zh' ? '发现提醒' : 'Alerts Found'}</p>
            <p className="text-2xl font-bold text-white mt-1">{data?.stats?.total_opportunities_found || 0}</p>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-xs text-gray-500">
              {language === 'zh' ? '累计发现套利次数' : 'Total arbitrage opportunities found'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Buy Side Panel */}
        <div className="rounded-xl bg-white/5 border border-white/10 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="font-semibold text-white">{language === 'zh' ? '买入套利' : 'Buy Arbitrage'}</h3>
                <p className="text-xs text-gray-500">Yes Ask + No Ask {language === 'zh' ? '最低' : 'lowest'}</p>
              </div>
            </div>
            <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 text-sm font-medium rounded-lg border border-emerald-500/30">BUY</span>
          </div>

          <div className="p-4 space-y-3 max-h-[500px] overflow-y-auto">
            {/* Actual Opportunities */}
            {buyOpportunities.map((opp) => (
              <div
                key={opp.condition_id}
                className="p-4 bg-emerald-500/10 rounded-xl border border-emerald-500/30 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/20 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>
                <div className="relative">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 pr-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 bg-emerald-500 text-white text-xs font-bold rounded animate-pulse">
                          {language === 'zh' ? '套利机会' : 'ARBITRAGE'}
                        </span>
                      </div>
                      <h4 className="font-medium text-white leading-snug">{opp.question}</h4>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-emerald-400">{opp.net_profit.toFixed(2)}%</p>
                      <p className="text-xs text-gray-500">{language === 'zh' ? '净利润' : 'Net Profit'}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                      <p className="text-xs text-gray-500 mb-1">Yes Ask</p>
                      <p className="text-sm font-semibold text-emerald-400">{formatPercent(opp.yes_price)}</p>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                      <p className="text-xs text-gray-500 mb-1">No Ask</p>
                      <p className="text-sm font-semibold text-rose-400">{formatPercent(opp.no_price)}</p>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                      <p className="text-xs text-gray-500 mb-1">{language === 'zh' ? '总和' : 'Total'}</p>
                      <p className="text-sm font-bold text-emerald-400">{formatPercent(opp.total)}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-emerald-500/20">
                    <div className="flex items-center gap-4 text-xs text-gray-400">
                      <span>{formatCurrency(opp.liquidity)} {language === 'zh' ? '流动性' : 'liquidity'}</span>
                      <span>{formatCurrency(opp.max_amount)} {language === 'zh' ? '可交易' : 'tradeable'}</span>
                    </div>
                    <a
                      href={getPlatform AUrl(opp.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
                    >
                      {language === 'zh' ? '查看市场' : 'View Market'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            ))}

            {/* Near Arbitrage */}
            {nearBuy.map((market) => (
              <div
                key={market.condition_id}
                className="p-4 bg-white/5 rounded-xl border border-white/10 hover:bg-white/[0.07] hover:border-emerald-500/30 transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 pr-4">
                    <h4 className="font-medium text-white leading-snug">{market.question}</h4>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-bold ${market.ask_gap <= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {formatGap(market.ask_gap)}
                    </p>
                    <p className="text-xs text-gray-500">{language === 'zh' ? '差距' : 'Gap'}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">Yes Ask</p>
                    <p className="text-sm font-semibold text-gray-300">{formatPercent(market.ask_sum - (1 - market.bid_sum) / 2)}</p>
                  </div>
                  <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">No Ask</p>
                    <p className="text-sm font-semibold text-gray-300">{formatPercent(1 - (market.ask_sum - (1 - market.bid_sum) / 2))}</p>
                  </div>
                  <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">{language === 'zh' ? '总和' : 'Total'}</p>
                    <p className={`text-sm font-bold ${market.ask_gap <= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {formatPercent(market.ask_sum)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-white/10">
                  <div className="text-xs text-gray-500">
                    {formatCurrency(market.liquidity)} {language === 'zh' ? '流动性' : 'liquidity'}
                  </div>
                  <a
                    href={getPlatform AUrl(market.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    {language === 'zh' ? '查看市场' : 'View'} →
                  </a>
                </div>
              </div>
            ))}

            {buyOpportunities.length === 0 && nearBuy.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <Activity className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p>{language === 'zh' ? '暂无买入套利机会' : 'No buy arbitrage opportunities'}</p>
              </div>
            )}
          </div>
        </div>

        {/* Sell Side Panel */}
        <div className="rounded-xl bg-white/5 border border-white/10 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-rose-500/20 flex items-center justify-center">
                <TrendingDown className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="font-semibold text-white">{language === 'zh' ? '卖出套利' : 'Sell Arbitrage'}</h3>
                <p className="text-xs text-gray-500">Yes Bid + No Bid {language === 'zh' ? '最高' : 'highest'}</p>
              </div>
            </div>
            <span className="px-3 py-1 bg-rose-500/20 text-rose-400 text-sm font-medium rounded-lg border border-rose-500/30">SELL</span>
          </div>

          <div className="p-4 space-y-3 max-h-[500px] overflow-y-auto">
            {/* Actual Opportunities */}
            {sellOpportunities.map((opp) => (
              <div
                key={opp.condition_id}
                className="p-4 bg-rose-500/10 rounded-xl border border-rose-500/30 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-20 h-20 bg-rose-500/20 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>
                <div className="relative">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 pr-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 bg-rose-500 text-white text-xs font-bold rounded animate-pulse">
                          {language === 'zh' ? '套利机会' : 'ARBITRAGE'}
                        </span>
                      </div>
                      <h4 className="font-medium text-white leading-snug">{opp.question}</h4>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-rose-400">{opp.net_profit.toFixed(2)}%</p>
                      <p className="text-xs text-gray-500">{language === 'zh' ? '净利润' : 'Net Profit'}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                      <p className="text-xs text-gray-500 mb-1">Yes Bid</p>
                      <p className="text-sm font-semibold text-emerald-400">{formatPercent(opp.yes_price)}</p>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                      <p className="text-xs text-gray-500 mb-1">No Bid</p>
                      <p className="text-sm font-semibold text-rose-400">{formatPercent(opp.no_price)}</p>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                      <p className="text-xs text-gray-500 mb-1">{language === 'zh' ? '总和' : 'Total'}</p>
                      <p className="text-sm font-bold text-rose-400">{formatPercent(opp.total)}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-rose-500/20">
                    <div className="flex items-center gap-4 text-xs text-gray-400">
                      <span>{formatCurrency(opp.liquidity)} {language === 'zh' ? '流动性' : 'liquidity'}</span>
                      <span>{formatCurrency(opp.max_amount)} {language === 'zh' ? '可交易' : 'tradeable'}</span>
                    </div>
                    <a
                      href={getPlatform AUrl(opp.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
                    >
                      {language === 'zh' ? '查看市场' : 'View Market'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            ))}

            {/* Near Arbitrage */}
            {nearSell.map((market) => (
              <div
                key={market.condition_id}
                className="p-4 bg-white/5 rounded-xl border border-white/10 hover:bg-white/[0.07] hover:border-rose-500/30 transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 pr-4">
                    <h4 className="font-medium text-white leading-snug">{market.question}</h4>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-bold ${market.bid_gap <= 0 ? 'text-rose-400' : 'text-amber-400'}`}>
                      {formatGap(-market.bid_gap)}
                    </p>
                    <p className="text-xs text-gray-500">{language === 'zh' ? '差距' : 'Gap'}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">Yes Bid</p>
                    <p className="text-sm font-semibold text-gray-300">{formatPercent(market.bid_sum / 2)}</p>
                  </div>
                  <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">No Bid</p>
                    <p className="text-sm font-semibold text-gray-300">{formatPercent(market.bid_sum / 2)}</p>
                  </div>
                  <div className="bg-white/5 rounded-lg p-2.5 text-center border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">{language === 'zh' ? '总和' : 'Total'}</p>
                    <p className={`text-sm font-bold ${market.bid_gap <= 0 ? 'text-rose-400' : 'text-amber-400'}`}>
                      {formatPercent(market.bid_sum)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-white/10">
                  <div className="text-xs text-gray-500">
                    {formatCurrency(market.liquidity)} {language === 'zh' ? '流动性' : 'liquidity'}
                  </div>
                  <a
                    href={getPlatform AUrl(market.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    {language === 'zh' ? '查看市场' : 'View'} →
                  </a>
                </div>
              </div>
            ))}

            {sellOpportunities.length === 0 && nearSell.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <Activity className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p>{language === 'zh' ? '暂无卖出套利机会' : 'No sell arbitrage opportunities'}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="text-center text-sm text-gray-500 py-2">
        <p>
          {language === 'zh'
            ? `数据来源: Platform A API | 扫描间隔: ${data?.stats?.config?.scan_interval || 120}秒 | 最小利润阈值: ${data?.stats?.config?.min_profit_percent || 0.5}%`
            : `Data: Platform A API | Interval: ${data?.stats?.config?.scan_interval || 120}s | Min Profit: ${data?.stats?.config?.min_profit_percent || 0.5}%`}
        </p>
      </div>
    </div>
  );
}
