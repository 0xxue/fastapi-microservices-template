import { useState, useEffect, useCallback } from 'react';
import { marketApi, getPlatform AUrl } from '../api';
import type { CS2Match, CS2Team, CS2Tournament, CS2Market } from '../api';

// ==================== 工具函数 ====================

function formatTime(dateStr: string | null): string {
  if (!dateStr) return '待定';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '待定';

  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / 3600000);

  if (diffMs < 0) return '进行中';
  if (diffHours === 0) return '即将开始';
  if (diffHours < 24) return `${diffHours}小时后`;
  const days = Math.floor(diffHours / 24);
  return `${days}天后`;
}

function formatVolume(volume: number): string {
  if (volume >= 1000000) return `$${(volume / 1000000).toFixed(1)}M`;
  if (volume >= 1000) return `$${(volume / 1000).toFixed(0)}K`;
  return `$${volume.toFixed(0)}`;
}

// ==================== AI 分析组件 ====================

interface AIAnalysis {
  prediction?: {
    winner: string;
    confidence: number;
    team1_win_rate: number;
    team2_win_rate: number;
  };
  key_factors?: string[];
  conclusion?: string;
  generated_at?: string;
  from_cache?: boolean;
}

function AIAnalysisPanel({
  match,
  isOpen,
  onToggle
}: {
  match: CS2Match;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const [analysis, setAnalysis] = useState<AIAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const team1 = match.opponents?.[0]?.opponent;
  const team2 = match.opponents?.[1]?.opponent;

  const fetchAnalysis = useCallback(async () => {
    if (!team1 || !team2) return;

    setLoading(true);
    setError(null);

    try {
      const response = await marketApi.cs2.analyzeMatch({
        team1: { name: team1.name, id: team1.id },
        team2: { name: team2.name, id: team2.id },
        tournament: {
          name: match.tournament?.name || 'Unknown',
          tier: 'unknown',
          stage: 'match',
        },
        bestOf: match.number_of_games || 3,
      });

      const analysisData = response.data?.analysis;
      if (analysisData) {
        setAnalysis({
          prediction: {
            winner: analysisData.prediction?.winner || '',
            confidence: analysisData.prediction?.confidence || 0,
            team1_win_rate: 50,
            team2_win_rate: 50,
          },
          key_factors: analysisData.keyMatchups || [],
          conclusion: analysisData.prediction?.reasoning || analysisData.summary || '',
          from_cache: response.from_cache || false,
          generated_at: response.data?.generated_at,
        });
      } else if (response.data?.error) {
        setError(response.data.error);
      } else {
        setError('分析失败');
      }
    } catch (e) {
      console.error('AI analysis error:', e);
      setError('获取分析失败');
    } finally {
      setLoading(false);
    }
  }, [match.id, team1, team2, match.tournament, match.number_of_games]);

  useEffect(() => {
    if (isOpen && !analysis && !loading) {
      fetchAnalysis();
    }
  }, [isOpen, analysis, loading, fetchAnalysis]);

  return (
    <div className="mt-3 pt-3 border-t border-white/10">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-center gap-2 py-2 text-sm text-purple-400 hover:bg-purple-500/10 rounded-lg transition"
      >
        <span>🤖</span>
        <span>AI 分析</span>
        <svg
          className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="mt-3 bg-purple-500/10 rounded-lg p-4 border border-purple-500/20">
          {loading && (
            <div className="flex items-center justify-center py-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-purple-400"></div>
              <span className="ml-2 text-gray-300">AI 分析中...</span>
            </div>
          )}

          {error && (
            <div className="text-red-400 text-center py-2">{error}</div>
          )}

          {analysis && !loading && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">🤖</span>
                <span className="font-semibold text-white text-base">AI 快速分析</span>
                {analysis.from_cache && (
                  <span className="text-sm text-gray-500">(缓存)</span>
                )}
              </div>

              {analysis.prediction && (
                <div>
                  <p className="font-semibold text-blue-400 text-base">
                    推荐 {analysis.prediction.winner} 胜
                    <span className="text-gray-400 font-normal ml-2">
                      (置信度 {analysis.prediction.confidence}%)
                    </span>
                  </p>
                  <div className="flex gap-4 mt-2 text-sm">
                    <span className="text-blue-400">
                      {team1?.name}: {analysis.prediction.team1_win_rate}%
                    </span>
                    <span className="text-orange-400">
                      {team2?.name}: {analysis.prediction.team2_win_rate}%
                    </span>
                  </div>
                </div>
              )}

              {analysis.key_factors && analysis.key_factors.length > 0 && (
                <ul className="space-y-2 text-sm text-gray-300">
                  {analysis.key_factors.map((factor, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-400">•</span>
                      <span>{factor}</span>
                    </li>
                  ))}
                </ul>
              )}

              {analysis.conclusion && (
                <p className="text-sm text-gray-300 bg-white/5 p-3 rounded border border-purple-500/20 leading-relaxed">
                  {analysis.conclusion}
                </p>
              )}

              <p className="text-sm text-purple-400 pt-2 border-t border-purple-500/20">
                Powered by AI
                {analysis.generated_at && (
                  <span className="text-gray-500 ml-2">
                    {new Date(analysis.generated_at).toLocaleString('zh-CN')}
                  </span>
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ==================== 比赛卡片 ====================

function TeamLogo({ team }: { team: { name: string; image_url?: string | null; acronym?: string } }) {
  const [imgError, setImgError] = useState(false);

  if (!team.image_url || imgError) {
    return <span className="text-sm font-bold text-gray-400">{team.acronym?.slice(0, 2) || team.name.slice(0, 2)}</span>;
  }

  return (
    <img
      src={team.image_url}
      alt={team.name}
      className="w-7 h-7 object-contain"
      onError={() => setImgError(true)}
    />
  );
}

function MatchCard({ match }: { match: CS2Match }) {
  const [aiOpen, setAiOpen] = useState(false);
  const isLive = match.status === 'running';
  const team1 = match.opponents?.[0]?.opponent;
  const team2 = match.opponents?.[1]?.opponent;

  if (!team1 || !team2) return null;

  const team1Score = match.results?.find(r => r.team_id === team1.id)?.score ?? 0;
  const team2Score = match.results?.find(r => r.team_id === team2.id)?.score ?? 0;

  const streamUrl = match.streams_list?.find(s => s.official)?.raw_url
    || match.streams_list?.[0]?.raw_url;

  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4 hover:bg-white/[0.07] transition">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {isLive ? (
            <span className="px-3 py-1.5 bg-emerald-500/20 text-emerald-400 text-sm font-medium rounded-full flex items-center gap-1.5">
              <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></span>
              直播中
            </span>
          ) : (
            <span className="px-3 py-1.5 bg-blue-500/20 text-blue-400 text-sm font-medium rounded-full">
              {formatTime(match.scheduled_at)}
            </span>
          )}
          <span className="text-gray-500 text-base">
            BO{match.number_of_games || 3}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isLive && streamUrl && (
            <a
              href={streamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-sm font-medium rounded-full flex items-center gap-1.5 transition"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z"/>
              </svg>
              观看直播
            </a>
          )}
          {match.league && (
            <div className="flex items-center gap-1.5 text-sm text-gray-500">
              <span>{match.league.name}</span>
            </div>
          )}
        </div>
      </div>

      {/* Teams */}
      <div className="flex items-center">
        <div className="flex items-center gap-4 flex-1">
          <div className="w-12 h-12 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center overflow-hidden">
            <TeamLogo team={team1} />
          </div>
          <div>
            <div className="font-semibold text-white text-lg">{team1.name}</div>
            {isLive && <div className="text-xl font-bold text-blue-400">{team1Score}</div>}
          </div>
        </div>

        <div className="px-5 text-gray-500 font-bold text-lg">VS</div>

        <div className="flex items-center gap-4 flex-1 justify-end">
          <div className="text-right">
            <div className="font-semibold text-white text-lg">{team2.name}</div>
            {isLive && <div className="text-xl font-bold text-orange-400">{team2Score}</div>}
          </div>
          <div className="w-12 h-12 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center overflow-hidden">
            <TeamLogo team={team2} />
          </div>
        </div>
      </div>

      {/* Tournament */}
      {match.tournament && (
        <div className="mt-3 pt-3 border-t border-white/10 text-sm text-gray-500">
          {match.tournament.name}
        </div>
      )}

      {/* AI Analysis */}
      <AIAnalysisPanel
        match={match}
        isOpen={aiOpen}
        onToggle={() => setAiOpen(!aiOpen)}
      />
    </div>
  );
}

// ==================== 战队卡片 ====================

function TeamCard({ team, rank }: { team: CS2Team; rank: number }) {
  return (
    <div className="flex items-center gap-4 p-4 rounded-lg hover:bg-white/5 transition cursor-pointer">
      <span className={`w-9 h-9 flex items-center justify-center font-bold text-base rounded-full ${
        rank === 1 ? 'bg-amber-500/20 text-amber-400' :
        rank === 2 ? 'bg-gray-500/20 text-gray-300' :
        rank === 3 ? 'bg-amber-600/20 text-amber-500' :
        'bg-white/10 text-gray-400'
      }`}>
        {rank}
      </span>
      <div className="w-11 h-11 rounded-lg bg-white/10 flex items-center justify-center overflow-hidden">
        <TeamLogo team={team} />
      </div>
      <span className="font-medium text-gray-200 flex-1 text-base">{team.name}</span>
      <span className="text-gray-500 text-base">{team.location || ''}</span>
    </div>
  );
}

// ==================== 市场卡片 ====================

function MarketCard({ market }: { market: CS2Market }) {
  const yesPrice = market.outcomePrices?.[0] ?? 0;
  const noPrice = market.outcomePrices?.[1] ?? 0;

  return (
    <a
      href={getPlatform AUrl(`/event/${market.slug}`)}
      target="_blank"
      rel="noopener noreferrer"
      className="block bg-white/5 border border-white/10 rounded-xl p-5 hover:bg-white/[0.07] hover:border-blue-500/30 transition group"
    >
      <div className="flex gap-4">
        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center flex-shrink-0">
          <span className="text-2xl">🏆</span>
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-white text-base mb-2 group-hover:text-blue-400 transition line-clamp-2">
            {market.question}
          </h4>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-emerald-400 font-medium">Yes {(yesPrice * 100).toFixed(0)}%</span>
            <span className="text-gray-600">|</span>
            <span className="text-red-400">No {(noPrice * 100).toFixed(0)}%</span>
          </div>
          <div className="mt-2 text-sm text-gray-500">
            {formatVolume(market.volume)} 成交量
          </div>
        </div>
      </div>
    </a>
  );
}

// ==================== 赛事卡片 ====================

function TournamentCard({ tournament }: { tournament: CS2Tournament }) {
  const isRunning = tournament.begin_at && new Date(tournament.begin_at) <= new Date();

  return (
    <div className={`flex items-center gap-4 p-4 rounded-xl border transition ${
      isRunning
        ? 'bg-amber-500/10 border-amber-500/20 hover:border-amber-500/40'
        : 'bg-white/5 border-white/10 hover:border-blue-500/30'
    }`}>
      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
        isRunning ? 'bg-amber-500/20' : 'bg-purple-500/20'
      }`}>
        <span className="text-xl">{isRunning ? '🏆' : '🎮'}</span>
      </div>
      <div className="flex-1">
        <h4 className="font-medium text-white text-base">{tournament.name}</h4>
        <p className="text-sm text-gray-500">
          {tournament.prizepool && `${tournament.prizepool} • `}
          {isRunning ? '进行中' : tournament.begin_at && new Date(tournament.begin_at).toLocaleDateString('zh-CN')}
        </p>
      </div>
      {tournament.tier && (
        <span className={`px-3 py-1 text-sm rounded-full ${
          tournament.tier === 's' ? 'bg-amber-500/20 text-amber-400' :
          tournament.tier === 'a' ? 'bg-purple-500/20 text-purple-400' :
          'bg-white/10 text-gray-400'
        }`}>
          {tournament.tier.toUpperCase()} Tier
        </span>
      )}
    </div>
  );
}

// ==================== 主页面 ====================

export default function CS2() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [liveMatches, setLiveMatches] = useState<CS2Match[]>([]);
  const [upcomingMatches, setUpcomingMatches] = useState<CS2Match[]>([]);
  const [teams, setTeams] = useState<CS2Team[]>([]);
  const [tournaments, setTournaments] = useState<CS2Tournament[]>([]);
  const [markets, setMarkets] = useState<CS2Market[]>([]);

  const fetchData = async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setIsRefreshing(true);

    try {
      const response = await marketApi.cs2.getOverview();
      if (response.success && response.data) {
        setLiveMatches(response.data.liveMatches || []);
        setUpcomingMatches(response.data.upcomingMatches || []);
        setTeams(response.data.topTeams || []);
        setTournaments(response.data.tournaments || []);
        setMarkets(response.data.markets || []);
        setError(null);
      }
    } catch (e) {
      console.error('Failed to fetch CS2 data:', e);
      if (isInitial) setError('获取数据失败');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => fetchData(false), 60000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center shadow-lg shadow-orange-500/30">
                <span className="text-xl">🎮</span>
              </div>
              <h1 className="text-2xl font-bold text-white">CS2 电竞预测</h1>
              {liveMatches.length > 0 && (
                <span className="px-3 py-1.5 bg-emerald-500/20 text-emerald-400 text-sm font-medium rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></span>
                  {liveMatches.length} 场直播
                </span>
              )}
            </div>
            <p className="text-gray-400 text-base">实时 CS2 电竞赛事与预测市场</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchData(false)}
              disabled={isRefreshing}
              className="px-5 py-2.5 text-base text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition flex items-center gap-2 disabled:opacity-50"
            >
              <svg className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
              </svg>
              刷新
            </button>
            <a
              href={getPlatform AUrl('/sports/counter-strike')}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white text-base font-medium rounded-lg transition flex items-center gap-2 shadow-lg shadow-blue-500/25"
            >
              在 Platform A 交易
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
              </svg>
            </a>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { icon: '⚡', value: liveMatches.length, label: '正在直播', color: 'from-emerald-500/20 to-green-500/20' },
          { icon: '🎮', value: upcomingMatches.length, label: '即将开始', color: 'from-blue-500/20 to-indigo-500/20' },
          { icon: '👥', value: teams.length, label: '顶级战队', color: 'from-purple-500/20 to-pink-500/20' },
          { icon: '📊', value: markets.length, label: '活跃市场', color: 'from-amber-500/20 to-orange-500/20' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white/5 border border-white/10 rounded-xl p-5">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${stat.color} flex items-center justify-center`}>
                <span className="text-2xl">{stat.icon}</span>
              </div>
              <div>
                <div className="text-3xl font-bold text-white">{stat.value}</div>
                <div className="text-sm text-gray-400">{stat.label}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-8">
          <p className="text-red-400">{error}</p>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: Matches */}
        <div className="lg:col-span-2 space-y-6">
          {/* Live Matches */}
          {liveMatches.length > 0 && (
            <section>
              <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                ⚡ 正在直播
              </h2>
              <div className="space-y-3">
                {liveMatches.map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            </section>
          )}

          {/* Upcoming Matches */}
          <section>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              🎯 即将开始
            </h2>
            {upcomingMatches.length > 0 ? (
              <div className="space-y-3">
                {upcomingMatches.slice(0, 6).map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            ) : (
              <div className="text-center py-12 bg-white/5 border border-white/10 rounded-xl">
                <div className="text-5xl mb-4">🎮</div>
                <h3 className="text-xl font-semibold text-gray-300 mb-2">暂无即将进行的比赛</h3>
                <p className="text-gray-500 text-base">稍后再来查看新的 CS2 比赛</p>
              </div>
            )}
          </section>

          {/* Markets */}
          {markets.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  📊 热门预测市场
                </h2>
                <a
                  href={getPlatform AUrl('/sports/counter-strike')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 text-base hover:underline flex items-center gap-1"
                >
                  Platform A
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
                  </svg>
                </a>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {markets.slice(0, 4).map((market) => (
                  <MarketCard key={market.id} market={market} />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Sidebar */}
        <div className="space-y-6">
          {/* Team Rankings */}
          {teams.length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-xl p-5">
              <h3 className="font-bold text-white text-lg mb-4 flex items-center gap-2">
                👑 世界排名
              </h3>
              <div className="space-y-2">
                {teams.slice(0, 5).map((team, index) => (
                  <TeamCard key={team.id} team={team} rank={index + 1} />
                ))}
              </div>
            </div>
          )}

          {/* Tournaments */}
          {tournaments.length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-xl p-5">
              <h3 className="font-bold text-white text-lg mb-4 flex items-center gap-2">
                🏆 热门赛事
              </h3>
              <div className="space-y-3">
                {tournaments.slice(0, 3).map((tournament) => (
                  <TournamentCard key={tournament.id} tournament={tournament} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-12 pt-6 border-t border-white/10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-base text-gray-500">
          <div>
            数据来源：
            <a href={getPlatform AUrl('/')} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline ml-1">Platform A</a> •
            <a href="https://pandascore.co" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline ml-1">PandaScore</a>
          </div>
          <div className="text-sm text-gray-500">
            ⚠️ 这不是投资建议。交易有风险，请谨慎操作。
          </div>
        </div>
      </div>
    </div>
  );
}
