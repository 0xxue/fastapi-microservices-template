import { useState, useEffect } from 'react';
import { Save, RefreshCw, AlertCircle, CheckCircle } from 'lucide-react';
import { smartMoneyApi, ScanConfig } from '../api';

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<ScanConfig>({
    min_win_rate: 70,
    min_settled_trades: 20,
    min_pnl: 1500,
    min_roi: 3,
    min_volume: 1000,
    active_days: 30,
    concurrent_limit: 30,
    batch_size: 50,
    market_concurrent_limit: 20,
    market_batch_size: 50,
  });

  // 加载配置
  const loadConfig = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await smartMoneyApi.getConfig();
      setConfig(data);
    } catch (err) {
      setError('加载配置失败');
      console.error('Failed to load config:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSaved(false);
      await smartMoneyApi.updateConfig(config);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError('保存配置失败');
      console.error('Failed to save config:', err);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">系统设置</h1>
          <p className="text-slate-500 mt-1">配置扫描参数和系统选项</p>
        </div>
        <button onClick={loadConfig} className="btn btn-secondary">
          <RefreshCw className="w-4 h-4" />
          重新加载
        </button>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="card p-4 bg-red-50 border-red-200">
          <div className="flex items-center gap-2 text-red-700">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Success Alert */}
      {saved && (
        <div className="card p-4 bg-emerald-50 border-emerald-200">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle className="w-5 h-5" />
            <span>配置已保存，下次扫描时生效</span>
          </div>
        </div>
      )}

      {/* Scan Parameters */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">扫描参数</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              最低胜率 (%)
            </label>
            <input
              type="number"
              value={config.min_win_rate}
              onChange={(e) => setConfig({ ...config, min_win_rate: Number(e.target.value) })}
              className="input"
              min="0"
              max="100"
            />
            <p className="text-xs text-slate-500 mt-1">只有胜率高于此值的交易者才会被记录</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              最少已结算交易笔数
            </label>
            <input
              type="number"
              value={config.min_settled_trades}
              onChange={(e) => setConfig({ ...config, min_settled_trades: Number(e.target.value) })}
              className="input"
              min="1"
            />
            <p className="text-xs text-slate-500 mt-1">交易者至少需要完成的已结算交易笔数</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              最低盈利 ($)
            </label>
            <input
              type="number"
              value={config.min_pnl}
              onChange={(e) => setConfig({ ...config, min_pnl: Number(e.target.value) })}
              className="input"
              min="0"
            />
            <p className="text-xs text-slate-500 mt-1">交易者的最低累计盈利金额</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              最低 ROI (%)
            </label>
            <input
              type="number"
              value={config.min_roi}
              onChange={(e) => setConfig({ ...config, min_roi: Number(e.target.value) })}
              className="input"
              step="0.1"
            />
            <p className="text-xs text-slate-500 mt-1">交易者的最低投资回报率</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              活跃天数
            </label>
            <input
              type="number"
              value={config.active_days}
              onChange={(e) => setConfig({ ...config, active_days: Number(e.target.value) })}
              className="input"
              min="1"
            />
            <p className="text-xs text-slate-500 mt-1">交易者需在此天数内有交易记录</p>
          </div>
        </div>
      </div>

      {/* Concurrency Settings */}
      <div className="card p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">并发设置</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              交易者并发数
            </label>
            <input
              type="number"
              value={config.concurrent_limit}
              onChange={(e) => setConfig({ ...config, concurrent_limit: Number(e.target.value) })}
              className="input"
              min="1"
              max="100"
            />
            <p className="text-xs text-slate-500 mt-1">同时检查的交易者数量</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              交易者批次大小
            </label>
            <input
              type="number"
              value={config.batch_size}
              onChange={(e) => setConfig({ ...config, batch_size: Number(e.target.value) })}
              className="input"
              min="1"
            />
            <p className="text-xs text-slate-500 mt-1">每批处理的交易者数量</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              市场并发数
            </label>
            <input
              type="number"
              value={config.market_concurrent_limit}
              onChange={(e) => setConfig({ ...config, market_concurrent_limit: Number(e.target.value) })}
              className="input"
              min="1"
              max="100"
            />
            <p className="text-xs text-slate-500 mt-1">同时扫描的市场数量</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              市场批次大小
            </label>
            <input
              type="number"
              value={config.market_batch_size}
              onChange={(e) => setConfig({ ...config, market_batch_size: Number(e.target.value) })}
              className="input"
              min="1"
            />
            <p className="text-xs text-slate-500 mt-1">每批处理的市场数量</p>
          </div>
        </div>

        <div className="mt-4 p-4 bg-amber-50 rounded-lg border border-amber-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-800">注意</p>
              <p className="text-sm text-amber-700">
                过高的并发数可能导致 API 限流，建议根据实际情况调整。配置修改后在下次扫描时生效。
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary"
        >
          {saving ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              保存中...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              保存设置
            </>
          )}
        </button>
      </div>
    </div>
  );
}
