#!/bin/bash
# Market Radar 微服务启动脚本

# 配置 (可通过环境变量覆盖)
export MARKET_RADAR_PORT=${MARKET_RADAR_PORT:-8011}
export MARKET_RADAR_HOST=${MARKET_RADAR_HOST:-0.0.0.0}
export WORKER_INTERVAL=${WORKER_INTERVAL:-30}
export MARKETS_TO_ANALYZE=${MARKETS_TO_ANALYZE:-50}

echo "=========================================="
echo "  Market Radar Service"
echo "=========================================="
echo "Port: $MARKET_RADAR_PORT"
echo "Worker Interval: ${WORKER_INTERVAL}s"
echo "Markets to Analyze: $MARKETS_TO_ANALYZE"
echo "=========================================="

# 创建数据目录
mkdir -p data

# 启动服务
python api.py
