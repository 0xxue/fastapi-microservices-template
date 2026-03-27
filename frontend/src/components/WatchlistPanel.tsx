import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Star, Bell, X, Trash2, ExternalLink, AlertCircle, Newspaper, MessageSquare } from 'lucide-react';
import { watchlistApi, simTradeApi } from '../api';
import { useLanguage } from '../i18n';
import PriceAlertModal from './PriceAlertModal';
import NewsFeed from './NewsFeed';
import TwitterFeed from './TwitterFeed';

type WatchlistItem = {
  id: number;
  platform: string;
  market_slug: string;
  market_title: string;
  created_at: string;
  yes_price?: number;
  no_price?: number;
  price_change?: number;
};

type PriceAlert = {
  id: number;
  platform: string;
  market_slug: string;
  market_title: string;
  outcome: string;
  condition: 'above' | 'below';
  target_price: number;
  current_price?: number;
  status: 'monitoring' | 'triggered' | 'expired' | 'active';
  triggered_at?: string;
  created_at: string;
};

type TabType = 'news' | 'sentiment' | 'watchlist' | 'alerts';

type TabDef = { key: TabType; icon: typeof Star; labelZh: string; labelEn: string };

const DEFAULT_TABS: TabDef[] = [
  { key: 'news', icon: Newspaper, labelZh: '新闻', labelEn: 'News' },
  { key: 'sentiment', icon: MessageSquare, labelZh: '舆情', labelEn: 'X' },
  { key: 'watchlist', icon: Star, labelZh: '自选', labelEn: 'Watch' },
  { key: 'alerts', icon: Bell, labelZh: '提醒', labelEn: 'Alerts' },
];

const TAB_ORDER_KEY = 'watchlistPanel_tabOrder';

function loadTabOrder(): TabDef[] {
  try {
    const saved = localStorage.getItem(TAB_ORDER_KEY);
    if (saved) {
      const keys: TabType[] = JSON.parse(saved);
      const map = Object.fromEntries(DEFAULT_TABS.map(t => [t.key, t]));
      const ordered = keys.filter(k => map[k]).map(k => map[k]);
      // Append any missing tabs
      DEFAULT_TABS.forEach(t => { if (!ordered.find(o => o.key === t.key)) ordered.push(t); });
      return ordered;
    }
  } catch {}
  return DEFAULT_TABS;
}

export default function WatchlistPanel() {
  const { t, language } = useLanguage();
  const [tabs, setTabs] = useState<TabDef[]>(loadTabOrder);
  const [activeTab, setActiveTab] = useState<TabType>(() => loadTabOrder()[0]?.key || 'news');
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [selectedMarket, setSelectedMarket] = useState<WatchlistItem | null>(null);
  const [hoveredItem, setHoveredItem] = useState<number | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(simTradeApi.isLoggedIn());
  const tabsRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });
  const dragTabRef = useRef<TabType | null>(null);
  const [dragOverTab, setDragOverTab] = useState<TabType | null>(null);

  // Tab 下划线动画
  useEffect(() => {
    if (!tabsRef.current) return;
    const activeBtn = tabsRef.current.querySelector(`[data-tab="${activeTab}"]`) as HTMLElement;
    if (activeBtn) {
      const containerRect = tabsRef.current.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      setIndicatorStyle({
        left: btnRect.left - containerRect.left,
        width: btnRect.width,
      });
    }
  }, [activeTab]);

  // 监听登录状态变化
  useEffect(() => {
    const handleLoginChange = () => {
      setIsLoggedIn(simTradeApi.isLoggedIn());
    };
    window.addEventListener('simTradeLoginChanged', handleLoginChange);
    return () => window.removeEventListener('simTradeLoginChanged', handleLoginChange);
  }, []);

  const loadWatchlist = useCallback(async () => {
    if (!isLoggedIn || !simTradeApi.isLoggedIn()) {
      setWatchlist([]);
      setAlerts([]);
      setLoading(false);
      return;
    }

    try {
      const [watchlistRes, alertsRes] = await Promise.all([
        watchlistApi.prices(),
        watchlistApi.listAlerts(),
      ]);

      if (watchlistRes.detail || alertsRes.detail) {
        console.log('[WatchlistPanel] API returned error, skipping update');
        return;
      }

      if (watchlistRes.watchlist) {
        setWatchlist(watchlistRes.watchlist);
      }
      if (alertsRes.alerts) {
        setAlerts(alertsRes.alerts);
      }
    } catch (err) {
      console.error('Failed to load watchlist:', err);
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    loadWatchlist();
  }, [loadWatchlist]);

  // Refresh prices every 30 seconds
  useEffect(() => {
    if (!isLoggedIn) return;

    const interval = setInterval(() => {
      watchlistApi.prices().then(res => {
        if (res.watchlist) {
          setWatchlist(res.watchlist);
        }
      }).catch(console.error);
    }, 30000);

    return () => clearInterval(interval);
  }, [isLoggedIn]);

  // Check price alerts every 5 seconds
  useEffect(() => {
    if (!isLoggedIn) return;

    const checkAlerts = async () => {
      try {
        const result = await watchlistApi.checkAlerts();
        if (result.triggered > 0) {
          const alertsRes = await watchlistApi.listAlerts();
          if (alertsRes.alerts) {
            setAlerts(alertsRes.alerts);
          }
        }
      } catch (err) {
        // Silent fail
      }
    };

    checkAlerts();
    const interval = setInterval(checkAlerts, 5000);
    return () => clearInterval(interval);
  }, [isLoggedIn]);

  // Listen for watchlist/alerts changes
  useEffect(() => {
    const handleChange = () => loadWatchlist();
    window.addEventListener('watchlistChanged', handleChange);
    window.addEventListener('alertsChanged', handleChange);
    window.addEventListener('simTradeLoginChanged', handleChange);
    return () => {
      window.removeEventListener('watchlistChanged', handleChange);
      window.removeEventListener('alertsChanged', handleChange);
      window.removeEventListener('simTradeLoginChanged', handleChange);
    };
  }, [loadWatchlist]);

  const handleRemoveFromWatchlist = async (item: WatchlistItem) => {
    try {
      await watchlistApi.remove(item.platform, item.market_slug);
      setWatchlist(prev => prev.filter(w => w.id !== item.id));
      window.dispatchEvent(new CustomEvent('watchlistChanged'));
    } catch (err) {
      console.error('Failed to remove from watchlist:', err);
    }
  };

  const handleDeleteAlert = async (alertId: number) => {
    try {
      await watchlistApi.deleteAlert(alertId);
      setAlerts(prev => prev.filter(a => a.id !== alertId));
    } catch (err) {
      console.error('Failed to delete alert:', err);
    }
  };

  const handleSetAlert = (item: WatchlistItem) => {
    setSelectedMarket(item);
    setAlertModalOpen(true);
  };

  const getMarketLink = (platform: string, slug: string) => {
    if (platform.toLowerCase() === 'platform_d') {
      return `/platform_d/market/${slug}`;
    }
    return `/market/${platform.toLowerCase()}/${slug}`;
  };

  const triggeredAlerts = alerts.filter(a => a.status === 'triggered');
  const monitoringAlerts = alerts.filter(a => a.status === 'monitoring' || a.status === 'active');

  return (
    <div className="h-full flex flex-col rounded-xl border border-white/10 bg-[#0A0A0F]/60 backdrop-blur-md overflow-hidden">
      {/* Tab Bar (draggable) */}
      <div className="relative flex-shrink-0 border-b border-white/5 bg-white/5" ref={tabsRef}>
        <div className="flex">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            const showBadge = tab.key === 'alerts' && triggeredAlerts.length > 0;
            const isDragOver = dragOverTab === tab.key && dragTabRef.current !== tab.key;
            return (
              <button
                key={tab.key}
                data-tab={tab.key}
                draggable
                onClick={() => setActiveTab(tab.key)}
                onDragStart={() => { dragTabRef.current = tab.key; }}
                onDragOver={(e) => { e.preventDefault(); setDragOverTab(tab.key); }}
                onDragLeave={() => setDragOverTab(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverTab(null);
                  const from = dragTabRef.current;
                  const to = tab.key;
                  dragTabRef.current = null;
                  if (!from || from === to) return;
                  setTabs(prev => {
                    const next = [...prev];
                    const fi = next.findIndex(t => t.key === from);
                    const ti = next.findIndex(t => t.key === to);
                    if (fi < 0 || ti < 0) return prev;
                    const [moved] = next.splice(fi, 1);
                    next.splice(ti, 0, moved);
                    localStorage.setItem(TAB_ORDER_KEY, JSON.stringify(next.map(t => t.key)));
                    return next;
                  });
                }}
                onDragEnd={() => { dragTabRef.current = null; setDragOverTab(null); }}
                className={`flex-1 flex items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-medium transition-colors relative cursor-grab active:cursor-grabbing ${
                  isActive ? 'text-white' : 'text-gray-500 hover:text-gray-300'
                } ${isDragOver ? 'bg-white/10' : ''}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{language === 'zh' ? tab.labelZh : tab.labelEn}</span>
                {showBadge && (
                  <span className="absolute top-1.5 right-1 w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                )}
              </button>
            );
          })}
        </div>
        {/* Animated underline indicator */}
        <div
          className="absolute bottom-0 h-0.5 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300 ease-out"
          style={{ left: indicatorStyle.left, width: indicatorStyle.width }}
        />
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {/* News Tab */}
        {activeTab === 'news' && <NewsFeed />}

        {/* Sentiment / Twitter Tab */}
        {activeTab === 'sentiment' && <TwitterFeed />}

        {/* Watchlist Tab */}
        {activeTab === 'watchlist' && (
          <div className="h-full overflow-y-auto custom-scrollbar">
            {!isLoggedIn ? (
              <div className="p-4 text-center">
                <p className="text-xs text-gray-500">{language === 'zh' ? '登录后查看自选' : 'Login to view watchlist'}</p>
              </div>
            ) : loading ? (
              <div className="p-4 text-center">
                <p className="text-xs text-gray-500">{t.common?.loading || 'Loading...'}</p>
              </div>
            ) : watchlist.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs text-gray-500">{t.watchlist?.emptyWatchlist || 'No markets in watchlist'}</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {watchlist.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 hover:bg-white/5 transition-colors relative group"
                    onMouseEnter={() => setHoveredItem(item.id)}
                    onMouseLeave={() => setHoveredItem(null)}
                  >
                    <Link
                      to={getMarketLink(item.platform, item.market_slug)}
                      className="block"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-white truncate pr-2">
                            {item.market_title}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                              item.platform === 'platform_a' ? 'bg-purple-500/20 text-purple-400' :
                              item.platform === 'platform_b' ? 'bg-blue-500/20 text-blue-400' :
                              item.platform === 'platform_c' ? 'bg-emerald-500/20 text-emerald-400' :
                              'bg-orange-500/20 text-orange-400'
                            }`}>
                              {item.platform}
                            </span>
                            {item.yes_price != null && (
                              <span className="text-[10px] text-emerald-400 font-medium">
                                Yes {item.yes_price.toFixed(0)}%
                              </span>
                            )}
                            {item.no_price != null && (
                              <span className="text-[10px] text-rose-400 font-medium">
                                No {item.no_price.toFixed(0)}%
                              </span>
                            )}
                          </div>
                        </div>
                        <ExternalLink className="w-3 h-3 text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-0.5" />
                      </div>
                    </Link>

                    {/* Hover Actions */}
                    {hoveredItem === item.id && (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 bg-gray-900/90 rounded-lg p-1">
                        <button
                          onClick={(e) => { e.preventDefault(); handleSetAlert(item); }}
                          className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-indigo-400 transition-colors"
                          title={t.watchlist?.setAlert || 'Set Alert'}
                        >
                          <Bell className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => { e.preventDefault(); handleRemoveFromWatchlist(item); }}
                          className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-rose-400 transition-colors"
                          title={t.watchlist?.removeFromWatchlist || 'Remove'}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Alerts Tab */}
        {activeTab === 'alerts' && (
          <div className="h-full overflow-y-auto custom-scrollbar">
            {!isLoggedIn ? (
              <div className="p-4 text-center">
                <p className="text-xs text-gray-500">{language === 'zh' ? '登录后设置提醒' : 'Login to set alerts'}</p>
              </div>
            ) : alerts.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs text-gray-500">{t.watchlist?.emptyAlerts || 'No price alerts'}</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {/* Triggered alerts first */}
                {triggeredAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="p-3 bg-rose-500/10 border-l-2 border-rose-500 animate-pulse"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <AlertCircle className="w-3 h-3 text-rose-400" />
                          <span className="text-[10px] font-bold text-rose-400">
                            {t.watchlist?.triggered || 'Triggered'}
                          </span>
                        </div>
                        <p className="text-xs text-white truncate mt-1">
                          {alert.market_title}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {alert.outcome} {alert.condition === 'above' ? '>=' : '<='} {(alert.target_price * 100).toFixed(0)}%
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteAlert(alert.id)}
                        className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Monitoring alerts */}
                {monitoringAlerts.map((alert) => (
                  <div key={alert.id} className="p-3 hover:bg-white/5 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white truncate">
                          {alert.market_title}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] text-gray-400">
                            {alert.outcome} {alert.condition === 'above' ? '>=' : '<='} {(alert.target_price * 100).toFixed(0)}%
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400">
                            {t.watchlist?.monitoring || 'Monitoring'}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteAlert(alert.id)}
                        className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Price Alert Modal */}
      {selectedMarket && (
        <PriceAlertModal
          open={alertModalOpen}
          onOpenChange={setAlertModalOpen}
          market={{
            platform: selectedMarket.platform,
            slug: selectedMarket.market_slug,
            title: selectedMarket.market_title,
            yesPrice: selectedMarket.yes_price,
            noPrice: selectedMarket.no_price,
          }}
        />
      )}
    </div>
  );
}
