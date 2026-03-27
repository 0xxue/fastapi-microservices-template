import { useState, useEffect } from 'react';
import {
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  ExternalLink,
  Star,
  AlertTriangle,
  BarChart3,
  Info,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useLanguage } from '../i18n';
import { getPlatform AUrl } from '../api';

interface PlatformOdds {
  away: number | null;
  home: number | null;
  url?: string;
  bookmakers?: { name: string; key: string }[];
}

interface GameComparison {
  away_team: string;
  home_team: string;
  away_code: string;
  home_code: string;
  away_logo: string;
  home_logo: string;
  platform_a: PlatformOdds;
  platform_c: PlatformOdds;
  odds_api: PlatformOdds | null;
  diff: {
    away: number;
    home: number;
    max: number;
  };
  trend: {
    direction: 'increasing' | 'decreasing' | 'stable';
    value: number;
  };
  price_change: {
    platform_a: { away: number; home: number };
    platform_c: { away: number; home: number };
  };
  arbitrage_score: number;
  game_time: string;
}

interface OddsData {
  success: boolean;
  sport: string;
  timestamp: string;
  dates: {
    today: string;
    tomorrow: string;
  };
  stats: {
    total_games: number;
    today_games: number;
    tomorrow_games: number;
    platform_a_total: number;
    platform_c_total: number;
    odds_api_total: number;
    matched: number;
  };
  games: {
    today: GameComparison[];
    tomorrow: GameComparison[];
    all: GameComparison[];
  };
}

const API_BASE = import.meta.env.VITE_API_BASE || '';

export default function OddsCompare() {
  const { language } = useLanguage();
  const [data, setData] = useState<OddsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [view, setView] = useState<'all' | 'today' | 'tomorrow'>('all');
  const [minScore, setMinScore] = useState(0);

  const fetchData = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE}/api/v1/odds-compare/nba?include_odds_api=true`);
      const result = await response.json();

      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
        setError(null);
        setLastUpdate(new Date());
      }
    } catch (err) {
      setError('Failed to fetch odds data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const getDiffClass = (diff: number) => {
    if (diff >= 5) return 'text-rose-400 bg-rose-500/20';
    if (diff >= 2) return 'text-amber-400 bg-amber-500/20';
    return 'text-emerald-400 bg-emerald-500/20';
  };

  const getScoreColor = (score: number) => {
    if (score >= 70) return 'from-amber-500 to-orange-500';
    if (score >= 40) return 'from-purple-500 to-pink-500';
    return 'from-slate-500 to-slate-600';
  };

  const getTrendIcon = (direction: string) => {
    if (direction === 'increasing') return <TrendingUp className="w-4 h-4 text-rose-400" />;
    if (direction === 'decreasing') return <TrendingDown className="w-4 h-4 text-emerald-400" />;
    return <Minus className="w-4 h-4 text-gray-500" />;
  };

  const filteredGames = data
    ? (view === 'today'
        ? data.games.today
        : view === 'tomorrow'
        ? data.games.tomorrow
        : data.games.all
      ).filter((game) => game.arbitrage_score >= minScore)
    : [];

  const maxDiff = filteredGames.length > 0
    ? Math.max(...filteredGames.map((g) => g.diff.max))
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl p-6 border border-white/10 bg-white/5 backdrop-blur-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]">
                <BarChart3 className="w-5 h-5" />
              </div>
              {language === 'zh' ? '多平台赔率对比' : 'Multi-Platform Odds Compare'}
            </h1>
            <p className="text-gray-400 mt-1 text-sm">
              {language === 'zh'
                ? 'Platform A vs Platform C vs 传统博彩 - NBA 赔率实时对比'
                : 'Platform A vs Platform C vs Sportsbooks - Real-time NBA Odds Comparison'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Platform Badges */}
            <div className="hidden md:flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-full text-xs font-semibold border border-indigo-500/50 text-indigo-400 bg-indigo-500/10">
                Platform A
              </span>
              <span className="px-3 py-1.5 rounded-full text-xs font-semibold border border-emerald-500/50 text-emerald-400 bg-emerald-500/10">
                Platform C
              </span>
              <span className="px-3 py-1.5 rounded-full text-xs font-semibold border border-amber-500/50 text-amber-400 bg-amber-500/10">
                Odds API
              </span>
            </div>

            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-500 transition-colors disabled:opacity-50 shadow-[0_0_15px_rgba(99,102,241,0.3)]"
            >
              <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
              {language === 'zh' ? '刷新' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Stats */}
        {data && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
            <div className="bg-white/5 rounded-xl p-4 text-center border border-white/5">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
                {language === 'zh' ? '匹配比赛' : 'Matched Games'}
              </div>
              <div className="text-2xl font-bold text-white">{data.stats.matched}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-4 text-center border border-white/5">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Platform A</div>
              <div className="text-2xl font-bold text-indigo-400">{data.stats.platform_a_total}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-4 text-center border border-white/5">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Platform C</div>
              <div className="text-2xl font-bold text-emerald-400">{data.stats.platform_c_total}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-4 text-center border border-white/5">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Odds API</div>
              <div className="text-2xl font-bold text-amber-400">{data.stats.odds_api_total}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-4 text-center border border-white/5">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
                {language === 'zh' ? '最大差异' : 'Max Diff'}
              </div>
              <div className="text-2xl font-bold text-rose-400">{maxDiff.toFixed(1)}%</div>
            </div>
          </div>
        )}

        {/* Odds API Info Tip */}
        {data && data.stats.odds_api_total > 0 && filteredGames.filter(g => g.odds_api).length === 0 && (
          <div className="mt-4 flex items-start gap-3 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl">
            <Info className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-300/80">
              {language === 'zh' ? (
                <>
                  <span className="font-medium text-amber-300">Odds API</span> 只提供即将开始的比赛赔率（通常为接下来12小时内）。
                  当预测市场的比赛临近开赛时，传统博彩赔率将自动显示。
                </>
              ) : (
                <>
                  <span className="font-medium text-amber-300">Odds API</span> only provides odds for upcoming games (typically within 12 hours).
                  Traditional sportsbook odds will appear automatically when prediction market games are closer to start time.
                </>
              )}
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">{language === 'zh' ? '时间:' : 'Time:'}</span>
            <div className="flex bg-white/5 rounded-lg p-1 border border-white/10">
              {['all', 'today', 'tomorrow'].map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v as typeof view)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                    view === v
                      ? 'bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.3)]'
                      : 'text-gray-400 hover:text-white'
                  )}
                >
                  {v === 'all'
                    ? language === 'zh'
                      ? '全部'
                      : 'All'
                    : v === 'today'
                    ? language === 'zh'
                      ? '今天'
                      : 'Today'
                    : language === 'zh'
                    ? '明天'
                    : 'Tomorrow'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">
              {language === 'zh' ? '最低分数:' : 'Min Score:'}
            </span>
            <div className="flex gap-1.5">
              {[
                { value: 0, label: language === 'zh' ? '全部' : 'All' },
                { value: 30, label: '30+' },
                { value: 50, label: '50+' },
                { value: 70, label: '70+' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setMinScore(opt.value)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                    minScore === opt.value
                      ? 'bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.3)]'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {lastUpdate && (
            <div className="ml-auto text-sm text-gray-500">
              {language === 'zh' ? '更新于' : 'Updated'}: {lastUpdate.toLocaleTimeString()}
            </div>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-6 flex items-center gap-4">
          <AlertTriangle className="w-6 h-6 text-rose-400" />
          <div>
            <h3 className="font-semibold text-rose-300">
              {language === 'zh' ? '加载失败' : 'Failed to Load'}
            </h3>
            <p className="text-rose-400/80">{error}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && !data && (
        <div className="rounded-2xl p-12 border border-white/10 bg-white/5 text-center">
          <RefreshCw className="w-12 h-12 text-indigo-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-400">{language === 'zh' ? '加载比赛数据...' : 'Loading games...'}</p>
          <p className="text-amber-400/80 text-sm mt-2">
            {language === 'zh'
              ? '因数据为实时拉取对比，通常需要等待1-2秒'
              : 'Data is fetched in real-time, typically takes 1-2 seconds'}
          </p>
        </div>
      )}

      {/* Games List */}
      {data && (
        <div className="space-y-4">
          {filteredGames.length === 0 ? (
            <div className="rounded-2xl p-12 border border-white/10 bg-white/5 text-center">
              <p className="text-gray-400">
                {language === 'zh' ? '暂无匹配的比赛数据' : 'No matched games found'}
              </p>
            </div>
          ) : (
            filteredGames.map((game, index) => (
              <div
                key={`${game.away_code}-${game.home_code}-${index}`}
                className="rounded-2xl p-6 border border-white/10 bg-white/5 backdrop-blur-sm hover:border-indigo-500/30 transition-colors"
              >
                {/* Game Header */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6 pb-4 border-b border-white/10">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-3 text-xl font-bold text-white">
                      {game.away_logo && (
                        <img
                          src={game.away_logo}
                          alt={game.away_team}
                          className="w-8 h-8 object-contain"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                      <span className="text-indigo-400">{game.away_team}</span>
                      <span className="text-gray-500 text-base">@</span>
                      <span className="text-indigo-400">{game.home_team}</span>
                      {game.home_logo && (
                        <img
                          src={game.home_logo}
                          alt={game.home_team}
                          className="w-8 h-8 object-contain"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Trend */}
                    <div className="flex items-center gap-1 px-3 py-1.5 bg-white/5 rounded-lg border border-white/10">
                      {getTrendIcon(game.trend.direction)}
                      <span className="text-sm text-gray-300">
                        {game.trend.value > 0 ? '+' : ''}
                        {game.trend.value.toFixed(1)}
                      </span>
                    </div>

                    {/* Arbitrage Score */}
                    <div
                      className={cn(
                        'px-4 py-2 rounded-full text-white font-bold text-sm bg-gradient-to-r shadow-lg',
                        getScoreColor(game.arbitrage_score)
                      )}
                    >
                      <Star className="w-4 h-4 inline mr-1" />
                      {game.arbitrage_score}
                    </div>
                  </div>
                </div>

                {/* Odds Table */}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-xs text-gray-500 uppercase tracking-wider">
                        <th className="text-left py-2 px-3 w-40">
                          {language === 'zh' ? '球队' : 'Team'}
                        </th>
                        <th className="text-center py-2 px-3">
                          <span className="text-indigo-400">Platform A</span>
                        </th>
                        <th className="text-center py-2 px-3">
                          <span className="text-emerald-400">Platform C</span>
                        </th>
                        <th className="text-center py-2 px-3">
                          <span className="text-amber-400">Odds API</span>
                        </th>
                        <th className="text-center py-2 px-3">
                          {language === 'zh' ? '差异' : 'Diff'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Away Team Row */}
                      <tr className="border-t border-white/5">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            {game.away_logo && (
                              <img
                                src={game.away_logo}
                                alt={game.away_team}
                                className="w-6 h-6 object-contain"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            )}
                            <span className="font-medium text-white">{game.away_team}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <a
                            href={game.platform_a.url ? getPlatform AUrl(game.platform_a.url) : '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-col items-center hover:bg-indigo-500/10 rounded-lg px-3 py-2 transition-colors"
                          >
                            <span className="text-2xl font-bold text-white">
                              {game.platform_a.away}%
                            </span>
                            {game.price_change.platform_a.away !== 0 && (
                              <span
                                className={cn(
                                  'text-xs',
                                  game.price_change.platform_a.away > 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                )}
                              >
                                {game.price_change.platform_a.away > 0 ? '+' : ''}
                                {game.price_change.platform_a.away}
                              </span>
                            )}
                            <ExternalLink className="w-3 h-3 text-gray-500 mt-1" />
                          </a>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <a
                            href={game.platform_c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-col items-center hover:bg-emerald-500/10 rounded-lg px-3 py-2 transition-colors"
                          >
                            <span className="text-2xl font-bold text-white">
                              {game.platform_c.away}%
                            </span>
                            {game.price_change.platform_c.away !== 0 && (
                              <span
                                className={cn(
                                  'text-xs',
                                  game.price_change.platform_c.away > 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                )}
                              >
                                {game.price_change.platform_c.away > 0 ? '+' : ''}
                                {game.price_change.platform_c.away}
                              </span>
                            )}
                            <ExternalLink className="w-3 h-3 text-gray-500 mt-1" />
                          </a>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {game.odds_api && game.odds_api.away !== null ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="text-2xl font-bold text-white">
                                {game.odds_api.away?.toFixed(1)}%
                              </span>
                              {game.odds_api.bookmakers && game.odds_api.bookmakers.length > 0 && (
                                <span className="text-xs text-gray-500">
                                  {game.odds_api.bookmakers
                                    .slice(0, 2)
                                    .map((b) => b.name)
                                    .join(', ')}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-600">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={cn(
                              'inline-block px-3 py-1 rounded-lg text-sm font-semibold',
                              getDiffClass(game.diff.away)
                            )}
                          >
                            {game.diff.away.toFixed(1)}%
                          </span>
                        </td>
                      </tr>

                      {/* Home Team Row */}
                      <tr className="border-t border-white/5">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            {game.home_logo && (
                              <img
                                src={game.home_logo}
                                alt={game.home_team}
                                className="w-6 h-6 object-contain"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            )}
                            <span className="font-medium text-white">{game.home_team}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <a
                            href={game.platform_a.url ? getPlatform AUrl(game.platform_a.url) : '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-col items-center hover:bg-indigo-500/10 rounded-lg px-3 py-2 transition-colors"
                          >
                            <span className="text-2xl font-bold text-white">
                              {game.platform_a.home}%
                            </span>
                            {game.price_change.platform_a.home !== 0 && (
                              <span
                                className={cn(
                                  'text-xs',
                                  game.price_change.platform_a.home > 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                )}
                              >
                                {game.price_change.platform_a.home > 0 ? '+' : ''}
                                {game.price_change.platform_a.home}
                              </span>
                            )}
                            <ExternalLink className="w-3 h-3 text-gray-500 mt-1" />
                          </a>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <a
                            href={game.platform_c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-col items-center hover:bg-emerald-500/10 rounded-lg px-3 py-2 transition-colors"
                          >
                            <span className="text-2xl font-bold text-white">
                              {game.platform_c.home}%
                            </span>
                            {game.price_change.platform_c.home !== 0 && (
                              <span
                                className={cn(
                                  'text-xs',
                                  game.price_change.platform_c.home > 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                )}
                              >
                                {game.price_change.platform_c.home > 0 ? '+' : ''}
                                {game.price_change.platform_c.home}
                              </span>
                            )}
                            <ExternalLink className="w-3 h-3 text-gray-500 mt-1" />
                          </a>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {game.odds_api && game.odds_api.home !== null ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="text-2xl font-bold text-white">
                                {game.odds_api.home?.toFixed(1)}%
                              </span>
                              {game.odds_api.bookmakers && game.odds_api.bookmakers.length > 0 && (
                                <span className="text-xs text-gray-500">
                                  {game.odds_api.bookmakers
                                    .slice(0, 2)
                                    .map((b) => b.name)
                                    .join(', ')}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-600">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={cn(
                              'inline-block px-3 py-1 rounded-lg text-sm font-semibold',
                              getDiffClass(game.diff.home)
                            )}
                          >
                            {game.diff.home.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Info Footer */}
      <div className="rounded-xl p-4 text-center text-sm text-gray-500 border border-white/5 bg-white/5">
        <p>
          {language === 'zh'
            ? '数据来源: Platform A, Platform C, The Odds API'
            : 'Data sources: Platform A, Platform C, The Odds API'}
        </p>
        <p className="mt-1">
          {language === 'zh'
            ? '套利分数越高表示平台间差异越大，潜在机会越多'
            : 'Higher arbitrage score indicates larger price differences between platforms'}
        </p>
      </div>
    </div>
  );
}
