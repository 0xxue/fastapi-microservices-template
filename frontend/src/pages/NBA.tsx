import { useState, useEffect, useCallback } from 'react';
import {
  Trophy,
  TrendingUp,
  Target,
  RefreshCw,
  Clock,
  AlertTriangle,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import { marketApi, getPlatform AUrl } from '../api';
import type { NBAGamesResponse, NBAGame, NBAValuePicksResponse } from '../api';
import { useLanguage } from '../i18n';

export default function NBA() {
  const { t: _t, language } = useLanguage();
  const [data, setData] = useState<NBAGamesResponse | null>(null);
  const [picks, setPicks] = useState<NBAValuePicksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(60);

  // Filters
  const [valueOnly, setValueOnly] = useState(false);
  const [minEdge, setMinEdge] = useState(0);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [gamesResponse, picksResponse] = await Promise.all([
        marketApi.nba.getGames({
          value_only: valueOnly,
          min_edge: minEdge,
          limit: 50,
        }),
        marketApi.nba.getValuePicks({
          min_edge: 0.05,
          limit: 10,
        }),
      ]);
      setData(gamesResponse);
      setPicks(picksResponse);
      setError(null);
      setCountdown(60);
    } catch (err) {
      console.error('Failed to fetch NBA data:', err);
      setError(language === 'zh' ? '加载数据失败，请稍后重试' : 'Failed to load data, please try again');
    } finally {
      setLoading(false);
    }
  }, [valueOnly, minEdge, language]);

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

  const formatCurrency = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return `$${value.toFixed(0)}`;
  };

  const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-500/30">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            {language === 'zh' ? 'NBA 专区' : 'NBA Zone'}
          </h1>
          <p className="text-gray-400 mt-1">
            {language === 'zh' ? '比较市场价格与战绩预测胜率，发现价值投注机会' : 'Compare market prices with predicted win rates based on team stats'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-gray-400 bg-white/5 px-3 py-1.5 rounded-lg">
            <Clock className="w-4 h-4" />
            <span>{countdown}s</span>
          </div>
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-lg hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 transition-all shadow-lg shadow-orange-500/25"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {language === 'zh' ? '刷新' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white/5 rounded-xl p-4 border border-white/10">
        <div className="flex flex-wrap gap-4 items-center">
          {/* Value Only Toggle */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={valueOnly}
              onChange={(e) => setValueOnly(e.target.checked)}
              className="w-4 h-4 text-orange-500 bg-white/10 border-white/20 rounded focus:ring-orange-500"
            />
            <span className="text-sm text-gray-300">
              {language === 'zh' ? '只显示有价值机会' : 'Value picks only'}
            </span>
          </label>

          {/* Min Edge Buttons */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">
              {language === 'zh' ? '最小边际:' : 'Min edge:'}
            </span>
            <div className="flex gap-1.5">
              {[
                { value: 0, label: language === 'zh' ? '全部' : 'All' },
                { value: 0.05, label: '5%+' },
                { value: 0.1, label: '10%+' },
                { value: 0.15, label: '15%+' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setMinEdge(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    minEdge === opt.value
                      ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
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
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400">
          <AlertTriangle className="w-5 h-5 inline mr-2" />
          {error}
        </div>
      )}

      {/* Stats Cards */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
              <BarChart3 className="w-4 h-4" />
              {language === 'zh' ? '比赛数量' : 'Total Games'}
            </div>
            <div className="text-2xl font-bold text-white">
              {data.stats.total_games}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
              <Sparkles className="w-4 h-4" />
              {language === 'zh' ? '价值机会' : 'Value Picks'}
            </div>
            <div className="text-2xl font-bold text-emerald-400">
              {data.stats.value_games}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
              <Target className="w-4 h-4" />
              {language === 'zh' ? '平均边际' : 'Avg Edge'}
            </div>
            <div className="text-2xl font-bold text-orange-400">
              {data.stats.avg_edge > 0 ? `+${(data.stats.avg_edge * 100).toFixed(1)}%` : '-'}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
              <TrendingUp className="w-4 h-4" />
              {language === 'zh' ? '总交易量' : 'Total Volume'}
            </div>
            <div className="text-2xl font-bold text-white">
              {formatCurrency(data.stats.total_volume)}
            </div>
          </div>
        </div>
      )}

      {/* Value Picks - Horizontal Scroll */}
      {picks && picks.picks.length > 0 && (
        <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
          <div className="p-3 border-b border-white/10 bg-gradient-to-r from-emerald-500/20 to-green-500/20 flex items-center justify-between">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </div>
              {language === 'zh' ? '价值推荐' : 'Value Picks'}
              <span className="text-emerald-400/70 text-xs font-normal">
                ({language === 'zh' ? '预测胜率 > 市场价格 10%+' : 'Edge > 10%'})
              </span>
            </h3>
          </div>
          <div className="p-3 flex gap-3 overflow-x-auto">
            {picks.picks.slice(0, 6).map((pick, index) => (
              <a
                key={`${pick.market_id}-${index}`}
                href={getPlatform AUrl(`/event/${pick.event_slug}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-shrink-0 p-3 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg border border-emerald-500/20 transition-colors min-w-[140px]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-emerald-400">{pick.pick_abbrev}</span>
                  <span className="text-xs font-bold px-1.5 py-0.5 bg-emerald-500 text-white rounded">
                    {pick.edge_pct}
                  </span>
                </div>
                <div className="text-xs text-gray-400">vs {pick.opponent_abbrev}</div>
                <div className="text-xs text-gray-300 mt-1">
                  {(pick.market_price * 100).toFixed(0)}% → {(pick.predicted_prob * 100).toFixed(0)}%
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Games Grid */}
      <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
        <div className="p-3 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-orange-400" />
            {language === 'zh' ? 'NBA 比赛' : 'NBA Games'}
          </h2>
          <span className="text-sm text-gray-400">
            {data?.games.length || 0} {language === 'zh' ? '场' : 'games'}
          </span>
        </div>

        {loading && !data ? (
          <div className="p-8 text-center text-gray-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2" />
            {language === 'zh' ? '加载中...' : 'Loading...'}
          </div>
        ) : data?.games.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            {language === 'zh' ? '暂无比赛数据' : 'No games available'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-3">
            {data?.games.map((game) => (
              <GameCard
                key={game.event_id}
                game={game}
                language={language}
                formatPercent={formatPercent}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Game Card Component - Compact version
function GameCard({
  game,
  language,
  formatPercent,
}: {
  game: NBAGame;
  language: string;
  formatPercent: (value: number) => string;
}) {
  const teamA = game.team_a;
  const teamB = game.team_b;

  return (
    <a
      href={getPlatform AUrl(`/event/${game.event_slug}`)}
      target="_blank"
      rel="noopener noreferrer"
      className={`block p-3 rounded-lg border transition-all hover:scale-[1.02] ${
        game.has_value
          ? 'bg-emerald-500/10 border-emerald-500/20 hover:border-emerald-500/40'
          : 'bg-white/5 border-white/10 hover:border-white/20'
      }`}
    >
      {/* Value Badge */}
      {game.has_value && game.value_edge && (
        <div className="flex justify-end mb-1">
          <span className="text-xs font-bold px-1.5 py-0.5 bg-emerald-500 text-white rounded">
            +{(game.value_edge * 100).toFixed(0)}%
          </span>
        </div>
      )}

      {/* Teams Row */}
      <div className="flex items-center justify-between gap-2">
        {/* Team A */}
        <div className={`flex-1 text-center p-2 rounded ${game.value_team === teamA.name ? 'bg-emerald-500/20' : ''}`}>
          <div className="font-bold text-white">{teamA.abbrev}</div>
          <div className="text-lg font-semibold text-gray-300">{formatPercent(teamA.market_price)}</div>
          {teamA.stats?.wins !== undefined && (
            <div className="text-xs text-gray-500">{teamA.stats.wins}-{teamA.stats.losses}</div>
          )}
        </div>

        {/* VS */}
        <div className="text-xs font-bold text-gray-500">VS</div>

        {/* Team B */}
        <div className={`flex-1 text-center p-2 rounded ${game.value_team === teamB.name ? 'bg-emerald-500/20' : ''}`}>
          <div className="font-bold text-white">{teamB.abbrev}</div>
          <div className="text-lg font-semibold text-gray-300">{formatPercent(teamB.market_price)}</div>
          {teamB.stats?.wins !== undefined && (
            <div className="text-xs text-gray-500">{teamB.stats.wins}-{teamB.stats.losses}</div>
          )}
        </div>
      </div>

      {/* Value Team Indicator */}
      {game.value_team && (
        <div className="mt-2 text-center text-xs text-emerald-400 font-medium">
          {language === 'zh' ? '推荐' : 'Pick'}: {game.value_team}
        </div>
      )}
    </a>
  );
}
