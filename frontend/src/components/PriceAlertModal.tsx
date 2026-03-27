import { useState } from 'react';
import { Bell, TrendingUp, TrendingDown } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { watchlistApi } from '../api';
import { useLanguage } from '../i18n';

interface PriceAlertModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  market: {
    platform: string;
    slug: string;
    title: string;
    yesPrice?: number;
    noPrice?: number;
  };
}

export default function PriceAlertModal({ open, onOpenChange, market }: PriceAlertModalProps) {
  const { t } = useLanguage();
  const [outcome, setOutcome] = useState<'Yes' | 'No'>('Yes');
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [targetPrice, setTargetPrice] = useState<number>(50);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentPrice = outcome === 'Yes' ? market.yesPrice : market.noPrice;

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      await watchlistApi.createAlert({
        platform: market.platform,
        market_slug: market.slug,
        market_title: market.title,
        outcome,
        condition,
        target_price: targetPrice / 100,  // 转换为小数 0-1
      });
      onOpenChange(false);
      window.dispatchEvent(new CustomEvent('alertsChanged'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create alert');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClose={() => onOpenChange(false)} className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-indigo-400" />
            {t.watchlist?.setAlert || 'Set Price Alert'}
          </DialogTitle>
          <DialogDescription>
            {market.title}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Outcome Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              {t.marketDetail?.outcome || 'Outcome'}
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => setOutcome('Yes')}
                className={`flex-1 py-2.5 rounded-lg font-medium transition-colors ${
                  outcome === 'Yes'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-white/10 text-gray-400 hover:bg-white/20'
                }`}
              >
                Yes {market.yesPrice != null && `(${market.yesPrice.toFixed(0)}%)`}
              </button>
              <button
                onClick={() => setOutcome('No')}
                className={`flex-1 py-2.5 rounded-lg font-medium transition-colors ${
                  outcome === 'No'
                    ? 'bg-rose-500 text-white'
                    : 'bg-white/10 text-gray-400 hover:bg-white/20'
                }`}
              >
                No {market.noPrice != null && `(${market.noPrice.toFixed(0)}%)`}
              </button>
            </div>
          </div>

          {/* Condition Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              {t.watchlist?.condition || 'Condition'}
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => setCondition('above')}
                className={`flex-1 py-2.5 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 ${
                  condition === 'above'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-white/10 text-gray-400 hover:bg-white/20'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
                {t.watchlist?.priceAbove || 'Price >='}
              </button>
              <button
                onClick={() => setCondition('below')}
                className={`flex-1 py-2.5 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 ${
                  condition === 'below'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-white/10 text-gray-400 hover:bg-white/20'
                }`}
              >
                <TrendingDown className="w-4 h-4" />
                {t.watchlist?.priceBelow || 'Price <='}
              </button>
            </div>
          </div>

          {/* Target Price Slider */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-400">
                {t.watchlist?.targetPrice || 'Target Price'}
              </label>
              <span className="text-lg font-bold text-white">{targetPrice}%</span>
            </div>
            <input
              type="range"
              min="1"
              max="99"
              value={targetPrice}
              onChange={(e) => setTargetPrice(Number(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>1%</span>
              <span>50%</span>
              <span>99%</span>
            </div>
            {currentPrice != null && (
              <div className="mt-2 text-xs text-gray-500">
                Current price: <span className="text-white font-medium">{currentPrice.toFixed(1)}%</span>
              </div>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3 bg-rose-500/20 border border-rose-500/30 rounded-lg text-rose-400 text-sm">
              {error}
            </div>
          )}

          {/* Submit Button */}
          <button
            onClick={handleSubmit}
            disabled={loading}
            className={`w-full py-3 rounded-lg font-medium transition-colors ${
              loading
                ? 'bg-indigo-500/50 text-white/50 cursor-not-allowed'
                : 'bg-indigo-500 text-white hover:bg-indigo-600'
            }`}
          >
            {loading ? (t.common?.loading || 'Loading...') : (t.watchlist?.createAlert || 'Create Alert')}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
