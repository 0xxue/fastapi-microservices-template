# 微服务架构说明

本目录包含可独立部署的微服务模块。

## 架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (React)                          │
│                      http://localhost:5173                       │
└─────────────────────────────────┬───────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Main Backend (FastAPI)                       │
│                      http://localhost:8001                       │
│                                                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │   Markets   │  │  Platform D  │  │   Platform C    │  ...         │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
│                                                                  │
│  USE_MICROSERVICES=false (默认)     USE_MICROSERVICES=true       │
│  ┌──────────────────────┐          ┌──────────────────────┐     │
│  │ 内置 whale_trades    │          │   Service Proxy      │     │
│  │ 内置 market_radar    │          │   (HTTP 代理)        │     │
│  └──────────────────────┘          └──────────┬───────────┘     │
└─────────────────────────────────────────────────┼───────────────┘
                                                  │
                    ┌─────────────────────────────┼─────────────────────────────┐
                    │                             │                             │
                    ▼                             ▼                             ▼
    ┌───────────────────────┐     ┌───────────────────────┐     ┌───────────────────────┐
    │   Market Radar        │     │    Smart Money        │     │    Future Service     │
    │   (独立服务器 A)       │     │    (独立服务器 B)      │     │    (独立服务器 C)      │
    │   Port: 8011          │     │    Port: 8012         │     │    Port: 801X         │
    │                       │     │                       │     │                       │
    │  ┌─────────────────┐  │     │  ┌─────────────────┐  │     │  ┌─────────────────┐  │
    │  │  Worker 线程    │  │     │  │  Worker 线程    │  │     │  │  Worker 线程    │  │
    │  │ (每30秒更新)    │  │     │  │ (每30秒更新)    │  │     │  │ (每30秒更新)    │  │
    │  └────────┬────────┘  │     │  └────────┬────────┘  │     │  └────────┬────────┘  │
    │           │           │     │           │           │     │           │           │
    │           ▼           │     │           ▼           │     │           ▼           │
    │  ┌─────────────────┐  │     │  ┌─────────────────┐  │     │  ┌─────────────────┐  │
    │  │   内存缓存      │  │     │  │   内存缓存      │  │     │  │   内存缓存      │  │
    │  └────────┬────────┘  │     │  └────────┬────────┘  │     │  └────────┬────────┘  │
    │           │           │     │           │           │     │           │           │
    │           ▼           │     │           ▼           │     │           ▼           │
    │  ┌─────────────────┐  │     │  ┌─────────────────┐  │     │  ┌─────────────────┐  │
    │  │  FastAPI (<100ms)│ │     │  │  FastAPI (<100ms)│ │     │  │  FastAPI (<100ms)│ │
    │  └─────────────────┘  │     │  └─────────────────┘  │     │  └─────────────────┘  │
    └───────────────────────┘     └───────────────────────┘     └───────────────────────┘
```

## 两种运行模式

### 1. 本地模式 (默认)

所有功能在主后端运行，适合开发和单服务器部署：

```bash
# 启动主后端 (包含所有功能)
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8001
```

### 2. 微服务模式

各模块独立运行，主后端代理请求，适合分布式部署：

```bash
# 服务器 A: 启动 Market Radar 微服务
cd services/market-radar
pip install -r requirements.txt
python api.py  # 默认端口 8011

# 服务器 B: 启动 Smart Money 微服务
cd services/smart-money
pip install -r requirements.txt
python api.py  # 默认端口 8012

# 主服务器: 启动主后端 (代理模式)
cd backend
export USE_MICROSERVICES=true
export MARKET_RADAR_URL=http://服务器A:8011
export SMART_MONEY_URL=http://服务器B:8012
python -m uvicorn app.main:app --host 0.0.0.0 --port 8001
```

## 环境变量

### 主后端

| 变量 | 默认值 | 说明 |
|------|--------|------|
| USE_MICROSERVICES | false | 是否使用微服务模式 |
| MARKET_RADAR_URL | http://localhost:8011 | Market Radar 服务地址 |
| SMART_MONEY_URL | http://localhost:8012 | Smart Money 服务地址 |
| PROXY_TIMEOUT | 30 | 代理请求超时(秒) |

### Market Radar 服务

| 变量 | 默认值 | 说明 |
|------|--------|------|
| MARKET_RADAR_PORT | 8011 | 服务端口 |
| WORKER_INTERVAL | 30 | 数据更新间隔(秒) |
| MARKETS_TO_ANALYZE | 50 | 分析市场数量 |

### Smart Money 服务

| 变量 | 默认值 | 说明 |
|------|--------|------|
| SMART_MONEY_PORT | 8012 | 服务端口 |
| WORKER_INTERVAL | 30 | 数据更新间隔(秒) |
| MIN_TRADE_AMOUNT | 1000 | 最小交易金额 |

## 服务目录结构

```
services/
├── market-radar/           # 异动雷达服务
│   ├── config.py          # 配置
│   ├── worker.py          # 数据采集 Worker
│   ├── api.py             # FastAPI 服务
│   ├── requirements.txt   # 依赖
│   ├── run.sh             # 启动脚本
│   └── README.md          # 说明文档
│
├── smart-money/            # 聪明钱服务
│   ├── config.py
│   ├── worker.py
│   ├── api.py
│   ├── requirements.txt
│   └── run.sh
│
└── README.md               # 本文件
```

## 添加新微服务

1. 创建 `services/新服务名/` 目录
2. 复制现有服务结构
3. 修改 `config.py` 配置
4. 实现 `worker.py` 数据采集
5. 实现 `api.py` API 接口
6. 在 `backend/app/api/service_proxy.py` 添加代理路由
7. 更新主后端环境变量

## 生产部署建议

1. 使用 systemd 或 supervisor 管理进程
2. 使用 nginx 反向代理
3. 配置进程自动重启
4. 监控服务健康状态 (`/health` 端点)
5. 考虑使用 Redis 替代文件缓存
