import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  TrendingUp,
  DollarSign,
  Target,
  ArrowUpRight,
  RefreshCw,
  Activity,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { smartMoneyApi, ScanStats, ScanProgress } from '../api';
import { formatCurrency, formatPercent, formatNumber } from '../lib/utils';

export default function Dashboard() {
  const [stats, setStats] = useState<ScanStats | null>(null);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [statsData, progressData] = await Promise.all([
        smartMoneyApi.getStats(),
        smartMoneyApi.getProgress(),
      ]);
      setStats(statsData);
      setProgress(progressData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const pieData = stats ? [
    { name: '排行榜', value: stats.by_scan_mode.leaderboard, color: '#8b5cf6' },
    { name: '事件交易流', value: stats.by_scan_mode.event_trades, color: '#10b981' },
    { name: '市场持仓者', value: stats.by_scan_mode.market_holders, color: '#f59e0b' },
  ] : [];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">管理后台概览</h1>
          <p className="text-slate-500 mt-1">聪明钱数据管理与扫描控制</p>
        </div>
        <button
          onClick={fetchData}
          className="btn btn-secondary"
        >
          <RefreshCw className="w-4 h-4" />
          刷新
        </button>
      </div>

      {/* Scan Status Banner */}
      {progress?.is_scanning && (
        <div className="card p-4 bg-gradient-to-r from-indigo-500 to-purple-600 text-white">
          <div className="flex items-center gap-3">
            <Activity className="w-5 h-5 animate-pulse" />
            <div className="flex-1">
              <p className="font-medium">扫描进行中...</p>
              <p className="text-sm opacity-80">
                模式: {progress.scan_mode} |
                已检查: {formatNumber(progress.traders_checked)} 交易者 |
                新发现: {progress.new_traders_found}
              </p>
            </div>
            <Link to="/scan" className="btn bg-white/20 hover:bg-white/30 text-white">
              查看详情
            </Link>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">聪明钱总数</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">
                {formatNumber(stats?.total_traders || 0)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center">
              <Users className="w-6 h-6 text-indigo-600" />
            </div>
          </div>
          <Link to="/smart-money" className="flex items-center gap-1 text-sm text-indigo-600 mt-4 hover:underline">
            查看全部 <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">平均胜率</p>
              <p className="text-3xl font-bold text-emerald-600 mt-1">
                {formatPercent(stats?.avg_win_rate || 0)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center">
              <Target className="w-6 h-6 text-emerald-600" />
            </div>
          </div>
          <p className="text-sm text-slate-500 mt-4">
            最低要求: 80%
          </p>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">平均 ROI</p>
              <p className="text-3xl font-bold text-purple-600 mt-1">
                {formatPercent(stats?.avg_roi || 0)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <p className="text-sm text-slate-500 mt-4">
            投资回报率
          </p>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">总交易量</p>
              <p className="text-3xl font-bold text-amber-600 mt-1">
                {formatCurrency(stats?.total_volume || 0)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
              <DollarSign className="w-6 h-6 text-amber-600" />
            </div>
          </div>
          <p className="text-sm text-slate-500 mt-4">
            总盈利: {formatCurrency(stats?.total_pnl || 0)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Source Distribution */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">扫描来源分布</h3>
          <div className="flex items-center gap-8">
            <div className="w-48 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={70}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatNumber(value)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-3">
              {pieData.map((item) => (
                <div key={item.name} className="flex items-center gap-3">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-sm text-slate-600">{item.name}</span>
                  <span className="text-sm font-semibold text-slate-900">
                    {formatNumber(item.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Scan Progress */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">扫描进度</h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-600">排行榜</span>
                <span className="text-slate-900 font-medium">
                  {progress?.leaderboard_checked || 0} / {progress?.leaderboard_total || 0}
                </span>
              </div>
              <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all"
                  style={{
                    width: `${((progress?.leaderboard_checked || 0) / (progress?.leaderboard_total || 1)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-600">市场</span>
                <span className="text-slate-900 font-medium">
                  {progress?.markets_scanned || 0} / {progress?.markets_total || 0}
                </span>
              </div>
              <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{
                    width: `${((progress?.markets_scanned || 0) / (progress?.markets_total || 1)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-600">事件</span>
                <span className="text-slate-900 font-medium">
                  {progress?.events_scanned || 0} / {progress?.events_total || 0}
                </span>
              </div>
              <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{
                    width: `${((progress?.events_scanned || 0) / (progress?.events_total || 1)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">状态</span>
                <span className={`font-medium ${progress?.is_scanning ? 'text-emerald-600' : 'text-slate-500'}`}>
                  {progress?.is_scanning ? '扫描中' : '已停止'}
                </span>
              </div>
              <div className="flex justify-between text-sm mt-2">
                <span className="text-slate-600">最后更新</span>
                <span className="text-slate-900 font-medium">{progress?.last_update || '-'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">快捷操作</h3>
        <div className="flex flex-wrap gap-3">
          <Link to="/smart-money" className="btn btn-primary">
            <Users className="w-4 h-4" />
            管理聪明钱
          </Link>
          <Link to="/scan" className="btn btn-secondary">
            <Activity className="w-4 h-4" />
            扫描控制
          </Link>
          <Link to="/settings" className="btn btn-secondary">
            <Target className="w-4 h-4" />
            系统设置
          </Link>
        </div>
      </div>
    </div>
  );
}
