import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  TrendingUp, TrendingDown, DollarSign, Wallet, Package,
  Plus, Minus, X, Share2, RefreshCw, History, BarChart3,
  AlertCircle, Loader2, ExternalLink, Search, CheckCircle2,
  Settings, Trash2, RotateCcw
} from 'lucide-react';
import { manualTradeApi, simTradeApi, marketApi, getPlatform AUrl } from '../api';
import type { ManualPosition } from '../api';
import { useLanguage } from '../i18n';
import satori from 'satori';
import SimTradeLoginModal from '../components/SimTradeLoginModal';

// Settlement Toast 组件
function SettlementToast({
  results,
  onClose
}: {
  results: Array<{
    market_title: string;
    outcome: string;
    winner: string;
    user_won: boolean;
    pnl: number;
  }>;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      className="fixed top-4 right-4 z-50 max-w-sm"
      style={{
        animation: 'slideInRight 0.3s ease-out'
      }}
    >
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `}</style>
      <div className="bg-[#0A0A0F] rounded-xl shadow-2xl border border-white/10 overflow-hidden">
        <div className="bg-gradient-to-r from-indigo-500 to-purple-500 px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white">
              <CheckCircle2 className="w-5 h-5" />
              <span className="font-semibold">市场已结算</span>
            </div>
            <button onClick={onClose} className="text-white/80 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
          {results.map((result, idx) => (
            <div key={idx} className="flex items-start gap-3 p-3 bg-white/5 rounded-lg">
              <div className={`p-1.5 rounded-full ${result.user_won ? 'bg-emerald-500/20' : 'bg-rose-500/20'}`}>
                {result.user_won ? (
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-rose-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-white line-clamp-1">
                  {result.market_title}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`text-xs px-1.5 py-0.5 rounded ${
                    result.outcome === result.winner
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-rose-500/20 text-rose-400'
                  }`}>
                    {result.outcome} {result.user_won ? '✓' : '✗'}
                  </span>
                  <span className="text-xs text-gray-500">
                    结果: {result.winner}
                  </span>
                </div>
              </div>
              <div className={`text-sm font-bold ${result.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {result.pnl >= 0 ? '+' : ''}{result.pnl.toFixed(2)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Add Position Modal
function AddPositionModal({
  open,
  onClose,
  position,
  onSuccess,
  t,
  bestBid,
  bestAsk,
  spread,
}: {
  open: boolean;
  onClose: () => void;
  position: ManualPosition;
  onSuccess: () => void;
  t: any;
  bestBid?: number;
  bestAsk?: number;
  spread?: number;
}) {
  const [amount, setAmount] = useState('10');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 显示价格 vs 实际买入价格
  const displayPrice = position.current_price;
  const hasOrderbookPrices = bestBid !== undefined && bestAsk !== undefined;
  // 买入 Yes = 按 bestAsk 价格; 买入 No = 按 (1 - bestBid) 价格
  const actualBuyPrice = hasOrderbookPrices
    ? (position.outcome === 'Yes' ? bestAsk! : (1 - bestBid!))
    : displayPrice;

  const isLargeSpread = spread !== undefined && spread > 0.1;
  const isVeryLargeSpread = spread !== undefined && spread > 0.5;
  // 使用百分比差异判断价格偏差（当偏差超过 5% 时警告）
  const priceDiscrepancyPercent = displayPrice > 0 ? Math.abs(actualBuyPrice - displayPrice) / displayPrice : 0;
  const hasPriceDiscrepancy = hasOrderbookPrices && priceDiscrepancyPercent > 0.05;

  const handleSubmit = async () => {
    const amountNum = parseFloat(amount);
    if (amountNum <= 0) {
      setError(t.manualTrade.amountMustBePositive);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 使用实际订单簿价格
      await manualTradeApi.addPosition(position.id, amountNum, actualBuyPrice);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const addShares = parseFloat(amount) / actualBuyPrice || 0;
  const displayAddShares = parseFloat(amount) / displayPrice || 0;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-[#0A0A0F] rounded-xl w-full max-w-sm mx-4 p-6 border border-white/10">
        <h3 className="text-lg font-semibold text-white mb-4">{t.manualTrade.addToPosition}</h3>
        <p className="text-sm text-gray-400 mb-4 line-clamp-2">{position.market_title}</p>

        {/* 大价差警告 */}
        {isLargeSpread && (
          <div className={`rounded-lg p-3 mb-4 flex items-start gap-2 ${isVeryLargeSpread ? 'bg-rose-500/10 border border-rose-500/20' : 'bg-amber-500/10 border border-amber-500/20'}`}>
            <AlertCircle className={`w-5 h-5 flex-shrink-0 ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`} />
            <div>
              <div className={`text-sm font-medium ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`}>
                {isVeryLargeSpread ? '⚠️ 极低流动性' : '⚠️ 低流动性'}
              </div>
              <div className={`text-xs ${isVeryLargeSpread ? 'text-rose-400/70' : 'text-amber-400/70'}`}>
                价差 {((spread || 0) * 100).toFixed(0)}%
              </div>
            </div>
          </div>
        )}

        {/* 价格偏差提示 - 当实际买入价与显示价不同时 */}
        {hasPriceDiscrepancy && !isLargeSpread && (
          <div className="rounded-lg p-3 mb-4 flex items-start gap-2 bg-blue-500/10 border border-blue-500/20">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-blue-400" />
            <div>
              <div className="text-sm font-medium text-blue-400">
                价格提示
              </div>
              <div className="text-xs text-blue-400/70">
                显示价 {(displayPrice * 100).toFixed(0)}¢ → 实际买入 {(actualBuyPrice * 100).toFixed(0)}¢ (偏差 {(priceDiscrepancyPercent * 100).toFixed(0)}%)
              </div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">{t.manualTrade.amount}</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-8 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                min="0"
              />
            </div>
          </div>

          <div className="bg-white/5 rounded-lg p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-400">{t.manualTrade.currentPrice}</span>
              <div className="text-right">
                <span className="font-medium text-white">{(actualBuyPrice * 100).toFixed(1)}%</span>
                {hasPriceDiscrepancy && (
                  <div className="text-xs text-amber-400">
                    显示价 {(displayPrice * 100).toFixed(1)}%
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">{t.manualTrade.newShares}</span>
              <div className="text-right">
                <span className="font-medium text-white">+{addShares.toFixed(2)}</span>
                {hasPriceDiscrepancy && (
                  <div className="text-xs text-amber-400">
                    (显示价 +{displayAddShares.toFixed(2)})
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-2 text-gray-400 bg-white/5 hover:bg-white/10 rounded-lg transition-colors"
            >
              {t.manualTrade.cancel}
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="flex-1 py-2 text-white bg-emerald-500 hover:bg-emerald-600 rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {t.manualTrade.add}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Reduce Position Modal
function ReducePositionModal({
  open,
  onClose,
  position,
  onSuccess,
  t,
  bestBid,
  bestAsk,
  spread,
}: {
  open: boolean;
  onClose: () => void;
  position: ManualPosition;
  onSuccess: () => void;
  t: any;
  bestBid?: number;
  bestAsk?: number;
  spread?: number;
}) {
  const [shares, setShares] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 显示价格 vs 实际卖出价格
  const displayPrice = position.current_price;
  const hasOrderbookPrices = bestBid !== undefined && bestAsk !== undefined;
  // 卖出 Yes = 按 bestBid 价格; 卖出 No = 按 (1 - bestAsk) 价格
  const actualSellPrice = hasOrderbookPrices
    ? (position.outcome === 'Yes' ? bestBid! : (1 - bestAsk!))
    : displayPrice;

  const isLargeSpread = spread !== undefined && spread > 0.1;
  const isVeryLargeSpread = spread !== undefined && spread > 0.5;
  // 使用百分比差异判断价格偏差（当偏差超过 5% 时警告）
  const priceDiscrepancyPercent = displayPrice > 0 ? Math.abs(actualSellPrice - displayPrice) / displayPrice : 0;
  const hasPriceDiscrepancy = hasOrderbookPrices && priceDiscrepancyPercent > 0.05;

  useEffect(() => {
    if (open) {
      setShares((position.shares / 2).toFixed(2));
    }
  }, [open, position.shares]);

  const handleSubmit = async () => {
    const sharesNum = parseFloat(shares);
    if (sharesNum <= 0) {
      setError(t.manualTrade.sharesMustBePositive);
      return;
    }
    if (sharesNum > position.shares) {
      setError(`${t.manualTrade.maxShares}: ${position.shares.toFixed(2)}`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 使用实际订单簿价格
      await manualTradeApi.reducePosition(position.id, sharesNum, actualSellPrice);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const sharesNum = parseFloat(shares) || 0;
  const sellAmount = sharesNum * actualSellPrice;
  const displaySellAmount = sharesNum * displayPrice;
  const costBasis = sharesNum * position.entry_price;
  const pnl = sellAmount - costBasis;
  const displayPnl = displaySellAmount - costBasis;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-[#0A0A0F] rounded-xl w-full max-w-sm mx-4 p-6 border border-white/10">
        <h3 className="text-lg font-semibold text-white mb-4">{t.manualTrade.reducePosition}</h3>
        <p className="text-sm text-gray-400 mb-4 line-clamp-2">{position.market_title}</p>

        {/* 大价差警告 */}
        {isLargeSpread && (
          <div className={`rounded-lg p-3 mb-4 flex items-start gap-2 ${isVeryLargeSpread ? 'bg-rose-500/10 border border-rose-500/20' : 'bg-amber-500/10 border border-amber-500/20'}`}>
            <AlertCircle className={`w-5 h-5 flex-shrink-0 ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`} />
            <div>
              <div className={`text-sm font-medium ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`}>
                {isVeryLargeSpread ? '⚠️ 极低流动性' : '⚠️ 低流动性'}
              </div>
              <div className={`text-xs ${isVeryLargeSpread ? 'text-rose-400/70' : 'text-amber-400/70'}`}>
                价差 {((spread || 0) * 100).toFixed(0)}%，实际卖出价格与显示价格差异较大
              </div>
            </div>
          </div>
        )}

        {/* 价格偏差提示 - 当实际卖出价与显示价不同时 */}
        {hasPriceDiscrepancy && !isLargeSpread && (
          <div className="rounded-lg p-3 mb-4 flex items-start gap-2 bg-blue-500/10 border border-blue-500/20">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-blue-400" />
            <div>
              <div className="text-sm font-medium text-blue-400">
                价格提示
              </div>
              <div className="text-xs text-blue-400/70">
                显示价 {(displayPrice * 100).toFixed(0)}¢ → 实际卖出 {(actualSellPrice * 100).toFixed(0)}¢ (偏差 {(priceDiscrepancyPercent * 100).toFixed(0)}%)
              </div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <div className="flex justify-between mb-1">
              <label className="text-sm font-medium text-gray-300">{t.manualTrade.sharesToSell}</label>
              <span className="text-xs text-gray-500">{t.manualTrade.max}: {position.shares.toFixed(2)}</span>
            </div>
            <input
              type="number"
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              min="0"
              max={position.shares}
            />
            <div className="flex gap-2 mt-2">
              <button onClick={() => setShares((position.shares * 0.25).toFixed(2))} className="flex-1 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">25%</button>
              <button onClick={() => setShares((position.shares * 0.5).toFixed(2))} className="flex-1 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">50%</button>
              <button onClick={() => setShares((position.shares * 0.75).toFixed(2))} className="flex-1 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">75%</button>
              <button onClick={() => setShares(position.shares.toFixed(2))} className="flex-1 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">{t.manualTrade.max}</button>
            </div>
          </div>

          <div className="bg-white/5 rounded-lg p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-400">{t.manualTrade.sellAmount}</span>
              <div className="text-right">
                <span className="font-medium text-white">${sellAmount.toFixed(2)}</span>
                {hasPriceDiscrepancy && (
                  <div className="text-xs text-amber-400">
                    (显示价 ${displaySellAmount.toFixed(2)})
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">{t.manualTrade.realizedPnl}</span>
              <div className="text-right">
                <span className={`font-medium ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                </span>
                {hasPriceDiscrepancy && (
                  <div className="text-xs text-amber-400">
                    (显示价 {displayPnl >= 0 ? '+' : ''}${displayPnl.toFixed(2)})
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 py-2 text-gray-400 bg-white/5 hover:bg-white/10 rounded-lg transition-colors">
              {t.manualTrade.cancel}
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="flex-1 py-2 text-white bg-amber-500 hover:bg-amber-600 rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {t.manualTrade.sell}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Close Position Modal - 新版卡片式设计
function ClosePositionModal({
  open,
  onClose,
  position,
  onSuccess,
  t,
  // 订单簿实际价格 (可选)
  bestBid,
  bestAsk,
  spread,
}: {
  open: boolean;
  onClose: () => void;
  position: ManualPosition;
  onSuccess: () => void;
  t: any;
  bestBid?: number;
  bestAsk?: number;
  spread?: number;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 显示价格 vs 实际卖出价格
  const displayPrice = position.current_price;
  // 卖出 Yes = 按 bestBid 价格卖出; 卖出 No = 按 (1 - bestAsk) 价格
  const hasOrderbookPrices = bestBid !== undefined && bestAsk !== undefined;
  const actualSellPrice = hasOrderbookPrices
    ? (position.outcome === 'Yes' ? bestBid! : (1 - bestAsk!))
    : displayPrice;

  // 价差警告
  const isLargeSpread = spread !== undefined && spread > 0.1;

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      // 使用实际订单簿价格平仓
      await manualTradeApi.closePosition(position.id, actualSellPrice);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const sellAmount = position.shares * actualSellPrice;
  const totalPnl = sellAmount - position.amount + position.realized_pnl;
  const isProfit = totalPnl >= 0;

  // 根据盈亏选择颜色
  const panelBg = isProfit ? 'bg-emerald-500/10' : 'bg-rose-500/10';
  const btnBg = isProfit ? 'bg-emerald-500' : 'bg-rose-500';
  const btnShadow = isProfit ? 'shadow-[0_6px_0_#16a34a]' : 'shadow-[0_6px_0_#be123c]';
  const btnHover = isProfit ? 'hover:bg-emerald-600' : 'hover:bg-rose-600';
  const amountColor = isProfit ? 'text-emerald-400' : 'text-rose-400';

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-[#0A0A0F] rounded-[18px] w-full max-w-[420px] mx-4 p-7 border border-white/10">
        {/* 顶部: Logo + 标题 */}
        <div className="flex flex-col items-center gap-2 mb-5">
          {/* 圆形 Logo */}
          {position.market_image ? (
            <img
              src={position.market_image}
              alt=""
              className="w-14 h-14 rounded-full object-cover border-2 border-white/20 shadow-md"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center shadow-md">
              <span className="text-white text-xl font-bold">$</span>
            </div>
          )}

          {/* 标题 */}
          <h1 className="text-2xl font-semibold text-center text-white leading-tight">
            Sell {position.outcome}
          </h1>
          <p className="text-base text-gray-400 font-medium text-center line-clamp-2">
            {position.market_title}
          </p>
        </div>

        {/* 中间: 收益金额块 */}
        <div className={`${panelBg} rounded-xl p-5 text-center mb-5 border ${isProfit ? 'border-emerald-500/20' : 'border-rose-500/20'}`}>
          <p className="text-xl font-semibold text-gray-300 mb-2">Receive</p>

          <div className="flex items-center justify-center gap-2 mb-2">
            {/* 钞票图标 */}
            <svg className="w-8 h-6" viewBox="0 0 64 40" aria-hidden="true">
              <path d="M6 10 L34 2 L58 10 L30 18 Z" fill={isProfit ? '#4ade80' : '#fda4af'}/>
              <path d="M6 10 L30 18 L30 36 L6 28 Z" fill={isProfit ? '#22c55e' : '#fb7185'}/>
              <path d="M30 18 L58 10 L58 28 L30 36 Z" fill={isProfit ? '#16a34a' : '#f43f5e'}/>
              <circle cx="27" cy="18" r="5" fill={isProfit ? '#86efac' : '#fecdd3'}/>
            </svg>
            <p className={`text-4xl font-extrabold ${amountColor}`}>
              ${sellAmount.toFixed(2)}
            </p>
          </div>

          <p className="text-base text-gray-400 font-semibold">
            Selling {position.shares.toFixed(2)} shares at {(actualSellPrice * 100).toFixed(0)}¢
          </p>

          {/* 盈亏显示 */}
          <div className={`mt-3 pt-3 border-t ${isProfit ? 'border-emerald-500/30' : 'border-rose-500/30'}`}>
            <span className="text-sm text-gray-500">Total P&L: </span>
            <span className={`text-lg font-bold ${amountColor}`}>
              {isProfit ? '+' : ''}${totalPnl.toFixed(2)}
            </span>
          </div>
        </div>

        {/* 价差警告 */}
        {isLargeSpread && (
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <span className="text-sm text-amber-400">
              Low liquidity - spread {((spread || 0) * 100).toFixed(0)}%
            </span>
          </div>
        )}

        {/* 错误提示 */}
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-3 mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
            <span className="text-sm text-rose-400">{error}</span>
          </div>
        )}

        {/* Cash out 按钮 */}
        <button
          onClick={handleSubmit}
          disabled={loading}
          className={`w-full ${btnBg} ${btnHover} ${btnShadow} text-white text-xl font-extrabold py-4 rounded-xl transition-all active:translate-y-[3px] active:shadow-[0_3px_0_#16a34a] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
        >
          {loading && <Loader2 className="w-5 h-5 animate-spin" />}
          Cash out
        </button>

        {/* 取消链接 */}
        <div className="mt-4 text-center">
          <button
            onClick={onClose}
            className="text-lg font-semibold text-gray-400 hover:text-white hover:underline transition-colors"
          >
            {t.manualTrade.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}

// 字体缓存
let fontRegularCache: ArrayBuffer | null = null;
let fontBoldCache: ArrayBuffer | null = null;

// 加载字体 (Regular 和 Bold)
async function loadFonts(): Promise<{ regular: ArrayBuffer; bold: ArrayBuffer }> {
  const [regular, bold] = await Promise.all([
    fontRegularCache || fetch('https://fonts.gstatic.com/s/inter/v13/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMw2boKoduKmMEVuLyfAZ9hjp-Ek-_EeA.woff').then(r => r.arrayBuffer()),
    fontBoldCache || fetch('https://fonts.gstatic.com/s/inter/v13/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMw2boKoduKmMEVuGKYAZ9hjp-Ek-_EeA.woff').then(r => r.arrayBuffer()),
  ]);
  fontRegularCache = regular;
  fontBoldCache = bold;
  return { regular, bold };
}

// SVG 转 PNG
async function svgToPng(svgString: string, width: number, height: number, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context not available'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);

      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas toBlob failed'));
        }
      }, 'image/png');
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load SVG'));
    };

    img.src = url;
  });
}

// 方块纹理 SVG (16x16 格子，左上角有 6x6 白色方块)
const squarePatternSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><rect x='0' y='0' width='6' height='6' fill='white' fill-opacity='0.18'/></svg>`;
const squarePatternDataUrl = `data:image/svg+xml,${encodeURIComponent(squarePatternSvg)}`;

// 创建 Satori 卡片 JSX - 基于用户调教好的设计
function createCardJsx(data: {
  userNickname: string;
  marketTitle: string;
  outcome: string;
  amount: number;
  entryPrice: number;
  shares: number;
  timestamp: number;
}) {
  const toWin = data.shares;
  const isYes = data.outcome === 'Yes';

  return {
    type: 'div',
    props: {
      style: {
        width: '640px',
        height: '320px',
        background: 'linear-gradient(180deg, #1a63ff 0%, #1452f0 100%)',
        padding: '14px 20px 14px',
        borderRadius: '14px',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Inter',
        position: 'relative',
      },
      children: [
        // 方块纹理背景 - 只在边缘显示，中心无纹理
        // 顶部条
        {
          type: 'div',
          props: {
            style: {
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '60px',
              backgroundImage: `url("${squarePatternDataUrl}")`,
              backgroundSize: '16px 16px',
              backgroundRepeat: 'repeat',
              opacity: 0.85,
            },
          },
        },
        // 底部条
        {
          type: 'div',
          props: {
            style: {
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: '50px',
              backgroundImage: `url("${squarePatternDataUrl}")`,
              backgroundSize: '16px 16px',
              backgroundRepeat: 'repeat',
              opacity: 0.85,
            },
          },
        },
        // 左侧条
        {
          type: 'div',
          props: {
            style: {
              position: 'absolute',
              top: '60px',
              left: 0,
              bottom: '50px',
              width: '40px',
              backgroundImage: `url("${squarePatternDataUrl}")`,
              backgroundSize: '16px 16px',
              backgroundRepeat: 'repeat',
              opacity: 0.85,
            },
          },
        },
        // 右侧条
        {
          type: 'div',
          props: {
            style: {
              position: 'absolute',
              top: '60px',
              right: 0,
              bottom: '50px',
              width: '40px',
              backgroundImage: `url("${squarePatternDataUrl}")`,
              backgroundSize: '16px 16px',
              backgroundRepeat: 'repeat',
              opacity: 0.85,
            },
          },
        },
        // 地址标签 (Pill)
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'rgba(0, 0, 0, 0.35)',
              padding: '10px 16px 10px 12px',
              borderRadius: '999px',
              gap: '10px',
              alignSelf: 'flex-start',
            },
            children: [
              // Avatar 渐变圆
              {
                type: 'div',
                props: {
                  style: {
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #c9ffb8 0%, #4fb2ff 55%, #2b2b2b 100%)',
                    flexShrink: 0,
                  },
                },
              },
              // 地址文字
              {
                type: 'span',
                props: {
                  style: {
                    color: 'white',
                    fontSize: '14px',
                    fontWeight: 700,
                    letterSpacing: '0.3px',
                  },
                  children: `${data.userNickname}-${data.timestamp}`,
                },
              },
            ],
          },
        },
        // 白色卡片
        {
          type: 'div',
          props: {
            style: {
              backgroundColor: '#ffffff',
              borderRadius: '10px',
              display: 'flex',
              marginTop: '12px',
              marginBottom: '30px',
              marginLeft: '50px',
              marginRight: '50px',
              flex: 1,
              overflow: 'hidden',
              boxShadow: '0 24px 60px rgba(0,0,0,0.20)',
            },
            children: [
              // 左侧
              {
                type: 'div',
                props: {
                  style: {
                    flex: 1.25,
                    padding: '20px 22px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                  },
                  children: [
                    // Logo
                    {
                      type: 'div',
                      props: {
                        style: {
                          width: '32px',
                          height: '32px',
                          borderRadius: '7px',
                          background: isYes ? '#1b8f52' : '#e24b4b',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
                        },
                        children: {
                          type: 'span',
                          props: {
                            style: { color: 'white', fontSize: '16px', fontWeight: 'bold' },
                            children: '$',
                          },
                        },
                      },
                    },
                    // 标题 (推到底部)
                    {
                      type: 'div',
                      props: {
                        style: {
                          marginTop: 'auto',
                          fontSize: '26px',
                          fontWeight: 700,
                          color: '#0b0f14',
                          lineHeight: 1.1,
                          letterSpacing: '-0.3px',
                        },
                        children: data.marketTitle,
                      },
                    },
                  ],
                },
              },
              // 右侧
              {
                type: 'div',
                props: {
                  style: {
                    flex: 0.9,
                    padding: '14px 22px 18px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    borderLeft: '2px dashed #d9dde3',
                    position: 'relative',
                  },
                  children: [
                    // 上蓝点
                    {
                      type: 'div',
                      props: {
                        style: {
                          position: 'absolute',
                          left: '-8px',
                          top: '-8px',
                          width: '14px',
                          height: '14px',
                          backgroundColor: '#2f6bff',
                          borderRadius: '50%',
                        },
                      },
                    },
                    // 下蓝点
                    {
                      type: 'div',
                      props: {
                        style: {
                          position: 'absolute',
                          left: '-8px',
                          bottom: '-8px',
                          width: '14px',
                          height: '14px',
                          backgroundColor: '#2f6bff',
                          borderRadius: '50%',
                        },
                      },
                    },
                    // Bought No/Yes
                    {
                      type: 'div',
                      props: {
                        style: {
                          fontSize: '22px',
                          fontWeight: 700,
                          color: isYes ? '#1b8f52' : '#e24b4b',
                          letterSpacing: '-0.2px',
                        },
                        children: `Bought ${data.outcome}`,
                      },
                    },
                    // Meta 信息
                    {
                      type: 'div',
                      props: {
                        style: {
                          marginTop: '10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        },
                        children: [
                          // Cost
                          {
                            type: 'div',
                            props: {
                              style: { display: 'flex', justifyContent: 'space-between', fontSize: '12px' },
                              children: [
                                { type: 'span', props: { style: { color: '#9aa3ad', fontWeight: 600 }, children: 'Cost' } },
                                { type: 'span', props: { style: { color: '#0b0f14', fontWeight: 700 }, children: `$${data.amount.toFixed(2)}` } },
                              ],
                            },
                          },
                          // Odds
                          {
                            type: 'div',
                            props: {
                              style: { display: 'flex', justifyContent: 'space-between', fontSize: '12px' },
                              children: [
                                { type: 'span', props: { style: { color: '#9aa3ad', fontWeight: 600 }, children: 'Odds' } },
                                { type: 'span', props: { style: { color: '#0b0f14', fontWeight: 700 }, children: `${(data.entryPrice * 100).toFixed(0)}%` } },
                              ],
                            },
                          },
                        ],
                      },
                    },
                    // 分隔线
                    {
                      type: 'div',
                      props: {
                        style: { height: '1px', backgroundColor: '#e7ebf0', margin: '14px 0 12px' },
                      },
                    },
                    // To Win (推到底部)
                    {
                      type: 'div',
                      props: {
                        style: { marginTop: 'auto', display: 'flex', flexDirection: 'column' },
                        children: [
                          { type: 'div', props: { style: { fontSize: '11px', fontWeight: 600, color: '#9aa3ad' }, children: 'To win' } },
                          { type: 'div', props: { style: { fontSize: '26px', fontWeight: 700, color: '#0b0f14', letterSpacing: '-0.3px', marginTop: '2px' }, children: `$${toWin.toFixed(0)}` } },
                        ],
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
        // 底部 Platform A Logo
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              marginTop: '12px',
              paddingBottom: '2px',
            },
            children: [
              // Platform A 菱形 Logo
              {
                type: 'svg',
                props: {
                  width: 22,
                  height: 22,
                  viewBox: '0 0 24 24',
                  fill: 'none',
                  children: [
                    {
                      type: 'path',
                      props: {
                        d: 'M4 9.5 12 4l8 5.5-8 5.5L4 9.5Z',
                        stroke: '#ffffff',
                        strokeWidth: 2,
                        strokeLinejoin: 'round',
                      },
                    },
                    {
                      type: 'path',
                      props: {
                        d: 'M4 14.5 12 9l8 5.5-8 5.5-8-5.5Z',
                        stroke: '#ffffff',
                        strokeWidth: 2,
                        strokeLinejoin: 'round',
                        opacity: 0.95,
                      },
                    },
                  ],
                },
              },
              {
                type: 'span',
                props: {
                  style: { color: 'white', fontSize: '18px', fontWeight: 700, letterSpacing: '0.2px' },
                  children: 'Platform A',
                },
              },
            ],
          },
        },
      ],
    },
  };
}

const CARD_WIDTH = 640;
const CARD_HEIGHT = 320;

// Share Card Modal - Platform A Ticket Style (Satori 方案)
function ShareCardModal({
  open,
  onClose,
  position,
  userNickname,
  t: _t
}: {
  open: boolean;
  onClose: () => void;
  position: ManualPosition;
  userNickname: string;
  t: any;
}) {
  void _t;
  const [copying, setCopying] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'downloaded' | 'error'>('idle');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generatedBlob, setGeneratedBlob] = useState<Blob | null>(null);
  const [generating, setGenerating] = useState(false);
  const [cardTimestamp] = useState(() => Date.now());

  // 生成预览图片
  useEffect(() => {
    if (!open) return;

    const generatePreview = async () => {
      setGenerating(true);
      try {
        const fonts = await loadFonts();

        const cardData = {
          userNickname,
          marketTitle: position.market_title,
          outcome: position.outcome,
          amount: position.amount,
          entryPrice: position.entry_price,
          shares: position.shares,
          timestamp: cardTimestamp,
        };

        const svg = await satori(createCardJsx(cardData) as any, {
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          fonts: [
            { name: 'Inter', data: fonts.regular, weight: 400, style: 'normal' },
            { name: 'Inter', data: fonts.bold, weight: 700, style: 'normal' },
          ],
        });

        const blob = await svgToPng(svg, CARD_WIDTH, CARD_HEIGHT, 2);
        setGeneratedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
      } catch (err) {
        console.error('Failed to generate preview:', err);
      } finally {
        setGenerating(false);
      }
    };

    generatePreview();

    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [open, position, userNickname, cardTimestamp]);

  const handleCopyImage = async () => {
    if (!generatedBlob) return;
    setCopying(true);
    setCopyStatus('idle');

    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': generatedBlob })
        ]);
        setCopyStatus('copied');
        setTimeout(() => setCopyStatus('idle'), 2000);
      } else {
        // Fallback: download
        const link = document.createElement('a');
        link.download = `position-${position.outcome.toLowerCase()}-${Date.now()}.png`;
        link.href = previewUrl || '';
        link.click();
        setCopyStatus('downloaded');
        setTimeout(() => setCopyStatus('idle'), 2000);
      }
    } catch (err) {
      console.error('Failed to copy image:', err);
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 2000);
    } finally {
      setCopying(false);
    }
  };

  const handleShare = () => {
    const text = `Check out my position on Platform A!`;
    const url = getPlatform AUrl('/');
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#0A0A0F] rounded-xl w-full max-w-[520px] overflow-hidden shadow-2xl border border-white/10">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h2 className="text-lg font-bold text-white">Shill your bag</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-6 h-6 text-gray-400" />
          </button>
        </div>

        {/* Preview Area */}
        <div className="p-4">
          <div className="bg-white/5 rounded-xl flex items-center justify-center min-h-[220px]">
            {generating ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
                <span className="text-sm text-gray-500">生成中...</span>
              </div>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt="Share Card"
                className="max-w-full rounded-xl shadow-lg"
              />
            ) : (
              <span className="text-gray-500">加载失败</span>
            )}
          </div>
        </div>

        {/* Buttons */}
        <div className="flex gap-3 p-4 pt-0">
          <button
            onClick={handleCopyImage}
            disabled={copying || generating || !generatedBlob}
            className={`flex-1 py-3 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
              copyStatus === 'copied'
                ? 'bg-emerald-500/20 text-emerald-400'
                : copyStatus === 'downloaded'
                ? 'bg-blue-500/20 text-blue-400'
                : copyStatus === 'error'
                ? 'bg-red-500/20 text-red-400'
                : 'bg-white/10 hover:bg-white/20 text-gray-300'
            }`}
          >
            {copying ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : copyStatus === 'copied' ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M20,2H10C8.897,2,8,2.897,8,4v4H4c-1.103,0-2,0.897-2,2v10c0,1.103,0.897,2,2,2h10c1.103,0,2-0.897,2-2v-4h4c1.103,0,2-0.897,2-2V4C22,2.897,21.103,2,20,2z M4,20V10h10l0.002,10H4z M20,14h-4v-4c0-1.103-0.897-2-2-2h-4V4h10V14z"/>
              </svg>
            )}
            {copyStatus === 'copied' ? 'Copied!' : copyStatus === 'downloaded' ? 'Downloaded!' : copyStatus === 'error' ? 'Failed' : 'Copy Image'}
          </button>
          <button
            onClick={handleShare}
            className="flex-1 py-3 bg-white/10 hover:bg-white/20 rounded-lg text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M15.2719 1.58655H18.0831L11.9414 8.60612L19.1667 18.1582H13.5094L9.07837 12.3649L4.0083 18.1582H1.19537L7.76454 10.65L0.833344 1.58655H6.63427L10.6395 6.88182L15.2719 1.58655ZM14.2853 16.4755H15.843L5.78784 3.18082H4.11623L14.2853 16.4755Z"/>
            </svg>
            Share
          </button>
        </div>
      </div>
    </div>
  );
}

// Balance Settings Modal
function BalanceSettingsModal({
  open,
  onClose,
  currentBalance,
  onSuccess,
  t
}: {
  open: boolean;
  onClose: () => void;
  currentBalance: number;
  onSuccess: () => void;
  t: any;
}) {
  const [mode, setMode] = useState<'menu' | 'setBalance' | 'resetBalance' | 'clearHistory'>('menu');
  const [newBalance, setNewBalance] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode('menu');
      setNewBalance(currentBalance.toFixed(0));
      setError(null);
    }
  }, [open, currentBalance]);

  const handleSetBalance = async () => {
    const balance = parseFloat(newBalance);
    if (isNaN(balance) || balance < 0) {
      setError(t.manualTrade.invalidBalance || '请输入有效金额');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await manualTradeApi.setBalance(balance);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetBalance = async () => {
    const balance = parseFloat(newBalance);
    if (isNaN(balance) || balance <= 0) {
      setError(t.manualTrade.invalidBalance || '请输入有效金额');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await manualTradeApi.resetBalance(balance);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClearHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      await manualTradeApi.clearHistory();
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-[#0A0A0F] rounded-xl w-full max-w-sm mx-4 p-6 border border-white/10">
        {mode === 'menu' && (
          <>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-white">{t.manualTrade.balanceSettings || '余额设置'}</h3>
              <button onClick={onClose} className="p-1 hover:bg-white/10 rounded-lg transition-colors">
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="space-y-3">
              <button
                onClick={() => setMode('setBalance')}
                className="w-full flex items-center gap-3 p-4 bg-white/5 hover:bg-white/10 rounded-xl transition-colors border border-white/5"
              >
                <div className="p-2 bg-indigo-500/20 rounded-lg">
                  <DollarSign className="w-5 h-5 text-indigo-400" />
                </div>
                <div className="text-left">
                  <div className="font-medium text-white">{t.manualTrade.setBalance || '设置余额'}</div>
                  <div className="text-xs text-gray-500">{t.manualTrade.setBalanceDesc || '直接修改余额，不影响持仓'}</div>
                </div>
              </button>
              <button
                onClick={() => setMode('resetBalance')}
                className="w-full flex items-center gap-3 p-4 bg-white/5 hover:bg-rose-500/10 rounded-xl transition-colors border border-white/5"
              >
                <div className="p-2 bg-rose-500/20 rounded-lg">
                  <RotateCcw className="w-5 h-5 text-rose-400" />
                </div>
                <div className="text-left">
                  <div className="font-medium text-white">{t.manualTrade.resetBalance || '重置账户'}</div>
                  <div className="text-xs text-gray-500">{t.manualTrade.resetBalanceDesc || '清空所有持仓和历史，重新开始'}</div>
                </div>
              </button>
              <button
                onClick={() => setMode('clearHistory')}
                className="w-full flex items-center gap-3 p-4 bg-white/5 hover:bg-amber-500/10 rounded-xl transition-colors border border-white/5"
              >
                <div className="p-2 bg-amber-500/20 rounded-lg">
                  <Trash2 className="w-5 h-5 text-amber-400" />
                </div>
                <div className="text-left">
                  <div className="font-medium text-white">{t.manualTrade.clearHistory || '清除历史'}</div>
                  <div className="text-xs text-gray-500">{t.manualTrade.clearHistoryDesc || '仅删除历史记录，保留余额和统计'}</div>
                </div>
              </button>
            </div>
          </>
        )}

        {mode === 'setBalance' && (
          <>
            <div className="flex items-center gap-3 mb-6">
              <button onClick={() => setMode('menu')} className="p-1 hover:bg-white/10 rounded-lg transition-colors">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <h3 className="text-lg font-semibold text-white">{t.manualTrade.setBalance || '设置余额'}</h3>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  {t.manualTrade.currentBalanceLabel || '当前余额'}: ${currentBalance.toFixed(2)}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                  <input
                    type="number"
                    value={newBalance}
                    onChange={(e) => setNewBalance(e.target.value)}
                    className="w-full pl-8 pr-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder={t.manualTrade.enterNewBalance || '输入新余额'}
                  />
                </div>
              </div>
              {error && (
                <div className="text-sm text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => setMode('menu')}
                  className="flex-1 py-3 text-gray-400 bg-white/5 hover:bg-white/10 rounded-lg font-medium transition-colors"
                >
                  {t.manualTrade.cancel}
                </button>
                <button
                  onClick={handleSetBalance}
                  disabled={loading}
                  className="flex-1 py-3 text-white bg-indigo-500 hover:bg-indigo-600 rounded-lg font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t.manualTrade.confirm || '确认'}
                </button>
              </div>
            </div>
          </>
        )}

        {mode === 'resetBalance' && (
          <>
            <div className="flex items-center gap-3 mb-6">
              <button onClick={() => setMode('menu')} className="p-1 hover:bg-white/10 rounded-lg transition-colors">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <h3 className="text-lg font-semibold text-rose-400">{t.manualTrade.resetBalance || '重置账户'}</h3>
            </div>
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-4 mb-4">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-rose-400">
                  {t.manualTrade.resetWarning || '此操作将清空所有持仓和交易历史，无法恢复！'}
                </div>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  {t.manualTrade.newInitialBalance || '新初始余额'}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                  <input
                    type="number"
                    value={newBalance}
                    onChange={(e) => setNewBalance(e.target.value)}
                    className="w-full pl-8 pr-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white focus:ring-2 focus:ring-rose-500 focus:border-transparent"
                    placeholder="10000"
                  />
                </div>
                <div className="flex gap-2 mt-2">
                  <button onClick={() => setNewBalance('10000')} className="px-3 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">$10,000</button>
                  <button onClick={() => setNewBalance('50000')} className="px-3 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">$50,000</button>
                  <button onClick={() => setNewBalance('100000')} className="px-3 py-1 text-xs bg-white/5 hover:bg-white/10 rounded text-gray-400 transition-colors">$100,000</button>
                </div>
              </div>
              {error && (
                <div className="text-sm text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => setMode('menu')}
                  className="flex-1 py-3 text-gray-400 bg-white/5 hover:bg-white/10 rounded-lg font-medium transition-colors"
                >
                  {t.manualTrade.cancel}
                </button>
                <button
                  onClick={handleResetBalance}
                  disabled={loading}
                  className="flex-1 py-3 text-white bg-rose-500 hover:bg-rose-600 rounded-lg font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t.manualTrade.confirmReset || '确认重置'}
                </button>
              </div>
            </div>
          </>
        )}

        {mode === 'clearHistory' && (
          <>
            <div className="flex items-center gap-3 mb-6">
              <button onClick={() => setMode('menu')} className="p-1 hover:bg-white/10 rounded-lg transition-colors">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <h3 className="text-lg font-semibold text-amber-400">{t.manualTrade.clearHistory || '清除历史'}</h3>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4 mb-4">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-amber-400">
                  {t.manualTrade.clearHistoryWarning || '将删除所有已平仓的历史记录，当前余额和持仓不受影响'}
                </div>
              </div>
            </div>
            <div className="space-y-4">
              {error && (
                <div className="text-sm text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => setMode('menu')}
                  className="flex-1 py-3 text-gray-400 bg-white/5 hover:bg-white/10 rounded-lg font-medium transition-colors"
                >
                  {t.manualTrade.cancel}
                </button>
                <button
                  onClick={handleClearHistory}
                  disabled={loading}
                  className="flex-1 py-3 text-white bg-amber-500 hover:bg-amber-600 rounded-lg font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t.manualTrade.confirmClear || '确认清除'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Position Card Component
function PositionCard({
  position,
  onRefresh,
  userNickname,
  t
}: {
  position: ManualPosition;
  onRefresh: () => void;
  userNickname: string;
  t: any;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [showReduce, setShowReduce] = useState(false);
  const [showClose, setShowClose] = useState(false);
  const [showShare, setShowShare] = useState(false);

  // 订单簿价格数据
  const [orderbookData, setOrderbookData] = useState<{
    bestBid?: number;
    bestAsk?: number;
    spread?: number;
  }>({});
  const [, setLoadingOrderbook] = useState(false); // eslint-disable-line

  const pnlPercent = position.amount > 0 ? (position.unrealized_pnl / position.amount) * 100 : 0;
  const currentValue = position.shares * position.current_price;

  // 获取订单簿数据
  const fetchOrderbookData = async () => {
    // 只对 Platform A 获取订单簿数据
    if (position.platform?.toLowerCase() === 'platform_a' && position.market_slug) {
      setLoadingOrderbook(true);
      try {
        const res = await marketApi.marketDetail.getMarketDetail(position.market_slug);
        if (res) {
          setOrderbookData({
            bestBid: res.best_bid,
            bestAsk: res.best_ask,
            spread: res.spread,
          });
        }
      } catch (e) {
        console.error('Failed to fetch orderbook:', e);
      } finally {
        setLoadingOrderbook(false);
      }
    }
  };

  // 打开加仓模态框时获取订单簿数据
  const handleOpenAdd = async () => {
    setShowAdd(true);
    await fetchOrderbookData();
  };

  // 打开减仓模态框时获取订单簿数据
  const handleOpenReduce = async () => {
    setShowReduce(true);
    await fetchOrderbookData();
  };

  // 打开平仓模态框时获取订单簿数据
  const handleOpenClose = async () => {
    setShowClose(true);
    await fetchOrderbookData();
  };

  return (
    <div className="bg-white/5 rounded-xl border border-white/10 p-4 hover:bg-white/[0.07] transition-colors">
      {/* Header */}
      <div className="flex items-start gap-3 mb-3">
        {position.market_image && (
          <img
            src={position.market_image}
            alt=""
            className="w-12 h-12 rounded-lg object-cover"
          />
        )}
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-sm text-white line-clamp-2 mb-1">
            {position.market_title}
          </h3>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 text-xs font-medium rounded ${
              position.outcome === 'Yes'
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-rose-500/20 text-rose-400'
            }`}>
              {position.outcome}
            </span>
            <span className="text-xs text-gray-500">{position.platform}</span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="bg-white/5 rounded-lg p-2">
          <div className="text-xs text-gray-500">{t.manualTrade.entryCurrentPrice}</div>
          <div className="font-medium text-sm text-white">
            {(position.entry_price * 100).toFixed(1)}% / {(position.current_price * 100).toFixed(1)}%
          </div>
        </div>
        <div className="bg-white/5 rounded-lg p-2">
          <div className="text-xs text-gray-500">{t.manualTrade.amountValue}</div>
          <div className="font-medium text-sm text-white">
            ${position.amount.toFixed(2)} / ${currentValue.toFixed(2)}
          </div>
        </div>
      </div>

      {/* P&L */}
      <div className={`rounded-lg p-3 mb-3 ${position.unrealized_pnl >= 0 ? 'bg-emerald-500/10 border border-emerald-500/20' : 'bg-rose-500/10 border border-rose-500/20'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {position.unrealized_pnl >= 0 ? (
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            ) : (
              <TrendingDown className="w-5 h-5 text-rose-400" />
            )}
            <span className="text-sm text-gray-400">{t.manualTrade.unrealizedPnl}</span>
          </div>
          <div className="text-right">
            <div className={`font-bold ${position.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {position.unrealized_pnl >= 0 ? '+' : ''}${position.unrealized_pnl.toFixed(2)}
            </div>
            <div className={`text-xs ${pnlPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {pnlPercent >= 0 ? '+' : ''}{pnlPercent.toFixed(1)}%
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={handleOpenAdd}
          className="flex-1 py-2 text-xs font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg flex items-center justify-center gap-1 transition-colors"
        >
          <Plus className="w-4 h-4" />
          {t.manualTrade.add}
        </button>
        <button
          onClick={handleOpenReduce}
          className="flex-1 py-2 text-xs font-medium text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 rounded-lg flex items-center justify-center gap-1 transition-colors"
        >
          <Minus className="w-4 h-4" />
          {t.manualTrade.reduce}
        </button>
        <button
          onClick={handleOpenClose}
          className="flex-1 py-2 text-xs font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 rounded-lg flex items-center justify-center gap-1 transition-colors"
        >
          <X className="w-4 h-4" />
          {t.manualTrade.close}
        </button>
        <button
          onClick={() => setShowShare(true)}
          className="py-2 px-3 text-xs font-medium text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 rounded-lg transition-colors"
          title="Share"
        >
          <Share2 className="w-4 h-4" />
        </button>
        {position.market_slug && (
          <Link
            to={`/market/platform_a/${position.condition_id}`}
            className="py-2 px-3 text-xs font-medium text-gray-400 bg-white/5 hover:bg-white/10 rounded-lg transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
          </Link>
        )}
      </div>

      {/* Modals */}
      <AddPositionModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        position={position}
        onSuccess={onRefresh}
        t={t}
        bestBid={orderbookData.bestBid}
        bestAsk={orderbookData.bestAsk}
        spread={orderbookData.spread}
      />
      <ReducePositionModal
        open={showReduce}
        onClose={() => setShowReduce(false)}
        position={position}
        onSuccess={onRefresh}
        t={t}
        bestBid={orderbookData.bestBid}
        bestAsk={orderbookData.bestAsk}
        spread={orderbookData.spread}
      />
      <ClosePositionModal
        open={showClose}
        onClose={() => setShowClose(false)}
        position={position}
        onSuccess={onRefresh}
        t={t}
        bestBid={orderbookData.bestBid}
        bestAsk={orderbookData.bestAsk}
        spread={orderbookData.spread}
      />
      <ShareCardModal
        open={showShare}
        onClose={() => setShowShare(false)}
        position={position}
        userNickname={userNickname}
        t={t}
      />
    </div>
  );
}

// Main Page Component
export default function ManualPositions() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [positions, setPositions] = useState<ManualPosition[]>([]);
  const [summary, setSummary] = useState({
    total_invested: 0,
    total_value: 0,
    total_unrealized_pnl: 0,
    total_pnl_percent: 0,
    position_count: 0
  });
  const [userBalance, setUserBalance] = useState(0);
  const [userNickname, setUserNickname] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'positions' | 'history'>('positions');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'Yes' | 'No'>('all');

  // Settlement notification state
  const [settlementResults, setSettlementResults] = useState<Array<{
    market_title: string;
    outcome: string;
    winner: string;
    user_won: boolean;
    pnl: number;
  }> | null>(null);

  // Filtered positions
  const filteredPositions = useMemo(() => {
    return positions.filter(p => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (!p.market_title.toLowerCase().includes(query)) {
          return false;
        }
      }
      // Outcome filter
      if (outcomeFilter !== 'all' && p.outcome !== outcomeFilter) {
        return false;
      }
      return true;
    });
  }, [positions, searchQuery, outcomeFilter]);

  const fetchData = async (showSettlement = true) => {
    if (!simTradeApi.isLoggedIn()) {
      setIsLoggedIn(false);
      setLoading(false);
      return;
    }

    setIsLoggedIn(true);
    setLoading(true);

    try {
      // Get user info
      const userInfo = await simTradeApi.getMe();
      setUserNickname(userInfo.user.nickname);

      const data = await manualTradeApi.getPositions('open');
      setPositions(data.positions);
      setSummary(data.summary);
      setUserBalance(data.user_balance);

      // 检查是否有自动结算的持仓
      if (showSettlement && data.auto_settled && data.auto_settled.count > 0) {
        setSettlementResults(data.auto_settled.results);
      }
    } catch (err) {
      console.error('Failed to fetch positions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    // 每 10 秒自动刷新持仓数据（后端会实时获取最新价格和自动结算）
    const interval = setInterval(() => {
      if (simTradeApi.isLoggedIn()) {
        // 静默刷新，不显示 loading
        manualTradeApi.getPositions('open')
          .then(data => {
            setPositions(data.positions);
            setSummary(data.summary);
            setUserBalance(data.user_balance);

            // 静默刷新时也检查是否有自动结算
            if (data.auto_settled && data.auto_settled.count > 0) {
              setSettlementResults(data.auto_settled.results);
            }
          })
          .catch(console.error);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  if (!isLoggedIn) {
    return (
      <SimTradeLoginModal
        onComplete={() => {
          setIsLoggedIn(true);
          fetchData(true);
          window.dispatchEvent(new CustomEvent('simTradeLoginChanged'));
        }}
        onClose={() => navigate('/markets')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Settlement Toast */}
      {settlementResults && (
        <SettlementToast
          results={settlementResults}
          onClose={() => setSettlementResults(null)}
        />
      )}

      {/* Balance Settings Modal */}
      <BalanceSettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        currentBalance={userBalance}
        onSuccess={() => fetchData(false)}
        t={t}
      />

      {/* Header */}
      <div className="bg-white/5 rounded-xl border border-white/10 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Package className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{t.manualTrade.title}</h1>
              <p className="text-sm text-gray-400">{t.manualTrade.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              title={t.manualTrade.balanceSettings || '余额设置'}
            >
              <Settings className="w-5 h-5 text-gray-400" />
            </button>
            <button
              onClick={() => fetchData()}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-5 h-5 text-gray-400 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-white/5 rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-gray-500" />
              <span className="text-xs text-gray-500">{t.manualTrade.invested}</span>
            </div>
            <div className="text-xl font-bold text-white">
              ${summary.total_invested.toFixed(2)}
            </div>
          </div>

          <div className="bg-white/5 rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-2 mb-2">
              <BarChart3 className="w-4 h-4 text-gray-500" />
              <span className="text-xs text-gray-500">{t.manualTrade.value}</span>
            </div>
            <div className="text-xl font-bold text-white">
              ${summary.total_value.toFixed(2)}
            </div>
          </div>

          <div className={`rounded-xl p-4 border ${summary.total_unrealized_pnl >= 0 ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-rose-500/10 border-rose-500/20'}`}>
            <div className="flex items-center gap-2 mb-2">
              {summary.total_unrealized_pnl >= 0 ? (
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-400" />
              )}
              <span className="text-xs text-gray-500">{t.manualTrade.pnl}</span>
            </div>
            <div className={`text-xl font-bold ${summary.total_unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {summary.total_unrealized_pnl >= 0 ? '+' : ''}${summary.total_unrealized_pnl.toFixed(2)}
            </div>
            <div className={`text-xs ${summary.total_pnl_percent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {summary.total_pnl_percent >= 0 ? '+' : ''}{summary.total_pnl_percent.toFixed(1)}%
            </div>
          </div>

          <div className="bg-white/5 rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-2 mb-2">
              <Package className="w-4 h-4 text-gray-500" />
              <span className="text-xs text-gray-500">{t.manualTrade.positions}</span>
            </div>
            <div className="text-xl font-bold text-white">
              {summary.position_count}
            </div>
          </div>

          <div className="bg-indigo-500/10 rounded-xl p-4 border border-indigo-500/20">
            <div className="flex items-center gap-2 mb-2">
              <Wallet className="w-4 h-4 text-indigo-400" />
              <span className="text-xs text-gray-500">{t.manualTrade.balance}</span>
            </div>
            <div className="text-xl font-bold text-indigo-400">
              ${userBalance.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Tab Buttons */}
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('positions')}
            className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'positions'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
            }`}
          >
            <Package className="w-4 h-4" />
            {t.manualTrade.openPositions} ({filteredPositions.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'history'
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30'
                : 'bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10'
            }`}
          >
            <History className="w-4 h-4" />
            {t.manualTrade.history}
          </button>
        </div>

        {/* Filters - only show for positions tab */}
        {activeTab === 'positions' && (
          <div className="flex flex-1 flex-wrap items-center gap-3 ml-auto">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px] max-w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.manualTrade.searchPlaceholder}
                className="w-full pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Outcome Filter */}
            <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg p-1">
              <button
                onClick={() => setOutcomeFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  outcomeFilter === 'all'
                    ? 'bg-white/20 text-white'
                    : 'text-gray-400 hover:bg-white/10'
                }`}
              >
                {t.manualTrade.all}
              </button>
              <button
                onClick={() => setOutcomeFilter('Yes')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  outcomeFilter === 'Yes'
                    ? 'bg-emerald-500 text-white'
                    : 'text-emerald-400 hover:bg-emerald-500/20'
                }`}
              >
                Yes
              </button>
              <button
                onClick={() => setOutcomeFilter('No')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  outcomeFilter === 'No'
                    ? 'bg-rose-500 text-white'
                    : 'text-rose-400 hover:bg-rose-500/20'
                }`}
              >
                No
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      ) : activeTab === 'positions' ? (
        filteredPositions.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredPositions.map((position) => (
              <PositionCard
                key={position.id}
                position={position}
                onRefresh={fetchData}
                userNickname={userNickname}
                t={t}
              />
            ))}
          </div>
        ) : positions.length > 0 ? (
          // Has positions but filtered to empty
          <div className="text-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
              <Search className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">{t.manualTrade.noMatchingPositions}</h3>
            <p className="text-gray-500 mb-4">{t.manualTrade.tryAdjustingFilters}</p>
            <button
              onClick={() => { setSearchQuery(''); setOutcomeFilter('all'); }}
              className="inline-flex items-center gap-2 px-6 py-3 bg-white/5 text-gray-300 rounded-lg hover:bg-white/10 border border-white/10 transition-colors"
            >
              {t.manualTrade.clearFilters}
            </button>
          </div>
        ) : (
          // No positions at all
          <div className="text-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
              <Package className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">{t.manualTrade.noOpenPositions}</h3>
            <p className="text-gray-500 mb-4">{t.manualTrade.startTrading}</p>
            <Link
              to="/markets"
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg hover:from-indigo-600 hover:to-purple-700 transition-all shadow-lg shadow-indigo-500/30"
            >
              {t.manualTrade.browseMarkets}
            </Link>
          </div>
        )
      ) : (
        <HistoryTab t={t} />
      )}
    </div>
  );
}

// History Tab Component
function HistoryTab({ t }: { t: any }) {
  const [subTab, setSubTab] = useState<'closed' | 'trades'>('trades');
  const [history, setHistory] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // 分页状态
  const PAGE_SIZE = 30;
  const [tradesPage, setTradesPage] = useState(1);
  const [tradesTotal, setTradesTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);

  // 获取交易明细
  const fetchTrades = async (page: number) => {
    try {
      const data = await manualTradeApi.getTrades(undefined, page, PAGE_SIZE);
      setTrades(data.trades);
      setTradesTotal(data.total);
    } catch (e) {
      console.error(e);
    }
  };

  // 获取已平仓记录
  const fetchHistory = async (page: number) => {
    try {
      const data = await manualTradeApi.getHistory(page, PAGE_SIZE);
      setHistory(data.history);
      setHistoryTotal(data.total);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        await Promise.all([
          fetchTrades(1),
          fetchHistory(1)
        ]);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // 交易明细翻页
  const handleTradesPageChange = async (newPage: number) => {
    setTradesPage(newPage);
    await fetchTrades(newPage);
  };

  // 已平仓翻页
  const handleHistoryPageChange = async (newPage: number) => {
    setHistoryPage(newPage);
    await fetchHistory(newPage);
  };

  const tradesTotalPages = Math.ceil(tradesTotal / PAGE_SIZE);
  const historyTotalPages = Math.ceil(historyTotal / PAGE_SIZE);

  // 操作类型映射
  const actionLabels: Record<string, { label: string; color: string }> = {
    buy: { label: '买入', color: 'bg-emerald-500/20 text-emerald-400' },
    add: { label: '加仓', color: 'bg-blue-500/20 text-blue-400' },
    reduce: { label: '减仓', color: 'bg-amber-500/20 text-amber-400' },
    close: { label: '平仓', color: 'bg-rose-500/20 text-rose-400' },
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setSubTab('trades')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            subTab === 'trades'
              ? 'bg-indigo-500 text-white'
              : 'bg-white/5 text-gray-400 hover:bg-white/10'
          }`}
        >
          交易明细 ({trades.length})
        </button>
        <button
          onClick={() => setSubTab('closed')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            subTab === 'closed'
              ? 'bg-indigo-500 text-white'
              : 'bg-white/5 text-gray-400 hover:bg-white/10'
          }`}
        >
          已平仓 ({history.length})
        </button>
      </div>

      {/* Trades Tab */}
      {subTab === 'trades' && (
        trades.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
              <History className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-lg font-medium text-gray-300">暂无交易记录</h3>
            <p className="text-gray-500">买入、加仓、减仓、平仓记录会显示在这里</p>
          </div>
        ) : (
          <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
            <table className="w-full">
              <thead className="bg-white/5">
                <tr className="text-xs text-gray-500 uppercase">
                  <th className="text-left p-4">市场</th>
                  <th className="text-left p-4">操作</th>
                  <th className="text-right p-4">股数</th>
                  <th className="text-right p-4">价格</th>
                  <th className="text-right p-4">金额</th>
                  <th className="text-right p-4">盈亏</th>
                  <th className="text-right p-4">时间</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((item) => {
                  const actionInfo = actionLabels[item.action] || { label: item.action, color: 'bg-gray-500/20 text-gray-400' };
                  return (
                    <tr key={item.id} className="border-t border-white/5 hover:bg-white/5 transition-colors">
                      <td className="p-4 text-sm font-medium text-white max-w-[180px] truncate">
                        {item.market_title}
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 text-xs font-medium rounded ${actionInfo.color}`}>
                          {actionInfo.label}
                        </span>
                      </td>
                      <td className="p-4 text-right text-sm text-gray-400">
                        {item.shares.toFixed(2)}
                      </td>
                      <td className="p-4 text-right text-sm text-gray-400">
                        {(item.price * 100).toFixed(1)}¢
                      </td>
                      <td className="p-4 text-right text-sm text-gray-400">
                        ${item.amount.toFixed(2)}
                      </td>
                      <td className={`p-4 text-right text-sm font-medium ${
                        item.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {item.realized_pnl !== 0 ? (item.realized_pnl >= 0 ? '+' : '') + '$' + item.realized_pnl.toFixed(2) : '-'}
                      </td>
                      <td className="p-4 text-right text-xs text-gray-500">
                        {new Date(item.created_at).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {/* 交易明细分页 */}
            {tradesTotalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-white/5">
                <span className="text-sm text-gray-500">
                  共 {tradesTotal} 条记录，第 {tradesPage}/{tradesTotalPages} 页
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleTradesPageChange(tradesPage - 1)}
                    disabled={tradesPage <= 1}
                    className="px-3 py-1 text-sm rounded bg-white/5 text-gray-400 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    上一页
                  </button>
                  <button
                    onClick={() => handleTradesPageChange(tradesPage + 1)}
                    disabled={tradesPage >= tradesTotalPages}
                    className="px-3 py-1 text-sm rounded bg-white/5 text-gray-400 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    下一页
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* Closed Positions Tab */}
      {subTab === 'closed' && (
        history.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
              <History className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-lg font-medium text-gray-300">{t.manualTrade.noHistory}</h3>
            <p className="text-gray-500">{t.manualTrade.closedPositionsHere}</p>
          </div>
        ) : (
          <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
            <table className="w-full">
              <thead className="bg-white/5">
                <tr className="text-xs text-gray-500 uppercase">
                  <th className="text-left p-4">{t.manualTrade.market}</th>
                  <th className="text-left p-4">{t.manualTrade.outcome}</th>
                  <th className="text-right p-4">{t.manualTrade.entry}</th>
                  <th className="text-right p-4">{t.manualTrade.exit}</th>
                  <th className="text-right p-4">{t.manualTrade.pnl}</th>
                  <th className="text-right p-4">{t.manualTrade.date}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id} className="border-t border-white/5 hover:bg-white/5 transition-colors">
                    <td className="p-4 text-sm font-medium text-white max-w-[200px] truncate">
                      {item.market_title}
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                        item.outcome === 'Yes'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {item.outcome}
                      </span>
                    </td>
                    <td className="p-4 text-right text-sm text-gray-400">
                      {(item.entry_price * 100).toFixed(1)}%
                    </td>
                    <td className="p-4 text-right text-sm text-gray-400">
                      {(item.close_price * 100).toFixed(1)}%
                    </td>
                    <td className={`p-4 text-right text-sm font-medium ${
                      item.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                      {item.realized_pnl >= 0 ? '+' : ''}${item.realized_pnl.toFixed(2)}
                    </td>
                    <td className="p-4 text-right text-xs text-gray-500">
                      {new Date(item.close_time).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* 已平仓分页 */}
            {historyTotalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-white/5">
                <span className="text-sm text-gray-500">
                  共 {historyTotal} 条记录，第 {historyPage}/{historyTotalPages} 页
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleHistoryPageChange(historyPage - 1)}
                    disabled={historyPage <= 1}
                    className="px-3 py-1 text-sm rounded bg-white/5 text-gray-400 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    上一页
                  </button>
                  <button
                    onClick={() => handleHistoryPageChange(historyPage + 1)}
                    disabled={historyPage >= historyTotalPages}
                    className="px-3 py-1 text-sm rounded bg-white/5 text-gray-400 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    下一页
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
