import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Play,
  Square,
  RefreshCw,
  Trash2,
  Plus,
  X,
  Eye,
  Radio,
  ExternalLink,
  AlertCircle,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  smartMoneyApi,
  monitorApi,
  Trader,
  WatchedTrader,
  TradingSignal,
  MonitorStatus,
} from '../api';
import { formatCurrency, formatDate, shortenAddress, formatPercent } from '../lib/utils';

export default function Monitor() {
  // States
  const [status, setStatus] = useState<MonitorStatus | null>(null);
  const [watchedTraders, setWatchedTraders] = useState<WatchedTrader[]>([]);
  const [signals, setSignals] = useState<TradingSignal[]>([]);
  const [allTraders, setAllTraders] = useState<Trader[]>([]);
  const [selectedTraders, setSelectedTraders] = useState<Set<string>>(new Set());
  const [selectedWatched, setSelectedWatched] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pagination state
  const [traderPage, setTraderPage] = useState(1);
  const [totalTraders, setTotalTraders] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 20;

  // SSE ref
  const eventSourceRef = useRef<EventSource | null>(null);

  // Fetch monitor status
  const fetchStatus = useCallback(async () => {
    try {
      const data = await monitorApi.getStatus();
      setStatus(data);
    } catch (err) {
      console.error('Failed to fetch status:', err);
    }
  }, []);

  // Fetch watched traders
  const fetchWatched = useCallback(async () => {
    try {
      const data = await monitorApi.getWatched();
      setWatchedTraders(data.traders || []);
    } catch (err) {
      console.error('Failed to fetch watched:', err);
    }
  }, []);

  // Fetch signals
  const fetchSignals = useCallback(async () => {
    try {
      const data = await monitorApi.getSignals(100);
      setSignals(data.signals || []);
    } catch (err) {
      console.error('Failed to fetch signals:', err);
    }
  }, []);

  // Fetch traders for selection with pagination
  const fetchTraders = useCallback(async (page: number) => {
    try {
      const data = await smartMoneyApi.getTraders({
        page,
        page_size: pageSize,
        sort_by: 'win_rate',
        sort_order: 'desc',
      });
      setAllTraders(data.traders || []);
      setTotalTraders(data.total || 0);
      setTotalPages(data.total_pages || 1);
    } catch (err) {
      console.error('Failed to fetch traders:', err);
    }
  }, []);

  // Handle page change
  const handlePageChange = (newPage: number) => {
    setTraderPage(newPage);
    fetchTraders(newPage);
  };

  // Initial load
  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      await Promise.all([fetchStatus(), fetchWatched(), fetchSignals(), fetchTraders(1)]);
      setLoading(false);
    };
    loadAll();
  }, [fetchStatus, fetchWatched, fetchSignals, fetchTraders]);

  // Setup SSE for real-time signals
  useEffect(() => {
    if (status?.is_monitoring) {
      const eventSource = new EventSource(monitorApi.getSSEUrl());
      eventSourceRef.current = eventSource;

      eventSource.onmessage = (event) => {
        try {
          const signal = JSON.parse(event.data);
          if (signal.type === 'signal') {
            setSignals((prev) => [signal.data, ...prev.slice(0, 99)]);
          }
        } catch (err) {
          console.error('Failed to parse SSE message:', err);
        }
      };

      eventSource.onerror = () => {
        eventSource.close();
        eventSourceRef.current = null;
      };

      return () => {
        eventSource.close();
        eventSourceRef.current = null;
      };
    }
  }, [status?.is_monitoring]);

  // Start monitoring
  const handleStart = async () => {
    try {
      setActionLoading(true);
      setError(null);
      await monitorApi.start();
      await fetchStatus();
    } catch (err) {
      setError('Failed to start monitoring');
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Stop monitoring
  const handleStop = async () => {
    try {
      setActionLoading(true);
      setError(null);
      await monitorApi.stop();
      await fetchStatus();
    } catch (err) {
      setError('Failed to stop monitoring');
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Add selected traders to watch list
  const handleAddSelected = async () => {
    if (selectedTraders.size === 0) return;
    try {
      setActionLoading(true);
      setError(null);
      await monitorApi.batchAddWatched(Array.from(selectedTraders));
      setSelectedTraders(new Set());
      await fetchWatched();
      await fetchStatus();
    } catch (err) {
      setError('Failed to add traders');
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Remove trader from watch list
  const handleRemoveWatched = async (address: string) => {
    try {
      setActionLoading(true);
      await monitorApi.removeWatched(address);
      await fetchWatched();
      await fetchStatus();
    } catch (err) {
      setError('Failed to remove trader');
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Batch remove watched traders
  const handleBatchRemoveWatched = async () => {
    if (selectedWatched.size === 0) return;
    try {
      setActionLoading(true);
      setError(null);
      for (const address of selectedWatched) {
        await monitorApi.removeWatched(address);
      }
      setSelectedWatched(new Set());
      await fetchWatched();
      await fetchStatus();
    } catch (err) {
      setError('Failed to batch remove traders');
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle watched trader selection
  const toggleWatchedSelection = (address: string) => {
    setSelectedWatched((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(address)) {
        newSet.delete(address);
      } else {
        newSet.add(address);
      }
      return newSet;
    });
  };

  // Select all watched traders
  const selectAllWatched = () => {
    setSelectedWatched(new Set(watchedTraders.map((t) => t.address)));
  };

  // Clear watched selection
  const clearWatchedSelection = () => {
    setSelectedWatched(new Set());
  };

  // Clear all signals
  const handleClearSignals = async () => {
    try {
      setActionLoading(true);
      await monitorApi.clearSignals();
      setSignals([]);
    } catch (err) {
      setError('Failed to clear signals');
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle trader selection
  const toggleTraderSelection = (address: string) => {
    setSelectedTraders((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(address)) {
        newSet.delete(address);
      } else {
        newSet.add(address);
      }
      return newSet;
    });
  };

  // Select all traders
  const selectAllTraders = () => {
    const watchedSet = new Set(watchedTraders.map((t) => t.address));
    const availableTraders = allTraders.filter((t) => !watchedSet.has(t.address));
    setSelectedTraders(new Set(availableTraders.map((t) => t.address)));
  };

  // Clear selection
  const clearSelection = () => {
    setSelectedTraders(new Set());
  };

  // Filter out already watched traders from the selection list
  const watchedSet = new Set(watchedTraders.map((t) => t.address));
  const availableTraders = allTraders.filter((t) => !watchedSet.has(t.address));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">实时监控</h1>
          <p className="text-slate-500 mt-1">
            监控聪明钱交易活动，获取实时信号
          </p>
        </div>
        <div className="flex items-center gap-3">
          {status?.is_monitoring ? (
            <button
              onClick={handleStop}
              disabled={actionLoading}
              className="btn btn-danger"
            >
              <Square className="w-4 h-4" />
              停止监控
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={actionLoading || watchedTraders.length === 0}
              className="btn btn-primary"
            >
              <Play className="w-4 h-4" />
              开始监控
            </button>
          )}
          <button
            onClick={() => {
              fetchStatus();
              fetchWatched();
              fetchSignals();
            }}
            className="btn btn-secondary"
          >
            <RefreshCw className="w-4 h-4" />
            刷新
          </button>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-500" />
          <span className="text-red-700">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>
      )}

      {/* Status Cards */}
      <div className="grid grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
              status?.is_monitoring ? 'bg-green-100' : 'bg-slate-100'
            }`}>
              <Radio className={`w-5 h-5 ${status?.is_monitoring ? 'text-green-600' : 'text-slate-400'}`} />
            </div>
            <div>
              <p className="text-sm text-slate-500">监控状态</p>
              <p className={`font-semibold ${status?.is_monitoring ? 'text-green-600' : 'text-slate-600'}`}>
                {status?.is_monitoring ? '运行中' : '已停止'}
              </p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
              <Eye className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">监控对象</p>
              <p className="font-semibold text-slate-900">{status?.watched_count || 0} 个</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center">
              <AlertCircle className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">信号数量</p>
              <p className="font-semibold text-slate-900">{signals.length}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">最后检查</p>
              <p className="font-semibold text-slate-900 text-sm">
                {status?.last_check ? formatDate(status.last_check) : '-'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Left Column - Trader Selection */}
        <div className="space-y-4">
          {/* Trader Selection Panel */}
          <div className="card">
            <div className="p-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">选择监控对象</h2>
                <div className="flex items-center gap-2">
                  <button onClick={selectAllTraders} className="text-sm text-indigo-600 hover:underline">
                    全选
                  </button>
                  <span className="text-slate-300">|</span>
                  <button onClick={clearSelection} className="text-sm text-slate-500 hover:underline">
                    清除
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-500 mt-1">
                已选择 {selectedTraders.size} 个，共 {totalTraders} 个交易员
              </p>
            </div>

            <div className="max-h-80 overflow-y-auto">
              {availableTraders.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  暂无可选择的交易员
                </div>
              ) : (
                <table className="w-full">
                  <thead className="bg-slate-50 sticky top-0">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs text-slate-500">选择</th>
                      <th className="px-4 py-2 text-left text-xs text-slate-500">地址</th>
                      <th className="px-4 py-2 text-left text-xs text-slate-500">胜率</th>
                      <th className="px-4 py-2 text-left text-xs text-slate-500">盈亏</th>
                    </tr>
                  </thead>
                  <tbody>
                    {availableTraders.map((trader) => (
                      <tr
                        key={trader.address}
                        className={`border-t border-slate-100 hover:bg-slate-50 cursor-pointer ${
                          selectedTraders.has(trader.address) ? 'bg-indigo-50' : ''
                        }`}
                        onClick={() => toggleTraderSelection(trader.address)}
                      >
                        <td className="px-4 py-2">
                          <input
                            type="checkbox"
                            checked={selectedTraders.has(trader.address)}
                            onChange={() => toggleTraderSelection(trader.address)}
                            className="rounded text-indigo-600"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <span className="font-mono text-sm">{shortenAddress(trader.address)}</span>
                        </td>
                        <td className="px-4 py-2">
                          <span className={`font-semibold ${trader.win_rate >= 90 ? 'text-emerald-600' : ''}`}>
                            {formatPercent(trader.win_rate)}
                          </span>
                        </td>
                        <td className="px-4 py-2">
                          <span className={trader.total_pnl >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                            {formatCurrency(trader.total_pnl)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200">
                <p className="text-sm text-slate-600">
                  第 {traderPage} / {totalPages} 页
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handlePageChange(traderPage - 1)}
                    disabled={traderPage === 1}
                    className="btn btn-secondary btn-sm"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handlePageChange(traderPage + 1)}
                    disabled={traderPage >= totalPages}
                    className="btn btn-secondary btn-sm"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {selectedTraders.size > 0 && (
              <div className="p-4 border-t border-slate-200">
                <button
                  onClick={handleAddSelected}
                  disabled={actionLoading}
                  className="btn btn-primary w-full"
                >
                  <Plus className="w-4 h-4" />
                  添加 {selectedTraders.size} 个到监控列表
                </button>
              </div>
            )}
          </div>

          {/* Watched Traders Panel */}
          <div className="card">
            <div className="p-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">已监控 ({watchedTraders.length})</h2>
                {watchedTraders.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button onClick={selectAllWatched} className="text-sm text-indigo-600 hover:underline">
                      全选
                    </button>
                    <span className="text-slate-300">|</span>
                    <button onClick={clearWatchedSelection} className="text-sm text-slate-500 hover:underline">
                      清除
                    </button>
                  </div>
                )}
              </div>
              {selectedWatched.size > 0 && (
                <p className="text-sm text-slate-500 mt-1">
                  已选择 {selectedWatched.size} 个
                </p>
              )}
            </div>

            <div className="max-h-60 overflow-y-auto">
              {watchedTraders.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  暂无监控对象，请从上方列表选择添加
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {watchedTraders.map((trader) => (
                    <div
                      key={trader.address}
                      className={`p-3 hover:bg-slate-50 cursor-pointer ${
                        selectedWatched.has(trader.address) ? 'bg-red-50' : ''
                      }`}
                      onClick={() => toggleWatchedSelection(trader.address)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={selectedWatched.has(trader.address)}
                            onChange={() => toggleWatchedSelection(trader.address)}
                            className="rounded text-red-600"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm">{trader.name || shortenAddress(trader.address)}</span>
                              <span className="font-mono text-xs text-slate-400">{shortenAddress(trader.address)}</span>
                              <a
                                href={`https://platform_a.com/profile/${trader.address}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-slate-400 hover:text-indigo-600"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>
                            {trader.notes && (
                              <div className="text-xs text-slate-500 mt-0.5">{trader.notes}</div>
                            )}
                            {trader.tags && trader.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {trader.tags.slice(0, 3).map((tag, i) => (
                                  <span key={i} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded text-xs">{tag}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleRemoveWatched(trader.address); }}
                          className="p-1 text-slate-400 hover:text-red-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedWatched.size > 0 && (
              <div className="p-4 border-t border-slate-200">
                <button
                  onClick={handleBatchRemoveWatched}
                  disabled={actionLoading}
                  className="btn btn-danger w-full"
                >
                  <Trash2 className="w-4 h-4" />
                  批量移除 {selectedWatched.size} 个
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Signals */}
        <div className="card">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">交易信号</h2>
              <p className="text-sm text-slate-500 mt-1">
                {status?.is_monitoring && (
                  <span className="inline-flex items-center gap-1 text-green-600">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                    实时监控中
                  </span>
                )}
              </p>
            </div>
            {signals.length > 0 && (
              <button
                onClick={handleClearSignals}
                className="btn btn-secondary btn-sm"
              >
                <Trash2 className="w-4 h-4" />
                清空
              </button>
            )}
          </div>

          <div className="max-h-[500px] overflow-y-auto">
            {signals.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                暂无交易信号
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {signals.map((signal, index) => (
                  <div key={signal.id || index} className="p-4 hover:bg-slate-50">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            signal.signal_type === 'new_position'
                              ? 'bg-green-100 text-green-700'
                              : signal.signal_type === 'add_position' || signal.signal_type === 'position_increase'
                              ? 'bg-blue-100 text-blue-700'
                              : signal.signal_type === 'close_position'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}>
                            {signal.signal_type === 'new_position' ? '新建仓' :
                             signal.signal_type === 'add_position' ? '加仓' :
                             signal.signal_type === 'position_increase' ? '加仓' :
                             signal.signal_type === 'close_position' ? '平仓' :
                             signal.signal_type === 'position_decrease' ? '减仓' : signal.signal_type}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            signal.risk_level === 'high' ? 'bg-red-100 text-red-700' :
                            signal.risk_level === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-green-100 text-green-700'
                          }`}>
                            {signal.risk_level === 'high' ? '高风险' :
                             signal.risk_level === 'medium' ? '中风险' : '低风险'}
                          </span>
                          <span className="text-xs text-slate-500">
                            {formatDate(signal.timestamp)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 mb-1">
                          {signal.market_title || '未知市场'}
                        </p>
                        <div className="flex items-center gap-4 text-sm text-slate-600 flex-wrap">
                          <span>方向: <span className="font-medium">{signal.outcome}</span></span>
                          <span>仓位: <span className="font-medium">{formatCurrency(signal.position_value)}</span></span>
                          <span>均价: <span className="font-medium">{Math.abs(signal.avg_price * 100).toFixed(1)}%</span></span>
                          <span>现价: <span className="font-medium">{(signal.current_price * 100).toFixed(1)}%</span></span>
                        </div>
                        <div className="flex items-center gap-4 text-sm mt-1 flex-wrap">
                          <span className={signal.pnl >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                            盈亏: ${signal.pnl >= 0 ? '' : '-'}{Math.abs(signal.pnl).toFixed(2)} ({signal.pnl_percent >= 0 ? '+' : ''}{signal.pnl_percent.toFixed(1)}%)
                          </span>
                          <span className="text-slate-500">置信度: {signal.confidence}</span>
                          <span className="text-slate-500">Alpha: {signal.alpha}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-indigo-600 font-medium">
                            {signal.trader_name || shortenAddress(signal.trader_address)}
                          </span>
                          <span className="text-xs text-slate-400">
                            胜率: {signal.trader_win_rate?.toFixed(0)}% | ROI: {signal.trader_roi?.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      {signal.market_url && (
                        <a
                          href={signal.market_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-indigo-600"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
