import { useState, useEffect, useCallback } from 'react';
import {
  Rocket,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  TrendingUp,
  Calendar,
  Search,
  ChevronDown,
  Check,
  Flame,
  Clock,
  BarChart3,
  Layers,
  Filter,
} from 'lucide-react';
import { marketApi } from '../api';
import { useLanguage } from '../i18n';

// Types
interface LaunchMarket {
  market_id: number;
  title: string;
  category: string;
  probability: number;
  volume: number;
  expire_date: string | null;
  image_url: string;
  is_token_launch: boolean;
  yes_token_id: string;
  status: string;
  expire_day?: number;
}

interface CalendarMonth {
  month: string;
  month_key: string;
  markets: LaunchMarket[];
}

interface Stats {
  total_markets: number;
  token_launch_markets: number;
  hot_markets: number;
  total_volume: number;
  categories: Record<string, { count: number; volume: number }>;
  updated_at: string | null;
}

// Dark theme category colors
const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  'L1/L2': { bg: 'bg-purple-500/20', text: 'text-purple-400', border: 'border-purple-500/30' },
  'DeFi': { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
  'GameFi': { bg: 'bg-pink-500/20', text: 'text-pink-400', border: 'border-pink-500/30' },
  'Infra': { bg: 'bg-cyan-500/20', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  'Meme': { bg: 'bg-yellow-500/20', text: 'text-yellow-400', border: 'border-yellow-500/30' },
  'TradFi': { bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  'Other': { bg: 'bg-white/10', text: 'text-gray-400', border: 'border-white/20' },
};

type TabType = 'dashboard' | 'calendar' | 'projects';

export default function Platform BLaunch() {
  const { language } = useLanguage();
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [markets, setMarkets] = useState<LaunchMarket[]>([]);
  const [hotMarkets, setHotMarkets] = useState<LaunchMarket[]>([]);
  const [calendar, setCalendar] = useState<CalendarMonth[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [countdown, setCountdown] = useState(300);

  const categories = ['L1/L2', 'DeFi', 'Infra', 'GameFi', 'Meme', 'TradFi', 'Other'];

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      // Fetch data based on active tab
      const [marketsRes, statsRes] = await Promise.all([
        marketApi.platform_bLaunch.getTokenLaunchMarkets({ limit: 100 }),
        marketApi.platform_bLaunch.getStats(),
      ]);

      setMarkets(marketsRes.markets || []);
      setHotMarkets(marketsRes.hot_markets || []);
      setStats(statsRes);

      // Fetch calendar data
      const calendarRes = await marketApi.platform_bLaunch.getCalendar();
      setCalendar(calendarRes.calendar || []);

      setError(null);
      setCountdown(300);
    } catch (err) {
      console.error('Failed to fetch Platform B Launch data:', err);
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
          return 300;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const formatVolume = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  const formatPercent = (value: number) => `${(value * 100).toFixed(0)}%`;

  const getProbabilityColor = (prob: number) => {
    if (prob >= 0.7) return 'text-emerald-400 bg-emerald-500/20';
    if (prob >= 0.4) return 'text-amber-400 bg-amber-500/20';
    return 'text-rose-400 bg-rose-500/20';
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '-';
    }
  };

  // Filter markets
  const filteredMarkets = markets.filter((m) => {
    const matchesSearch = !searchQuery || m.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = !selectedCategory || m.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // Render market card
  const renderMarketCard = (market: LaunchMarket, compact = false) => {
    const categoryColor = CATEGORY_COLORS[market.category] || CATEGORY_COLORS['Other'];

    return (
      <div
        key={market.market_id}
        className={`bg-white/5 rounded-xl border border-white/10 hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-500/10 transition-all ${compact ? 'p-3' : 'p-4'}`}
      >
        <div className="flex items-start gap-3">
          {market.image_url && !compact && (
            <img
              src={market.image_url}
              alt=""
              className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${categoryColor.bg} ${categoryColor.text}`}>
                {market.category}
              </span>
              {market.probability > 0.5 && (
                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-rose-500/20 text-rose-400 flex items-center gap-1">
                  <Flame className="w-3 h-3" />
                  HOT
                </span>
              )}
            </div>
            <h3 className={`font-medium text-white ${compact ? 'text-sm line-clamp-2' : 'line-clamp-2'}`}>
              {market.title}
            </h3>
            <div className={`flex items-center gap-3 mt-2 ${compact ? 'text-xs' : 'text-sm'}`}>
              <span className={`font-bold px-2 py-0.5 rounded ${getProbabilityColor(market.probability)}`}>
                {market.probability > 0 ? formatPercent(market.probability) : '-'}
              </span>
              <span className="text-gray-400">
                <TrendingUp className="w-3 h-3 inline mr-1" />
                {formatVolume(market.volume)}
              </span>
              {!compact && market.expire_date && (
                <span className="text-gray-500">
                  <Clock className="w-3 h-3 inline mr-1" />
                  {formatDate(market.expire_date)}
                </span>
              )}
            </div>
          </div>
        </div>
        {!compact && (
          <div className="mt-3 pt-3 border-t border-white/5 flex justify-end">
            <a
              href={`https://app.platform_b.trade/detail?topicId=${market.market_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
            >
              {language === 'zh' ? '查看' : 'View'}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>
    );
  };

  // Dashboard Tab
  const renderDashboard = () => (
    <div className="space-y-6">
      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="text-sm text-gray-400 mb-1">
              {language === 'zh' ? '发币市场' : 'Token Markets'}
            </div>
            <div className="text-2xl font-bold text-white">{stats.token_launch_markets}</div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="text-sm text-gray-400 mb-1">
              {language === 'zh' ? '热门市场' : 'Hot Markets'}
            </div>
            <div className="text-2xl font-bold text-rose-400">{stats.hot_markets}</div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="text-sm text-gray-400 mb-1">
              {language === 'zh' ? '总交易量' : 'Total Volume'}
            </div>
            <div className="text-2xl font-bold text-emerald-400">{formatVolume(stats.total_volume)}</div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="text-sm text-gray-400 mb-1">
              {language === 'zh' ? '总市场数' : 'All Markets'}
            </div>
            <div className="text-2xl font-bold text-white">{stats.total_markets}</div>
          </div>
        </div>
      )}

      {/* Hot Markets Section */}
      {hotMarkets.length > 0 && (
        <div>
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Flame className="w-5 h-5 text-rose-400" />
            {language === 'zh' ? '热门发币预测 (概率 > 50%)' : 'Hot Token Launch Predictions (>50%)'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {hotMarkets.slice(0, 6).map((market) => renderMarketCard(market))}
          </div>
        </div>
      )}

      {/* Category Breakdown */}
      {stats && stats.categories && Object.keys(stats.categories).length > 0 && (
        <div>
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-400" />
            {language === 'zh' ? '分类统计' : 'Category Breakdown'}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {Object.entries(stats.categories).map(([cat, data]) => {
              const color = CATEGORY_COLORS[cat] || CATEGORY_COLORS['Other'];
              return (
                <div
                  key={cat}
                  className={`${color.bg} rounded-xl p-4 border ${color.border}`}
                >
                  <div className={`text-sm font-medium ${color.text}`}>{cat}</div>
                  <div className="text-xl font-bold text-white mt-1">{data.count}</div>
                  <div className="text-xs text-gray-400">{formatVolume(data.volume)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* All Token Launch Markets */}
      <div>
        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <Rocket className="w-5 h-5 text-indigo-400" />
          {language === 'zh' ? '全部发币市场' : 'All Token Launch Markets'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {markets.slice(0, 12).map((market) => renderMarketCard(market))}
        </div>
      </div>
    </div>
  );

  // Calendar Tab
  const renderCalendar = () => (
    <div className="space-y-6">
      {calendar.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          {language === 'zh' ? '暂无日历数据' : 'No calendar data available'}
        </div>
      ) : (
        calendar.map((month) => (
          <div key={month.month_key} className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-3">
              <h3 className="text-lg font-bold text-white">{month.month}</h3>
              <p className="text-sm text-indigo-100">
                {month.markets.length} {language === 'zh' ? '个事件' : 'events'}
              </p>
            </div>
            <div className="p-4 space-y-3">
              {month.markets.map((market) => (
                <div
                  key={market.market_id}
                  className="flex items-center gap-4 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
                >
                  <div className="w-12 h-12 rounded-lg bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                    <span className="text-lg font-bold text-indigo-400">{market.expire_day || '?'}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${CATEGORY_COLORS[market.category]?.bg || 'bg-white/10'} ${CATEGORY_COLORS[market.category]?.text || 'text-gray-400'}`}>
                        {market.category}
                      </span>
                    </div>
                    <h4 className="font-medium text-white line-clamp-1">{market.title}</h4>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className={`text-lg font-bold px-2 py-0.5 rounded ${getProbabilityColor(market.probability)}`}>
                      {market.probability > 0 ? formatPercent(market.probability) : '-'}
                    </div>
                    <div className="text-xs text-gray-400">{formatVolume(market.volume)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );

  // Projects Tab
  const renderProjects = () => (
    <div className="space-y-4">
      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder={language === 'zh' ? '搜索项目...' : 'Search projects...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
        </div>
        <div className="relative">
          <button
            onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
            className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white hover:border-indigo-500/50 transition-colors"
          >
            <Filter className="w-4 h-4 text-gray-400" />
            <span>{selectedCategory || (language === 'zh' ? '全部分类' : 'All Categories')}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`} />
          </button>
          {showCategoryDropdown && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowCategoryDropdown(false)} />
              <div className="absolute right-0 mt-2 w-48 bg-[#0A0A0F] rounded-xl shadow-lg border border-white/10 py-1 z-20">
                <button
                  onClick={() => {
                    setSelectedCategory(null);
                    setShowCategoryDropdown(false);
                  }}
                  className="w-full flex items-center justify-between px-4 py-2 text-sm text-white hover:bg-white/5"
                >
                  <span>{language === 'zh' ? '全部分类' : 'All Categories'}</span>
                  {!selectedCategory && <Check className="w-4 h-4 text-indigo-400" />}
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setShowCategoryDropdown(false);
                    }}
                    className="w-full flex items-center justify-between px-4 py-2 text-sm text-white hover:bg-white/5"
                  >
                    <span>{cat}</span>
                    {selectedCategory === cat && <Check className="w-4 h-4 text-indigo-400" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Results count */}
      <div className="text-sm text-gray-400">
        {filteredMarkets.length} {language === 'zh' ? '个结果' : 'results'}
      </div>

      {/* Markets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMarkets.map((market) => renderMarketCard(market))}
      </div>

      {filteredMarkets.length === 0 && (
        <div className="text-center py-12 text-gray-400">
          {language === 'zh' ? '没有找到匹配的市场' : 'No markets found'}
        </div>
      )}
    </div>
  );

  if (error && !loading) {
    return (
      <div className="p-6 flex flex-col items-center justify-center py-12">
        <AlertTriangle className="w-12 h-12 text-amber-400 mb-4" />
        <p className="text-gray-400 mb-4">{error}</p>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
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
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl lg:text-2xl font-bold text-white">
                {language === 'zh' ? 'Platform B 发币情报' : 'Platform B Token Launch'}
              </h1>
              <p className="text-xs lg:text-sm text-gray-400">
                {language === 'zh'
                  ? '追踪发币/空投/TGE/IPO 相关预测市场'
                  : 'Track token launch, airdrop, TGE, IPO predictions'}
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
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              {language === 'zh' ? '刷新' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10 pb-2">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'dashboard'
              ? 'bg-indigo-500/20 text-indigo-400'
              : 'text-gray-400 hover:bg-white/5 hover:text-white'
          }`}
        >
          <BarChart3 className="w-4 h-4 inline mr-2" />
          {language === 'zh' ? '仪表盘' : 'Dashboard'}
        </button>
        <button
          onClick={() => setActiveTab('calendar')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'calendar'
              ? 'bg-indigo-500/20 text-indigo-400'
              : 'text-gray-400 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4 inline mr-2" />
          {language === 'zh' ? '发币日历' : 'Calendar'}
        </button>
        <button
          onClick={() => setActiveTab('projects')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'projects'
              ? 'bg-indigo-500/20 text-indigo-400'
              : 'text-gray-400 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4 inline mr-2" />
          {language === 'zh' ? '项目库' : 'Projects'}
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-indigo-400" />
        </div>
      )}

      {/* Tab Content */}
      {!loading && (
        <>
          {activeTab === 'dashboard' && renderDashboard()}
          {activeTab === 'calendar' && renderCalendar()}
          {activeTab === 'projects' && renderProjects()}
        </>
      )}
    </div>
  );
}
