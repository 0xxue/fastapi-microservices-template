import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  RefreshCw,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { marketApi, getPlatform AUrl } from '../api';
import type { EPLGamesResponse, EPLGame } from '../api';
import { useLanguage } from '../i18n';

export default function EPL() {
  const { language } = useLanguage();
  const [data, setData] = useState<EPLGamesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Filters
  const [valueOnly, setValueOnly] = useState(false);
  const [minEdge, setMinEdge] = useState(0);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const gamesResponse = await marketApi.epl.getGames({
        days: 7,
        value_only: valueOnly,
        min_edge: minEdge,
        limit: 50,
      });
      setData(gamesResponse);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Failed to fetch EPL data:', err);
      setError(language === 'zh' ? '加载数据失败，请稍后重试' : 'Failed to load data, please try again');
    } finally {
      setLoading(false);
    }
  }, [valueOnly, minEdge, language]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const formatVolume = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(2)}m`;
    if (value >= 1000) return `$${(value / 1000).toFixed(2)}k`;
    return `$${value.toFixed(0)}`;
  };

  const formatPrice = (value: number) => `${Math.round(value * 100)}¢`;

  // Group games by date
  const groupedGames = data?.games.reduce((acc, game) => {
    const date = game.start_time?.slice(0, 10) || game.end_date?.slice(0, 10) || 'Unknown';
    if (!acc[date]) acc[date] = [];
    acc[date].push(game);
    return acc;
  }, {} as Record<string, EPLGame[]>) || {};

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const today = now.toDateString();
    const tomorrow = new Date(now.setDate(now.getDate() + 1)).toDateString();

    if (date.toDateString() === today) return language === 'zh' ? '今日' : 'Today';
    if (date.toDateString() === tomorrow) return language === 'zh' ? '明日' : 'Tomorrow';

    return date.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', {
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });
  };

  const formatTime = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleTimeString(language === 'zh' ? 'zh-CN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Calculate stats
  const totalVolume = data?.games.reduce((sum, g) => sum + (g.volume || 0), 0) || 0;
  const todayGames = data?.games.filter(g => {
    const gameDate = g.start_time?.slice(0, 10) || g.end_date?.slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    return gameDate === today;
  }).length || 0;

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/30">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            {language === 'zh' ? '英超专区' : 'EPL Zone'}
          </h1>
          <p className="text-gray-400 mt-1">
            {language === 'zh'
              ? '比较 Platform A 赔率与战绩预测，发现英超价值投注机会'
              : 'Compare Platform A odds with team stats to find value bets'}
          </p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500 to-indigo-500 text-white rounded-lg hover:from-purple-600 hover:to-indigo-600 disabled:opacity-50 transition-all shadow-lg shadow-purple-500/25"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {language === 'zh' ? '刷新' : 'Refresh'}
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <StatsCard
          title={language === 'zh' ? '今日比赛' : 'Today'}
          value={todayGames}
          icon="⚽"
        />
        <StatsCard
          title={language === 'zh' ? '价值机会' : 'Value Picks'}
          value={data?.stats.value_games || 0}
          icon="🎯"
          highlight
        />
        <StatsCard
          title={language === 'zh' ? '总交易量' : 'Total Volume'}
          value={formatVolume(totalVolume)}
          icon="💰"
        />
        <StatsCard
          title={language === 'zh' ? '平均边际' : 'Avg Edge'}
          value={data?.stats.avg_edge ? `+${(data.stats.avg_edge * 100).toFixed(1)}%` : '-'}
          icon="📈"
        />
      </div>

      {/* Toolbar */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-3 md:p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-0">
          <div className="flex items-center gap-3 md:gap-4 flex-wrap">
            <h2 className="text-base md:text-lg font-semibold text-white">
              {language === 'zh' ? '英超比赛' : 'EPL Matches'}
            </h2>

            {/* Value Only Toggle */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={valueOnly}
                onChange={(e) => setValueOnly(e.target.checked)}
                className="w-4 h-4 text-purple-500 bg-white/10 border-white/20 rounded focus:ring-purple-500"
              />
              <span className="text-sm text-gray-300">
                {language === 'zh' ? '只显示价值机会' : 'Value only'}
              </span>
            </label>

            {/* Min Edge Filter */}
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
                        ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/30'
                        : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 text-sm text-gray-400">
            <Clock className="w-4 h-4" />
            <span>
              {lastUpdated
                ? (language === 'zh' ? '最后更新: ' : 'Updated: ') +
                  lastUpdated.toLocaleTimeString(language === 'zh' ? 'zh-CN' : 'en-US')
                : ''}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400">
          <AlertTriangle className="w-5 h-5 inline mr-2" />
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && !data ? (
        <div className="flex items-center justify-center py-32">
          <div className="text-center">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-purple-400" />
            <p className="text-gray-400">{language === 'zh' ? '加载比赛数据...' : 'Loading matches...'}</p>
          </div>
        </div>
      ) : Object.keys(groupedGames).length === 0 ? (
        <div className="text-center py-16">
          <div className="text-6xl mb-4">⚽</div>
          <h3 className="text-xl font-semibold text-white mb-2">
            {language === 'zh' ? '暂无比赛' : 'No Matches'}
          </h3>
          <p className="text-gray-400">
            {language === 'zh' ? '目前没有英超比赛数据' : 'No EPL matches available'}
          </p>
        </div>
      ) : (
        /* Games List by Date */
        Object.entries(groupedGames)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, dateGames]) => (
            <div key={date} className="space-y-4">
              <div className="flex items-center gap-4">
                <h3 className="text-lg font-semibold text-white">{formatDate(date)}</h3>
                <span className="text-sm text-gray-500">
                  {dateGames.length} {language === 'zh' ? '场比赛' : 'matches'}
                </span>
              </div>

              <div className="space-y-4">
                {dateGames.map((game) => (
                  <GameCard
                    key={game.event_id}
                    game={game}
                    language={language}
                    formatVolume={formatVolume}
                    formatPrice={formatPrice}
                    formatTime={formatTime}
                  />
                ))}
              </div>
            </div>
          ))
      )}

      {/* Footer */}
      {lastUpdated && (
        <div className="text-center text-sm text-gray-500 mt-8">
          {language === 'zh' ? '每 30 秒自动刷新' : 'Auto-refreshes every 30 seconds'}
        </div>
      )}
    </div>
  );
}

// Stats Card Component
function StatsCard({
  title,
  value,
  icon,
  highlight,
}: {
  title: string;
  value: string | number;
  icon: string;
  highlight?: boolean;
}) {
  return (
    <div className={`bg-white/5 rounded-xl border p-4 ${highlight ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-white/10'}`}>
      <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
        <span>{icon}</span>
        {title}
      </div>
      <div className={`text-2xl font-bold ${highlight ? 'text-emerald-400' : 'text-white'}`}>
        {value}
      </div>
    </div>
  );
}

// Game Card Component - Main EPL card matching original design
function GameCard({
  game,
  language,
  formatVolume,
  formatPrice,
  formatTime,
}: {
  game: EPLGame;
  language: string;
  formatVolume: (value: number) => string;
  formatPrice: (value: number) => string;
  formatTime: (dateStr: string) => string;
}) {
  const { home_team, away_team, home_price, draw_price, away_price, has_value, value_type, value_edge } = game;

  const platform_aUrl = getPlatform AUrl(`/event/${game.event_slug}`);

  // Determine which price is highest
  const homeHighlight = home_price > away_price && home_price > draw_price;
  const awayHighlight = away_price > home_price && away_price > draw_price;

  return (
    <div className="bg-white/5 rounded-xl border border-white/10 p-3 md:p-5 hover:bg-white/[0.07] transition-all">
      {/* Header Info */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 md:gap-3 flex-wrap">
          <span className="text-xs md:text-sm text-gray-300 bg-white/10 px-2 py-1 rounded font-medium">
            {formatTime(game.start_time || game.end_date)}
          </span>
          <span className="text-xs md:text-sm text-gray-500">
            {formatVolume(game.volume)} {language === 'zh' ? '交易量' : 'volume'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {has_value && value_edge && (
            <span className="text-xs font-bold px-2 py-1 bg-emerald-500 text-white rounded">
              +{(value_edge * 100).toFixed(1)}% {language === 'zh' ? '价值' : 'edge'}
            </span>
          )}
        </div>
      </div>

      {/* Mobile Layout */}
      <div className="block md:hidden space-y-3">
        {/* Teams */}
        <div className="flex items-center justify-between">
          {/* Home Team */}
          <div className="flex items-center gap-2 flex-1">
            {home_team.logo ? (
              <img src={home_team.logo} alt={home_team.name} className="w-8 h-8 object-contain" />
            ) : (
              <div className="w-8 h-8 bg-white/10 rounded-full flex items-center justify-center text-xs font-bold text-gray-400">
                {home_team.abbrev.slice(0, 2)}
              </div>
            )}
            <div className="min-w-0">
              <div className={`font-semibold text-sm truncate ${value_type === 'home' ? 'text-emerald-400' : 'text-white'}`}>
                {home_team.name}
              </div>
              {home_team.stats && (
                <span className="text-xs text-gray-500">
                  {home_team.stats.wins}W-{home_team.stats.draws}D-{home_team.stats.losses}L
                </span>
              )}
            </div>
          </div>

          {/* VS */}
          <div className="px-3 text-center">
            <div className="text-lg font-bold text-gray-500">VS</div>
          </div>

          {/* Away Team */}
          <div className="flex items-center gap-2 flex-1 justify-end">
            <div className="min-w-0 text-right">
              <div className={`font-semibold text-sm truncate ${value_type === 'away' ? 'text-emerald-400' : 'text-white'}`}>
                {away_team.name}
              </div>
              {away_team.stats && (
                <span className="text-xs text-gray-500">
                  {away_team.stats.wins}W-{away_team.stats.draws}D-{away_team.stats.losses}L
                </span>
              )}
            </div>
            {away_team.logo ? (
              <img src={away_team.logo} alt={away_team.name} className="w-8 h-8 object-contain" />
            ) : (
              <div className="w-8 h-8 bg-white/10 rounded-full flex items-center justify-center text-xs font-bold text-gray-400">
                {away_team.abbrev.slice(0, 2)}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Odds - 3 columns */}
        <div className="grid grid-cols-3 gap-2">
          <OddsCard
            label={language === 'zh' ? '主胜' : 'Home'}
            team={home_team.abbrev}
            price={home_price}
            variant="blue"
            highlight={homeHighlight}
            isValue={value_type === 'home'}
            formatPrice={formatPrice}
          />
          <OddsCard
            label={language === 'zh' ? '平局' : 'Draw'}
            team="Draw"
            price={draw_price}
            variant="gray"
            isValue={value_type === 'draw'}
            formatPrice={formatPrice}
          />
          <OddsCard
            label={language === 'zh' ? '客胜' : 'Away'}
            team={away_team.abbrev}
            price={away_price}
            variant="orange"
            highlight={awayHighlight}
            isValue={value_type === 'away'}
            formatPrice={formatPrice}
          />
        </div>

        {/* Mobile Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <Link to={`/epl/game/${game.event_slug}`} className="block">
            <button className="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-2.5 rounded-lg transition-colors flex items-center justify-center gap-1.5">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span>{language === 'zh' ? '查看分析' : 'Analysis'}</span>
            </button>
          </Link>
          <a href={platform_aUrl} target="_blank" rel="noopener noreferrer" className="block">
            <button className="w-full bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-medium py-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
              <span>Platform A</span>
            </button>
          </a>
        </div>
      </div>

      {/* Desktop Layout */}
      <div className="hidden md:block">
        <div className="flex items-center gap-6">
          {/* Left: Teams */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-8">
              {/* Home Team */}
              <div className="flex items-center gap-3 flex-1">
                {home_team.logo ? (
                  <img src={home_team.logo} alt={home_team.name} className="w-10 h-10 object-contain" />
                ) : (
                  <div className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center text-sm font-bold text-gray-400">
                    {home_team.abbrev.slice(0, 2)}
                  </div>
                )}
                <div>
                  <div className={`font-semibold ${value_type === 'home' ? 'text-emerald-400' : 'text-white'}`}>
                    {home_team.name}
                  </div>
                  {home_team.stats && (
                    <span className="text-xs text-gray-500">
                      {home_team.stats.wins}W-{home_team.stats.draws}D-{home_team.stats.losses}L
                    </span>
                  )}
                </div>
              </div>

              {/* VS */}
              <div className="text-gray-500 font-bold text-lg px-2">VS</div>

              {/* Away Team */}
              <div className="flex items-center gap-3 flex-1">
                <div className="text-right">
                  <div className={`font-semibold ${value_type === 'away' ? 'text-emerald-400' : 'text-white'}`}>
                    {away_team.name}
                  </div>
                  {away_team.stats && (
                    <span className="text-xs text-gray-500">
                      {away_team.stats.wins}W-{away_team.stats.draws}D-{away_team.stats.losses}L
                    </span>
                  )}
                </div>
                {away_team.logo ? (
                  <img src={away_team.logo} alt={away_team.name} className="w-10 h-10 object-contain" />
                ) : (
                  <div className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center text-sm font-bold text-gray-400">
                    {away_team.abbrev.slice(0, 2)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="w-px h-16 bg-white/10" />

          {/* Middle: Odds */}
          <div className="flex items-center gap-3">
            <OddsCard
              label={language === 'zh' ? '主胜' : 'Home'}
              team={home_team.abbrev}
              price={home_price}
              variant="blue"
              highlight={homeHighlight}
              isValue={value_type === 'home'}
              formatPrice={formatPrice}
            />
            <OddsCard
              label={language === 'zh' ? '平局' : 'Draw'}
              team="Draw"
              price={draw_price}
              variant="gray"
              isValue={value_type === 'draw'}
              formatPrice={formatPrice}
            />
            <OddsCard
              label={language === 'zh' ? '客胜' : 'Away'}
              team={away_team.abbrev}
              price={away_price}
              variant="orange"
              highlight={awayHighlight}
              isValue={value_type === 'away'}
              formatPrice={formatPrice}
            />
          </div>

          {/* Divider */}
          <div className="w-px h-16 bg-white/10" />

          {/* Right: Buttons */}
          <div className="flex items-center gap-2">
            <Link to={`/epl/game/${game.event_slug}`}>
              <button className="px-4 py-2.5 bg-blue-500 hover:bg-blue-600 text-white font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                <span>{language === 'zh' ? '查看分析' : 'Analysis'}</span>
              </button>
            </Link>
            <a href={platform_aUrl} target="_blank" rel="noopener noreferrer">
              <button className="px-4 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-medium rounded-lg transition-all flex items-center gap-2 whitespace-nowrap">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
                <span>Platform A</span>
              </button>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

// Odds Card Component
interface OddsCardProps {
  label: string;
  team: string;
  price: number;
  variant?: 'blue' | 'orange' | 'gray';
  highlight?: boolean;
  isValue?: boolean;
  formatPrice: (value: number) => string;
}

function OddsCard({ label, price, variant = 'blue', highlight = false, isValue = false, formatPrice }: OddsCardProps) {
  const displayPrice = price > 0 ? formatPrice(price) : '-';
  const isNoPrice = price <= 0;

  const baseStyles = "rounded-xl px-4 py-3 text-center min-w-[80px] transition-all";

  // If this is the value pick, show green
  if (isValue) {
    return (
      <div className={`${baseStyles} bg-emerald-500 text-white shadow-lg shadow-emerald-500/30`}>
        <div className="text-[10px] uppercase tracking-wide opacity-80 mb-1">{label}</div>
        <div className="text-lg font-bold">{displayPrice}</div>
      </div>
    );
  }

  const variantStyles = {
    blue: highlight
      ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30'
      : 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
    orange: highlight
      ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30'
      : 'bg-orange-500/10 text-orange-400 border border-orange-500/20',
    gray: 'bg-white/5 text-gray-300 border border-white/10',
  };

  const noDataStyles = 'bg-white/5 text-gray-500 border border-white/10';

  return (
    <div className={`${baseStyles} ${isNoPrice ? noDataStyles : variantStyles[variant]}`}>
      <div className="text-[10px] uppercase tracking-wide opacity-70 mb-1">{label}</div>
      <div className="text-lg font-bold">{displayPrice}</div>
    </div>
  );
}
