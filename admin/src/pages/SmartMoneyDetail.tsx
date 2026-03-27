import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Target,
  TrendingUp,
  DollarSign,
  Activity,
  Save,
  Briefcase,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { smartMoneyApi, Trader, Position } from '../api';
import { formatCurrency, formatPercent, formatNumber, formatDate } from '../lib/utils';

export default function SmartMoneyDetail() {
  const { address } = useParams<{ address: string }>();
  const [trader, setTrader] = useState<Trader | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [positionsLoading, setPositionsLoading] = useState(false);
  const [activeOnly, setActiveOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchTrader = async () => {
      if (!address) return;
      try {
        setLoading(true);
        const data = await smartMoneyApi.getTrader(address);
        setTrader(data);
        setNotes(data.notes || '');
      } catch (error) {
        console.error('Failed to fetch trader:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchTrader();
  }, [address]);

  // 获取持仓数据
  const fetchPositions = async (showActiveOnly: boolean = activeOnly) => {
    if (!address) return;
    try {
      setPositionsLoading(true);
      const data = await smartMoneyApi.getPositions(address, showActiveOnly);
      setPositions(data.positions || []);
    } catch (error) {
      console.error('Failed to fetch positions:', error);
    } finally {
      setPositionsLoading(false);
    }
  };

  useEffect(() => {
    if (address) {
      fetchPositions(activeOnly);
    }
  }, [address, activeOnly]);

  const copyAddress = () => {
    if (address) {
      navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSaveNotes = async () => {
    if (!address) return;
    try {
      setSaving(true);
      await smartMoneyApi.updateTrader(address, { notes });
    } catch (error) {
      console.error('Failed to save notes:', error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!trader) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">未找到该交易者</p>
        <Link to="/smart-money" className="btn btn-primary mt-4">
          返回列表
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/smart-money"
          className="p-2 rounded-lg hover:bg-slate-200 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900">交易者详情</h1>
          <div className="flex items-center gap-2 mt-1">
            <span className="font-mono text-slate-600">{address}</span>
            <button onClick={copyAddress} className="text-slate-400 hover:text-slate-600">
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            </button>
            <a
              href={`https://platform_a.com/profile/${address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 hover:text-indigo-700"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center">
              <Target className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">胜率</p>
              <p className="text-xl font-bold text-emerald-600">{formatPercent(trader.win_rate)}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">ROI</p>
              <p className={`text-xl font-bold ${trader.roi >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {trader.roi >= 0 ? '+' : ''}{formatPercent(trader.roi)}
              </p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">总交易量</p>
              <p className="text-xl font-bold text-slate-900">{formatCurrency(trader.volume)}</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
              <Activity className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm text-slate-500">交易次数</p>
              <p className="text-xl font-bold text-slate-900">{formatNumber(trader.total_trades)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Trading Info */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">交易信息</h3>
          <div className="space-y-4">
            <div className="flex justify-between">
              <span className="text-slate-600">总交易次数</span>
              <span className="font-medium">{trader.total_trades}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">总盈亏</span>
              <span className={`font-medium ${(trader.pnl || 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {(trader.pnl || 0) >= 0 ? '+' : ''}{formatCurrency(trader.pnl)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">总交易量</span>
              <span className="font-medium">{formatCurrency(trader.volume)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">排名</span>
              <span className="font-medium">#{trader.rank || '-'}</span>
            </div>
          </div>
        </div>

        {/* Meta Info */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">其他信息</h3>
          <div className="space-y-4">
            <div className="flex justify-between">
              <span className="text-slate-600">扫描来源</span>
              <span className={`badge ${
                trader.scan_mode === 'leaderboard' ? 'badge-purple' :
                trader.scan_mode === 'event_trades' ? 'badge-success' :
                'badge-warning'
              }`}>
                {trader.scan_mode === 'leaderboard' ? '排行榜' :
                 trader.scan_mode === 'event_trades' ? '事件流' :
                 '持仓者'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">发现来源</span>
              <span className="font-medium text-slate-700 truncate max-w-[200px]" title={trader.discovered_from}>
                {trader.discovered_from || '-'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">发现时间</span>
              <span className="font-medium">{trader.discovered_at ? formatDate(trader.discovered_at) : '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">最后交易</span>
              <span className="font-medium">{trader.last_trade_date ? formatDate(trader.last_trade_date) : '-'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Positions */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-semibold text-slate-900">
              {activeOnly ? '当前持仓' : '全部持仓（含历史）'}
            </h3>
            <span className="text-sm text-slate-500">({positions.length})</span>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              仅活跃持仓
            </label>
            <button
              onClick={() => fetchPositions(activeOnly)}
              disabled={positionsLoading}
              className="btn btn-secondary text-sm py-1"
            >
              <RefreshCw className={`w-4 h-4 ${positionsLoading ? 'animate-spin' : ''}`} />
              刷新
            </button>
          </div>
        </div>

        {positionsLoading ? (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
          </div>
        ) : positions.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            暂无持仓数据
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-2 text-sm font-medium text-slate-600">市场</th>
                  <th className="text-left py-3 px-2 text-sm font-medium text-slate-600">选项</th>
                  <th className="text-right py-3 px-2 text-sm font-medium text-slate-600">持仓量</th>
                  <th className="text-right py-3 px-2 text-sm font-medium text-slate-600">买入价</th>
                  <th className="text-right py-3 px-2 text-sm font-medium text-slate-600">当前价</th>
                  <th className="text-right py-3 px-2 text-sm font-medium text-slate-600">价值</th>
                  <th className="text-right py-3 px-2 text-sm font-medium text-slate-600">盈亏</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((pos, idx) => {
                  // 构建 Platform A 链接
                  const marketUrl = pos.event_slug
                    ? `https://platform_a.com/event/${pos.event_slug}`
                    : pos.slug
                      ? `https://platform_a.com/event/${pos.slug}`
                      : null;

                  return (
                  <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-2">
                      {marketUrl ? (
                        <a
                          href={marketUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="max-w-[200px] truncate text-sm font-medium text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1"
                          title={pos.title}
                        >
                          {pos.title || '-'}
                          <ExternalLink className="w-3 h-3 flex-shrink-0" />
                        </a>
                      ) : (
                        <div className="max-w-[200px] truncate text-sm font-medium text-slate-900" title={pos.title}>
                          {pos.title || '-'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <span className={`badge ${pos.outcome === 'Yes' ? 'badge-success' : 'badge-warning'}`}>
                        {pos.outcome || '-'}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-sm">
                      {formatNumber(pos.size)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-sm">
                      {(pos.avg_price * 100).toFixed(1)}¢
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-sm">
                      {(pos.current_price * 100).toFixed(1)}¢
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-sm">
                      {formatCurrency(pos.current_value)}
                    </td>
                    <td className="py-3 px-2 text-right">
                      <div className={`flex items-center justify-end gap-1 font-medium ${pos.pnl >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {pos.pnl >= 0 ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4" />
                        )}
                        <span>{formatCurrency(Math.abs(pos.pnl))}</span>
                        <span className="text-xs">({pos.pnl_percent >= 0 ? '+' : ''}{pos.pnl_percent.toFixed(1)}%)</span>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 持仓汇总 */}
        {positions.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">持仓总价值</span>
              <span className="font-semibold">
                {formatCurrency(positions.reduce((sum, p) => sum + p.current_value, 0))}
              </span>
            </div>
            <div className="flex justify-between text-sm mt-2">
              <span className="text-slate-600">未实现盈亏</span>
              <span className={`font-semibold ${positions.reduce((sum, p) => sum + p.pnl, 0) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {positions.reduce((sum, p) => sum + p.pnl, 0) >= 0 ? '+' : ''}
                {formatCurrency(positions.reduce((sum, p) => sum + p.pnl, 0))}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Notes */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">备注</h3>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="添加备注..."
          className="input h-32 resize-none"
        />
        <div className="flex justify-end mt-4">
          <button
            onClick={handleSaveNotes}
            disabled={saving}
            className="btn btn-primary"
          >
            <Save className="w-4 h-4" />
            {saving ? '保存中...' : '保存备注'}
          </button>
        </div>
      </div>
    </div>
  );
}
