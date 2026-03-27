import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LanguageProvider } from './i18n';
import Analytics from './components/Analytics';

// 初始化 AppKit (钱包登录)
import './config/appkit';
// import Dashboard from './pages/Dashboard';  // 首页已重定向到聚合市场
import Home from './pages/Home';
import Platform D from './pages/Platform D';
import Leaderboard from './pages/Leaderboard';
import LeaderboardNew from './pages/LeaderboardNew';
import SmartMoney from './pages/SmartMoney';
import MarketRadar from './pages/MarketRadar';
import NBA from './pages/NBA';
import EPL from './pages/EPL';
import EPLGameDetail from './pages/EPLGameDetail';
import LastChance from './pages/LastChance';
import OddsCompare from './pages/OddsCompare';
import LatestMarkets from './pages/LatestMarkets';
import MarketDetail from './pages/MarketDetail';
import Platform DDetail from './pages/Platform DDetail';
import Platform BLaunch from './pages/Platform BLaunch';
import Platform BWhale from './pages/Platform BWhale';
import SimTrade from './pages/SimTrade';
import ManualPositions from './pages/ManualPositions';
import WalletAnalyze from './pages/WalletAnalyze';
import CS2 from './pages/CS2';
import LoL from './pages/LoL';
import CryptoMarketDetail from './pages/CryptoMarketDetail';
import Arbitrage from './pages/Arbitrage';
import FAQ from './pages/FAQ';

// 页面过渡动画配置
const pageVariants = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 1.04, filter: 'blur(10px)' }
};

const pageTransition = {
  duration: 0.4,
  ease: [0.4, 0, 0.2, 1] as [number, number, number, number]
};

// 动画包装组件
function PageWrapper({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial="initial"
      animate="animate"
      exit="exit"
      variants={pageVariants}
      transition={pageTransition}
      className="w-full"
    >
      {children}
    </motion.div>
  );
}

// 使用 Home 布局的路由列表
const HOME_LAYOUT_ROUTES = ['/markets', '/odds-compare', '/latest-markets', '/last-chance', '/smart-money', '/market-radar', '/arbitrage', '/sim-trade', '/manual-positions', '/wallet-analyze', '/nba', '/epl', '/cs2', '/lol', '/platform_d', '/leaderboard', '/platform_b-launch', '/platform_b-whale', '/faq'];

// 获取动画 key - Home 布局下的路由共享同一个 key
function getAnimationKey(pathname: string): string {
  if (HOME_LAYOUT_ROUTES.some(route => pathname === route || pathname.startsWith(route + '/'))) {
    return 'home-layout';
  }
  return pathname;
}

// 路由内容组件
function AppRoutes() {
  const location = useLocation();
  const animationKey = getAnimationKey(location.pathname);

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={animationKey}>
        {/* 首页重定向到聚合市场 */}
        <Route path="/" element={<Navigate to="/markets" replace />} />

        {/* 使用 Home 布局的嵌套路由 - 左侧导航 + 中间内容 + 右侧活动 */}
        {/* Home 布局不使用 PageWrapper，因为内部已有 AnimatePresence 处理内容区动画 */}
        <Route element={<Home />}>
          <Route path="/markets" element={null} />
          <Route path="/odds-compare" element={<OddsCompare />} />
          <Route path="/latest-markets" element={<LatestMarkets />} />
          <Route path="/last-chance" element={<LastChance />} />
          <Route path="/smart-money" element={<SmartMoney />} />
          <Route path="/market-radar" element={<MarketRadar />} />
          <Route path="/arbitrage" element={<Arbitrage />} />
          <Route path="/sim-trade" element={<ManualPositions />} />
          <Route path="/manual-positions" element={<SimTrade />} />
          <Route path="/wallet-analyze" element={<WalletAnalyze />} />
          <Route path="/nba" element={<NBA />} />
          <Route path="/epl" element={<EPL />} />
          <Route path="/cs2" element={<CS2 />} />
          <Route path="/lol" element={<LoL />} />
          <Route path="/platform_d" element={<Platform D />} />
          <Route path="/leaderboard" element={<LeaderboardNew />} />
          <Route path="/platform_b-launch" element={<Platform BLaunch />} />
          <Route path="/platform_b-whale" element={<Platform BWhale />} />
          <Route path="/faq" element={<FAQ />} />
        </Route>

        {/* 其他独立页面（详情页保持独立） */}
        <Route path="/leaderboard-old" element={<PageWrapper><Leaderboard /></PageWrapper>} />
        <Route path="/epl/game/:slug" element={<PageWrapper><EPLGameDetail /></PageWrapper>} />
        <Route path="/market/:platform/:slug" element={<PageWrapper><MarketDetail /></PageWrapper>} />
        <Route path="/platform_d/market/:slug" element={<PageWrapper><Platform DDetail /></PageWrapper>} />
        <Route path="/crypto/:symbol" element={<PageWrapper><CryptoMarketDetail /></PageWrapper>} />
      </Routes>
    </AnimatePresence>
  );
}

function App() {
  return (
    <LanguageProvider>
      <Router>
        <Analytics />
        <AppRoutes />
      </Router>
    </LanguageProvider>
  );
}

export default App;
