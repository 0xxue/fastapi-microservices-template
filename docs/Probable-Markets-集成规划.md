# Platform E Markets 集成规划

> Platform E Markets 是基于 BNB Chain (BSC) 的预测市场，使用 USDT 交易。
> 目标：作为第4个聚合平台（Platform A / Platform B / Platform C / **Platform E**）接入，不做独立页面。

---

## 一、现有平台功能对照表

先梳理现有3个聚合平台各自有哪些功能，确定 Platform E 要做到什么程度：

| 功能 | Platform A | Platform B | Platform C | Platform E（计划） |
|------|:----------:|:-------:|:------:|:----------------:|
| **聚合市场列表** | ✅ | ✅ | ✅ | ✅ |
| **平台筛选 Tab** | ✅ | ✅ | ✅ | ✅ |
| **标签/分类筛选** | ✅ | ✅ | ✅ | ✅ |
| **搜索** | ✅ | ✅ | ✅ | ✅ |
| **市场详情页** | ✅ | ✅ | ✅ | ✅ |
| **价格历史/K线** | ✅ | ✅ | ✅ | ✅ |
| **订单簿** | ✅ | ✅ | ✅ | ✅ |
| **最近交易** | ✅ | ✅ | ✅ | ✅ |
| **持仓者列表** | ✅ | ✅ | ❌ | ❌（API暂不支持） |
| **评论** | ✅ | ✅ | ❌ | ❌（API暂不支持） |
| **跨平台比价** | ✅ | ✅ | ✅ | ✅ |
| **最新市场** | ✅ | ✅ | ❌ | ✅ |
| **即将结束** | ✅ | ✅ | ✅ | ✅ |
| **排行榜** | ✅ | ✅ | ✅ | ✅ |
| **大单追踪** | ✅ | ✅ | ❌ | ❌（API暂不支持） |

---

## 二、Platform E API 能力梳理

### 2.1 Market Public API（无需认证）

Base URL: `https://market-api.platform_e.markets`

| 接口 | 用途 | 对应功能 |
|------|------|----------|
| `GET /public/api/v1/events/` | 事件列表（含 markets） | 聚合市场列表 |
| `GET /public/api/v1/events/{id}` | 事件详情 | 市场详情 |
| `GET /public/api/v1/events/slug/{slug}` | 按 slug 查事件 | 市场详情 |
| `GET /public/api/v1/markets/` | 市场列表 | 聚合市场列表 |
| `GET /public/api/v1/markets/{id}` | 市场详情 | 市场详情 |
| `GET /public/api/v1/markets/platform_a/{platform_aId}` | 用 Platform A ID 反查 | **跨平台比价** |
| `GET /public/api/v1/public-search/?q=xxx` | 搜索 | 搜索功能 |
| `GET /public/api/v1/tags/` | 标签列表 | 分类筛选 |

### 2.2 Orderbook API（读取无需认证）

Base URL: `https://api.platform_e.markets`

| 接口 | 用途 | 对应功能 |
|------|------|----------|
| `GET /public/api/v1/price?token_id=xxx&side=BUY` | 单 token 价格 | 价格显示 |
| `POST /public/api/v1/prices` | 批量价格查询 | 市场列表价格 |
| `GET /public/api/v1/midpoint?token_id=xxx` | 中间价 | 价格显示 |
| `GET /public/api/v1/book?token_id=xxx` | 订单簿 | 订单簿 |
| `GET /public/api/v1/prices-history?market=xxx&interval=1h` | 价格历史 | K 线图 |
| `GET /public/api/v1/trades?market=xxx` | 交易记录 | 最近交易 |

### 2.3 特殊说明

- **Event → Markets 结构**：一个 Event 包含多个 Market（跟 Platform A 类似）
- **价格需要两步**：Market Public API 不返回价格，需要拿到 `clobTokenIds` 后去 Orderbook API 查
- **Platform A ID 反查**：`/markets/platform_a/{id}` 可以直接用 Platform A 的 market ID 查到 Platform E 上的对应市场，天然适合做跨平台比价

---

## 三、改动清单

### 3.1 后端

| # | 文件 | 操作 | 说明 |
|---|------|------|------|
| 1 | `backend/app/adapters/platform_e.py` | **新建** | 适配器核心，实现所有 API 调用 |
| 2 | `backend/app/adapters/__init__.py` | **改1行** | 注册到 ADAPTER_REGISTRY |
| 3 | `backend/app/api/market_detail.py` | **改** | 添加 platform_e 的详情/价格历史/订单簿/交易路由 |
| 4 | `database/schema.sql` | **改** | platforms 表加 platform_e 记录 |

### 3.2 前端

| # | 文件 | 操作 | 说明 |
|---|------|------|------|
| 5 | `frontend/src/pages/Home.tsx` | **改** | PLATFORM_CONFIG 加 platform_e 颜色配置 |
| 6 | `frontend/src/pages/LatestMarkets.tsx` | **改** | PLATFORM_CONFIG 加 platform_e |
| 7 | `frontend/src/api/index.ts` | **改** | 加 platform_e 的 market-detail API 类型和调用 |
| 8 | `frontend/src/pages/MarketDetail.tsx` | **改** | 加 isPlatform E 分支，调用 platform_e 详情 API |

### 3.3 不需要改的

- `main.py` — 不需要改，聚合市场自动走 ADAPTER_REGISTRY
- 不需要新建 `api/platform_e.py` 路由 — 没有独立页面
- 不需要新建前端页面 — 走聚合市场 + 通用详情页

---

## 四、各模块详细设计

### 4.1 适配器 `platform_e.py`

```
class Platform EAdapter(BaseAdapter):
    platform_id = "platform_e"
    platform_name = "Platform E"

    market_api = "https://market-api.platform_e.markets"
    orderbook_api = "https://api.platform_e.markets"
```

**必须实现的方法：**

#### `get_markets(limit, offset, order_by, search, tag_slug, **kwargs)`

逻辑：
1. 如果有 `search` → 调 `/public/api/v1/public-search/?q=xxx`
2. 如果有 `tag_slug` → 调 `/public/api/v1/events/?tag_slug=xxx&status=active`
3. 否则 → 调 `/public/api/v1/events/?status=active&sort=volume&limit=xxx`
4. 遍历 events，展开每个 event 下的 markets
5. 收集所有 `clobTokenIds` → 批量调 `POST /prices` 获取价格
6. 归一化为统一 Market 格式

排序映射：
- `volume24hr` → `sort=volume`（Platform E 只有总 volume）
- `volume` → `sort=volume`
- `startDate` → `sort=created_at&ascending=true`
- `liquidity` → `sort=volume`（Platform E 无单独 liquidity 排序）

#### `get_market_detail(market_id)`

逻辑：
1. `market_id` 格式为 event slug（如 `btc-usd-2025-11`）
2. 调 `GET /public/api/v1/events/slug/{slug}`
3. 拿到 clobTokenIds → 查价格
4. 归一化返回

#### `get_price(market_id)`

逻辑：
1. 从 market_id 解析出 token_id
2. 调 `GET /public/api/v1/midpoint?token_id=xxx`

#### `get_market_detail_full(slug)` — 给 market_detail.py 用

逻辑：
1. 调 events/slug 获取完整事件数据
2. 批量查价格
3. 返回包含 outcomes、prices、volume、liquidity 的完整数据

#### `get_price_history(token_id_or_market, interval, start_ts, end_ts)`

逻辑：
1. 调 `GET /public/api/v1/prices-history?market=xxx&interval=1h&startTs=xxx&endTs=xxx`
2. 归一化为 `[{timestamp, price}]` 格式

#### `get_orderbook(token_id)`

逻辑：
1. 调 `GET /public/api/v1/book?token_id=xxx`
2. 归一化为 `{bids: [{price, size}], asks: [{price, size}], spread, mid_price}` 格式

#### `get_recent_trades(market_id, limit)`

逻辑：
1. 调 `GET /public/api/v1/trades?market=xxx&limit=xxx`
2. 归一化为 `[{price, side, size, timestamp}]` 格式

#### `get_tags()`

逻辑：
1. 调 `GET /public/api/v1/tags/?limit=100`
2. 归一化为 `[{slug, label}]` 格式

#### 数据归一化 `_normalize_market(event, market)`

```python
{
    "id": "platform_e_{market_id}",           # 统一 ID 格式
    "title": event["title"] or market["question"],
    "slug": event["slug"],
    "description": event.get("description", ""),
    "platform": "platform_e",
    "platform_name": "Platform E",
    "category": _map_tag_to_category(tags),  # crypto/sports/politics...
    "outcomes": market["outcomes"],           # ["Yes", "No"]
    "prices": {"Yes": 0.65, "No": 0.35},    # 从 Orderbook API 查到的价格
    "volume_24h": 0,                          # Platform E 无 24h volume
    "total_volume": event.get("volume", 0),   # 事件级别的总 volume（USDT）
    "liquidity": market.get("liquidity", 0),
    "end_date": market.get("end_date"),
    "start_date": event.get("start_date"),
    "url": f"https://platform_e.markets/event/{event['slug']}",
    "image": event.get("image"),
    "icon": event.get("icon"),
    "token_ids": market.get("clobTokenIds", []),  # 保留用于价格/订单簿查询
    "condition_id": market.get("condition_id"),
}
```

#### 缓存策略

| 数据 | 内存缓存 | Redis 缓存 | 说明 |
|------|----------|-----------|------|
| 事件列表 | 3 min | 5 min | 与 Platform E 服务端缓存对齐 |
| 事件详情 | 1 min | 2 min | slug 查询 |
| 批量价格 | 15s | 30s | 需要实时性 |
| 订单簿 | 无 | 15s | 高频变化 |
| 价格历史 | 1 min | 2 min | 相对稳定 |
| 交易记录 | 无 | 30s | 频繁更新 |
| 标签列表 | 30 min | 1 hour | 极少变化 |

---

### 4.2 适配器注册 `__init__.py`

```python
from .platform_e import Platform EAdapter

ADAPTER_REGISTRY = {
    "platform_a": Platform AAdapter,
    "platform_b": Platform BAdapter,
    "platform_c": Platform CAdapter,
    "platform_e": Platform EAdapter,     # ← 加这一行
}
```

加入 ADAPTER_REGISTRY 后自动获得：
- ✅ 聚合市场列表（market_service.get_markets 自动并行查询）
- ✅ 平台筛选（前端平台 Tab 自动出现）
- ✅ 跨平台比价（market_service.compare_markets 自动包含）
- ✅ 搜索（search 参数自动传给 get_markets）
- ✅ 最新市场（latest_markets 自动包含）
- ✅ 即将结束（last_chance 自动包含）

---

### 4.3 市场详情路由 `market_detail.py`

新增以下端点（仿照现有 Platform A/Platform C/Platform B 的模式）：

```
GET /market-detail/platform_e/{slug}              → 市场详情
GET /market-detail/platform_e/{slug}/price-history → 价格历史
GET /market-detail/platform_e/{slug}/orderbook     → 订单簿
GET /market-detail/platform_e/{slug}/trades        → 最近交易
GET /market-detail/platform_e/{slug}/full          → 一次性获取全部数据
```

文件头部添加：
```python
from app.adapters.platform_e import Platform EAdapter
platform_e_adapter = Platform EAdapter()
```

---

### 4.4 数据库 `schema.sql`

platforms 表加一行：
```sql
INSERT INTO platforms (id, name, adapter_class, api_base_url, website_url, sort_order)
VALUES ('platform_e', 'Platform E', 'Platform EAdapter', 'https://market-api.platform_e.markets', 'https://platform_e.markets', 4);
```

tags 表加 platform_e 的标签（从 API 动态获取，或预置常用的）：
```sql
-- 可以先不插，适配器 get_tags() 会动态从 API 获取
```

---

### 4.5 前端 Home.tsx — 平台 Tab 配置

```typescript
const PLATFORM_CONFIG = {
  // ... 现有的
  platform_e: {
    label: 'Platform E',
    color: 'text-orange-400',       // Platform E 品牌橙色 #F15A24
    activeColor: 'text-white',
    activeBg: 'bg-orange-600',
  },
};
```

---

### 4.6 前端 API 层 `api/index.ts`

添加 Platform E 的 market-detail API 类型和调用：

```typescript
// 类型定义
interface Platform EMarketDetailData {
  id: number;
  slug: string;
  title: string;
  description: string;
  outcomes: string[];
  prices: Record<string, number>;
  volume: number;
  liquidity: number;
  markets: Platform ESubMarket[];
  image?: string;
  url: string;
  token_ids: string[];
}

// API 调用
platform_e: {
  getMarketDetail: (slug: string) => api.get(`/market-detail/platform_e/${slug}`),
  getPriceHistory: (slug: string, params) => api.get(`/market-detail/platform_e/${slug}/price-history`, { params }),
  getOrderbook: (slug: string, params) => api.get(`/market-detail/platform_e/${slug}/orderbook`, { params }),
  getTrades: (slug: string, params) => api.get(`/market-detail/platform_e/${slug}/trades`, { params }),
  getFullData: (slug: string, params) => api.get(`/market-detail/platform_e/${slug}/full`, { params }),
},
```

---

### 4.7 前端 MarketDetail.tsx

添加 isPlatform E 分支：

```typescript
const isPlatform E = platform?.toLowerCase() === 'platform_e';

// 加载数据
if (isPlatform E) {
  const res = await marketApi.marketDetail.platform_e.getFullData(slug, ...);
  // 设置 market state...
}
```

与现有 isPlatform A / isPlatform C / isPlatform B 并列处理。

---

### 4.8 前端 LatestMarkets.tsx

PLATFORM_CONFIG 加 platform_e 的颜色配置。

---

## 五、跨平台比价的特殊优势

Platform E 提供了 `GET /public/api/v1/markets/platform_a/{platform_aId}` 接口。

这意味着：
1. 在 `compare_markets()` 中，可以直接用 Platform A 的 condition_id 查 Platform E 是否有同一个市场
2. 不需要做标题相似度匹配（其他平台之间需要）
3. 可以精确匹配同一个事件在两个平台上的价格差异

实现方式：
- 在 Platform EAdapter 中添加 `get_market_by_platform_a_id(platform_a_id)` 方法
- 在 market_service.compare_markets() 中，如果来源是 Platform A，优先用 ID 精确匹配

---

## 六、实施顺序

### Phase 1：基础接入（让 Platform E 出现在聚合列表里）
1. 新建 `platform_e.py` 适配器 — 实现 get_markets + _normalize_market + get_tags
2. 注册到 `__init__.py` 的 ADAPTER_REGISTRY
3. 数据库加 platform 记录
4. 前端 PLATFORM_CONFIG 加颜色
5. **验证**：首页聚合列表能看到 Platform E 市场

### Phase 2：市场详情页
6. 适配器实现 get_market_detail_full / get_price_history / get_orderbook / get_recent_trades
7. `market_detail.py` 添加 platform_e 路由
8. 前端 `api/index.ts` 添加 platform_e API 调用
9. 前端 `MarketDetail.tsx` 添加 isPlatform E 分支
10. **验证**：点击 Platform E 市场卡片能进入详情页，看到K线/订单簿/交易

### Phase 3：比价增强
11. 适配器实现 `get_market_by_platform_a_id()` — 用 Platform A ID 反查
12. `market_service.compare_markets()` 中加入 Platform E 精确匹配逻辑
13. **验证**：比价结果中出现 Platform E 价格

---

## 七、风险和注意事项

1. **USDT vs USDC**：Platform E 用的是 USDT (BSC)，其他平台用 USDC。前端显示和 volume 聚合时需注意单位标注。

2. **Volume 数据**：Platform E 的 events API 返回的 `volume` 是总交易量，没有 24h volume。在按 volume24hr 排序时，Platform E 市场可能排名偏后（因为 volume_24h 为 0）。

3. **价格两步获取**：先拿 clobTokenIds，再查价格。聚合列表如果同时请求大量市场的价格，需要控制并发和批量查询的大小。

4. **API 稳定性**：Platform E 是相对较新的平台，API 可能不如 Platform A 稳定。适配器需要做好错误处理和降级。

5. **Rate Limit**：文档未说明限速规则，初期保守设置缓存时间，观察实际表现。

6. **BSC 链特性**：Platform E 跑在 BNB Chain 上，如果后续要做链上数据（Dune）需要用 BSC 的查询。
