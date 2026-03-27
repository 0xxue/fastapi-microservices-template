import { useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  RefreshCw,
  Zap,
  Eye,
  Users,
  Calendar,
  Flame,
  Clock,
  TrendingUp,
  Globe,
  BarChart3,
  Monitor,
  Smartphone,
  ExternalLink,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';

// Main system API base URL
const MAIN_API_BASE = '/api/main-site';

interface AnalyticsSummary {
  last_hour_views: number;
  today_views: number;
  today_users: number;
  yesterday_views: number;
  yesterday_users: number;
  week_views: number;
  week_users: number;
  hourly_trend: { hour: number; views: number }[];
  daily_trend: { date: string; views: number; users: number }[];
  top_pages: { page: string; views: number }[];
}

interface RealtimeData {
  active_users: number;
  recent_pageviews: {
    page: string;
    timestamp: string;
    user_id: string;
    referrer: string;
  }[];
}

interface ReferrerData {
  referrers: {
    source: string;
    name: string;
    count: number;
  }[];
}

interface RetentionData {
  today: {
    new_users: number;
    returning_users: number;
    total: number;
  };
  yesterday: {
    new_users: number;
    returning_users: number;
    total: number;
  };
  week_total_users: number;
}

interface HeatmapData {
  heatmap: {
    page: string;
    hours: number[];
  }[];
  active_now: {
    page: string;
    views: number;
  }[];
}

interface DeviceStats {
  browsers: { name: string; count: number }[];
  operating_systems: { name: string; count: number }[];
  device_types: { name: string; count: number }[];
}

interface SessionStats {
  total_sessions: number;
  avg_pages_per_session: number;
  avg_session_duration_min: number;
  bounce_rate: number;
}

const formatNumber = (num: number): string => {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
};

const formatPageName = (page: string): string => {
  if (!page || page === '/') return '首页';
  const names: Record<string, string> = {
    '/markets': '聚合市场',
    '/platform_d': 'Platform D',
    '/leaderboard': '排行榜',
    '/leaderboard-old': '排行榜(旧)',
    '/smart-money': '聪明钱追踪',
    '/market-radar': '市场雷达',
    '/nba': 'NBA',
    '/epl': '英超',
    '/cs2': 'CS2电竞',
    '/lol': 'LoL电竞',
    '/last-chance': '即将到期',
    '/odds-compare': '比价',
    '/latest-markets': '最新市场',
    '/platform_b-launch': 'Platform B新币',
    '/platform_b-whale': 'Platform B鲸鱼',
    '/sim-trade': '模拟跟单',
    '/manual-positions': '模拟下单',
    '/wallet-analyze': '钱包分析',
  };
  if (page.startsWith('/market/')) return '市场详情';
  if (page.startsWith('/platform_d/market/')) return 'Platform D详情';
  if (page.startsWith('/epl/game/')) return '英超比赛';
  if (page.startsWith('/crypto/')) return '加密货币';
  return names[page] || page;
};

// Chart colors
const CHART_COLORS = ['#6366f1', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

export default function SiteAnalytics() {
  const [mainTab, setMainTab] = useState(0);
  const [chartTab, setChartTab] = useState(0);

  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [realtime, setRealtime] = useState<RealtimeData | null>(null);
  const [referrers, setReferrers] = useState<ReferrerData | null>(null);
  const [retention, setRetention] = useState<RetentionData | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapData | null>(null);
  const [devices, setDevices] = useState<DeviceStats | null>(null);
  const [sessions, setSessions] = useState<SessionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<string>('');

  const fetchData = async () => {
    try {
      const results = await Promise.allSettled([
        fetch(`${MAIN_API_BASE}/analytics/summary`),
        fetch(`${MAIN_API_BASE}/analytics/realtime`),
        fetch(`${MAIN_API_BASE}/analytics/referrers`),
        fetch(`${MAIN_API_BASE}/analytics/retention`),
        fetch(`${MAIN_API_BASE}/analytics/heatmap`),
        fetch(`${MAIN_API_BASE}/analytics/devices`),
        fetch(`${MAIN_API_BASE}/analytics/sessions`),
      ]);

      if (results[0].status === 'fulfilled' && results[0].value.ok) {
        setSummary(await results[0].value.json());
      }
      if (results[1].status === 'fulfilled' && results[1].value.ok) {
        setRealtime(await results[1].value.json());
      }
      if (results[2].status === 'fulfilled' && results[2].value.ok) {
        setReferrers(await results[2].value.json());
      }
      if (results[3].status === 'fulfilled' && results[3].value.ok) {
        setRetention(await results[3].value.json());
      }
      if (results[4].status === 'fulfilled' && results[4].value.ok) {
        setHeatmap(await results[4].value.json());
      }
      if (results[5].status === 'fulfilled' && results[5].value.ok) {
        setDevices(await results[5].value.json());
      }
      if (results[6].status === 'fulfilled' && results[6].value.ok) {
        setSessions(await results[6].value.json());
      }

      setLastUpdate('刚刚');
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  // Calculate growth rates
  const viewsGrowth = summary?.yesterday_views
    ? ((summary.today_views - summary.yesterday_views) / summary.yesterday_views) * 100
    : 0;
  const usersGrowth = summary?.yesterday_users
    ? ((summary.today_users - summary.yesterday_users) / summary.yesterday_users) * 100
    : 0;

  // Prepare chart data
  const hourlyChartData = summary?.hourly_trend?.map((h) => ({
    hour: `${h.hour}:00`,
    访问量: h.views,
  })) || [];

  const dailyChartData = summary?.daily_trend?.map((d) => ({
    date: d.date.slice(5),
    访问量: d.views,
    用户数: d.users,
  })) || [];

  const topPagesData = summary?.top_pages?.slice(0, 10).map((p) => ({
    name: formatPageName(p.page),
    访问量: p.views,
  })) || [];

  const referrerChartData = referrers?.referrers?.map((r) => ({
    name: r.name,
    value: r.count,
  })) || [];

  const browserChartData = devices?.browsers?.map((b) => ({
    name: b.name,
    value: b.count,
  })) || [];

  const deviceTypeChartData = devices?.device_types?.map((d) => ({
    name: d.name,
    value: d.count,
  })) || [];

  const osChartData = devices?.operating_systems?.map((o) => ({
    name: o.name,
    value: o.count,
  })) || [];

  // Calculate referrer percentages
  const totalReferrers = referrerChartData.reduce((sum, r) => sum + r.value, 0);
  const referrerPercentages = referrerChartData.map((r) => ({
    ...r,
    percentage: totalReferrers > 0 ? Math.round((r.value / totalReferrers) * 100) : 0,
  }));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 -m-6 p-6">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
              网站分析
            </h1>
            <p className="text-slate-500 mt-1">实时访问数据统计与分析</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-400">最后更新: {lastUpdate}</span>
            <button
              onClick={fetchData}
              className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-sm transition-all"
            >
              <RefreshCw className="w-4 h-4 text-slate-600" />
              刷新
            </button>
          </div>
        </div>

        {/* Main Tab Switcher */}
        <div className="flex items-center gap-2 p-1.5 bg-white/50 rounded-2xl w-fit shadow-sm border border-white/50">
          <button
            onClick={() => setMainTab(0)}
            className={`flex items-center gap-2 px-5 py-3 font-medium rounded-xl transition-all ${
              mainTab === 0
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                : 'text-slate-600 hover:bg-white/50'
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            自建统计
          </button>
          <button
            onClick={() => setMainTab(1)}
            className={`flex items-center gap-2 px-5 py-3 font-medium rounded-xl transition-all ${
              mainTab === 1
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                : 'text-slate-600 hover:bg-white/50'
            }`}
          >
            <TrendingUp className="w-5 h-5" />
            Google Analytics
          </button>
        </div>

        {/* Self-built Analytics Content */}
        {mainTab === 0 && (
          <div className="space-y-6">

            {/* Realtime Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 p-6 shadow-xl shadow-emerald-500/20">
              <div className="absolute inset-0 opacity-50" style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg width='30' height='30' viewBox='0 0 30 30' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1.22676 0C1.91374 0 2.45351 0.539773 2.45351 1.22676C2.45351 1.91374 1.91374 2.45351 1.22676 2.45351C0.539773 2.45351 0 1.91374 0 1.22676C0 0.539773 0.539773 0 1.22676 0Z' fill='rgba(255,255,255,0.07)'%3E%3C/path%3E%3C/svg%3E")`
              }} />
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-5">
                  <div className="flex items-center justify-center w-16 h-16 bg-white/20 rounded-2xl backdrop-blur-sm">
                    <div className="relative">
                      <Zap className="w-8 h-8 text-white" />
                      <span className="absolute -top-1 -right-1 w-3 h-3 bg-yellow-300 rounded-full animate-pulse" />
                    </div>
                  </div>
                  <div>
                    <p className="text-emerald-100 text-sm font-medium">实时在线</p>
                    <p className="text-4xl font-bold text-white">
                      {realtime?.active_users || 0} <span className="text-lg font-normal text-emerald-100">用户</span>
                    </p>
                  </div>
                </div>
                <div className="flex gap-8">
                  <div className="text-right">
                    <p className="text-emerald-100 text-sm">过去1小时</p>
                    <p className="text-2xl font-bold text-white">{formatNumber(summary?.last_hour_views || 0)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-emerald-100 text-sm">今日峰值</p>
                    <p className="text-2xl font-bold text-white">
                      {Math.max(...(summary?.hourly_trend?.map(h => h.views) || [0]))}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Today Views */}
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:shadow-lg hover:-translate-y-1 transition-all">
                <div className="flex items-start justify-between">
                  <div className="p-2.5 bg-indigo-50 rounded-xl">
                    <Eye className="w-6 h-6 text-indigo-500" />
                  </div>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                    viewsGrowth >= 0 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'
                  }`}>
                    {viewsGrowth >= 0 ? <ArrowUp className="w-3 h-3 mr-1" /> : <ArrowDown className="w-3 h-3 mr-1" />}
                    {viewsGrowth >= 0 ? '+' : ''}{viewsGrowth.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-4">
                  <p className="text-sm text-slate-500">今日访问</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{formatNumber(summary?.today_views || 0)}</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p className="text-xs text-slate-400">昨日: {formatNumber(summary?.yesterday_views || 0)}</p>
                </div>
              </div>

              {/* Today Users */}
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:shadow-lg hover:-translate-y-1 transition-all">
                <div className="flex items-start justify-between">
                  <div className="p-2.5 bg-emerald-50 rounded-xl">
                    <Users className="w-6 h-6 text-emerald-500" />
                  </div>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                    usersGrowth >= 0 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'
                  }`}>
                    {usersGrowth >= 0 ? <ArrowUp className="w-3 h-3 mr-1" /> : <ArrowDown className="w-3 h-3 mr-1" />}
                    {usersGrowth >= 0 ? '+' : ''}{usersGrowth.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-4">
                  <p className="text-sm text-slate-500">今日用户</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{formatNumber(summary?.today_users || 0)}</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p className="text-xs text-slate-400">昨日: {formatNumber(summary?.yesterday_users || 0)}</p>
                </div>
              </div>

              {/* Week Views */}
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:shadow-lg hover:-translate-y-1 transition-all">
                <div className="flex items-start justify-between">
                  <div className="p-2.5 bg-violet-50 rounded-xl">
                    <Calendar className="w-6 h-6 text-violet-500" />
                  </div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-violet-50 text-violet-600">
                    7天
                  </span>
                </div>
                <div className="mt-4">
                  <p className="text-sm text-slate-500">本周访问</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{formatNumber(summary?.week_views || 0)}</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p className="text-xs text-slate-400">独立用户: {formatNumber(summary?.week_users || 0)}</p>
                </div>
              </div>

              {/* Active Users */}
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:shadow-lg hover:-translate-y-1 transition-all">
                <div className="flex items-start justify-between">
                  <div className="p-2.5 bg-amber-50 rounded-xl">
                    <Flame className="w-6 h-6 text-amber-500" />
                  </div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-600">
                    活跃
                  </span>
                </div>
                <div className="mt-4">
                  <p className="text-sm text-slate-500">周活用户</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{formatNumber(retention?.week_total_users || 0)}</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p className="text-xs text-slate-400">
                    新: {retention?.today?.new_users || 0} | 回访: {retention?.today?.returning_users || 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Charts Section */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              {/* Chart Tabs */}
              <div className="flex items-center gap-2 mb-6 flex-wrap">
                {[
                  { icon: Clock, label: '今日趋势' },
                  { icon: TrendingUp, label: '7日趋势' },
                  { icon: BarChart3, label: '热门页面' },
                  { icon: Globe, label: '流量来源' },
                ].map((tab, index) => (
                  <button
                    key={index}
                    onClick={() => setChartTab(index)}
                    className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                      chartTab === index
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <tab.icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Hourly Chart */}
              {chartTab === 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-slate-800 mb-4">今日小时访问趋势</h3>
                  {hourlyChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={288}>
                      <AreaChart data={hourlyChartData}>
                        <defs>
                          <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="hour" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip />
                        <Area type="monotone" dataKey="访问量" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorViews)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-72 flex items-center justify-center text-slate-400">暂无今日访问数据</div>
                  )}
                </div>
              )}

              {/* Daily Chart */}
              {chartTab === 1 && (
                <div>
                  <h3 className="text-lg font-semibold text-slate-800 mb-4">最近7天访问趋势</h3>
                  {dailyChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={288}>
                      <AreaChart data={dailyChartData}>
                        <defs>
                          <linearGradient id="colorDaily1" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorDaily2" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip />
                        <Legend />
                        <Area type="monotone" dataKey="访问量" stroke="#8b5cf6" strokeWidth={2} fillOpacity={1} fill="url(#colorDaily1)" />
                        <Area type="monotone" dataKey="用户数" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorDaily2)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-72 flex items-center justify-center text-slate-400">暂无历史数据</div>
                  )}
                </div>
              )}

              {/* Top Pages Chart */}
              {chartTab === 2 && (
                <div>
                  <h3 className="text-lg font-semibold text-slate-800 mb-4">热门页面 TOP 10</h3>
                  {topPagesData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={320}>
                      <BarChart data={topPagesData} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis type="number" stroke="#94a3b8" fontSize={12} />
                        <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={12} width={100} />
                        <Tooltip />
                        <Bar dataKey="访问量" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-80 flex items-center justify-center text-slate-400">暂无页面访问数据</div>
                  )}
                </div>
              )}

              {/* Referrer Chart */}
              {chartTab === 3 && (
                <div>
                  <h3 className="text-lg font-semibold text-slate-800 mb-4">流量来源分布</h3>
                  {referrerChartData.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <ResponsiveContainer width="100%" height={256}>
                        <PieChart>
                          <Pie
                            data={referrerChartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={100}
                            paddingAngle={2}
                            dataKey="value"
                          >
                            {referrerChartData.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="space-y-3">
                        {referrerPercentages.slice(0, 4).map((item, index) => (
                          <div key={item.name} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                            <div className="flex items-center gap-3">
                              <span
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                              />
                              <span className="text-sm font-medium text-slate-700">{item.name}</span>
                            </div>
                            <span className="text-sm font-semibold text-slate-900">{item.percentage}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="h-64 flex items-center justify-center text-slate-400">暂无流量来源数据</div>
                  )}
                </div>
              )}
            </div>

            {/* Session Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-gradient-to-br from-cyan-500 to-blue-500 rounded-2xl p-5 text-white shadow-lg shadow-cyan-500/20">
                <div className="flex items-center gap-2 text-cyan-100 text-sm">
                  <Clock className="w-4 h-4" />
                  平均会话时长
                </div>
                <p className="text-3xl font-bold mt-2">
                  {sessions?.avg_session_duration_min?.toFixed(1) || 0} <span className="text-lg font-normal">分钟</span>
                </p>
              </div>
              <div className="bg-gradient-to-br from-pink-500 to-rose-500 rounded-2xl p-5 text-white shadow-lg shadow-pink-500/20">
                <div className="flex items-center gap-2 text-pink-100 text-sm">
                  <Eye className="w-4 h-4" />
                  平均浏览页数
                </div>
                <p className="text-3xl font-bold mt-2">
                  {sessions?.avg_pages_per_session?.toFixed(1) || 0} <span className="text-lg font-normal">页</span>
                </p>
              </div>
              <div className="bg-gradient-to-br from-orange-500 to-amber-500 rounded-2xl p-5 text-white shadow-lg shadow-orange-500/20">
                <div className="flex items-center gap-2 text-orange-100 text-sm">
                  <TrendingUp className="w-4 h-4" />
                  跳出率
                </div>
                <p className="text-3xl font-bold mt-2">
                  {sessions?.bounce_rate?.toFixed(1) || 0}<span className="text-lg font-normal">%</span>
                </p>
              </div>
              <div className="bg-gradient-to-br from-blue-500 to-indigo-500 rounded-2xl p-5 text-white shadow-lg shadow-blue-500/20">
                <div className="flex items-center gap-2 text-blue-100 text-sm">
                  <Globe className="w-4 h-4" />
                  总会话数 (7天)
                </div>
                <p className="text-3xl font-bold mt-2">{formatNumber(sessions?.total_sessions || 0)}</p>
              </div>
            </div>

            {/* Two Column Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* User Retention */}
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <h3 className="text-lg font-semibold text-slate-800 mb-4">用户留存分析</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl p-4 border border-emerald-100">
                    <p className="text-sm text-emerald-600 font-medium">新用户 (今日)</p>
                    <p className="text-3xl font-bold text-emerald-700 mt-2">{retention?.today?.new_users || 0}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-slate-500">昨日: {retention?.yesterday?.new_users || 0}</span>
                      {(retention?.today?.new_users || 0) > (retention?.yesterday?.new_users || 0) && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-600">
                          <ArrowUp className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-100">
                    <p className="text-sm text-blue-600 font-medium">回访用户 (今日)</p>
                    <p className="text-3xl font-bold text-blue-700 mt-2">{retention?.today?.returning_users || 0}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-slate-500">昨日: {retention?.yesterday?.returning_users || 0}</span>
                      {(retention?.today?.returning_users || 0) > (retention?.yesterday?.returning_users || 0) && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-600">
                          <ArrowUp className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {retention?.today?.total && retention.today.total > 0 && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="text-slate-500">新用户占比</span>
                      <span className="font-medium text-slate-700">
                        {((retention.today.new_users / retention.today.total) * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                        style={{ width: `${(retention.today.new_users / retention.today.total) * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Real-time Hot Pages */}
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 mb-4">
                  <Flame className="w-5 h-5 text-amber-500" />
                  <h3 className="text-lg font-semibold text-slate-800">实时热门页面</h3>
                </div>
                {heatmap?.active_now && heatmap.active_now.length > 0 ? (
                  <div className="space-y-3">
                    {heatmap.active_now.slice(0, 4).map((page, idx) => (
                      <div
                        key={page.page}
                        className={`flex items-center justify-between p-3 rounded-xl ${
                          idx === 0
                            ? 'bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100'
                            : 'bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`flex items-center justify-center w-6 h-6 text-white text-xs font-bold rounded-lg ${
                            idx === 0 ? 'bg-amber-500' : 'bg-slate-400'
                          }`}>
                            {idx + 1}
                          </span>
                          <span className="font-medium text-slate-700">{formatPageName(page.page)}</span>
                        </div>
                        <span className={`px-3 py-1 text-sm font-medium rounded-lg ${
                          idx === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {page.views} 访问
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-32 flex items-center justify-center text-slate-400">暂无实时数据</div>
                )}
              </div>
            </div>

            {/* Device Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 mb-4">
                  <Monitor className="w-5 h-5 text-indigo-500" />
                  <h3 className="font-semibold text-slate-800">浏览器分布</h3>
                </div>
                {browserChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={192}>
                    <PieChart>
                      <Pie
                        data={browserChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {browserChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-48 flex items-center justify-center text-slate-400">暂无数据</div>
                )}
              </div>

              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 mb-4">
                  <Smartphone className="w-5 h-5 text-emerald-500" />
                  <h3 className="font-semibold text-slate-800">设备类型</h3>
                </div>
                {deviceTypeChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={192}>
                    <PieChart>
                      <Pie
                        data={deviceTypeChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {deviceTypeChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={['#10b981', '#3b82f6', '#f59e0b'][index % 3]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-48 flex items-center justify-center text-slate-400">暂无数据</div>
                )}
              </div>

              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 mb-4">
                  <Globe className="w-5 h-5 text-violet-500" />
                  <h3 className="font-semibold text-slate-800">操作系统</h3>
                </div>
                {osChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={192}>
                    <PieChart>
                      <Pie
                        data={osChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {osChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-48 flex items-center justify-center text-slate-400">暂无数据</div>
                )}
              </div>
            </div>

            {/* Recent Pageviews */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              <div className="flex items-center gap-2 mb-4">
                <Zap className="w-5 h-5 text-indigo-500" />
                <h3 className="text-lg font-semibold text-slate-800">最近访问记录</h3>
              </div>
              {realtime?.recent_pageviews && realtime.recent_pageviews.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">页面</th>
                        <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">时间</th>
                        <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">来源</th>
                      </tr>
                    </thead>
                    <tbody>
                      {realtime.recent_pageviews.slice(0, 5).map((pv, idx) => (
                        <tr key={idx} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-4">
                            <span className="font-medium text-slate-700">{formatPageName(pv.page)}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg">{pv.timestamp}</span>
                          </td>
                          <td className="py-3 px-4 text-sm text-slate-500">{pv.referrer || '直接访问'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="h-32 flex items-center justify-center text-slate-400">暂无访问记录</div>
              )}
            </div>

            {/* 24H Heatmap */}
            {heatmap?.heatmap && heatmap.heatmap.length > 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="w-5 h-5 text-violet-500" />
                  <h3 className="text-lg font-semibold text-slate-800">24小时页面访问热力图</h3>
                </div>
                <p className="text-sm text-slate-500 mb-4">各页面在24小时内的访问分布 (颜色越深访问越多)</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="text-left py-2 px-2 text-slate-500 font-medium min-w-24">页面</th>
                        {Array.from({ length: 24 }, (_, i) => (
                          <th key={i} className="py-2 px-1 text-slate-400 font-normal w-6 text-center">{i}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {heatmap.heatmap.slice(0, 6).map((row) => {
                        const maxViews = Math.max(...row.hours);
                        return (
                          <tr key={row.page} className="border-t border-slate-100">
                            <td className="py-2 px-2 text-slate-700 whitespace-nowrap font-medium">
                              {formatPageName(row.page)}
                            </td>
                            {row.hours.map((views, hourIdx) => {
                              const intensity = maxViews > 0 ? views / maxViews : 0;
                              return (
                                <td key={hourIdx} className="py-2 px-1">
                                  <div
                                    className="w-5 h-5 rounded transition-transform hover:scale-125 cursor-pointer"
                                    style={{
                                      backgroundColor: views > 0
                                        ? `rgba(99, 102, 241, ${0.15 + intensity * 0.85})`
                                        : '#f1f5f9',
                                    }}
                                    title={`${hourIdx}:00 - ${views} 访问`}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Google Analytics Tab */}
        {mainTab === 1 && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Google Analytics 4</h2>
                  <p className="text-slate-500 mt-1">衡量 ID: G-5SD3DTNKND</p>
                </div>
                <a
                  href="https://analytics.google.com/analytics/web/#/p454891234/reports/intelligenthome"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-medium rounded-xl hover:shadow-lg hover:shadow-blue-500/30 transition-all"
                >
                  <ExternalLink className="w-5 h-5" />
                  打开 GA4 控制台
                </a>
              </div>

              <div className="bg-gradient-to-br from-slate-50 to-blue-50 rounded-2xl p-8 text-center">
                <div className="w-20 h-20 mx-auto mb-6 bg-gradient-to-br from-orange-400 via-red-500 to-yellow-500 rounded-3xl flex items-center justify-center shadow-lg shadow-orange-500/30">
                  <TrendingUp className="w-10 h-10 text-white" />
                </div>
                <h3 className="text-xl font-bold text-slate-800 mb-3">Google Analytics 数据</h3>
                <p className="text-slate-500 max-w-xl mx-auto mb-8">
                  GA4 提供更详细的用户行为分析，包括用户路径、转化追踪、地理位置等高级功能。
                  点击上方按钮直接访问 GA4 控制台查看完整数据。
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white rounded-xl p-5 shadow-sm">
                    <p className="text-sm text-slate-500 mb-3">核心功能</p>
                    <div className="space-y-2 text-left">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />用户路径分析
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />转化漏斗
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />受众细分
                      </div>
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-5 shadow-sm">
                    <p className="text-sm text-slate-500 mb-3">地理分析</p>
                    <div className="space-y-2 text-left">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />国家/地区分布
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />城市级别数据
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />语言偏好
                      </div>
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-5 shadow-sm">
                    <p className="text-sm text-slate-500 mb-3">高级报告</p>
                    <div className="space-y-2 text-left">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-violet-500 rounded-full" />自定义报告
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-violet-500 rounded-full" />实时报告
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <span className="w-1.5 h-1.5 bg-violet-500 rounded-full" />探索分析
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Links */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { href: 'https://analytics.google.com/analytics/web/#/p454891234/reports/reportinghub', icon: BarChart3, color: 'blue', title: '报告概览', desc: '查看整体表现' },
                { href: 'https://analytics.google.com/analytics/web/#/p454891234/reports/realtime', icon: Zap, color: 'emerald', title: '实时报告', desc: '当前在线用户' },
                { href: 'https://analytics.google.com/analytics/web/#/p454891234/reports/acquisition', icon: Globe, color: 'violet', title: '流量获取', desc: '流量来源分析' },
                { href: 'https://analytics.google.com/analytics/web/#/p454891234/reports/engagement', icon: Eye, color: 'amber', title: '互动分析', desc: '页面互动数据' },
              ].map((link) => (
                <a
                  key={link.title}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group bg-white rounded-xl p-5 shadow-sm border border-slate-100 hover:shadow-lg hover:border-blue-200 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className={`p-3 bg-${link.color}-50 rounded-xl group-hover:bg-${link.color}-100 transition-colors`}>
                      <link.icon className={`w-6 h-6 text-${link.color}-600`} />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">{link.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{link.desc}</p>
                    </div>
                  </div>
                </a>
              ))}
            </div>

            {/* Comparison Table */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              <h3 className="text-lg font-semibold text-slate-800 mb-4">自建统计 vs Google Analytics</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">功能</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">自建统计</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">Google Analytics</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { name: '页面访问量', self: true, ga: true },
                      { name: '独立用户数', self: true, ga: true },
                      { name: '实时数据', self: true, ga: true },
                      { name: '设备/浏览器分析', self: true, ga: true },
                      { name: '地理位置', self: false, ga: true },
                      { name: '用户路径分析', self: false, ga: true },
                      { name: '转化追踪', self: false, ga: true },
                      { name: '数据自主可控', self: 'full', ga: 'hosted' },
                    ].map((row, idx) => (
                      <tr key={idx} className="border-b border-slate-50">
                        <td className="py-3 px-4 text-sm text-slate-700">{row.name}</td>
                        <td className="py-3 px-4">
                          {row.self === true ? (
                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-600 text-xs font-medium rounded-full">支持</span>
                          ) : row.self === false ? (
                            <span className="px-2.5 py-1 bg-slate-100 text-slate-500 text-xs font-medium rounded-full">不支持</span>
                          ) : (
                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-600 text-xs font-medium rounded-full">完全可控</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {row.ga === true ? (
                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-600 text-xs font-medium rounded-full">支持</span>
                          ) : row.ga === 'hosted' ? (
                            <span className="px-2.5 py-1 bg-amber-50 text-amber-600 text-xs font-medium rounded-full">Google 托管</span>
                          ) : (
                            <span className="px-2.5 py-1 bg-slate-100 text-slate-500 text-xs font-medium rounded-full">不支持</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
