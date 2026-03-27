import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ArrowUpDown,
  Filter,
  X,
  Trash2,
  UserPlus,
  Loader2,
  Tags,
} from 'lucide-react';
import { smartMoneyApi, Trader, TraderListResponse } from '../api';
import { formatCurrency, formatPercent, formatNumber, shortenAddress } from '../lib/utils';

type SortField = 'win_rate' | 'total_volume' | 'total_pnl' | 'roi' | 'total_trades';
type SortOrder = 'asc' | 'desc';

export default function SmartMoneyList() {
  const [data, setData] = useState<TraderListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [sortBy, setSortBy] = useState<SortField>('win_rate');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [minWinRate, setMinWinRate] = useState<number | ''>('');
  const [minPnl, setMinPnl] = useState<number | ''>('');
  const [minTrades, setMinTrades] = useState<number | ''>('');
  const [scanSource, setScanSource] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  // Add/Delete states
  const [showAddModal, setShowAddModal] = useState(false);
  const [addUsername, setAddUsername] = useState('');
  const [adding, setAdding] = useState(false);
  const [addResult, setAddResult] = useState<{ status: string; message: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Refresh tags state
  const [refreshingTags, setRefreshingTags] = useState(false);
  const [refreshTagsProgress, setRefreshTagsProgress] = useState<{
    current: number;
    total: number;
    progress: number;
    current_address: string;
  } | null>(null);
  const [refreshTagsResult, setRefreshTagsResult] = useState<{
    status: string;
    message: string;
    updated_count?: number;
    failed_count?: number;
  } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await smartMoneyApi.getTraders({
        page,
        page_size: pageSize,
        sort_by: sortBy,
        sort_order: sortOrder,
        search: search || undefined,
        min_win_rate: minWinRate || undefined,
        min_pnl: minPnl || undefined,
        min_trades: minTrades || undefined,
        scan_source: scanSource || undefined,
      });
      setData(result);
    } catch (error) {
      console.error('Failed to fetch traders:', error);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sortBy, sortOrder, search, minWinRate, minPnl, minTrades, scanSource]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
    setPage(1);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchData();
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      const blob = await smartMoneyApi.exportTraders({
        min_win_rate: minWinRate || undefined,
        scan_source: scanSource || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smart-money-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export:', error);
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setMinWinRate('');
    setMinPnl('');
    setMinTrades('');
    setScanSource('');
    setPage(1);
  };

  // 删除聪明钱
  const handleDelete = async (address: string, name: string) => {
    if (!confirm(`确定要删除 ${name || shortenAddress(address)} 吗？`)) {
      return;
    }
    try {
      setDeleting(address);
      await smartMoneyApi.deleteTrader(address);
      fetchData();
    } catch (error) {
      console.error('Failed to delete trader:', error);
      alert('删除失败');
    } finally {
      setDeleting(null);
    }
  };

  // 添加聪明钱
  const handleAdd = async () => {
    if (!addUsername.trim()) {
      setAddResult({ status: 'error', message: '请输入用户名或地址' });
      return;
    }
    try {
      setAdding(true);
      setAddResult(null);
      const result = await smartMoneyApi.addTrader(addUsername.trim());
      setAddResult(result);
      if (result.status === 'success') {
        setAddUsername('');
        fetchData();
      }
    } catch (error) {
      console.error('Failed to add trader:', error);
      setAddResult({ status: 'error', message: '添加失败，请稍后重试' });
    } finally {
      setAdding(false);
    }
  };

  // 刷新所有标签（后台任务 + 轮询）
  const handleRefreshTags = async () => {
    if (!confirm('确定要刷新所有聪明钱的标签吗？')) {
      return;
    }
    try {
      setRefreshingTags(true);
      setRefreshTagsResult(null);
      setRefreshTagsProgress(null);

      // 启动后台任务
      const startResult = await smartMoneyApi.refreshTags();
      if (startResult.status === 'error') {
        setRefreshTagsResult({ status: 'error', message: startResult.message });
        setRefreshingTags(false);
        return;
      }

      // 轮询进度
      const pollStatus = async () => {
        try {
          const status = await smartMoneyApi.getRefreshTagsStatus();
          setRefreshTagsProgress({
            current: status.current,
            total: status.total,
            progress: status.progress,
            current_address: status.current_address
          });

          if (status.completed || !status.running) {
            // 任务完成
            setRefreshingTags(false);
            setRefreshTagsProgress(null);
            setRefreshTagsResult({
              status: 'success',
              message: status.message,
              updated_count: status.updated_count,
              failed_count: status.failed_count
            });
            fetchData(); // 刷新列表
          } else {
            // 继续轮询
            setTimeout(pollStatus, 1000);
          }
        } catch (error) {
          console.error('Poll error:', error);
          setTimeout(pollStatus, 2000);
        }
      };

      // 开始轮询
      setTimeout(pollStatus, 500);

    } catch (error) {
      console.error('Failed to start refresh tags:', error);
      setRefreshTagsResult({ status: 'error', message: '启动刷新任务失败' });
      setRefreshingTags(false);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) return <ArrowUpDown className="w-4 h-4 text-slate-400" />;
    return (
      <ArrowUpDown
        className={`w-4 h-4 ${sortOrder === 'desc' ? 'text-indigo-600' : 'text-indigo-600 rotate-180'}`}
      />
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">聪明钱管理</h1>
          <p className="text-slate-500 mt-1">
            共 {formatNumber(data?.total || 0)} 个聪明钱地址
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => { setShowAddModal(true); setAddResult(null); }}
            className="btn btn-success"
          >
            <UserPlus className="w-4 h-4" />
            添加聪明钱
          </button>
          <button
            onClick={handleRefreshTags}
            disabled={refreshingTags}
            className="btn btn-warning"
            title="重新分析所有聪明钱并生成标签"
          >
            {refreshingTags ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Tags className="w-4 h-4" />
            )}
            {refreshingTags && refreshTagsProgress
              ? `${refreshTagsProgress.current}/${refreshTagsProgress.total}`
              : refreshingTags
              ? '启动中...'
              : '刷新标签'}
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="btn btn-secondary"
          >
            <Download className="w-4 h-4" />
            {exporting ? '导出中...' : '导出 CSV'}
          </button>
          <button onClick={fetchData} className="btn btn-primary">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* Refresh Tags Progress */}
      {refreshingTags && refreshTagsProgress && (
        <div className="card p-4 bg-blue-50 border-blue-200">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
              <span className="text-blue-700 font-medium">
                正在刷新标签 {refreshTagsProgress.current}/{refreshTagsProgress.total}
              </span>
            </div>
            <span className="text-blue-600 text-sm">{refreshTagsProgress.progress}%</span>
          </div>
          <div className="w-full bg-blue-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${refreshTagsProgress.progress}%` }}
            />
          </div>
          <p className="text-xs text-blue-500 mt-1">当前: {refreshTagsProgress.current_address}</p>
        </div>
      )}

      {/* Refresh Tags Result */}
      {refreshTagsResult && (
        <div className={`card p-4 flex items-center justify-between ${
          refreshTagsResult.status === 'success' ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'
        }`}>
          <div className="flex items-center gap-2">
            <Tags className={`w-5 h-5 ${refreshTagsResult.status === 'success' ? 'text-emerald-600' : 'text-red-600'}`} />
            <span className={refreshTagsResult.status === 'success' ? 'text-emerald-700' : 'text-red-700'}>
              {refreshTagsResult.message}
              {refreshTagsResult.updated_count !== undefined && (
                <span className="ml-2 text-sm">
                  (成功: {refreshTagsResult.updated_count}, 失败: {refreshTagsResult.failed_count})
                </span>
              )}
            </span>
          </div>
          <button
            onClick={() => setRefreshTagsResult(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="card p-4 space-y-4">
        <div className="flex items-center gap-4">
          <form onSubmit={handleSearch} className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索地址..."
              className="input pl-10"
            />
          </form>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`btn ${showFilters ? 'btn-primary' : 'btn-secondary'}`}
          >
            <Filter className="w-4 h-4" />
            筛选
          </button>
        </div>

        {showFilters && (
          <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-slate-200">
            <div>
              <label className="block text-sm text-slate-600 mb-1">最低胜率</label>
              <select
                value={minWinRate}
                onChange={(e) => {
                  setMinWinRate(e.target.value ? Number(e.target.value) : '');
                  setPage(1);
                }}
                className="input w-32"
              >
                <option value="">全部</option>
                <option value="80">80%+</option>
                <option value="85">85%+</option>
                <option value="90">90%+</option>
                <option value="95">95%+</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">最低盈利($)</label>
              <input
                type="number"
                value={minPnl}
                onChange={(e) => {
                  setMinPnl(e.target.value ? Number(e.target.value) : '');
                  setPage(1);
                }}
                placeholder="如: 5000"
                className="input w-32"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">最低交易笔数</label>
              <input
                type="number"
                value={minTrades}
                onChange={(e) => {
                  setMinTrades(e.target.value ? Number(e.target.value) : '');
                  setPage(1);
                }}
                placeholder="如: 15"
                className="input w-32"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">扫描来源</label>
              <select
                value={scanSource}
                onChange={(e) => {
                  setScanSource(e.target.value);
                  setPage(1);
                }}
                className="input w-40"
              >
                <option value="">全部</option>
                <option value="leaderboard">排行榜</option>
                <option value="event_trades">事件交易流</option>
                <option value="market_holders">市场持仓者</option>
              </select>
            </div>
            <div className="flex items-end">
              <button onClick={clearFilters} className="btn btn-secondary btn-sm">
                <X className="w-4 h-4" />
                清除筛选
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>地址</th>
                <th>
                  <button
                    onClick={() => handleSort('win_rate')}
                    className="flex items-center gap-1 hover:text-indigo-600"
                  >
                    胜率 {renderSortIcon('win_rate')}
                  </button>
                </th>
                <th>
                  <button
                    onClick={() => handleSort('total_trades')}
                    className="flex items-center gap-1 hover:text-indigo-600"
                  >
                    交易次数 {renderSortIcon('total_trades')}
                  </button>
                </th>
                <th>
                  <button
                    onClick={() => handleSort('total_volume')}
                    className="flex items-center gap-1 hover:text-indigo-600"
                  >
                    交易量 {renderSortIcon('total_volume')}
                  </button>
                </th>
                <th>
                  <button
                    onClick={() => handleSort('total_pnl')}
                    className="flex items-center gap-1 hover:text-indigo-600"
                  >
                    盈亏 {renderSortIcon('total_pnl')}
                  </button>
                </th>
                <th>
                  <button
                    onClick={() => handleSort('roi')}
                    className="flex items-center gap-1 hover:text-indigo-600"
                  >
                    ROI {renderSortIcon('roi')}
                  </button>
                </th>
                <th>标签</th>
                <th>来源</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={9} className="text-center py-12">
                    <RefreshCw className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
                  </td>
                </tr>
              ) : data?.traders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-500">
                    暂无数据
                  </td>
                </tr>
              ) : (
                data?.traders.map((trader: Trader) => (
                  <tr key={trader.address}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm">{shortenAddress(trader.address)}</span>
                        <a
                          href={`https://platform_a.com/profile/${trader.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 hover:text-indigo-600"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </td>
                    <td>
                      <span className={`font-semibold ${trader.win_rate >= 90 ? 'text-emerald-600' : 'text-slate-900'}`}>
                        {formatPercent(trader.win_rate)}
                      </span>
                    </td>
                    <td>{trader.total_trades}</td>
                    <td>{formatCurrency(trader.total_volume)}</td>
                    <td>
                      <span className={trader.total_pnl >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                        {trader.total_pnl >= 0 ? '+' : ''}{formatCurrency(trader.total_pnl)}
                      </span>
                    </td>
                    <td>
                      <span className={trader.roi >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                        {trader.roi >= 0 ? '+' : ''}{formatPercent(trader.roi)}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {trader.tags && trader.tags.length > 0 ? (
                          trader.tags.slice(0, 3).map((tag, idx) => (
                            <span
                              key={idx}
                              className="inline-block px-1.5 py-0.5 text-xs rounded bg-indigo-100 text-indigo-700"
                            >
                              {tag}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                        {trader.tags && trader.tags.length > 3 && (
                          <span className="text-xs text-slate-400">+{trader.tags.length - 3}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${
                        trader.scan_source === 'leaderboard' ? 'badge-purple' :
                        trader.scan_source === 'event_trades' ? 'badge-success' :
                        'badge-warning'
                      }`}>
                        {trader.scan_source === 'leaderboard' ? '排行榜' :
                         trader.scan_source === 'event_trades' ? '事件流' :
                         '持仓者'}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/smart-money/${trader.address}`}
                          className="text-indigo-600 hover:text-indigo-700 font-medium text-sm"
                        >
                          详情
                        </Link>
                        <button
                          onClick={() => handleDelete(trader.address, trader.name)}
                          disabled={deleting === trader.address}
                          className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                          title="删除"
                        >
                          {deleting === trader.address ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200">
            <p className="text-sm text-slate-600">
              显示 {(page - 1) * pageSize + 1} - {Math.min(page * pageSize, data.total)} 共 {data.total} 条
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(page - 1)}
                disabled={page === 1}
                className="btn btn-secondary btn-sm"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm text-slate-600">
                {page} / {data.total_pages}
              </span>
              <button
                onClick={() => setPage(page + 1)}
                disabled={page >= data.total_pages}
                className="btn btn-secondary btn-sm"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Trader Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
            <div className="p-6 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">添加聪明钱</h3>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  用户名或地址
                </label>
                <input
                  type="text"
                  value={addUsername}
                  onChange={(e) => setAddUsername(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !adding && handleAdd()}
                  placeholder="输入 Platform A 用户名或 0x 地址"
                  className="input w-full"
                  disabled={adding}
                />
                <p className="text-xs text-slate-500 mt-1">
                  系统将自动扫描该用户的交易数据并添加到聪明钱列表
                </p>
              </div>

              {addResult && (
                <div className={`p-3 rounded-lg text-sm ${
                  addResult.status === 'success' ? 'bg-emerald-50 text-emerald-700' :
                  addResult.status === 'exists' ? 'bg-amber-50 text-amber-700' :
                  'bg-red-50 text-red-700'
                }`}>
                  {addResult.message}
                </div>
              )}
            </div>
            <div className="p-6 border-t border-slate-200 flex justify-end gap-3">
              <button
                onClick={() => setShowAddModal(false)}
                className="btn btn-secondary"
                disabled={adding}
              >
                取消
              </button>
              <button
                onClick={handleAdd}
                disabled={adding || !addUsername.trim()}
                className="btn btn-primary"
              >
                {adding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    扫描中...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    添加
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
