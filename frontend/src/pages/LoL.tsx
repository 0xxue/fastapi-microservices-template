import { useState, useEffect } from 'react';
import { Clock, ChevronLeft, ChevronRight, X } from 'lucide-react';
import api, { getPlatform AUrl } from '../api';

// ==================== 类型定义 ====================

interface LoLMatch {
  id: string;
  platform_a?: any;
  esports?: any;
  teamA: {
    name: string;
    code: string;
    logo?: string;
    record?: { wins: number; losses: number };
    cn?: string;
  };
  teamB: {
    name: string;
    code: string;
    logo?: string;
    record?: { wins: number; losses: number };
    cn?: string;
  };
  league: {
    name: string;
    slug: string;
    image?: string;
  };
  startTime: string;
  state: 'unstarted' | 'inProgress' | 'completed';
  matchType: string;
  hasMarket: boolean;
  priceA?: number;
  priceB?: number;
  volume?: number;
  liquidity?: number;
  marketCount?: number;
}

interface Stats {
  total_matches: number;
  matches_with_market: number;
  total_volume: number;
  total_liquidity: number;
  live_count: number;
}

// ==================== 工具函数 ====================

function formatVolume(volume: number): string {
  if (volume >= 1000000) return `$${(volume / 1000000).toFixed(1)}M`;
  if (volume >= 1000) return `$${(volume / 1000).toFixed(0)}K`;
  return `$${volume.toFixed(0)}`;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');

  return `${year}年${month}月${day}日 ${hours}:${minutes}`;
}

function getStateColor(state: string): string {
  switch (state) {
    case 'inProgress':
      return 'text-emerald-400';
    case 'completed':
      return 'text-gray-500';
    default:
      return 'text-gray-400';
  }
}

function getStateText(state: string): string {
  switch (state) {
    case 'inProgress':
      return '进行中';
    case 'completed':
      return '已结束';
    default:
      return '未开始';
  }
}

// ==================== 联赛筛选组件 ====================

const LEAGUES = [
  { slug: 'all', name: '全部联赛', icon: '🌐' },
  { slug: 'lpl', name: 'LPL', icon: '🇨🇳' },
  { slug: 'lck', name: 'LCK', icon: '🇰🇷' },
  { slug: 'lec', name: 'LEC', icon: '🇪🇺' },
  { slug: 'lcs', name: 'LCS', icon: '🇺🇸' },
  { slug: 'worlds', name: 'Worlds', icon: '🏆' },
  { slug: 'msi', name: 'MSI', icon: '⚔️' },
  { slug: 'lit', name: 'LIT', icon: '🇮🇹' },
  { slug: 'lckc', name: 'LCKC', icon: '🌟' },
];

function LeagueFilter({ selected, onChange }: { selected: string; onChange: (league: string) => void }) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
      {LEAGUES.map((league) => (
        <button
          key={league.slug}
          onClick={() => onChange(league.slug)}
          className={`
            flex items-center gap-2 px-6 py-3 rounded-xl whitespace-nowrap font-semibold
            transition-all duration-200 border
            ${
              selected === league.slug
                ? 'bg-gradient-to-r from-indigo-500 to-purple-500 border-indigo-500 text-white shadow-lg shadow-indigo-500/30'
                : 'bg-white/5 border-white/10 text-gray-400 hover:bg-white/10 hover:border-indigo-500/30 hover:text-white'
            }
          `}
        >
          <span>{league.icon}</span>
          <span>{league.name}</span>
        </button>
      ))}
    </div>
  );
}

// ==================== 详情模态框组件 ====================

function MatchDetailModal({ match, onClose }: { match: LoLMatch | null; onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<'overview' | 'teams' | 'analysis'>('overview');

  if (!match) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-[#0A0A0F] rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-8">
          {/* 关闭按钮 */}
          <div className="flex justify-end mb-4">
            <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* 标签页 */}
          <div className="flex gap-4 mb-8 border-b border-white/10">
            <button
              onClick={() => setActiveTab('overview')}
              className={`pb-3 px-4 font-semibold transition-colors border-b-2 -mb-0.5 ${
                activeTab === 'overview'
                  ? 'text-indigo-400 border-indigo-400'
                  : 'text-gray-500 border-transparent hover:text-white'
              }`}
            >
              比赛概览
            </button>
            <button
              onClick={() => setActiveTab('teams')}
              className={`pb-3 px-4 font-semibold transition-colors border-b-2 -mb-0.5 ${
                activeTab === 'teams'
                  ? 'text-indigo-400 border-indigo-400'
                  : 'text-gray-500 border-transparent hover:text-white'
              }`}
            >
              队伍详情
            </button>
            <button
              onClick={() => setActiveTab('analysis')}
              className={`pb-3 px-4 font-semibold transition-colors border-b-2 -mb-0.5 ${
                activeTab === 'analysis'
                  ? 'text-indigo-400 border-indigo-400'
                  : 'text-gray-500 border-transparent hover:text-white'
              }`}
            >
              对战分析
            </button>
          </div>

          {/* 比赛概览 */}
          {activeTab === 'overview' && (
            <div>
              {/* 比赛头部 */}
              <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold bg-blue-500/20 border border-blue-500/30 text-blue-400 mb-4">
                  {match.league.name}
                </div>
                <h2 className="text-3xl font-bold mb-4 text-white">
                  {match.teamA.name} vs {match.teamB.name}
                </h2>
                <div className="flex items-center justify-center gap-4 text-gray-400">
                  <span>{match.matchType}</span>
                  <span>•</span>
                  <span>{formatDate(match.startTime)}</span>
                  <span>•</span>
                  <span className={`flex items-center gap-2 font-semibold ${getStateColor(match.state)}`}>
                    {match.state === 'inProgress' && <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>}
                    {getStateText(match.state)}
                  </span>
                </div>
              </div>

              {/* 队伍对比 */}
              <div className="grid grid-cols-3 gap-8 mb-8">
                {/* 队伍 A */}
                <div className="text-center">
                  <div className="w-24 h-24 mx-auto mb-4 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-3xl font-bold text-gray-400">
                    {match.teamA.code.substring(0, 3)}
                  </div>
                  <h3 className="text-2xl font-bold mb-2 text-white">{match.teamA.name}</h3>
                  {match.teamA.cn && (
                    <div className="text-sm text-gray-500 mb-2">{match.teamA.cn}</div>
                  )}
                  <div className="text-gray-400 mb-4">{match.teamA.code}</div>
                  {match.teamA.record && (
                    <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-4">
                      <div className="text-sm text-indigo-400 mb-2 font-medium">战绩</div>
                      <div className="text-3xl font-bold text-indigo-400">
                        {match.teamA.record.wins}-{match.teamA.record.losses}
                      </div>
                    </div>
                  )}
                </div>

                {/* VS */}
                <div className="flex flex-col items-center justify-center">
                  <div className="text-4xl font-bold text-gray-500 mb-4">VS</div>
                </div>

                {/* 队伍 B */}
                <div className="text-center">
                  <div className="w-24 h-24 mx-auto mb-4 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-3xl font-bold text-gray-400">
                    {match.teamB.code.substring(0, 3)}
                  </div>
                  <h3 className="text-2xl font-bold mb-2 text-white">{match.teamB.name}</h3>
                  {match.teamB.cn && (
                    <div className="text-sm text-gray-500 mb-2">{match.teamB.cn}</div>
                  )}
                  <div className="text-gray-400 mb-4">{match.teamB.code}</div>
                  {match.teamB.record && (
                    <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4">
                      <div className="text-sm text-purple-400 mb-2 font-medium">战绩</div>
                      <div className="text-3xl font-bold text-purple-400">
                        {match.teamB.record.wins}-{match.teamB.record.losses}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 市场数据 */}
              {match.hasMarket && (
                <>
                  <div className="grid grid-cols-2 gap-6 mb-8">
                    <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-6">
                      <h4 className="text-lg font-bold mb-4 text-indigo-400">{match.teamA.name} 获胜概率</h4>
                      <div className="text-5xl font-black mb-4 text-indigo-400">
                        {match.priceA ? `${(match.priceA * 100).toFixed(1)}%` : 'N/A'}
                      </div>
                      {match.volume && match.volume > 0 && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-indigo-400/70">成交量</span>
                          <span className="font-bold text-indigo-400">{formatVolume(match.volume)}</span>
                        </div>
                      )}
                    </div>
                    <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-6">
                      <h4 className="text-lg font-bold mb-4 text-purple-400">{match.teamB.name} 获胜概率</h4>
                      <div className="text-5xl font-black mb-4 text-purple-400">
                        {match.priceB ? `${(match.priceB * 100).toFixed(1)}%` : 'N/A'}
                      </div>
                      {match.liquidity && match.liquidity > 0 && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-purple-400/70">流动性</span>
                          <span className="font-bold text-purple-400">{formatVolume(match.liquidity)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 其他盘口 */}
                  {match.platform_a?.markets && match.platform_a.markets.length > 2 && (
                    <div className="bg-white/5 border border-white/10 rounded-xl p-6 mb-6">
                      <h4 className="text-lg font-bold mb-4 text-white">其他盘口</h4>
                      <div className="space-y-3">
                        {match.platform_a.markets.slice(0, 3).map((subMarket: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-lg">
                            <span className="font-medium text-gray-300">{subMarket.question}</span>
                            <div className="flex gap-4">
                              {subMarket.priceA && (
                                <span className="text-indigo-400 font-bold">{(subMarket.priceA * 100).toFixed(1)}%</span>
                              )}
                              {subMarket.priceB && (
                                <span className="text-purple-400 font-bold">{(subMarket.priceB * 100).toFixed(1)}%</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* 操作按钮 */}
              <div className="flex gap-3">
                {match.platform_a?.slug && (
                  <>
                    <a
                      href={`/market/platform_a/${match.platform_a.slug}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white font-semibold rounded-xl transition-all duration-300 shadow-lg shadow-indigo-500/25"
                    >
                      <span>查看完整详情</span>
                    </a>
                    <a
                      href={getPlatform AUrl(`/event/${match.platform_a.slug}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-white/5 border border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10 font-semibold rounded-xl transition-all duration-300"
                    >
                      <span>前往 Platform A 下注</span>
                    </a>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 队伍详情 */}
          {activeTab === 'teams' && (
            <div>
              <div className="text-center mb-8 text-gray-500">
                <p>队伍详细信息（选手阵容等）需要从 LoL Esports API 获取</p>
                <p className="text-sm mt-2">此功能正在开发中...</p>
              </div>
            </div>
          )}

          {/* 对战分析 */}
          {activeTab === 'analysis' && (
            <div>
              <div className="text-center mb-8 text-gray-500">
                <p>历史交锋记录和近期战绩分析</p>
                <p className="text-sm mt-2">此功能正在开发中...</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==================== 比赛卡片组件 ====================

function MatchCard({ match, onShowDetail }: { match: LoLMatch; onShowDetail: (match: LoLMatch) => void }) {
  const isLive = match.state === 'inProgress';
  const hasMarket = match.hasMarket;

  return (
    <div
      className={`bg-white/5 rounded-2xl p-6 border border-white/10 hover:bg-white/[0.07] hover:border-indigo-500/30 transition-all duration-300 ${hasMarket ? 'cursor-pointer' : ''}`}
      onClick={() => hasMarket && onShowDetail(match)}
    >
      {/* 头部信息 */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold bg-blue-500/20 border border-blue-500/30 text-blue-400">
            {match.league.image && (
              <img src={match.league.image} alt={match.league.name} className="w-4 h-4 rounded" />
            )}
            🇨🇳 {match.league.name}
          </span>
          <span className="text-sm text-gray-500 font-medium">{match.matchType}</span>
        </div>
        <div className="flex items-center gap-2">
          {isLive && (
            <span className="flex items-center gap-2 px-3 py-1.5 bg-red-500/20 border border-red-500/30 text-red-400 rounded-full text-sm font-semibold">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
              直播中
            </span>
          )}
          {hasMarket && (
            <span className="px-3 py-1.5 bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 rounded-full text-sm font-semibold">
              💰 有盘口
            </span>
          )}
          {!hasMarket && (
            <span className="px-3 py-1.5 bg-white/5 border border-white/10 text-gray-500 rounded-full text-sm font-semibold">
              无盘口
            </span>
          )}
        </div>
      </div>

      {/* 队伍对战 */}
      <div className="grid grid-cols-[1fr,auto,1fr] gap-6 items-center mb-4">
        {/* 队伍 A */}
        <div className="flex items-center justify-end gap-3">
          <div className="text-right">
            <div className="text-base font-bold text-white mb-0.5">{match.teamA.name || match.teamA.code}</div>
            {match.teamA.cn && (
              <div className="text-[10px] text-gray-500 mb-1">{match.teamA.cn}</div>
            )}
            <div className="text-xs text-gray-500 font-medium mb-2">
              {match.teamA.code}
              {match.teamA.record && ` • ${match.teamA.record.wins}-${match.teamA.record.losses}`}
            </div>
            {hasMarket && match.priceA && (
              <div className="text-2xl font-black text-indigo-400">{(match.priceA * 100).toFixed(1)}%</div>
            )}
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-lg font-bold text-gray-400">
            {match.teamA.code.substring(0, 3)}
          </div>
        </div>

        {/* VS */}
        <div className="flex flex-col items-center gap-1">
          <div className="text-sm font-bold text-gray-500">VS</div>
        </div>

        {/* 队伍 B */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-lg font-bold text-gray-400">
            {match.teamB.code.substring(0, 3)}
          </div>
          <div className="text-left">
            <div className="text-base font-bold text-white mb-0.5">{match.teamB.name || match.teamB.code}</div>
            {match.teamB.cn && (
              <div className="text-[10px] text-gray-500 mb-1">{match.teamB.cn}</div>
            )}
            <div className="text-xs text-gray-500 font-medium mb-2">
              {match.teamB.code}
              {match.teamB.record && ` • ${match.teamB.record.wins}-${match.teamB.record.losses}`}
            </div>
            {hasMarket && match.priceB && (
              <div className="text-2xl font-black text-purple-400">{(match.priceB * 100).toFixed(1)}%</div>
            )}
          </div>
        </div>
      </div>

      {/* 底部信息 */}
      <div className="flex items-center justify-between pt-3 border-t border-white/10">
        <div className="flex items-center gap-4 text-xs">
          <span className={`flex items-center gap-1.5 font-semibold ${getStateColor(match.state)}`}>
            <Clock className="w-3.5 h-3.5" />
            {getStateText(match.state)}
          </span>
          <span className="text-gray-500">{formatDate(match.startTime)}</span>
        </div>
        {hasMarket && (match.volume || match.liquidity) && (
          <div className="flex items-center gap-4">
            {match.volume && match.volume > 0 && (
              <div className="text-right">
                <div className="text-[10px] text-gray-500 mb-0.5">成交量</div>
                <div className="text-sm font-bold text-indigo-400">{formatVolume(match.volume)}</div>
              </div>
            )}
            {match.liquidity && match.liquidity > 0 && (
              <div className="text-right">
                <div className="text-[10px] text-gray-500 mb-0.5">流动性</div>
                <div className="text-sm font-bold text-purple-400">{formatVolume(match.liquidity)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== 分页组件 ====================

function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const pages = [];
  const maxVisible = 5;

  let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
  let endPage = Math.min(totalPages, startPage + maxVisible - 1);

  if (endPage - startPage + 1 < maxVisible) {
    startPage = Math.max(1, endPage - maxVisible + 1);
  }

  for (let i = startPage; i <= endPage; i++) {
    pages.push(i);
  }

  return (
    <div className="flex items-center justify-center gap-2 mt-8">
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:bg-white/10 hover:border-indigo-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      {startPage > 1 && (
        <>
          <button
            onClick={() => onPageChange(1)}
            className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:bg-white/10 hover:border-indigo-500/30 transition-all"
          >
            1
          </button>
          {startPage > 2 && <span className="text-gray-500">...</span>}
        </>
      )}

      {pages.map((page) => (
        <button
          key={page}
          onClick={() => onPageChange(page)}
          className={`px-4 py-2 rounded-lg font-semibold transition-all ${
            currentPage === page
              ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-lg shadow-indigo-500/30'
              : 'bg-white/5 border border-white/10 text-gray-400 hover:bg-white/10 hover:border-indigo-500/30'
          }`}
        >
          {page}
        </button>
      ))}

      {endPage < totalPages && (
        <>
          {endPage < totalPages - 1 && <span className="text-gray-500">...</span>}
          <button
            onClick={() => onPageChange(totalPages)}
            className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:bg-white/10 hover:border-indigo-500/30 transition-all"
          >
            {totalPages}
          </button>
        </>
      )}

      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:bg-white/10 hover:border-indigo-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}

// ==================== 主组件 ====================

export default function LoLPage() {
  const [matches, setMatches] = useState<LoLMatch[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLeague, setSelectedLeague] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedMatch, setSelectedMatch] = useState<LoLMatch | null>(null);
  const itemsPerPage = 10;

  useEffect(() => {
    loadMatches();
  }, [selectedLeague]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedLeague]);

  const loadMatches = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = selectedLeague !== 'all' ? { league: selectedLeague } : {};
      const response = await api.get('/lol/merged-schedule', { params });

      setMatches(response.data.matches || []);
      setStats(response.data.stats || null);
    } catch (err: any) {
      console.error('Failed to load LoL matches:', err);
      setError(err.response?.data?.detail || '加载失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  // 计算分页
  const totalPages = Math.ceil(matches.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentMatches = matches.slice(startIndex, endIndex);

  return (
    <>
      {/* 详情模态框 */}
      {selectedMatch && <MatchDetailModal match={selectedMatch} onClose={() => setSelectedMatch(null)} />}

      <div className="p-6">
        {/* 头部 */}
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-yellow-500 to-orange-600 flex items-center justify-center shadow-lg shadow-yellow-500/30">
              <span className="text-2xl">🎮</span>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white mb-1">英雄联盟赛程</h1>
              <p className="text-gray-400">实时整合 Platform A 预测市场与 LoL Esports 官方赛程数据</p>
            </div>
          </div>
        </div>

        {/* 统计卡片 */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
            <div className="bg-white/5 rounded-xl p-5 border border-white/10 hover:bg-white/[0.07] transition-all">
              <div className="text-gray-400 text-sm font-medium mb-2">总比赛数</div>
              <div className="text-3xl font-bold text-white">{stats.total_matches}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-5 border border-white/10 hover:bg-white/[0.07] transition-all">
              <div className="text-gray-400 text-sm font-medium mb-2">有盘口</div>
              <div className="text-3xl font-bold text-emerald-400">{stats.matches_with_market}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-5 border border-white/10 hover:bg-white/[0.07] transition-all">
              <div className="text-gray-400 text-sm font-medium mb-2">直播中</div>
              <div className="text-3xl font-bold text-red-400 flex items-center gap-2">
                {stats.live_count > 0 && <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>}
                {stats.live_count}
              </div>
            </div>
            <div className="bg-white/5 rounded-xl p-5 border border-white/10 hover:bg-white/[0.07] transition-all">
              <div className="text-gray-400 text-sm font-medium mb-2">总成交量</div>
              <div className="text-3xl font-bold text-indigo-400">{formatVolume(stats.total_volume)}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-5 border border-white/10 hover:bg-white/[0.07] transition-all">
              <div className="text-gray-400 text-sm font-medium mb-2">总流动性</div>
              <div className="text-3xl font-bold text-purple-400">{formatVolume(stats.total_liquidity)}</div>
            </div>
          </div>
        )}

        {/* 联赛筛选 */}
        <div className="mb-8 overflow-x-auto scrollbar-hide">
          <LeagueFilter selected={selectedLeague} onChange={setSelectedLeague} />
        </div>

        {/* 加载状态 */}
        {loading && (
          <div className="text-center py-12">
            <div className="inline-block w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-gray-400">加载中...</p>
          </div>
        )}

        {/* 错误状态 */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400">
            {error}
          </div>
        )}

        {/* 比赛列表 */}
        {!loading && !error && matches.length > 0 && (
          <>
            <div className="space-y-5">
              {currentMatches.map((match) => (
                <MatchCard key={match.id} match={match} onShowDetail={setSelectedMatch} />
              ))}
            </div>

            {/* 分页 */}
            {totalPages > 1 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            )}
          </>
        )}

        {/* 空状态 */}
        {!loading && !error && matches.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-400 text-lg font-medium">暂无比赛数据</p>
            <p className="text-gray-500 text-sm mt-2">请稍后再试或切换联赛筛选</p>
          </div>
        )}

        {/* 页脚 */}
        <div className="mt-12 text-center text-gray-500 text-sm">
          <p>数据实时更新 • 最后更新: {new Date().toLocaleString('zh-CN')}</p>
        </div>
      </div>
    </>
  );
}
