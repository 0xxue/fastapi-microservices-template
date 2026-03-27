import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Clock,
  RefreshCw,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
  Copy,
  Check,
  Eye,
  Radio,
  Crown,
  Flame,
  Gem,
  AlertTriangle,
  Zap,
  Search,
  Loader2,
  Target,
  Trophy,
  BarChart3,
  PieChart,
  Briefcase,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import { marketApi, smartMoneyMonitorApi, getPlatform AUrl } from '../api';
import type { WhaleTrade, MarketSentiment, TradingSignal, MonitorStatus } from '../api';
import { useLanguage } from '../i18n';

type Platform = 'all' | 'platform_a' | 'platform_c';
type TimeRange = 'all' | '1h' | '24h' | '7d';
type TabType = 'whale' | 'signals';

// Label classification function
type LabelType = 'high_win_rate' | 'whale' | 'insider' | 'add_position' | 'diamond_hands' | 'close_position';

interface LabelInfo {
  type: LabelType;
  icon: React.ReactNode;
  label: string;
  label_en: string;
  color: string;
  bgColor: string;
}

const LABELS: Record<LabelType, LabelInfo> = {
  high_win_rate: {
    type: 'high_win_rate',
    icon: <Crown className="w-3 h-3" />,
    label: '高胜率人士',
    label_en: 'High Win Rate',
    color: 'text-yellow-400',
    bgColor: 'bg-yellow-500/20',
  },
  whale: {
    type: 'whale',
    icon: <Wallet className="w-3 h-3" />,
    label: '鲸鱼动向',
    label_en: 'Whale Movement',
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/20',
  },
  insider: {
    type: 'insider',
    icon: <Zap className="w-3 h-3" />,
    label: '内幕人士',
    label_en: 'Insider',
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/20',
  },
  add_position: {
    type: 'add_position',
    icon: <Flame className="w-3 h-3" />,
    label: '高手加仓',
    label_en: 'Pro Adding',
    color: 'text-red-400',
    bgColor: 'bg-red-500/20',
  },
  diamond_hands: {
    type: 'diamond_hands',
    icon: <Gem className="w-3 h-3" />,
    label: '钻石手',
    label_en: 'Diamond Hands',
    color: 'text-cyan-400',
    bgColor: 'bg-cyan-500/20',
  },
  close_position: {
    type: 'close_position',
    icon: <AlertTriangle className="w-3 h-3" />,
    label: '清仓信号',
    label_en: 'Close Position',
    color: 'text-purple-400',
    bgColor: 'bg-purple-500/20',
  },
};

// ============== 钱包分析相关类型 ==============
const API_BASE = import.meta.env.VITE_API_BASE || '';

interface WalletPosition {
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

interface WalletAnalyzeData {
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
  current_positions: WalletPosition[];
}

interface AnalyzeProgressState {
  stage: string;
  message: string;
  progress: number;
  records?: number;
}

// Classify signal by trader characteristics
function classifySignal(signal: TradingSignal): LabelInfo[] {
  const labels: LabelInfo[] = [];

  if (!signal || !signal.signal_type) {
    return labels;
  }

  if (signal.signal_type === 'close_position') {
    labels.push(LABELS.close_position);
  }

  if (signal.trader_win_rate >= 80) {
    labels.push(LABELS.high_win_rate);
  }

  if (signal.position_value >= 5000 || signal.size >= 5000) {
    labels.push(LABELS.whale);
  }

  if (signal.alpha >= 70 && signal.strength >= 3) {
    labels.push(LABELS.insider);
  }

  if ((signal.signal_type === 'new_position' || signal.signal_type === 'add_position') && signal.alpha >= 65) {
    labels.push(LABELS.add_position);
  }

  if (signal.trader_total_trades >= 100) {
    labels.push(LABELS.diamond_hands);
  }

  return labels;
}

// Format time ago
function formatTimeAgo(timestamp: string, lang: 'zh' | 'en'): string {
  const now = new Date();
  const time = new Date(timestamp);
  const diff = Math.floor((now.getTime() - time.getTime()) / 1000);

  if (lang === 'zh') {
    if (diff < 60) return `${diff}秒前`;
    if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
    return `${Math.floor(diff / 86400)}天前`;
  } else {
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }
}

// 信号显示配置（移到组件外部避免重新创建）
const MAX_SIGNALS_STORE = 150;  // 减少存储数量以提升性能
const MAX_SIGNALS_DISPLAY = 100;

export default function SmartMoney() {
  const { t, language: lang } = useLanguage();

  // Tab state - default to 'signals' (实时信号)
  const [activeTab, setActiveTab] = useState<TabType>('signals');

  // ========== Whale Trades State ==========
  const [trades, setTrades] = useState<WhaleTrade[]>([]);
  const [stats, setStats] = useState<{
    total_count: number;
    total_volume: number;
    avg_amount: number;
    buy_count: number;
    sell_count: number;
  } | null>(null);
  const [sentiment, setSentiment] = useState<MarketSentiment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Whale Filters
  const [platform, setPlatform] = useState<Platform>('all');
  const [threshold, setThreshold] = useState(1000);
  const [category, setCategory] = useState('All');
  const [timeRange, setTimeRange] = useState<TimeRange>('all');

  // Auto refresh
  const [countdown, setCountdown] = useState(30);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Copy state
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);

  // ========== Monitor Signals State ==========
  const [signals, setSignals] = useState<TradingSignal[]>([]);
  const [monitorStatus, setMonitorStatus] = useState<MonitorStatus | null>(null);
  const [signalsLoading, setSignalsLoading] = useState(false);
  const [signalsError, setSignalsError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const isNewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signalQueueRef = useRef<TradingSignal[]>([]);
  const drainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tag filter for signals
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  // Tick every 10s to refresh "time ago" display
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 10000);
    return () => clearInterval(timer);
  }, []);

  // 使用 useMemo 计算筛选后的信号，确保 React 能正确追踪变化
  const { tagList, filteredSignals, displaySignals } = useMemo(() => {
    const allTags = new Set<string>();
    signals.forEach(signal => {
      if (signal.trader_tags && signal.trader_tags.length > 0) {
        signal.trader_tags.forEach(tag => allTags.add(tag));
      }
    });
    const tagList = Array.from(allTags).sort();

    const filteredSignals = signals.filter(signal => {
      if (!signal || !signal.signal_type) return false;
      if (!selectedTag) return true;
      const tags = signal.trader_tags || [];
      return tags.includes(selectedTag);
    });

    const displaySignals = filteredSignals.slice(0, MAX_SIGNALS_DISPLAY);

    return { tagList, filteredSignals, displaySignals };
  }, [signals, selectedTag]);

  // ========== 钱包分析状态 ==========
  const [showAnalyzeModal, setShowAnalyzeModal] = useState(false);
  const [analyzingAddress, setAnalyzingAddress] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<WalletAnalyzeData | null>(null);
  const [analyzeProgress, setAnalyzeProgress] = useState<AnalyzeProgressState | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [expandedPositions, setExpandedPositions] = useState(false);

  // Categories
  const categories = ['All', 'Politics', 'Sports', 'Crypto', 'Economics', 'Technology', 'Entertainment', 'Other'];

  // Threshold options
  const thresholdOptions = [
    { label: '$500+', value: 500 },
    { label: '$1K+', value: 1000 },
    { label: '$5K+', value: 5000 },
    { label: '$10K+', value: 10000 },
  ];

  // Time range options
  const timeRangeOptions = [
    { label: t.smartMoney.allTime, value: 'all' as TimeRange },
    { label: t.smartMoney.last1h, value: '1h' as TimeRange },
    { label: t.smartMoney.last24h, value: '24h' as TimeRange },
    { label: t.smartMoney.last7d, value: '7d' as TimeRange },
  ];

  // ========== Whale Trades Functions ==========
  const fetchWhaleData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [tradesRes, sentimentRes] = await Promise.all([
        marketApi.whaleTrades.getTrades({
          platform,
          threshold,
          category: category !== 'All' ? category : undefined,
          time_range: timeRange,
          limit: 500,
        }),
        marketApi.whaleTrades.getSentiment({
          platform,
          time_range: timeRange,
        }),
      ]);

      setTrades(tradesRes.trades);
      setStats({
        total_count: tradesRes.total_count,
        total_volume: tradesRes.total_volume,
        avg_amount: tradesRes.avg_amount,
        buy_count: tradesRes.buy_count,
        sell_count: tradesRes.sell_count,
      });
      setSentiment(sentimentRes);
      setLastUpdated(new Date());
      setCountdown(30);
    } catch (err) {
      console.error('Error fetching whale trades:', err);
      setError(t.smartMoney.loadError);
    } finally {
      setLoading(false);
    }
  }, [platform, threshold, category, timeRange, t]);

  // ========== Monitor Signals Functions ==========
  const fetchSignals = useCallback(async () => {
    try {
      setSignalsLoading(true);
      setSignalsError(null);

      const [statusRes, signalsRes] = await Promise.all([
        smartMoneyMonitorApi.getStatus(),
        smartMoneyMonitorApi.getSignals(MAX_SIGNALS_STORE),
      ]);

      setMonitorStatus(statusRes);
      setSignals(signalsRes.signals || []);
    } catch (err) {
      console.error('Error fetching signals:', err);
      setSignalsError('Failed to load monitoring signals');
    } finally {
      setSignalsLoading(false);
    }
  }, []);

  // Setup SSE for real-time signals with auto-reconnect
  useEffect(() => {
    if (activeTab !== 'signals') return;

    let eventSource: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let isUnmounted = false;

    const connect = () => {
      if (isUnmounted) return;

      const sseUrl = smartMoneyMonitorApi.getSSEUrl();
      eventSource = new EventSource(sseUrl);
      eventSourceRef.current = eventSource;

      // 逐条渐入：将信号加入队列，每 400ms 弹出一条渲染
      const drainQueue = () => {
        const queue = signalQueueRef.current;
        if (queue.length === 0) {
          drainTimerRef.current = null;
          return;
        }
        const next = queue.shift()!;
        const parseTs = (ts: string): number => {
          if (!ts) return 0;
          return new Date(ts.replace(' ', 'T')).getTime() || 0;
        };
        setSignals((prev) => {
          const map = new Map<string, TradingSignal>();
          prev.forEach(s => map.set(s.id, s));
          map.set(next.id, next);
          const merged = Array.from(map.values());
          merged.sort((a, b) => {
            const ta = parseTs(a.timestamp), tb = parseTs(b.timestamp);
            return tb !== ta ? tb - ta : b.id.localeCompare(a.id);
          });
          return merged.slice(0, MAX_SIGNALS_STORE);
        });
        // 1.5s 后去掉高亮
        setTimeout(() => {
          setSignals((prev) => prev.map(s => s.id === next.id && s._isNew ? { ...s, _isNew: false } : s));
        }, 1500);
        // 继续 drain 队列
        drainTimerRef.current = setTimeout(drainQueue, 400);
      };

      const enqueueSignal = (signal: TradingSignal) => {
        signalQueueRef.current.push({ ...signal, _isNew: true });
        if (!drainTimerRef.current) {
          drainTimerRef.current = setTimeout(drainQueue, 50);
        }
      };

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'signal_batch' && data.data) {
            data.data.forEach((s: TradingSignal) => enqueueSignal(s));
          } else if (data.type === 'signal' && data.data) {
            enqueueSignal(data.data);
          } else if (data.type === 'init') {
            fetchSignals();
          }
        } catch (e) {
          console.error('SSE parse error:', e);
        }
      };

      eventSource.onerror = () => {
        console.error('SSE connection error, reconnecting in 3s...');
        eventSource?.close();
        if (!isUnmounted) {
          reconnectTimeout = setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      isUnmounted = true;
      eventSource?.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (isNewTimerRef.current) clearTimeout(isNewTimerRef.current);
      if (drainTimerRef.current) clearTimeout(drainTimerRef.current);
      signalQueueRef.current = [];
    };
  }, [activeTab]);

  // Initial fetch based on active tab
  useEffect(() => {
    if (activeTab === 'whale') {
      fetchWhaleData();
    } else {
      fetchSignals();
    }
  }, [activeTab, fetchWhaleData, fetchSignals]);

  // Auto refresh countdown for whale trades
  useEffect(() => {
    if (!autoRefresh || activeTab !== 'whale') return;

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchWhaleData();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [autoRefresh, activeTab, fetchWhaleData]);

  // Format currency
  const formatCurrency = (value: number, decimals: number = 0) => {
    const absValue = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (absValue >= 1000000) {
      return `${sign}$${(absValue / 1000000).toFixed(2)}M`;
    }
    if (absValue >= 1000) {
      return `${sign}$${(absValue / 1000).toFixed(1)}K`;
    }
    if (absValue < 100) {
      return `${sign}$${absValue.toFixed(decimals || 2)}`;
    }
    return `${sign}$${absValue.toFixed(decimals)}`;
  };

  // Copy address
  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    setCopiedAddress(address);
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  // Shorten address
  const shortenAddress = (address: string) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  // ========== 钱包分析功能 ==========
  const handleAnalyzeWallet = (address: string) => {
    setAnalyzingAddress(address);
    setAnalyzeResult(null);
    setAnalyzeError(null);
    setAnalyzeProgress(null);
    setExpandedPositions(false);
    setShowAnalyzeModal(true);

    const eventSource = new EventSource(
      `${API_BASE}/api/sim-trade/wallet-analyze/analyze/${encodeURIComponent(address)}/stream`
    );

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setAnalyzeProgress({
          stage: data.stage,
          message: data.message,
          progress: data.progress || 0,
          records: data.records,
        });

        if (data.stage === 'complete') {
          eventSource.close();
          setAnalyzeResult(data.data);
          setAnalyzeProgress(null);
        } else if (data.stage === 'error') {
          eventSource.close();
          setAnalyzeError(data.message || '分析失败');
          setAnalyzeProgress(null);
        }
      } catch (e) {
        console.error('Parse SSE error:', e);
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
      setAnalyzeError(lang === 'zh' ? '连接失败，请重试' : 'Connection failed, please retry');
      setAnalyzeProgress(null);
    };
  };

  const closeAnalyzeModal = () => {
    setShowAnalyzeModal(false);
    setAnalyzingAddress(null);
    setAnalyzeResult(null);
    setAnalyzeError(null);
    setAnalyzeProgress(null);
  };

  const formatAnalyzeNumber = (num: number, prefix = '') => {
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

  const getCategoryName = (cat: string) => {
    const names: Record<string, Record<string, string>> = {
      zh: { 'Politics': '政治', 'Sports': '体育', 'Crypto': '加密货币', 'Economics': '经济', 'Tech': '科技', 'Other': '其他' },
      en: { 'Politics': 'Politics', 'Sports': 'Sports', 'Crypto': 'Crypto', 'Economics': 'Economics', 'Tech': 'Tech', 'Other': 'Other' }
    };
    return names[lang]?.[cat] || cat;
  };

  const analyzeTexts = {
    zh: {
      title: '钱包分析', analyzing: '分析中...', error: '分析失败',
      rank: '排名', trades: '交易次数', winRate: '胜率', pnl: '总盈亏', volume: '交易量',
      maxWinStreak: '最大连胜', maxLossStreak: '最大连败', currentStreak: '当前连续',
      winStreak: '连胜', lossStreak: '连败',
      avgProfit: '平均盈利', avgLoss: '平均亏损', avgPerTrade: '单笔均值',
      top5Profit: 'Top5盈利占比', top5Loss: 'Top5亏损占比',
      categoryDist: '交易类型分布', primaryCategory: '主要类型',
      currentPositions: '当前持仓', noPositions: '暂无持仓', shares: '份额',
      fetchingRecords: '已获取交易记录'
    },
    en: {
      title: 'Wallet Analysis', analyzing: 'Analyzing...', error: 'Analysis failed',
      rank: 'Rank', trades: 'Trades', winRate: 'Win Rate', pnl: 'Total PnL', volume: 'Volume',
      maxWinStreak: 'Max Win Streak', maxLossStreak: 'Max Loss Streak', currentStreak: 'Current Streak',
      winStreak: 'Win Streak', lossStreak: 'Loss Streak',
      avgProfit: 'Avg Profit', avgLoss: 'Avg Loss', avgPerTrade: 'Avg per Trade',
      top5Profit: 'Top5 Profit %', top5Loss: 'Top5 Loss %',
      categoryDist: 'Category Distribution', primaryCategory: 'Primary Category',
      currentPositions: 'Current Positions', noPositions: 'No positions', shares: 'shares',
      fetchingRecords: 'Fetched records'
    }
  };
  const atxt = analyzeTexts[lang] || analyzeTexts.en;

  // Get trader display name
  const getTraderDisplay = (trade: WhaleTrade) => {
    if (trade.trader_address) {
      return shortenAddress(trade.trader_address);
    }
    if (trade.platform === 'platform_c') {
      return lang === 'zh' ? '匿名用户' : 'Anonymous';
    }
    return '-';
  };

  // Get platform URL for market
  const getPlatformUrl = (trade: WhaleTrade) => {
    if (trade.platform === 'platform_a' && trade.market_slug) {
      return getPlatform AUrl(`/event/${trade.market_slug}`);
    }
    if (trade.platform === 'platform_c' && trade.market_slug) {
      return `https://platform_c.com/markets/${trade.market_slug}`;
    }
    return null;
  };

  // Get trader profile URL
  const getTraderProfileUrl = (trade: WhaleTrade) => {
    if (trade.platform === 'platform_a' && trade.trader_address) {
      return getPlatform AUrl(`/profile/${trade.trader_address}`);
    }
    return null;
  };

  // Get sentiment color
  const getSentimentColor = (sentiment: string) => {
    switch (sentiment) {
      case 'bullish':
        return 'text-emerald-400';
      case 'bearish':
        return 'text-rose-400';
      default:
        return 'text-amber-400';
    }
  };

  // Get sentiment icon
  const getSentimentIcon = (sentiment: string) => {
    switch (sentiment) {
      case 'bullish':
        return <TrendingUp className="w-5 h-5" />;
      case 'bearish':
        return <TrendingDown className="w-5 h-5" />;
      default:
        return <Activity className="w-5 h-5" />;
    }
  };

  // Get label border color
  const getLabelBorderColor = (label: LabelInfo): string => {
    const colorMap: Record<LabelType, string> = {
      high_win_rate: '#eab308',
      whale: '#3b82f6',
      insider: '#f97316',
      add_position: '#ef4444',
      diamond_hands: '#06b6d4',
      close_position: '#a855f7',
    };
    return colorMap[label.type] || '#6366f1';
  };

  // 后端标签翻译映射（key 用不带 emoji 的中文关键词做 includes 匹配）
  const tagTranslations: Record<string, string> = {
    '全胜': 'Undefeated',
    '超高胜率': 'Ultra High Win Rate',
    '高胜率': 'High Win Rate',
    '百万玩家': 'Million Dollar Trader',
    '大赢家': 'Big Winner',
    '实力玩家': 'Pro Trader',
    '精准狙击': 'Precision Sniper',
    '稳定盈利': 'Steady Profit',
    '高频玩家': 'High Frequency',
    '精选玩家': 'Featured Trader',
    '主玩政治': 'Politics Main',
    '政治玩家': 'Politics Expert',
    '加密专精': 'Crypto Main',
    '加密玩家': 'Crypto Expert',
    '体育专精': 'Sports Main',
    '体育玩家': 'Sports Expert',
    '经济专精': 'Economy Main',
    '经济玩家': 'Economy Expert',
    '科技专精': 'Tech Main',
    '科技玩家': 'Tech Expert',
    '杂食型': 'Generalist',
    '钻石手': 'Diamond Hands',
    '新手': 'Newcomer',
  };

  // Convert backend trader_tags to label style display
  const renderTraderTags = (tags: string[]) => {
    const getTagStyle = (tag: string) => {
      if (tag.includes('全胜') || tag.includes('超高胜率') || tag.includes('高胜率')) {
        return { color: 'text-yellow-400', bgColor: 'bg-yellow-500/20' };
      }
      if (tag.includes('百万') || tag.includes('大赢家') || tag.includes('实力玩家')) {
        return { color: 'text-emerald-400', bgColor: 'bg-emerald-500/20' };
      }
      if (tag.includes('精准狙击') || tag.includes('稳定盈利')) {
        return { color: 'text-blue-400', bgColor: 'bg-blue-500/20' };
      }
      if (tag.includes('高频') || tag.includes('精选')) {
        return { color: 'text-purple-400', bgColor: 'bg-purple-500/20' };
      }
      if (tag.includes('政治') || tag.includes('加密') || tag.includes('体育') || tag.includes('经济') || tag.includes('科技')) {
        return { color: 'text-orange-400', bgColor: 'bg-orange-500/20' };
      }
      return { color: 'text-gray-400', bgColor: 'bg-white/10' };
    };

    const translateTag = (tag: string) => {
      if (lang === 'en') {
        if (tagTranslations[tag]) return tagTranslations[tag];
        for (const [zhTag, enTag] of Object.entries(tagTranslations)) {
          if (tag.includes(zhTag)) return enTag;
        }
        return tag;
      }
      return tag;
    };

    return tags.map((tag, idx) => {
      const style = getTagStyle(tag);
      return (
        <span
          key={idx}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium ${style.color} ${style.bgColor}`}
        >
          {translateTag(tag)}
        </span>
      );
    });
  };

  // Render signal card
  const renderSignalCard = (signal: TradingSignal) => {
    const hasBackendTags = signal.trader_tags && signal.trader_tags.length > 0;
    const labels = hasBackendTags ? [] : classifySignal(signal);
    const primaryLabel = labels[0];

    const getAccentColor = () => {
      if (hasBackendTags && signal.trader_tags!.length > 0) {
        const firstTag = signal.trader_tags![0];
        if (firstTag.includes('全胜') || firstTag.includes('超高胜率') || firstTag.includes('高胜率')) return '#eab308';
        if (firstTag.includes('百万') || firstTag.includes('大赢家') || firstTag.includes('实力玩家')) return '#10b981';
        if (firstTag.includes('精准狙击') || firstTag.includes('稳定盈利')) return '#3b82f6';
        if (firstTag.includes('政治')) return '#f97316';
        if (firstTag.includes('加密')) return '#8b5cf6';
        if (firstTag.includes('体育')) return '#06b6d4';
        return '#6366f1';
      }
      return primaryLabel ? getLabelBorderColor(primaryLabel) : '#6366f1';
    };

    const isNewSignal = (signal as TradingSignal & { _isNew?: boolean })._isNew;

    return (
      <div
        key={signal.id}
        className={`rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-all duration-200 overflow-hidden relative ${isNewSignal ? 'signal-card-enter signal-card-shimmer' : ''}`}
      >
        {/* Top colored accent bar */}
        <div
          className="h-1"
          style={{ backgroundColor: getAccentColor() }}
        />

        <div className="p-4">
          {/* Header with signal type, labels and time */}
          <div className="flex items-start justify-between mb-3">
            <div className="flex flex-wrap gap-1.5">
              {signal.signal_type === 'new_position' && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-bold text-emerald-400 bg-emerald-500/20">
                  🟢 {lang === 'zh' ? '新开仓' : 'New'}
                </span>
              )}
              {signal.signal_type === 'add_position' && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-bold text-blue-400 bg-blue-500/20">
                  🔵 {lang === 'zh' ? '加仓' : 'Add'}
                </span>
              )}
              {signal.signal_type === 'reduce_position' && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-bold text-amber-400 bg-amber-500/20">
                  🟡 {lang === 'zh' ? '减仓' : 'Reduce'}
                </span>
              )}
              {signal.signal_type === 'close_position' && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-bold text-rose-400 bg-rose-500/20">
                  🔴 {lang === 'zh' ? '清仓' : 'Close'}
                </span>
              )}
              {/* Backend tags */}
              {hasBackendTags && renderTraderTags(signal.trader_tags!.slice(0, 2))}
              {/* Local classified labels */}
              {!hasBackendTags && labels.slice(0, 2).map((label, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium ${label.color} ${label.bgColor}`}
                >
                  {label.icon}
                  {lang === 'zh' ? label.label : label.label_en}
                </span>
              ))}
            </div>
            <span className="text-xs text-gray-500 whitespace-nowrap">
              {formatTimeAgo(signal.timestamp, lang as 'zh' | 'en')}
            </span>
          </div>

          {/* Market info */}
          <div className="mb-3">
            {signal.market_url ? (
              <a
                href={signal.market_url.includes('platform_a.com') ? getPlatform AUrl(signal.market_url) : signal.market_url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-white text-sm line-clamp-2 mb-1 hover:text-indigo-400 transition-colors block"
              >
                {signal.market_title}
              </a>
            ) : (
              <h4 className="font-medium text-white text-sm line-clamp-2 mb-1">
                {signal.market_title}
              </h4>
            )}
            <div className="flex items-center gap-2 text-xs">
              <span className={`font-semibold ${signal.outcome === 'Yes' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {signal.outcome}
              </span>
              <span className="text-gray-500">@</span>
              <span className="text-white font-mono">{(signal.avg_price * 100).toFixed(0)}¢</span>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2 text-xs mb-3">
            <div className="bg-white/5 rounded-lg p-2 text-center">
              <div className="text-gray-500 mb-0.5">{lang === 'zh' ? '金额' : 'Size'}</div>
              <div className="font-bold text-white">{formatCurrency(signal.size)}</div>
            </div>
            <div className="bg-white/5 rounded-lg p-2 text-center">
              <div className="text-gray-500 mb-0.5">{lang === 'zh' ? '胜率' : 'Win%'}</div>
              <div className="font-bold text-amber-400">{signal.trader_win_rate?.toFixed(0) || '-'}%</div>
            </div>
            <div className="bg-white/5 rounded-lg p-2 text-center">
              <div className="text-gray-500 mb-0.5">Alpha</div>
              <div className="font-bold text-indigo-400">{signal.alpha?.toFixed(0) || '-'}</div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              {signal.trader_address ? (
                <>
                  {signal.trader_name && signal.trader_name !== signal.trader_address?.slice(0, 10) && (
                    <span className="text-xs font-medium text-white/80">{signal.trader_name}</span>
                  )}
                  <span className="font-mono text-xs text-gray-400">
                    {shortenAddress(signal.trader_address)}
                  </span>
                  <button
                    onClick={() => copyAddress(signal.trader_address)}
                    className="p-1 text-gray-500 hover:text-indigo-400 rounded transition-colors"
                  >
                    {copiedAddress === signal.trader_address ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    onClick={() => handleAnalyzeWallet(signal.trader_address)}
                    className="px-2 py-1 text-xs font-medium text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded transition-colors flex items-center gap-1"
                  >
                    <Search className="w-3 h-3" />
                    {lang === 'zh' ? '分析' : 'Analyze'}
                  </button>
                </>
              ) : (
                <span className="text-xs text-gray-500 italic">
                  {lang === 'zh' ? '匿名' : 'Anonymous'}
                </span>
              )}
            </div>
            {signal.market_url && (
              <a
                href={signal.market_url.includes('platform_a.com') ? getPlatform AUrl(signal.market_url) : signal.market_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                {lang === 'zh' ? '查看' : 'View'}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]">
              <Wallet className="w-5 h-5" />
            </div>
            {t.smartMoney.title}
          </h1>
          <p className="text-gray-400 mt-1 text-sm">
            {t.smartMoney.subtitle}
          </p>
        </div>

        {/* Refresh Controls */}
        <div className="flex items-center gap-3">
          {lastUpdated && activeTab === 'whale' && (
            <span className="text-xs text-gray-500">
              {t.compare.lastUpdated}: {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          {activeTab === 'whale' && (
            <>
              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  autoRefresh
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-white/5 text-gray-400'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {autoRefresh ? `${countdown}s` : t.compare.paused}
              </button>
              <button
                onClick={fetchWhaleData}
                disabled={loading}
                className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </>
          )}
          {activeTab === 'signals' && (
            <button
              onClick={fetchSignals}
              disabled={signalsLoading}
              className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${signalsLoading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Tab Selector */}
      <div className="rounded-xl border border-white/10 bg-white/5 p-2">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('signals')}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-medium transition-all ${
              activeTab === 'signals'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                : 'bg-white/5 text-gray-400 hover:bg-white/10'
            }`}
          >
            <Radio className="w-4 h-4" />
            {lang === 'zh' ? '实时信号' : 'Live Signals'}
            {monitorStatus?.is_monitoring && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('whale')}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-medium transition-all ${
              activeTab === 'whale'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30'
                : 'bg-white/5 text-gray-400 hover:bg-white/10'
            }`}
          >
            <Eye className="w-4 h-4" />
            {lang === 'zh' ? '鲸鱼追踪' : 'Whale Tracker'}
          </button>
        </div>
      </div>

      {/* ========== Whale Tracker Tab ========== */}
      {activeTab === 'whale' && (
        <>
          {/* Platform Selector */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              {(['all', 'platform_a', 'platform_c'] as Platform[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPlatform(p)}
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all ${
                    platform === p
                      ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10'
                  }`}
                >
                  {p === 'all' && t.common.all}
                  {p === 'platform_a' && 'Platform A'}
                  {p === 'platform_c' && 'Platform C'}
                </button>
              ))}
            </div>
          </div>

          {/* Filters */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-4">
            {/* Threshold */}
            <div>
              <label className="text-sm font-medium text-gray-300 mb-2 block">
                {t.smartMoney.minAmount}
              </label>
              <div className="flex flex-wrap gap-2">
                {thresholdOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => setThreshold(option.value)}
                    className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                      threshold === option.value
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30'
                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div>
              <label className="text-sm font-medium text-gray-300 mb-2 block">
                {t.smartMoney.category}
              </label>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategory(cat)}
                    className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                      category === cat
                        ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/30'
                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                    }`}
                  >
                    {cat === 'All' ? t.common.all : cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Time Range */}
            <div>
              <label className="text-sm font-medium text-gray-300 mb-2 block">
                {t.smartMoney.timeRange}
              </label>
              <div className="flex flex-wrap gap-2">
                {timeRangeOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => setTimeRange(option.value)}
                    className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                      timeRange === option.value
                        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/30'
                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="text-gray-400 text-sm mb-1">
                {t.smartMoney.totalTrades}
              </div>
              <div className="text-2xl font-bold text-white">
                {stats?.total_count || 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="text-gray-400 text-sm mb-1">
                {t.smartMoney.totalVolume}
              </div>
              <div className="text-2xl font-bold text-emerald-400">
                {formatCurrency(stats?.total_volume || 0)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="text-gray-400 text-sm mb-1">
                {t.smartMoney.avgAmount}
              </div>
              <div className="text-2xl font-bold text-indigo-400">
                {formatCurrency(stats?.avg_amount || 0)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="text-gray-400 text-sm mb-1">
                {t.smartMoney.buyVsSell}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-emerald-400">{stats?.buy_count || 0}</span>
                <span className="text-gray-500">/</span>
                <span className="text-lg font-bold text-rose-400">{stats?.sell_count || 0}</span>
              </div>
            </div>
          </div>

          {/* Market Sentiment */}
          {sentiment && (
            <div className="rounded-xl border border-white/10 bg-white/5 p-6">
              <h3 className="text-lg font-semibold text-white mb-4">
                {t.smartMoney.marketSentiment}
              </h3>
              <div className="flex flex-col md:flex-row items-center gap-6">
                <div className={`flex items-center gap-3 ${getSentimentColor(sentiment.sentiment)}`}>
                  {getSentimentIcon(sentiment.sentiment)}
                  <span className="text-xl font-bold capitalize">
                    {sentiment.sentiment === 'bullish' && t.smartMoney.bullish}
                    {sentiment.sentiment === 'bearish' && t.smartMoney.bearish}
                    {sentiment.sentiment === 'neutral' && t.smartMoney.neutral}
                  </span>
                </div>
                <div className="flex-1 w-full md:w-auto">
                  <div className="h-4 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full flex">
                      <div
                        className="bg-emerald-500 transition-all"
                        style={{
                          width: `${(sentiment.buy_volume / (sentiment.buy_volume + sentiment.sell_volume)) * 100}%`,
                        }}
                      />
                      <div
                        className="bg-rose-500 transition-all"
                        style={{
                          width: `${(sentiment.sell_volume / (sentiment.buy_volume + sentiment.sell_volume)) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex justify-between mt-2 text-sm">
                    <span className="text-emerald-400">
                      {t.smartMoney.buy}: {formatCurrency(sentiment.buy_volume)}
                    </span>
                    <span className="text-rose-400">
                      {t.smartMoney.sell}: {formatCurrency(sentiment.sell_volume)}
                    </span>
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">
                    {sentiment.sentiment_score > 0 ? '+' : ''}{sentiment.sentiment_score.toFixed(1)}
                  </div>
                  <div className="text-xs text-gray-500">{t.smartMoney.sentimentScore}</div>
                </div>
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
              <p className="text-rose-400">{error}</p>
            </div>
          )}

          {/* Trades Table */}
          <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">
                {t.smartMoney.whaleHistory}
              </h3>
              <span className="text-sm text-gray-400">
                {trades.length} {t.smartMoney.trades}
              </span>
            </div>

            {loading && trades.length === 0 ? (
              <div className="p-12 text-center">
                <RefreshCw className="w-8 h-8 animate-spin text-indigo-400 mx-auto mb-4" />
                <p className="text-gray-400">{t.common.loading}</p>
              </div>
            ) : trades.length === 0 ? (
              <div className="p-12 text-center">
                <Wallet className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                <p className="text-gray-400">{t.smartMoney.noTrades}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        {t.smartMoney.time}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        {t.common.platform}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        {t.common.market}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        {t.smartMoney.direction}
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                        {t.smartMoney.amount}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        {t.smartMoney.trader}
                      </th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                        {t.smartMoney.action}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {trades.map((trade) => (
                      <tr
                        key={trade.id}
                        className="hover:bg-white/5 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm text-gray-400">
                          {trade.time_ago}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              trade.platform === 'platform_a'
                                ? 'bg-purple-500/20 text-purple-400'
                                : 'bg-blue-500/20 text-blue-400'
                            }`}
                          >
                            {trade.platform === 'platform_a' ? 'Platform A' : 'Platform C'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="max-w-xs">
                            {getPlatformUrl(trade) ? (
                              <a
                                href={getPlatformUrl(trade)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-medium text-white hover:text-indigo-400 transition-colors truncate block"
                              >
                                {trade.market}
                              </a>
                            ) : (
                              <p className="text-sm font-medium text-white truncate">
                                {trade.market}
                              </p>
                            )}
                            <p className="text-xs text-gray-500">{trade.outcome}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`flex items-center gap-1 text-sm font-medium ${
                              trade.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {trade.side === 'BUY' ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowDownRight className="w-4 h-4" />
                            )}
                            {trade.side === 'BUY' ? t.smartMoney.buy : t.smartMoney.sell}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm font-bold text-white">
                            {formatCurrency(trade.amount)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {trade.trader_address ? (
                              <>
                                {getTraderProfileUrl(trade) ? (
                                  <a
                                    href={getTraderProfileUrl(trade)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-sm text-indigo-400 hover:text-indigo-300 hover:underline"
                                  >
                                    {shortenAddress(trade.trader_address)}
                                  </a>
                                ) : (
                                  <span
                                    className="font-mono text-sm text-gray-300 cursor-pointer hover:text-indigo-400 select-all"
                                    onClick={() => copyAddress(trade.trader_address)}
                                    title={trade.trader_address}
                                  >
                                    {shortenAddress(trade.trader_address)}
                                  </span>
                                )}
                                <button
                                  onClick={() => copyAddress(trade.trader_address)}
                                  className="p-1.5 text-gray-500 hover:text-indigo-400 hover:bg-indigo-500/20 rounded transition-colors"
                                  title={lang === 'zh' ? '复制地址' : 'Copy address'}
                                >
                                  {copiedAddress === trade.trader_address ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  onClick={() => handleAnalyzeWallet(trade.trader_address)}
                                  className="ml-1 px-2 py-1 text-xs font-medium text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded-md transition-colors flex items-center gap-1"
                                  title={lang === 'zh' ? '分析钱包' : 'Analyze wallet'}
                                >
                                  <Search className="w-3 h-3" />
                                  {lang === 'zh' ? '分析' : 'Analyze'}
                                </button>
                                {getTraderProfileUrl(trade) && (
                                  <a
                                    href={getTraderProfileUrl(trade)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 text-gray-500 hover:text-indigo-400"
                                    title="View profile"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </>
                            ) : (
                              <span className="text-sm text-gray-500 italic">
                                {getTraderDisplay(trade)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {getPlatformUrl(trade) && (
                            <a
                              href={getPlatformUrl(trade)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/20 rounded-lg transition-colors"
                            >
                              {t.common.view}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ========== Signals Tab ========== */}
      {activeTab === 'signals' && (
        <>
          {/* Monitor Status */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-4 flex-wrap">
                {/* Status indicator */}
                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${
                  monitorStatus?.is_monitoring
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-white/10 text-gray-400'
                }`}>
                  {monitorStatus?.is_monitoring && (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                  )}
                  <Radio className="w-3.5 h-3.5" />
                  <span className="text-xs font-semibold">
                    {monitorStatus?.is_monitoring
                      ? (lang === 'zh' ? '监控中' : 'Monitoring')
                      : (lang === 'zh' ? '未启动' : 'Not Started')
                    }
                  </span>
                </div>
                {/* Stats */}
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex items-center gap-1.5 text-gray-400">
                    <Eye className="w-4 h-4" />
                    <span className="font-medium">{monitorStatus?.watched_count || 0}</span>
                    <span className="text-gray-500">{lang === 'zh' ? '人' : 'traders'}</span>
                  </div>
                  <div className="w-px h-4 bg-white/10"></div>
                  <div className="flex items-center gap-1.5 text-gray-400">
                    <Activity className="w-4 h-4" />
                    <span className="font-medium">{monitorStatus?.signals_count || 0}</span>
                    <span className="text-gray-500">{lang === 'zh' ? '信号' : 'signals'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Label Legend - Collapsible style */}
          <details className="rounded-xl border border-white/10 bg-white/5 overflow-hidden group">
            <summary className="flex items-center justify-between p-4 cursor-pointer hover:bg-white/5 transition-colors">
              <h4 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                {lang === 'zh' ? '标签自动分类规则' : 'Auto Label Rules'}
              </h4>
              <span className="text-xs text-gray-500">{lang === 'zh' ? '点击展开' : 'Click to expand'}</span>
            </summary>
            <div className="px-4 pb-4 border-t border-white/10 pt-3">
              {/* 胜率标签 */}
              <div className="mb-3">
                <h5 className="text-xs font-medium text-gray-500 mb-2">
                  {lang === 'zh' ? '胜率标签' : 'Win Rate Tags'}
                </h5>
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-yellow-500/20">
                    <span>🏆</span>
                    <div className="text-xs">
                      <div className="font-medium text-yellow-400">{lang === 'zh' ? '全胜' : 'Undefeated'}</div>
                      <div className="text-yellow-500/70">≥100%</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-500/20">
                    <span>👑</span>
                    <div className="text-xs">
                      <div className="font-medium text-amber-400">{lang === 'zh' ? '超高胜率' : 'Elite'}</div>
                      <div className="text-amber-500/70">≥90%</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-orange-500/20">
                    <span>⭐</span>
                    <div className="text-xs">
                      <div className="font-medium text-orange-400">{lang === 'zh' ? '高胜率' : 'High WR'}</div>
                      <div className="text-orange-500/70">≥75%</div>
                    </div>
                  </div>
                </div>
              </div>
              {/* 盈利标签 */}
              <div className="mb-3">
                <h5 className="text-xs font-medium text-gray-500 mb-2">
                  {lang === 'zh' ? '盈利标签' : 'Profit Tags'}
                </h5>
                <div className="grid grid-cols-4 gap-2">
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-green-500/20">
                    <span>💰</span>
                    <div className="text-xs">
                      <div className="font-medium text-green-400">{lang === 'zh' ? '百万玩家' : 'Millionaire'}</div>
                      <div className="text-green-500/70">≥$1M</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-500/20">
                    <span>💵</span>
                    <div className="text-xs">
                      <div className="font-medium text-emerald-400">{lang === 'zh' ? '大赢家' : 'Big Winner'}</div>
                      <div className="text-emerald-500/70">≥$500K</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-teal-500/20">
                    <span>💎</span>
                    <div className="text-xs">
                      <div className="font-medium text-teal-400">{lang === 'zh' ? '实力玩家' : 'Pro Player'}</div>
                      <div className="text-teal-500/70">≥$100K</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-cyan-500/20">
                    <span>💴</span>
                    <div className="text-xs">
                      <div className="font-medium text-cyan-400">{lang === 'zh' ? '盈利玩家' : 'Profitable'}</div>
                      <div className="text-cyan-500/70">≥$10K</div>
                    </div>
                  </div>
                </div>
              </div>
              {/* 活跃度 + 类别标签 */}
              <div>
                <h5 className="text-xs font-medium text-gray-500 mb-2">
                  {lang === 'zh' ? '活跃度 & 类别' : 'Activity & Category'}
                </h5>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-purple-500/20">
                    <span>⚡</span>
                    <span className="text-xs font-medium text-purple-400">{lang === 'zh' ? '高频' : 'Active'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-indigo-500/20">
                    <span>📊</span>
                    <span className="text-xs font-medium text-indigo-400">{lang === 'zh' ? '活跃' : 'Regular'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-blue-500/20">
                    <span>🔍</span>
                    <span className="text-xs font-medium text-blue-400">{lang === 'zh' ? '精选' : 'Selective'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-rose-500/20">
                    <span>🗳️</span>
                    <span className="text-xs font-medium text-rose-400">{lang === 'zh' ? '政治' : 'Politics'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-violet-500/20">
                    <span>🎰</span>
                    <span className="text-xs font-medium text-violet-400">{lang === 'zh' ? '加密' : 'Crypto'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-sky-500/20">
                    <span>⚽</span>
                    <span className="text-xs font-medium text-sky-400">{lang === 'zh' ? '体育' : 'Sports'}</span>
                  </div>
                </div>
              </div>
            </div>
          </details>

          {/* Error */}
          {signalsError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
              <p className="text-rose-400 text-sm">{signalsError}</p>
            </div>
          )}

          {/* Signals Grid */}
          {signalsLoading && signals.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-12 text-center">
              <RefreshCw className="w-8 h-8 animate-spin text-indigo-400 mx-auto mb-4" />
              <p className="text-gray-400">{t.common.loading}</p>
            </div>
          ) : signals.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-white/10 rounded-full flex items-center justify-center">
                <Radio className="w-8 h-8 text-gray-500" />
              </div>
              <p className="text-gray-300 font-medium">
                {lang === 'zh' ? '暂无监控信号' : 'No monitoring signals yet'}
              </p>
              <p className="text-xs text-gray-500 mt-2 max-w-xs mx-auto">
                {lang === 'zh'
                  ? '当监控的聪明钱账户发生交易时，信号会自动出现在这里'
                  : 'Signals will appear here when watched smart money accounts make trades'
                }
              </p>
            </div>
          ) : (
            <>
              {/* Tag Filter */}
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 mb-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm text-gray-400 mr-2">
                    {lang === 'zh' ? '标签筛选:' : 'Filter by tags:'}
                  </span>
                  <button
                    onClick={() => setSelectedTag(null)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                      !selectedTag
                        ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                  >
                    {lang === 'zh' ? '全部' : 'All'}
                  </button>
                  {tagList.map(tag => (
                    <button
                      key={tag}
                      onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        selectedTag === tag
                          ? 'bg-indigo-500 text-white ring-2 ring-offset-1 ring-offset-[#0A0A0F] ring-indigo-500 shadow-md'
                          : 'bg-white/10 text-gray-300 hover:bg-white/20'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                {selectedTag && (
                  <div className="mt-2 text-xs text-gray-500">
                    {lang === 'zh'
                      ? `已筛选 ${filteredSignals.length} 条信号（共 ${signals.length} 条）`
                      : `Filtered ${filteredSignals.length} signals (${signals.length} total)`
                    }
                  </div>
                )}
              </div>

              {/* Signal Count Info */}
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 mb-4">
                <span className="text-sm text-gray-400">
                  {lang === 'zh'
                    ? `共 ${filteredSignals.length} 条信号，显示最新 ${displaySignals.length} 条`
                    : `${filteredSignals.length} signals total, showing latest ${displaySignals.length}`
                  }
                </span>
              </div>

              {/* Signals Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {displaySignals.map(renderSignalCard)}
              </div>
            </>
          )}
        </>
      )}

      {/* ========== 钱包分析 Modal ========== */}
      {showAnalyzeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeAnalyzeModal} />
          <div className="relative bg-[#0A0A0F] border border-white/10 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-gradient-to-r from-indigo-500 to-purple-600 px-6 py-4 text-white rounded-t-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                    <Search className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg">{atxt.title}</h3>
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-white/70 font-mono">
                        {analyzingAddress ? `${analyzingAddress.slice(0, 8)}...${analyzingAddress.slice(-6)}` : ''}
                      </p>
                      {analyzingAddress && (
                        <button
                          onClick={() => copyAddress(analyzingAddress)}
                          className="p-1 hover:bg-white/20 rounded transition-colors"
                          title={lang === 'zh' ? '复制完整地址' : 'Copy full address'}
                        >
                          {copiedAddress === analyzingAddress ? (
                            <Check className="w-4 h-4 text-emerald-300" />
                          ) : (
                            <Copy className="w-4 h-4 text-white/70" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={closeAnalyzeModal}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {/* Tags */}
              {analyzeResult?.auto_tags && analyzeResult.auto_tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {analyzeResult.auto_tags.map((tag, i) => (
                    <span key={i} className="px-2 py-1 bg-white/20 rounded-full text-xs">
                      {lang === 'en' ? (() => {
                        for (const [zhKey, enVal] of Object.entries(tagTranslations)) {
                          if (tag.includes(zhKey)) return enVal;
                        }
                        return tag;
                      })() : tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Body */}
            <div className="p-6">
              {/* Loading Progress */}
              {analyzeProgress && (
                <div className="bg-white/5 rounded-lg p-4 mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-300">{analyzeProgress.message}</span>
                    <span className="text-sm text-indigo-400 font-bold">{analyzeProgress.progress}%</span>
                  </div>
                  <div className="w-full bg-white/10 rounded-full h-2.5">
                    <div
                      className="bg-indigo-600 h-2.5 rounded-full transition-all duration-300"
                      style={{ width: `${analyzeProgress.progress}%` }}
                    />
                  </div>
                  {analyzeProgress.records && analyzeProgress.records > 0 && (
                    <p className="text-xs text-gray-500 mt-2">
                      {atxt.fetchingRecords}: {analyzeProgress.records.toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {/* Error */}
              {analyzeError && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-4 mb-4 flex items-center gap-2 text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                  <span>{analyzeError}</span>
                </div>
              )}

              {/* Results */}
              {analyzeResult && (
                <>
                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                    {/* Rank */}
                    <div className="bg-white/5 rounded-lg p-3">
                      <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                        <Trophy className="w-3.5 h-3.5" />
                        {atxt.rank}
                      </div>
                      <div className="text-xl font-bold text-white">
                        #{analyzeResult.rank || '-'}
                      </div>
                    </div>

                    {/* Win Rate */}
                    <div className="bg-white/5 rounded-lg p-3">
                      <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                        <Target className="w-3.5 h-3.5" />
                        {atxt.winRate}
                      </div>
                      <div className="text-xl font-bold text-white">
                        {analyzeResult.win_rate.toFixed(1)}%
                      </div>
                      <div className="text-xs text-gray-500">
                        {analyzeResult.win_count}W / {analyzeResult.loss_count}L
                      </div>
                      <div className="mt-1 pt-1 border-t border-white/10 flex gap-2 text-[10px]">
                        <span className="text-emerald-400">{atxt.maxWinStreak}: {analyzeResult.max_win_streak || 0}</span>
                        <span className="text-rose-400">{atxt.maxLossStreak}: {analyzeResult.max_loss_streak || 0}</span>
                      </div>
                    </div>

                    {/* PnL */}
                    <div className="bg-white/5 rounded-lg p-3">
                      <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                        {analyzeResult.total_pnl >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        {atxt.pnl}
                      </div>
                      <div className={`text-xl font-bold ${analyzeResult.total_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatAnalyzeNumber(Math.abs(analyzeResult.total_pnl), analyzeResult.total_pnl >= 0 ? '+$' : '-$')}
                      </div>
                    </div>

                    {/* Volume */}
                    <div className="bg-white/5 rounded-lg p-3">
                      <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                        <BarChart3 className="w-3.5 h-3.5" />
                        {atxt.volume}
                      </div>
                      <div className="text-xl font-bold text-white">
                        {formatAnalyzeNumber(analyzeResult.volume, '$')}
                      </div>
                      <div className="text-xs text-gray-500">
                        {analyzeResult.total_trades} {atxt.trades}
                      </div>
                    </div>
                  </div>

                  {/* Detailed Stats */}
                  <div className="grid md:grid-cols-2 gap-4 mb-6">
                    {/* Left - PnL Analysis */}
                    <div>
                      <h4 className="font-medium text-gray-300 mb-2 flex items-center gap-2 text-sm">
                        <TrendingUp className="w-4 h-4" />
                        {lang === 'zh' ? '盈亏分析' : 'PnL Analysis'}
                      </h4>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between py-1.5 border-b border-white/10">
                          <span className="text-gray-500">{atxt.avgProfit}</span>
                          <span className="text-emerald-400 font-medium">+${analyzeResult.avg_profit_per_win.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-white/10">
                          <span className="text-gray-500">{atxt.avgLoss}</span>
                          <span className="text-rose-400 font-medium">-${Math.abs(analyzeResult.avg_loss_per_loss).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-white/10">
                          <span className="text-gray-500">{atxt.avgPerTrade}</span>
                          <span className={`font-medium ${analyzeResult.avg_pnl_per_trade >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {analyzeResult.avg_pnl_per_trade >= 0 ? '+' : ''}${analyzeResult.avg_pnl_per_trade.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-white/10">
                          <span className="text-gray-500">{atxt.top5Profit}</span>
                          <span className="font-medium text-gray-300">{analyzeResult.top5_profit_pct.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <span className="text-gray-500">{atxt.top5Loss}</span>
                          <span className="font-medium text-gray-300">{analyzeResult.top5_loss_pct.toFixed(1)}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Right - Category Distribution */}
                    <div>
                      <h4 className="font-medium text-gray-300 mb-2 flex items-center gap-2 text-sm">
                        <PieChart className="w-4 h-4" />
                        {atxt.categoryDist}
                      </h4>
                      <div className="space-y-2">
                        {Object.entries(analyzeResult.category_distribution)
                          .sort(([, a], [, b]) => b - a)
                          .slice(0, 5)
                          .map(([cat, pct]) => (
                            <div key={cat} className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${getCategoryColor(cat)}`}>
                                {getCategoryName(cat)}
                              </span>
                              <div className="flex-1 bg-white/10 rounded-full h-1.5">
                                <div className="bg-indigo-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="text-xs text-gray-400 w-10 text-right">{pct}%</span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* Current Positions */}
                  <div className="border-t border-white/10 pt-4">
                    <button
                      onClick={() => setExpandedPositions(!expandedPositions)}
                      className="flex items-center justify-between w-full text-left"
                    >
                      <h4 className="font-medium text-gray-300 flex items-center gap-2 text-sm">
                        <Briefcase className="w-4 h-4" />
                        {atxt.currentPositions}
                        {analyzeResult.current_positions?.length > 0 && (
                          <span className="bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full text-xs">
                            {analyzeResult.current_positions.length}
                          </span>
                        )}
                      </h4>
                      {expandedPositions ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
                    </button>

                    {expandedPositions && (
                      <div className="mt-3">
                        {analyzeResult.current_positions?.length > 0 ? (
                          <div className="space-y-2 max-h-60 overflow-y-auto">
                            {analyzeResult.current_positions.map((pos, i) => (
                              <a
                                key={i}
                                href={pos.marketLink ? (pos.marketLink.includes('platform_a.com') ? getPlatform AUrl(pos.marketLink) : pos.marketLink) : '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`flex items-center justify-between p-2.5 bg-white/5 rounded-lg hover:bg-white/10 transition-colors ${pos.marketLink ? 'cursor-pointer' : ''}`}
                                onClick={(e) => !pos.marketLink && e.preventDefault()}
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-xs text-white truncate">{pos.title}</p>
                                  <p className="text-[10px] text-gray-500 mt-0.5">
                                    <span className={pos.outcome === 'Yes' ? 'text-emerald-400' : 'text-rose-400'}>{pos.outcome}</span>
                                    {' • '}{pos.size?.toFixed(0)} {atxt.shares} @ ${pos.avgPrice?.toFixed(3)}
                                  </p>
                                </div>
                                <div className="text-right ml-3">
                                  <p className={`font-bold text-xs ${(pos.cashPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {(pos.cashPnl || 0) >= 0 ? '+' : ''}${(pos.cashPnl || 0).toFixed(2)}
                                  </p>
                                  <p className={`text-[10px] ${(pos.percentPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {(pos.percentPnl || 0) >= 0 ? '+' : ''}{(pos.percentPnl || 0).toFixed(2)}%
                                  </p>
                                </div>
                              </a>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-6 text-gray-500">
                            <Briefcase className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            <p className="text-sm">{atxt.noPositions}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Loading state without progress */}
              {!analyzeProgress && !analyzeResult && !analyzeError && (
                <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mb-3" />
                  <p className="text-gray-400">{atxt.analyzing}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
