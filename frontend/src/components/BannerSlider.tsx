import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import { useLanguage } from '../i18n';

interface BannerItem {
  id: number;
  type: 'market' | 'announcement' | 'promo';
  title: string;
  title_zh?: string;
  subtitle?: string;
  subtitle_zh?: string;
  image_url?: string;
  link_url?: string;
  badge_text?: string;
  badge_text_zh?: string;
  button_text?: string;
  button_text_zh?: string;
  // 市场推荐专用
  market_slug?: string;
  platform?: string;
  yes_price?: number;
  no_price?: number;
  yes_label?: string;
  no_label?: string;
  // 公告专用
  content?: string;
  sort_order: number;
  is_active: boolean;
}

interface BannerSliderProps {
  className?: string;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

// 默认轮播图数据（支持中英文）
const DEFAULT_BANNERS: BannerItem[] = [
  {
    id: -1,
    type: 'announcement',
    title: 'Prediction Market Aggregator',
    title_zh: '预测市场聚合平台',
    subtitle: 'Track prices, smart money, and more across Platform A, Platform C, Platform B, and Platform D.',
    subtitle_zh: '聚合 Platform A、Platform C、Platform B、Platform D 等平台，追踪价格与聪明钱动向。',
    image_url: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?q=80&w=2832&auto=format&fit=crop',
    badge_text: 'POLY520',
    button_text: 'Explore Markets',
    button_text_zh: '探索市场',
    link_url: '/markets',
    sort_order: 1,
    is_active: true,
  },
  {
    id: -2,
    type: 'announcement',
    title: 'Wallet Login Coming Soon',
    title_zh: '钱包登录即将上线',
    subtitle: 'Connect your wallet (MetaMask, OKX Wallet, etc.) for one-click login. Old users can bind wallet to existing account.',
    subtitle_zh: '支持 MetaMask、OKX Wallet 等钱包一键登录，老用户可绑定钱包到现有账户。',
    image_url: 'https://images.unsplash.com/photo-1621761191319-c6fb62004040?q=80&w=2787&auto=format&fit=crop',
    badge_text: 'NEW FEATURE',
    badge_text_zh: '新功能',
    button_text: 'Learn More',
    button_text_zh: '了解更多',
    link_url: '/sim-trade',
    sort_order: 2,
    is_active: true,
  },
];

export default function BannerSlider({ className = '' }: BannerSliderProps) {
  const { language } = useLanguage();
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // 加载轮播图数据
  useEffect(() => {
    const fetchBanners = async () => {
      try {
        const res = await fetch(`${API_BASE}/banners`);
        const data = await res.json();
        if (data.banners && data.banners.length > 0) {
          setBanners(data.banners);
        } else {
          // 后端无数据时使用默认轮播图
          setBanners(DEFAULT_BANNERS);
        }
      } catch (err) {
        console.error('Failed to fetch banners:', err);
        // 请求失败时使用默认轮播图
        setBanners(DEFAULT_BANNERS);
      }
    };
    fetchBanners();
  }, []);

  // 切换到下一张
  const nextSlide = useCallback(() => {
    if (isAnimating || banners.length === 0) return;
    setIsAnimating(true);
    setCurrentIndex((prev) => (prev + 1) % banners.length);
    setTimeout(() => setIsAnimating(false), 500);
  }, [isAnimating, banners.length]);

  // 切换到上一张
  const prevSlide = useCallback(() => {
    if (isAnimating || banners.length === 0) return;
    setIsAnimating(true);
    setCurrentIndex((prev) => (prev - 1 + banners.length) % banners.length);
    setTimeout(() => setIsAnimating(false), 500);
  }, [isAnimating, banners.length]);

  // 跳转到指定幻灯片
  const goToSlide = (index: number) => {
    if (isAnimating || index === currentIndex) return;
    setIsAnimating(true);
    setCurrentIndex(index);
    setTimeout(() => setIsAnimating(false), 500);
  };

  // 自动轮播
  useEffect(() => {
    if (isPaused || banners.length <= 1) return;
    const timer = setInterval(nextSlide, 5000);
    return () => clearInterval(timer);
  }, [isPaused, nextSlide, banners.length]);

  if (banners.length === 0) {
    // 加载中显示骨架屏
    return (
      <div className={`relative w-full h-[180px] sm:h-[220px] md:h-[280px] rounded-2xl overflow-hidden border border-white/10 bg-white/5 animate-pulse ${className}`}>
        <div className="absolute inset-0 bg-gradient-to-r from-indigo-950/50 via-purple-900/30 to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-[180px] sm:h-[220px] md:h-[280px] rounded-2xl overflow-hidden border border-white/10 shadow-2xl group ${className}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* 幻灯片内容 */}
      {banners.map((banner, index) => (
        <div
          key={banner.id}
          className={`absolute inset-0 transition-all duration-500 ease-in-out ${
            index === currentIndex
              ? 'opacity-100 z-10'
              : 'opacity-0 z-0 pointer-events-none'
          }`}
        >
          {banner.type === 'market' ? (
            <MarketBanner banner={banner} isActive={index === currentIndex} language={language} />
          ) : (
            <AnnouncementBanner banner={banner} isActive={index === currentIndex} language={language} />
          )}
        </div>
      ))}

      {/* 左右切换按钮 */}
      {banners.length > 1 && (
        <>
          <button
            onClick={prevSlide}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white/80 hover:text-white hover:bg-black/60 transition-all opacity-0 group-hover:opacity-100"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={nextSlide}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white/80 hover:text-white hover:bg-black/60 transition-all opacity-0 group-hover:opacity-100"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* 底部圆点导航 */}
      {banners.length > 1 && (
        <div className="absolute bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 sm:gap-2">
          {banners.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`transition-all duration-300 rounded-full ${
                index === currentIndex
                  ? 'w-4 sm:w-6 h-1.5 sm:h-2 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.6)]'
                  : 'w-1.5 sm:w-2 h-1.5 sm:h-2 bg-white/30 hover:bg-white/50'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// 市场推荐类型的 Banner
function MarketBanner({ banner, isActive, language }: { banner: BannerItem; isActive: boolean; language: string }) {
  const [animatedWidth, setAnimatedWidth] = useState(0);

  // 进度条动画
  useEffect(() => {
    if (isActive && banner.yes_price) {
      const timer = setTimeout(() => {
        setAnimatedWidth(banner.yes_price || 0);
      }, 100);
      return () => clearTimeout(timer);
    } else {
      setAnimatedWidth(0);
    }
  }, [isActive, banner.yes_price]);

  const linkTo = banner.link_url || '#';
  const title = language === 'zh' && banner.title_zh ? banner.title_zh : banner.title;
  const badgeText = language === 'zh' && banner.badge_text_zh ? banner.badge_text_zh : banner.badge_text;
  const buttonText = language === 'zh' && banner.button_text_zh ? banner.button_text_zh : banner.button_text;

  return (
    <Link to={linkTo} className="block w-full h-full">
      <div className="flex w-full h-full">
        {/* 左侧信息面板 */}
        <div className="w-1/2 md:w-[55%] p-3 sm:p-5 md:p-8 flex flex-col justify-center relative z-10 bg-gradient-to-r from-[#0f1115] via-[#0f1115]/95 to-transparent">
          {/* 标签 */}
          {badgeText && (
            <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
              <span className="px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md bg-indigo-500/20 text-indigo-400 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider border border-indigo-500/30">
                {badgeText}
              </span>
              <span className="flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-[10px] font-bold text-emerald-400 bg-emerald-400/10 px-1.5 sm:px-2 py-0.5 rounded-full">
                <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            </div>
          )}

          {/* 标题 */}
          <h2 className="text-sm sm:text-lg md:text-2xl lg:text-3xl font-bold text-white mb-2 sm:mb-4 leading-tight line-clamp-2">
            {title}
          </h2>

          {/* Yes/No 进度条 */}
          {banner.yes_price !== undefined && banner.no_price !== undefined && (
            <div className="mb-2 sm:mb-4">
              <div className="flex justify-between mb-1 sm:mb-2 text-[10px] sm:text-xs font-semibold">
                <span className="text-emerald-400">
                  {banner.yes_label || 'Yes'} {banner.yes_price}%
                </span>
                <span className="text-rose-400">
                  {banner.no_label || 'No'} {banner.no_price}%
                </span>
              </div>
              <div className="w-full h-2 sm:h-3 bg-white/10 rounded-full overflow-hidden flex">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-l-full transition-all duration-1000 ease-out"
                  style={{ width: `${animatedWidth}%` }}
                />
                <div className="h-full flex-1 bg-rose-500/30" />
              </div>
            </div>
          )}

          {/* 按钮 */}
          {buttonText && (
            <button className="w-fit px-3 sm:px-5 py-1.5 sm:py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold rounded-lg transition-all hover:scale-105 shadow-[0_0_15px_rgba(99,102,241,0.4)]">
              {buttonText}
            </button>
          )}
        </div>

        {/* VS 徽章 */}
        {banner.yes_label && banner.no_label && (
          <div className="absolute left-1/2 md:left-[55%] top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-[#0f1115] border-2 border-white/20 rounded-full flex items-center justify-center shadow-xl">
            <span className="text-white font-black text-[10px] sm:text-xs md:text-sm italic">VS</span>
          </div>
        )}

        {/* 右侧图片 */}
        <div className="w-1/2 md:w-[45%] relative overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center transition-transform duration-[5s] ease-out"
            style={{
              backgroundImage: banner.image_url ? `url(${banner.image_url})` : undefined,
              transform: isActive ? 'scale(1.1)' : 'scale(1)',
              clipPath: 'polygon(10% 0, 100% 0, 100% 100%, 0% 100%)',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-l from-transparent via-transparent to-[#0f1115]/80" />
        </div>
      </div>
    </Link>
  );
}

// 公告/推广类型的 Banner
function AnnouncementBanner({ banner, isActive, language }: { banner: BannerItem; isActive: boolean; language: string }) {
  const linkTo = banner.link_url || '#';
  const title = language === 'zh' && banner.title_zh ? banner.title_zh : banner.title;
  const subtitle = language === 'zh' && banner.subtitle_zh ? banner.subtitle_zh : banner.subtitle;
  const badgeText = language === 'zh' && banner.badge_text_zh ? banner.badge_text_zh : banner.badge_text;
  const buttonText = language === 'zh' && banner.button_text_zh ? banner.button_text_zh : banner.button_text;

  // 判断是否是钱包登录公告
  const isWalletBanner = banner.id === -2;

  return (
    <Link to={linkTo} className="block w-full h-full relative">
      {/* 背景图 */}
      <div
        className="absolute inset-0 bg-cover bg-center transition-transform duration-[5s] ease-out"
        style={{
          backgroundImage: banner.image_url ? `url(${banner.image_url})` : undefined,
          transform: isActive ? 'scale(1.05)' : 'scale(1)',
        }}
      />
      {/* 渐变遮罩 */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0f1115]/95 via-[#0f1115]/70 to-transparent" />

      {/* 内容 */}
      <div className="relative z-10 h-full p-4 sm:p-6 md:p-10 flex flex-col justify-center max-w-2xl">
        {/* 标签 */}
        {badgeText && (
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-4">
            <span className="px-2 sm:px-3 py-0.5 sm:py-1 rounded-full bg-white/10 backdrop-blur text-[9px] sm:text-[10px] font-bold text-white border border-white/20 tracking-wider uppercase">
              {badgeText}
            </span>
            {isWalletBanner && (
              <span className="hidden sm:flex items-center gap-1.5 text-[10px] font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full border border-amber-400/30">
                <Wallet className="w-3 h-3" />
                COMING SOON
              </span>
            )}
            {!isWalletBanner && (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-[10px] font-bold text-emerald-400 bg-emerald-400/10 px-1.5 sm:px-2 py-0.5 rounded-full">
                <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
              </span>
            )}
          </div>
        )}

        {/* 标题 */}
        <h2 className="text-base sm:text-xl md:text-4xl font-bold text-white mb-1.5 sm:mb-3 leading-tight line-clamp-2">
          {title}
        </h2>

        {/* 副标题 */}
        {subtitle && (
          <p className="text-[11px] sm:text-sm md:text-base text-gray-300 mb-2 sm:mb-4 line-clamp-2">
            {subtitle}
          </p>
        )}

        {/* 按钮 */}
        {buttonText && (
          <button className="w-fit px-3 sm:px-6 py-1.5 sm:py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold rounded-lg transition-all hover:scale-105 shadow-[0_0_15px_rgba(99,102,241,0.4)]">
            {buttonText}
          </button>
        )}
      </div>
    </Link>
  );
}
