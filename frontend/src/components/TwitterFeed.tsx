import { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, Heart, Repeat, MessageCircle, ExternalLink } from 'lucide-react';
import { twitterApi } from '../api';
import type { Tweet } from '../api';
import { useLanguage } from '../i18n';

function formatTimeAgo(dateStr: string, lang: string): string {
  if (!dateStr) return '';
  const now = Date.now();
  const ts = new Date(dateStr).getTime();
  if (isNaN(ts)) return dateStr;
  const diff = now - ts;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (lang === 'zh') {
    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes} 分钟前`;
    if (hours < 24) return `${hours} 小时前`;
    return `${days} 天前`;
  }
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

function formatCount(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n || 0);
}

const PRESET_KEYWORDS = ['Bitcoin', 'Platform A', 'Crypto', 'Trump', 'ETH'];

export default function TwitterFeed() {
  const { language } = useLanguage();
  const [tweets, setTweets] = useState<Tweet[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [activeKeyword, setActiveKeyword] = useState('Platform A');
  const [refreshing, setRefreshing] = useState(false);

  const loadTweets = useCallback(async (isRefresh = false) => {
    if (!activeKeyword) return;
    if (isRefresh) setRefreshing(true);
    try {
      const result = await twitterApi.search(activeKeyword, 30);
      if (result.tweets) {
        setTweets(Array.isArray(result.tweets) ? result.tweets : []);
      }
    } catch (err) {
      console.error('Failed to load tweets:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeKeyword]);

  useEffect(() => {
    setLoading(true);
    loadTweets();
  }, [loadTweets]);

  // Auto refresh every 60s
  useEffect(() => {
    const interval = setInterval(() => loadTweets(), 60000);
    return () => clearInterval(interval);
  }, [loadTweets]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchKeyword.trim()) {
      setActiveKeyword(searchKeyword.trim());
    }
  };

  const handlePresetClick = (kw: string) => {
    setActiveKeyword(kw);
    setSearchKeyword(kw);
  };

  return (
    <div className="h-full flex flex-col">
      {/* Search Bar */}
      <form onSubmit={handleSearch} className="px-3 pt-3 pb-2 flex gap-1.5">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-500" />
          <input
            type="text"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder={language === 'zh' ? '搜索推文...' : 'Search tweets...'}
            className="w-full pl-7 pr-2 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50"
          />
        </div>
        <button
          type="button"
          onClick={() => loadTweets(true)}
          disabled={refreshing}
          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </form>

      {/* Preset Keywords */}
      <div className="px-3 pb-2 flex gap-1.5 flex-wrap">
        {PRESET_KEYWORDS.map(kw => (
          <button
            key={kw}
            onClick={() => handlePresetClick(kw)}
            className={`text-[10px] px-2 py-0.5 rounded-full transition-colors ${
              activeKeyword === kw
                ? 'bg-indigo-500/30 text-indigo-300 border border-indigo-500/50'
                : 'bg-white/5 text-gray-500 border border-white/10 hover:text-gray-300 hover:bg-white/10'
            }`}
          >
            {kw}
          </button>
        ))}
      </div>

      {/* Tweet List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="p-4 text-center">
            <p className="text-xs text-gray-500">{language === 'zh' ? '加载中...' : 'Loading...'}</p>
          </div>
        ) : tweets.length === 0 ? (
          <div className="p-4 text-center">
            <p className="text-xs text-gray-500">{language === 'zh' ? '暂无推文' : 'No tweets found'}</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {tweets.map((tweet, index) => (
              <div
                key={tweet.id || index}
                className="p-3 hover:bg-white/5 transition-colors group"
              >
                {/* User Info */}
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="text-[11px] font-bold text-white">
                    {tweet.userName || tweet.userScreenName}
                  </span>
                  {tweet.userVerified && (
                    <span className="text-[9px] px-1 py-0 rounded bg-blue-500/20 text-blue-400">✓</span>
                  )}
                  <span className="text-[10px] text-gray-500">
                    @{tweet.userScreenName}
                  </span>
                  {tweet.userFollowers != null && tweet.userFollowers > 0 && (
                    <span className="text-[9px] text-gray-600">
                      {formatCount(tweet.userFollowers)}
                    </span>
                  )}
                  <span className="text-[10px] text-gray-600 ml-auto">
                    {formatTimeAgo(tweet.createdAt, language)}
                  </span>
                </div>

                {/* Tweet Text */}
                <p className="text-xs text-gray-300 leading-relaxed line-clamp-3">
                  {tweet.text}
                </p>

                {/* Hashtags */}
                {tweet.hashtags && tweet.hashtags.length > 0 && (
                  <div className="flex gap-1 mt-1.5 flex-wrap">
                    {tweet.hashtags.slice(0, 3).map((tag, i) => (
                      <span key={i} className="text-[10px] text-indigo-400">#{tag}</span>
                    ))}
                  </div>
                )}

                {/* Media thumbnail */}
                {tweet.media && tweet.media.length > 0 && tweet.media[0].thumbUrl && (
                  <div className="mt-1.5">
                    <img src={tweet.media[0].thumbUrl} alt="" className="w-full h-20 object-cover rounded-lg opacity-80" />
                  </div>
                )}

                {/* Engagement Stats */}
                <div className="flex items-center gap-4 mt-2 text-[10px] text-gray-500">
                  <span className="flex items-center gap-1">
                    <MessageCircle className="w-3 h-3" />
                    {formatCount(tweet.replyCount)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Repeat className="w-3 h-3" />
                    {formatCount(tweet.retweetCount)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Heart className="w-3 h-3" />
                    {formatCount(tweet.favoriteCount)}
                  </span>
                  <a
                    href={`https://x.com/${tweet.userScreenName}/status/${tweet.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto text-gray-400 hover:text-indigo-400"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
