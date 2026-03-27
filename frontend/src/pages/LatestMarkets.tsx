import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  Sparkles,
  TrendingUp,
  ChevronDown,
  Check,
} from 'lucide-react';
import { marketApi } from '../api';
import type { LatestMarketsResponse, PlatformMarkets, LatestMarket } from '../api';
import { useLanguage } from '../i18n';

// Platform config with colors - dark theme
const PLATFORM_CONFIG: Record<string, {
  icon: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  badgeColor: string;
  hoverBg: string;
}> = {
  platform_a: {
    icon: 'P',
    bgColor: 'bg-purple-500/10',
    textColor: 'text-purple-400',
    borderColor: 'border-purple-500/20',
    badgeColor: 'bg-purple-600',
    hoverBg: 'hover:bg-purple-500/20',
  },
  platform_c: {
    icon: 'K',
    bgColor: 'bg-emerald-500/10',
    textColor: 'text-emerald-400',
    borderColor: 'border-emerald-500/20',
    badgeColor: 'bg-emerald-600',
    hoverBg: 'hover:bg-emerald-500/20',
  },
  platform_d: {
    icon: 'L',
    bgColor: 'bg-orange-500/10',
    textColor: 'text-orange-400',
    borderColor: 'border-orange-500/20',
    badgeColor: 'bg-orange-500',
    hoverBg: 'hover:bg-orange-500/20',
  },
  platform_b: {
    icon: 'O',
    bgColor: 'bg-blue-500/10',
    textColor: 'text-blue-400',
    borderColor: 'border-blue-500/20',
    badgeColor: 'bg-blue-500',
    hoverBg: 'hover:bg-blue-500/20',
  },
  platform_e: {
    icon: 'Pr',
    bgColor: 'bg-orange-600/10',
    textColor: 'text-orange-300',
    borderColor: 'border-orange-600/20',
    badgeColor: 'bg-orange-600',
    hoverBg: 'hover:bg-orange-600/20',
  },
};

export default function LatestMarkets() {
  const { language } = useLanguage();
  const [data, setData] = useState<LatestMarketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(60);
  const [limit, setLimit] = useState(10);
  const [showLimitDropdown, setShowLimitDropdown] = useState(false);

  const limitOptions = [
    { value: 5, label: '5' },
    { value: 10, label: '10' },
  ];

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await marketApi.latestMarkets.getMarkets({ limit });
      setData(response);
      setError(null);
      setCountdown(60);
    } catch (err) {
      console.error('Failed to fetch latest markets:', err);
      setError(language === 'zh' ? '加载数据失败，请稍后重试' : 'Failed to load data, please try again');
    } finally {
      setLoading(false);
    }
  }, [language, limit]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto refresh countdown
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

  const formatVolume = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  const formatPercent = (value: number) => `${(value * 100).toFixed(0)}%`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]">
              <Sparkles className="w-5 h-5" />
            </div>
            {language === 'zh' ? '四大平台最新发布' : 'Latest Markets'}
          </h1>
          <p className="text-gray-400 mt-1 text-sm">
            {language === 'zh'
              ? '实时展示 Platform A / Platform C / Platform D / Platform B 最新上线的市场'
              : 'Real-time latest markets from Platform A / Platform C / Platform D / Platform B'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Custom Limit Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowLimitDropdown(!showLimitDropdown)}
              className="flex items-center gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-gray-300 hover:border-indigo-500/50 hover:bg-white/10 transition-all"
            >
              <span className="font-medium text-indigo-400">{limit}</span>
              <span className="text-gray-500">{language === 'zh' ? '条/平台' : '/platform'}</span>
              <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${showLimitDropdown ? 'rotate-180' : ''}`} />
            </button>
            {showLimitDropdown && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setShowLimitDropdown(false)}
                />
                <div className="absolute right-0 mt-2 w-36 bg-[#0A0A0F] rounded-xl shadow-lg border border-white/10 py-1 z-20">
                  {limitOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => {
                        setLimit(option.value);
                        setShowLimitDropdown(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-sm transition-colors ${
                        limit === option.value
                          ? 'bg-indigo-600/20 text-indigo-400'
                          : 'text-gray-400 hover:bg-white/5'
                      }`}
                    >
                      <span className="font-medium">{option.label} {language === 'zh' ? '条' : 'items'}</span>
                      {limit === option.value && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 px-3 py-2 bg-white/5 rounded-xl text-sm text-gray-400 border border-white/10">
            <Clock className="w-4 h-4" />
            <span className="font-medium tabular-nums">{countdown}s</span>
          </div>
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-500 disabled:opacity-50 transition-all shadow-[0_0_15px_rgba(99,102,241,0.3)]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {language === 'zh' ? '刷新' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Platform Icons */}
      <div className="flex gap-2">
        {Object.entries(PLATFORM_CONFIG).map(([key, config]) => (
          <div
            key={key}
            className={`w-10 h-10 rounded-xl ${config.bgColor} ${config.textColor} flex items-center justify-center font-bold text-lg border ${config.borderColor}`}
          >
            {config.icon}
          </div>
        ))}
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-rose-400">
          <AlertTriangle className="w-5 h-5 inline mr-2" />
          {error}
        </div>
      )}

      {/* Stats */}
      {data && (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-xl p-4 border border-white/10 bg-white/5">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
              {language === 'zh' ? '成功平台' : 'Platforms'}
            </div>
            <div className="text-2xl font-bold text-indigo-400">
              {data.stats.successful_platforms}/{data.stats.total_platforms}
            </div>
          </div>
          <div className="rounded-xl p-4 border border-white/10 bg-white/5">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
              {language === 'zh' ? '总市场数' : 'Total Markets'}
            </div>
            <div className="text-2xl font-bold text-white">
              {data.stats.total_markets}
            </div>
          </div>
          <div className="rounded-xl p-4 border border-white/10 bg-white/5">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
              {language === 'zh' ? '更新时间' : 'Updated'}
            </div>
            <div className="text-sm font-medium text-gray-300">
              {new Date(data.last_updated).toLocaleTimeString()}
            </div>
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && !data && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl p-4 border border-white/10 bg-white/5 animate-pulse">
              <div className="h-6 bg-white/10 rounded w-1/3 mb-4"></div>
              <div className="space-y-3">
                {[1, 2, 3, 4].map((j) => (
                  <div key={j} className="h-24 bg-white/5 rounded-lg"></div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Markets Grid - 4 Columns */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.platforms.map((platform) => (
            <PlatformColumn
              key={platform.platform}
              platform={platform}
              language={language}
              formatVolume={formatVolume}
              formatPercent={formatPercent}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Platform Column Component
function PlatformColumn({
  platform,
  language,
  formatVolume,
  formatPercent,
}: {
  platform: PlatformMarkets;
  language: string;
  formatVolume: (value: number) => string;
  formatPercent: (value: number) => string;
}) {
  const config = PLATFORM_CONFIG[platform.platform] || PLATFORM_CONFIG.platform_a;

  return (
    <div className={`rounded-xl border ${config.borderColor} bg-white/5 overflow-hidden`}>
      {/* Platform Header */}
      <div className={`p-3 border-b ${config.borderColor} ${config.bgColor} flex items-center justify-between`}>
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-lg ${config.badgeColor} text-white flex items-center justify-center font-bold`}>
            {config.icon}
          </div>
          <span className={`font-semibold ${config.textColor}`}>{platform.platform_name}</span>
        </div>
        {platform.success ? (
          <span className="text-xs text-emerald-400 font-medium">
            {platform.markets.length} {language === 'zh' ? '个市场' : 'markets'}
          </span>
        ) : (
          <span className="text-xs text-rose-400 font-medium">
            {language === 'zh' ? '加载失败' : 'Failed'}
          </span>
        )}
      </div>

      {/* Markets List */}
      <div className="p-3 space-y-3 max-h-[600px] overflow-y-auto custom-scrollbar">
        {!platform.success ? (
          <div className="text-center text-gray-500 py-8">
            <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-gray-600" />
            <p className="text-sm">{platform.error || 'Error loading data'}</p>
          </div>
        ) : platform.markets.length === 0 ? (
          <div className="text-center text-gray-500 py-8">
            <p className="text-sm">{language === 'zh' ? '暂无市场' : 'No markets'}</p>
          </div>
        ) : (
          platform.markets.map((market) => (
            <MarketCard
              key={market.id}
              market={market}
              platform={platform.platform}
              config={config}
              formatVolume={formatVolume}
              formatPercent={formatPercent}
            />
          ))
        )}
      </div>
    </div>
  );
}

// Market Card Component
function MarketCard({
  market,
  platform,
  config,
  formatVolume,
  formatPercent,
}: {
  market: LatestMarket;
  platform: string;
  config: typeof PLATFORM_CONFIG[string];
  formatVolume: (value: number) => string;
  formatPercent: (value: number) => string;
}) {
  // Generate correct route based on platform
  const getMarketLink = () => {
    if (platform === 'platform_d') {
      return `/platform_d/market/${market.slug || market.id}`;
    }
    if (platform === 'platform_e') {
      return `/market/platform_e/${market.slug || market.id}`;
    }
    return `/market/${platform}/${market.id || market.slug}`;
  };

  // Shared content for both internal and external links
  const cardContent = (
    <>
      {/* Header with Image */}
      <div className="flex items-start gap-3">
        {/* Image */}
        <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-white/10">
          {market.image ? (
            <img
              src={market.image}
              alt=""
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className={`w-full h-full ${config.bgColor} flex items-center justify-center`}>
              <TrendingUp className={`w-5 h-5 ${config.textColor}`} />
            </div>
          )}
          <span className={`absolute -top-1 -left-1 px-1.5 py-0.5 text-[9px] rounded-full ${config.badgeColor} text-white font-bold`}>
            {config.icon}
          </span>
        </div>

        {/* Title & Time */}
        <div className="flex-1 min-w-0">
          <p className="text-xs text-gray-500">
            {platform === 'platform_a' ? 'Platform A' :
             platform === 'platform_c' ? 'Platform C' :
             platform === 'platform_d' ? 'Platform D' : 'Platform B'}
            {market.time_ago && ` · ${market.time_ago}`}
          </p>
          <p className="font-medium text-white text-sm leading-5 line-clamp-2 group-hover:text-indigo-400 transition-colors">
            {market.title}
          </p>
        </div>
      </div>

      {/* Prices */}
      <div className="mt-2 flex items-center gap-3 text-sm">
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          <span className="font-semibold text-emerald-400">Yes {formatPercent(market.yes_price)}</span>
        </div>
        <span className="text-gray-600">/</span>
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-rose-500"></span>
          <span className="font-semibold text-rose-400">No {formatPercent(market.no_price)}</span>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 rounded-full ${config.bgColor} ${config.textColor} font-semibold border ${config.borderColor}`}>
            Vol {formatVolume(market.volume)}
          </span>
          {market.category && (
            <span className="px-2 py-0.5 rounded-full bg-white/5 text-gray-400 border border-white/10">
              {market.category}
            </span>
          )}
        </div>
        <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </>
  );

  // MVE markets (external_only) should open in external site
  if (market.external_only && market.url) {
    return (
      <a
        href={market.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`block p-3 rounded-lg border ${config.borderColor} bg-white/5 ${config.hoverBg} hover:border-white/20 transition-all group`}
      >
        {cardContent}
      </a>
    );
  }

  return (
    <Link
      to={getMarketLink()}
      className={`block p-3 rounded-lg border ${config.borderColor} bg-white/5 ${config.hoverBg} hover:border-white/20 transition-all group`}
    >
      {cardContent}
    </Link>
  );
}
