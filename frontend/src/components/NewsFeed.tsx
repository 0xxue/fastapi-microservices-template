import { useState, useEffect, useCallback } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import { newsApi } from '../api';
import type { NewsArticle } from '../api';
import { useLanguage } from '../i18n';

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

function formatTimeAgo(ts: string, lang: string): string {
  if (!ts) return '';
  const now = Date.now();
  const parsed = new Date(ts).getTime();
  if (isNaN(parsed)) return ts;
  const diff = now - parsed;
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

export default function NewsFeed() {
  const { t, language } = useLanguage();
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadNews = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const result = activeSearch
        ? await newsApi.search(activeSearch, 30)
        : await newsApi.getLatest(30);
      if (result.articles) {
        setArticles(Array.isArray(result.articles) ? result.articles : []);
      }
    } catch (err) {
      console.error('Failed to load news:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeSearch]);

  useEffect(() => {
    setLoading(true);
    loadNews();
  }, [loadNews]);

  // Auto refresh every 60s
  useEffect(() => {
    const interval = setInterval(() => loadNews(), 60000);
    return () => clearInterval(interval);
  }, [loadNews]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchKeyword.trim());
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
            placeholder={language === 'zh' ? '搜索新闻...' : 'Search news...'}
            className="w-full pl-7 pr-2 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500/50"
          />
        </div>
        <button
          type="button"
          onClick={() => loadNews(true)}
          disabled={refreshing}
          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </form>

      {/* Active search tag */}
      {activeSearch && (
        <div className="px-3 pb-2 flex items-center gap-1.5">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center gap-1">
            {activeSearch}
            <button onClick={() => { setActiveSearch(''); setSearchKeyword(''); }} className="hover:text-white">×</button>
          </span>
        </div>
      )}

      {/* News List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="p-4 text-center">
            <p className="text-xs text-gray-500">{t.common?.loading || 'Loading...'}</p>
          </div>
        ) : articles.length === 0 ? (
          <div className="p-4 text-center">
            <p className="text-xs text-gray-500">{language === 'zh' ? '暂无新闻' : 'No news available'}</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {articles.map((article, index) => (
              <a
                key={article.id || index}
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block p-3 hover:bg-white/5 transition-colors group"
              >
                {/* Title */}
                <p className="text-xs font-medium text-white leading-relaxed line-clamp-2 group-hover:text-indigo-300 transition-colors">
                  {stripHtml(article.text)}
                </p>

                {/* Meta Row */}
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  {/* Source/Type */}
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-gray-400">
                    {article.newsType || article.engineType || 'News'}
                  </span>

                  {/* Time */}
                  <span className="text-[10px] text-gray-600">
                    {formatTimeAgo(article.ts, language)}
                  </span>

                  {/* Coins */}
                  {article.coins && article.coins.length > 0 && (
                    <>
                      {article.coins.slice(0, 3).map((c, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-medium">
                          {typeof c === 'string' ? c : c.symbol}
                        </span>
                      ))}
                    </>
                  )}

                  {/* External link icon */}
                  <ExternalLink className="w-3.5 h-3.5 text-gray-400 ml-auto flex-shrink-0" />
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
