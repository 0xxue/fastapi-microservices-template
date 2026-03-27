import { useEffect, useState } from 'react';
import { Search, Bell } from 'lucide-react';

const tickerItems = [
  { type: 'arbitrage', text: 'Platform A vs Platform B · US Election YES 差价 +3.2%' },
  { type: 'expiring', text: 'BTC >80k by Dec · 18h' },
  { type: 'volume', text: 'ETH ETF 24h vol $1.8M' },
  { type: 'arbitrage', text: 'Platform C vs Poly · CPI YoY <3% 差价 +1.1%' },
];

export default function Header() {
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        const input = document.querySelector('input[type="text"]') as HTMLInputElement;
        input?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-lg border-b border-slate-200">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="搜索市场、交易者、事件..."
            className={`w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 pl-10 text-sm focus:outline-none transition-all ${
              searchFocused
                ? 'ring-2 ring-indigo-500/20 border-indigo-400'
                : ''
            }`}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
            ⌘K
          </kbd>
        </div>

        <div className="flex items-center gap-3">
          <button className="relative p-2.5 rounded-xl hover:bg-slate-100 transition-colors">
            <Bell className="w-5 h-5 text-slate-500" />
            <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full"></span>
          </button>
          <button className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-sm font-medium shadow-lg shadow-indigo-500/25 hover:shadow-xl hover:shadow-indigo-500/30 transition-shadow">
            连接钱包
          </button>
        </div>
      </div>

      {/* 跑马灯 */}
      <div className="overflow-hidden border-t border-slate-100 bg-slate-50/50">
        <div className="flex ticker whitespace-nowrap text-sm py-2 gap-8 px-6">
          {[...tickerItems, ...tickerItems].map((item, index) => (
            <span key={index} className="flex items-center gap-2">
              <span
                className={`font-semibold ${
                  item.type === 'arbitrage'
                    ? 'text-emerald-600'
                    : item.type === 'expiring'
                    ? 'text-amber-600'
                    : 'text-sky-600'
                }`}
              >
                {item.type === 'arbitrage'
                  ? '套利'
                  : item.type === 'expiring'
                  ? '临近结算'
                  : '高流动'}
              </span>
              <span className="text-slate-600">{item.text}</span>
            </span>
          ))}
        </div>
      </div>
    </header>
  );
}
