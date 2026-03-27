# OpenTwitter & OpenNews MCP 工具合集

> 来源：
> - https://github.com/6551Team/opentwitter-mcp
> - https://github.com/6551Team/opennews-mcp
> - https://clawhub.ai/infra403/opentwitter-mcp
> - https://clawhub.ai/infra403/opennews-mcp
> 整理时间：2026-03-02
> 许可证：MIT

---

## 项目概述

这是 [6551Team](https://6551.io) 出品的两款 **MCP（Model Context Protocol）Server**，让 AI 助手（Claude、Cursor、OpenClaw 等）能够直接访问 Twitter/X 数据和加密货币新闻。

| 工具 | 功能 | API Token |
|------|------|-----------|
| **OpenTwitter MCP** | Twitter/X 用户资料、推文搜索、粉丝追踪、删除推文检测 | [6551.io/mcp](https://6551.io/mcp) |
| **OpenNews MCP** | 加密新闻聚合、AI 评分、交易信号、实时推送 | [6551.io/mcp](https://6551.io/mcp) |

两者共享同一 API 平台（6551.io），Token 在同一处获取。

---

## 一、OpenTwitter MCP

### 功能工具（8 个）

| 工具名 | 功能说明 |
|--------|---------|
| `get_twitter_user` | 按用户名获取用户资料 |
| `get_twitter_user_by_id` | 按数字 ID 获取用户资料 |
| `get_twitter_user_tweets` | 获取指定用户的最近推文 |
| `search_twitter` | 基础关键词和 Hashtag 搜索 |
| `search_twitter_advanced` | 带互动量过滤的高级搜索 |
| `get_twitter_follower_events` | 追踪关注/取关事件 |
| `get_twitter_deleted_tweets` | 获取已删除推文记录 |
| `get_twitter_kol_followers` | 识别 KOL（意见领袖）粉丝 |

### 数据结构

**用户对象**：
- `userId`、`screenName`、`name`、`description`
- `followersCount`、`friendsCount`、`statusesCount`
- `verified` 状态

**推文对象**：
- `id`、`text`、`createdAt`
- `replyCount`、`retweetCount`、`favoriteCount`
- `userScreenName`、`hashtags[]`、`urls[]`

### 安装配置

#### Claude Code
```bash
claude mcp add twitter \
  -e TWITTER_TOKEN=<your-token> \
  -- uv --directory /path/to/twitter-mcp run twitter-mcp
```

#### OpenClaw
```bash
export TWITTER_TOKEN="<your-token>"
cp -r openclaw-skill/opentwitter ~/.openclaw/skills/
```

#### Claude Desktop（`claude_desktop_config.json`）
```json
{
  "mcpServers": {
    "twitter": {
      "command": "uv",
      "args": ["--directory", "/path/to/twitter-mcp", "run", "twitter-mcp"],
      "env": {
        "TWITTER_TOKEN": "<your-token>"
      }
    }
  }
}
```

#### Cursor / Windsurf / Cline / Zed
同样使用 JSON 配置格式，指定 `command`、`args`、`env` 即可。

#### 环境变量

| 变量 | 必填 | 说明 |
|------|------|------|
| `TWITTER_TOKEN` | ✅ | API Bearer Token（从 6551.io/mcp 获取） |
| `TWITTER_API_BASE` | ❌ | 自定义 API URL |
| `TWITTER_MAX_ROWS` | ❌ | 每次查询最大结果数（默认 100） |

#### 配置文件（`config.json`）
```json
{
  "api_base_url": "https://ai.6551.io",
  "api_token": "<your-token>",
  "max_rows": 100
}
```

> 环境变量优先级高于 config.json

### 项目结构

```
opentwitter-mcp/
├── src/twitter_mcp/
│   ├── server.py          # 入口
│   ├── app.py             # FastMCP 实例
│   ├── config.py          # 配置加载
│   ├── api_client.py      # HTTP 客户端
│   └── tools.py           # 8 个工具实现
├── openclaw-skill/        # OpenClaw 集成
├── docs/                  # 多语言文档
├── pyproject.toml         # Python 依赖
└── config.json            # 配置模板
```

---

## 二、OpenNews MCP

### 功能工具（10 个）

| 分类 | 工具名 | 功能说明 |
|------|--------|---------|
| 发现 | `get_news_sources` | 新闻来源树形结构 |
| 发现 | `list_news_types` | 可用来源代码列表 |
| 搜索 | `get_latest_news` | 获取最新文章 |
| 搜索 | `search_news` | 关键词过滤搜索 |
| 搜索 | `search_news_by_coin` | 按币种过滤（BTC、ETH、SOL 等） |
| 搜索 | `get_news_by_engine` | 按类型过滤（news、onchain、meme） |
| 搜索 | `search_news_advanced` | 多条件组合高级搜索 |
| AI | `get_high_score_news` | 按 AI 评分阈值过滤 |
| AI | `get_news_by_signal` | 按交易信号过滤（long/short/neutral） |
| 实时 | `subscribe_latest_news` | WebSocket 实时订阅推送 |

### 数据结构

每篇文章包含：

| 字段 | 说明 |
|------|------|
| `id` | 唯一标识 |
| `text` | 标题/内容 |
| `newsType` | 来源（Bloomberg、CoinDesk 等） |
| `engineType` | 分类：`news`、`listing`、`onchain`、`meme`、`market` |
| `link` | 原文链接 |
| `coins` | 关联币种及匹配类型 |
| `aiRating` | AI 评分（0-100）、信号（long/short/neutral）、摘要 |
| `ts` | 时间戳（毫秒） |

### 安装配置

#### Claude Code
```bash
claude mcp add opennews \
  -e OPENNEWS_TOKEN=<your-token> \
  -- uv --directory /path/to/opennews-mcp run opennews-mcp
```

#### OpenClaw
```bash
export OPENNEWS_TOKEN="<your-token>"
cp -r openclaw-skill/opennews ~/.openclaw/skills/
```

#### Claude Desktop（`claude_desktop_config.json`）
```json
{
  "mcpServers": {
    "opennews": {
      "command": "uv",
      "args": ["--directory", "/path/to/opennews-mcp", "run", "opennews-mcp"],
      "env": {
        "OPENNEWS_TOKEN": "<your-token>"
      }
    }
  }
}
```

#### 环境变量

| 变量 | 必填 | 说明 |
|------|------|------|
| `OPENNEWS_TOKEN` | ✅ | Bearer Token（从 6551.io/mcp 获取） |
| `OPENNEWS_API_BASE` | ❌ | 自定义 REST API URL |
| `OPENNEWS_WSS_URL` | ❌ | 自定义 WebSocket URL |
| `OPENNEWS_MAX_ROWS` | ❌ | 每次查询最大结果数（默认 100） |

#### 配置文件（`config.json`）
```json
{
  "api_base_url": "https://ai.6551.io",
  "wss_url": "wss://ai.6551.io/open/news_wss",
  "api_token": "<your-token>",
  "max_rows": 100
}
```

### 项目结构

```
opennews-mcp/
├── src/opennews_mcp/      # 核心代码
├── openclaw-skill/opennews/ # OpenClaw 集成
├── knowledge/guide.md     # 内嵌文档
├── pyproject.toml         # Python 依赖
└── config.json            # 默认配置
```

---

## 三、兼容客户端一览

两个 MCP Server 均支持以下客户端：

| 客户端 | 配置方式 | 状态 |
|--------|---------|------|
| Claude Code | 一行命令 | ✅ |
| OpenClaw | 复制 skill 目录 | ✅ |
| Claude Desktop | JSON 配置 | ✅ |
| Cursor | JSON 配置 | ✅ |
| Windsurf | JSON 配置 | ✅ |
| Cline | JSON 配置 | ✅ |
| Continue.dev | YAML/JSON | ✅ |
| Cherry Studio | GUI 界面 | ✅ |
| Zed Editor | JSON 配置 | ✅ |

---

## 四、开发与调试

两个项目使用相同的开发流程：

```bash
# 安装依赖
cd /path/to/opentwitter-mcp  # 或 opennews-mcp
uv sync

# 运行 MCP Server
uv run twitter-mcp   # 或 opennews-mcp

# 使用 MCP Inspector 调试
npx @modelcontextprotocol/inspector uv --directory /path/to/项目 run twitter-mcp
```

---

## 五、快速对比

| 特性 | OpenTwitter MCP | OpenNews MCP |
|------|----------------|--------------|
| 数据源 | Twitter/X | 加密货币新闻聚合 |
| 工具数量 | 8 | 10 |
| 实时推送 | ❌ | ✅ WebSocket |
| AI 评分 | ❌ | ✅ 0-100 分 + 交易信号 |
| 币种过滤 | ❌ | ✅ BTC/ETH/SOL 等 |
| KOL 追踪 | ✅ | ❌ |
| 删除推文检测 | ✅ | ❌ |
| 关注/取关事件 | ✅ | ❌ |
| Token 获取 | 6551.io/mcp | 6551.io/mcp |
| 语言 | Python (FastMCP) | Python (FastMCP) |

---

## 参考链接

- **API Token 获取**：https://6551.io/mcp
- **OpenTwitter GitHub**：https://github.com/6551Team/opentwitter-mcp
- **OpenNews GitHub**：https://github.com/6551Team/opennews-mcp
- **ClawHub (OpenTwitter)**：https://clawhub.ai/infra403/opentwitter-mcp
- **ClawHub (OpenNews)**：https://clawhub.ai/infra403/opennews-mcp
