import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Dashboard from './pages/Dashboard';
import SmartMoneyList from './pages/SmartMoneyList';
import SmartMoneyDetail from './pages/SmartMoneyDetail';
import ScanControl from './pages/ScanControl';
import Monitor from './pages/Monitor';
import Settings from './pages/Settings';
import SiteAnalytics from './pages/SiteAnalytics';
import WalletAnalyzer from './pages/WalletAnalyzer';

function App() {
  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/smart-money" element={<SmartMoneyList />} />
          <Route path="/smart-money/:address" element={<SmartMoneyDetail />} />
          <Route path="/wallet-analyzer" element={<WalletAnalyzer />} />
          <Route path="/scan" element={<ScanControl />} />
          <Route path="/monitor" element={<Monitor />} />
          <Route path="/analytics" element={<SiteAnalytics />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </Layout>
    </Router>
  );
}

export default App;
