import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  Menu,
  X,
} from 'lucide-react';
import { marketApi, getPlatform AUrl } from '../api';
import type { EPLGame, EPLGamesResponse } from '../api';
import { useLanguage } from '../i18n';

// Sidebar navigation items
const SIDEBAR_ITEMS = [
  { id: 'analysis', label: '胜负分析', labelEn: 'Match Analysis', icon: '📊' },
  { id: 'odds', label: '独赢赔率', labelEn: 'Moneyline Odds', icon: '💰' },
  { id: 'compare', label: '数据对比', labelEn: 'Stats Compare', icon: '⚔️' },
];

export default function EPLGameDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { language } = useLanguage();
  const [game, setGame] = useState<EPLGame | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState('analysis');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const fetchData = useCallback(async () => {
    if (!slug) return;

    try {
      setLoading(true);
      // Fetch all games and find the one with matching slug
      const response: EPLGamesResponse = await marketApi.epl.getGames({ days: 7, limit: 100 });
      const foundGame = response.games.find(g => g.event_slug === slug);

      if (foundGame) {
        setGame(foundGame);
        setError(null);
      } else {
        setError(language === 'zh' ? '比赛未找到' : 'Game not found');
      }
    } catch (err) {
      console.error('Failed to fetch game:', err);
      setError(language === 'zh' ? '加载失败' : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [slug, language]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const formatPrice = (value: number) => `${Math.round(value * 100)}¢`;
  const formatVolume = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(2)}m`;
    if (value >= 1000) return `$${(value / 1000).toFixed(2)}k`;
    return `$${value.toFixed(0)}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-purple-500" />
          <p className="text-slate-500">{language === 'zh' ? '加载比赛详情...' : 'Loading game details...'}</p>
        </div>
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">{error || (language === 'zh' ? '比赛未找到' : 'Game not found')}</h1>
          <Link to="/epl" className="text-purple-600 hover:underline">
            {language === 'zh' ? '返回英超专区' : 'Back to EPL Zone'}
          </Link>
        </div>
      </div>
    );
  }

  const { home_team, away_team, volume, liquidity } = game;

  return (
    <div className="min-h-screen bg-gray-50 lg:flex">
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-40 bg-white border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <Link to="/epl" className="text-gray-500 hover:text-gray-900 text-sm inline-flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" />
            {language === 'zh' ? '返回' : 'Back'}
          </Link>
          <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
            <span>{home_team.abbrev}</span>
            <span className="text-gray-400">vs</span>
            <span>{away_team.abbrev}</span>
          </div>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Navigation Tabs */}
        <div className="flex gap-1 mt-3 overflow-x-auto pb-1">
          {SIDEBAR_ITEMS.map(item => (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                activeSection === item.id
                  ? 'bg-purple-100 text-purple-700 font-medium'
                  : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
              }`}
            >
              <span>{item.icon}</span>
              <span>{language === 'zh' ? item.label : item.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar - Hidden on mobile, shown on lg+ */}
      <aside className={`
        w-64 bg-white border-r border-gray-200 flex flex-col shadow-sm
        fixed h-full z-40
        transition-transform duration-300
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:translate-x-0 lg:static lg:z-auto
      `}>
        {/* Game Info Header */}
        <div className="p-4 border-b border-gray-200">
          <Link to="/epl" className="text-gray-500 hover:text-gray-900 text-sm mb-3 inline-flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" />
            {language === 'zh' ? '返回比赛列表' : 'Back to matches'}
          </Link>

          {/* Teams */}
          <div className="mt-3">
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                {home_team.logo ? (
                  <img src={home_team.logo} alt="" className="w-8 h-8" />
                ) : (
                  <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center text-xs font-bold text-gray-500">
                    {home_team.abbrev.slice(0, 2)}
                  </div>
                )}
                <span className="text-sm font-medium text-gray-900 truncate max-w-[100px]">
                  {home_team.abbrev}
                </span>
              </div>
              <span className="text-xl font-bold text-gray-900">-</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                {away_team.logo ? (
                  <img src={away_team.logo} alt="" className="w-8 h-8" />
                ) : (
                  <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center text-xs font-bold text-gray-500">
                    {away_team.abbrev.slice(0, 2)}
                  </div>
                )}
                <span className="text-sm font-medium text-gray-900 truncate max-w-[100px]">
                  {away_team.abbrev}
                </span>
              </div>
              <span className="text-xl font-bold text-gray-900">-</span>
            </div>
          </div>

          {/* Team Records */}
          {home_team.stats && (
            <div className="mt-4">
              <div className="text-xs text-gray-500 mb-1">{language === 'zh' ? '主队战绩' : 'Home Record'}</div>
              <div className="text-sm text-gray-700">
                {home_team.stats.wins}W - {home_team.stats.draws}D - {home_team.stats.losses}L
              </div>
            </div>
          )}
          {away_team.stats && (
            <div className="mt-2">
              <div className="text-xs text-gray-500 mb-1">{language === 'zh' ? '客队战绩' : 'Away Record'}</div>
              <div className="text-sm text-gray-700">
                {away_team.stats.wins}W - {away_team.stats.draws}D - {away_team.stats.losses}L
              </div>
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 p-3 overflow-y-auto">
          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2 px-3">
            {language === 'zh' ? '功能导航' : 'Navigation'}
          </div>
          {SIDEBAR_ITEMS.map(item => (
            <button
              key={item.id}
              onClick={() => {
                setActiveSection(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors mb-1 ${
                activeSection === item.id
                  ? 'bg-purple-50 text-purple-700 font-medium'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <span className="text-sm">{language === 'zh' ? item.label : item.labelEn}</span>
            </button>
          ))}
        </nav>

        {/* Bottom Info */}
        <div className="p-4 border-t border-gray-200 bg-gray-50 text-xs text-gray-500">
          <div className="flex justify-between">
            <span>{language === 'zh' ? '交易量' : 'Volume'}</span>
            <span className="font-medium text-gray-700">{formatVolume(volume)}</span>
          </div>
          <div className="flex justify-between mt-1">
            <span>{language === 'zh' ? '流动性' : 'Liquidity'}</span>
            <span className="font-medium text-gray-700">{formatVolume(liquidity)}</span>
          </div>
        </div>
      </aside>

      {/* Right Content Area */}
      <main className="flex-1 lg:ml-0 p-4 lg:p-6">
        {/* Match Analysis */}
        {activeSection === 'analysis' && (
          <MatchAnalysis game={game} language={language} formatPrice={formatPrice} />
        )}

        {/* Moneyline Odds */}
        {activeSection === 'odds' && (
          <OddsSection game={game} language={language} formatPrice={formatPrice} />
        )}

        {/* Stats Compare */}
        {activeSection === 'compare' && (
          <CompareSection game={game} language={language} />
        )}
      </main>
    </div>
  );
}

// ==================== Match Analysis Component ====================
function MatchAnalysis({
  game,
  language,
  formatPrice,
}: {
  game: EPLGame;
  language: string;
  formatPrice: (value: number) => string;
}) {
  const { home_team, away_team, home_price, draw_price, away_price, home_expected, draw_expected, away_expected } = game;

  // Calculate strength scores
  const calcStrength = (stats: EPLGame['home_team']['stats']) => {
    if (!stats || !stats.wins) return 50; // Return default if no stats
    const played = (stats.wins || 0) + (stats.draws || 0) + (stats.losses || 0);
    if (played === 0) return 50;
    return Math.min(100, Math.round(
      (stats.rank ? (21 - stats.rank) / 20 * 30 : 15) +
      ((stats.wins || 0) / played * 100 * 0.25) +
      ((stats.goals_for || 0) / played / 3 * 20) +
      ((3 - (stats.goals_against || 0) / played) / 3 * 15) +
      10
    ));
  };

  const homeStrength = calcStrength(home_team.stats);
  const awayStrength = calcStrength(away_team.stats);

  // Predicted probabilities (from backend)
  const homeWinProb = Math.round(home_expected * 100);
  const drawProb = Math.round(draw_expected * 100);
  const awayWinProb = Math.round(away_expected * 100);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">
          {language === 'zh' ? '胜负分析预测' : 'Match Analysis & Prediction'}
        </h2>
        <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium">
          {language === 'zh' ? '数据驱动分析' : 'Data-Driven'}
        </span>
      </div>

      {/* Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <span className="text-amber-500 text-xl">⚠️</span>
          <div>
            <h3 className="font-semibold text-amber-800">{language === 'zh' ? '免责声明' : 'Disclaimer'}</h3>
            <p className="text-sm text-amber-700 mt-1">
              {language === 'zh'
                ? '以下分析仅基于历史数据和统计模型，仅供参考。足球比赛存在诸多不确定因素，实际结果可能与预测有较大差异。请理性看待，不构成任何投注建议。'
                : 'The following analysis is based on historical data and statistical models for reference only. Football matches have many uncertain factors. Please view rationally, this does not constitute any betting advice.'}
            </p>
          </div>
        </div>
      </div>

      {/* Strength Comparison */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 lg:px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-900">
            {language === 'zh' ? '双方实力对比' : 'Strength Comparison'}
          </h3>
        </div>
        <div className="p-4 lg:p-6">
          {/* Mobile: Stack vertically */}
          <div className="flex flex-col lg:grid lg:grid-cols-3 gap-4 lg:gap-8 items-center">
            {/* Home Team */}
            <div className="w-full lg:w-auto text-center p-4 bg-blue-50 lg:bg-transparent rounded-xl lg:rounded-none">
              <div className="flex lg:flex-col items-center lg:items-center gap-3 lg:gap-0">
                {home_team.logo ? (
                  <img src={home_team.logo} alt="" className="w-12 h-12 lg:w-16 lg:h-16 lg:mx-auto lg:mb-2" />
                ) : (
                  <div className="w-12 h-12 lg:w-16 lg:h-16 bg-gray-200 rounded-full flex items-center justify-center text-lg lg:text-xl font-bold text-gray-500 lg:mx-auto lg:mb-2">
                    {home_team.abbrev.slice(0, 2)}
                  </div>
                )}
                <div className="flex-1 lg:flex-none text-left lg:text-center">
                  <div className="font-bold text-gray-900">{home_team.name}</div>
                  <div className="text-sm text-gray-500">
                    {home_team.stats?.wins !== undefined
                      ? `${home_team.stats.wins}W-${home_team.stats.draws}D-${home_team.stats.losses}L`
                      : (language === 'zh' ? '暂无数据' : 'No stats')}
                  </div>
                </div>
                <div className="lg:mt-3 text-right lg:text-center">
                  <div className="text-2xl lg:text-3xl font-bold text-blue-600">{homeStrength}</div>
                  <div className="text-xs text-gray-500">{language === 'zh' ? '实力评分' : 'Strength'}</div>
                </div>
              </div>
            </div>

            {/* VS - Hidden on mobile, shown on desktop */}
            <div className="hidden lg:block text-center">
              <div className="text-4xl font-bold text-gray-300">VS</div>
              <div className="mt-4 space-y-2">
                <div className="text-sm text-gray-500">{language === 'zh' ? '排名对比' : 'Rank'}</div>
                <div className="flex justify-center items-center gap-4 text-lg">
                  <span className={home_team.stats?.rank && away_team.stats?.rank && home_team.stats.rank < away_team.stats.rank ? 'text-green-600 font-bold' : 'text-gray-700'}>
                    #{home_team.stats?.rank || '-'}
                  </span>
                  <span className="text-gray-300">:</span>
                  <span className={away_team.stats?.rank && home_team.stats?.rank && away_team.stats.rank < home_team.stats.rank ? 'text-green-600 font-bold' : 'text-gray-700'}>
                    #{away_team.stats?.rank || '-'}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile VS Divider */}
            <div className="lg:hidden flex items-center justify-center gap-3 py-2">
              <div className="flex-1 h-px bg-gray-200"></div>
              <span className="text-xl font-bold text-gray-300">VS</span>
              <div className="flex-1 h-px bg-gray-200"></div>
            </div>

            {/* Away Team */}
            <div className="w-full lg:w-auto text-center p-4 bg-red-50 lg:bg-transparent rounded-xl lg:rounded-none">
              <div className="flex lg:flex-col items-center lg:items-center gap-3 lg:gap-0">
                {away_team.logo ? (
                  <img src={away_team.logo} alt="" className="w-12 h-12 lg:w-16 lg:h-16 lg:mx-auto lg:mb-2" />
                ) : (
                  <div className="w-12 h-12 lg:w-16 lg:h-16 bg-gray-200 rounded-full flex items-center justify-center text-lg lg:text-xl font-bold text-gray-500 lg:mx-auto lg:mb-2">
                    {away_team.abbrev.slice(0, 2)}
                  </div>
                )}
                <div className="flex-1 lg:flex-none text-left lg:text-center">
                  <div className="font-bold text-gray-900">{away_team.name}</div>
                  <div className="text-sm text-gray-500">
                    {away_team.stats?.wins !== undefined
                      ? `${away_team.stats.wins}W-${away_team.stats.draws}D-${away_team.stats.losses}L`
                      : (language === 'zh' ? '暂无数据' : 'No stats')}
                  </div>
                </div>
                <div className="lg:mt-3 text-right lg:text-center">
                  <div className="text-2xl lg:text-3xl font-bold text-red-600">{awayStrength}</div>
                  <div className="text-xs text-gray-500">{language === 'zh' ? '实力评分' : 'Strength'}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Rank Comparison */}
          <div className="lg:hidden mt-4 pt-4 border-t border-gray-100">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">{language === 'zh' ? '排名对比' : 'Rank Comparison'}</span>
              <div className="flex items-center gap-2">
                <span className={home_team.stats?.rank && away_team.stats?.rank && home_team.stats.rank < away_team.stats.rank ? 'text-green-600 font-bold' : 'text-gray-700'}>
                  #{home_team.stats?.rank || '-'}
                </span>
                <span className="text-gray-300">vs</span>
                <span className={away_team.stats?.rank && home_team.stats?.rank && away_team.stats.rank < home_team.stats.rank ? 'text-green-600 font-bold' : 'text-gray-700'}>
                  #{away_team.stats?.rank || '-'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Predicted Probabilities */}
      <div className="grid grid-cols-3 gap-2 lg:gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-3 lg:p-6">
          <div className="text-center">
            <div className="text-2xl lg:text-4xl font-bold text-green-600">{homeWinProb}%</div>
            <div className="text-gray-500 mt-1 text-xs lg:text-base">{language === 'zh' ? '主胜' : 'Home'}</div>
            <div className="mt-2 lg:mt-3 h-1.5 lg:h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-green-500 rounded-full" style={{ width: `${homeWinProb}%` }} />
            </div>
            <div className="text-xs text-gray-500 mt-1 lg:mt-2 truncate">{home_team.abbrev}</div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3 lg:p-6">
          <div className="text-center">
            <div className="text-2xl lg:text-4xl font-bold text-yellow-600">{drawProb}%</div>
            <div className="text-gray-500 mt-1 text-xs lg:text-base">{language === 'zh' ? '平局' : 'Draw'}</div>
            <div className="mt-2 lg:mt-3 h-1.5 lg:h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-yellow-500 rounded-full" style={{ width: `${drawProb}%` }} />
            </div>
            <div className="text-xs text-gray-500 mt-1 lg:mt-2">{language === 'zh' ? '平' : 'Draw'}</div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3 lg:p-6">
          <div className="text-center">
            <div className="text-2xl lg:text-4xl font-bold text-red-600">{awayWinProb}%</div>
            <div className="text-gray-500 mt-1 text-xs lg:text-base">{language === 'zh' ? '客胜' : 'Away'}</div>
            <div className="mt-2 lg:mt-3 h-1.5 lg:h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-red-500 rounded-full" style={{ width: `${awayWinProb}%` }} />
            </div>
            <div className="text-xs text-gray-500 mt-1 lg:mt-2 truncate">{away_team.abbrev}</div>
          </div>
        </div>
      </div>

      {/* Market vs Model Comparison */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 lg:px-6 py-4 border-b border-gray-100">
          <h3 className="text-base lg:text-lg font-semibold text-gray-900">
            {language === 'zh' ? '市场赔率 vs 模型预测' : 'Market vs Model'}
          </h3>
        </div>
        <div className="p-4 lg:p-6">
          <div className="grid grid-cols-3 gap-2 lg:gap-4">
            {[
              { label: language === 'zh' ? '主胜' : 'Home', market: home_price, model: home_expected },
              { label: language === 'zh' ? '平局' : 'Draw', market: draw_price, model: draw_expected },
              { label: language === 'zh' ? '客胜' : 'Away', market: away_price, model: away_expected },
            ].map((item, index) => {
              const diff = (item.model - item.market) * 100;
              return (
                <div key={index} className="bg-gray-50 rounded-lg p-2 lg:p-4">
                  <div className="text-xs lg:text-sm text-gray-600 mb-2">{item.label}</div>
                  <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-1">
                    <div>
                      <div className="text-[10px] lg:text-xs text-gray-500">{language === 'zh' ? '市场' : 'Mkt'}</div>
                      <div className="text-base lg:text-xl font-bold text-gray-900">{formatPrice(item.market)}</div>
                    </div>
                    <div className="lg:text-right">
                      <div className="text-[10px] lg:text-xs text-gray-500">{language === 'zh' ? '模型' : 'Mdl'}</div>
                      <div className="text-base lg:text-xl font-bold text-gray-900">{Math.round(item.model * 100)}%</div>
                    </div>
                  </div>
                  <div className={`text-[10px] lg:text-xs mt-2 font-medium ${diff > 5 ? 'text-green-600' : diff < -5 ? 'text-red-600' : 'text-gray-500'}`}>
                    {diff > 5 ? '⬆️' : diff < -5 ? '⬇️' : '≈'}
                    <span className="hidden lg:inline">
                      {diff > 5 ? (language === 'zh' ? ' 模型看高' : ' Higher') : diff < -5 ? (language === 'zh' ? ' 模型看低' : ' Lower') : (language === 'zh' ? ' 一致' : ' Similar')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] lg:text-xs text-gray-500 mt-3 lg:mt-4 text-center">
            {language === 'zh'
              ? '* 以上概率仅为参考，基于历史数据计算'
              : '* For reference only, based on historical data'}
          </p>
        </div>
      </div>

      {/* Key Factors */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 lg:px-6 py-4 border-b border-gray-100">
          <h3 className="text-base lg:text-lg font-semibold text-gray-900">
            {language === 'zh' ? '关键因素分析' : 'Key Factors'}
          </h3>
        </div>
        <div className="p-4 lg:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
            <div className="bg-green-50 rounded-lg p-3 lg:p-4">
              <h4 className="text-green-700 font-semibold mb-2 lg:mb-3 flex items-center gap-2 text-sm lg:text-base">
                <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                {language === 'zh' ? '利好主队' : 'Home Adv.'}
              </h4>
              <ul className="space-y-1.5 lg:space-y-2 text-xs lg:text-sm text-gray-700">
                <li className="flex items-start gap-2">
                  <span className="text-green-500 mt-0.5">✓</span>
                  <span>{language === 'zh' ? '主场作战优势' : 'Home field advantage'}</span>
                </li>
                {home_team.stats && away_team.stats && home_team.stats.rank < away_team.stats.rank && (
                  <li className="flex items-start gap-2">
                    <span className="text-green-500 mt-0.5">✓</span>
                    <span>{language === 'zh' ? `排名更靠前 (#${home_team.stats.rank} vs #${away_team.stats.rank})` : `Higher rank (#${home_team.stats.rank} vs #${away_team.stats.rank})`}</span>
                  </li>
                )}
                {home_team.stats && away_team.stats && home_team.stats.goals_for > away_team.stats.goals_for && (
                  <li className="flex items-start gap-2">
                    <span className="text-green-500 mt-0.5">✓</span>
                    <span>{language === 'zh' ? `进攻更强 (${home_team.stats.goals_for}球)` : `More goals (${home_team.stats.goals_for})`}</span>
                  </li>
                )}
              </ul>
            </div>
            <div className="bg-red-50 rounded-lg p-3 lg:p-4">
              <h4 className="text-red-700 font-semibold mb-2 lg:mb-3 flex items-center gap-2 text-sm lg:text-base">
                <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                {language === 'zh' ? '利好客队' : 'Away Adv.'}
              </h4>
              <ul className="space-y-1.5 lg:space-y-2 text-xs lg:text-sm text-gray-700">
                {home_team.stats && away_team.stats && away_team.stats.rank < home_team.stats.rank && (
                  <li className="flex items-start gap-2">
                    <span className="text-red-500 mt-0.5">✓</span>
                    <span>{language === 'zh' ? `排名更靠前 (#${away_team.stats.rank} vs #${home_team.stats.rank})` : `Higher rank (#${away_team.stats.rank} vs #${home_team.stats.rank})`}</span>
                  </li>
                )}
                {home_team.stats && away_team.stats && away_team.stats.goals_against < home_team.stats.goals_against && (
                  <li className="flex items-start gap-2">
                    <span className="text-red-500 mt-0.5">✓</span>
                    <span>{language === 'zh' ? `防守更稳 (${away_team.stats.goals_against}失球)` : `Better defense (${away_team.stats.goals_against} conceded)`}</span>
                  </li>
                )}
                {home_team.stats && away_team.stats && away_team.stats.wins > home_team.stats.wins && (
                  <li className="flex items-start gap-2">
                    <span className="text-red-500 mt-0.5">✓</span>
                    <span>{language === 'zh' ? `胜场更多 (${away_team.stats.wins}胜)` : `More wins (${away_team.stats.wins})`}</span>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== Odds Section ====================
function OddsSection({
  game,
  language,
  formatPrice,
}: {
  game: EPLGame;
  language: string;
  formatPrice: (value: number) => string;
}) {
  const [selectedOutcome, setSelectedOutcome] = useState(0);
  const { home_team, away_team, home_price, draw_price, away_price } = game;

  const outcomes = [
    { label: home_team.name, price: home_price },
    { label: language === 'zh' ? '平局' : 'Draw', price: draw_price },
    { label: away_team.name, price: away_price },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900">
        {language === 'zh' ? '独赢赔率' : 'Moneyline Odds'}
      </h2>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="space-y-3">
          {outcomes.map((outcome, index) => (
            <button
              key={index}
              onClick={() => setSelectedOutcome(index)}
              className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all ${
                selectedOutcome === index
                  ? 'border-purple-500 bg-purple-50'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <span className="font-medium text-gray-900">{outcome.label}</span>
              <span className="text-2xl font-bold text-gray-900">{formatPrice(outcome.price)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Platform A Link */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          {language === 'zh' ? '在 Platform A 交易' : 'Trade on Platform A'}
        </h3>
        <a
          href={getPlatform AUrl(`/event/${game.event_slug}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-medium rounded-lg transition-all"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
          </svg>
          {language === 'zh' ? '前往 Platform A' : 'Go to Platform A'}
        </a>
      </div>
    </div>
  );
}

// ==================== Compare Section ====================
function CompareSection({
  game,
  language,
}: {
  game: EPLGame;
  language: string;
}) {
  const { home_team, away_team } = game;
  const homeStats = home_team.stats;
  const awayStats = away_team.stats;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900">
        {language === 'zh' ? '数据对比' : 'Stats Comparison'}
      </h2>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {home_team.logo ? (
                <img src={home_team.logo} alt="" className="w-10 h-10" />
              ) : (
                <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center text-sm font-bold text-gray-500">
                  {home_team.abbrev.slice(0, 2)}
                </div>
              )}
              <span className="font-semibold text-gray-900">{home_team.name}</span>
            </div>
            <span className="text-gray-400 font-medium">VS</span>
            <div className="flex items-center gap-3">
              <span className="font-semibold text-gray-900">{away_team.name}</span>
              {away_team.logo ? (
                <img src={away_team.logo} alt="" className="w-10 h-10" />
              ) : (
                <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center text-sm font-bold text-gray-500">
                  {away_team.abbrev.slice(0, 2)}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="p-6 space-y-3">
          <CompareRow
            label={language === 'zh' ? '联赛排名' : 'Rank'}
            homeValue={homeStats?.rank || '-'}
            awayValue={awayStats?.rank || '-'}
            homeBetter={(homeStats?.rank || 999) < (awayStats?.rank || 999)}
            awayBetter={(awayStats?.rank || 999) < (homeStats?.rank || 999)}
          />
          <CompareRow
            label={language === 'zh' ? '积分' : 'Points'}
            homeValue={homeStats?.points || 0}
            awayValue={awayStats?.points || 0}
            homeBetter={(homeStats?.points || 0) > (awayStats?.points || 0)}
            awayBetter={(awayStats?.points || 0) > (homeStats?.points || 0)}
          />
          <CompareRow
            label={language === 'zh' ? '胜场' : 'Wins'}
            homeValue={homeStats?.wins || 0}
            awayValue={awayStats?.wins || 0}
            homeBetter={(homeStats?.wins || 0) > (awayStats?.wins || 0)}
            awayBetter={(awayStats?.wins || 0) > (homeStats?.wins || 0)}
          />
          <CompareRow
            label={language === 'zh' ? '平场' : 'Draws'}
            homeValue={homeStats?.draws || 0}
            awayValue={awayStats?.draws || 0}
            homeBetter={false}
            awayBetter={false}
          />
          <CompareRow
            label={language === 'zh' ? '负场' : 'Losses'}
            homeValue={homeStats?.losses || 0}
            awayValue={awayStats?.losses || 0}
            homeBetter={(homeStats?.losses || 999) < (awayStats?.losses || 999)}
            awayBetter={(awayStats?.losses || 999) < (homeStats?.losses || 999)}
          />
          <CompareRow
            label={language === 'zh' ? '进球' : 'Goals For'}
            homeValue={homeStats?.goals_for || 0}
            awayValue={awayStats?.goals_for || 0}
            homeBetter={(homeStats?.goals_for || 0) > (awayStats?.goals_for || 0)}
            awayBetter={(awayStats?.goals_for || 0) > (homeStats?.goals_for || 0)}
          />
          <CompareRow
            label={language === 'zh' ? '失球' : 'Goals Against'}
            homeValue={homeStats?.goals_against || 0}
            awayValue={awayStats?.goals_against || 0}
            homeBetter={(homeStats?.goals_against || 999) < (awayStats?.goals_against || 999)}
            awayBetter={(awayStats?.goals_against || 999) < (homeStats?.goals_against || 999)}
          />
          <CompareRow
            label={language === 'zh' ? '净胜球' : 'Goal Diff'}
            homeValue={homeStats?.goal_diff || 0}
            awayValue={awayStats?.goal_diff || 0}
            homeBetter={(homeStats?.goal_diff || -999) > (awayStats?.goal_diff || -999)}
            awayBetter={(awayStats?.goal_diff || -999) > (homeStats?.goal_diff || -999)}
            showSign
          />
        </div>
      </div>
    </div>
  );
}

// Compare Row Component
function CompareRow({
  label,
  homeValue,
  awayValue,
  homeBetter,
  awayBetter,
  showSign = false,
}: {
  label: string;
  homeValue: number | string;
  awayValue: number | string;
  homeBetter: boolean;
  awayBetter: boolean;
  showSign?: boolean;
}) {
  const formatValue = (val: number | string) => {
    if (typeof val === 'string') return val;
    if (showSign && val > 0) return `+${val}`;
    return val.toString();
  };

  return (
    <div className="flex items-center py-2">
      <div className={`flex-1 text-right pr-4 text-lg ${homeBetter ? 'font-bold text-green-600' : 'text-gray-700'}`}>
        {formatValue(homeValue)}
      </div>
      <div className="w-24 text-center text-xs text-gray-500 bg-gray-100 py-1.5 px-3 rounded-full font-medium">
        {label}
      </div>
      <div className={`flex-1 text-left pl-4 text-lg ${awayBetter ? 'font-bold text-green-600' : 'text-gray-700'}`}>
        {formatValue(awayValue)}
      </div>
    </div>
  );
}
