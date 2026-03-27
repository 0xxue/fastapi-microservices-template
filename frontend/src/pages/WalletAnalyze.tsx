import { useState } from 'react';
import { Search, Loader2, TrendingUp, TrendingDown, Target, AlertCircle, X, User, Trophy, BarChart3, PieChart, FileText, FileSpreadsheet, Briefcase, ChevronDown, ChevronUp, Wallet } from 'lucide-react';
import { useLanguage } from '../i18n';

const API_BASE = import.meta.env.VITE_API_BASE || '';
const MAX_ADDRESSES = 50;

interface Position {
  title: string;
  outcome: string;
  size: number;
  avgPrice: number;
  curPrice: number;
  cashPnl: number;
  percentPnl: number;
  currentValue: number;
  initialValue: number;
  marketLink?: string;
}

interface WalletData {
  address: string;
  username: string;
  rank: number;
  total_trades: number;
  total_pnl: number;
  volume: number;
  win_count: number;
  loss_count: number;
  win_rate: number;
  current_streak: number;
  max_win_streak: number;
  max_loss_streak: number;
  avg_profit_per_win: number;
  avg_loss_per_loss: number;
  avg_pnl_per_trade: number;
  top5_profit_pct: number;
  top10_profit_pct: number;
  top5_loss_pct: number;
  top10_loss_pct: number;
  category_distribution: Record<string, number>;
  primary_category: string;
  total_profit: number;
  total_loss: number;
  auto_tags: string[];
  current_positions: Position[];
}

interface AnalyzeError {
  address: string;
  error: string;
}

interface ProgressState {
  stage: string;
  message: string;
  progress: number;
  records?: number;
  current?: number;
  total?: number;
}

const CACHE_KEY = 'wallet_analyze_results';
const CACHE_EXPIRY = 24 * 60 * 60 * 1000;

const loadFromCache = (): { results: WalletData[], timestamp: number } | null => {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const data = JSON.parse(cached);
      if (Date.now() - data.timestamp < CACHE_EXPIRY) {
        return data;
      }
    }
  } catch (e) {
    console.error('Load cache error:', e);
  }
  return null;
};

const saveToCache = (results: WalletData[]) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      results,
      timestamp: Date.now()
    }));
  } catch (e) {
    console.error('Save cache error:', e);
  }
};

export default function WalletAnalyze() {
  const { language } = useLanguage();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<WalletData[]>(() => {
    const cached = loadFromCache();
    return cached?.results || [];
  });
  const [errors, setErrors] = useState<AnalyzeError[]>([]);
  const [hasSearched, setHasSearched] = useState(() => {
    const cached = loadFromCache();
    return !!cached?.results?.length;
  });
  const [expandedPositions, setExpandedPositions] = useState<Set<string>>(new Set());
  const [progressState, setProgressState] = useState<ProgressState | null>(null);

  const togglePositions = (address: string) => {
    setExpandedPositions(prev => {
      const next = new Set(prev);
      if (next.has(address)) {
        next.delete(address);
      } else {
        next.add(address);
      }
      return next;
    });
  };

  const analyzeSingleWithProgress = (
    address: string,
    batchInfo?: { current: number; total: number }
  ): Promise<WalletData | null> => {
    return new Promise((resolve, reject) => {
      const eventSource = new EventSource(
        `${API_BASE}/api/sim-trade/wallet-analyze/analyze/${encodeURIComponent(address)}/stream`
      );

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setProgressState({
            stage: data.stage,
            message: data.message,
            progress: data.progress || 0,
            records: data.records,
            current: batchInfo?.current,
            total: batchInfo?.total
          });

          if (data.stage === 'complete') {
            eventSource.close();
            resolve(data.data);
          } else if (data.stage === 'error') {
            eventSource.close();
            reject(new Error(data.message));
          }
        } catch (e) {
          console.error('Parse SSE error:', e);
        }
      };

      eventSource.onerror = () => {
        eventSource.close();
        reject(new Error('Connection error'));
      };
    });
  };

  const handleAnalyze = async () => {
    if (!input.trim()) return;

    const addresses = input
      .split(/[,\n\s]+/)
      .map(a => a.trim())
      .filter(a => a.length > 0)
      .slice(0, MAX_ADDRESSES);

    if (addresses.length === 0) return;

    setLoading(true);
    setHasSearched(true);
    setProgressState(null);
    setResults([]);
    setErrors([]);

    if (addresses.length === 1) {
      try {
        const result = await analyzeSingleWithProgress(addresses[0]);
        if (result) {
          const newResults = [result];
          setResults(newResults);
          saveToCache(newResults);
        } else {
          setErrors([{ address: addresses[0], error: 'No data found' }]);
        }
      } catch (err: any) {
        setErrors([{ address: addresses[0], error: err.message || 'Analysis failed' }]);
      } finally {
        setLoading(false);
        setProgressState(null);
      }
      return;
    }

    const allResults: WalletData[] = [];
    const allErrors: AnalyzeError[] = [];
    const total = addresses.length;

    for (let i = 0; i < addresses.length; i++) {
      const address = addresses[i];
      const current = i + 1;

      try {
        const result = await analyzeSingleWithProgress(address, { current, total });
        if (result) {
          allResults.push(result);
          setResults([...allResults]);
        } else {
          allErrors.push({ address, error: 'No data found' });
        }
      } catch (err: any) {
        allErrors.push({ address, error: err.message || 'Analysis failed' });
      }
    }

    setResults(allResults);
    setErrors(allErrors);

    if (allResults.length > 0) {
      saveToCache(allResults);
    }

    setLoading(false);
    setProgressState(null);
  };

  const removeResult = (address: string) => {
    const newResults = results.filter(r => r.address !== address);
    setResults(newResults);
    if (newResults.length > 0) {
      saveToCache(newResults);
    } else {
      localStorage.removeItem(CACHE_KEY);
    }
  };

  const clearAllResults = () => {
    setResults([]);
    setErrors([]);
    setHasSearched(false);
    localStorage.removeItem(CACHE_KEY);
  };

  const handleExportTxt = async () => {
    if (results.length === 0) return;

    try {
      const response = await fetch(`${API_BASE}/api/sim-trade/wallet-analyze/export/txt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ results })
      });

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wallet_analysis.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export TXT error:', err);
    }
  };

  const handleExportCsv = async () => {
    if (results.length === 0) return;

    try {
      const response = await fetch(`${API_BASE}/api/sim-trade/wallet-analyze/export/csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ results })
      });

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wallet_analysis.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export CSV error:', err);
    }
  };

  const formatNumber = (num: number, prefix = '') => {
    if (num >= 1000000) return `${prefix}${(num / 1000000).toFixed(2)}M`;
    if (num >= 1000) return `${prefix}${(num / 1000).toFixed(1)}K`;
    return `${prefix}${num.toFixed(2)}`;
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      'Politics': 'bg-blue-500/20 text-blue-400',
      'Sports': 'bg-green-500/20 text-green-400',
      'Crypto': 'bg-orange-500/20 text-orange-400',
      'Economics': 'bg-purple-500/20 text-purple-400',
      'Tech': 'bg-cyan-500/20 text-cyan-400',
      'Other': 'bg-gray-500/20 text-gray-400'
    };
    return colors[category] || colors['Other'];
  };

  const categoryNames: Record<string, Record<string, string>> = {
    zh: {
      'Politics': '政治',
      'Sports': '体育',
      'Crypto': '加密货币',
      'Economics': '经济',
      'Tech': '科技',
      'Other': '其他'
    },
    en: {
      'Politics': 'Politics',
      'Sports': 'Sports',
      'Crypto': 'Crypto',
      'Economics': 'Economics',
      'Tech': 'Tech',
      'Other': 'Other'
    }
  };

  const getCategoryName = (category: string) => {
    return categoryNames[language]?.[category] || category;
  };

  const tagNames: Record<string, Record<string, string>> = {
    zh: {
      'Perfect Record': '全胜记录',
      'Ultra High Win Rate': '超高胜率',
      'High Win Rate': '高胜率',
      'Millionaire': '百万玩家',
      'Big Winner': '大赢家',
      'Pro Trader': '专业玩家',
      'Precision Sniper': '精准狙击',
      'Steady Gains': '稳定盈利',
      'High Frequency': '高频交易',
      'Active Trader': '活跃玩家',
      'Selective Trader': '精选玩家',
      'Politics Expert': '政治专家',
      'Sports Expert': '体育专家',
      'Crypto Expert': '加密专家',
      'Economics Expert': '经济专家',
      'Tech Expert': '科技专家'
    },
    en: {
      'Perfect Record': 'Perfect Record',
      'Ultra High Win Rate': 'Ultra High Win Rate',
      'High Win Rate': 'High Win Rate',
      'Millionaire': 'Millionaire',
      'Big Winner': 'Big Winner',
      'Pro Trader': 'Pro Trader',
      'Precision Sniper': 'Precision Sniper',
      'Steady Gains': 'Steady Gains',
      'High Frequency': 'High Frequency',
      'Active Trader': 'Active Trader',
      'Selective Trader': 'Selective Trader',
      'Politics Expert': 'Politics Expert',
      'Sports Expert': 'Sports Expert',
      'Crypto Expert': 'Crypto Expert',
      'Economics Expert': 'Economics Expert',
      'Tech Expert': 'Tech Expert'
    }
  };

  const getTagName = (tag: string) => {
    return tagNames[language]?.[tag] || tag;
  };

  const texts = {
    zh: {
      title: '钱包分析',
      subtitle: '分析 Platform A 钱包的交易数据、胜率和盈亏情况',
      placeholder: '输入钱包地址（最多50个，用逗号或换行分隔）',
      analyze: '分析',
      analyzing: '分析中...',
      noResults: '未找到数据',
      noResultsDesc: '请检查地址是否正确，或该地址没有足够的交易数据',
      rank: '排名',
      trades: '交易次数',
      winRate: '胜率',
      pnl: '总盈亏',
      volume: '交易量',
      wins: '胜',
      losses: '负',
      currentStreak: '当前连续',
      maxWinStreak: '最大连胜',
      maxLossStreak: '最大连败',
      winStreak: '连胜',
      lossStreak: '连败',
      avgProfit: '平均盈利',
      avgLoss: '平均亏损',
      avgPerTrade: '单笔均值',
      top5Profit: 'Top5盈利占比',
      top10Profit: 'Top10盈利占比',
      top5Loss: 'Top5亏损占比',
      top10Loss: 'Top10亏损占比',
      categoryDist: '交易类型分布',
      primaryCategory: '主要类型',
      tags: '标签',
      totalProfit: '总盈利',
      totalLoss: '总亏损',
      error: '分析失败',
      inputTip: '支持批量分析，最多50个地址，每批5个并发处理',
      exportTxt: '导出 TXT',
      exportExcel: '导出 Excel',
      resultCount: '分析结果',
      currentPositions: '当前持仓',
      noPositions: '暂无持仓',
      shares: '份额',
      showPositions: '展开持仓',
      hidePositions: '收起持仓'
    },
    en: {
      title: 'Wallet Analyzer',
      subtitle: 'Analyze Platform A wallet trading data, win rate and PnL',
      placeholder: 'Enter wallet addresses (max 50, comma or newline separated)',
      analyze: 'Analyze',
      analyzing: 'Analyzing...',
      noResults: 'No data found',
      noResultsDesc: 'Please check if the address is correct, or the address has insufficient trading data',
      rank: 'Rank',
      trades: 'Trades',
      winRate: 'Win Rate',
      pnl: 'Total PnL',
      volume: 'Volume',
      wins: 'Wins',
      losses: 'Losses',
      currentStreak: 'Current Streak',
      maxWinStreak: 'Max Win Streak',
      maxLossStreak: 'Max Loss Streak',
      winStreak: 'Win Streak',
      lossStreak: 'Loss Streak',
      avgProfit: 'Avg Profit',
      avgLoss: 'Avg Loss',
      avgPerTrade: 'Avg per Trade',
      top5Profit: 'Top5 Profit %',
      top10Profit: 'Top10 Profit %',
      top5Loss: 'Top5 Loss %',
      top10Loss: 'Top10 Loss %',
      categoryDist: 'Category Distribution',
      primaryCategory: 'Primary Category',
      tags: 'Tags',
      totalProfit: 'Total Profit',
      totalLoss: 'Total Loss',
      error: 'Analysis failed',
      inputTip: 'Batch analysis supported, max 50 addresses, 5 concurrent per batch',
      exportTxt: 'Export TXT',
      exportExcel: 'Export Excel',
      resultCount: 'Results',
      currentPositions: 'Current Positions',
      noPositions: 'No positions',
      shares: 'shares',
      showPositions: 'Show Positions',
      hidePositions: 'Hide Positions'
    }
  };

  const txt = texts[language] || texts.en;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
            <Wallet className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{txt.title}</h1>
            <p className="text-sm text-gray-400">{txt.subtitle}</p>
          </div>
        </div>

        {/* Search Box */}
        <div className="flex gap-3">
          <div className="flex-1">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={txt.placeholder}
              className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-cyan-500 focus:border-transparent resize-none"
              rows={3}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.ctrlKey) {
                  handleAnalyze();
                }
              }}
            />
            <p className="text-sm text-cyan-400 font-medium mt-1">{txt.inputTip}</p>
          </div>
          <button
            onClick={handleAnalyze}
            disabled={loading || !input.trim()}
            className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-lg hover:from-cyan-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 h-fit shadow-lg shadow-cyan-500/30 transition-all"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {txt.analyzing}
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                {txt.analyze}
              </>
            )}
          </button>
        </div>

        {/* Progress Bar */}
        {loading && progressState && (
          <div className="mt-4 bg-white/5 rounded-lg p-4 border border-white/10">
            {progressState.total && progressState.total > 1 && (
              <div className="flex items-center justify-between mb-3 pb-3 border-b border-white/10">
                <span className="text-sm font-medium text-gray-400">
                  {language === 'zh' ? '批量分析进度' : 'Batch Progress'}
                </span>
                <span className="text-sm text-cyan-400 font-bold">
                  {progressState.current}/{progressState.total}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-300">{progressState.message}</span>
              <span className="text-sm text-cyan-400 font-bold">{progressState.progress}%</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-2.5">
              <div
                className="bg-gradient-to-r from-cyan-500 to-blue-600 h-2.5 rounded-full transition-all duration-300"
                style={{ width: `${progressState.progress}%` }}
              />
            </div>
            {progressState.records && progressState.records > 0 && (
              <p className="text-xs text-gray-500 mt-2">
                {language === 'zh'
                  ? `已获取 ${progressState.records.toLocaleString()} 条交易记录...`
                  : `Fetched ${progressState.records.toLocaleString()} trade records...`}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Errors */}
      {errors.length > 0 && (
        <div className="space-y-2">
          {errors.map((err, i) => (
            <div key={i} className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2 text-red-400">
              <AlertCircle className="w-4 h-4" />
              <span className="font-mono text-sm">{err.address}</span>
              <span>-</span>
              <span>{err.error}</span>
            </div>
          ))}
        </div>
      )}

      {/* No Results */}
      {hasSearched && !loading && results.length === 0 && errors.length === 0 && (
        <div className="bg-white/5 rounded-xl border border-white/10 p-12 text-center">
          <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-10 h-10 text-gray-600" />
          </div>
          <h3 className="text-lg font-medium text-gray-300">{txt.noResults}</h3>
          <p className="text-gray-500 mt-1">{txt.noResultsDesc}</p>
        </div>
      )}

      {/* Results Header with Export Buttons */}
      {results.length > 0 && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-400">
              {txt.resultCount}: <span className="font-semibold text-cyan-400">{results.length}</span>
            </div>
            <span className="text-xs text-gray-500">
              {language === 'zh' ? '(已缓存，切换页面不丢失)' : '(Cached locally)'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={clearAllResults}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors border border-red-500/20"
            >
              <X className="w-4 h-4" />
              {language === 'zh' ? '清除全部' : 'Clear All'}
            </button>
            <button
              onClick={handleExportTxt}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg transition-colors border border-white/10"
            >
              <FileText className="w-4 h-4" />
              {txt.exportTxt}
            </button>
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-colors border border-emerald-500/20"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {txt.exportExcel}
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      <div className="space-y-6">
        {results.map((wallet) => (
          <div key={wallet.address} className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-indigo-500 to-purple-600 px-6 py-4 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-medium">{wallet.username || wallet.address.slice(0, 10) + '...'}</div>
                    <div className="text-sm text-white/70 font-mono">{wallet.address.slice(0, 8)}...{wallet.address.slice(-6)}</div>
                  </div>
                </div>
                <button
                  onClick={() => removeResult(wallet.address)}
                  className="p-1 hover:bg-white/20 rounded transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {/* Tags */}
              {wallet.auto_tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {wallet.auto_tags.map((tag, i) => (
                    <span key={i} className="px-2 py-1 bg-white/20 rounded-full text-xs">
                      {getTagName(tag)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Stats Grid */}
            <div className="p-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                {/* Rank */}
                <div className="bg-white/5 rounded-lg p-4 border border-white/5">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Trophy className="w-4 h-4" />
                    {txt.rank}
                  </div>
                  <div className="text-2xl font-bold text-white">
                    #{wallet.rank || '-'}
                  </div>
                </div>

                {/* Win Rate */}
                <div className="bg-white/5 rounded-lg p-4 border border-white/5">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Target className="w-4 h-4" />
                    {txt.winRate}
                  </div>
                  <div className="text-2xl font-bold text-white">
                    {wallet.win_rate.toFixed(1)}%
                  </div>
                  <div className="text-xs text-gray-500">
                    {wallet.win_count}W / {wallet.loss_count}L
                  </div>
                  <div className="mt-2 pt-2 border-t border-white/10 flex gap-3 text-xs">
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">{txt.maxWinStreak}:</span>
                      <span className="font-semibold text-emerald-400">{wallet.max_win_streak || 0}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">{txt.maxLossStreak}:</span>
                      <span className="font-semibold text-rose-400">{wallet.max_loss_streak || 0}</span>
                    </div>
                  </div>
                  {wallet.current_streak !== 0 && (
                    <div className={`mt-1 text-xs font-medium ${wallet.current_streak > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {txt.currentStreak}: {wallet.current_streak > 0 ? `${wallet.current_streak} ${txt.winStreak}` : `${Math.abs(wallet.current_streak)} ${txt.lossStreak}`}
                    </div>
                  )}
                </div>

                {/* PnL */}
                <div className={`rounded-lg p-4 border ${wallet.total_pnl >= 0 ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-rose-500/10 border-rose-500/20'}`}>
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    {wallet.total_pnl >= 0 ? <TrendingUp className="w-4 h-4 text-emerald-400" /> : <TrendingDown className="w-4 h-4 text-rose-400" />}
                    {txt.pnl}
                  </div>
                  <div className={`text-2xl font-bold ${wallet.total_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatNumber(wallet.total_pnl, wallet.total_pnl >= 0 ? '+$' : '-$')}
                  </div>
                </div>

                {/* Volume */}
                <div className="bg-white/5 rounded-lg p-4 border border-white/5">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <BarChart3 className="w-4 h-4" />
                    {txt.volume}
                  </div>
                  <div className="text-2xl font-bold text-white">
                    {formatNumber(wallet.volume, '$')}
                  </div>
                  <div className="text-xs text-gray-500">
                    {wallet.total_trades} {txt.trades}
                  </div>
                </div>
              </div>

              {/* Detailed Stats */}
              <div className="grid md:grid-cols-2 gap-6">
                {/* Left Column - Profit/Loss Analysis */}
                <div>
                  <h4 className="font-medium text-gray-300 mb-3 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    {language === 'zh' ? '盈亏分析' : 'PnL Analysis'}
                  </h4>
                  <div className="space-y-2">
                    <div className="flex justify-between py-2 border-b border-white/5">
                      <span className="text-gray-500">{txt.avgProfit}</span>
                      <span className="text-emerald-400 font-medium">+${wallet.avg_profit_per_win.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-white/5">
                      <span className="text-gray-500">{txt.avgLoss}</span>
                      <span className="text-rose-400 font-medium">${wallet.avg_loss_per_loss.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-white/5">
                      <span className="text-gray-500">{txt.avgPerTrade}</span>
                      <span className={`font-medium ${wallet.avg_pnl_per_trade >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {wallet.avg_pnl_per_trade >= 0 ? '+' : ''}${wallet.avg_pnl_per_trade.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-white/5">
                      <span className="text-gray-500">{txt.top5Profit}</span>
                      <span className="font-medium text-white">{wallet.top5_profit_pct.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-white/5">
                      <span className="text-gray-500">{txt.top5Loss}</span>
                      <span className="font-medium text-white">{wallet.top5_loss_pct.toFixed(1)}%</span>
                    </div>
                  </div>
                </div>

                {/* Right Column - Category Distribution */}
                <div>
                  <h4 className="font-medium text-gray-300 mb-3 flex items-center gap-2">
                    <PieChart className="w-4 h-4" />
                    {txt.categoryDist}
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(wallet.category_distribution)
                      .sort(([, a], [, b]) => b - a)
                      .map(([category, pct]) => (
                        <div key={category} className="flex items-center gap-3">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${getCategoryColor(category)}`}>
                            {getCategoryName(category)}
                          </span>
                          <div className="flex-1 bg-white/10 rounded-full h-2">
                            <div
                              className="bg-indigo-500 h-2 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-sm text-gray-400 w-12 text-right">{pct}%</span>
                        </div>
                      ))}
                  </div>
                  <div className="mt-4 pt-3 border-t border-white/10">
                    <div className="flex justify-between">
                      <span className="text-gray-500">{txt.primaryCategory}</span>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${getCategoryColor(wallet.primary_category)}`}>
                        {getCategoryName(wallet.primary_category)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Current Positions */}
              <div className="mt-6 pt-6 border-t border-white/10">
                <button
                  onClick={() => togglePositions(wallet.address)}
                  className="flex items-center justify-between w-full text-left"
                >
                  <h4 className="font-medium text-gray-300 flex items-center gap-2">
                    <Briefcase className="w-4 h-4" />
                    {txt.currentPositions}
                    {wallet.current_positions?.length > 0 && (
                      <span className="bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full text-xs">
                        {wallet.current_positions.length}
                      </span>
                    )}
                  </h4>
                  {expandedPositions.has(wallet.address) ? (
                    <ChevronUp className="w-5 h-5 text-gray-500" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-gray-500" />
                  )}
                </button>

                {expandedPositions.has(wallet.address) && (
                  <div className="mt-4">
                    {wallet.current_positions?.length > 0 ? (
                      <div className="space-y-2 max-h-80 overflow-y-auto">
                        {wallet.current_positions.map((pos, i) => (
                          <a
                            key={i}
                            href={pos.marketLink || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors border border-white/5 ${pos.marketLink ? 'cursor-pointer' : ''}`}
                            onClick={(e) => !pos.marketLink && e.preventDefault()}
                          >
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm text-white truncate hover:text-indigo-400 transition-colors">{pos.title}</p>
                              <p className="text-xs text-gray-500 mt-0.5">
                                <span className={pos.outcome === 'Yes' ? 'text-emerald-400' : 'text-rose-400'}>{pos.outcome}</span>
                                {' • '}{pos.size?.toFixed(0)} {txt.shares} @ ${pos.avgPrice?.toFixed(3)}
                              </p>
                            </div>
                            <div className="text-right ml-4">
                              <p className={`font-bold text-sm ${(pos.cashPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {(pos.cashPnl || 0) >= 0 ? '+' : ''}${(pos.cashPnl || 0).toFixed(2)}
                              </p>
                              <p className={`text-xs ${(pos.percentPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {(pos.percentPnl || 0) >= 0 ? '+' : ''}{(pos.percentPnl || 0).toFixed(2)}%
                              </p>
                            </div>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-gray-500">
                        <Briefcase className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p className="text-sm">{txt.noPositions}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
