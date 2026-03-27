import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Zap, Globe } from 'lucide-react';
import { useLanguage } from '../i18n';
import { API_BASE_URL, marketApi } from '../api';
import type { WhaleTrade } from '../api';

// ============ 数据类型 ============

interface DashboardStats {
  total_markets: number;
  volume_24h: number;
  weekly_volume?: number;
  active_users?: number;
  arbitrage_count: number;
}

// ============ 背景组件 ============

const PremiumBackground = () => {
  return (
    <div className="fixed inset-0 z-0 bg-[#050508] overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-[#0f172a] via-[#050508] to-[#020617] opacity-80" />
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] bg-indigo-600/20 blur-[120px] rounded-full mix-blend-screen animate-blob" />
      <div className="absolute top-[20%] right-[-10%] w-[40vw] h-[40vw] bg-purple-600/20 blur-[120px] rounded-full mix-blend-screen animate-blob animation-delay-2000" />
      <div className="absolute bottom-[-10%] left-[20%] w-[45vw] h-[45vw] bg-emerald-600/10 blur-[100px] rounded-full mix-blend-screen animate-blob animation-delay-4000" />
      <div className="absolute inset-0 opacity-20">
        <div
          className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:50px_50px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]"
          style={{ transform: 'perspective(1000px) rotateX(60deg) translateY(-100px) scale(1.5)' }}
        />
      </div>
      <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150 mix-blend-overlay" />
      <style>{`
        @keyframes blob { 0% { transform: translate(0px, 0px) scale(1); } 33% { transform: translate(30px, -50px) scale(1.1); } 66% { transform: translate(-20px, 20px) scale(0.9); } 100% { transform: translate(0px, 0px) scale(1); } }
        .animate-blob { animation: blob 10s infinite; }
        .animation-delay-2000 { animation-delay: 2s; }
        .animation-delay-4000 { animation-delay: 4s; }
      `}</style>
    </div>
  );
};

// ============ Ticker 组件 - 聪明钱实时交易 ============

const Ticker = () => {
  const [trades, setTrades] = useState<WhaleTrade[]>([]);

  useEffect(() => {
    const fetchTrades = async () => {
      try {
        // 获取所有平台的大单交易
        const data = await marketApi.whaleTrades.getTrades({
          platform: 'all',
          time_range: '24h',
          limit: 20,
        });
        setTrades(data.trades || []);
      } catch (e) {
        console.error('Failed to fetch whale trades:', e);
      }
    };
    fetchTrades();
    // 每60秒刷新一次
    const interval = setInterval(fetchTrades, 60000);
    return () => clearInterval(interval);
  }, []);

  // 格式化地址
  const formatAddress = (addr: string) => {
    if (!addr) return '';
    if (addr.startsWith('0x') && addr.length > 10) {
      return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
    }
    return addr.length > 12 ? addr.slice(0, 12) : addr;
  };

  // 格式化金额
  const formatAmount = (amount: number) => {
    if (amount >= 1000000) return `$${(amount / 1000000).toFixed(1)}M`;
    if (amount >= 1000) return `$${(amount / 1000).toFixed(1)}k`;
    return `$${amount.toFixed(0)}`;
  };

  // 格式化市场名称
  const formatMarket = (market: string) => {
    if (market.length > 35) return market.slice(0, 35) + '...';
    return market;
  };

  // 如果没有数据，显示加载占位
  if (trades.length === 0) {
    return (
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-[#020203]/90 backdrop-blur-xl border-t border-white/10 py-3 overflow-hidden">
        <div className="flex justify-center items-center gap-2 text-xs text-gray-500">
          <span className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />
          Loading whale trades...
        </div>
      </div>
    );
  }

  return (
    <Link to="/smart-money" className="fixed bottom-0 left-0 right-0 z-50">
      <div className="w-full bg-[#020203]/90 backdrop-blur-xl border-t border-white/10 py-3 overflow-hidden hover:bg-[#0a0a10]/90 transition-colors cursor-pointer">
        <div className="flex whitespace-nowrap animate-marquee">
          {/* 复制两份用于无缝滚动 */}
          {[0, 1].map((repeat) => (
            <div key={repeat} className="flex gap-12 px-4">
              {trades.map((trade, i) => (
                <span key={`${repeat}-${i}`} className="flex items-center gap-2 text-xs font-mono">
                  {/* 买卖标识 */}
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    trade.side === 'BUY'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-rose-500/20 text-rose-400'
                  }`}>
                    {trade.side}
                  </span>
                  {/* 地址 */}
                  {trade.trader_address && (
                    <span className="text-indigo-400">{formatAddress(trade.trader_address)}</span>
                  )}
                  {/* 市场名称 */}
                  <span className="text-white font-medium">{formatMarket(trade.market)}</span>
                  {/* 金额 */}
                  <span className={trade.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                    {formatAmount(trade.amount)}
                  </span>
                  {/* 时间 */}
                  <span className="text-gray-600">{trade.time_ago}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
        <style>{`
          .animate-marquee { animation: marquee 30s linear infinite; }
          @keyframes marquee { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
        `}</style>
      </div>
    </Link>
  );
};

// ============ 浮动卡片组件 ============

const FloatingCard = ({ delay, x, y, rotate, title, val, color, link }: { delay: number; x: string; y: string; rotate: number; title: string; val: string; color: string; link?: string }) => {
  const content = (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: [0, -15, 0], rotate: [0, rotate, 0] }}
      transition={{ opacity: { duration: 1 }, y: { duration: 6, repeat: Infinity, ease: "easeInOut", delay }, rotate: { duration: 8, repeat: Infinity, ease: "easeInOut", delay } }}
      style={{ left: x, top: y }}
      className={`absolute hidden lg:block w-56 p-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-lg shadow-[0_0_30px_rgba(0,0,0,0.3)] z-0 ${link ? 'cursor-pointer hover:bg-white/10 hover:border-white/20 hover:shadow-[0_0_40px_rgba(99,102,241,0.3)] transition-all' : ''}`}
    >
      <div className="flex justify-between items-center mb-3">
        <span className="text-[10px] uppercase font-bold text-gray-400">Trending</span>
        <span className={`text-xs font-bold ${color} ${color.replace('text-', 'bg-')}/10 px-1.5 py-0.5 rounded`}>{val}</span>
      </div>
      <div className="text-sm font-bold text-white mb-3">{title}</div>
      <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
        <div className={`h-full w-[70%] ${color.replace('text-', 'bg-')}`} />
      </div>
    </motion.div>
  );

  return link ? <Link to={link}>{content}</Link> : content;
};

// ============ 主组件 ============

export default function Dashboard() {
  const { language, setLanguage } = useLanguage();

  const toggleLanguage = () => {
    setLanguage(language === 'zh' ? 'en' : 'zh');
  };
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);

  // 获取统计数据
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/analytics/dashboard`);
        if (res.ok) {
          const data = await res.json();
          setDashboardStats(data);
        }
      } catch (e) {
        console.error('Failed to fetch dashboard stats:', e);
      }
    };
    fetchStats();
  }, []);

  // 格式化函数
  const formatVolume = (num: number) => {
    if (num >= 1000000000) return `$${(num / 1000000000).toFixed(1)}B`;
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}K`;
    return `$${num.toFixed(0)}`;
  };

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toLocaleString();
  };

  return (
    <>
    <AnimatePresence mode="wait">
      <motion.div
        key="hero"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden font-sans"
      >
        <PremiumBackground />

        {/* 浮动装饰卡片 - 左侧 */}
        <FloatingCard
          delay={0}
          x="5%"
          y="20%"
          rotate={3}
          title={language === 'zh' ? '24h 交易量' : '24h Volume'}
          val={dashboardStats ? formatVolume(dashboardStats.volume_24h) : '...'}
          color="text-emerald-400"
          link="/markets"
        />
        <FloatingCard
          delay={0.8}
          x="8%"
          y="50%"
          rotate={-2}
          title={language === 'zh' ? '模拟下单' : 'Sim Trade'}
          val="LIVE"
          color="text-cyan-400"
          link="/sim-trade"
        />
        <FloatingCard
          delay={1.6}
          x="3%"
          y="75%"
          rotate={2}
          title={language === 'zh' ? '赔率差异' : 'Arbitrage'}
          val={dashboardStats ? String(dashboardStats.arbitrage_count) : '...'}
          color="text-indigo-400"
          link="/arbitrage"
        />

        {/* 浮动装饰卡片 - 右侧 */}
        <FloatingCard
          delay={0.4}
          x="78%"
          y="18%"
          rotate={-3}
          title={language === 'zh' ? '钱包分析' : 'Wallet Analyze'}
          val="PRO"
          color="text-purple-400"
          link="/wallet-analyze"
        />
        <FloatingCard
          delay={1.2}
          x="80%"
          y="48%"
          rotate={2}
          title={language === 'zh' ? 'NBA 专区' : 'NBA Zone'}
          val="HOT"
          color="text-orange-400"
          link="/nba"
        />
        <FloatingCard
          delay={2.0}
          x="75%"
          y="75%"
          rotate={-2}
          title={language === 'zh' ? '模拟跟单' : 'Follow Trade'}
          val={dashboardStats?.active_users ? formatNumber(dashboardStats.active_users) : '...'}
          color="text-rose-400"
          link="/manual-positions"
        />

        {/* 顶部导航 */}
        <nav className="fixed top-0 left-0 right-0 z-40 flex justify-center pt-8">
          <div className="flex items-center gap-12 px-8 py-3 bg-white/5 backdrop-blur-xl rounded-full border border-white/10 shadow-2xl transition-all hover:bg-white/10">
            <span className="text-white font-bold tracking-widest font-mono text-lg flex items-center gap-2">
              <div className="w-3 h-3 bg-indigo-500 rounded-sm rotate-45 shadow-[0_0_10px_#6366f1]" /> POLY520
            </span>
            <div className="hidden md:flex gap-8 text-xs font-bold text-gray-400">
              <Link to="/markets" className="hover:text-white transition-colors hover:drop-shadow-[0_0_5px_rgba(255,255,255,0.5)]">
                {language === 'zh' ? '市场' : 'MARKETS'}
              </Link>
              <Link to="/smart-money" className="hover:text-white transition-colors hover:drop-shadow-[0_0_5px_rgba(255,255,255,0.5)]">
                {language === 'zh' ? '聪明钱' : 'SMART MONEY'}
              </Link>
              <Link to="/leaderboard" className="hover:text-white transition-colors hover:drop-shadow-[0_0_5px_rgba(255,255,255,0.5)]">
                {language === 'zh' ? '排行榜' : 'LEADERBOARD'}
              </Link>
            </div>
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all text-xs font-bold text-gray-400 hover:text-white"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language === 'zh' ? 'EN' : '中文'}</span>
            </button>
          </div>
        </nav>

        {/* 主内容 */}
        <div className="relative z-10 text-center max-w-5xl px-4 mt-[-40px]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="inline-flex items-center gap-2 mb-8 px-4 py-1.5 bg-indigo-500/10 border border-indigo-500/20 rounded-full text-indigo-300 text-[10px] font-bold uppercase tracking-widest shadow-[0_0_20px_rgba(99,102,241,0.2)]"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
            </span>
            {language === 'zh' ? '全球预测市场数据层 v2.0' : 'Global Prediction Layer v2.0'}
          </motion.div>

          <h1 className="text-6xl md:text-8xl lg:text-9xl font-bold tracking-tighter text-white mb-8 drop-shadow-2xl">
            {language === 'zh' ? '预测' : 'PREDICT THE'} <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400 animate-gradient-x bg-[length:200%_auto]">
              {language === 'zh' ? '未来' : 'UNSEEN'}
            </span>
          </h1>

          <p className="text-lg md:text-xl text-gray-400 max-w-2xl mx-auto mb-12 leading-relaxed font-light">
            {language === 'zh' ? (
              <>
                交易 <span className="text-white font-medium">新闻</span>、<span className="text-white font-medium">政治</span> 和 <span className="text-white font-medium">文化</span>。
                <br />全球最先进的去中心化信息市场聚合器。
              </>
            ) : (
              <>
                Trade on <span className="text-white font-medium">news</span>, <span className="text-white font-medium">politics</span>, and <span className="text-white font-medium">culture</span>.
                <br />The world's most advanced decentralized information market.
              </>
            )}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
            <Link
              to="/markets"
              className="group relative px-8 py-4 bg-white text-black font-bold rounded-full overflow-hidden transition-all hover:scale-105 hover:shadow-[0_0_40px_rgba(255,255,255,0.3)] active:scale-95"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-gray-100 to-white opacity-0 group-hover:opacity-100 transition-opacity" />
              <span className="relative z-10 flex items-center gap-2">
                {language === 'zh' ? '开始探索' : 'LAUNCH TERMINAL'} <Zap className="w-4 h-4 fill-black" />
              </span>
            </Link>

            <Link
              to="/smart-money"
              className="px-8 py-4 text-white border border-white/10 rounded-full hover:bg-white/5 transition-all text-sm font-bold tracking-wide flex items-center gap-2 backdrop-blur-md hover:border-white/30"
            >
              <span>{language === 'zh' ? '聪明钱追踪' : 'SMART MONEY'}</span>
            </Link>
          </div>
        </div>

        <style>{`
          .animate-gradient-x { animation: gradient-move 3s linear infinite; }
          @keyframes gradient-move { 0% { background-position: 0% 50% } 100% { background-position: 200% 50% } }
        `}</style>
      </motion.div>
    </AnimatePresence>

    {/* Ticker 放在最外层，完全独立 */}
    <Ticker />
    </>
  );
}
