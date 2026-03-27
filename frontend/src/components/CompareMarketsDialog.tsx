import { useState, useEffect, useRef } from 'react';
import { marketApi, type Market, type CompareResult } from '../api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import {
  Search,
  TrendingUp,
  Droplets,
  DollarSign,
  Star,
  Trophy,
  Target,
  Sparkles,
  AlertTriangle,
  Info,
  ChevronDown,
  Flame,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  RefreshCw,
  Pause,
  Play
} from 'lucide-react';
import { useLanguage } from '../i18n';

// Auto-refresh interval in seconds
const AUTO_REFRESH_INTERVAL = 3;

// Price history type
interface PriceHistory {
  platform: string;
  price: number;
  timestamp: number;
}

interface CompareMarketsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  market: Market;
}

export default function CompareMarketsDialog({
  open,
  onOpenChange,
  market
}: CompareMarketsDialogProps) {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRelated, setShowRelated] = useState(false);
  const [priceHistory, setPriceHistory] = useState<Record<string, PriceHistory[]>>({});

  // Auto-refresh state
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(AUTO_REFRESH_INTERVAL);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Initial fetch when dialog opens
  useEffect(() => {
    if (open && market) {
      fetchCompareData();
      setCountdown(AUTO_REFRESH_INTERVAL);
    }

    // Cleanup on close
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [open, market]);

  // Auto-refresh timer
  useEffect(() => {
    if (!open || !autoRefresh || loading) return;

    // Countdown timer
    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          return AUTO_REFRESH_INTERVAL;
        }
        return prev - 1;
      });
    }, 1000);

    // Refresh timer
    timerRef.current = setTimeout(() => {
      if (autoRefresh && !loading) {
        fetchCompareData(true); // Silent refresh
      }
    }, AUTO_REFRESH_INTERVAL * 1000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [open, autoRefresh, loading, compareResult]);

  const fetchCompareData = async (silent: boolean = false) => {
    if (!silent) {
      setLoading(true);
    }
    setIsRefreshing(true);
    setError(null);
    try {
      const result = await marketApi.compareMarkets({
        platform: market.platform,
        market_id: market.id,
        title: market.title,
        description: market.description,
        outcomes: market.outcomes // Pass outcomes to help backend determine market type
      });
      setCompareResult(result.data);
      setLastUpdated(new Date());
      setCountdown(AUTO_REFRESH_INTERVAL); // Reset countdown after successful fetch
    } catch (err) {
      if (!silent) {
        setError('Failed to compare markets. Please try again.');
      }
      console.error('Compare markets error:', err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  // Toggle auto-refresh
  const toggleAutoRefresh = () => {
    setAutoRefresh(prev => !prev);
    if (!autoRefresh) {
      setCountdown(AUTO_REFRESH_INTERVAL);
    }
  };

  // Manual refresh
  const handleManualRefresh = () => {
    setCountdown(AUTO_REFRESH_INTERVAL);
    fetchCompareData(true);
  };

  const formatCurrency = (value: number) => {
    if (value >= 1000000) {
      return `$${(value / 1000000).toFixed(1)}M`;
    } else if (value >= 1000) {
      return `$${(value / 1000).toFixed(1)}K`;
    }
    return `$${value.toFixed(0)}`;
  };

  const getYesPrice = (m: Market) => {
    // Handle Platform C series markets (outcomes are in markets array)
    if (!m.outcomes || m.outcomes.length === 0) {
      // Check if this is a Platform C series with sub-markets
      const anyMarket = m as any;
      if (anyMarket.markets && anyMarket.markets.length > 0) {
        // For Platform C series, get the highest price from sub-markets
        const highestMarket = anyMarket.markets.reduce((prev: any, current: any) =>
          (current.price > prev.price) ? current : prev
        );
        return highestMarket.price; // Platform C price is already in percentage
      }
      return null;
    }

    // Check if it's a binary market (has Yes/No outcomes)
    const yesOutcome = m.outcomes.find(o => o.name.toLowerCase() === 'yes');
    if (yesOutcome) {
      return yesOutcome.price * 100;
    }

    // For multi-choice markets, return the highest price (leading option)
    const leadingOutcome = m.outcomes.reduce((prev, current) =>
      (current.price > prev.price) ? current : prev
    );
    return leadingOutcome.price * 100;
  };

  const getVolumeRating = (volume: number) => {
    if (volume >= 1000000) return { stars: 3, label: t.compare.liquidityHigh };
    if (volume >= 100000) return { stars: 2, label: t.compare.liquidityMedium };
    return { stars: 1, label: t.compare.liquidityLow };
  };

  // Load price history from localStorage
  useEffect(() => {
    const loadHistory = () => {
      try {
        const stored = localStorage.getItem(`price_history_${market.id}`);
        if (stored) {
          setPriceHistory(JSON.parse(stored));
        }
      } catch (e) {
        console.error('Failed to load price history:', e);
      }
    };
    if (open) {
      loadHistory();
    }
  }, [open, market.id]);

  // Save current prices to history
  useEffect(() => {
    if (compareResult && compareResult.exact_matches.length > 0) {
      const now = Date.now();
      const newHistory: Record<string, PriceHistory[]> = { ...priceHistory };

      // Add current market price
      const currentPrice = getYesPrice(market);
      if (currentPrice !== null) {
        if (!newHistory[market.platform]) {
          newHistory[market.platform] = [];
        }
        newHistory[market.platform].push({
          platform: market.platform,
          price: currentPrice,
          timestamp: now
        });
        // Keep only last 30 minutes (60 data points at 30s intervals)
        newHistory[market.platform] = newHistory[market.platform]
          .filter(h => now - h.timestamp < 30 * 60 * 1000)
          .slice(-60);
      }

      // Add exact matches prices
      compareResult.exact_matches.forEach(m => {
        const price = getYesPrice(m);
        if (price !== null) {
          if (!newHistory[m.platform]) {
            newHistory[m.platform] = [];
          }
          newHistory[m.platform].push({
            platform: m.platform,
            price,
            timestamp: now
          });
          newHistory[m.platform] = newHistory[m.platform]
            .filter(h => now - h.timestamp < 30 * 60 * 1000)
            .slice(-60);
        }
      });

      setPriceHistory(newHistory);

      // Save to localStorage
      try {
        localStorage.setItem(`price_history_${market.id}`, JSON.stringify(newHistory));
      } catch (e) {
        console.error('Failed to save price history:', e);
      }
    }
  }, [compareResult]);

  // Calculate price trend from history
  const getPriceTrend = (platform: string): 'rising' | 'falling' | 'stable' => {
    const history = priceHistory[platform];
    if (!history || history.length < 2) return 'stable';

    const recent = history.slice(-5); // Last 5 data points
    if (recent.length < 2) return 'stable';

    const firstPrice = recent[0].price;
    const lastPrice = recent[recent.length - 1].price;
    const change = lastPrice - firstPrice;

    if (Math.abs(change) < 0.5) return 'stable'; // Less than 0.5% change
    return change > 0 ? 'rising' : 'falling';
  };

  // Calculate price volatility (standard deviation)
  const getPriceVolatility = (platform: string): number => {
    const history = priceHistory[platform];
    if (!history || history.length < 2) return 0;

    const prices = history.map(h => h.price);
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance = prices.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / prices.length;
    return Math.sqrt(variance);
  };

  // Calculate Arbitrage Score (0-100)
  const calculateArbitrageScore = (priceDiff: number, platform: string): number => {
    let score = 0;

    // Base score (0-50): Price difference * 5
    score += Math.min(Math.abs(priceDiff) * 5, 50);

    // Trend bonus (0-20): Price difference is expanding
    const trend = getPriceTrend(platform);
    if ((priceDiff > 0 && trend === 'rising') || (priceDiff < 0 && trend === 'falling')) {
      score += 20; // Trend is making the difference larger
    }

    // Volatility bonus (0-15): Recent price movement
    const volatility = getPriceVolatility(platform);
    if (volatility > 2) score += 15;
    else if (volatility > 1) score += 10;
    else if (volatility > 0.5) score += 5;

    // High difference bonus (0-15)
    if (Math.abs(priceDiff) >= 8) score += 15;
    else if (Math.abs(priceDiff) >= 5) score += 10;
    else if (Math.abs(priceDiff) >= 3) score += 5;

    return Math.min(Math.round(score), 100);
  };

  // Get arbitrage score label and color (dark theme)
  const getArbitrageRating = (score: number) => {
    if (score >= 70) return { label: t.compare.highValue, color: 'text-red-400 bg-red-500/20 border-red-500/30', icon: Flame };
    if (score >= 50) return { label: t.compare.goodOpportunity, color: 'text-orange-400 bg-orange-500/20 border-orange-500/30', icon: TrendingUp };
    if (score >= 30) return { label: t.compare.moderate, color: 'text-yellow-400 bg-yellow-500/20 border-yellow-500/30', icon: Info };
    return { label: t.compare.low, color: 'text-gray-400 bg-gray-500/20 border-gray-500/30', icon: Minus };
  };

  const getPlatformColor = (platform: string) => {
    const colors: Record<string, string> = {
      platform_b: 'from-purple-500 to-purple-400',
      platform_a: 'from-blue-500 to-blue-400',
      platform_c: 'from-green-500 to-green-400'
    };
    return colors[platform] || 'from-gray-500 to-gray-400';
  };

  const renderMarketCard = (m: Market, isBest: boolean = false) => {
    if (!m) return null;
    const yesPrice = getYesPrice(m);
    const originalYesPrice = getYesPrice(market);
    const priceDiff = yesPrice && originalYesPrice ? yesPrice - originalYesPrice : null;
    const volumeRating = getVolumeRating(m.total_volume || 0);

    return (
      <div
        key={m.id}
        className={`
          relative rounded-xl border border-white/10 bg-white/5 p-6 transition-all duration-300
          ${isBest ? 'ring-2 ring-emerald-500 shadow-lg shadow-emerald-500/20 animate-pulse-glow' : 'hover:shadow-lg hover:shadow-indigo-500/10 hover:-translate-y-1'}
        `}
      >
        {isBest && (
          <div className="absolute -top-3 left-4 px-3 py-1 bg-emerald-500 text-white text-sm font-semibold rounded-full shadow-md flex items-center gap-1">
            <Trophy className="w-4 h-4" />
            {t.compare.bestPrice}
          </div>
        )}

        <div className="mb-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-lg font-semibold capitalize text-white">{m.platform}</span>
            {volumeRating.stars >= 2 && (
              <div className="flex">
                {Array.from({ length: volumeRating.stars }).map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                ))}
              </div>
            )}
          </div>
          <p className="text-sm text-gray-400 line-clamp-2">{m.title}</p>
        </div>

        {yesPrice !== null && (
          <div className="mb-4">
            <Progress
              value={yesPrice}
              max={100}
              indicatorClassName={`bg-gradient-to-r ${getPlatformColor(m.platform)}`}
              className="h-3 mb-2 bg-white/10"
            />
            <div className="flex justify-between items-center">
              <span className="text-3xl font-bold tabular-nums text-white">{yesPrice.toFixed(1)}%</span>
              {priceDiff !== null && (
                <span className={`text-sm font-medium ${priceDiff > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                  {priceDiff > 0 ? '+' : ''}{priceDiff.toFixed(1)}%
                </span>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2 mb-4 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-gray-400 flex items-center gap-1">
              <DollarSign className="w-4 h-4" />
              {t.compare.perShare}
            </span>
            <span className="font-medium text-white">{yesPrice !== null ? `$${(yesPrice / 100).toFixed(2)}` : '-'}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-400 flex items-center gap-1">
              <TrendingUp className="w-4 h-4" />
              {t.compare.totalVolume || 'Total Volume'}
            </span>
            <span className="font-medium text-white">{formatCurrency(m.total_volume || 0)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-400 flex items-center gap-1">
              <Droplets className="w-4 h-4" />
              {t.compare.volume24h}
            </span>
            <span className="font-medium text-white">{formatCurrency(m.volume_24h || 0)}</span>
          </div>
          <div className="pt-2 border-t border-white/10">
            <span className="text-xs text-gray-500">{t.compare.totalVolume || 'Total Volume'}: </span>
            <span className="text-xs font-medium text-gray-300">{volumeRating.label}</span>
          </div>
        </div>

        <Button
          className={`w-full ${isBest ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}
          onClick={() => window.open(m.url, '_blank')}
        >
          <Target className="w-4 h-4" />
          {isBest ? t.compare.tradeHere : t.compare.viewMarket}
        </Button>
      </div>
    );
  };

  const renderContent = () => {
    if (loading) {
      return (
        <div className="py-12 text-center">
          <Search className="w-16 h-16 mx-auto mb-4 animate-pulse text-blue-400" />
          <h3 className="text-lg font-semibold mb-2 text-white">{t.compare.searching}</h3>
          <p className="text-sm text-red-400">{t.compare.searchTip}</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="py-12 text-center">
          <AlertTriangle className="w-16 h-16 mx-auto mb-4 text-red-400" />
          <h3 className="text-lg font-semibold mb-2 text-white">{t.compare.error}</h3>
          <p className="text-sm text-gray-400 mb-4">{error}</p>
          <Button onClick={() => fetchCompareData()} className="bg-indigo-600 hover:bg-indigo-700">
            {t.common.retry}
          </Button>
        </div>
      );
    }

    if (!compareResult) {
      return null;
    }

    const { exact_matches, related_matches, total_matches } = compareResult;
    const originalYesPrice = getYesPrice(market);

    // Check if this is a multi-choice market using backend's is_multi_choice field
    const isMultiChoice = compareResult.is_multi_choice || false;

    // Find best price (cheapest Yes price) - only for binary markets
    const allMatches = [...exact_matches, ...related_matches];
    let bestMatch: (Market & { similarity_score: number }) | null = null;
    let maxPriceDiff = 0;

    if (!isMultiChoice && originalYesPrice !== null) {
      for (const match of allMatches) {
        const matchPrice = getYesPrice(match);
        if (matchPrice !== null) {
          const diff = originalYesPrice - matchPrice; // Positive means match is cheaper
          if (diff > maxPriceDiff) {
            maxPriceDiff = diff;
            bestMatch = match;
          }
        }
      }

      // If no best match found (all prices are higher), show the first exact match
      if (!bestMatch && exact_matches.length > 0) {
        bestMatch = exact_matches[0];
        // Recalculate price diff for display
        const matchPrice = getYesPrice(bestMatch);
        if (matchPrice !== null) {
          maxPriceDiff = originalYesPrice - matchPrice;
        }
      }
    }

    // Include loose_matches in the check
    const loose_matches = compareResult?.loose_matches || [];

    if (exact_matches.length === 0 && related_matches.length === 0 && loose_matches.length === 0) {
      return (
        <div className="py-12 text-center">
          <Search className="w-16 h-16 mx-auto mb-4 text-gray-500" />
          <h3 className="text-lg font-semibold mb-2 text-white">{t.compare.noMatches}</h3>
          <p className="text-sm text-gray-400">
            {t.compare.noMatchesDesc}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {/* Status Banner */}
        <div className="flex items-center gap-2 p-4 bg-blue-500/20 rounded-lg border border-blue-500/30">
          <Sparkles className="w-5 h-5 text-blue-400" />
          <span className="font-medium text-blue-300">
            {t.compare.foundMatches.replace('{count}', total_matches.toString())}
            {!isMultiChoice && maxPriceDiff > 0 && ` · ${maxPriceDiff.toFixed(1)}% ${t.compare.priceDifference}`}
          </span>
        </div>

        {/* Arbitrage Comparison Table - Binary Markets Only */}
        {!isMultiChoice && exact_matches.length > 0 && (
          <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/10 rounded-xl p-6 border border-indigo-500/30">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-white">
              <Trophy className="w-5 h-5 text-indigo-400" />
              {t.compare.priceComparison}
            </h3>

            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-indigo-500/30">
                    <th className="text-left py-3 px-2 font-semibold text-gray-300">{t.common.platform}</th>
                    <th className="text-right py-3 px-2 font-semibold text-gray-300">{t.common.yes} {t.common.price}</th>
                    <th className="text-right py-3 px-2 font-semibold text-gray-300">{t.compare.priceDifference}</th>
                    <th className="text-center py-3 px-2 font-semibold text-gray-300">{t.compare.trend}</th>
                    <th className="text-right py-3 px-2 font-semibold text-gray-300">{t.compare.arbitrageScore}</th>
                    <th className="text-right py-3 px-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {/* Original Market */}
                  {(() => {
                    const origPrice = getYesPrice(market);
                    if (origPrice === null) return null;
                    const trend = getPriceTrend(market.platform);
                    const TrendIcon = trend === 'rising' ? ArrowUpRight : trend === 'falling' ? ArrowDownRight : Minus;
                    const trendColor = trend === 'rising' ? 'text-emerald-400' : trend === 'falling' ? 'text-red-400' : 'text-gray-400';

                    return (
                      <tr className="border-b border-indigo-500/30 bg-indigo-500/10">
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold capitalize text-white">{market.platform}</span>
                            <span className="text-xs px-2 py-0.5 bg-indigo-500/30 text-indigo-300 rounded-full">{t.compare.yourMarket}</span>
                          </div>
                        </td>
                        <td className="text-right py-3 px-2 font-bold tabular-nums text-white">{origPrice.toFixed(1)}%</td>
                        <td className="text-right py-3 px-2 text-gray-500">-</td>
                        <td className="text-center py-3 px-2">
                          <TrendIcon className={`w-4 h-4 mx-auto ${trendColor}`} />
                        </td>
                        <td className="text-right py-3 px-2">-</td>
                        <td className="text-right py-3 px-2">
                          <Button size="sm" variant="ghost" onClick={() => window.open(market.url, '_blank')}>
                            {t.common.view}
                          </Button>
                        </td>
                      </tr>
                    );
                  })()}

                  {/* Comparison Markets */}
                  {exact_matches.map((m) => {
                    const price = getYesPrice(m);
                    const origPrice = getYesPrice(market);
                    if (price === null || origPrice === null) return null;

                    const priceDiff = origPrice - price; // Positive = m is cheaper (better)
                    const arbitrageScore = calculateArbitrageScore(priceDiff, m.platform);
                    const rating = getArbitrageRating(arbitrageScore);
                    const RatingIcon = rating.icon;
                    const trend = getPriceTrend(m.platform);
                    const TrendIcon = trend === 'rising' ? ArrowUpRight : trend === 'falling' ? ArrowDownRight : Minus;
                    const trendColor = trend === 'rising' ? 'text-emerald-400' : trend === 'falling' ? 'text-red-400' : 'text-gray-400';
                    const isBest = priceDiff === maxPriceDiff && maxPriceDiff > 0;

                    return (
                      <tr key={m.id} className={`border-b border-indigo-500/30 hover:bg-indigo-500/10 ${isBest ? 'bg-emerald-500/10 ring-2 ring-emerald-500/50' : ''}`}>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium capitalize text-white">{m.platform}</span>
                            {isBest && <Star className="w-4 h-4 fill-emerald-500 text-emerald-500" />}
                          </div>
                        </td>
                        <td className="text-right py-3 px-2 font-bold tabular-nums text-white">{price.toFixed(1)}%</td>
                        <td className={`text-right py-3 px-2 font-semibold tabular-nums ${priceDiff > 0 ? 'text-emerald-400' : priceDiff < 0 ? 'text-red-400' : 'text-gray-400'}`}>
                          {priceDiff > 0 ? '-' : '+'}{Math.abs(priceDiff).toFixed(1)}%
                        </td>
                        <td className="text-center py-3 px-2">
                          <TrendIcon className={`w-4 h-4 mx-auto ${trendColor}`} />
                        </td>
                        <td className="text-right py-3 px-2">
                          <div className="flex items-center justify-end gap-2">
                            <span className={`px-2 py-1 rounded-md border text-xs font-bold ${rating.color}`}>
                              {arbitrageScore}
                            </span>
                            <RatingIcon className="w-4 h-4" />
                          </div>
                        </td>
                        <td className="text-right py-3 px-2">
                          <Button size="sm" className={isBest ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'} onClick={() => window.open(m.url, '_blank')}>
                            {isBest ? t.compare.bestPrice : t.common.trade}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Arbitrage Legend */}
            <div className="mt-4 pt-4 border-t border-indigo-500/30">
              <p className="text-xs text-gray-400 mb-2 font-semibold">{t.compare.arbitrageBreakdown}:</p>
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
                <div>• {t.compare.baseScore}</div>
                <div>• {t.compare.trendScore}</div>
                <div>• {t.compare.volatilityScore}</div>
                <div>• {t.compare.highDiffScore}</div>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                {t.compare.highValueTip}
              </p>
            </div>
          </div>
        )}

        {isMultiChoice ? (
          /* Multi-choice market: show matched markets as cards */
          <div className="space-y-4">
            <div className="p-4 bg-amber-500/20 rounded-lg border-l-4 border-amber-500">
              <div className="flex items-start gap-2">
                <Info className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                  <p className="font-medium mb-1 text-amber-300">{t.compare.multiChoiceMarket}</p>
                  <p className="text-amber-400/80">
                    {t.compare.multiChoiceDesc.replace('{count}', exact_matches.length.toString())}
                  </p>
                </div>
              </div>
            </div>

            {/* Current Market Card */}
            <div className="space-y-3">
              <h3 className="font-semibold text-lg text-white">{t.compare.yourMarket} ({market.platform}):</h3>
              <div className="border border-blue-500/30 rounded-lg p-4 bg-blue-500/10">
                <div className="flex items-center justify-between mb-3">
                  <span className="px-3 py-1 bg-blue-500 text-white text-sm font-semibold rounded-full capitalize">
                    {market.platform}
                  </span>
                  <span className="text-xs text-gray-400">{t.compare.currentMarket}</span>
                </div>
                <h4 className="font-semibold mb-3 text-white">{market.title}</h4>
                {(() => {
                  // Use fresh outcomes from original_market if available, fallback to market.outcomes
                  const displayOutcomes = compareResult?.original_market?.outcomes || market.outcomes;
                  return displayOutcomes && displayOutcomes.length > 0 ? (
                    <div className="space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
                      <div className="text-xs font-semibold text-gray-400 mb-2">
                        {displayOutcomes.length} {t.compare.outcomes}:
                      </div>
                      {displayOutcomes.slice(0, 10).map((outcome, idx) => (
                        <div key={idx} className="flex justify-between items-center py-1 px-2 bg-white/5 rounded text-sm">
                          <span className="truncate flex-1 text-gray-300">{outcome.name || 'Unknown'}</span>
                          <span className="font-bold ml-2 text-white">
                            {outcome.price !== null && outcome.price !== undefined
                              ? `${(outcome.price * 100).toFixed(1)}%`
                              : '-'}
                          </span>
                        </div>
                      ))}
                      {displayOutcomes.length > 10 && (
                        <div className="text-xs text-gray-500 text-center pt-2">
                          + {displayOutcomes.length - 10} {t.compare.moreOutcomes}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-gray-400">{t.compare.noOutcomes}</div>
                  );
                })()}
              </div>
            </div>

            {/* Warning when original_market is null */}
            {!compareResult?.original_market && (
              <div className="border rounded-lg p-4 bg-yellow-500/10 border-yellow-500/30">
                <div className="flex items-start gap-2">
                  <span className="text-yellow-400">⚠️</span>
                  <div>
                    <p className="text-sm font-semibold text-yellow-300 mb-1">
                      {t.compare.unableFetchData}
                    </p>
                    <p className="text-xs text-yellow-400/80">
                      {t.compare.showingCachedData}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Matched Markets - Show comprehensive outcome comparison */}
            {exact_matches.length > 0 && (
              <div className="space-y-4">
                <h3 className="font-semibold text-lg text-white">
                  {t.compare.priceComparisonAcross}:
                </h3>

                {/* Build a comprehensive comparison table for all outcomes */}
                {(() => {
                  // Helper to get outcome price from a market
                  const getOutcomePrice = (m: any, outcomeName: string) => {
                    if (!m.outcomes || m.outcomes.length === 0) {
                      // Platform C series market
                      if (m.markets && m.markets.length > 0) {
                        const subMarket = m.markets.find((sm: any) =>
                          sm.subtitle?.toLowerCase() === outcomeName.toLowerCase()
                        );
                        return subMarket ? subMarket.price : null;
                      }
                      return null;
                    }

                    // Check if this is a binary market with matched_outcome
                    // (e.g., Platform A "Will Spain win?" with outcomes Yes/No, matched_outcome="Spain")
                    if (m.matched_outcome && m.matched_outcome.toLowerCase() === outcomeName.toLowerCase()) {
                      // Return the "Yes" outcome price for binary markets
                      const yesOutcome = m.outcomes.find((o: any) => o.name?.toLowerCase() === 'yes');
                      if (yesOutcome) {
                        return yesOutcome.price * 100;
                      }
                    }

                    // Regular outcomes - try exact name match
                    const outcome = m.outcomes.find((o: any) =>
                      o.name?.toLowerCase() === outcomeName.toLowerCase()
                    );
                    return outcome ? outcome.price * 100 : null;
                  };

                  // Get all unique outcome names from current market (use fresh data from original_market)
                  const displayOutcomes = compareResult?.original_market?.outcomes || market.outcomes;
                  const allOutcomes = displayOutcomes?.map(o => o.name) || [];

                  // Group markets by platform for multi-choice display
                  const marketsByPlatform = exact_matches.reduce((acc, match) => {
                    const platform = match.platform;
                    if (!acc[platform]) {
                      acc[platform] = [];
                    }
                    acc[platform].push(match);
                    return acc;
                  }, {} as Record<string, any[]>);

                  // Get unique platforms (limit to 3)
                  const platforms = Object.keys(marketsByPlatform).slice(0, 3);

                  return (
                    <div className="border border-white/10 rounded-lg overflow-hidden">
                      <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-sm">
                          <thead className="bg-gradient-to-r from-blue-500/10 to-purple-500/10">
                            <tr className="border-b-2 border-white/10">
                              <th className="text-left p-3 font-semibold text-gray-300">{t.compare.outcome}</th>
                              <th className="text-right p-3 font-semibold text-gray-300">
                                <div className="flex items-center justify-end gap-2">
                                  <span className="capitalize">{market.platform}</span>
                                  <button
                                    onClick={() => window.open(market.url, '_blank')}
                                    className="text-xs px-2 py-1 bg-blue-500 text-white rounded hover:bg-blue-600"
                                  >
                                    Trade
                                  </button>
                                </div>
                              </th>
                              {platforms.map((platformName) => {
                                const platformMarkets = marketsByPlatform[platformName];
                                // Use the first market's URL as the platform link
                                const firstMarket = platformMarkets[0];
                                return (
                                  <th key={platformName} className="text-right p-3 font-semibold text-gray-300">
                                    <div className="flex items-center justify-end gap-2">
                                      <span className="capitalize">{platformName}</span>
                                      <button
                                        onClick={() => window.open(firstMarket.url, '_blank')}
                                        className={`text-xs px-2 py-1 text-white rounded hover:opacity-80 bg-gradient-to-r ${getPlatformColor(platformName)}`}
                                      >
                                        Trade
                                      </button>
                                    </div>
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody>
                            {allOutcomes.map((outcomeName, idx) => {
                              // Use fresh outcomes from original_market for price display
                              const outcomeData = displayOutcomes?.find(o => o.name === outcomeName);
                              const originalPrice = (outcomeData?.price !== null && outcomeData?.price !== undefined)
                                ? outcomeData.price * 100
                                : null;

                              return (
                                <tr key={idx} className={`border-b border-white/5 hover:bg-white/5 ${idx % 2 === 0 ? 'bg-white/[0.02]' : ''}`}>
                                  <td className="p-3 font-medium text-gray-300">{outcomeName}</td>
                                  <td className="p-3 text-right">
                                    <span className="font-bold text-blue-400">
                                      {originalPrice !== null ? `${originalPrice.toFixed(1)}%` : '-'}
                                    </span>
                                  </td>
                                  {platforms.map((platformName) => {
                                    const platformMarkets = marketsByPlatform[platformName];
                                    // Find price from any market in this platform that matches this outcome
                                    let matchPrice: number | null = null;
                                    for (const match of platformMarkets) {
                                      const price = getOutcomePrice(match, outcomeName);
                                      if (price !== null) {
                                        matchPrice = price;
                                        break;
                                      }
                                    }

                                    const diff = matchPrice !== null && originalPrice !== null
                                      ? matchPrice - originalPrice
                                      : null;

                                    return (
                                      <td key={platformName} className="p-3 text-right">
                                        {matchPrice !== null ? (
                                          <div className="flex flex-col items-end gap-1">
                                            <span className="font-bold text-white">{matchPrice.toFixed(1)}%</span>
                                            {diff !== null && Math.abs(diff) > 0.1 && (
                                              <span className={`text-xs font-semibold ${
                                                diff > 0
                                                  ? 'text-red-400'
                                                  : 'text-emerald-400'
                                              }`}>
                                                {diff > 0 ? '+' : ''}{diff.toFixed(1)}%
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-gray-500 text-xs">-</span>
                                        )}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Market info footer */}
                      <div className="bg-white/5 p-3 border-t border-white/10">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                          <div>
                            <span className="font-semibold capitalize text-white">{market.platform}:</span>
                            <span className="ml-2 text-gray-400">
                              {formatCurrency(market.total_volume || 0)} volume
                            </span>
                          </div>
                          {platforms.map((platformName) => {
                            const platformMarkets = marketsByPlatform[platformName];
                            // Sum up volume from all markets in this platform
                            const totalVolume = platformMarkets.reduce((sum, m) => sum + (m.total_volume || 0), 0);
                            return (
                              <div key={platformName}>
                                <span className="font-semibold capitalize text-white">{platformName}:</span>
                                <span className="ml-2 text-gray-400">
                                  {formatCurrency(totalVolume)} volume
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Show any additional matches that weren't in the comparison table */}
                {exact_matches.length > 3 && (
                  <div className="mt-4">
                    <h4 className="text-sm font-semibold mb-2 text-gray-300">{t.compare.additionalMarkets} ({exact_matches.length - 3}):</h4>
                    <div className="space-y-2">
                      {exact_matches.slice(3, 8).map((match) => (
                        <div key={match.id} className="flex items-center justify-between p-3 border border-white/10 rounded-lg bg-white/5">
                          <div>
                            <span className="font-medium capitalize text-white">{match.platform}</span>
                            <span className="text-xs text-gray-400 ml-2">{match.title}</span>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => window.open(match.url, '_blank')}>
                            {t.common.trade}
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Binary market: show price comparison */
          <>
            {/* Market Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Best Match - only show "Best Price" badge if it's actually cheaper */}
              {bestMatch && renderMarketCard(bestMatch, maxPriceDiff > 0)}

              {/* Current Platform */}
              {renderMarketCard(market, false)}
            </div>
          </>
        )}

        {/* Recommendation */}
        {bestMatch && maxPriceDiff > 0 && (
          <div className="p-4 bg-blue-500/10 rounded-lg border-l-4 border-blue-500">
            <div className="flex items-start gap-2">
              <Info className="w-5 h-5 text-blue-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm">
                <p className="font-medium mb-1 text-blue-300">{t.compare.recommendation}</p>
                <p className="text-gray-400">
                  <strong className="capitalize text-white">{bestMatch.platform}</strong> {t.compare.betterYesPrice} {maxPriceDiff.toFixed(1)}%
                  {bestMatch.total_volume > market.total_volume &&
                    ` ${t.compare.withBetterVolume || 'with higher volume'} (${((bestMatch.total_volume / market.total_volume).toFixed(0))}x)`
                  }.
                  {maxPriceDiff > 5 ? ` ${t.compare.strongBuyOpportunity}` : ` ${t.compare.goodArbitragePotential}`}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Related Markets */}
        {related_matches.length > 0 && (
          <div className="border border-white/10 rounded-lg">
            <button
              onClick={() => setShowRelated(!showRelated)}
              className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-yellow-400" />
                <span className="font-medium text-white">{t.compare.relatedMarkets} ({related_matches.length})</span>
              </div>
              <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${showRelated ? 'rotate-180' : ''}`} />
            </button>

            {showRelated && (
              <div className="p-4 border-t border-white/10 space-y-4">
                {related_matches.slice(0, 3).map(match => (
                  <div key={match.id} className="p-3 bg-white/5 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium capitalize text-white">{match.platform}</span>
                      <span className="text-xs text-gray-400">
                        {((match.similarity_score || 0) * 100).toFixed(0)}% {t.compare.similar}
                      </span>
                    </div>
                    <p className="text-sm mb-2 text-gray-300">{match.title}</p>
                    <div className="flex items-center justify-between text-xs text-gray-400">
                      <span>{t.common.yes}: {getYesPrice(match) !== null ? `${getYesPrice(match)!.toFixed(1)}%` : '-'}</span>
                      <Button size="sm" variant="outline" onClick={() => window.open(match.url, '_blank')}>
                        {t.common.view}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Loose Matches */}
        {loose_matches.length > 0 && (
          <div className="border border-white/10 rounded-lg">
            <button
              onClick={() => setShowRelated(!showRelated)}
              className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Search className="w-5 h-5 text-gray-400" />
                <span className="font-medium text-white">{t.compare.looselyRelated} ({loose_matches.length})</span>
              </div>
              <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${showRelated ? 'rotate-180' : ''}`} />
            </button>

            {showRelated && (
              <div className="p-4 border-t border-white/10 space-y-4">
                {loose_matches.slice(0, 3).map(match => (
                  <div key={match.id} className="p-3 bg-white/5 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium capitalize text-white">{match.platform}</span>
                      <span className="text-xs text-gray-400">
                        {((match.similarity_score || 0) * 100).toFixed(0)}% {t.compare.similar}
                      </span>
                    </div>
                    <p className="text-sm mb-2 text-gray-300">{match.title}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-400">
                        {t.common.yes}: <span className="font-bold text-white">{getYesPrice(match)?.toFixed(1)}%</span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(match.url, '_blank')}
                      >
                        {t.common.view}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto custom-scrollbar" onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle className="pr-8 text-white">{market.title}</DialogTitle>
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">{t.compare.subtitle}</p>

            {/* Auto-refresh controls */}
            {!loading && compareResult && (
              <div className="flex items-center gap-3">
                {/* Last updated time */}
                {lastUpdated && (
                  <span className="text-xs text-gray-400">
                    {t.compare.lastUpdated}: {lastUpdated.toLocaleTimeString()}
                  </span>
                )}

                {/* Countdown indicator */}
                <div className="flex items-center gap-2">
                  <div className="relative w-8 h-8">
                    {/* Circular progress */}
                    <svg className="w-8 h-8 transform -rotate-90">
                      <circle
                        cx="16"
                        cy="16"
                        r="14"
                        stroke="currentColor"
                        strokeWidth="2"
                        fill="none"
                        className="text-white/10"
                      />
                      <circle
                        cx="16"
                        cy="16"
                        r="14"
                        stroke="currentColor"
                        strokeWidth="2"
                        fill="none"
                        strokeDasharray={88}
                        strokeDashoffset={autoRefresh ? 88 - (countdown / AUTO_REFRESH_INTERVAL) * 88 : 88}
                        className={`transition-all duration-1000 ${autoRefresh ? 'text-blue-400' : 'text-gray-500'}`}
                      />
                    </svg>
                    {/* Countdown number */}
                    <span className={`absolute inset-0 flex items-center justify-center text-xs font-bold ${autoRefresh ? 'text-blue-400' : 'text-gray-500'}`}>
                      {autoRefresh ? countdown : '-'}
                    </span>
                  </div>

                  {/* Refresh indicator */}
                  {isRefreshing && (
                    <RefreshCw className="w-4 h-4 text-blue-400 animate-spin" />
                  )}
                </div>

                {/* Toggle button */}
                <button
                  onClick={toggleAutoRefresh}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    autoRefresh
                      ? 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30'
                      : 'bg-gray-500/20 text-gray-400 hover:bg-gray-500/30'
                  }`}
                  title={autoRefresh ? 'Pause auto-refresh' : 'Resume auto-refresh'}
                >
                  {autoRefresh ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>{t.compare.autoRefresh}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{t.compare.paused}</span>
                    </>
                  )}
                </button>

                {/* Manual refresh button */}
                <button
                  onClick={handleManualRefresh}
                  disabled={isRefreshing}
                  className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50"
                  title="Refresh now"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}
          </div>
        </DialogHeader>

        {renderContent()}
      </DialogContent>
    </Dialog>
  );
}
