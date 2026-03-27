import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  Trash2,
  Upload,
  Check,
  Copy,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Save,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { walletAnalyzerApi } from '../api';
import type { WalletAnalysisResult } from '../api';

// Category colors
const CATEGORY_COLORS: Record<string, string> = {
  '政治': 'bg-red-100 text-red-700',
  '体育': 'bg-green-100 text-green-700',
  '加密': 'bg-yellow-100 text-yellow-700',
  '经济': 'bg-blue-100 text-blue-700',
  '科技': 'bg-purple-100 text-purple-700',
  '其他': 'bg-slate-100 text-slate-700',
};

export default function WalletAnalyzer() {
  // Input state
  const [addressInput, setAddressInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  // Results state
  const [results, setResults] = useState<WalletAnalysisResult[]>([]);
  const [errors, setErrors] = useState<{ address: string; error: string }[]>([]);

  // Saved wallets state
  const [savedWallets, setSavedWallets] = useState<WalletAnalysisResult[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedPage, setSavedPage] = useState(1);
  const [savedTotal, setSavedTotal] = useState(0);
  const PAGE_SIZE = 10;

  // Tab state
  const [activeTab, setActiveTab] = useState<'analyze' | 'saved'>('analyze');

  // Copy state
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);

  // Load saved wallets
  const loadSavedWallets = useCallback(async () => {
    try {
      setLoadingSaved(true);
      const response = await walletAnalyzerApi.getSaved(savedPage, PAGE_SIZE);
      setSavedWallets(response.wallets);
      setSavedTotal(response.total);
    } catch (err) {
      console.error('Failed to load saved wallets:', err);
    } finally {
      setLoadingSaved(false);
    }
  }, [savedPage]);

  useEffect(() => {
    if (activeTab === 'saved') {
      loadSavedWallets();
    }
  }, [activeTab, loadSavedWallets]);

  // Progress state for batch processing
  const [analyzeProgress, setAnalyzeProgress] = useState({ current: 0, total: 0 });

  // Analyze addresses with auto-batching
  const handleAnalyze = async () => {
    const addresses = addressInput
      .split(/[\n,]/)
      .map(a => a.trim().toLowerCase())
      .filter(a => a && a.startsWith('0x'));

    if (addresses.length === 0) {
      alert('请输入有效的钱包地址');
      return;
    }

    const BATCH_SIZE = 20;
    const batches: string[][] = [];

    // Split into batches of 20
    for (let i = 0; i < addresses.length; i += BATCH_SIZE) {
      batches.push(addresses.slice(i, i + BATCH_SIZE));
    }

    try {
      setAnalyzing(true);
      setResults([]);
      setErrors([]);
      setAnalyzeProgress({ current: 0, total: addresses.length });

      const allResults: WalletAnalysisResult[] = [];
      const allErrors: { address: string; error: string }[] = [];

      // Process each batch
      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        const response = await walletAnalyzerApi.analyzeBatch(batch);

        allResults.push(...response.results);
        allErrors.push(...response.errors);

        // Update progress
        const processed = Math.min((i + 1) * BATCH_SIZE, addresses.length);
        setAnalyzeProgress({ current: processed, total: addresses.length });

        // Update results incrementally
        setResults([...allResults]);
        setErrors([...allErrors]);
      }
    } catch (err) {
      console.error('Analysis failed:', err);
      alert('分析失败，请重试');
    } finally {
      setAnalyzing(false);
      setAnalyzeProgress({ current: 0, total: 0 });
    }
  };

  // Save single result
  const handleSave = async (result: WalletAnalysisResult) => {
    try {
      await walletAnalyzerApi.save(result);
      if (activeTab === 'saved') {
        loadSavedWallets();
      }
    } catch (err) {
      console.error('Save failed:', err);
    }
  };

  // Save all results
  const handleSaveAll = async () => {
    try {
      await walletAnalyzerApi.saveBatch(results);
      alert(`已保存 ${results.length} 个分析结果`);
      if (activeTab === 'saved') {
        loadSavedWallets();
      }
    } catch (err) {
      console.error('Save all failed:', err);
    }
  };

  // Delete saved
  const handleDelete = async (address: string) => {
    if (!confirm('确定删除这个分析结果？')) {
      return;
    }

    try {
      await walletAnalyzerApi.delete(address);
      loadSavedWallets();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  // Import to smart money
  const handleImport = async (address: string) => {
    try {
      const response = await walletAnalyzerApi.importToSmartMoney(address);
      if (response.status === 'success') {
        alert('已录入聪明钱系统');
        if (activeTab === 'saved') {
          loadSavedWallets();
        }
        setResults(prev => prev.map(r =>
          r.address === address ? { ...r, is_imported: true } : r
        ));
      } else if (response.status === 'exists') {
        alert('该地址已存在于聪明钱列表中');
      } else {
        alert(response.message);
      }
    } catch (err) {
      console.error('Import failed:', err);
      alert('录入失败');
    }
  };

  // Copy address
  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    setCopiedAddress(address);
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  // Format currency
  const formatCurrency = (value: number) => {
    const absValue = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (absValue >= 1000000) return `${sign}$${(absValue / 1000000).toFixed(2)}M`;
    if (absValue >= 1000) return `${sign}$${(absValue / 1000).toFixed(1)}K`;
    return `${sign}$${absValue.toFixed(2)}`;
  };

  // Shorten address
  const shortenAddress = (address: string) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  // Render category distribution
  const renderCategoryDistribution = (distribution: Record<string, number>) => {
    const entries = Object.entries(distribution).sort((a, b) => b[1] - a[1]);
    return (
      <div className="flex flex-wrap gap-1">
        {entries.map(([cat, pct]) => (
          <span
            key={cat}
            className={`px-2 py-0.5 rounded text-xs font-medium ${CATEGORY_COLORS[cat] || CATEGORY_COLORS['其他']}`}
          >
            {cat} {pct}%
          </span>
        ))}
      </div>
    );
  };

  // Render result row
  const renderResultRow = (result: WalletAnalysisResult) => (
    <tr key={result.address} className="hover:bg-slate-50 transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <a
            href={`https://platform_a.com/profile/${result.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-sm text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            {shortenAddress(result.address)}
          </a>
          <button
            onClick={() => copyAddress(result.address)}
            className="p-1 text-slate-400 hover:text-indigo-600 rounded transition-colors"
          >
            {copiedAddress === result.address ? (
              <Check className="w-3.5 h-3.5 text-green-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
          {result.is_imported && (
            <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[10px] font-medium">
              已录入
            </span>
          )}
        </div>
        {/* 自动标签 */}
        {result.auto_tags && result.auto_tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {result.auto_tags.map((tag, idx) => (
              <span
                key={idx}
                className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[10px] font-medium whitespace-nowrap"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-center">
        <span className="font-medium text-slate-900">{result.total_trades}</span>
      </td>
      <td className="px-4 py-3 text-right">
        <span className={`font-bold ${result.total_pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
          {result.total_pnl >= 0 ? '+' : ''}{formatCurrency(result.total_pnl)}
        </span>
      </td>
      <td className="px-4 py-3 text-center">
        <span className={`font-medium ${result.win_rate >= 60 ? 'text-green-600' : result.win_rate >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
          {result.win_rate.toFixed(1)}%
        </span>
      </td>
      <td className="px-4 py-3 text-right">
        <span className={`font-medium ${result.avg_pnl_per_trade >= 0 ? 'text-green-600' : 'text-red-600'}`}>
          {result.avg_pnl_per_trade >= 0 ? '+' : ''}{formatCurrency(result.avg_pnl_per_trade)}
        </span>
      </td>
      <td className="px-4 py-3 text-center">
        <span className="text-slate-600">{result.top5_profit_pct.toFixed(1)}%</span>
      </td>
      <td className="px-4 py-3 text-center">
        <span className="text-slate-600">{result.top5_loss_pct.toFixed(1)}%</span>
      </td>
      <td className="px-4 py-3">
        {renderCategoryDistribution(result.category_distribution)}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          {activeTab === 'analyze' && (
            <button
              onClick={() => handleSave(result)}
              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
              title="保存"
            >
              <Save className="w-4 h-4" />
            </button>
          )}
          {!result.is_imported && (
            <button
              onClick={() => handleImport(result.address)}
              className="p-1.5 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded transition-colors"
              title="录入聪明钱"
            >
              <Upload className="w-4 h-4" />
            </button>
          )}
          {activeTab === 'saved' && (
            <button
              onClick={() => handleDelete(result.address)}
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
              title="删除"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <a
            href={`https://platform_a.com/profile/${result.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
            title="查看 Profile"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white">
              <BarChart3 className="w-5 h-5" />
            </div>
            钱包分析
          </h1>
          <p className="text-slate-500 mt-1">
            批量分析 Platform A 钱包地址，获取详细交易指标
          </p>
        </div>
      </div>

      {/* Tab Selector */}
      <div className="bg-white rounded-xl shadow-sm p-2">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('analyze')}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
              activeTab === 'analyze'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Search className="w-4 h-4" />
            批量分析
          </button>
          <button
            onClick={() => setActiveTab('saved')}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
              activeTab === 'saved'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Save className="w-4 h-4" />
            已保存
            {savedTotal > 0 && (
              <span className="ml-1 px-1.5 py-0.5 bg-white/20 rounded text-xs">
                {savedTotal}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ========== Analyze Tab ========== */}
      {activeTab === 'analyze' && (
        <>
          {/* Input Area */}
          <div className="bg-white rounded-xl shadow-sm p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">
              输入钱包地址
            </h3>
            <textarea
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder={'每行一个地址，或用逗号分隔\n例如:\n0x1234...abcd\n0x5678...efgh'}
              className="w-full h-40 px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none font-mono text-sm"
            />
            <div className="flex items-center justify-between mt-4">
              <span className="text-sm text-slate-500">
                支持批量分析，每批20个自动处理
              </span>
              <button
                onClick={handleAnalyze}
                disabled={analyzing || !addressInput.trim()}
                className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {analyzing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    {analyzeProgress.total > 0
                      ? `分析中 ${analyzeProgress.current}/${analyzeProgress.total}`
                      : '分析中...'}
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    开始分析
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Errors */}
          {errors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
              <h4 className="font-medium text-red-700 mb-2">
                以下地址分析失败:
              </h4>
              <ul className="text-sm text-red-600 space-y-1">
                {errors.map((err, idx) => (
                  <li key={idx} className="font-mono">
                    {shortenAddress(err.address)}: {err.error}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Results */}
          {results.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">
                  分析结果
                </h3>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-500">
                    {results.length} 个地址
                  </span>
                  <button
                    onClick={handleSaveAll}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    保存全部
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">地址</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">交易数</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase">总盈利</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">胜率</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase">单笔均值</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Top5盈利占比</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Top5亏损占比</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">交易类型</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {results.map((result) => renderResultRow(result))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Metrics Explanation */}
          <div className="bg-white rounded-xl shadow-sm p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">
              指标说明
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2 text-indigo-600 mb-2">
                  <TrendingUp className="w-4 h-4" />
                  <span className="font-medium">胜率</span>
                </div>
                <p className="text-sm text-slate-600">
                  盈利交易数 / 总交易数
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2 text-emerald-600 mb-2">
                  <BarChart3 className="w-4 h-4" />
                  <span className="font-medium">Top5盈利占比</span>
                </div>
                <p className="text-sm text-slate-600">
                  前5笔盈利交易占总盈利的比例，越低越稳定
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2 text-red-600 mb-2">
                  <TrendingDown className="w-4 h-4" />
                  <span className="font-medium">Top5亏损占比</span>
                </div>
                <p className="text-sm text-slate-600">
                  前5笔亏损交易占总亏损的比例，越高说明止损不佳
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2 text-purple-600 mb-2">
                  <BarChart3 className="w-4 h-4" />
                  <span className="font-medium">交易类型</span>
                </div>
                <p className="text-sm text-slate-600">
                  根据市场标题自动分类：政治/体育/加密/经济/科技/其他
                </p>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========== Saved Tab ========== */}
      {activeTab === 'saved' && (
        <>
          {loadingSaved ? (
            <div className="bg-white rounded-xl shadow-sm p-12 text-center">
              <RefreshCw className="w-8 h-8 animate-spin text-indigo-500 mx-auto mb-4" />
              <p className="text-slate-500">加载中...</p>
            </div>
          ) : savedWallets.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm p-12 text-center">
              <Save className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500">
                暂无保存的分析结果
              </p>
              <p className="text-sm text-slate-400 mt-2">
                分析钱包后点击保存按钮
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">
                  已保存的分析
                </h3>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-500">
                    {savedTotal} 个地址
                  </span>
                  <button
                    onClick={loadSavedWallets}
                    className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingSaved ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">地址</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">交易数</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase">总盈利</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">胜率</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase">单笔均值</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Top5盈利占比</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Top5亏损占比</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">交易类型</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {savedWallets.map((wallet) => renderResultRow(wallet))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {savedTotal > PAGE_SIZE && (
                <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-center gap-2">
                  <button
                    onClick={() => setSavedPage(p => Math.max(1, p - 1))}
                    disabled={savedPage === 1}
                    className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5 text-slate-600" />
                  </button>
                  <span className="px-3 py-1 bg-indigo-100 text-indigo-600 rounded-lg text-sm font-medium">
                    {savedPage} / {Math.ceil(savedTotal / PAGE_SIZE)}
                  </span>
                  <button
                    onClick={() => setSavedPage(p => Math.min(Math.ceil(savedTotal / PAGE_SIZE), p + 1))}
                    disabled={savedPage >= Math.ceil(savedTotal / PAGE_SIZE)}
                    className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-5 h-5 text-slate-600" />
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
