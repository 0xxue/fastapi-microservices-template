import { useState, useEffect } from 'react';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { TrendingUp, Trophy, Activity, BarChart3, Wallet, Copy, Check } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useLanguage } from '../i18n';

interface Trader {
  address: string;
  name: string;
  avatar: string | null;
  ranking_value: string;
  ranking_change: number;
  rank: number;
  twitter_username: string | null;
  twitter_id: string | null;
  volume?: number;
  pnl?: number;
  profile_image?: string;
  nickname?: string; // For Platform C
  num_markets_traded?: number; // For Platform C
}

type Platform = 'platform_a' | 'platform_b' | 'platform_d' | 'platform_c';

// Platform C 3-column leaderboard component
function Platform CLeaderboard({ timePeriod, category, onTraderClick, t }: {
  timePeriod: 'week' | 'day' | 'all',
  category: string,
  onTraderClick: (trader: Trader) => void,
  t: any
}) {
  const [volumeTraders, setVolumeTraders] = useState<Trader[]>([]);
  const [profitTraders, setProfitTraders] = useState<Trader[]>([]);
  const [predictionsTraders, setPredictionsTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchAllLeaderboards();
  }, [timePeriod, category]);

  const fetchAllLeaderboards = async () => {
    setLoading(true);
    try {
      const sinceDayBefore = timePeriod === 'all' ? 0 : timePeriod === 'week' ? 6 : 22;
      const categoryParam = category === 'All' ? '' : `&category=${encodeURIComponent(category)}`;

      // Fetch all 3 leaderboards in parallel
      const [volumeRes, profitRes, predictionsRes] = await Promise.all([
        fetch(`/api/v1/platform_c/leaderboard?limit=20&metric_name=volume&since_day_before=${sinceDayBefore}${categoryParam}`),
        fetch(`/api/v1/platform_c/leaderboard?limit=20&metric_name=projected_pnl&since_day_before=${sinceDayBefore}${categoryParam}`),
        fetch(`/api/v1/platform_c/leaderboard?limit=20&metric_name=num_markets_traded&since_day_before=${sinceDayBefore}${categoryParam}`)
      ]);

      const [volumeData, profitData, predictionsData] = await Promise.all([
        volumeRes.json(),
        profitRes.json(),
        predictionsRes.json()
      ]);

      const transformTrader = (trader: any, metric: string) => ({
        address: trader.nickname || '',
        name: trader.nickname || 'Unknown',
        nickname: trader.nickname,
        avatar: trader.profile_image_path ? `https://platform_c-profile-images.s3.amazonaws.com/${trader.profile_image_path}` : null,
        profile_image: trader.profile_image_path ? `https://platform_c-profile-images.s3.amazonaws.com/${trader.profile_image_path}` : null,
        ranking_value: trader.value?.toString() || '0',
        ranking_change: 0,
        rank: trader.rank || 0,
        twitter_username: null,
        twitter_id: null,
        volume: metric === 'volume' ? trader.value : 0,
        pnl: metric === 'projected_pnl' ? trader.value : 0,
        num_markets_traded: metric === 'num_markets_traded' ? trader.value : 0,
      });

      setVolumeTraders((volumeData.data || []).map((t: any) => transformTrader(t, 'volume')));
      setProfitTraders((profitData.data || []).map((t: any) => transformTrader(t, 'projected_pnl')));
      setPredictionsTraders((predictionsData.data || []).map((t: any) => transformTrader(t, 'num_markets_traded')));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const getRankBadge = (rank: number) => {
    if (rank <= 3) return `#${rank}`;
    return rank;
  };

  const LeaderboardColumn = ({ title, icon, traders, metricType }: {
    title: string,
    icon: React.ReactNode,
    traders: Trader[],
    metricType: 'volume' | 'pnl' | 'predictions'
  }) => (
    <div className="bg-white/5 rounded-xl border border-white/10 flex-1">
      <div className="px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          {icon}
          <h3 className="text-lg font-semibold text-white">{title}</h3>
        </div>
      </div>
      <div className="p-4">
        <div className="space-y-2">
          {traders.map((trader) => (
            <div
              key={trader.address}
              onClick={() => onTraderClick(trader)}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-white/5 cursor-pointer transition-colors"
            >
              <div className="w-8 text-center">
                <span className={`text-sm font-semibold ${trader.rank <= 3 ? 'text-yellow-400' : 'text-gray-400'}`}>
                  {getRankBadge(trader.rank)}
                </span>
              </div>
              {trader.profile_image ? (
                <img
                  src={trader.profile_image}
                  alt={trader.name}
                  className="w-8 h-8 rounded-full"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
                  <span className="text-white font-bold text-xs">
                    {trader.name[0]?.toUpperCase() || '?'}
                  </span>
                </div>
              )}
              <span className="flex-1 text-base font-medium text-white truncate">
                {trader.name}
              </span>
              <span className={`text-base font-bold ${
                metricType === 'pnl' && parseFloat(trader.ranking_value) < 0 ? 'text-rose-400' :
                metricType === 'pnl' && parseFloat(trader.ranking_value) >= 0 ? 'text-emerald-400' :
                'text-white'
              }`}>
                {metricType === 'predictions'
                  ? Math.round(parseFloat(trader.ranking_value))
                  : formatCurrency(parseFloat(trader.ranking_value))
                }
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <LeaderboardColumn
        title={t.leaderboard.volume}
        icon={<BarChart3 className="w-5 h-5 text-indigo-400" />}
        traders={volumeTraders}
        metricType="volume"
      />
      <LeaderboardColumn
        title={t.leaderboard.profit}
        icon={<TrendingUp className="w-5 h-5 text-emerald-400" />}
        traders={profitTraders}
        metricType="pnl"
      />
      <LeaderboardColumn
        title={t.leaderboard.predictions}
        icon={<Activity className="w-5 h-5 text-purple-400" />}
        traders={predictionsTraders}
        metricType="predictions"
      />
    </div>
  );
}

export default function LeaderboardNew() {
  const { t } = useLanguage();
  const [platform, setPlatform] = useState<Platform>('platform_a');
  const [sortBy, setSortBy] = useState<'volume' | 'pnl'>('volume');
  const [timePeriod, setTimePeriod] = useState<'week' | 'day' | 'all'>('week');
  const [traders, setTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(false);
  const [platform_cMetric] = useState<'volume' | 'projected_pnl' | 'num_markets_traded'>('volume');
  const [platform_cCategory, setPlatform CCategory] = useState<string>('All');
  const [selectedTrader, setSelectedTrader] = useState<Trader | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [profileStats, setProfileStats] = useState<any>(null);
  const [pnlData, setPnlData] = useState<any[]>([]);
  const [platform_bProfile, setPlatform BProfile] = useState<any>(null);
  const [platform_bPositions, setPlatform BPositions] = useState<any[]>([]);
  const [polyPositions, setPolyPositions] = useState<any[]>([]);
  const [platform_cProfile, setPlatform CProfile] = useState<any>(null);
  const [platform_cMetrics, setPlatform CMetrics] = useState<any>(null);
  const [platform_cCategoryMetrics, setPlatform CCategoryMetrics] = useState<any[]>([]);
  const [platform_dPositions, setPlatform DPositions] = useState<any>(null);
  const [platform_dLoading, setPlatform DLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    fetchLeaderboard();
  }, [platform, sortBy, timePeriod, platform_cMetric, platform_cCategory]);

  const fetchLeaderboard = async () => {
    setLoading(true);
    setTraders([]); // Clear previous data immediately when switching platforms
    try {
      if (platform === 'platform_a') {
        const orderBy = sortBy === 'volume' ? 'VOL' : 'PNL';
        const response = await fetch(
          `/api/v1/platform_a/leaderboard?limit=100&order_by=${orderBy}&time_period=${timePeriod}`
        );
        const data = await response.json();
        setTraders(data.data || []);
      } else if (platform === 'platform_b') {
        const dataType = sortBy === 'volume' ? 'volume' : 'profit';
        const periodMap = { 'day': 1, 'week': 7, 'all': 0 };
        const period = periodMap[timePeriod];
        const response = await fetch(
          `/api/v1/platform_b/leaderboard?limit=100&data_type=${dataType}&period=${period}`
        );
        const data = await response.json();
        // Transform Platform B data to match our interface
        const transformedTraders = (data.data || []).map((trader: any) => ({
          address: trader.address || trader.wallet_address || '',
          name: trader.name || trader.user_name || 'Unknown',
          avatar: trader.avatar || trader.avatar_url || null,
          profile_image: trader.avatar || trader.avatar_url || null,
          ranking_value: trader.ranking_value || '0',
          ranking_change: trader.ranking_change || 0,
          rank: trader.rank || 0,
          twitter_username: trader.twitter_username || null,
          twitter_id: trader.twitter_id || null,
          // For Platform B, ranking_value contains the actual volume or profit based on dataType
          volume: dataType === 'volume' ? parseFloat(trader.ranking_value || '0') : 0,
          pnl: dataType === 'profit' ? parseFloat(trader.ranking_value || '0') : 0,
        }));
        setTraders(transformedTraders);
      } else if (platform === 'platform_d') {
        const response = await fetch(
          `/api/v1/platform_d/leaderboard?limit=50`
        );
        const data = await response.json();
        const transformedTraders = (data.data || []).map((trader: any, index: number) => ({
          address: trader.address || '',
          name: trader.name || 'Unknown',
          avatar: trader.pfp || null,
          profile_image: trader.pfp || null,
          ranking_value: trader.roi || '0',
          ranking_change: 0,
          rank: index + 1,
          twitter_username: null,
          twitter_id: null,
          volume: 0,
          pnl: parseFloat(trader.roi || '0'),
        }));
        setTraders(transformedTraders);
      } else if (platform === 'platform_c') {
        // Map timePeriod to since_day_before: 0=all time, 6=week, 22=month (Platform C doesn't have day)
        const sinceDayBefore = timePeriod === 'all' ? 0 : timePeriod === 'week' ? 6 : 22;
        const categoryParam = platform_cCategory === 'All' ? '' : `&category=${encodeURIComponent(platform_cCategory)}`;
        const response = await fetch(
          `/api/v1/platform_c/leaderboard?limit=100&metric_name=${platform_cMetric}&since_day_before=${sinceDayBefore}${categoryParam}`
        );
        const data = await response.json();
        const transformedTraders = (data.data || []).map((trader: any) => ({
          address: trader.nickname || '',
          name: trader.nickname || 'Unknown',
          nickname: trader.nickname,
          avatar: trader.profile_image_path ? `https://platform_c-profile-images.s3.amazonaws.com/${trader.profile_image_path}` : null,
          profile_image: trader.profile_image_path ? `https://platform_c-profile-images.s3.amazonaws.com/${trader.profile_image_path}` : null,
          ranking_value: trader.value?.toString() || '0',
          ranking_change: 0,
          rank: trader.rank || 0,
          twitter_username: null,
          twitter_id: null,
          volume: platform_cMetric === 'volume' ? trader.value : 0,
          pnl: platform_cMetric === 'projected_pnl' ? trader.value : 0,
          num_markets_traded: platform_cMetric === 'num_markets_traded' ? trader.value : 0,
        }));
        setTraders(transformedTraders);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const getRankBadge = (rank: number) => {
    if (rank === 1) return <Badge variant="default" className="bg-gradient-to-r from-yellow-400 to-yellow-600 text-black">Champion</Badge>;
    if (rank === 2) return <Badge variant="secondary" className="bg-gradient-to-r from-gray-300 to-gray-400 text-black">Runner-up</Badge>;
    if (rank === 3) return <Badge className="bg-gradient-to-r from-amber-500 to-amber-700 text-white">3rd Place</Badge>;
    if (rank <= 10) return <Badge variant="outline" className="border-blue-400 text-blue-400">Top 10</Badge>;
    return null;
  };

  const handleViewInsights = async (trader: Trader) => {
    setSelectedTrader(trader);
    setShowModal(true);
    setProfileStats(null);
    setPnlData([]);
    setPlatform BProfile(null);
    setPlatform BPositions([]);
    setPolyPositions([]);
    setPlatform CProfile(null);
    setPlatform CMetrics(null);
    setPlatform CCategoryMetrics([]);
    setPlatform DPositions(null);
    setPlatform DLoading(false);

    // Fetch detailed data based on platform
    try {
      if (platform === 'platform_a') {
        // Fetch profile stats
        const statsResponse = await fetch(
          `https://platform_a.com/api/profile/stats?proxyAddress=${trader.address}&username=${trader.name}`
        );
        const stats = await statsResponse.json();
        setProfileStats(stats);

        // Fetch PnL data
        const pnlResponse = await fetch(
          `https://user-pnl-api.platform_a.com/user-pnl?user_address=${trader.address}&interval=1m&fidelity=1d`
        );
        const pnl = await pnlResponse.json();
        setPnlData(pnl || []);

        // Fetch Platform A positions
        const positionsResponse = await fetch(
          `https://data-api.platform_a.com/positions?user=${trader.address}&sortBy=CURRENT&sortDirection=DESC&sizeThreshold=.1&limit=50&offset=0`
        );
        const positions = await positionsResponse.json();
        setPolyPositions(positions || []);
      } else if (platform === 'platform_b') {
        // Fetch Platform B profile
        const profileResponse = await fetch(
          `/api/v1/platform_b/profile/${trader.address}`
        );
        const profileData = await profileResponse.json();
        setPlatform BProfile(profileData.data || null);

        // Fetch Platform B portfolio/positions
        const portfolioResponse = await fetch(
          `/api/v1/platform_b/portfolio/${trader.address}?limit=100`
        );
        const portfolioData = await portfolioResponse.json();
        setPlatform BPositions(portfolioData.data || []);
      } else if (platform === 'platform_d') {
        // Fetch Platform D positions
        setPlatform DLoading(true);
        try {
          const response = await fetch(`/api/v1/platform_d/positions/${trader.address}`);
          const positionsData = await response.json();
          const positions = positionsData.data || null;
          setPlatform DPositions(positions);

          // Calculate volume and trades from positions
          if (positions && positions.amm) {
            const totalVolume = positions.amm.reduce((sum: number, pos: any) => {
              const buysCost = parseFloat(pos.totalBuysCost || '0');
              const sellsCost = parseFloat(pos.totalSellsCost || '0');
              return sum + buysCost + sellsCost;
            }, 0);

            const tradesCount = positions.amm.length;

            // Update trader data with calculated stats
            setSelectedTrader(prev => ({
              ...prev!,
              volume: totalVolume,
            }));

            // Update profileStats with trades count
            setProfileStats((prev: any) => ({
              ...prev,
              trades: tradesCount
            }));
          }
        } catch (err) {
          console.error('Failed to fetch Platform D positions:', err);
        } finally {
          setPlatform DLoading(false);
        }
      } else if (platform === 'platform_c') {
        // Fetch Platform C profile
        const nickname = trader.nickname || trader.name;
        const profileResponse = await fetch(
          `/api/v1/platform_c/profile/${nickname}`
        );
        const profileData = await profileResponse.json();
        setPlatform CProfile(profileData.data || null);

        // Fetch Platform C metrics
        const sinceDayBefore = timePeriod === 'all' ? 0 : timePeriod === 'week' ? 6 : 0;
        const metricsResponse = await fetch(
          `/api/v1/platform_c/metrics/${nickname}?since_day_before=${sinceDayBefore}`
        );
        const metricsData = await metricsResponse.json();
        setPlatform CMetrics(metricsData.data || null);

        // Fetch Platform C category metrics
        const categoryMetricsResponse = await fetch(
          `/api/v1/platform_c/category-metrics/${nickname}?metric_name=projected_pnl`
        );
        const categoryMetricsData = await categoryMetricsResponse.json();
        setPlatform CCategoryMetrics(categoryMetricsData.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch trader details:', err);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-lg shadow-amber-500/30">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-white">{t.leaderboard.title}</h1>
            <p className="text-xs lg:text-sm text-gray-400">
              {t.leaderboard.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-3 lg:p-4">
        <div className="flex flex-col gap-3 lg:gap-4">
          {/* Platform Selector */}
          <div className="flex flex-wrap gap-2">
            {(['platform_a', 'platform_b', 'platform_d', 'platform_c'] as Platform[]).map((p) => {
              const colors: Record<Platform, string> = {
                platform_a: platform === p ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/30' : 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30',
                platform_b: platform === p ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30' : 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30',
                platform_d: platform === p ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30' : 'bg-orange-500/20 text-orange-400 hover:bg-orange-500/30',
                platform_c: platform === p ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30',
              };
              return (
                <button
                  key={p}
                  onClick={() => setPlatform(p)}
                  className={`px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-medium transition-all ${colors[p]}`}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 lg:gap-3">
            {/* Sort By (hidden for Platform C since we show all 3) */}
            {platform !== 'platform_c' && (
              <div className="flex gap-1 bg-white/5 rounded-lg p-1">
                <button
                  onClick={() => setSortBy('volume')}
                  className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all ${
                    sortBy === 'volume' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {t.leaderboard.volume}
                </button>
                <button
                  onClick={() => setSortBy('pnl')}
                  className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all ${
                    sortBy === 'pnl' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {t.leaderboard.profit}
                </button>
              </div>
            )}

            {/* Time Period */}
            <div className="flex gap-1 bg-white/5 rounded-lg p-1">
              <button
                onClick={() => setTimePeriod('day')}
                className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all ${
                  timePeriod === 'day' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {t.leaderboard.day}
              </button>
              <button
                onClick={() => setTimePeriod('week')}
                className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all ${
                  timePeriod === 'week' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {t.leaderboard.week}
              </button>
              <button
                onClick={() => setTimePeriod('all')}
                className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all ${
                  timePeriod === 'all' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {t.leaderboard.allTime}
              </button>
            </div>

            {/* Platform C Category Filter */}
            {platform === 'platform_c' && (
              <select
                value={platform_cCategory}
                onChange={(e) => setPlatform CCategory(e.target.value)}
                className="px-2 lg:px-3 py-1 lg:py-2 bg-white/5 border border-white/10 rounded-lg text-xs lg:text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="All" className="bg-[#0A0A0F]">{t.leaderboard.allCategories}</option>
                <option value="Politics" className="bg-[#0A0A0F]">{t.leaderboard.politics}</option>
                <option value="Sports" className="bg-[#0A0A0F]">{t.leaderboard.sports}</option>
                <option value="Economics" className="bg-[#0A0A0F]">{t.leaderboard.economics}</option>
                <option value="Science and Technology" className="bg-[#0A0A0F]">{t.leaderboard.technology}</option>
                <option value="Entertainment" className="bg-[#0A0A0F]">{t.leaderboard.entertainment}</option>
                <option value="Crypto" className="bg-[#0A0A0F]">{t.leaderboard.crypto}</option>
                <option value="Climate and Weather" className="bg-[#0A0A0F]">{t.leaderboard.weather}</option>
                <option value="Financials" className="bg-[#0A0A0F]">{t.leaderboard.financials}</option>
                <option value="Companies" className="bg-[#0A0A0F]">{t.leaderboard.companies}</option>
                <option value="Health" className="bg-[#0A0A0F]">{t.leaderboard.health}</option>
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Leaderboard */}
      {loading ? (
        <div className="bg-white/5 rounded-xl border border-white/10 p-12 flex justify-center items-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500"></div>
        </div>
      ) : platform === 'platform_c' ? (
        /* Platform C: 3-column layout */
        <Platform CLeaderboard
          timePeriod={timePeriod}
          category={platform_cCategory}
          onTraderClick={handleViewInsights}
          t={t}
        />
      ) : (
        <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
          <div className="divide-y divide-white/5">
            {traders.map((trader) => (
              <div
                key={trader.address}
                className="flex items-center gap-2 sm:gap-4 px-3 sm:px-5 py-3 sm:py-4 hover:bg-white/5 transition-colors cursor-pointer"
                onClick={() => handleViewInsights(trader)}
              >
                {/* Rank */}
                <div className="flex-shrink-0 w-8">
                  {trader.rank === 1 ? (
                    <span className="w-6 h-6 flex items-center justify-center bg-gradient-to-br from-yellow-400 to-amber-500 text-white rounded-full font-bold text-xs shadow">1</span>
                  ) : trader.rank === 2 ? (
                    <span className="w-6 h-6 flex items-center justify-center bg-gradient-to-br from-slate-300 to-slate-400 text-slate-900 rounded-full font-bold text-xs">2</span>
                  ) : trader.rank === 3 ? (
                    <span className="w-6 h-6 flex items-center justify-center bg-gradient-to-br from-amber-600 to-amber-700 text-white rounded-full font-bold text-xs">3</span>
                  ) : (
                    <span className="w-6 h-6 flex items-center justify-center bg-white/10 text-gray-400 rounded-full font-medium text-xs">{trader.rank}</span>
                  )}
                </div>

                {/* Avatar */}
                <div className="flex-shrink-0">
                  {trader.profile_image ? (
                    <img
                      src={trader.profile_image}
                      alt={trader.name}
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full"
                    />
                  ) : (
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
                      <span className="text-white font-semibold text-xs sm:text-sm">
                        {trader.name[0]?.toUpperCase() || '?'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm sm:text-base text-white truncate">
                    {trader.name}
                  </div>
                  <div className="text-[10px] sm:text-xs text-gray-500 font-mono mt-0.5 hidden sm:block">
                    {trader.address.slice(0, 6)}...{trader.address.slice(-4)}
                  </div>
                </div>

                {/* Stats */}
                <div className="flex-shrink-0 text-right">
                  {platform === 'platform_b' ? (
                    <span className={`text-sm sm:text-base font-bold ${
                      sortBy === 'pnl' && parseFloat(trader.ranking_value || '0') >= 0 ? 'text-emerald-400' :
                      sortBy === 'pnl' && parseFloat(trader.ranking_value || '0') < 0 ? 'text-rose-400' :
                      'text-white'
                    }`}>
                      {formatCurrency(parseFloat(trader.ranking_value || '0'))}
                    </span>
                  ) : platform === 'platform_d' ? (
                    <div>
                      <div className={`text-sm sm:text-base font-bold ${(trader.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatCurrency(trader.pnl || 0)}
                      </div>
                      <div className="text-[10px] sm:text-xs text-gray-500">
                        ROI
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-sm sm:text-base font-bold text-white">
                        {formatCurrency(trader.volume || 0)}
                      </div>
                      <div className={`text-xs sm:text-sm font-medium ${(trader.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatCurrency(trader.pnl || 0)}
                      </div>
                    </div>
                  )}
                </div>

                {/* View Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleViewInsights(trader);
                  }}
                  className="flex-shrink-0 px-4 py-2 text-sm font-medium text-indigo-400 bg-indigo-500/20 hover:bg-indigo-500/30 rounded-lg transition-colors"
                >
                  {t.leaderboard.viewProfile}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && traders.length === 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center flex-shrink-0">
              <BarChart3 className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="font-semibold text-amber-400">
                {platform === 'platform_a' && t.leaderboard.noDataPlatform A}
                {platform === 'platform_d' && t.leaderboard.noDataPlatform D}
                {platform === 'platform_b' && t.leaderboard.noDataPlatform B}
                {platform === 'platform_c' && t.leaderboard.noDataPlatform C}
              </h3>
              <p className="text-sm text-amber-400/70 mt-1">
                {platform === 'platform_a' && t.leaderboard.noDataDescPlatform A}
                {platform === 'platform_d' && t.leaderboard.noDataDescPlatform D}
                {platform === 'platform_b' && t.leaderboard.noDataDescPlatform B}
                {platform === 'platform_c' && t.leaderboard.noDataDescPlatform C}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Data Update Info */}
      <div className="text-center text-sm text-gray-500">
        {t.leaderboard.dataUpdatedEvery}
      </div>

      {/* Trader Details Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent onClose={() => setShowModal(false)} className="bg-[#0A0A0F] border-white/10">
          {selectedTrader && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4 mb-4">
                  {selectedTrader.profile_image ? (
                    <img
                      src={selectedTrader.profile_image}
                      alt={selectedTrader.name}
                      className="w-14 h-14 rounded-full ring-2 ring-white/20"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center ring-2 ring-white/20">
                      <span className="text-white font-bold text-xl">
                        {selectedTrader.name[0]?.toUpperCase() || '?'}
                      </span>
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <DialogTitle className="text-lg text-white">{selectedTrader.name}</DialogTitle>
                      {getRankBadge(selectedTrader.rank)}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <code className="text-xs text-gray-400 bg-white/5 px-2 py-0.5 rounded font-mono">
                        {selectedTrader.address.slice(0, 10)}...{selectedTrader.address.slice(-8)}
                      </code>
                      <button
                        onClick={() => copyAddress(selectedTrader.address)}
                        className="p-1 hover:bg-white/10 rounded transition-colors"
                        title={t.leaderboard.copyAddress}
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-gray-400 hover:text-white" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </DialogHeader>

              {/* Stats Grid */}
              {platform === 'platform_c' && platform_cMetrics ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <BarChart3 className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.tradeVolume}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(platform_cMetrics.volume || 0)}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <TrendingUp className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.pnl}</span>
                    </div>
                    <p className={`text-lg font-bold ${(platform_cMetrics.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatCurrency(platform_cMetrics.pnl || 0)}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <Activity className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.marketsTraded}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {platform_cMetrics.num_markets_traded || 0}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <Wallet className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.positionValue}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(platform_cMetrics.open_interest || 0)}
                    </p>
                  </div>
                </div>
              ) : platform === 'platform_b' && platform_bProfile ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <BarChart3 className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.tradeVolume}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(parseFloat(platform_bProfile.volume || '0'))}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <TrendingUp className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.totalProfit}</span>
                    </div>
                    <p className={`text-lg font-bold ${parseFloat(platform_bProfile.total_profit || '0') >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatCurrency(parseFloat(platform_bProfile.total_profit || '0'))}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <Wallet className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.netWorth}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(parseFloat(platform_bProfile.net_worth || '0'))}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <Trophy className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.rankLabel}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      #{platform_bProfile.rank_the_week || selectedTrader.rank}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <BarChart3 className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.tradeVolume}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(selectedTrader.volume || 0)}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <TrendingUp className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.pnl}</span>
                    </div>
                    <p className={`text-lg font-bold ${(selectedTrader.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatCurrency(selectedTrader.pnl || 0)}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <Trophy className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.rankLabel}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      #{selectedTrader.rank}
                    </p>
                  </div>

                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <div className="flex items-center gap-2 text-gray-400 mb-2">
                      <Activity className="w-4 h-4" />
                      <span className="text-xs font-medium">{t.leaderboard.tradeCount}</span>
                    </div>
                    <p className="text-lg font-bold text-white">
                      {profileStats?.trades || 'N/A'}
                    </p>
                  </div>
                </div>
              )}

              {/* PnL Chart */}
              {pnlData.length > 0 && (
                <div className="bg-white/5 rounded-xl border border-white/10 mb-4">
                  <div className="px-4 py-3 border-b border-white/10">
                    <h3 className="text-sm font-semibold text-white">{t.leaderboard.pnlTrend}</h3>
                  </div>
                  <div className="p-4">
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={pnlData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                        <XAxis
                          dataKey="t"
                          tickFormatter={(timestamp) => {
                            const date = new Date(timestamp * 1000);
                            return `${date.getMonth() + 1}/${date.getDate()}`;
                          }}
                          stroke="#6b7280"
                          tick={{ fontSize: 11, fill: '#6b7280' }}
                        />
                        <YAxis
                          tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                          stroke="#6b7280"
                          tick={{ fontSize: 11, fill: '#6b7280' }}
                        />
                        <Tooltip
                          formatter={(value: any) => [`${formatCurrency(value)}`, t.leaderboard.pnl]}
                          labelFormatter={(timestamp: any) => {
                            const date = new Date(timestamp * 1000);
                            return date.toLocaleDateString();
                          }}
                          contentStyle={{
                            borderRadius: '8px',
                            border: '1px solid rgba(255,255,255,0.1)',
                            background: '#0A0A0F',
                            color: '#fff'
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="p"
                          stroke="#6366f1"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Platform A Positions */}
              {platform === 'platform_a' && polyPositions.length > 0 && (
                <div className="bg-white/5 rounded-xl border border-white/10 mb-4">
                  <div className="px-4 py-3 border-b border-white/10">
                    <h3 className="text-sm font-semibold text-white">{t.leaderboard.currentPositions}</h3>
                  </div>
                  <div className="p-3">
                    <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar">
                      {polyPositions.map((position: any, index: number) => (
                        <div key={index} className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm text-white truncate">{position.title}</p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {position.outcome} • {position.size?.toFixed(0)} {t.leaderboard.shares} @ ${position.avgPrice?.toFixed(3)}
                            </p>
                          </div>
                          <div className="text-right ml-4">
                            <p className={`font-bold text-sm ${(position.cashPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {formatCurrency(position.cashPnl || 0)}
                            </p>
                            <p className={`text-xs ${(position.percentPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {(position.percentPnl || 0).toFixed(2)}%
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Platform B Positions */}
              {platform === 'platform_b' && platform_bPositions.length > 0 && (
                <div className="bg-white/5 rounded-xl border border-white/10 mb-4">
                  <div className="px-4 py-3 border-b border-white/10">
                    <h3 className="text-sm font-semibold text-white">{t.leaderboard.currentPositions}</h3>
                  </div>
                  <div className="p-3">
                    <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar">
                      {platform_bPositions.map((position: any, index: number) => (
                        <div key={index} className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm text-white truncate">{position.market_title}</p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {position.outcome} • {parseFloat(position.token_amount || '0').toFixed(2)} {t.leaderboard.shares}
                            </p>
                          </div>
                          <div className="text-right ml-4">
                            <p className={`font-bold text-sm ${parseFloat(position.profit || '0') >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {formatCurrency(parseFloat(position.profit || '0'))}
                            </p>
                            <p className={`text-xs ${parseFloat(position.profit_rate || '0') >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {(parseFloat(position.profit_rate || '0') * 100).toFixed(2)}%
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Platform D Stats & Positions */}
              {platform === 'platform_d' && (
                <>
                  {platform_dLoading ? (
                    <div className="flex justify-center items-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
                      <span className="ml-3 text-gray-400">{t.leaderboard.loadingPositions}</span>
                    </div>
                  ) : platform_dPositions ? (
                    <>
                      {/* Points & Rewards */}
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                          <div className="flex items-center gap-2 text-gray-400 mb-2">
                            <Trophy className="w-4 h-4" />
                            <span className="text-xs font-medium">{t.leaderboard.points}</span>
                          </div>
                          <p className="text-lg font-bold text-white">
                            {parseFloat(platform_dPositions.accumulativePoints || '0').toLocaleString()}
                          </p>
                        </div>

                        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                          <div className="flex items-center gap-2 text-gray-400 mb-2">
                            <Activity className="w-4 h-4" />
                            <span className="text-xs font-medium">{t.leaderboard.totalRewards}</span>
                          </div>
                          <p className="text-lg font-bold text-white">
                            {formatCurrency(parseFloat(platform_dPositions.rewards?.totalUnpaidRewards || '0'))}
                          </p>
                        </div>
                      </div>

                      {/* AMM Positions */}
                      {platform_dPositions.amm && platform_dPositions.amm.length > 0 && (
                        <div className="bg-white/5 rounded-xl border border-white/10 mb-4">
                          <div className="px-4 py-3 border-b border-white/10">
                            <h3 className="text-sm font-semibold text-white">{t.leaderboard.ammPositions}</h3>
                          </div>
                          <div className="p-3">
                            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                              {platform_dPositions.amm.map((position: any, index: number) => {
                                const totalPnl = parseFloat(position.realizedPnl || '0') + parseFloat(position.unrealizedPnl || '0');
                                return (
                                  <div key={index} className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors">
                                    <div className="flex-1 min-w-0">
                                      <p className="font-medium text-sm text-white truncate">{position.market?.title}</p>
                                      <p className="text-xs text-gray-400 mt-0.5">
                                        {parseFloat(position.outcomeTokenAmount || '0').toFixed(4)} {t.leaderboard.tokens} @ ${parseFloat(position.averageFillPrice || '0').toFixed(3)}
                                      </p>
                                    </div>
                                    <div className="text-right ml-4">
                                      <p className={`font-bold text-sm ${totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                        {formatCurrency(totalPnl)}
                                      </p>
                                      <p className={`text-xs ${position.market?.closed ? 'text-gray-500' : 'text-emerald-400'}`}>
                                        {position.market?.closed ? t.leaderboard.ended : t.leaderboard.ongoing}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* CLOB Positions */}
                      {platform_dPositions.clob && platform_dPositions.clob.length > 0 && (
                        <div className="bg-white/5 rounded-xl border border-white/10 mb-4">
                          <div className="px-4 py-3 border-b border-white/10">
                            <h3 className="text-sm font-semibold text-white">{t.leaderboard.clobPositions}</h3>
                          </div>
                          <div className="p-3">
                            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                              {platform_dPositions.clob.map((position: any, index: number) => {
                                const yesPos = position.positions?.yes;
                                const noPos = position.positions?.no;
                                // CLOB values are in micro-units (1 USDC = 1,000,000)
                                const yesUnrealizedPnl = yesPos ? (parseFloat(yesPos.unrealizedPnl) || 0) / 1000000 : 0;
                                const noUnrealizedPnl = noPos ? (parseFloat(noPos.unrealizedPnl) || 0) / 1000000 : 0;
                                const yesRealizedPnl = yesPos ? (parseFloat(yesPos.realisedPnl) || 0) / 1000000 : 0;
                                const noRealizedPnl = noPos ? (parseFloat(noPos.realisedPnl) || 0) / 1000000 : 0;
                                const totalPnl = yesUnrealizedPnl + noUnrealizedPnl + yesRealizedPnl + noRealizedPnl;

                                return (
                                  <div key={index} className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors">
                                    <div className="flex-1 min-w-0">
                                      <p className="font-medium text-sm text-white truncate">{position.market?.title}</p>
                                      <p className="text-xs text-gray-400 mt-0.5">
                                        {yesPos && parseFloat(yesPos.cost) > 0 && `YES: ${(parseFloat(yesPos.cost) / 1000000).toFixed(2)} USDC`}
                                        {yesPos && parseFloat(yesPos.cost) > 0 && noPos && parseFloat(noPos.cost) > 0 && ' | '}
                                        {noPos && parseFloat(noPos.cost) > 0 && `NO: ${(parseFloat(noPos.cost) / 1000000).toFixed(2)} USDC`}
                                      </p>
                                    </div>
                                    <div className="text-right ml-4">
                                      <p className={`font-bold text-sm ${totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                        {totalPnl >= 0 ? '+' : ''}{totalPnl.toFixed(2)} USDC
                                      </p>
                                      <p className={`text-xs ${position.market?.closed ? 'text-gray-500' : 'text-emerald-400'}`}>
                                        {position.market?.closed ? t.leaderboard.ended : t.leaderboard.ongoing}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* No positions message - only show if both AMM and CLOB are empty */}
                      {(!platform_dPositions.amm || platform_dPositions.amm.length === 0) &&
                       (!platform_dPositions.clob || platform_dPositions.clob.length === 0) && (
                        <div className="bg-white/5 rounded-xl p-4 border border-white/10 mb-4 text-center">
                          <p className="text-sm text-gray-400">{t.leaderboard.noPositions}</p>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="bg-white/5 rounded-xl p-4 border border-white/10 mb-4 text-center">
                      <p className="text-sm text-gray-400">{t.leaderboard.failedLoadPositions}</p>
                    </div>
                  )}
                </>
              )}

              {/* Additional Stats */}
              {profileStats && platform === 'platform_a' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.maxProfit}</p>
                    <p className="text-lg font-bold text-emerald-400">
                      {formatCurrency(profileStats.largestWin || 0)}
                    </p>
                  </div>
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.profileViews}</p>
                    <p className="text-lg font-bold text-white">
                      {profileStats.views?.toLocaleString() || 'N/A'}
                    </p>
                  </div>
                </div>
              )}

              {/* Platform B Additional Stats */}
              {platform_bProfile && platform === 'platform_b' && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.portfolioValue}</p>
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(parseFloat(platform_bProfile.portfolio || '0'))}
                    </p>
                  </div>
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.followers}</p>
                    <p className="text-lg font-bold text-white">
                      {platform_bProfile.follower?.toLocaleString() || '0'}
                    </p>
                  </div>
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.following}</p>
                    <p className="text-lg font-bold text-white">
                      {platform_bProfile.following?.toLocaleString() || '0'}
                    </p>
                  </div>
                </div>
              )}

              {/* Platform C Profile Stats */}
              {platform_cProfile && platform === 'platform_c' && (
                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.followers}</p>
                    <p className="text-lg font-bold text-white">
                      {platform_cProfile.follower_count?.toLocaleString() || '0'}
                    </p>
                  </div>
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.profileViews}</p>
                    <p className="text-lg font-bold text-white">
                      {platform_cProfile.profile_view_count?.toLocaleString() || '0'}
                    </p>
                  </div>
                  <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                    <p className="text-xs text-gray-400 mb-1">{t.leaderboard.joinedAt}</p>
                    <p className="text-lg font-bold text-white">
                      {platform_cProfile.joined_at || 'N/A'}
                    </p>
                  </div>
                </div>
              )}

              {/* Platform C Category Performance */}
              {platform_cCategoryMetrics.length > 0 && platform === 'platform_c' && (
                <div className="bg-white/5 rounded-xl border border-white/10 mb-4">
                  <div className="px-4 py-3 border-b border-white/10">
                    <h3 className="text-sm font-semibold text-white">{t.leaderboard.categoryPerformance}</h3>
                  </div>
                  <div className="p-3">
                    <div className="space-y-2">
                      {platform_cCategoryMetrics.map((category: any, index: number) => (
                        <div key={index} className="flex items-center justify-between p-3 bg-white/5 rounded-lg">
                          <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-indigo-400"></div>
                            <span className="font-medium text-sm text-white">{category.category}</span>
                          </div>
                          <span className={`font-bold text-sm ${category.value >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {formatCurrency(category.value)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
