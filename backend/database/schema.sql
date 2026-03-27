-- 预测市场聚合器数据库结构
-- 创建数据库
CREATE DATABASE IF NOT EXISTS predict_market CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE predict_market;

-- 平台表
CREATE TABLE IF NOT EXISTS platforms (
    id VARCHAR(50) PRIMARY KEY COMMENT '平台ID (polymarket, opinion)',
    name VARCHAR(100) NOT NULL COMMENT '平台显示名',
    adapter_class VARCHAR(100) NOT NULL COMMENT '适配器类名',
    api_base_url VARCHAR(255) COMMENT 'API基础URL',
    website_url VARCHAR(255) COMMENT '网站URL',
    is_active TINYINT(1) DEFAULT 1 COMMENT '是否启用',
    sort_order INT DEFAULT 0 COMMENT '排序顺序',
    config JSON COMMENT '平台特定配置',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预测市场平台';

-- 分类表
CREATE TABLE IF NOT EXISTS categories (
    id VARCHAR(50) PRIMARY KEY COMMENT '分类ID (crypto, sports)',
    name VARCHAR(100) NOT NULL COMMENT '英文名',
    name_zh VARCHAR(100) COMMENT '中文名',
    icon VARCHAR(50) COMMENT '图标',
    color VARCHAR(50) COMMENT '颜色类名',
    sort_order INT DEFAULT 0 COMMENT '排序顺序',
    is_active TINYINT(1) DEFAULT 1 COMMENT '是否启用',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='市场分类';

-- 标签表
CREATE TABLE IF NOT EXISTS tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(100) NOT NULL COMMENT '标签slug',
    label VARCHAR(100) NOT NULL COMMENT '显示名',
    platform_id VARCHAR(50) COMMENT '所属平台 (NULL表示通用)',
    category_id VARCHAR(50) COMMENT '关联分类',
    is_featured TINYINT(1) DEFAULT 0 COMMENT '是否热门',
    sort_order INT DEFAULT 0 COMMENT '排序顺序',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_platform_slug (platform_id, slug),
    FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='市场标签';

-- 分类关键词映射表 (用于自动分类)
CREATE TABLE IF NOT EXISTS category_keywords (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id VARCHAR(50) NOT NULL,
    keyword VARCHAR(100) NOT NULL COMMENT '关键词',
    weight INT DEFAULT 1 COMMENT '权重',
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    INDEX idx_keyword (keyword)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分类关键词';

-- 插入初始平台数据
INSERT INTO platforms (id, name, adapter_class, api_base_url, website_url, sort_order, config) VALUES
('polymarket', 'Polymarket', 'PolymarketAdapter', 'https://gamma-api.polymarket.com', 'https://polymarket.com', 1,
 '{"events_endpoint": "/events/pagination", "tags_endpoint": "/tags"}'),
('opinion', 'Opinion', 'OpinionAdapter', 'https://api.devnet.ws/opinTrade', 'https://app.opinion.trade', 2,
 '{"topics_endpoint": "/client/topics", "label_endpoint": "https://proxy.opinion.trade:8443/api/bsc/api/v2/label"}'),
('kalshi', 'Kalshi', 'KalshiAdapter', 'https://api.elections.kalshi.com/v1', 'https://kalshi.com', 3,
 '{"search_endpoint": "/search/series", "tags_endpoint": "/search/tags_by_categories"}'),
('probable', 'Probable', 'ProbableAdapter', 'https://market-api.probable.markets', 'https://probable.markets', 4,
 '{"events_endpoint": "/public/api/v1/events/", "orderbook_api": "https://api.probable.markets"}')
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- 插入初始分类数据
INSERT INTO categories (id, name, name_zh, color, sort_order) VALUES
('crypto', 'Crypto', '加密货币', 'bg-amber-100 text-amber-700', 1),
('sports', 'Sports', '体育', 'bg-emerald-100 text-emerald-700', 2),
('politics', 'Politics', '政治', 'bg-red-100 text-red-700', 3),
('entertainment', 'Entertainment', '娱乐', 'bg-purple-100 text-purple-700', 4),
('science', 'Science', '科技', 'bg-cyan-100 text-cyan-700', 5),
('other', 'Other', '其他', 'bg-gray-100 text-gray-600', 100)
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- 插入分类关键词
INSERT INTO category_keywords (category_id, keyword, weight) VALUES
-- Crypto
('crypto', 'bitcoin', 10),
('crypto', 'btc', 10),
('crypto', 'ethereum', 10),
('crypto', 'eth', 10),
('crypto', 'crypto', 8),
('crypto', 'token', 5),
('crypto', 'defi', 8),
('crypto', 'nft', 8),
('crypto', 'blockchain', 5),
('crypto', 'solana', 8),
('crypto', 'doge', 8),
('crypto', 'memecoin', 8),
-- Sports
('sports', 'nfl', 10),
('sports', 'nba', 10),
('sports', 'mlb', 10),
('sports', 'soccer', 10),
('sports', 'football', 8),
('sports', 'basketball', 8),
('sports', 'baseball', 8),
('sports', 'tennis', 8),
('sports', 'golf', 8),
('sports', 'super bowl', 10),
('sports', 'world cup', 10),
('sports', 'champion', 5),
-- Politics
('politics', 'election', 10),
('politics', 'president', 10),
('politics', 'trump', 10),
('politics', 'biden', 10),
('politics', 'congress', 8),
('politics', 'senate', 8),
('politics', 'vote', 8),
('politics', 'democrat', 8),
('politics', 'republican', 8),
('politics', 'governor', 8),
('politics', 'russia', 8),
('politics', 'ukraine', 8),
('politics', 'war', 5),
('politics', 'ceasefire', 8),
-- Entertainment
('entertainment', 'movie', 8),
('entertainment', 'oscar', 10),
('entertainment', 'grammy', 10),
('entertainment', 'emmy', 10),
('entertainment', 'celebrity', 5),
('entertainment', 'album', 5),
('entertainment', 'box office', 8),
('entertainment', 'searched person', 10),
-- Science
('science', 'spacex', 10),
('science', 'nasa', 10),
('science', 'mars', 8),
('science', 'climate', 8),
('science', 'openai', 10),
('science', 'gpt', 8),
('science', 'anthropic', 10),
('science', 'research', 5);

-- 插入Opinion标签
INSERT INTO tags (slug, label, platform_id, category_id, is_featured, sort_order) VALUES
('pre-tge', 'Pre-TGE', 'opinion', 'crypto', 1, 10),
('crypto', 'Crypto', 'opinion', 'crypto', 1, 3),
('business', 'Business', 'opinion', 'other', 0, 2),
('politics', 'Politics', 'opinion', 'politics', 1, 1),
('sports', 'Sports', 'opinion', 'sports', 1, 0),
('tech', 'Tech', 'opinion', 'science', 0, 0),
('culture', 'Culture', 'opinion', 'entertainment', 0, 0);

-- 插入部分Polymarket热门标签
INSERT INTO tags (slug, label, platform_id, category_id, is_featured, sort_order) VALUES
('politics', 'Politics', 'polymarket', 'politics', 1, 10),
('sports', 'Sports', 'polymarket', 'sports', 1, 9),
('crypto', 'Crypto', 'polymarket', 'crypto', 1, 8),
('trump', 'Trump', 'polymarket', 'politics', 1, 7),
('election-2024', 'Election 2024', 'polymarket', 'politics', 1, 6),
('bitcoin', 'Bitcoin', 'polymarket', 'crypto', 1, 5),
('ethereum', 'Ethereum', 'polymarket', 'crypto', 0, 4),
('nfl', 'NFL', 'polymarket', 'sports', 1, 3),
('nba', 'NBA', 'polymarket', 'sports', 1, 2),
('ukraine', 'Ukraine', 'polymarket', 'politics', 0, 1),
('ai-technology', 'AI Technology', 'polymarket', 'science', 1, 1);

-- 创建视图：活跃平台
CREATE OR REPLACE VIEW v_active_platforms AS
SELECT id, name, adapter_class, api_base_url, website_url, config, sort_order
FROM platforms
WHERE is_active = 1
ORDER BY sort_order;

-- 创建视图：活跃分类
CREATE OR REPLACE VIEW v_active_categories AS
SELECT id, name, name_zh, color, icon
FROM categories
WHERE is_active = 1
ORDER BY sort_order;

-- 创建视图：热门标签
CREATE OR REPLACE VIEW v_featured_tags AS
SELECT t.id, t.slug, t.label, t.platform_id, p.name as platform_name,
       t.category_id, c.name as category_name, t.sort_order
FROM tags t
LEFT JOIN platforms p ON t.platform_id = p.id
LEFT JOIN categories c ON t.category_id = c.id
WHERE t.is_featured = 1;
