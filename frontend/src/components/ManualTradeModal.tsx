import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, TrendingUp, TrendingDown, Loader2, AlertCircle, Info } from 'lucide-react';
import type { Market } from '../api';
import { manualTradeApi, simTradeApi } from '../api';
import { useLanguage } from '../i18n';

// Validation result type
interface ValidationResult {
  valid: boolean;
  reason: string;
  market_price: number | null;
  slippage_percent: number | null;
  avg_price: number | null;
  total_shares: number | null;
  warning: string | null;
  liquidity_ok: boolean;
}

interface ManualTradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  market: Market;
  onSuccess?: () => void;
  // 订单簿实际价格
  bestBid?: number;
  bestAsk?: number;
  spread?: number;
}

// 判断是否是"正向"outcome（Yes, Up 等）
function isPositiveOutcome(name: string): boolean {
  const lower = name.toLowerCase();
  return lower === 'yes' || lower === 'up';
}

// 判断是否是"负向"outcome（No, Down 等）
function isNegativeOutcome(name: string): boolean {
  const lower = name.toLowerCase();
  return lower === 'no' || lower === 'down';
}

export default function ManualTradeModal({ open, onOpenChange, market, onSuccess, bestBid, bestAsk, spread }: ManualTradeModalProps) {
  const { t } = useLanguage();
  const [selectedOutcomeIndex, setSelectedOutcomeIndex] = useState<number>(0);
  const [amount, setAmount] = useState<string>('10');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState<number | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Validation state
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const validateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 动态获取 outcomes（支持 Yes/No, Up/Down 等）
  const outcomes = useMemo(() => {
    const rawOutcomes = market.outcomes || [];
    if (rawOutcomes.length >= 2) {
      return rawOutcomes;
    }
    // 默认 Yes/No
    return [
      { name: 'Yes', price: 0.5, token_id: '' },
      { name: 'No', price: 0.5, token_id: '' }
    ];
  }, [market.outcomes]);

  const selectedOutcome = outcomes[selectedOutcomeIndex] || outcomes[0];

  // Get prices from market outcomes (显示价格)
  const displayFirstPrice = outcomes[0]?.price || 0.5;
  const displaySecondPrice = outcomes[1]?.price || 0.5;

  // 实际订单簿价格 (用于下单)
  const hasOrderbookPrices = bestBid !== undefined && bestAsk !== undefined;
  // 第一个 outcome（Yes/Up）用 Ask 价买入
  const actualFirstPrice = hasOrderbookPrices ? bestAsk! : displayFirstPrice;
  // 第二个 outcome（No/Down）用 1-Bid 价买入
  const actualSecondPrice = hasOrderbookPrices ? (1 - bestBid!) : displaySecondPrice;

  // 显示用的价格和实际下单价格
  const currentPrice = selectedOutcomeIndex === 0 ? actualFirstPrice : actualSecondPrice;
  const displayPrice = selectedOutcomeIndex === 0 ? displayFirstPrice : displaySecondPrice;

  // 价差警告
  const isLargeSpread = spread !== undefined && spread > 0.1;
  const isVeryLargeSpread = spread !== undefined && spread > 0.5;
  const hasPriceDiscrepancy = hasOrderbookPrices && Math.abs(currentPrice - displayPrice) > 0.05;

  // Calculate shares
  const amountNum = parseFloat(amount) || 0;
  const shares = amountNum > 0 && currentPrice > 0 ? amountNum / currentPrice : 0;

  // Get token_id for the selected outcome
  const getTokenId = () => {
    return selectedOutcome?.token_id || '';
  };

  // Check login status and get balance
  useEffect(() => {
    if (open) {
      const loggedIn = simTradeApi.isLoggedIn();
      setIsLoggedIn(loggedIn);
      if (loggedIn) {
        simTradeApi.getMe()
          .then(data => setUserBalance(data.user.current_balance))
          .catch(() => setUserBalance(null));
      }
    }
  }, [open]);

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setSelectedOutcomeIndex(0);
      setAmount('10');
      setError(null);
      setValidation(null);
    }
  }, [open]);

  // Validate trade (debounced)
  const validateTrade = useCallback(async (tokenId: string, price: number, amountValue: number, outcome: string) => {
    if (!tokenId || amountValue <= 0 || market.platform.toLowerCase() !== 'platform_a') {
      setValidation(null);
      return;
    }

    setValidating(true);
    try {
      const result = await manualTradeApi.validateTrade({
        token_id: tokenId,
        price: price,
        amount: amountValue,
        outcome: outcome,
      });

      setValidation({
        valid: result.valid,
        reason: result.reason,
        market_price: result.market_price,
        slippage_percent: result.fill_simulation?.slippage_percent || null,
        avg_price: result.fill_simulation?.avg_price || null,
        total_shares: result.fill_simulation?.total_shares || null,
        warning: result.fill_simulation?.warning || null,
        liquidity_ok: result.liquidity_ok,
      });
    } catch (err) {
      // Validation failed, but we can still proceed with manual price
      setValidation(null);
    } finally {
      setValidating(false);
    }
  }, [market.platform]);

  // Trigger validation when amount or outcome changes (debounced)
  useEffect(() => {
    if (!open) return;

    if (validateTimeoutRef.current) {
      clearTimeout(validateTimeoutRef.current);
    }

    const tokenId = selectedOutcome?.token_id || '';
    const amountValue = parseFloat(amount) || 0;
    const outcomeName = selectedOutcome?.name || 'Yes';

    console.log('[ManualTrade] Validation check:', { tokenId: tokenId?.slice(0, 20), amountValue, platform: market.platform });

    if (tokenId && amountValue > 0) {
      validateTimeoutRef.current = setTimeout(() => {
        console.log('[ManualTrade] Calling validateTrade...');
        validateTrade(tokenId, currentPrice, amountValue, outcomeName);
      }, 500); // 500ms debounce
    } else {
      setValidation(null);
    }

    return () => {
      if (validateTimeoutRef.current) {
        clearTimeout(validateTimeoutRef.current);
      }
    };
  }, [open, amount, selectedOutcome, currentPrice, validateTrade, market.platform]);

  const handleSubmit = async () => {
    if (!isLoggedIn) {
      setError(t.simTrade.loginFirst);
      return;
    }

    if (amountNum <= 0) {
      setError(t.simTrade.amountMustBePositive);
      return;
    }

    if (userBalance !== null && amountNum > userBalance) {
      setError(`${t.simTrade.insufficientBalance}: $${userBalance.toFixed(2)}`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await manualTradeApi.openPosition({
        platform: market.platform.toLowerCase(),
        condition_id: market.condition_id || market.id,
        token_id: getTokenId(),
        market_slug: market.slug || market.id,
        market_title: market.title,
        market_image: market.image_url || '',
        outcome: selectedOutcome?.name || 'Yes',
        amount: amountNum,
        price: currentPrice,
      });

      onOpenChange(false);
      onSuccess?.();
    } catch (err: any) {
      setError(err.message || t.simTrade.openFailed);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-white/10 rounded-xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h2 className="text-lg font-semibold text-white">{t.simTrade.title}</h2>
          <button
            onClick={() => onOpenChange(false)}
            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Market Info */}
          <div className="flex gap-3">
            {market.image_url && (
              <img
                src={market.image_url}
                alt={market.title}
                className="w-12 h-12 rounded-lg object-cover"
              />
            )}
            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-sm text-white line-clamp-2">
                {market.title}
              </h3>
              <span className="text-xs text-gray-400">{market.platform}</span>
            </div>
          </div>

          {/* Large Spread Warning */}
          {isLargeSpread && (
            <div className={`rounded-lg p-3 flex items-start gap-2 ${isVeryLargeSpread ? 'bg-rose-500/10 border border-rose-500/30' : 'bg-amber-500/10 border border-amber-500/30'}`}>
              <AlertCircle className={`w-5 h-5 flex-shrink-0 ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`} />
              <div>
                <div className={`text-sm font-medium ${isVeryLargeSpread ? 'text-rose-400' : 'text-amber-400'}`}>
                  {isVeryLargeSpread ? '⚠️ 极低流动性' : '⚠️ 低流动性'}
                </div>
                <div className={`text-xs ${isVeryLargeSpread ? 'text-rose-400/80' : 'text-amber-400/80'}`}>
                  价差 {((spread || 0) * 100).toFixed(0)}%，实际买入价格可能与显示价格差异较大
                </div>
              </div>
            </div>
          )}

          {/* Outcome Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              {t.simTrade.selectOutcome}
            </label>
            <div className="grid grid-cols-2 gap-3">
              {outcomes.slice(0, 2).map((outcome, index) => {
                const isSelected = selectedOutcomeIndex === index;
                const isPositive = isPositiveOutcome(outcome.name);
                const isNegative = isNegativeOutcome(outcome.name);
                const price = index === 0 ? displayFirstPrice : displaySecondPrice;

                // 颜色逻辑：正向(Yes/Up)用绿色，负向(No/Down)用红色
                const activeColor = isPositive ? 'emerald' : isNegative ? 'rose' : (index === 0 ? 'emerald' : 'rose');
                const IconComponent = isPositive ? TrendingUp : TrendingDown;

                return (
                  <button
                    key={outcome.name}
                    onClick={() => setSelectedOutcomeIndex(index)}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      isSelected
                        ? `border-${activeColor}-500 bg-${activeColor}-500/10`
                        : 'border-white/10 hover:border-white/20 bg-white/5'
                    }`}
                    style={isSelected ? {
                      borderColor: activeColor === 'emerald' ? '#10b981' : '#f43f5e',
                      backgroundColor: activeColor === 'emerald' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)'
                    } : {}}
                  >
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <IconComponent
                        className={`w-5 h-5 ${isSelected ? (activeColor === 'emerald' ? 'text-emerald-400' : 'text-rose-400') : 'text-gray-500'}`}
                      />
                      <span
                        className={`font-bold text-lg ${isSelected ? (activeColor === 'emerald' ? 'text-emerald-400' : 'text-rose-400') : 'text-gray-400'}`}
                      >
                        {outcome.name}
                      </span>
                    </div>
                    <div
                      className={`text-2xl font-bold ${isSelected ? (activeColor === 'emerald' ? 'text-emerald-400' : 'text-rose-400') : 'text-gray-300'}`}
                    >
                      {(price * 100).toFixed(1)}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-300">
                {t.simTrade.amount}
              </label>
              {userBalance !== null && (
                <span className="text-xs text-gray-400">
                  {t.simTrade.balance}: ${userBalance.toFixed(2)}
                </span>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-8 pr-4 py-3 border border-white/10 bg-white/5 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-lg font-medium text-white"
                placeholder="0.00"
                min="0"
                step="1"
              />
            </div>
            {/* Quick amount buttons */}
            <div className="flex gap-2 mt-2">
              {[10, 25, 50, 100].map((val) => (
                <button
                  key={val}
                  onClick={() => setAmount(val.toString())}
                  className="flex-1 py-1.5 text-xs font-medium text-gray-300 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
                >
                  ${val}
                </button>
              ))}
            </div>
          </div>

          {/* Calculation Summary */}
          <div className="bg-white/5 rounded-lg p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">{t.simTrade.price}</span>
              <div className="text-right">
                <span className="font-medium text-white">
                  {(currentPrice * 100).toFixed(1)}¢
                </span>
                {hasPriceDiscrepancy && (
                  <div className="text-xs text-amber-400">
                    显示价 {(displayPrice * 100).toFixed(1)}¢ → 实际 {(currentPrice * 100).toFixed(1)}¢
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">{t.simTrade.shares}</span>
              <span className="font-medium text-white">
                {validation?.total_shares ? validation.total_shares.toFixed(2) : shares.toFixed(2)}
              </span>
            </div>

            {/* Slippage Info from Orderbook Validation */}
            {validating && (
              <div className="flex items-center gap-2 text-xs text-gray-400">
                <Loader2 className="w-3 h-3 animate-spin" />
                验证订单簿...
              </div>
            )}
            {validation && !validating && (
              <div className="border-t border-white/10 pt-2 mt-2 space-y-1">
                {validation.avg_price && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400 flex items-center gap-1">
                      <Info className="w-3 h-3" />
                      模拟成交价
                    </span>
                    <span className="font-medium text-white">
                      {(validation.avg_price * 100).toFixed(2)}¢
                    </span>
                  </div>
                )}
                {validation.slippage_percent !== null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">滑点</span>
                    <span className={`font-medium ${
                      validation.slippage_percent > 5 ? 'text-rose-400' :
                      validation.slippage_percent > 2 ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      {validation.slippage_percent.toFixed(2)}%
                    </span>
                  </div>
                )}
                {validation.warning && (
                  <div className="text-xs text-amber-400 bg-amber-500/10 rounded p-1.5 mt-1">
                    ⚠️ {validation.warning}
                  </div>
                )}
                {!validation.liquidity_ok && (
                  <div className="text-xs text-rose-400 bg-rose-500/10 rounded p-1.5 mt-1">
                    ⚠️ 流动性不足
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-white/10 pt-2 mt-2">
              <div className="flex justify-between">
                <span className="text-gray-400">{t.simTrade.toWin}</span>
                <span className="font-bold text-lg text-emerald-400">
                  ${(validation?.total_shares || shares).toFixed(2)}
                </span>
              </div>
              <div className="text-xs text-gray-500 text-right">
                +${((validation?.total_shares || shares) - amountNum).toFixed(2)} {t.simTrade.potentialProfit}
              </div>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 text-red-400 rounded-lg text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Not Logged In Warning */}
          {!isLoggedIn && (
            <div className="flex items-center gap-2 p-3 bg-amber-500/10 text-amber-400 rounded-lg text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{t.simTrade.loginFirst}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10">
          {(() => {
            const isPositive = isPositiveOutcome(selectedOutcome?.name || '');
            const buttonColor = isPositive ? 'emerald' : 'rose';
            return (
              <button
                onClick={handleSubmit}
                disabled={loading || !isLoggedIn || amountNum <= 0}
                className="w-full py-3 rounded-lg font-medium text-white transition-colors flex items-center justify-center gap-2"
                style={{
                  backgroundColor: buttonColor === 'emerald' ? '#10b981' : '#f43f5e',
                  opacity: (loading || !isLoggedIn || amountNum <= 0) ? 0.6 : 1,
                }}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {t.simTrade.processing}
                  </>
                ) : (
                  <>
                    {t.simTrade.buy} {selectedOutcome?.name || 'Yes'} @ {(currentPrice * 100).toFixed(0)}%
                  </>
                )}
              </button>
            );
          })()}
        </div>
      </div>
    </div>,
    document.body
  );
}
