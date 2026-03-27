import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  Radar,
  Radio,
  Settings,
  TrendingUp,
  BarChart3,
  Search,
} from 'lucide-react';

interface NavItem {
  icon: React.ReactNode;
  label: string;
  href: string;
}

const navItems: NavItem[] = [
  {
    icon: <LayoutDashboard className="w-5 h-5" />,
    label: '概览',
    href: '/',
  },
  {
    icon: <Wallet className="w-5 h-5" />,
    label: '聪明钱管理',
    href: '/smart-money',
  },
  {
    icon: <Search className="w-5 h-5" />,
    label: '钱包分析',
    href: '/wallet-analyzer',
  },
  {
    icon: <Radar className="w-5 h-5" />,
    label: '扫描控制',
    href: '/scan',
  },
  {
    icon: <Radio className="w-5 h-5" />,
    label: '实时监控',
    href: '/monitor',
  },
  {
    icon: <BarChart3 className="w-5 h-5" />,
    label: '网站分析',
    href: '/analytics',
  },
  {
    icon: <Settings className="w-5 h-5" />,
    label: '系统设置',
    href: '/settings',
  },
];

export default function Sidebar() {
  const location = useLocation();

  const isActive = (href: string) => {
    if (href === '/') return location.pathname === '/';
    return location.pathname.startsWith(href);
  };

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-slate-900 text-white flex flex-col">
      {/* Logo */}
      <div className="p-6 border-b border-slate-800">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg">Predict Hub</h1>
            <p className="text-xs text-slate-400">管理后台</p>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => (
          <Link
            key={item.href}
            to={item.href}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all ${
              isActive(item.href)
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {item.icon}
            <span className="font-medium">{item.label}</span>
          </Link>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-slate-800">
        <div className="bg-slate-800 rounded-lg p-4">
          <p className="text-xs text-slate-400 mb-2">后台版本</p>
          <p className="text-sm font-medium">v1.0.0</p>
        </div>
      </div>
    </aside>
  );
}
