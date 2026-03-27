# Market Radar 微服务

Platform A 市场异动雷达独立微服务，可单独部署到独立服务器。

## 架构

```
┌─────────────────┐     ┌─────────────────┐
│   Worker 线程    │────▶│   内存缓存       │
│ (每30秒更新数据)  │     │ (events/stats)  │
└─────────────────┘     └────────┬────────┘
                                 │
                                 ▼
                        ┌─────────────────┐
                        │   FastAPI       │
                        │ (从缓存读取,<100ms)│
                        └─────────────────┘
```

## 快速启动

```bash
# 安装依赖
pip install -r requirements.txt

# 启动服务 (默认端口 8011)
python api.py

# 或使用启动脚本
chmod +x run.sh
./run.sh
```

## 配置

通过环境变量配置:

| 变量 | 默认值 | 说明 |
|------|--------|------|
| MARKET_RADAR_PORT | 8011 | API 端口 |
| MARKET_RADAR_HOST | 0.0.0.0 | 监听地址 |
| WORKER_INTERVAL | 30 | 数据更新间隔(秒) |
| MARKETS_TO_ANALYZE | 50 | 分析市场数量 |
| TRADES_PER_MARKET | 200 | 每市场交易数量 |
| CACHE_TYPE | file | 缓存类型 (file/redis) |

## API 端点

- `GET /health` - 健康检查
- `GET /api/v1/market-radar` - 获取异动事件
- `GET /api/v1/market-radar/hot-markets` - 热门异动市场
- `GET /api/v1/market-radar/config` - 配置信息

## 与主服务集成

主服务通过 HTTP 代理调用本服务:

```python
# 在主后端配置
MARKET_RADAR_SERVICE_URL = "http://radar-server:8011"
```

## 独立部署

1. 复制整个 `services/market-radar` 目录到目标服务器
2. 安装依赖: `pip install -r requirements.txt`
3. 配置环境变量
4. 启动: `python api.py`
5. 使用 systemd/supervisor 管理进程 (生产环境)
