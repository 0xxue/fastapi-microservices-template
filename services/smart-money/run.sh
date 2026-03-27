#!/bin/bash
# Smart Money 微服务启动脚本

# 配置 (可通过环境变量覆盖)
export SMART_MONEY_PORT=${SMART_MONEY_PORT:-8012}
export SMART_MONEY_HOST=${SMART_MONEY_HOST:-0.0.0.0}
export WORKER_INTERVAL=${WORKER_INTERVAL:-30}
export MIN_TRADE_AMOUNT=${MIN_TRADE_AMOUNT:-1000}

echo "=========================================="
echo "  Smart Money Service"
echo "=========================================="
echo "Port: $SMART_MONEY_PORT"
echo "Worker Interval: ${WORKER_INTERVAL}s"
echo "Min Trade Amount: \$${MIN_TRADE_AMOUNT}"
echo "=========================================="

# 创建数据目录
mkdir -p data

# 启动服务
python api.py
