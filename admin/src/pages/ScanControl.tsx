import { useState, useEffect } from 'react';
import {
  Play,
  Square,
  RefreshCw,
  Activity,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { smartMoneyApi, ScanProgress, ScanStats, UpdateCleanStatus } from '../api';
import { formatNumber, formatPercent, formatCurrency } from '../lib/utils';

export default function ScanControl() {
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [stats, setStats] = useState<ScanStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [scanMode, setScanMode] = useState<string>('all');
  const [scanMinWinRate, setScanMinWinRate] = useState<number>(70);
  const [scanActiveDays, setScanActiveDays] = useState<number>(30);
  const [scanMinPnl, setScanMinPnl] = useState<number>(1500);
  const [scanMinTrades, setScanMinTrades] = useState<number>(20);
  const [scanMinRoi, setScanMinRoi] = useState<number>(3);
  // 淘汰更新状态
  const [updateCleanStatus, setUpdateCleanStatus] = useState<UpdateCleanStatus | null>(null);
  const [startingUpdateClean, setStartingUpdateClean] = useState(false);
  const [stoppingUpdateClean, setStoppingUpdateClean] = useState(false);
  const [ucMinWinRate, setUcMinWinRate] = useState<number>(70);
  const [ucActiveDays, setUcActiveDays] = useState<number>(30);
  const [ucMinPnl, setUcMinPnl] = useState<number>(1500);
  const [ucMinSettledTrades, setUcMinSettledTrades] = useState<number>(20);
  const [ucMinRoi, setUcMinRoi] = useState<number>(3);

  const fetchData = async () => {
    try {
      const [progressData, statsData, updateCleanData] = await Promise.all([
        smartMoneyApi.getProgress(),
        smartMoneyApi.getStats(),
        smartMoneyApi.getUpdateCleanStatus(),
      ]);
      setProgress(progressData);
      setStats(statsData);
      setUpdateCleanStatus(updateCleanData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleStart = async () => {
    try {
      setStarting(true);
      await smartMoneyApi.startScan(scanMode, scanMinWinRate, scanActiveDays, scanMinPnl, scanMinTrades, scanMinRoi);
      await fetchData();
    } catch (error) {
      console.error('Failed to start scan:', error);
    } finally {
      setStarting(false);
    }
  };

  const handleStop = async () => {
    try {
      setStopping(true);
      await smartMoneyApi.stopScan();
      await fetchData();
    } catch (error) {
      console.error('Failed to stop scan:', error);
    } finally {
      setStopping(false);
    }
  };

  const handleStartUpdateClean = async () => {
    try {
      setStartingUpdateClean(true);
      await smartMoneyApi.startUpdateClean(ucMinWinRate, ucActiveDays, ucMinPnl, ucMinSettledTrades, ucMinRoi);
      await fetchData();
    } catch (error) {
      console.error('Failed to start update-clean:', error);
    } finally {
      setStartingUpdateClean(false);
    }
  };

  const handleStopUpdateClean = async () => {
    try {
      setStoppingUpdateClean(true);
      await smartMoneyApi.stopUpdateClean();
      await fetchData();
    } catch (error) {
      console.error('Failed to stop update-clean:', error);
    } finally {
      setStoppingUpdateClean(false);
    }
  };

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
          <h1 className="text-2xl font-bold text-slate-900">扫描控制</h1>
          <p className="text-slate-500 mt-1">管理聪明钱扫描任务</p>
        </div>
        <button onClick={fetchData} className="btn btn-secondary">
          <RefreshCw className="w-4 h-4" />
          刷新
        </button>
      </div>

      {/* Status Card */}
      <div className={`card p-6 ${progress?.is_scanning ? 'border-emerald-200 bg-emerald-50' : ''}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              progress?.is_scanning ? 'bg-emerald-100' : 'bg-slate-100'
            }`}>
              <Activity className={`w-6 h-6 ${
                progress?.is_scanning ? 'text-emerald-600 animate-pulse' : 'text-slate-400'
              }`} />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                {progress?.is_scanning ? '扫描进行中' : '扫描已停止'}
              </h3>
              <p className="text-sm text-slate-500">
                {progress?.is_scanning
                  ? `模式: ${progress.scan_mode} | 最后更新: ${progress.last_update}`
                  : '点击开始按钮启动扫描'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {!progress?.is_scanning && (
              <>
                <select
                  value={scanMode}
                  onChange={(e) => setScanMode(e.target.value)}
                  className="input w-40"
                >
                  <option value="all">全部模式</option>
                  <option value="leaderboard">仅排行榜</option>
                  <option value="market_holders">仅市场持仓</option>
                  <option value="event_trades">仅事件交易</option>
                </select>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">胜率 &ge;</label>
                  <input
                    type="number"
                    value={scanMinWinRate}
                    onChange={(e) => setScanMinWinRate(Number(e.target.value) || 0)}
                    min={0}
                    max={100}
                    className="input w-20 text-center"
                  />
                  <label className="text-sm text-slate-600">%</label>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">活跃天数</label>
                  <input
                    type="number"
                    value={scanActiveDays}
                    onChange={(e) => setScanActiveDays(Number(e.target.value) || 0)}
                    min={0}
                    className="input w-20 text-center"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">盈利 &ge;</label>
                  <input
                    type="number"
                    value={scanMinPnl}
                    onChange={(e) => setScanMinPnl(Number(e.target.value) || 0)}
                    min={0}
                    placeholder="0"
                    className="input w-24 text-center"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">已结算 &ge;</label>
                  <input
                    type="number"
                    value={scanMinTrades}
                    onChange={(e) => setScanMinTrades(Number(e.target.value) || 0)}
                    min={0}
                    placeholder="0"
                    className="input w-16 text-center"
                  />
                  <span className="text-sm text-slate-600">笔</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">ROI &ge;</label>
                  <input
                    type="number"
                    value={scanMinRoi}
                    onChange={(e) => setScanMinRoi(Number(e.target.value) || 0)}
                    step="0.5"
                    className="input w-16 text-center"
                  />
                  <span className="text-sm text-slate-600">%</span>
                </div>
              </>
            )}
            {progress?.is_scanning ? (
              <button
                onClick={handleStop}
                disabled={stopping}
                className="btn btn-danger"
              >
                <Square className="w-4 h-4" />
                {stopping ? '停止中...' : '停止扫描'}
              </button>
            ) : (
              <button
                onClick={handleStart}
                disabled={starting}
                className="btn btn-success"
              >
                <Play className="w-4 h-4" />
                {starting ? '启动中...' : '开始扫描'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Progress Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Real-time Stats */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">实时统计</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">已检查交易者</p>
              <p className="text-2xl font-bold text-slate-900">
                {formatNumber(progress?.traders_checked || 0)}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">发现聪明钱</p>
              <p className="text-2xl font-bold text-emerald-600">
                {formatNumber(progress?.traders_found || 0)}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">本次新增</p>
              <p className="text-2xl font-bold text-indigo-600">
                {formatNumber(progress?.new_traders_found || 0)}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">总计聪明钱</p>
              <p className="text-2xl font-bold text-purple-600">
                {formatNumber(stats?.total_traders || 0)}
              </p>
            </div>
          </div>
        </div>

        {/* Progress Bars */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">扫描进度</h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-600">排行榜扫描</span>
                <span className="text-slate-900 font-medium">
                  {progress?.leaderboard_checked || 0} / {progress?.leaderboard_total || 0}
                </span>
              </div>
              <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all duration-300"
                  style={{
                    width: `${((progress?.leaderboard_checked || 0) / Math.max(progress?.leaderboard_total || 1, 1)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-600">市场扫描</span>
                <span className="text-slate-900 font-medium">
                  {progress?.markets_scanned || 0} / {progress?.markets_total || 0}
                </span>
              </div>
              <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${((progress?.markets_scanned || 0) / Math.max(progress?.markets_total || 1, 1)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-600">事件扫描</span>
                <span className="text-slate-900 font-medium">
                  {progress?.events_scanned || 0} / {progress?.events_total || 0}
                </span>
              </div>
              <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-300"
                  style={{
                    width: `${((progress?.events_scanned || 0) / Math.max(progress?.events_total || 1, 1)) * 100}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Current Activity */}
      {progress?.is_scanning && (
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">当前活动</h3>
          <div className="space-y-3">
            {progress.current_market && (
              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                <Activity className="w-5 h-5 text-emerald-500 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-slate-900">市场</p>
                  <p className="text-sm text-slate-600 break-all">{progress.current_market}</p>
                </div>
              </div>
            )}
            {progress.current_event && (
              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                <Activity className="w-5 h-5 text-amber-500 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-slate-900">事件</p>
                  <p className="text-sm text-slate-600 break-all">{progress.current_event}</p>
                </div>
              </div>
            )}
            {progress.current_trader && (
              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                <Activity className="w-5 h-5 text-indigo-500 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-slate-900">交易者</p>
                  <p className="text-sm text-slate-600 font-mono">{progress.current_trader}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stats Summary */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">数据统计</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-sm text-slate-500">平均胜率</p>
            <p className="text-xl font-bold text-emerald-600">
              {formatPercent(stats?.avg_win_rate || 0)}
            </p>
          </div>
          <div>
            <p className="text-sm text-slate-500">平均 ROI</p>
            <p className="text-xl font-bold text-purple-600">
              {formatPercent(stats?.avg_roi || 0)}
            </p>
          </div>
          <div>
            <p className="text-sm text-slate-500">总交易量</p>
            <p className="text-xl font-bold text-amber-600">
              {formatCurrency(stats?.total_volume || 0)}
            </p>
          </div>
          <div>
            <p className="text-sm text-slate-500">总盈利</p>
            <p className="text-xl font-bold text-indigo-600">
              {formatCurrency(stats?.total_pnl || 0)}
            </p>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-200">
          <h4 className="text-sm font-medium text-slate-700 mb-3">按来源分布</h4>
          <div className="flex gap-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-purple-500"></span>
              <span className="text-sm text-slate-600">排行榜: {stats?.by_scan_mode.leaderboard || 0}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
              <span className="text-sm text-slate-600">事件流: {stats?.by_scan_mode.event_trades || 0}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-500"></span>
              <span className="text-sm text-slate-600">持仓者: {stats?.by_scan_mode.market_holders || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Update & Clean Card - 淘汰更新 */}
      <div className={`card p-6 ${updateCleanStatus?.is_running ? 'border-red-200 bg-red-50' : ''}`}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              updateCleanStatus?.is_running ? 'bg-red-100' : 'bg-slate-100'
            }`}>
              <Trash2 className={`w-6 h-6 ${
                updateCleanStatus?.is_running ? 'text-red-600 animate-pulse' : 'text-slate-400'
              }`} />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                {updateCleanStatus?.is_running ? '淘汰更新进行中' : '淘汰更新'}
              </h3>
              <p className="text-sm text-slate-500">
                {updateCleanStatus?.is_running
                  ? `更新: ${updateCleanStatus.updated} | 淘汰: ${updateCleanStatus.removed} | 保留: ${updateCleanStatus.kept}`
                  : '重新验证所有聪明钱，更新符合条件的，删除不符合的'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {!updateCleanStatus?.is_running && (
              <>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">胜率 ≥</label>
                  <input
                    type="number"
                    value={ucMinWinRate}
                    onChange={(e) => setUcMinWinRate(Number(e.target.value) || 0)}
                    min={0}
                    max={100}
                    className="input w-16 text-center"
                  />
                  <span className="text-sm text-slate-600">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">活跃</label>
                  <input
                    type="number"
                    value={ucActiveDays}
                    onChange={(e) => setUcActiveDays(Number(e.target.value) || 0)}
                    min={0}
                    className="input w-16 text-center"
                  />
                  <span className="text-sm text-slate-600">天</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">盈利 ≥</label>
                  <input
                    type="number"
                    value={ucMinPnl}
                    onChange={(e) => setUcMinPnl(Number(e.target.value) || 0)}
                    min={0}
                    className="input w-20 text-center"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">已结算 ≥</label>
                  <input
                    type="number"
                    value={ucMinSettledTrades}
                    onChange={(e) => setUcMinSettledTrades(Number(e.target.value) || 0)}
                    min={0}
                    className="input w-16 text-center"
                  />
                  <span className="text-sm text-slate-600">笔</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-slate-600">ROI ≥</label>
                  <input
                    type="number"
                    value={ucMinRoi}
                    onChange={(e) => setUcMinRoi(Number(e.target.value) || 0)}
                    step="0.5"
                    className="input w-16 text-center"
                  />
                  <span className="text-sm text-slate-600">%</span>
                </div>
              </>
            )}
            {updateCleanStatus?.is_running ? (
              <button
                onClick={handleStopUpdateClean}
                disabled={stoppingUpdateClean}
                className="btn btn-danger"
              >
                <Square className="w-4 h-4" />
                {stoppingUpdateClean ? '停止中...' : '停止'}
              </button>
            ) : (
              <button
                onClick={handleStartUpdateClean}
                disabled={startingUpdateClean || progress?.is_scanning}
                className="btn bg-red-600 hover:bg-red-700 text-white"
              >
                <Trash2 className="w-4 h-4" />
                {startingUpdateClean ? '启动中...' : '开始淘汰更新'}
              </button>
            )}
          </div>
        </div>

        {/* Update Clean Progress */}
        {updateCleanStatus?.is_running && (
          <div className="mt-4">
            <div className="flex justify-between text-sm mb-1">
              <span className="text-slate-600">处理进度</span>
              <span className="text-slate-900 font-medium">
                更新 {updateCleanStatus.updated} | 淘汰 {updateCleanStatus.removed} | 错误 {updateCleanStatus.errors}
              </span>
            </div>
            <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-red-500 transition-all duration-300"
                style={{
                  width: `${((updateCleanStatus.updated + updateCleanStatus.removed + updateCleanStatus.errors) / Math.max(updateCleanStatus.total, 1)) * 100}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Last Update Clean Result */}
        {!updateCleanStatus?.is_running && updateCleanStatus?.last_update && (
          <div className="mt-4 p-3 bg-slate-50 rounded-lg">
            <p className="text-sm text-slate-600">
              上次淘汰更新: {updateCleanStatus.last_update}
            </p>
            <p className="text-sm text-slate-700 mt-1">
              原有 {updateCleanStatus.total} 个 → 更新 {updateCleanStatus.updated} | 淘汰 {updateCleanStatus.removed} | 保留 <span className="font-semibold text-emerald-600">{updateCleanStatus.kept}</span>
            </p>
          </div>
        )}
      </div>

      {/* Tips */}
      <div className="card p-4 bg-amber-50 border-amber-200">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
          <div>
            <p className="font-medium text-amber-800">功能说明</p>
            <ul className="mt-1 text-sm text-amber-700 list-disc list-inside space-y-1">
              <li><strong>扫描</strong>：从市场持仓者/事件交易流/排行榜中发现新的聪明钱</li>
              <li><strong>淘汰更新</strong>：重新验证所有聪明钱，更新符合条件的，删除不符合的（胜率下降、不活跃等）</li>
              <li>默认条件（跟单专用）：胜率 ≥ 70%、盈利 ≥ $1500、ROI ≥ 3%、已结算 ≥ 20笔、30天内活跃</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
