import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ExternalLink, ChevronDown, ArrowUpRight, ArrowDownRight,
  BarChart3, Activity, Clock,
  ArrowLeft, FileText, BookOpen
} from 'lucide-react';
import PriceChart from './PriceChart';
import { marketApi } from '../api';
import { useLanguage } from '../i18n';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
interface PricePoint { timestamp: number; price: number; }
interface MultiSeriesItem { name: string; data: PricePoint[]; color: string; }
interface OrderBookLevel { price: number; size: number; }
interface OrderBookData {
  token_id: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  spread: number;
  mid_price: number;
  last_price?: number;
}

interface Platform EDetailViewProps {
  market: any;
  selectedSubMarket: any;
  onSelectSubMarket: (m: any) => void;
  priceHistory: PricePoint[];
  multiSeriesPriceHistory: MultiSeriesItem[];
  priceTimeframe: string;
  onTimeframeChange: (tf: string) => void;
  orderbook: OrderBookData[];
  liveTrades: any[];
  formatVolume: (vol: number) => string;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
const MULTI_LINE_COLORS = ['#3B82F6', '#F97316', '#8B5CF6', '#10B981', '#EF4444', '#EC4899', '#14B8A6', '#F59E0B'];

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
const fmt = (n: number, d = 1) => n.toFixed(d);
const fmtVol = (v: number) => {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
};
const fmtNum = (n: number) => {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
};
const timeAgo = (ts: number) => {
  if (!ts || ts <= 0) return '-';
  const tsMs = ts > 1e12 ? ts : ts * 1000;
  const sec = Math.floor((Date.now() - tsMs) / 1000);
  if (sec < 0) return '-';
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
};

/* ------------------------------------------------------------------ */
/*  Platform E SVG Logo                                                  */
/* ------------------------------------------------------------------ */
const Platform ELogo = ({ size = 24 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" width={size} height={size}>
    <path d="M4 7.5L12 3l8 4.5-2.5 9.5L12 21l-5.5-4z" fill="#ff8a3d" />
    <path d="M7 9.5l5 2.5 5-2.5-5 7-5-7z" fill="#fff" />
  </svg>
);

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
const Platform EDetailView: React.FC<Platform EDetailViewProps> = ({
  market,
  selectedSubMarket,
  onSelectSubMarket,
  priceHistory,
  multiSeriesPriceHistory,
  priceTimeframe,
  onTimeframeChange,
  orderbook,
  liveTrades,
}) => {
  const { t } = useLanguage();
  const [marketSelectorOpen, setMarketSelectorOpen] = useState(false);
  const [obSide, setObSide] = useState<'yes' | 'no'>('yes');
  const [rulesExpanded, setRulesExpanded] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'trades' | 'info'>('trades');
  const [feedTab, setFeedTab] = useState<'related' | 'trending' | 'popular'>('related');
  const [feedData, setFeedData] = useState<Record<string, any[]>>({});
  const [feedLoading, setFeedLoading] = useState(false);

  // Fetch feed data when tab changes
  useEffect(() => {
    if (feedTab === 'related') return; // related uses subMarkets, no fetch needed
    if (feedData[feedTab]?.length) return; // already fetched

    let cancelled = false;
    setFeedLoading(true);
    marketApi.marketDetail.getPlatform EFeed(feedTab, 5)
      .then(res => {
        if (!cancelled && res?.feed) {
          setFeedData(prev => ({ ...prev, [feedTab]: res.feed }));
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setFeedLoading(false); });
    return () => { cancelled = true; };
  }, [feedTab]);

  // Current prices
  const outcomes = selectedSubMarket?.outcomes || market?.outcomes || [];
  const yesPrice = outcomes[0]?.price ?? 0.5;
  const noPrice = outcomes[1]?.price ?? (1 - yesPrice);

  // Price change from history
  const priceChange = priceHistory.length >= 2
    ? (priceHistory[priceHistory.length - 1].price - priceHistory[0].price) / (priceHistory[0].price || 1)
    : 0;

  const subMarkets = market?.markets || [];
  const hasMultiMarkets = subMarkets.length > 1;
  const currentTitle = selectedSubMarket?.title || selectedSubMarket?.question || selectedSubMarket?.groupItemTitle || market?.title || '';
  const eventTitle = market?.title || '';

  const totalVolume = parseFloat(market?.total_volume || market?.volume || '0');
  const liquidity = parseFloat(market?.liquidity || '0');
  const marketUrl = market?.url || `https://platform_e.markets/event/${market?.slug}`;
  const marketImage = market?.image_url || '';

  // Orderbook data
  const ob = orderbook?.[0];
  const bids = ob?.bids || [];
  const asks = ob?.asks || [];
  const obSpread = ob?.spread || 0;

  // Compute orderbook with cumulative totals (for the full Order Book section)
  const obLevels = useMemo(() => {
    const levels = obSide === 'yes' ? [...bids] : [...asks];
    // Sort: bids descending by price, asks ascending by price
    if (obSide === 'yes') {
      levels.sort((a, b) => b.price - a.price);
    } else {
      levels.sort((a, b) => a.price - b.price);
    }

    let cumTotal = 0;
    const maxSize = Math.max(...levels.map(l => l.size), 1);
    return levels.slice(0, 20).map(level => {
      cumTotal += level.price * level.size;
      return {
        price: level.price,
        shares: level.size,
        total: cumTotal,
        barPct: (level.size / maxSize) * 100,
      };
    });
  }, [bids, asks, obSide]);

  const handleSelectSubMarket = (m: any) => {
    onSelectSubMarket({
      ...m,
      title: m.question || m.groupItemTitle || m.title,
      slug: m.market_slug || m.slug,
      clob_token_ids: m.token_ids || m.clob_token_ids,
      outcomes: m.outcomes?.map((o: any) => ({ name: o.name, price: o.price })),
    });
  };

  return (
    <div className="max-w-[1600px] mx-auto space-y-5">

      {/* ========== HEADER CARD ========== */}
      <div className="glass card-shadow rounded-2xl px-4 py-4 md:px-8 md:py-6">
        <div className="flex items-start gap-3 md:gap-6">
          {/* Market image or Platform E logo */}
          <div className="flex-shrink-0">
            {marketImage ? (
              <img
                src={marketImage}
                alt=""
                className="w-12 h-12 md:w-20 md:h-20 rounded-xl md:rounded-2xl object-cover bg-white/10 border border-white/10"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            ) : (
              <div className="w-12 h-12 md:w-20 md:h-20 rounded-xl md:rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                <Platform ELogo size={28} />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            {hasMultiMarkets && eventTitle !== currentTitle && (
              <div className="text-sm md:text-base text-orange-400/80 font-semibold mb-1 truncate flex items-center gap-2">
                <Platform ELogo size={16} />
                {eventTitle}
              </div>
            )}
            <h1 className="text-xl md:text-3xl lg:text-4xl font-bold text-white leading-tight">{currentTitle}</h1>
          </div>
        </div>

        {/* Actions - stack below on mobile */}
        <div className="flex items-center gap-2 md:gap-3 mt-3 md:mt-4">
          <a
            href={marketUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 md:gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl bg-orange-500/10 text-orange-400 border border-orange-500/20 text-xs md:text-sm font-bold hover:bg-orange-500/20 hover:text-orange-300 transition-colors"
          >
            <Platform ELogo size={16} />
            {t.platform_e.tradeOnPlatform E}
            <ExternalLink className="w-3.5 h-3.5 md:w-4 md:h-4" />
          </a>
          <Link
            to="/markets"
            className="flex items-center gap-1.5 md:gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl border border-white/10 bg-white/[0.04] text-gray-300 text-xs md:text-sm font-medium hover:text-white hover:border-white/20 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 md:w-4 md:h-4" />
            {t.platform_e.back}
          </Link>
        </div>
      </div>

      {/* ========== MAIN LAYOUT (2-column) ========== */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5">

        {/* ========== LEFT COLUMN ========== */}
        <div className="space-y-5">

          {/* --- Chart Card --- */}
          <div className="glass card-shadow rounded-2xl p-4 md:p-6">
            {/* Stats Row */}
            <div className="flex flex-wrap items-center gap-3 md:gap-4 mb-4 md:mb-5">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl md:text-4xl font-extrabold text-white">
                  {fmt(yesPrice * 100, 0)}%
                </span>
                <span className="text-sm md:text-base font-medium text-gray-500">{t.platform_e.chance}</span>
              </div>

              {priceChange !== 0 && (
                <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-bold ${
                  priceChange >= 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}>
                  {priceChange >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                  {priceChange >= 0 ? '+' : ''}{fmt(priceChange * 100, 1)}%
                </span>
              )}

              {/* Sub-market legend dots */}
              {hasMultiMarkets && multiSeriesPriceHistory.length > 0 && (
                <div className="flex items-center gap-4 flex-wrap">
                  {subMarkets.slice(0, 8).map((m: any, i: number) => {
                    const mVol = parseFloat(m.volume || '0');
                    const mPrice = m.outcomes?.[0]?.price ?? m.last_price ?? 0;
                    const color = MULTI_LINE_COLORS[i % MULTI_LINE_COLORS.length];
                    return (
                      <span key={m.id || i} className="flex items-center gap-1.5 text-sm text-gray-400">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                        {mVol > 0 && <span>{fmtVol(mVol)}</span>}
                        <span className="font-semibold text-white">{fmt(mPrice * 100, 1)}%</span>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-3 md:gap-4 ml-auto text-xs md:text-sm text-gray-500">
                {totalVolume > 0 && (
                  <span className="flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4" />
                    <span className="font-semibold">{fmtVol(totalVolume)}</span> VOL
                  </span>
                )}
                {liquidity > 0 && (
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-4 h-4" />
                    <span className="font-semibold">{fmtVol(liquidity)}</span> LIQ
                  </span>
                )}
                {market?.end_date && (
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    {new Date(market.end_date).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>

            <PriceChart
              priceHistory={priceHistory}
              timeframe={priceTimeframe}
              onTimeframeChange={onTimeframeChange}
              multiSeries={multiSeriesPriceHistory.length > 1 ? multiSeriesPriceHistory : undefined}
            />
          </div>

          {/* --- Order Book (full, like Platform E official) --- */}
          {(bids.length > 0 || asks.length > 0) && (
            <div className="glass card-shadow rounded-2xl overflow-hidden">
              {/* Scoped scrollbar styles */}
              <style>{`
                .ob-scroll::-webkit-scrollbar { width: 6px; }
                .ob-scroll::-webkit-scrollbar-track { background: transparent; }
                .ob-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }
                .ob-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }
              `}</style>

              {/* Header */}
              <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-gray-400" />
                  {t.platform_e.orderBook}
                </h2>
                {obSpread > 0 && (
                  <span className="text-sm text-gray-500">
                    {t.platform_e.spread}: <span className="font-semibold text-gray-300">{fmt(obSpread * 100, 1)}¢</span>
                  </span>
                )}
              </div>

              <div className="px-6 py-4">
                {/* Trade Yes / Trade No toggle */}
                <div className="flex items-center gap-2 mb-4">
                  <button
                    onClick={() => setObSide('yes')}
                    className={`px-5 py-2 rounded-full text-sm font-bold transition-all ${
                      obSide === 'yes'
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                        : 'bg-white/[0.06] text-gray-400 hover:bg-white/10 hover:text-gray-200'
                    }`}
                  >
                    {t.platform_e.tradeYes}
                  </button>
                  <button
                    onClick={() => setObSide('no')}
                    className={`px-5 py-2 rounded-full text-sm font-bold transition-all ${
                      obSide === 'no'
                        ? 'bg-rose-600 text-white shadow-md shadow-rose-500/20'
                        : 'bg-white/[0.06] text-gray-400 hover:bg-white/10 hover:text-gray-200'
                    }`}
                  >
                    {t.platform_e.tradeNo}
                  </button>
                </div>

                {/* Table header */}
                <div className="grid grid-cols-3 text-xs font-bold text-gray-500 uppercase tracking-wider py-2 border-b border-white/[0.06]">
                  <span className="text-center">{t.platform_e.price}</span>
                  <span className="text-right">{t.platform_e.shares}</span>
                  <span className="text-right">{t.platform_e.total}</span>
                </div>

                {/* Table rows with integrated depth bars */}
                <div className="max-h-[340px] overflow-y-auto ob-scroll">
                  {obLevels.map((level, i) => (
                    <div
                      key={i}
                      className="relative grid grid-cols-3 text-sm h-[32px] items-center hover:bg-white/[0.03] transition-colors"
                    >
                      {/* Background depth bar */}
                      <div
                        className={`absolute inset-y-0 left-0 ${obSide === 'yes' ? 'bg-indigo-500/10' : 'bg-rose-500/10'}`}
                        style={{ width: `${Math.max(level.barPct, 1)}%` }}
                      />
                      <span className={`relative text-center font-mono font-semibold ${
                        obSide === 'yes' ? 'text-indigo-400' : 'text-rose-400'
                      }`}>
                        {fmt(level.price * 100, 1)} ¢
                      </span>
                      <span className="relative text-right font-mono text-gray-300">
                        {fmtNum(level.shares)}
                      </span>
                      <span className="relative text-right font-mono text-gray-500">
                        ${fmtNum(level.total)}
                      </span>
                    </div>
                  ))}
                  {obLevels.length === 0 && (
                    <div className="text-center text-gray-500 text-sm py-8">
                      {obSide === 'yes' ? t.platform_e.noBidOrders : t.platform_e.noAskOrders}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* --- Outcomes Table --- */}
          {hasMultiMarkets && (
            <div className="glass card-shadow rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-base font-bold text-white tracking-wide uppercase">{t.platform_e.outcome}</span>
                <span className="text-sm font-semibold text-gray-500">{t.platform_e.pctChance}</span>
              </div>

              <div className="divide-y divide-white/[0.04]">
                {subMarkets.map((m: any, idx: number) => {
                  const mYes = m.outcomes?.[0]?.price ?? m.last_price ?? 0;
                  const mNo = m.outcomes?.[1]?.price ?? (1 - mYes);
                  const mVol = parseFloat(m.volume || '0');
                  const isSelected = selectedSubMarket?.id === m.id;
                  const color = MULTI_LINE_COLORS[idx % MULTI_LINE_COLORS.length];

                  return (
                    <div
                      key={m.id || m.slug || m.market_slug}
                      onClick={() => handleSelectSubMarket(m)}
                      className={`flex items-center gap-4 px-6 py-4 cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-orange-500/[0.06] border-l-2 border-l-orange-500'
                          : 'hover:bg-white/[0.02] border-l-2 border-l-transparent'
                      }`}
                    >
                      <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />

                      <div className="flex-1 min-w-0">
                        <div className={`text-base font-bold ${isSelected ? 'text-orange-300' : 'text-white'}`}>
                          {m.groupItemTitle || m.question || m.title}
                        </div>
                        {mVol > 0 && (
                          <div className="text-sm text-gray-500 mt-0.5">{fmtVol(mVol)}</div>
                        )}
                      </div>

                      <div className="text-lg font-bold text-white w-20 text-center">
                        {fmt(mYes * 100, 0)}%
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={(e) => { e.stopPropagation(); handleSelectSubMarket(m); }}
                          className="px-4 py-2 rounded-full text-sm font-bold bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
                        >
                          Yes {fmt(mYes * 100, 1)}¢
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleSelectSubMarket(m); }}
                          className="px-4 py-2 rounded-full text-sm font-bold bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
                        >
                          No {fmt(mNo * 100, 1)}¢
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* --- Rules Summary --- */}
          {market?.description && (
            <div className="glass card-shadow rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-gray-400" />
                  {t.platform_e.rulesSummary}
                </h2>
                <a
                  href={marketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-orange-400 hover:text-orange-300 transition-colors"
                >
                  {t.platform_e.viewFullRules}
                </a>
              </div>

              <div className="px-6 py-5">
                <div className={`text-base text-gray-400 leading-relaxed whitespace-pre-line ${
                  !rulesExpanded ? 'line-clamp-6' : ''
                }`}>
                  {market.description}
                </div>

                {market.description.length > 300 && (
                  <button
                    onClick={() => setRulesExpanded(!rulesExpanded)}
                    className="mt-3 text-sm font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
                  >
                    {rulesExpanded ? t.platform_e.showLess : t.platform_e.showMore}
                  </button>
                )}

                {/* Action buttons */}
                <div className="flex items-center gap-3 mt-5 pt-5 border-t border-white/[0.06]">
                  <a
                    href={marketUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl border border-white/10 bg-white/[0.04] text-sm font-semibold text-gray-300 hover:text-white hover:border-white/20 transition-colors flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    {t.platform_e.viewFullRules}
                  </a>
                  <a
                    href={marketUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl border border-white/10 bg-white/[0.04] text-sm font-semibold text-gray-300 hover:text-white hover:border-white/20 transition-colors"
                  >
                    {t.platform_e.proposeResolution}
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ========== RIGHT SIDEBAR ========== */}
        <div className="space-y-5">

          <div className="glass card-shadow rounded-2xl p-5 space-y-4 sticky top-4">

            {/* Sub-market Selector */}
            {hasMultiMarkets && (
              <div className="relative">
                <button
                  onClick={() => setMarketSelectorOpen(!marketSelectorOpen)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-white/10 bg-white/[0.04] text-base font-bold text-white hover:border-white/20 transition-colors"
                >
                  <span className="flex-1 text-left truncate">
                    {selectedSubMarket?.groupItemTitle || selectedSubMarket?.title || selectedSubMarket?.question || t.platform_e.selectMarket}
                  </span>
                  <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${marketSelectorOpen ? 'rotate-180' : ''}`} />
                </button>

                {marketSelectorOpen && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-[#1a1d2e] border border-white/10 rounded-xl shadow-2xl z-20 max-h-72 overflow-y-auto">
                    {subMarkets.map((m: any, idx: number) => {
                      const mPrice = m.outcomes?.[0]?.price ?? m.last_price ?? 0;
                      const color = MULTI_LINE_COLORS[idx % MULTI_LINE_COLORS.length];
                      return (
                        <button
                          key={m.id || m.market_slug}
                          onClick={() => { handleSelectSubMarket(m); setMarketSelectorOpen(false); }}
                          className={`w-full text-left px-4 py-3 text-sm hover:bg-white/5 transition-colors flex items-center gap-3 ${
                            selectedSubMarket?.id === m.id ? 'text-orange-400 bg-orange-500/5' : 'text-gray-300'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold truncate">{m.groupItemTitle || m.question || m.title}</div>
                            <div className="text-xs text-gray-500 mt-0.5">{fmt(mPrice * 100, 1)}% {t.platform_e.chance.toLowerCase()}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Yes / No Price Display */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] p-4 text-center">
                <div className="text-xs text-gray-400 mb-1 font-medium">Yes</div>
                <div className="text-2xl font-extrabold text-indigo-400">{fmt(yesPrice * 100, 1)}¢</div>
              </div>
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-4 text-center">
                <div className="text-xs text-gray-400 mb-1 font-medium">No</div>
                <div className="text-2xl font-extrabold text-rose-400">{fmt(noPrice * 100, 1)}¢</div>
              </div>
            </div>

            {/* Trade on Platform E */}
            <a
              href={marketUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full text-center py-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 text-white text-base font-extrabold hover:from-orange-600 hover:to-orange-700 transition-all shadow-lg shadow-orange-500/20"
            >
              {t.platform_e.tradeOnPlatform E}
            </a>

            {/* Trades / Info Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/[0.04] rounded-xl">
              {([
                { key: 'trades' as const, label: t.platform_e.recentTrades },
                { key: 'info' as const, label: t.platform_e.info },
              ]).map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setSidebarTab(tab.key)}
                  className={`py-2 rounded-lg text-sm font-bold transition-colors ${
                    sidebarTab === tab.key
                      ? 'bg-white/10 text-white'
                      : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="min-h-[280px]">

              {/* Trades */}
              {sidebarTab === 'trades' && (
                <div className="space-y-0.5">
                  <div className="grid grid-cols-[auto_1fr_1fr_1fr] gap-3 text-[11px] text-gray-500 font-bold px-2 pb-2 uppercase tracking-wide">
                    <span>{t.platform_e.side}</span>
                    <span>{t.platform_e.price}</span>
                    <span className="text-right">{t.platform_e.size}</span>
                    <span className="text-right">{t.platform_e.time}</span>
                  </div>
                  {liveTrades.slice(0, 20).map((trade: any, i: number) => (
                    <div key={i} className="grid grid-cols-[auto_1fr_1fr_1fr] gap-3 text-sm px-2 py-1.5 hover:bg-white/[0.02] rounded transition-colors">
                      <span className={`font-bold ${trade.type === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {trade.type === 'buy' ? 'B' : 'S'}
                      </span>
                      <span className="text-gray-300 font-mono font-medium">{trade.price}¢</span>
                      <span className="text-right text-gray-400 font-mono">
                        {trade.amount >= 1000 ? `$${(trade.amount / 1000).toFixed(1)}K` : `$${trade.amount?.toFixed(0) || '0'}`}
                      </span>
                      <span className="text-right text-gray-500">{timeAgo(trade.timestamp)}</span>
                    </div>
                  ))}
                  {liveTrades.length === 0 && (
                    <div className="text-center text-gray-500 text-sm py-8">{t.platform_e.noRecentTrades}</div>
                  )}
                </div>
              )}

              {/* Info */}
              {sidebarTab === 'info' && (
                <div className="space-y-1">
                  {[
                    { label: t.platform_e.totalVolume, value: totalVolume > 0 ? fmtVol(totalVolume) : '-' },
                    { label: t.platform_e.liquidity, value: liquidity > 0 ? fmtVol(liquidity) : '-' },
                    { label: t.platform_e.spread, value: obSpread > 0 ? `${fmt(obSpread * 100, 1)}¢` : '-' },
                    { label: t.platform_e.endDate, value: market?.end_date ? new Date(market.end_date).toLocaleDateString() : '-' },
                    { label: t.platform_e.markets, value: hasMultiMarkets ? `${subMarkets.length} ${t.platform_e.subMarkets}` : t.platform_e.binary },
                  ].map(row => (
                    <div key={row.label} className="flex justify-between py-3 border-b border-white/[0.04]">
                      <span className="text-sm text-gray-500">{row.label}</span>
                      <span className="text-sm text-white font-semibold">{row.value}</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-3">
                    <span className="text-sm text-gray-500">{t.platform_e.platform}</span>
                    <a
                      href="https://platform_e.markets"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-orange-400 font-semibold hover:underline flex items-center gap-1.5"
                    >
                      <Platform ELogo size={14} />
                      Platform E
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* --- Related / Trending / Popular Feed --- */}
            <div className="border-t border-white/[0.06] pt-4">
              <div className="grid grid-cols-3 gap-2 mb-4">
                {(['related', 'trending', 'popular'] as const).map(tab => {
                  const tabLabels = { related: t.platform_e.related, trending: t.platform_e.trending, popular: t.platform_e.popular };
                  return (
                  <button
                    key={tab}
                    onClick={() => setFeedTab(tab)}
                    className={`py-2 rounded-full text-xs font-bold border transition-colors ${
                      feedTab === tab
                        ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400'
                        : 'border-white/[0.06] text-gray-500 hover:text-gray-300 hover:border-white/10'
                    }`}
                  >
                    {tabLabels[tab]}
                  </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                {/* Related: show sub-markets */}
                {feedTab === 'related' && subMarkets.length > 0 && (
                  subMarkets.slice(0, 5).map((m: any, idx: number) => {
                    const mPrice = m.outcomes?.[0]?.price ?? m.last_price ?? 0;
                    const color = MULTI_LINE_COLORS[idx % MULTI_LINE_COLORS.length];
                    return (
                      <div
                        key={m.id || idx}
                        onClick={() => handleSelectSubMarket(m)}
                        className="flex items-center gap-3 cursor-pointer hover:bg-white/[0.03] rounded-lg p-2.5 -mx-1 transition-colors"
                      >
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: `${color}15` }}
                        >
                          <Platform ELogo size={16} />
                        </div>
                        <span className="flex-1 text-sm font-semibold text-gray-300 line-clamp-2 leading-tight">
                          {m.groupItemTitle || m.question || m.title}
                        </span>
                        <span className="text-sm font-extrabold text-white flex-shrink-0">{fmt(mPrice * 100, 0)}%</span>
                      </div>
                    );
                  })
                )}

                {/* Related empty state */}
                {feedTab === 'related' && subMarkets.length === 0 && (
                  <div className="text-center text-gray-600 text-sm py-6">{t.platform_e.noRelatedMarkets}</div>
                )}

                {/* Trending / Popular: fetched data */}
                {feedTab !== 'related' && (
                  feedLoading ? (
                    <div className="text-center text-gray-500 text-sm py-6 animate-pulse">{t.platform_e.loading}</div>
                  ) : (feedData[feedTab] || []).length > 0 ? (
                    (feedData[feedTab] || []).map((item: any, idx: number) => (
                      <Link
                        key={item.slug || idx}
                        to={`/market/platform_e/${item.slug}`}
                        className="flex items-center gap-3 hover:bg-white/[0.03] rounded-lg p-2.5 -mx-1 transition-colors"
                      >
                        {item.image ? (
                          <img
                            src={item.image}
                            alt=""
                            className="w-8 h-8 rounded-lg object-cover bg-white/10 flex-shrink-0"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center flex-shrink-0">
                            <Platform ELogo size={16} />
                          </div>
                        )}
                        <span className="flex-1 text-sm font-semibold text-gray-300 line-clamp-2 leading-tight">
                          {item.title}
                        </span>
                        <span className="text-sm font-extrabold text-white flex-shrink-0">
                          {item.price ? `${fmt(item.price * 100, 0)}%` : '-'}
                        </span>
                      </Link>
                    ))
                  ) : (
                    <div className="text-center text-gray-600 text-sm py-6">{t.platform_e.noDataYet}</div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Platform EDetailView;
