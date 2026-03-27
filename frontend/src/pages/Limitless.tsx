import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, TrendingUp, Users, BarChart3, ChevronRight, X, Loader2, AlertCircle, Wallet } from 'lucide-react';
import { marketApi } from '../api';
import type { Market, Platform DTrader, Platform DStats, Tag } from '../api';
import MarketCard from '../components/MarketCard';
import { useLanguage } from '../i18n';

export default function Platform D() {
  const { t } = useLanguage();

  const SORT_OPTIONS = [
    { value: 'volume24hr', label: t.markets.sort24hVolume },
    { value: 'newest', label: t.markets.sortNewest },
    { value: 'liquidity', label: t.markets.sortLiquidity },
  ];
  const [markets, setMarkets] = useState<Market[]>([]);
  const [leaderboard, setLeaderboard] = useState<Platform DTrader[]>([]);
  const [stats, setStats] = useState<Platform DStats | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('volume24hr');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);

  // Modal state for trader positions
  const [selectedTrader, setSelectedTrader] = useState<Platform DTrader | null>(null);
  const [positions, setPositions] = useState<any>(null);
  const [loadingPositions, setLoadingPositions] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Search address state
  const [searchAddress, setSearchAddress] = useState('');

  const observer = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
    if (loading || loadingMore) return;
    if (observer.current) observer.current.disconnect();

    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        loadMore();
      }
    });

    if (node) observer.current.observe(node);
  }, [loading, loadingMore, hasMore]);

  const LIMIT = 20;

  // Fetch leaderboard and stats on mount
  useEffect(() => {
    const fetchLeaderboardAndStats = async () => {
      try {
        const [leaderboardResult, statsResult, tagsResult] = await Promise.all([
          marketApi.platform_d.getLeaderboard(10),
          marketApi.platform_d.getStats(),
          marketApi.platform_d.getTags(),
        ]);
        setLeaderboard(leaderboardResult.data);
        setStats(statsResult.data);
        setTags(tagsResult.data);
      } catch (err) {
        console.error('Failed to fetch leaderboard/stats:', err);
      }
    };
    fetchLeaderboardAndStats();
  }, []);

  // Fetch markets (initial load)
  useEffect(() => {
    let cancelled = false;

    const fetchMarkets = async () => {
      setLoading(true);
      setError(null);
      setOffset(0);
      setMarkets([]);

      try {
        const result = await marketApi.platform_d.getMarkets({
          search: searchQuery || undefined,
          limit: LIMIT,
          offset: 0,
          order_by: sortBy,
          category: selectedTag || undefined,
        });

        if (!cancelled) {
          setMarkets(result.data);
          setHasMore(result.has_more);
          setOffset(LIMIT);
        }
      } catch (err) {
        if (!cancelled) {
          setError('Failed to load Platform D markets. Please check if the backend server is running.');
          console.error('Failed to fetch markets:', err);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    fetchMarkets();

    return () => {
      cancelled = true;
    };
  }, [searchQuery, sortBy, selectedTag]);

  // Handle search submit
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput);
  };

  // Load more markets
  const loadMore = async () => {
    if (loadingMore || !hasMore) return;

    setLoadingMore(true);
    try {
      const result = await marketApi.platform_d.getMarkets({
        search: searchQuery || undefined,
        limit: LIMIT,
        offset: offset,
        order_by: sortBy,
        category: selectedTag || undefined,
      });
      setMarkets(prev => [...prev, ...result.data]);
      setHasMore(result.has_more);
      setOffset(prev => prev + LIMIT);
    } catch (err) {
      console.error('Failed to load more markets:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  // Handle trader click to view positions
  const handleTraderClick = async (trader: Platform DTrader, e: React.MouseEvent) => {
    e.preventDefault();
    setSelectedTrader(trader);
    setShowModal(true);
    setLoadingPositions(true);
    setPositions(null);

    try {
      const result = await marketApi.platform_d.getTraderPositions(trader.address);
      setPositions(result.data);
    } catch (err: any) {
      console.error('Failed to fetch positions:', err);
      const errorMessage = err.response?.data?.detail || err.message || 'Failed to load positions';
      setPositions({ error: errorMessage });
    } finally {
      setLoadingPositions(false);
    }
  };

  // Close modal
  const closeModal = () => {
    setShowModal(false);
    setSelectedTrader(null);
    setPositions(null);
  };

  // Handle search address
  const handleSearchAddress = async () => {
    const address = searchAddress.trim();
    if (!address) {
      alert('Please enter a valid address');
      return;
    }

    if (!address.startsWith('0x') || address.length !== 42) {
      alert('Please enter a valid Ethereum address (0x...)');
      return;
    }

    const searchedTrader: Platform DTrader = {
      address: address,
      name: address.slice(0, 6) + '...' + address.slice(-4),
      pfp: null,
      roi: 0,
      volume: 0,
      marketsTraded: 0,
    };

    setSelectedTrader(searchedTrader);
    setShowModal(true);
    setLoadingPositions(true);
    setPositions(null);

    try {
      const result = await marketApi.platform_d.getTraderPositions(address);
      setPositions(result.data);
    } catch (err: any) {
      console.error('Failed to fetch positions:', err);
      const errorMessage = err.response?.data?.detail || err.message || 'Failed to load positions';
      setPositions({ error: errorMessage });
    } finally {
      setLoadingPositions(false);
    }
  };

  // Format volume
  const formatVolume = (volume: number | null) => {
    if (volume === null) return 'N/A';
    if (volume >= 1_000_000) return `$${(volume / 1_000_000).toFixed(2)}M`;
    if (volume >= 1_000) return `$${(volume / 1_000).toFixed(2)}K`;
    return `$${volume.toFixed(2)}`;
  };

  return (
    <div className="space-y-4 lg:space-y-6 p-6">
      {/* Header */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-4 lg:p-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white shadow-lg shadow-orange-500/30">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-white">{t.platform_d.title}</h1>
            <p className="text-xs lg:text-sm text-gray-400">{t.platform_d.subtitle}</p>
          </div>
        </div>
      </div>

      {/* Search Address */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-4 lg:p-5">
        <div className="flex items-center gap-2 mb-3">
          <Wallet className="w-4 h-4 text-orange-400" />
          <span className="text-xs lg:text-sm font-medium text-gray-300">{t.platform_d.searchTraderPosition}</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <div className="flex-1">
            <input
              type="text"
              placeholder={t.platform_d.enterAddress}
              className="w-full px-3 lg:px-4 py-2 lg:py-2.5 text-sm bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
              value={searchAddress}
              onChange={(e) => setSearchAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSearchAddress();
                }
              }}
            />
          </div>
          <button
            className="px-4 lg:px-5 py-2 lg:py-2.5 text-sm font-medium text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2"
            onClick={handleSearchAddress}
            disabled={!searchAddress.trim()}
          >
            <Search className="w-4 h-4" />
            {t.platform_d.searchPosition}
          </button>
        </div>
      </div>

      {/* Stats Bar */}
      {stats && (
        <div className="grid grid-cols-3 gap-2 lg:gap-4">
          <div className="bg-white/5 rounded-xl border border-white/10 p-3 lg:p-4">
            <div className="flex items-center gap-2 lg:gap-3">
              <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-lg bg-orange-500/20 flex items-center justify-center flex-shrink-0">
                <BarChart3 className="w-4 h-4 lg:w-5 lg:h-5 text-orange-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] lg:text-xs text-gray-400">{t.platform_d.totalVolume}</div>
                <div className="text-base lg:text-xl font-bold text-white truncate">{formatVolume(stats.total_volume)}</div>
              </div>
            </div>
          </div>
          <div className="bg-white/5 rounded-xl border border-white/10 p-3 lg:p-4">
            <div className="flex items-center gap-2 lg:gap-3">
              <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
                <TrendingUp className="w-4 h-4 lg:w-5 lg:h-5 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] lg:text-xs text-gray-400">{t.platform_d.activeMarkets}</div>
                <div className="text-base lg:text-xl font-bold text-white">{markets.length}</div>
              </div>
            </div>
          </div>
          <div className="bg-white/5 rounded-xl border border-white/10 p-3 lg:p-4">
            <div className="flex items-center gap-2 lg:gap-3">
              <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                <Users className="w-4 h-4 lg:w-5 lg:h-5 text-indigo-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] lg:text-xs text-gray-400">{t.platform_d.topTraders}</div>
                <div className="text-base lg:text-xl font-bold text-white">{leaderboard.length}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content - Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 lg:gap-6">
        {/* Sidebar - Leaderboard */}
        <div className="lg:col-span-1 order-2 lg:order-1">
          <div className="bg-white/5 rounded-xl border border-white/10 p-4 lg:p-5 lg:sticky lg:top-4">
            <div className="flex items-center gap-2 mb-3 lg:mb-4">
              <Users className="w-4 h-4 text-orange-400" />
              <h2 className="text-sm lg:text-base font-semibold text-white">{t.platform_d.topTraders}</h2>
            </div>

            {leaderboard.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm">
                {t.platform_d.loadingLeaderboard}
              </div>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((trader, index) => (
                  <div
                    key={trader.address}
                    onClick={(e) => handleTraderClick(trader, e)}
                    className="flex items-center gap-3 p-3 bg-white/5 rounded-lg hover:bg-orange-500/10 border border-transparent hover:border-orange-500/20 transition-all cursor-pointer group"
                  >
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      index === 0 ? 'bg-amber-500/30 text-amber-400' :
                      index === 1 ? 'bg-gray-500/30 text-gray-300' :
                      index === 2 ? 'bg-amber-600/30 text-amber-500' :
                      'bg-white/10 text-gray-400'
                    }`}>
                      {index + 1}
                    </div>
                    {trader.pfp ? (
                      <img
                        src={trader.pfp}
                        alt={trader.name}
                        className="w-8 h-8 rounded-full"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white font-bold text-xs">
                        {trader.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-200 truncate group-hover:text-orange-400 transition-colors">
                        {trader.name}
                      </div>
                      <div className={`text-xs ${trader.roi >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        ROI: {trader.roi > 0 ? '+' : ''}{(trader.roi * 100).toFixed(2)}%
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-orange-400 transition-colors" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Content - Markets */}
        <div className="lg:col-span-3 space-y-3 lg:space-y-4 order-1 lg:order-2">
          {/* Search and Sort */}
          <div className="bg-white/5 rounded-xl border border-white/10 p-3 lg:p-4">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  placeholder={t.platform_d.searchMarkets}
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-medium text-white bg-orange-500 hover:bg-orange-600 rounded-lg transition-colors"
              >
                {t.common.search}
              </button>
              {searchQuery && (
                <button
                  type="button"
                  className="px-4 py-2.5 text-sm font-medium text-gray-300 bg-white/5 hover:bg-white/10 rounded-lg transition-colors flex items-center gap-1"
                  onClick={() => {
                    setSearchInput('');
                    setSearchQuery('');
                  }}
                >
                  <X className="w-4 h-4" />
                  {t.common.cancel}
                </button>
              )}
            </form>
            {searchQuery && (
              <div className="mt-2 text-sm text-gray-400">
                正在搜索: "{searchQuery}"
              </div>
            )}
          </div>

          {/* Sort and Tags Row */}
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
            {/* Tags Filter */}
            {tags.length > 0 && (
              <div className="flex-1 overflow-x-auto">
                <div className="flex gap-2 pb-2 min-w-max">
                  <button
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                      selectedTag === ''
                        ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/25'
                        : 'bg-white/5 border border-white/10 text-gray-400 hover:border-orange-500/30 hover:bg-orange-500/10'
                    }`}
                    onClick={() => setSelectedTag('')}
                  >
                    {t.common.all}
                  </button>
                  {tags.map((tag) => (
                    <button
                      key={tag.slug}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                        selectedTag === tag.slug
                          ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/25'
                          : 'bg-white/5 border border-white/10 text-gray-400 hover:border-orange-500/30 hover:bg-orange-500/10'
                      }`}
                      onClick={() => {
                        if (selectedTag === tag.slug) {
                          setSelectedTag('');
                        } else {
                          setSelectedTag(tag.slug);
                        }
                      }}
                    >
                      {tag.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Sort Options */}
            <select
              className="px-3 py-2 text-sm border border-white/10 rounded-lg bg-white/5 text-gray-300 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#0A0A0F]">
                  排序: {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Error State */}
          {error && (
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
              <span className="text-sm text-rose-400">{error}</span>
            </div>
          )}

          {/* Loading State */}
          {loading && (
            <div className="bg-white/5 rounded-xl border border-white/10 p-12 flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 text-orange-400 animate-spin" />
              <p className="mt-4 text-sm text-gray-400">正在加载 Platform D 市场...</p>
            </div>
          )}

          {/* Markets Grid */}
          {!loading && !error && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {markets.map((market) => (
                  <MarketCard key={market.id} market={market} />
                ))}
              </div>

              {markets.length === 0 && (
                <div className="bg-white/5 rounded-xl border border-white/10 p-12 text-center">
                  <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mx-auto mb-4">
                    <Search className="w-6 h-6 text-gray-500" />
                  </div>
                  <p className="text-gray-400 text-sm">{t.markets.noMarkets}</p>
                </div>
              )}

              {/* Load More Trigger */}
              {hasMore && (
                <div ref={loadMoreRef} className="flex justify-center py-8">
                  {loadingMore && (
                    <Loader2 className="w-6 h-6 text-orange-400 animate-spin" />
                  )}
                </div>
              )}

              {!hasMore && markets.length > 0 && (
                <div className="text-center py-6 text-sm text-gray-500">
                  没有更多市场了
                </div>
              )}
            </>
          )}

          {/* Stats */}
          {!loading && markets.length > 0 && (
            <div className="text-center text-xs text-gray-500">
              显示 {markets.length} 个 Platform D 市场
              {searchQuery && ` (搜索: "${searchQuery}")`}
            </div>
          )}
        </div>
      </div>

      {/* Trader Positions Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={closeModal}>
          <div className="bg-[#0A0A0F] rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden border border-white/10" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <div className="flex items-center gap-4">
                {selectedTrader?.pfp ? (
                  <img
                    src={selectedTrader.pfp}
                    alt={selectedTrader.name}
                    className="w-12 h-12 rounded-full border-2 border-orange-500/30"
                  />
                ) : selectedTrader && (
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-orange-500/25">
                    {selectedTrader.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-bold text-white">{selectedTrader?.name}</h2>
                  <p className={`text-sm font-medium ${selectedTrader && selectedTrader.roi >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    ROI: {selectedTrader && selectedTrader.roi > 0 ? '+' : ''}{selectedTrader && (selectedTrader.roi * 100).toFixed(2)}%
                  </p>
                </div>
              </div>
              <button
                onClick={closeModal}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
              {loadingPositions && (
                <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 text-orange-400 animate-spin" />
                  <p className="mt-4 text-sm text-gray-400">正在加载持仓...</p>
                </div>
              )}

              {!loadingPositions && positions?.error && (
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
                  <span className="text-sm text-rose-400">{positions.error}</span>
                </div>
              )}

              {!loadingPositions && positions && !positions.error && (
                <div className="space-y-6">
                  <h3 className="text-lg font-semibold text-white">活跃持仓</h3>

                  {/* AMM Positions */}
                  {positions.amm && positions.amm.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-medium text-gray-400">AMM 市场</h4>
                      {positions.amm.map((position: any, index: number) => {
                        const market = position.market;
                        const unrealizedPnl = parseFloat(position.unrealizedPnl) || 0;
                        const realizedPnl = parseFloat(position.realizedPnl) || 0;
                        const totalPnl = unrealizedPnl + realizedPnl;
                        const collateralAmount = parseFloat(position.collateralAmount) || 0;
                        const totalBuysCost = parseFloat(position.totalBuysCost) || 0;
                        const outcomeTokenAmount = parseFloat(position.outcomeTokenAmount) || 0;
                        const positionSide = position.outcomeIndex === 0 ? 'YES' : 'NO';

                        return (
                          <div key={`amm-${index}`} className="bg-white/5 rounded-xl p-4 border border-white/10">
                            <div className="flex justify-between items-start mb-3">
                              <h5 className="font-medium text-sm text-gray-200 flex-1 pr-4">{market?.title || 'Unknown Market'}</h5>
                              <span className={`text-sm font-bold px-2 py-1 rounded-lg ${totalPnl >= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'}`}>
                                {totalPnl >= 0 ? '↑' : '↓'} {Math.abs(totalPnl).toFixed(2)} USDC
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mt-3">
                              <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                                <div className="text-xs text-gray-500">持仓</div>
                                <div className={`text-base font-bold ${positionSide === 'YES' ? 'text-emerald-400' : 'text-rose-400'}`}>{positionSide}</div>
                                <div className="text-xs text-gray-500">
                                  代币: {outcomeTokenAmount.toFixed(2)}
                                </div>
                              </div>
                              <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                                <div className="text-xs text-gray-500">成本</div>
                                <div className="text-base font-bold text-white">{totalBuysCost.toFixed(2)} USDC</div>
                                <div className="text-xs text-gray-500">
                                  抵押: {collateralAmount.toFixed(2)} USDC
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500">未实现盈亏:</span>
                                <span className={`ml-2 font-medium ${unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {unrealizedPnl >= 0 ? '+' : ''}{unrealizedPnl.toFixed(2)}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500">已实现盈亏:</span>
                                <span className={`ml-2 font-medium ${realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {realizedPnl >= 0 ? '+' : ''}{realizedPnl.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* CLOB Positions */}
                  {positions.clob && positions.clob.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-medium text-gray-400">CLOB 市场</h4>
                      {positions.clob.map((position: any, index: number) => {
                        const market = position.market;
                        const yesPosition = position.positions?.yes;
                        const noPosition = position.positions?.no;
                        const yesUnrealizedPnl = yesPosition ? (parseFloat(yesPosition.unrealizedPnl) || 0) / 1000000 : 0;
                        const noUnrealizedPnl = noPosition ? (parseFloat(noPosition.unrealizedPnl) || 0) / 1000000 : 0;
                        const yesRealizedPnl = yesPosition ? (parseFloat(yesPosition.realisedPnl) || 0) / 1000000 : 0;
                        const noRealizedPnl = noPosition ? (parseFloat(noPosition.realisedPnl) || 0) / 1000000 : 0;
                        const unrealizedPnl = yesUnrealizedPnl + noUnrealizedPnl;
                        const realizedPnl = yesRealizedPnl + noRealizedPnl;
                        const totalPnl = unrealizedPnl + realizedPnl;

                        return (
                          <div key={`clob-${index}`} className="bg-white/5 rounded-xl p-4 border border-white/10">
                            <div className="flex justify-between items-start mb-3">
                              <h5 className="font-medium text-sm text-gray-200 flex-1 pr-4">{market?.title || 'Unknown Market'}</h5>
                              <span className={`text-sm font-bold px-2 py-1 rounded-lg ${totalPnl >= 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'}`}>
                                {totalPnl >= 0 ? '↑' : '↓'} {Math.abs(totalPnl).toFixed(2)} USDC
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mt-3">
                              {yesPosition && parseFloat(yesPosition.cost) > 0 && (
                                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                                  <div className="text-xs text-gray-500">YES 持仓</div>
                                  <div className="text-base font-bold text-emerald-400">{(parseFloat(yesPosition.cost) / 1000000).toFixed(2)} USDC</div>
                                  <div className="text-xs text-gray-500">
                                    市值: {(parseFloat(yesPosition.marketValue) / 1000000).toFixed(2)} USDC
                                  </div>
                                </div>
                              )}
                              {noPosition && parseFloat(noPosition.cost) > 0 && (
                                <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                                  <div className="text-xs text-gray-500">NO 持仓</div>
                                  <div className="text-base font-bold text-rose-400">{(parseFloat(noPosition.cost) / 1000000).toFixed(2)} USDC</div>
                                  <div className="text-xs text-gray-500">
                                    市值: {(parseFloat(noPosition.marketValue) / 1000000).toFixed(2)} USDC
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="mt-3 pt-3 border-t border-white/10 flex justify-between text-xs">
                              <span className="text-gray-500">未实现盈亏:</span>
                              <span className={`font-medium ${unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {unrealizedPnl >= 0 ? '+' : ''}{unrealizedPnl.toFixed(2)} USDC
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* No Positions */}
                  {(!positions.amm || positions.amm.length === 0) &&
                   (!positions.clob || positions.clob.length === 0) && (
                    <div className="text-center py-12">
                      <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mx-auto mb-4">
                        <Wallet className="w-6 h-6 text-gray-500" />
                      </div>
                      <p className="text-sm text-gray-400">该交易员暂无活跃持仓</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
