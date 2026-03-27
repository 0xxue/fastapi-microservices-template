import { useState, useEffect } from 'react';
import { Trophy, TrendingUp, TrendingDown, ChevronDown, Users, DollarSign, BarChart3, X, ExternalLink, Loader2 } from 'lucide-react';

interface Trader {
  address: string;
  name: string;
  avatar: string | null;
  ranking_value: string;
  ranking_change: number;
  rank: number;
  twitter_username: string | null;
  twitter_id: string | null;
}

interface Position {
  market_title: string;
  multi_title: string;
  outcome: string;
  outcome_side: number;
  token_amount: string;
  position_avg_price: string;
  last_price: string;
  value: string;
  profit: string;
  profit_rate: string;
  market_status: number;
  condition_id: string;
  market_id: number;
}

interface Profile {
  volume: string;
  volume_inc_rate: string;
  total_profit: string;
  profit_inc_rate: string;
  net_worth: string;
  portfolio: string;
  follower: number;
  following: number;
  followed: boolean;
  rank_the_week: number;
  user_name: string;
  avatar_url: string;
  twitter_username: string;
  twitter_id: string;
  introduction: string;
}

type DataType = 'volume' | 'profit' | 'points';
type Period = 0 | 1 | 7 | 30;
type Platform = 'platform_b' | 'platform_d' | 'platform_a' | 'platform_c';

// Platform color configurations
const PLATFORM_COLORS: Record<Platform, { bg: string; text: string; border: string; active: string }> = {
  platform_b: { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-200', active: 'bg-blue-500' },
  platform_d: { bg: 'bg-orange-50', text: 'text-orange-600', border: 'border-orange-200', active: 'bg-orange-500' },
  platform_a: { bg: 'bg-purple-50', text: 'text-purple-600', border: 'border-purple-200', active: 'bg-purple-500' },
  platform_c: { bg: 'bg-emerald-50', text: 'text-emerald-600', border: 'border-emerald-200', active: 'bg-emerald-500' },
};

export default function Leaderboard() {
  const [platform, setPlatform] = useState<Platform>('platform_b');
  const [dataType, setDataType] = useState<DataType>('volume');
  const [period, setPeriod] = useState<Period>(0);
  const [traders, setTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Portfolio modal states
  const [selectedTrader, setSelectedTrader] = useState<Trader | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [positionsLoading, setPositionsLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [positionsError, setPositionsError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (platform === 'platform_b') {
      fetchPlatform BLeaderboard();
    } else if (platform === 'platform_a') {
      fetchPlatform ALeaderboard();
    } else if (platform === 'platform_d') {
      fetchPlatform DLeaderboard();
    }
  }, [platform, dataType, period]);

  const fetchPlatform BLeaderboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/platform_b/leaderboard?limit=100&data_type=${dataType}&period=${period}`
      );
      const data = await response.json();
      setTraders(data.data || []);
    } catch (err) {
      setError('Failed to fetch leaderboard');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPlatform BProfile = async (walletAddress: string) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const response = await fetch(
        `/api/v1/platform_b/profile/${walletAddress}`
      );
      const data = await response.json();
      setProfile(data.data || null);
    } catch (err) {
      setProfileError('Failed to fetch profile');
      console.error(err);
    } finally {
      setProfileLoading(false);
    }
  };

  const fetchPlatform BPortfolio = async (walletAddress: string) => {
    setPositionsLoading(true);
    setPositionsError(null);
    try {
      const response = await fetch(
        `/api/v1/platform_b/portfolio/${walletAddress}?limit=100`
      );
      const data = await response.json();
      setPositions(data.data || []);
    } catch (err) {
      setPositionsError('Failed to fetch portfolio');
      console.error(err);
    } finally {
      setPositionsLoading(false);
    }
  };

  const fetchPlatform ALeaderboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const orderBy = dataType === 'volume' ? 'VOL' : 'PNL';
      const timePeriod = period === 0 ? 'all' : (period === 7 ? 'week' : 'day');
      const response = await fetch(
        `/api/v1/platform_a/leaderboard?limit=100&order_by=${orderBy}&time_period=${timePeriod}`
      );
      const data = await response.json();
      setTraders(data.data || []);
    } catch (err) {
      setError('Failed to fetch Platform A leaderboard');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPlatform AProfile = async (walletAddress: string) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const response = await fetch(
        `/api/v1/platform_a/profile/${walletAddress}`
      );
      const data = await response.json();
      setProfile(data.data || null);
    } catch (err) {
      setProfileError('Failed to fetch profile');
      console.error(err);
    } finally {
      setProfileLoading(false);
    }
  };

  const fetchPlatform APositions = async (walletAddress: string) => {
    setPositionsLoading(true);
    setPositionsError(null);
    try {
      const response = await fetch(
        `/api/v1/platform_a/positions/${walletAddress}?limit=100`
      );
      const data = await response.json();
      setPositions(data.data || []);
    } catch (err) {
      setPositionsError('Failed to fetch positions');
      console.error(err);
    } finally {
      setPositionsLoading(false);
    }
  };

  const fetchPlatform DLeaderboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/platform_d/leaderboard?limit=100`
      );
      const data = await response.json();

      // Transform Platform D data to match Trader interface
      const transformedTraders = (data.data || []).map((trader: any, index: number) => ({
        address: trader.address || '',
        name: trader.name || 'Unknown',
        avatar: trader.pfp || null,
        ranking_value: trader.roi || '0',
        ranking_change: 0, // Platform D API doesn't provide change data
        rank: index + 1,
        twitter_username: null,
        twitter_id: null,
      }));

      setTraders(transformedTraders);
    } catch (err) {
      setError('Failed to fetch Platform D leaderboard');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleViewPositions = (trader: Trader) => {
    setSelectedTrader(trader);
    setShowModal(true);
    setProfile(null);
    setPositions([]);

    if (platform === 'platform_b') {
      fetchPlatform BProfile(trader.address);
      fetchPlatform BPortfolio(trader.address);
    } else if (platform === 'platform_a') {
      fetchPlatform AProfile(trader.address);
      fetchPlatform APositions(trader.address);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedTrader(null);
    setProfile(null);
    setPositions([]);
    setProfileError(null);
    setPositionsError(null);
  };

  const formatValue = (value: string, type: DataType) => {
    const numValue = parseFloat(value);
    if (isNaN(numValue)) return '-';

    if (type === 'volume' || type === 'profit') {
      return `$${numValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return numValue.toLocaleString('en-US');
  };

  const formatProfit = (profit: string) => {
    const numValue = parseFloat(profit);
    if (isNaN(numValue)) return '-';
    const sign = numValue >= 0 ? '+' : '';
    return `${sign}$${numValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatProfitRate = (rate: string) => {
    const numValue = parseFloat(rate) * 100;
    if (isNaN(numValue)) return '-';
    const sign = numValue >= 0 ? '+' : '';
    return `${sign}${numValue.toFixed(2)}%`;
  };

  const formatMoney = (value: string) => {
    const numValue = parseFloat(value);
    if (isNaN(numValue)) return '-';

    if (Math.abs(numValue) >= 1000000) {
      return `$${(numValue / 1000000).toFixed(2)}M`;
    } else if (Math.abs(numValue) >= 1000) {
      return `$${(numValue / 1000).toFixed(2)}K`;
    }
    return `$${numValue.toFixed(2)}`;
  };

  const formatIncRate = (rate: string) => {
    const numValue = parseFloat(rate) * 100;
    if (isNaN(numValue) || numValue === 0) return null;
    const sign = numValue > 0 ? '+' : '';
    return `${sign}${numValue.toFixed(2)}%`;
  };

  const getDataTypeLabel = (type: DataType) => {
    return type.charAt(0).toUpperCase() + type.slice(1);
  };

  const getRankBadge = (rank: number) => {
    if (rank === 1) return <span className="w-8 h-8 flex items-center justify-center bg-gradient-to-br from-yellow-400 to-amber-500 text-white rounded-full font-bold text-sm shadow-lg">1</span>;
    if (rank === 2) return <span className="w-8 h-8 flex items-center justify-center bg-gradient-to-br from-slate-300 to-slate-400 text-white rounded-full font-bold text-sm shadow">2</span>;
    if (rank === 3) return <span className="w-8 h-8 flex items-center justify-center bg-gradient-to-br from-amber-600 to-amber-700 text-white rounded-full font-bold text-sm shadow">3</span>;
    return <span className="w-8 h-8 flex items-center justify-center bg-slate-100 text-slate-600 rounded-full font-medium text-sm">{rank}</span>;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/25">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">交易员排行榜</h1>
            <p className="text-sm text-slate-500">
              查看各平台顶级交易员的交易量、盈亏和表现排名
            </p>
          </div>
        </div>
      </div>

      {/* Platform Tabs + Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Platform Tabs */}
          <div className="flex gap-2">
            {(['platform_b', 'platform_d', 'platform_a', 'platform_c'] as Platform[]).map((p) => {
              const colors = PLATFORM_COLORS[p];
              const isActive = platform === p;
              return (
                <button
                  key={p}
                  onClick={() => setPlatform(p)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? `${colors.active} text-white shadow-lg`
                      : `${colors.bg} ${colors.text} hover:opacity-80`
                  }`}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              );
            })}
          </div>

          {/* Filters */}
          {(platform === 'platform_b' || platform === 'platform_a') && (
            <div className="flex gap-3">
              {/* Data Type Filter */}
              <div className="relative">
                <select
                  className="appearance-none bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 pr-10 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent cursor-pointer"
                  value={dataType}
                  onChange={(e) => setDataType(e.target.value as DataType)}
                >
                  <option value="volume">交易量</option>
                  <option value="profit">{platform === 'platform_a' ? 'PnL' : '盈利'}</option>
                  {platform === 'platform_b' && <option value="points">积分</option>}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>

              {/* Period Filter */}
              <div className="relative">
                <select
                  className="appearance-none bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 pr-10 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent cursor-pointer"
                  value={period}
                  onChange={(e) => setPeriod(parseInt(e.target.value) as Period)}
                >
                  <option value="0">全部时间</option>
                  <option value="1">24小时</option>
                  <option value="7">7天</option>
                  <option value="30">30天</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 flex justify-center items-center">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Leaderboard Table */}
      {!loading && !error && (platform === 'platform_b' || platform === 'platform_a' || platform === 'platform_d') && traders.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider w-20">
                    排名
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    交易员
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    {getDataTypeLabel(dataType)}
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider w-32">
                    变化
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider w-40">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {traders.map((trader) => (
                  <tr key={trader.address} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4">
                      {getRankBadge(trader.rank)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        {trader.avatar ? (
                          <img
                            src={trader.avatar}
                            alt={trader.name}
                            className="w-10 h-10 rounded-full ring-2 ring-slate-100"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center ring-2 ring-slate-100">
                            <span className="text-white font-semibold text-sm">
                              {trader.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">
                            {trader.name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">
                            {trader.address.slice(0, 6)}...{trader.address.slice(-4)}
                          </div>
                          {trader.twitter_username && (
                            <a
                              href={`https://twitter.com/${trader.twitter_username}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-blue-500 hover:text-blue-600 flex items-center gap-1"
                            >
                              @{trader.twitter_username}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-lg font-bold text-slate-900">
                        {formatValue(trader.ranking_value, dataType)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {trader.ranking_change > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                          <TrendingUp className="w-4 h-4" />
                          {trader.ranking_change}
                        </span>
                      )}
                      {trader.ranking_change < 0 && (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-medium">
                          <TrendingDown className="w-4 h-4" />
                          {Math.abs(trader.ranking_change)}
                        </span>
                      )}
                      {trader.ranking_change === 0 && (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleViewPositions(trader)}
                        className="px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Empty State for Platform B/Platform A/Platform D */}
      {!loading && !error && (platform === 'platform_b' || platform === 'platform_a' || platform === 'platform_d') && traders.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
              <BarChart3 className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="font-semibold text-amber-800">
                {platform === 'platform_a' && 'Platform A 排行榜数据不可用'}
                {platform === 'platform_b' && '暂无排行榜数据'}
                {platform === 'platform_d' && 'Platform D 排行榜数据不可用'}
              </h3>
              <p className="text-sm text-amber-700 mt-1">
                {platform === 'platform_a' && 'Platform A Data API 排行榜端点当前不可用，可能是由于 API 变更或身份验证要求。'}
                {platform === 'platform_b' && '未找到符合所选条件的交易员，请尝试调整筛选条件。'}
                {platform === 'platform_d' && '当前 Platform D 挑战尚无活跃的排行榜数据，排名将在交易员开始参与后显示。'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Placeholder for Platform C */}
      {!loading && !error && platform === 'platform_c' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h3 className="font-semibold text-emerald-800">Platform C 排行榜即将推出...</h3>
              <p className="text-sm text-emerald-700 mt-1">我们正在开发 Platform C 平台的排行榜功能</p>
            </div>
          </div>
        </div>
      )}

      {/* Data Update Info */}
      <div className="text-center text-sm text-slate-400">
        数据每 5 分钟更新一次
      </div>

      {/* Portfolio Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen p-4">
            {/* Background overlay */}
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
              onClick={closeModal}
            />

            {/* Modal */}
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden">
              {/* Header */}
              <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between z-10">
                <div className="flex items-center gap-4">
                  {selectedTrader?.avatar ? (
                    <img
                      src={selectedTrader.avatar}
                      alt={selectedTrader.name}
                      className="w-12 h-12 rounded-full ring-2 ring-slate-100"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center ring-2 ring-slate-100">
                      <span className="text-white font-bold text-lg">
                        {selectedTrader?.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">
                      {selectedTrader?.name}
                    </h3>
                    <p className="text-sm text-slate-500 font-mono">
                      {selectedTrader?.address}
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeModal}
                  className="w-10 h-10 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>

              {/* Content */}
              <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
                {/* Profile Statistics */}
                {profileLoading && (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
                  </div>
                )}

                {profileError && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6">
                    <p className="text-sm text-red-700">{profileError}</p>
                  </div>
                )}

                {!profileLoading && !profileError && profile && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    {/* Trading Volume */}
                    <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 border border-slate-200">
                      <div className="flex items-center gap-2 mb-2">
                        <BarChart3 className="w-4 h-4 text-slate-500" />
                        <p className="text-xs text-slate-500 font-medium uppercase">交易量</p>
                      </div>
                      <p className="text-2xl font-bold text-slate-900">{formatMoney(profile.volume)}</p>
                      {formatIncRate(profile.volume_inc_rate) && (
                        <p className={`text-sm mt-1 font-medium ${parseFloat(profile.volume_inc_rate) >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {formatIncRate(profile.volume_inc_rate)}
                        </p>
                      )}
                    </div>

                    {/* Total P&L */}
                    <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 border border-slate-200">
                      <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="w-4 h-4 text-slate-500" />
                        <p className="text-xs text-slate-500 font-medium uppercase">总盈亏</p>
                      </div>
                      <p className={`text-2xl font-bold ${parseFloat(profile.total_profit) >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                        {formatMoney(profile.total_profit)}
                      </p>
                      {formatIncRate(profile.profit_inc_rate) && (
                        <p className={`text-sm mt-1 font-medium ${parseFloat(profile.profit_inc_rate) >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {formatIncRate(profile.profit_inc_rate)}
                        </p>
                      )}
                    </div>

                    {/* Net Worth */}
                    <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 border border-slate-200">
                      <div className="flex items-center gap-2 mb-2">
                        <DollarSign className="w-4 h-4 text-slate-500" />
                        <p className="text-xs text-slate-500 font-medium uppercase">净值</p>
                      </div>
                      <p className="text-2xl font-bold text-slate-900">{formatMoney(profile.net_worth)}</p>
                    </div>

                    {/* Followers */}
                    <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 border border-slate-200">
                      <div className="flex items-center gap-2 mb-2">
                        <Users className="w-4 h-4 text-slate-500" />
                        <p className="text-xs text-slate-500 font-medium uppercase">粉丝</p>
                      </div>
                      <p className="text-2xl font-bold text-slate-900">{profile.follower.toLocaleString()}</p>
                      <p className="text-sm text-slate-500 mt-1">关注: {profile.following}</p>
                    </div>
                  </div>
                )}

                {/* Positions Section */}
                <div>
                  <h4 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-indigo-500" />
                    持仓详情
                  </h4>

                  {positionsLoading && (
                    <div className="flex justify-center py-8">
                      <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
                    </div>
                  )}

                  {positionsError && (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                      <p className="text-sm text-red-700">{positionsError}</p>
                    </div>
                  )}

                  {!positionsLoading && !positionsError && positions.length === 0 && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center">
                      <p className="text-slate-500">暂无持仓数据</p>
                    </div>
                  )}

                  {!positionsLoading && !positionsError && positions.length > 0 && (
                    <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
                      <div className="overflow-x-auto max-h-96">
                        <table className="w-full">
                          <thead className="bg-slate-100 sticky top-0">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">市场</th>
                              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">方向</th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase">数量</th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase">均价</th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase">现价</th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase">价值</th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase">盈亏</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {positions.map((pos, idx) => (
                              <tr key={idx} className="hover:bg-white transition-colors">
                                <td className="px-4 py-3">
                                  <div className="font-medium text-slate-900 text-sm">
                                    {pos.multi_title || pos.market_title}
                                  </div>
                                  {pos.multi_title && (
                                    <div className="text-xs text-slate-500">{pos.market_title}</div>
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <span className={`inline-flex px-2.5 py-1 text-xs font-semibold rounded-full ${
                                    pos.outcome === 'YES' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                                  }`}>
                                    {pos.outcome}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right text-sm font-medium text-slate-900">
                                  {parseFloat(pos.token_amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                                </td>
                                <td className="px-4 py-3 text-right text-sm text-slate-500">
                                  ${parseFloat(pos.position_avg_price).toFixed(3)}
                                </td>
                                <td className="px-4 py-3 text-right text-sm text-slate-500">
                                  ${parseFloat(pos.last_price).toFixed(3)}
                                </td>
                                <td className="px-4 py-3 text-right text-sm font-medium text-slate-900">
                                  ${parseFloat(pos.value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className={parseFloat(pos.profit) >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                                    <div className="text-sm font-semibold">{formatProfit(pos.profit)}</div>
                                    <div className="text-xs">{formatProfitRate(pos.profit_rate)}</div>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
