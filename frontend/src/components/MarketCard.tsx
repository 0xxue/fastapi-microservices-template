import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, TrendingUp, Clock, DollarSign, BarChart3, Star } from 'lucide-react';
import type { Market } from '../api';
import { watchlistApi, simTradeApi } from '../api';
import CompareMarketsDialog from './CompareMarketsDialog';
import { useLanguage } from '../i18n';

interface MarketCardProps {
  market: Market;
  isFavorited?: boolean;
  onFavoriteChange?: (slug: string, isFavorited: boolean) => void;
}

// Platform color configurations for dark theme
const PLATFORM_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  platform_a: { bg: 'bg-purple-500/20', text: 'text-purple-400', border: 'border-purple-500/30' },
  platform_b: { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
  platform_c: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  platform_d: { bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/30' },
};

// Category color configurations for dark theme
const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  crypto: { bg: 'bg-amber-500/20', text: 'text-amber-400' },
  sports: { bg: 'bg-emerald-500/20', text: 'text-emerald-400' },
  politics: { bg: 'bg-red-500/20', text: 'text-red-400' },
  entertainment: { bg: 'bg-purple-500/20', text: 'text-purple-400' },
  science: { bg: 'bg-cyan-500/20', text: 'text-cyan-400' },
  economics: { bg: 'bg-indigo-500/20', text: 'text-indigo-400' },
  other: { bg: 'bg-gray-500/20', text: 'text-gray-400' },
};

export default function MarketCard({ market, isFavorited = false, onFavoriteChange }: MarketCardProps) {
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const { t } = useLanguage();

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!simTradeApi.isLoggedIn()) {
      return;
    }

    setFavoriteLoading(true);
    try {
      const slug = market.slug || market.id;
      if (isFavorited) {
        await watchlistApi.remove(market.platform, slug);
      } else {
        await watchlistApi.add(market.platform, slug, market.title);
      }
      onFavoriteChange?.(slug, !isFavorited);
      window.dispatchEvent(new CustomEvent('watchlistChanged'));
    } catch (err) {
      console.error('Toggle favorite failed:', err);
    } finally {
      setFavoriteLoading(false);
    }
  };

  // Format currency
  const formatCurrency = (value: number) => {
    if (value >= 1000000) {
      return `$${(value / 1000000).toFixed(1)}M`;
    } else if (value >= 1000) {
      return `$${(value / 1000).toFixed(1)}K`;
    }
    return `$${value.toFixed(0)}`;
  };

  // Get platform colors
  const getPlatformColors = (platform: string) => {
    return PLATFORM_COLORS[platform.toLowerCase()] || { bg: 'bg-gray-500/20', text: 'text-gray-400', border: 'border-gray-500/30' };
  };

  // Get category colors
  const getCategoryColors = (category: string) => {
    return CATEGORY_COLORS[category?.toLowerCase()] || CATEGORY_COLORS.other;
  };

  // Get prices from outcomes (binary or multi-choice)
  const getPriceInfo = () => {
    if (!market.outcomes || market.outcomes.length === 0) {
      return { type: 'none', yes: null, no: null, options: [] };
    }

    // Check if it's a binary market (has Yes/No)
    const yesOutcome = market.outcomes.find(o => o.name.toLowerCase() === 'yes');
    const noOutcome = market.outcomes.find(o => o.name.toLowerCase() === 'no');

    if (yesOutcome || noOutcome) {
      return {
        type: 'binary',
        yes: yesOutcome ? yesOutcome.price * 100 : null,
        no: noOutcome ? noOutcome.price * 100 : null,
        options: []
      };
    }

    // Multi-choice market: return all options sorted by price
    const options = market.outcomes
      .map(o => ({ name: o.name, price: o.price * 100 }));

    return {
      type: 'multi',
      yes: null,
      no: null,
      options
    };
  };

  const priceInfo = getPriceInfo();
  const platformColors = getPlatformColors(market.platform);
  const categoryColors = getCategoryColors(market.category);

  // Check if this is a crypto up/down market
  const getCryptoSymbol = (): string | null => {
    // Check slug pattern: xxx-updown-15m-xxx or xxx-up-or-down-15m
    const slug = market.slug || market.id || '';
    const slugLower = slug.toLowerCase();

    // Match patterns like "btc-updown-15m", "eth-up-or-down-15m"
    const cryptoPatterns = [
      { pattern: /^btc[-_]?(updown|up-or-down)/, symbol: 'BTC' },
      { pattern: /^eth[-_]?(updown|up-or-down)/, symbol: 'ETH' },
      { pattern: /^sol[-_]?(updown|up-or-down)/, symbol: 'SOL' },
      { pattern: /^xrp[-_]?(updown|up-or-down)/, symbol: 'XRP' },
    ];

    for (const { pattern, symbol } of cryptoPatterns) {
      if (pattern.test(slugLower)) {
        return symbol;
      }
    }

    // Also check if outcomes are Up/Down
    if (market.outcomes && market.outcomes.length === 2) {
      const names = market.outcomes.map(o => o.name.toLowerCase());
      if (names.includes('up') && names.includes('down')) {
        // Check title for crypto symbol
        const title = market.title.toLowerCase();
        if (title.includes('bitcoin') || title.includes('btc')) return 'BTC';
        if (title.includes('ethereum') || title.includes('eth')) return 'ETH';
        if (title.includes('solana') || title.includes('sol')) return 'SOL';
        if (title.includes('xrp') || title.includes('ripple')) return 'XRP';
      }
    }

    return null;
  };

  const cryptoSymbol = getCryptoSymbol();

  // Get market detail link
  const getMarketLink = (): string => {
    if (cryptoSymbol) {
      return `/crypto/${cryptoSymbol}`;
    }
    if (market.platform.toLowerCase() === 'platform_d') {
      return `/platform_d/market/${market.slug || market.id.replace('platform_d_', '')}`;
    }
    if (market.platform.toLowerCase() === 'platform_e') {
      return `/market/platform_e/${market.slug || market.id.replace('platform_e_', '')}`;
    }
    return `/market/${market.platform.toLowerCase()}/${market.id}`;
  };

  const marketLink = getMarketLink();

  // Get display title
  const displayTitle = market.event_title && market.event_title !== market.title
    ? market.event_title
    : market.title;

  const truncatedTitle = displayTitle.length > 70
    ? `${displayTitle.substring(0, 70)}...`
    : displayTitle;

  return (
    <div className="market-card group bg-white/5 rounded-xl border border-white/10 overflow-hidden hover:shadow-lg hover:shadow-indigo-500/10 hover:border-indigo-500/30 transition-all duration-300">
      {/* Image */}
      {market.image_url && (
        <div className="relative h-36 overflow-hidden">
          <img
            src={market.image_url}
            alt={market.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        </div>
      )}

      <div className="p-4">
        {/* Tags Row */}
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${platformColors.bg} ${platformColors.text} ${platformColors.border}`}>
            {market.platform}
          </span>
          {market.category && (
            <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${categoryColors.bg} ${categoryColors.text}`}>
              {market.category}
            </span>
          )}
        </div>

        {/* Title - clickable to detail page */}
        <Link
          to={marketLink}
          className="block font-semibold text-sm text-white leading-snug mb-2 line-clamp-2 max-w-[90%] hover:text-indigo-400 transition-colors"
          title={displayTitle}
        >
          {truncatedTitle}
        </Link>

        {/* Sub title for markets with different event title */}
        {market.event_title && market.event_title !== market.title && (
          <p className="text-xs text-gray-500 mb-2 line-clamp-1 max-w-[85%]">
            {market.title}
          </p>
        )}

        {/* Price Display - Binary Market */}
        {priceInfo.type === 'binary' && (priceInfo.yes !== null || priceInfo.no !== null) && (
          <div className="mt-3 p-3 bg-white/5 rounded-lg border border-white/5">
            <div className="flex justify-between items-center">
              <div className="text-center flex-1">
                <div className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Yes</div>
                <div className="text-xl font-bold text-emerald-400">
                  {priceInfo.yes !== null ? `${priceInfo.yes.toFixed(1)}%` : '-'}
                </div>
              </div>
              <div className="w-px h-10 bg-white/10 mx-3"></div>
              <div className="text-center flex-1">
                <div className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">No</div>
                <div className="text-xl font-bold text-rose-400">
                  {priceInfo.no !== null ? `${priceInfo.no.toFixed(1)}%` : '-'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Multi-choice Market Display */}
        {priceInfo.type === 'multi' && priceInfo.options.length > 0 && (
          <div className="mt-3 p-3 bg-white/5 rounded-lg border border-white/5">
            <div className="space-y-2 max-h-28 overflow-y-auto custom-scrollbar pr-1">
              {priceInfo.options.slice(0, 5).map((option, index) => (
                <div key={index} className="flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-400 truncate flex-1" title={option.name}>
                    {option.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full"
                        style={{ width: `${Math.min(option.price, 100)}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-white w-10 text-right">
                      {option.price.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
              {priceInfo.options.length > 5 && (
                <div className="text-[10px] text-gray-500 text-center pt-1">
                  +{priceInfo.options.length - 5} {t.marketCard.moreOptions}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stats Row */}
        <div className="mt-3 text-xs text-gray-400">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1" title={t.marketCard.volume7d || '7d Volume'}>
                <DollarSign className="w-3 h-3 shrink-0" />
                <span>{formatCurrency(market.volume_7d || market.liquidity)}</span>
              </div>
              <div className="flex items-center gap-1" title={t.marketCard.volume24h || '24h Volume'}>
                <TrendingUp className="w-3 h-3 shrink-0" />
                <span>{formatCurrency(market.volume_24h)}</span>
              </div>
              <div className="flex items-center gap-1" title={t.marketCard.totalVolume || 'Total Volume'}>
                <BarChart3 className="w-3 h-3 shrink-0" />
                <span>{formatCurrency(market.total_volume)}</span>
              </div>
              {market.end_date && (
                <div className="flex items-center gap-1" title={t.marketCard.endsOn || 'End Date'}>
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{new Date(market.end_date).toLocaleDateString()}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex gap-2">
          {/* 收藏按钮 */}
          <button
            onClick={handleToggleFavorite}
            disabled={favoriteLoading}
            className={`px-3 py-2.5 rounded-lg transition-colors flex items-center justify-center ${
              isFavorited
                ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                : 'bg-white/10 text-gray-400 hover:bg-white/20 hover:text-yellow-400'
            } ${favoriteLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={isFavorited ? (t.watchlist?.removeFromWatchlist || 'Remove') : (t.watchlist?.addToWatchlist || 'Add to Watchlist')}
          >
            <Star className={`w-4 h-4 ${isFavorited ? 'fill-current' : ''}`} />
          </button>

          <button
            onClick={() => setCompareDialogOpen(true)}
            className="flex-1 px-3 py-2.5 text-sm font-medium text-gray-300 bg-white/10 hover:bg-white/20 rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            {t.common.compare}
          </button>
          <Link
            to={marketLink}
            className={`flex-1 px-3 py-2.5 text-sm font-medium text-white rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-lg ${
              cryptoSymbol
                ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/20'
                : market.platform.toLowerCase() === 'platform_d'
                ? 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20'
                : 'bg-indigo-500 hover:bg-indigo-600 shadow-indigo-500/20'
            }`}
          >
            {cryptoSymbol ? t.common.details : market.platform.toLowerCase() === 'platform_d' ? t.common.details : t.common.trade}
          </Link>
        </div>
      </div>

      <CompareMarketsDialog
        open={compareDialogOpen}
        onOpenChange={setCompareDialogOpen}
        market={market}
      />
    </div>
  );
}
