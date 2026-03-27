import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, TrendingUp, ChevronRight, ArrowRight } from 'lucide-react';
import CompareMarketsDialog from './CompareMarketsDialog';
import type { Market } from '../api';
import { useLanguage } from '../i18n/LanguageContext';

interface Platform CMarket {
  ticker: string;
  subtitle: string;
  price: number;
  outcomes: Array<{
    name: string;
    price: number;
    bid: number | null;
    ask: number | null;
  }>;
  url: string;
}

interface Platform CSeries {
  id: string;
  platform: string;
  type: string;
  title: string;
  description: string;
  category: string;
  image_url: string | null;
  end_date: string | null;
  start_date: string | null;
  total_volume: number;
  markets: Platform CMarket[];
  url: string;
  series_ticker: string;
}

interface Platform CSeriesCardProps {
  series: Platform CSeries;
}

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

export default function Platform CSeriesCard({ series }: Platform CSeriesCardProps) {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Detail page URL for this series
  const detailUrl = `/market/platform_c/${series.series_ticker || series.id}`;

  // Convert Platform CSeries to Market format for CompareMarketsDialog
  const seriesAsMarket: Market = {
    id: series.id,
    platform: series.platform,
    title: series.title,
    description: series.description,
    category: series.category,
    image_url: series.image_url,
    end_date: series.end_date,
    liquidity: 0,
    volume_24h: series.total_volume,
    total_volume: series.total_volume,
    token_id: null,
    outcomes: series.markets.map(m => ({
      name: m.subtitle,
      token_id: m.ticker,
      price: m.price / 100, // Convert from percentage to decimal
    })),
    url: series.url,
  };

  const formatCurrency = (value: number) => {
    if (value >= 1000000) {
      return `$${(value / 1000000).toFixed(1)}M`;
    } else if (value >= 1000) {
      return `$${(value / 1000).toFixed(1)}K`;
    }
    return `$${value.toFixed(0)}`;
  };

  // Get category colors
  const getCategoryColors = (category: string) => {
    return CATEGORY_COLORS[category?.toLowerCase()] || CATEGORY_COLORS.other;
  };

  // Sort markets by price and get display list
  const sortedMarkets = [...series.markets].sort((a, b) => b.price - a.price);
  const displayMarkets = expanded ? sortedMarkets : sortedMarkets.slice(0, 4);
  const hasMore = sortedMarkets.length > 4;

  const categoryColors = getCategoryColors(series.category);

  return (
    <div className="market-card group bg-white/5 rounded-xl border border-white/10 overflow-hidden hover:shadow-lg hover:shadow-emerald-500/10 hover:border-emerald-500/30 transition-all duration-300">
      <div className="p-4">
        {/* Header with image */}
        <div className="flex items-start gap-3 mb-3">
          {series.image_url && (
            <img
              src={series.image_url}
              alt={series.title}
              className="w-12 h-12 rounded-lg object-cover flex-shrink-0 border border-white/10"
            />
          )}
          <div className="flex-1 min-w-0">
            {/* Tags */}
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                {series.platform}
              </span>
              {series.category && (
                <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${categoryColors.bg} ${categoryColors.text}`}>
                  {series.category}
                </span>
              )}
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-500/20 text-indigo-400">
                Series
              </span>
            </div>
            {/* Title */}
            <h3 className="font-semibold text-sm text-white leading-snug line-clamp-2">
              {series.title}
            </h3>
          </div>
        </div>

        {/* Markets List */}
        <div className="mt-3 bg-white/5 rounded-lg p-3 border border-white/5">
          <div className="space-y-2">
            {displayMarkets.map((market) => (
              <div
                key={market.ticker}
                className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                onClick={() => navigate(detailUrl)}
              >
                <span className="text-xs text-gray-300 flex-1 min-w-0 truncate" title={market.subtitle}>
                  {market.subtitle}
                </span>
                <div className="flex items-center gap-2">
                  {/* Progress bar */}
                  <div className="w-12 h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.min(market.price, 100)}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-white w-10 text-right tabular-nums">
                    {market.price}%
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                </div>
              </div>
            ))}
          </div>

          {/* Expand/Collapse button */}
          {hasMore && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="w-full mt-2 pt-2 border-t border-white/10 text-xs text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
            >
              {expanded ? 'Show less' : `+${sortedMarkets.length - 4} more options`}
            </button>
          )}
        </div>

        {/* Stats Row */}
        <div className="mt-3 flex items-center gap-4 text-xs text-gray-400">
          <div className="flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            <span>Vol: {formatCurrency(series.total_volume)}</span>
          </div>
          <div className="ml-auto text-gray-500">
            {series.markets.length} contracts
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => setCompareDialogOpen(true)}
            className="flex-1 px-3 py-2 text-xs font-medium text-gray-300 bg-white/10 hover:bg-white/20 rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5" />
            {language === 'zh' ? '对比' : 'Compare'}
          </button>
          <Link
            to={detailUrl}
            className="flex-1 px-3 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20"
          >
            {language === 'zh' ? '查看' : 'View'}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <CompareMarketsDialog
        open={compareDialogOpen}
        onOpenChange={setCompareDialogOpen}
        market={seriesAsMarket}
      />
    </div>
  );
}
