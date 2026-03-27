import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE || '';

// 解析设备信息
function getDeviceInfo() {
  const ua = navigator.userAgent;

  // 解析浏览器
  let browser = 'Unknown';
  if (ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Chrome';
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Edg')) browser = 'Edge';
  else if (ua.includes('Opera') || ua.includes('OPR')) browser = 'Opera';

  // 解析操作系统
  let os = 'Unknown';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux') && !ua.includes('Android')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  // 解析设备类型
  let deviceType = 'Desktop';
  if (/Mobile|Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    deviceType = /iPad|Tablet/i.test(ua) ? 'Tablet' : 'Mobile';
  }

  return {
    browser,
    os,
    device_type: deviceType,
    screen_width: screen.width,
    screen_height: screen.height,
    language: navigator.language,
  };
}

// 生成简单的浏览器指纹
function generateFingerprint(): string {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('fingerprint', 2, 2);
  }

  const data = [
    navigator.userAgent,
    navigator.language,
    screen.width,
    screen.height,
    screen.colorDepth,
    new Date().getTimezoneOffset(),
    canvas.toDataURL(),
  ].join('|');

  // 简单 hash
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  return Math.abs(hash).toString(16);
}

// 获取或创建 fingerprint
function getFingerprint(): string {
  let fp = localStorage.getItem('user_fingerprint');
  if (!fp) {
    fp = generateFingerprint();
    localStorage.setItem('user_fingerprint', fp);
  }
  return fp;
}

// 获取或创建会话 ID（30分钟无活动过期）
function getSessionId(): string {
  const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes
  const stored = localStorage.getItem('analytics_session');
  const now = Date.now();

  if (stored) {
    const { id, lastActivity } = JSON.parse(stored);
    if (now - lastActivity < SESSION_TIMEOUT) {
      // 更新最后活动时间
      localStorage.setItem('analytics_session', JSON.stringify({ id, lastActivity: now }));
      return id;
    }
  }

  // 创建新会话
  const newId = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  localStorage.setItem('analytics_session', JSON.stringify({ id: newId, lastActivity: now }));
  return newId;
}

// 发送页面访问事件到自建统计系统
async function trackPageView(page: string, referrer?: string, isFirstVisit: boolean = false) {
  try {
    const fingerprint = getFingerprint();
    const sessionId = getSessionId();
    const deviceInfo = isFirstVisit ? getDeviceInfo() : undefined;

    await fetch(`${API_BASE}/api/v1/analytics/pageview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        page,
        referrer,
        fingerprint,
        session_id: sessionId,
        ...(deviceInfo && { device_info: deviceInfo }),
      }),
    });
  } catch (error) {
    // 静默失败，不影响用户体验
    console.debug('Analytics error:', error);
  }
}

// 页面标题映射（用于 GA4 报告和浏览器标签显示）
const PAGE_TITLES: Record<string, string> = {
  '/': 'Poly520 - 预测市场聚合平台',
  '/markets': 'Poly520 - 市场总览',
  '/platform_d': 'Poly520 - Platform D',
  '/leaderboard': 'Poly520 - 排行榜',
  '/smart-money': 'Poly520 - Smart Money',
  '/market-radar': 'Poly520 - 市场雷达',
  '/nba': 'Poly520 - NBA',
  '/epl': 'Poly520 - 英超',
  '/cs2': 'Poly520 - CS2',
  '/lol': 'Poly520 - LoL',
  '/last-chance': 'Poly520 - 即将到期',
  '/odds-compare': 'Poly520 - 赔率对比',
  '/latest-markets': 'Poly520 - 最新市场',
  '/sim-trade': 'Poly520 - 模拟交易',
  '/manual-positions': 'Poly520 - 手动持仓',
  '/platform_b-launch': 'Poly520 - 观点发射',
  '/platform_b-whale': 'Poly520 - 鲸鱼观点',
  '/wallet-analyze': 'Poly520 - 钱包分析',
  '/arbitrage': 'Poly520 - 套利机会',
  '/faq': 'Poly520 - 常见问题',
};

// 获取页面标题（详情页动态生成）
function getPageTitle(page: string): string {
  if (PAGE_TITLES[page]) return PAGE_TITLES[page];
  if (page.startsWith('/market/')) return 'Poly520 - 市场详情';
  if (page.startsWith('/platform_d/market/')) return 'Poly520 - Platform D 详情';
  if (page.startsWith('/epl/game/')) return 'Poly520 - 英超赛事详情';
  if (page.startsWith('/crypto/')) return 'Poly520 - 加密货币详情';
  return 'Poly520 - 预测市场聚合平台';
}

// 发送页面访问到 Google Analytics 4
function trackGA4PageView(page: string, title: string) {
  if (typeof window !== 'undefined' && (window as any).gtag) {
    (window as any).gtag('config', 'G-5SD3DTNKND', {
      page_path: page,
      page_title: title,
    });
  }
}

// 只统计主功能页面，不统计详情页等动态路由
const TRACKED_PAGES = [
  '/',
  '/markets',
  '/platform_d',
  '/leaderboard',
  '/smart-money',
  '/market-radar',
  '/nba',
  '/epl',
  '/cs2',
  '/lol',
  '/last-chance',
  '/odds-compare',
  '/latest-markets',
  '/sim-trade',
  '/manual-positions',
  '/platform_b-launch',
  '/platform_b-whale',
  '/wallet-analyze',
  '/arbitrage',
  '/faq',
];

export default function Analytics() {
  const location = useLocation();
  const isFirstPageView = useRef(true);

  useEffect(() => {
    const page = location.pathname || '/';

    // 动态更新页面标题
    const title = getPageTitle(page);
    document.title = title;

    // GA4 追踪所有页面（包括详情页）
    trackGA4PageView(page, title);

    // 自建统计只记录主功能页面
    if (!TRACKED_PAGES.includes(page)) {
      return;
    }

    const referrer = document.referrer || undefined;
    // 首次访问时发送设备信息
    trackPageView(page, referrer, isFirstPageView.current);
    isFirstPageView.current = false;
  }, [location.pathname]);

  return null;
}
