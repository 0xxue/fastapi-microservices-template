import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Layers,
  Trophy,
  Zap,
  Wallet,
  Bell,
  TrendingUp,
  Menu,
  X,
  Globe,
  Activity,
  Timer,
  BarChart3,
  Sparkles,
  Rocket,
  Fish,
  Users,
  ChevronDown,
  ChevronRight,
  Search,
  User,
  LogIn,
  LogOut,
  Flame,
  Loader2,
  KeyRound,
  HelpCircle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../i18n';
import { simTradeApi } from '../../api';
import { useAppKit, useAppKitAccount, useAppKitProvider } from '@reown/appkit/react';
import type { Provider } from '@reown/appkit-adapter-ethers';
import { BrowserProvider } from 'ethers';

interface NavItem {
  icon: React.ReactNode;
  labelKey: 'home' | 'aggregatedMarkets' | 'leaderboard' | 'platform_d' | 'smartMoney' | 'priceAlert' | 'marketRadar' | 'nba' | 'epl' | 'lastChance' | 'oddsCompare' | 'latestMarkets' | 'platform_bLaunch' | 'platform_bWhale' | 'simTrade' | 'manualPositions' | 'walletAnalyze' | 'cs2' | 'lol' | 'arbitrage' | 'faq';
  href: string;
  tag?: {
    textKey: 'hot' | 'new' | 'soon';
    type: 'hot' | 'new' | 'soon';
  };
}

interface NavGroup {
  id: string;
  labelKey: 'groupMarketData' | 'groupSmartMoney' | 'groupSports' | 'groupPlatforms';
  icon: React.ReactNode;
  items: NavItem[];
}

// Grouped navigation items
const navGroups: NavGroup[] = [
  {
    id: 'marketData',
    labelKey: 'groupMarketData',
    icon: <BarChart3 className="w-4 h-4" />,
    items: [
      {
        icon: <Layers className="w-5 h-5" />,
        labelKey: 'aggregatedMarkets',
        href: '/markets',
        tag: { textKey: 'hot', type: 'hot' },
      },
      {
        icon: <BarChart3 className="w-5 h-5" />,
        labelKey: 'oddsCompare',
        href: '/odds-compare',
      },
      {
        icon: <Sparkles className="w-5 h-5" />,
        labelKey: 'latestMarkets',
        href: '/latest-markets',
      },
      {
        icon: <Timer className="w-5 h-5" />,
        labelKey: 'lastChance',
        href: '/last-chance',
      },
    ],
  },
  {
    id: 'smartMoney',
    labelKey: 'groupSmartMoney',
    icon: <Wallet className="w-4 h-4" />,
    items: [
      {
        icon: <Wallet className="w-5 h-5" />,
        labelKey: 'smartMoney',
        href: '/smart-money',
        tag: { textKey: 'hot', type: 'hot' },
      },
      {
        icon: <Activity className="w-5 h-5" />,
        labelKey: 'marketRadar',
        href: '/market-radar',
      },
      {
        icon: <TrendingUp className="w-5 h-5" />,
        labelKey: 'arbitrage',
        href: '/arbitrage',
        tag: { textKey: 'new', type: 'new' },
      },
      {
        icon: <Users className="w-5 h-5" />,
        labelKey: 'simTrade',
        href: '/sim-trade',
      },
      {
        icon: <TrendingUp className="w-5 h-5" />,
        labelKey: 'manualPositions',
        href: '/manual-positions',
        tag: { textKey: 'new', type: 'new' },
      },
      {
        icon: <Search className="w-5 h-5" />,
        labelKey: 'walletAnalyze',
        href: '/wallet-analyze',
      },
    ],
  },
  {
    id: 'sports',
    labelKey: 'groupSports',
    icon: <Trophy className="w-4 h-4" />,
    items: [
      {
        icon: <Trophy className="w-5 h-5" />,
        labelKey: 'nba',
        href: '/nba',
      },
      {
        icon: <Trophy className="w-5 h-5" />,
        labelKey: 'epl',
        href: '/epl',
      },
      {
        icon: <Zap className="w-5 h-5" />,
        labelKey: 'cs2',
        href: '/cs2',
        tag: { textKey: 'new', type: 'new' },
      },
      {
        icon: <Zap className="w-5 h-5" />,
        labelKey: 'lol',
        href: '/lol',
        tag: { textKey: 'new', type: 'new' },
      },
    ],
  },
  {
    id: 'platforms',
    labelKey: 'groupPlatforms',
    icon: <Globe className="w-4 h-4" />,
    items: [
      {
        icon: <Zap className="w-5 h-5" />,
        labelKey: 'platform_d',
        href: '/platform_d',
      },
      {
        icon: <Rocket className="w-5 h-5" />,
        labelKey: 'platform_bLaunch',
        href: '/platform_b-launch',
      },
      {
        icon: <Fish className="w-5 h-5" />,
        labelKey: 'platform_bWhale',
        href: '/platform_b-whale',
      },
    ],
  },
];

// Standalone items (not in groups)
const standaloneItems: NavItem[] = [
  {
    icon: <Trophy className="w-5 h-5" />,
    labelKey: 'leaderboard',
    href: '/leaderboard',
  },
  {
    icon: <HelpCircle className="w-5 h-5" />,
    labelKey: 'faq',
    href: '/faq',
    tag: { textKey: 'new', type: 'new' },
  },
];

const toolNavItems: NavItem[] = [
  {
    icon: <Bell className="w-5 h-5" />,
    labelKey: 'priceAlert',
    href: '/alerts',
    tag: { textKey: 'soon', type: 'soon' },
  },
];

const platformIcons = [
  { letter: 'P', color: 'bg-purple-500/20 text-purple-400 border-purple-500/30', name: 'Platform A' },
  { letter: 'O', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30', name: 'Platform B' },
  { letter: 'K', color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', name: 'Platform C' },
  { letter: 'L', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30', name: 'Platform D' },
];

export default function Sidebar() {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['marketData', 'smartMoney']));
  const { language, setLanguage, t } = useLanguage();

  // Sim trade login state
  const [isLoggedIn, setIsLoggedIn] = useState(simTradeApi.isLoggedIn());
  const [userNickname, setUserNickname] = useState(simTradeApi.getSavedNickname() || '');

  // Wallet connection state (AppKit)
  const { open: openWalletModal } = useAppKit();
  const { address: walletAddress, isConnected: isWalletConnected } = useAppKitAccount();
  const { walletProvider } = useAppKitProvider<Provider>('eip155');
  const [walletLoginLoading, setWalletLoginLoading] = useState(false);

  // Check login status and fetch user info
  const checkLoginStatus = useCallback(async () => {
    if (simTradeApi.isLoggedIn()) {
      try {
        const res = await simTradeApi.getMe();
        setIsLoggedIn(true);
        setUserNickname(res.user.nickname);
      } catch {
        // Token invalid, logout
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

  // Listen for login state changes
  useEffect(() => {
    const handleLoginChange = () => {
      checkLoginStatus();
    };
    window.addEventListener('simTradeLoginChanged', handleLoginChange);
    return () => {
      window.removeEventListener('simTradeLoginChanged', handleLoginChange);
    };
  }, [checkLoginStatus]);

  const handleLogout = () => {
    simTradeApi.logout();
    setIsLoggedIn(false);
    setUserNickname('');
  };

  // 钱包签名登录
  const signAndLogin = useCallback(async (address: string) => {
    if (!walletProvider || walletLoginLoading) return;

    setWalletLoginLoading(true);

    try {
      // 1. 获取签名消息
      const nonceData = await simTradeApi.getWalletNonce(address);

      // 2. 请求用户签名
      const provider = new BrowserProvider(walletProvider);
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(nonceData.message);

      // 3. 提交签名登录
      await simTradeApi.walletLogin(address, nonceData.message, signature);

      // 4. 刷新登录状态
      checkLoginStatus();
      window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
    } catch (err: any) {
      console.error('[WalletLogin] Error:', err);
    } finally {
      setWalletLoginLoading(false);
    }
  }, [walletProvider, walletLoginLoading, checkLoginStatus]);

  // 注意：移除了钱包断开自动登出逻辑，因为 AppKit 初始化时间不确定
  // 会导致页面刷新时误判为钱包断开而登出用户
  // 用户的 token 仍然有效，即使钱包断开也可以继续使用

  // Toggle group expansion
  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  // Close sidebar when route changes (mobile)
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  // Close sidebar when clicking outside (mobile)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isActive = (href: string) => {
    if (href === '/') return location.pathname === '/';
    return location.pathname.startsWith(href);
  };

  const toggleLanguage = () => {
    setLanguage(language === 'zh' ? 'en' : 'zh');
  };

  // 渲染标签
  const renderTag = (tag: NavItem['tag']) => {
    if (!tag) return null;

    if (tag.type === 'hot') {
      return (
        <span className="flex items-center text-[10px] text-amber-400 font-bold ml-auto">
          <Flame className="w-3 h-3 mr-0.5" />
          {t.tags[tag.textKey]}
        </span>
      );
    }
    if (tag.type === 'new') {
      return (
        <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
          {t.tags[tag.textKey]}
        </span>
      );
    }
    if (tag.type === 'soon') {
      return (
        <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-500/20 text-gray-400 border border-gray-500/30">
          {t.tags[tag.textKey]}
        </span>
      );
    }
    return null;
  };

  const renderNavItem = (item: NavItem) => (
    <Link
      key={item.href}
      to={item.href}
      className={cn(
        'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-xl transition-all group',
        isActive(item.href)
          ? 'bg-indigo-600/20 text-white border border-indigo-500/30 shadow-[0_0_15px_rgba(99,102,241,0.15)]'
          : 'text-gray-400 hover:text-white hover:bg-white/5'
      )}
      onClick={() => setIsOpen(false)}
    >
      <span className={cn(
        'transition-colors',
        isActive(item.href) ? 'text-indigo-400' : 'group-hover:text-indigo-400'
      )}>
        {item.icon}
      </span>
      <span className="text-sm font-medium">{t.nav[item.labelKey]}</span>
      {renderTag(item.tag)}
    </Link>
  );

  return (
    <>
      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-[#0A0A0F]/95 backdrop-blur-xl border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.5)]">
              <TrendingUp className="w-4 h-4" />
            </div>
            <span className="font-bold text-white">POLY520</span>
          </Link>
          <div className="flex items-center gap-2">
            {/* 钱包按钮 - Mobile */}
            {isLoggedIn ? (
              <button
                onClick={() => openWalletModal()}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 text-xs font-medium"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span className="max-w-[60px] truncate">{userNickname}</span>
              </button>
            ) : isWalletConnected && walletAddress ? (
              <button
                onClick={() => signAndLogin(walletAddress)}
                disabled={walletLoginLoading}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-xs font-medium",
                  walletLoginLoading
                    ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 animate-pulse"
                    : "bg-emerald-600 text-white"
                )}
              >
                {walletLoginLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>{walletLoginLoading ? '...' : (language === 'zh' ? '签名' : 'Sign')}</span>
              </button>
            ) : (
              <button
                onClick={() => openWalletModal()}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white flex items-center gap-1 text-xs font-medium"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{language === 'zh' ? '连接' : 'Connect'}</span>
              </button>
            )}
            {/* Language Switch - Mobile */}
            <button
              onClick={toggleLanguage}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-1"
              aria-label="Toggle language"
            >
              <Globe className="w-4 h-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-400">{language === 'zh' ? 'EN' : '中文'}</span>
            </button>
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors text-white"
              aria-label="Toggle menu"
            >
              {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 flex flex-col bg-[#0A0A0F]/95 backdrop-blur-xl border-r border-white/10 transition-transform duration-300',
          // Desktop: always visible
          'lg:translate-x-0 lg:w-64 lg:min-h-screen',
          // Mobile: slide in/out
          'w-72 h-full',
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo - hidden on mobile (shown in header instead) */}
        <div className="p-5 border-b border-white/10 hidden lg:block">
          <div className="flex items-center justify-between mb-4">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-[0_0_20px_rgba(99,102,241,0.5)]">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-bold text-lg text-white">POLY520</h1>
                <p className="text-[10px] text-gray-500 uppercase tracking-wider">
                  {language === 'zh' ? '预测市场聚合' : 'Prediction Hub'}
                </p>
              </div>
            </Link>
          </div>
          {/* 钱包按钮 - Desktop */}
          {isLoggedIn ? (
            // 已登录：显示用户信息
            <button
              onClick={() => openWalletModal()}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 transition-all flex items-center justify-center gap-2 font-medium text-sm"
            >
              <Wallet className="w-4 h-4" />
              {userNickname || (language === 'zh' ? '已登录' : 'Logged in')}
            </button>
          ) : isWalletConnected && walletAddress ? (
            // 钱包已连接但未登录：显示签名登录按钮
            <button
              onClick={() => signAndLogin(walletAddress)}
              disabled={walletLoginLoading}
              className={cn(
                "w-full py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 font-medium text-sm",
                walletLoginLoading
                  ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 animate-pulse"
                  : "bg-emerald-600 text-white hover:bg-emerald-500"
              )}
            >
              {walletLoginLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              {walletLoginLoading
                ? (language === 'zh' ? '签名中...' : 'Signing...')
                : (language === 'zh' ? '签名登录' : 'Sign to Login')}
            </button>
          ) : (
            // 未连接钱包：显示连接钱包按钮
            <button
              onClick={() => openWalletModal()}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 transition-all flex items-center justify-center gap-2 font-medium text-sm"
            >
              <Wallet className="w-4 h-4" />
              {language === 'zh' ? '连接钱包' : 'Connect Wallet'}
            </button>
          )}
        </div>

        {/* Mobile: add top padding for header */}
        <div className="lg:hidden h-14" />

        {/* Navigation */}
        <nav className="flex-1 py-3 space-y-1 overflow-y-auto custom-scrollbar">
          {/* 首页入口已移除，直接显示聚合市场 */}

          {/* Grouped Navigation */}
          {navGroups.map((group) => {
            const isExpanded = expandedGroups.has(group.id);
            const hasActiveItem = group.items.some((item) => isActive(item.href));

            return (
              <div key={group.id} className="pt-2">
                <button
                  onClick={() => toggleGroup(group.id)}
                  className={cn(
                    'w-full flex items-center gap-2 px-4 py-2 text-[10px] uppercase tracking-wider font-bold rounded-lg transition-colors mx-2',
                    hasActiveItem ? 'text-indigo-400' : 'text-gray-600 hover:text-gray-400'
                  )}
                  style={{ width: 'calc(100% - 16px)' }}
                >
                  {group.icon}
                  <span className="flex-1 text-left">{t.nav[group.labelKey]}</span>
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>

                {isExpanded && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map(renderNavItem)}
                  </div>
                )}
              </div>
            );
          })}

          {/* Standalone items */}
          <div className="pt-3 border-t border-white/5 mt-3 mx-2">
            {standaloneItems.map(renderNavItem)}
          </div>

          {/* Tools section */}
          <div className="pt-3 pb-2 mx-2">
            <p className="px-4 text-[10px] text-gray-600 uppercase tracking-wider font-bold">
              {t.nav.tools}
            </p>
          </div>

          {toolNavItems.map(renderNavItem)}
        </nav>

        {/* User Section - Desktop */}
        <div className="p-4 border-t border-white/10 hidden lg:block">
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            {isLoggedIn ? (
              <>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold shadow-[0_0_15px_rgba(99,102,241,0.4)]">
                    {userNickname.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-white">{userNickname}</p>
                    <p className="text-[10px] text-gray-500">
                      {language === 'zh' ? '模拟交易中' : 'Trading Active'}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    to="/sim-trade"
                    className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-all text-center shadow-[0_0_15px_rgba(99,102,241,0.3)] hover:shadow-[0_0_20px_rgba(99,102,241,0.5)]"
                  >
                    {language === 'zh' ? '交易中心' : 'Dashboard'}
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="py-2 px-3 bg-white/10 hover:bg-white/20 text-gray-400 hover:text-white rounded-lg transition-colors"
                    title={language === 'zh' ? '退出登录' : 'Logout'}
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
                    <User className="w-5 h-5 text-gray-500" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-white">
                      {language === 'zh' ? '模拟交易' : 'Sim Trade'}
                    </p>
                    <p className="text-[10px] text-gray-500">
                      {language === 'zh' ? '登录开始交易' : 'Login to trade'}
                    </p>
                  </div>
                </div>
                <Link
                  to="/sim-trade"
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(99,102,241,0.3)] hover:shadow-[0_0_20px_rgba(99,102,241,0.5)]"
                >
                  <LogIn className="w-4 h-4" />
                  {language === 'zh' ? '登录 / 注册' : 'Login / Register'}
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Language Switch - Desktop */}
        <div className="p-4 border-t border-white/10 hidden lg:block">
          <button
            onClick={toggleLanguage}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all"
          >
            <Globe className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-medium text-gray-400 hover:text-white">
              {language === 'zh' ? 'English' : '中文'}
            </span>
          </button>
        </div>

        {/* Bottom platforms */}
        <div className="p-4 border-t border-white/10">
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <p className="text-[10px] text-gray-500 mb-3 uppercase tracking-wider">{t.nav.supportedPlatforms}</p>
            <div className="flex gap-2">
              {platformIcons.map((platform) => (
                <div
                  key={platform.letter}
                  className={cn(
                    'w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm cursor-pointer transition-all hover:scale-110 border',
                    platform.color
                  )}
                  title={platform.name}
                >
                  {platform.letter}
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
