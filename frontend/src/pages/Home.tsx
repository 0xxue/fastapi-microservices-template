import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams, Link, useLocation, Outlet } from 'react-router-dom';
import { AnimatePresence, motion, useMotionTemplate, useMotionValue } from 'framer-motion';
import { Search, ArrowUpDown, X, Loader2, Menu, Globe, Wallet, Activity, BarChart3, ChevronRight, Flame, Layers, Timer, Sparkles, TrendingUp, Users, Trophy, Zap, Rocket, Fish, ChevronDown, User, LogIn, LogOut, HelpCircle } from 'lucide-react';
import { marketApi, simTradeApi, watchlistApi } from '../api';
import type { Market, HierarchicalTagsResponse } from '../api';
import MarketCard from '../components/MarketCard';
import Platform CSeriesCard from '../components/Platform CSeriesCard';
import WatchlistPanel from '../components/WatchlistPanel';
import BannerSlider from '../components/BannerSlider';
import SimTradeLoginModal from '../components/SimTradeLoginModal';
import { useLanguage } from '../i18n';
import { useAppKit, useAppKitAccount, useAppKitProvider } from '@reown/appkit/react';
import type { Provider } from '@reown/appkit-adapter-ethers';
import { BrowserProvider } from 'ethers';
import { cn } from '../lib/utils';

// ============ 缓存相关 ============
const MARKETS_CACHE_KEY = 'home_markets_cache';
const SCROLL_POSITION_KEY = 'home_scroll_position';
const FILTERS_CACHE_KEY = 'home_filters_cache';

const getCachedMarkets = () => {
  try {
    const cached = sessionStorage.getItem(MARKETS_CACHE_KEY);
    if (cached) return JSON.parse(cached);
  } catch (e) { console.error('Failed to parse cached markets:', e); }
  return null;
};

const getCachedFilters = () => {
  try {
    const cached = sessionStorage.getItem(FILTERS_CACHE_KEY);
    if (cached) return JSON.parse(cached);
  } catch (e) { console.error('Failed to parse cached filters:', e); }
  return null;
};

// ============ 背景组件 ============
const PremiumBackground = () => (
  <div className="fixed inset-0 z-0 bg-[#050508] overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-b from-[#0f172a] via-[#050508] to-[#020617] opacity-80" />
    <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] bg-indigo-600/20 blur-[120px] rounded-full mix-blend-screen animate-blob" />
    <div className="absolute top-[20%] right-[-10%] w-[40vw] h-[40vw] bg-purple-600/20 blur-[120px] rounded-full mix-blend-screen animate-blob animation-delay-2000" />
    <div className="absolute bottom-[-10%] left-[20%] w-[45vw] h-[45vw] bg-emerald-600/10 blur-[100px] rounded-full mix-blend-screen animate-blob animation-delay-4000" />
    <div className="absolute inset-0 opacity-20">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:50px_50px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]" style={{ transform: 'perspective(1000px) rotateX(60deg) translateY(-100px) scale(1.5)' }} />
    </div>
    <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150 mix-blend-overlay" />
    <style>{`
      @keyframes blob { 0% { transform: translate(0px, 0px) scale(1); } 33% { transform: translate(30px, -50px) scale(1.1); } 66% { transform: translate(-20px, 20px) scale(0.9); } 100% { transform: translate(0px, 0px) scale(1); } }
      .animate-blob { animation: blob 10s infinite; }
      .animation-delay-2000 { animation-delay: 2s; }
      .animation-delay-4000 { animation-delay: 4s; }
    `}</style>
  </div>
);

// ============ SpotlightCard 组件 ============
function SpotlightCard({ children, className = "", onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  function handleMouseMove({ currentTarget, clientX, clientY }: React.MouseEvent) {
    const { left, top } = currentTarget.getBoundingClientRect();
    mouseX.set(clientX - left);
    mouseY.set(clientY - top);
  }
  return (
    <div onClick={onClick} className={`relative border border-white/10 bg-[#0A0A0F]/60 backdrop-blur-md overflow-hidden group ${className}`} onMouseMove={handleMouseMove}>
      <motion.div className="pointer-events-none absolute -inset-px opacity-0 transition duration-300 group-hover:opacity-100" style={{ background: useMotionTemplate`radial-gradient(600px circle at ${mouseX}px ${mouseY}px, rgba(99, 102, 241, 0.15), transparent 80%)` }} />
      <div className="relative h-full">{children}</div>
    </div>
  );
}

// ============ 搜索框组件 (呼吸光环 + 打字机效果) ============
const SEARCH_PHRASES_ZH = ['搜索市场...', '搜索 Bitcoin...', '搜索 Trump...', '搜索体育赛事...'];
const SEARCH_PHRASES_EN = ['Search markets...', 'Search Bitcoin...', 'Search Trump...', 'Search sports...'];

function SearchBoxWithTypewriter({
  value,
  onChange,
  onSearch,
  onClear,
  language
}: {
  value: string;
  onChange: (v: string) => void;
  onSearch: (e: React.FormEvent) => void;
  onClear: () => void;
  language: string;
}) {
  const [placeholder, setPlaceholder] = useState(language === 'zh' ? SEARCH_PHRASES_ZH[0] : SEARCH_PHRASES_EN[0]);
  const phrases = language === 'zh' ? SEARCH_PHRASES_ZH : SEARCH_PHRASES_EN;

  useEffect(() => {
    if (value) return;

    let phraseIndex = 0;
    let charIndex = phrases[0].length;
    let isDeleting = true;
    let timeoutId: ReturnType<typeof setTimeout>;

    const type = () => {
      const currentPhrase = phrases[phraseIndex];

      if (isDeleting) {
        charIndex--;
        setPlaceholder(currentPhrase.substring(0, charIndex));
      } else {
        charIndex++;
        setPlaceholder(currentPhrase.substring(0, charIndex));
      }

      let typeSpeed = isDeleting ? 40 : 80;

      if (!isDeleting && charIndex === currentPhrase.length) {
        typeSpeed = 2000;
        isDeleting = true;
      } else if (isDeleting && charIndex === 0) {
        isDeleting = false;
        phraseIndex = (phraseIndex + 1) % phrases.length;
        typeSpeed = 300;
      }

      timeoutId = setTimeout(type, typeSpeed);
    };

    timeoutId = setTimeout(type, 1000);
    return () => clearTimeout(timeoutId);
  }, [language, value]);

  return (
    <form onSubmit={onSearch} className="relative">
      {/* 呼吸光环搜索框 */}
      <div className="flex items-center bg-[#1a1a2e] rounded-full pl-6 pr-1.5 py-1.5 border-2 border-indigo-500 animate-pulse-glow">
        <input
          type="text"
          placeholder={placeholder}
          className="flex-1 bg-transparent outline-none text-white text-base placeholder-gray-400 min-w-0 py-2"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {/* 清除按钮 */}
        <button
          type="button"
          onClick={onClear}
          className={`w-7 h-7 rounded-full bg-white/10 flex items-center justify-center mr-2 transition-all duration-200 ${
            value ? 'opacity-100 scale-100' : 'opacity-0 scale-75 pointer-events-none'
          }`}
        >
          <X className="w-4 h-4 text-gray-400" />
        </button>
        {/* 搜索按钮 */}
        <button
          type="submit"
          className="h-11 px-5 md:px-6 bg-indigo-600 hover:bg-indigo-500 rounded-full text-white font-semibold text-sm flex items-center gap-2 transition-all hover:scale-105 flex-shrink-0"
        >
          <Search className="w-4 h-4" />
          <span className="hidden sm:inline">{language === 'zh' ? '搜索' : 'Search'}</span>
        </button>
      </div>
      {/* 呼吸动画样式 */}
      <style>{`
        @keyframes pulse-glow {
          0% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.5); }
          70% { box-shadow: 0 0 0 12px rgba(99, 102, 241, 0); }
          100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0); }
        }
        .animate-pulse-glow {
          animation: pulse-glow 2.5s infinite;
        }
      `}</style>
    </form>
  );
}

// ============ 导航配置 ============
const NAV_GROUPS = [
  {
    id: 'marketData',
    labelZh: '市场数据',
    labelEn: 'Market Data',
    items: [
      { icon: Layers, labelZh: '聚合市场', labelEn: 'Markets', href: '/markets', hot: true },
      { icon: BarChart3, labelZh: '赔率对比', labelEn: 'Odds Compare', href: '/odds-compare' },
      { icon: Sparkles, labelZh: '最新市场', labelEn: 'Latest', href: '/latest-markets' },
      { icon: Timer, labelZh: '即将结束', labelEn: 'Last Chance', href: '/last-chance' },
    ],
  },
  {
    id: 'smartMoney',
    labelZh: '聪明钱',
    labelEn: 'Smart Money',
    items: [
      { icon: Wallet, labelZh: '聪明钱', labelEn: 'Smart Money', href: '/smart-money', hot: true },
      { icon: Activity, labelZh: '市场雷达', labelEn: 'Radar', href: '/market-radar' },
      { icon: TrendingUp, labelZh: '套利机会', labelEn: 'Arbitrage', href: '/arbitrage', new: true },
      { icon: Users, labelZh: '模拟交易', labelEn: 'Sim Trade', href: '/sim-trade' },
      { icon: TrendingUp, labelZh: '模拟跟单', labelEn: 'Follow', href: '/manual-positions', new: true },
      { icon: Search, labelZh: '钱包分析', labelEn: 'Wallet', href: '/wallet-analyze' },
    ],
  },
  {
    id: 'sports',
    labelZh: '体育电竞',
    labelEn: 'Sports',
    items: [
      { icon: Trophy, labelZh: 'NBA', labelEn: 'NBA', href: '/nba' },
      { icon: Trophy, labelZh: '英超', labelEn: 'EPL', href: '/epl' },
      { icon: Zap, labelZh: 'CS2', labelEn: 'CS2', href: '/cs2', new: true },
      { icon: Zap, labelZh: 'LoL', labelEn: 'LoL', href: '/lol', new: true },
    ],
  },
  {
    id: 'platforms',
    labelZh: '平台专区',
    labelEn: 'Platforms',
    items: [
      { icon: Zap, labelZh: 'Platform D', labelEn: 'Platform D', href: '/platform_d' },
      { icon: Rocket, labelZh: 'Platform B新盘', labelEn: 'Platform B New', href: '/platform_b-launch' },
      { icon: Fish, labelZh: 'Platform B大户', labelEn: 'Platform B Whale', href: '/platform_b-whale' },
    ],
  },
];

// ============ 主组件 ============
export default function Home() {
  const { t, language, setLanguage } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['marketData', 'smartMoney', 'sports']));
  const location = useLocation();

  // 用户登录状态
  const [isLoggedIn, setIsLoggedIn] = useState(simTradeApi.isLoggedIn());
  const [userNickname, setUserNickname] = useState(simTradeApi.getSavedNickname() || '');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // 钱包连接状态 (AppKit)
  const { open: openWalletModal } = useAppKit();
  const { address: walletAddress, isConnected: isWalletConnected } = useAppKitAccount();
  const { walletProvider } = useAppKitProvider<Provider>('eip155');
  const [walletSignLoading, setWalletSignLoading] = useState(false);

  // Watchlist state
  const [watchlistSet, setWatchlistSet] = useState<Set<string>>(new Set());

  const checkLoginStatus = useCallback(async () => {
    if (simTradeApi.isLoggedIn()) {
      try {
        const res = await simTradeApi.getMe();
        setIsLoggedIn(true);
        setUserNickname(res.user.nickname);
      } catch {
        simTradeApi.logout();
        setIsLoggedIn(false);
        setUserNickname('');
      }
    } else {
      setIsLoggedIn(false);
      setUserNickname('');
    }
  }, []);

  useEffect(() => {
    checkLoginStatus();
  }, [checkLoginStatus, location.pathname]);

  useEffect(() => {
    const handleLoginChange = () => checkLoginStatus();
    window.addEventListener('simTradeLoginChanged', handleLoginChange);
    return () => window.removeEventListener('simTradeLoginChanged', handleLoginChange);
  }, [checkLoginStatus]);

  // 钱包签名登录
  const handleWalletSignLogin = useCallback(async () => {
    if (!walletAddress || !walletProvider || walletSignLoading) return;

    setWalletSignLoading(true);
    try {
      // 1. 获取签名消息
      const nonceData = await simTradeApi.getWalletNonce(walletAddress);

      // 2. 请求用户签名
      const provider = new BrowserProvider(walletProvider);
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(nonceData.message);

      // 3. 提交签名登录
      await simTradeApi.walletLogin(walletAddress, nonceData.message, signature);

      // 4. 刷新登录状态
      checkLoginStatus();
      window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
    } catch (err: any) {
      console.error('[WalletLogin] Error:', err);
    } finally {
      setWalletSignLoading(false);
    }
  }, [walletAddress, walletProvider, walletSignLoading, checkLoginStatus]);

  const handleLogout = () => {
    simTradeApi.logout();
    setIsLoggedIn(false);
    setUserNickname('');
    setShowUserMenu(false);
  };

  // 点击外部关闭用户菜单
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    if (showUserMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showUserMenu]);

  // 钱包签名登录已移至 Sidebar 组件处理，这里不再需要
  // 注意：移除了钱包断开自动登出逻辑，因为 AppKit 初始化时间不确定
  // 会导致页面刷新时误判为钱包断开而登出用户
  // 用户的 token 仍然有效，即使钱包断开也可以继续使用

  // Load watchlist for favorited state
  const loadWatchlist = useCallback(async () => {
    if (!simTradeApi.isLoggedIn()) {
      setWatchlistSet(new Set<string>());
      return;
    }
    try {
      const res = await watchlistApi.list();
      if (res.watchlist) {
        const set = new Set<string>(res.watchlist.map((w: { platform: string; market_slug: string }) => `${w.platform}:${w.market_slug}`));
        setWatchlistSet(set);
      }
    } catch (err) {
      console.error('Failed to load watchlist:', err);
    }
  }, []);

  useEffect(() => {
    loadWatchlist();
  }, [loadWatchlist]);

  // Listen for watchlist changes
  useEffect(() => {
    const handleWatchlistChange = () => loadWatchlist();
    window.addEventListener('watchlistChanged', handleWatchlistChange);
    window.addEventListener('simTradeLoginChanged', handleWatchlistChange);
    return () => {
      window.removeEventListener('watchlistChanged', handleWatchlistChange);
      window.removeEventListener('simTradeLoginChanged', handleWatchlistChange);
    };
  }, [loadWatchlist]);

  const handleFavoriteChange = (market: Market, slug: string, isFavorited: boolean) => {
    setWatchlistSet(prev => {
      const next = new Set(prev);
      const key = `${market.platform}:${slug}`;
      if (isFavorited) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  };

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const isActive = (href: string) => location.pathname === href || location.pathname.startsWith(href + '/');

  const SORT_OPTIONS = [
    { value: 'volume24hr', label: t.markets.sort24hVolume },
    { value: 'liquidity', label: t.markets.sortLiquidity },
    { value: 'volume', label: t.markets.sortTotalVolume },
    { value: 'startDate', label: t.markets.sortNewest },
    { value: 'endDate', label: t.markets.sortEndingSoon },
  ];

  // 初始值
  const initialValues = useMemo(() => {
    const urlPlatform = searchParams.get('platform');
    const urlTopTag = searchParams.get('topTag');
    const urlSubTag = searchParams.get('subTag');
    const urlQuery = searchParams.get('q');
    const urlSort = searchParams.get('sort');
    if (urlPlatform || urlTopTag || urlSubTag || urlQuery || urlSort) {
      return { platform: urlPlatform || '', topTag: urlTopTag || '', subTag: urlSubTag || '', query: urlQuery || '', sort: urlSort || 'volume' };
    }
    const cachedFilters = getCachedFilters();
    if (cachedFilters) return cachedFilters;
    return { platform: '', topTag: '', subTag: '', query: '', sort: 'volume' };
  }, []);

  const cachedData = useMemo(() => getCachedMarkets(), []);

  const [markets, setMarkets] = useState<Market[]>(cachedData?.markets || []);
  const [hierarchicalTags, setHierarchicalTags] = useState<HierarchicalTagsResponse | null>(null);
  const [platforms, setPlatforms] = useState<Array<{ value: string; label: string }>>([{ value: '', label: 'All' }]);
  const [selectedPlatform, setSelectedPlatform] = useState<string>(initialValues.platform);
  const [selectedTopTag, setSelectedTopTag] = useState<string>(initialValues.topTag);
  const [selectedSubTag, setSelectedSubTag] = useState<string>(initialValues.subTag);
  const [searchQuery, setSearchQuery] = useState<string>(initialValues.query);
  const [searchInput, setSearchInput] = useState<string>(initialValues.query);
  const [sortBy, setSortBy] = useState<string>(initialValues.sort);
  const [loading, setLoading] = useState(cachedData?.markets?.length > 0 ? false : true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(cachedData?.hasMore ?? true);
  const [offset, setOffset] = useState(cachedData?.offset || 0);
  const [isRestoringState, setIsRestoringState] = useState(cachedData?.markets?.length > 0);

  const selectedTag = selectedSubTag || selectedTopTag;
  const LIMIT = 20;

  const observer = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
    if (loading || loadingMore) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) loadMore();
    });
    if (node) observer.current.observe(node);
  }, [loading, loadingMore, hasMore]);

  // Fetch platforms
  useEffect(() => {
    const fetchPlatforms = async () => {
      try {
        const result = await marketApi.getPlatforms();
        const platformOptions = [{ value: '', label: 'All' }, ...result.data.map((p: any) => ({ value: p.id, label: p.name }))];
        setPlatforms(platformOptions);
      } catch (err) { console.error('Failed to fetch platforms:', err); }
    };
    fetchPlatforms();
  }, []);

  // Fetch tags
  useEffect(() => {
    const fetchHierarchicalTags = async () => {
      try {
        const result = await marketApi.getHierarchicalTags();
        setHierarchicalTags(result.data);
      } catch (err) { console.error('Failed to fetch hierarchical tags:', err); }
    };
    fetchHierarchicalTags();
  }, []);

  // Update URL params
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedPlatform) params.set('platform', selectedPlatform);
    if (selectedTopTag) params.set('topTag', selectedTopTag);
    if (selectedSubTag) params.set('subTag', selectedSubTag);
    if (searchQuery) params.set('q', searchQuery);
    if (sortBy !== 'volume') params.set('sort', sortBy);
    setSearchParams(params, { replace: true });
  }, [selectedPlatform, selectedTopTag, selectedSubTag, searchQuery, sortBy]);

  // Cache filters
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_CACHE_KEY, JSON.stringify({ platform: selectedPlatform, topTag: selectedTopTag, subTag: selectedSubTag, query: searchQuery, sort: sortBy }));
    } catch (e) { console.error('Failed to cache filters:', e); }
  }, [selectedPlatform, selectedTopTag, selectedSubTag, searchQuery, sortBy]);

  // Cache markets
  useEffect(() => {
    if (markets.length > 0) {
      try {
        sessionStorage.setItem(MARKETS_CACHE_KEY, JSON.stringify({ markets, hasMore, offset, timestamp: Date.now() }));
      } catch (e) { console.error('Failed to cache markets:', e); }
    }
  }, [markets, hasMore, offset]);

  // Restore scroll
  useEffect(() => {
    if (isRestoringState) {
      const savedPosition = sessionStorage.getItem(SCROLL_POSITION_KEY);
      if (savedPosition) {
        setTimeout(() => { window.scrollTo(0, parseInt(savedPosition, 10)); sessionStorage.removeItem(SCROLL_POSITION_KEY); }, 100);
      }
      setIsRestoringState(false);
    }
  }, [isRestoringState]);

  // Save scroll
  useEffect(() => {
    const handleBeforeUnload = () => { sessionStorage.setItem(SCROLL_POSITION_KEY, window.scrollY.toString()); };
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('a[href^="/market/"]')) sessionStorage.setItem(SCROLL_POSITION_KEY, window.scrollY.toString());
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleClick);
    return () => { window.removeEventListener('beforeunload', handleBeforeUnload); document.removeEventListener('click', handleClick); };
  }, []);

  const isInitialMount = useRef(true);

  // Fetch markets
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      if (markets.length > 0) return;
    }
    let cancelled = false;
    const fetchMarkets = async () => {
      setLoading(true);
      setError(null);
      setOffset(0);
      setMarkets([]);
      try {
        const result = await marketApi.getMarkets({ platform: selectedPlatform || undefined, search: searchQuery || undefined, tag_slug: selectedTag || undefined, limit: LIMIT, offset: 0, order_by: sortBy, lang: language === 'zh' ? 'zh' : undefined });
        if (!cancelled) { setMarkets(result.data); setHasMore(result.has_more); setOffset(LIMIT); }
      } catch (err) {
        if (!cancelled) { setError(t.markets.loadFailed); console.error('Failed to fetch markets:', err); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchMarkets();
    return () => { cancelled = true; };
  }, [selectedPlatform, searchQuery, selectedTag, sortBy, language]);

  const handleSearch = (e: React.FormEvent) => { e.preventDefault(); setSearchQuery(searchInput); };

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const result = await marketApi.getMarkets({ platform: selectedPlatform || undefined, search: searchQuery || undefined, tag_slug: selectedTag || undefined, limit: LIMIT, offset: offset, order_by: sortBy, lang: language === 'zh' ? 'zh' : undefined });
      setMarkets((prev: Market[]) => {
        const existingIds = new Set(prev.map(m => m.id));
        const newMarkets = result.data.filter(m => !existingIds.has(m.id));
        return [...prev, ...newMarkets];
      });
      setHasMore(result.has_more);
      setOffset((prev: number) => prev + LIMIT);
    } catch (err) { console.error('Failed to load more markets:', err); }
    finally { setLoadingMore(false); }
  };

  const toggleLanguage = () => setLanguage(language === 'zh' ? 'en' : 'zh');

  // 平台配置
  const PLATFORM_CONFIG: Record<string, { label: string; color: string; activeColor: string; activeBg: string }> = {
    '': { label: language === 'zh' ? '全部' : 'All', color: 'text-gray-400', activeColor: 'text-white', activeBg: 'bg-white' },
    platform_a: { label: 'Platform A', color: 'text-purple-400', activeColor: 'text-white', activeBg: 'bg-purple-500' },
    platform_b: { label: 'Platform B', color: 'text-blue-400', activeColor: 'text-white', activeBg: 'bg-blue-500' },
    platform_c: { label: 'Platform C', color: 'text-emerald-400', activeColor: 'text-white', activeBg: 'bg-emerald-500' },
    platform_d: { label: 'Platform D', color: 'text-orange-400', activeColor: 'text-white', activeBg: 'bg-orange-500' },
    platform_e: { label: 'Platform E', color: 'text-orange-300', activeColor: 'text-white', activeBg: 'bg-orange-600' },
  };

  return (
    <div className="min-h-screen text-white font-sans selection:bg-indigo-500/30">
      <PremiumBackground />

      {/* 顶部 Header */}
      <header className="fixed top-0 inset-x-0 z-40 h-16 border-b border-white/10 bg-[#050508]/70 backdrop-blur-xl flex items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-2 cursor-pointer group">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] group-hover:shadow-[0_0_25px_rgba(99,102,241,0.8)] transition-shadow">P</div>
            <span className="font-mono font-bold tracking-wider text-lg hidden md:block">POLY520</span>
          </Link>
        </div>

        <div className="flex items-center gap-4">
          {/* 钱包连接按钮 - 独立显示 */}
          {!isLoggedIn && (
            isWalletConnected ? (
              <button
                onClick={handleWalletSignLogin}
                disabled={walletSignLoading}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all",
                  walletSignLoading
                    ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 animate-pulse"
                    : "bg-emerald-600 text-white hover:bg-emerald-500"
                )}
              >
                {walletSignLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wallet className="w-3.5 h-3.5" />
                )}
                <span>{walletSignLoading ? '...' : (language === 'zh' ? '签名登录' : 'Sign Login')}</span>
              </button>
            ) : (
              <button
                onClick={() => openWalletModal()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-600 text-white hover:bg-purple-500 transition-all text-xs font-medium"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{language === 'zh' ? '连接钱包' : 'Connect'}</span>
              </button>
            )
          )}
          {/* 登录按钮 */}
          {isLoggedIn ? (
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 transition-all text-xs font-medium"
              >
                <User className="w-3.5 h-3.5" />
                <span>{userNickname || (language === 'zh' ? '已登录' : 'Logged in')}</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showUserMenu ? 'rotate-180' : ''}`} />
              </button>
              {showUserMenu && (
                <div className="absolute right-0 top-full mt-2 w-40 bg-[#0f0f14] border border-white/10 rounded-lg shadow-xl py-1 z-50">
                  <Link
                    to="/manual-positions"
                    onClick={() => setShowUserMenu(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-white/5 transition-colors"
                  >
                    <Activity className="w-4 h-4" />
                    {language === 'zh' ? '模拟交易' : 'Sim Trade'}
                  </Link>
                  <Link
                    to="/sim-trade"
                    onClick={() => setShowUserMenu(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300 hover:bg-white/5 transition-colors"
                  >
                    <BarChart3 className="w-4 h-4" />
                    {language === 'zh' ? '手动交易' : 'Manual Trade'}
                  </Link>
                  <div className="border-t border-white/10 my-1" />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-white/5 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    {language === 'zh' ? '退出登录' : 'Logout'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => setShowLoginModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600 text-white border border-indigo-600 hover:bg-indigo-500 transition-all text-xs font-medium"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{language === 'zh' ? '登录' : 'Login'}</span>
            </button>
          )}
          <button onClick={toggleLanguage} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-xs text-gray-400">
            <Globe className="w-3.5 h-3.5" />
            <span>{language === 'zh' ? 'EN' : '中文'}</span>
          </button>
          {/* 模拟交易按钮 - 仅桌面端显示 */}
          <Link to="/manual-positions" className="hidden sm:block px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-full text-xs font-medium transition-all">
            {language === 'zh' ? '模拟交易' : 'Sim Trade'}
          </Link>
          <button className="lg:hidden text-white" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
            {isMobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      {/* 主内容区 - 三栏布局 */}
      <main className="pt-24 pb-12 px-4 md:px-6 max-w-[1920px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 relative z-10">
        {/* 左侧导航 */}
        <aside className={`lg:block lg:col-span-2 ${isMobileMenuOpen ? 'block fixed inset-0 z-50 bg-[#050508] p-6 pt-20 overflow-y-auto' : 'hidden'}`}>
          <div className="lg:sticky lg:top-24 lg:h-[calc(100vh-8rem)] lg:overflow-y-auto custom-scrollbar h-full">
          {/* 分组导航 */}
          <SpotlightCard className="rounded-xl p-3 bg-black/20">
            {NAV_GROUPS.map((group) => {
              const isExpanded = expandedGroups.has(group.id);
              const hasActiveItem = group.items.some(item => isActive(item.href));
              return (
                <div key={group.id} className="mb-1">
                  <button
                    onClick={() => toggleGroup(group.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2.5 text-xs uppercase tracking-wider font-bold rounded-lg transition-colors ${hasActiveItem ? 'text-indigo-400' : 'text-gray-500 hover:text-gray-300'}`}
                  >
                    <span className="flex-1 text-left">{language === 'zh' ? group.labelZh : group.labelEn}</span>
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  {isExpanded && (
                    <div className="space-y-1 mt-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        return (
                          <Link
                            key={item.href}
                            to={item.href}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center gap-3 ${active ? 'bg-indigo-600/20 text-white border border-indigo-500/30' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
                          >
                            <Icon className={`w-4 h-4 ${active ? 'text-indigo-400' : ''}`} />
                            <span className="truncate">{language === 'zh' ? item.labelZh : item.labelEn}</span>
                            {item.hot && <span className="ml-auto flex items-center text-[10px] text-amber-400 font-bold"><Flame className="w-3 h-3" /></span>}
                            {item.new && <span className="ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">NEW</span>}
                            {(item as any).soon && <span className="ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-500/20 text-gray-400 border border-gray-500/30">SOON</span>}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {/* 排行榜 */}
            <Link
              to="/leaderboard"
              onClick={() => setIsMobileMenuOpen(false)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center gap-3 mt-2 border-t border-white/5 pt-3 ${isActive('/leaderboard') ? 'bg-indigo-600/20 text-white border border-indigo-500/30' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
            >
              <Trophy className={`w-4 h-4 ${isActive('/leaderboard') ? 'text-indigo-400' : ''}`} />
              <span>{language === 'zh' ? '排行榜' : 'Leaderboard'}</span>
            </Link>
            {/* FAQ */}
            <Link
              to="/faq"
              onClick={() => setIsMobileMenuOpen(false)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center gap-3 ${isActive('/faq') ? 'bg-indigo-600/20 text-white border border-indigo-500/30' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
            >
              <HelpCircle className={`w-4 h-4 ${isActive('/faq') ? 'text-indigo-400' : ''}`} />
              <span>{language === 'zh' ? '常见问题' : 'FAQ'}</span>
              <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-r from-pink-500 to-orange-500 text-white animate-pulse shadow-lg shadow-pink-500/30">NEW</span>
            </Link>
          </SpotlightCard>

          {/* 用户登录组件 */}
          <div className="p-4 rounded-xl border border-white/10 bg-white/5">
            {isLoggedIn ? (
              <>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shadow-[0_0_15px_rgba(99,102,241,0.4)]">
                    {userNickname.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{userNickname}</p>
                    <p className="text-[10px] text-gray-500">{language === 'zh' ? '模拟交易中' : 'Trading'}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link to="/sim-trade" onClick={() => setIsMobileMenuOpen(false)} className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-all text-center shadow-[0_0_10px_rgba(99,102,241,0.3)]">
                    {language === 'zh' ? '交易中心' : 'Dashboard'}
                  </Link>
                  <button onClick={handleLogout} className="py-2 px-3 bg-white/10 hover:bg-white/20 text-gray-400 hover:text-white rounded-lg transition-colors" title={language === 'zh' ? '退出登录' : 'Logout'}>
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
                    <User className="w-4 h-4 text-gray-500" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-white">{language === 'zh' ? '模拟交易' : 'Sim Trade'}</p>
                    <p className="text-[10px] text-gray-500">{language === 'zh' ? '登录开始交易' : 'Login to trade'}</p>
                  </div>
                </div>
                <Link to="/sim-trade" onClick={() => setIsMobileMenuOpen(false)} className="w-full py-2 px-4 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-2 shadow-[0_0_10px_rgba(99,102,241,0.3)]">
                  <LogIn className="w-3.5 h-3.5" />
                  {language === 'zh' ? '登录 / 注册' : 'Login'}
                </Link>
              </>
            )}
          </div>
          </div>
        </aside>

        {/* 中间主内容 */}
        <section className="lg:col-span-7 space-y-6 min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
          {location.pathname === '/markets' ? (
            <div className="space-y-6">
              {/* Banner Slider */}
              <BannerSlider />

              {/* 搜索框 - Mac风格 */}
              <SearchBoxWithTypewriter
                value={searchInput}
                onChange={setSearchInput}
                onSearch={handleSearch}
                onClear={() => { setSearchInput(''); setSearchQuery(''); }}
                language={language}
              />

              {/* 平台筛选 */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
                  {platforms.map(plat => {
                    const config = PLATFORM_CONFIG[plat.value] || PLATFORM_CONFIG[''];
                    const isActive = selectedPlatform === plat.value;
                    return (
                      <button
                        key={plat.value}
                        onClick={() => {
                          setSelectedPlatform(plat.value);
                          setSelectedTopTag('');
                          setSelectedSubTag('');
                        }}
                        className={`px-5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all ${
                          isActive
                            ? `${config.activeBg} ${plat.value === '' ? 'text-black' : config.activeColor} border-transparent shadow-[0_0_15px_rgba(255,255,255,0.3)]`
                            : `bg-transparent ${config.color} border-white/10 hover:border-white/30 hover:text-white`
                        }`}
                      >
                        {config.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs text-gray-500 font-mono hidden md:flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> {markets.length} {language === 'zh' ? '个市场' : 'Markets'}
                </div>
              </div>

              {/* 分类标签筛选 */}
              {hierarchicalTags && (
                <div className="flex items-center gap-2 overflow-x-auto pb-3 custom-scrollbar">
                  <button
                    onClick={() => { setSelectedTopTag(''); setSelectedSubTag(''); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                      !selectedTopTag ? 'bg-indigo-600 text-white' : 'bg-white/5 text-gray-400 hover:bg-white/10'
                    }`}
                  >
                    {language === 'zh' ? '全部分类' : 'All Tags'}
                  </button>
                  {/* Platform A tags */}
                  {(selectedPlatform === '' || selectedPlatform === 'platform_a') && hierarchicalTags.platform_a?.top_level?.map((tag) => (
                    <button
                      key={`poly-${tag.slug}`}
                      onClick={() => {
                        setSelectedTopTag(selectedTopTag === tag.slug ? '' : tag.slug);
                        setSelectedSubTag('');
                        if (selectedPlatform === '') setSelectedPlatform('platform_a');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        selectedTopTag === tag.slug ? 'bg-purple-500 text-white' : 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                  {/* Platform B tags */}
                  {(selectedPlatform === '' || selectedPlatform === 'platform_b') && hierarchicalTags.platform_b?.top_level?.map((tag) => (
                    <button
                      key={`platform_b-${tag.slug}`}
                      onClick={() => {
                        setSelectedTopTag(selectedTopTag === tag.slug ? '' : tag.slug);
                        setSelectedSubTag('');
                        if (selectedPlatform === '') setSelectedPlatform('platform_b');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        selectedTopTag === tag.slug ? 'bg-blue-500 text-white' : 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                  {/* Platform C tags */}
                  {(selectedPlatform === '' || selectedPlatform === 'platform_c') && hierarchicalTags.platform_c?.top_level?.map((tag) => (
                    <button
                      key={`platform_c-${tag.slug}`}
                      onClick={() => {
                        setSelectedTopTag(selectedTopTag === tag.slug ? '' : tag.slug);
                        setSelectedSubTag('');
                        if (selectedPlatform === '') setSelectedPlatform('platform_c');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        selectedTopTag === tag.slug ? 'bg-emerald-500 text-white' : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                  {/* Platform E tags */}
                  {(selectedPlatform === '' || selectedPlatform === 'platform_e') && hierarchicalTags.platform_e?.top_level?.map((tag) => (
                    <button
                      key={`platform_e-${tag.slug}`}
                      onClick={() => {
                        setSelectedTopTag(selectedTopTag === tag.slug ? '' : tag.slug);
                        setSelectedSubTag('');
                        if (selectedPlatform === '') setSelectedPlatform('platform_e');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        selectedTopTag === tag.slug ? 'bg-orange-500 text-white' : 'bg-orange-500/20 text-orange-400 hover:bg-orange-500/30'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                </div>
              )}

              {/* 排序 */}
              <div className="flex items-center gap-2 overflow-x-auto pb-3 custom-scrollbar">
                <span className="text-xs text-gray-500 flex-shrink-0 flex items-center gap-1">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  {t.markets.sortLabel}:
                </span>
                <div className="flex gap-1.5">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${sortBy === opt.value ? 'bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.4)]' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'}`}
                      onClick={() => setSortBy(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 加载状态 */}
              {loading && (
                <div className="flex flex-col items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
                  <p className="mt-4 text-gray-400">{t.markets.loadingMarkets}</p>
                </div>
              )}

              {/* 错误状态 */}
              {error && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 flex items-center gap-3">
                  <X className="w-5 h-5 text-rose-400" />
                  <p className="text-rose-400">{error}</p>
                </div>
              )}

              {/* 市场卡片网格 */}
              {!loading && !error && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {markets.map((market) => {
                      if (market.platform === 'platform_c' && (market as any).type === 'series') {
                        return <Platform CSeriesCard key={market.id} series={market as any} />;
                      }
                      const marketSlug = market.slug || market.id;
                      const isFav = watchlistSet.has(`${market.platform}:${marketSlug}`);
                      return (
                        <MarketCard
                          key={market.id}
                          market={market}
                          isFavorited={isFav}
                          onFavoriteChange={(slug, fav) => handleFavoriteChange(market, slug, fav)}
                        />
                      );
                    })}
                  </div>

                  {markets.length === 0 && (
                    <div className="text-center py-16">
                      <div className="w-16 h-16 mx-auto bg-white/5 rounded-full flex items-center justify-center mb-4">
                        <Search className="w-8 h-8 text-gray-500" />
                      </div>
                      <p className="text-gray-400 font-medium">{t.markets.noMarkets}</p>
                    </div>
                  )}

                  {/* 加载更多 */}
                  {hasMore && (
                    <div ref={loadMoreRef} className="flex justify-center py-8">
                      {loadingMore ? (
                        <div className="flex items-center gap-2 text-gray-400">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-sm">{t.common.loading}</span>
                        </div>
                      ) : (
                        <button onClick={loadMore} className="px-8 py-3 text-xs font-bold text-gray-300 border border-white/10 rounded-full hover:bg-white/5 transition-colors hover:border-white/30">
                          {language === 'zh' ? '加载更多' : 'Load More'}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <Outlet />
          )}
            </motion.div>
          </AnimatePresence>
        </section>

        {/* 右侧 Watchlist Panel */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-24 h-[calc(100vh-8rem)]">
            <WatchlistPanel />
          </div>
        </aside>
      </main>

      {/* 登录弹窗 */}
      {showLoginModal && (
        <SimTradeLoginModal
          onComplete={() => {
            setShowLoginModal(false);
            checkLoginStatus();
            window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
          }}
          onClose={() => setShowLoginModal(false)}
        />
      )}
    </div>
  );
}
