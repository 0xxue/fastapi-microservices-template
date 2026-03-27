# Sim-Trade 智能路由服务

## 功能说明

这是模拟跟单系统的智能路由服务，负责将用户请求路由到正确的后端服务器。

## 架构设计

### 用户ID编码方案
- 格式: `u_{server_id}_{random_id}`
- 示例:
  - `u_1_abc123` → 路由到生产服务器 (localhost)
  - `u_2_def456` → 路由到扩展服务器 (YOUR_SERVER_IP)

### 路由逻辑
1. 从请求中提取 user_id (优先级: Authorization header > 路径参数 > 查询参数)
2. 解析 server_id
3. 查找服务器配置
4. 转发请求到对应后端

### 扩展性
- 添加新服务器只需更新 `servers.json`
- 支持热更新配置 (访问 `/reload-config`)
- 无需重启服务

## 部署说明

### 1. 安装依赖
```bash
cd /www/predict-market/services/sim-trade-router
pip install -r requirements.txt
```

### 2. 启动服务
```bash
# PM2 方式
pm2 start main.py --name sim-trade-router --interpreter python3

# 或直接运行
python main.py
```

### 3. 端口
- 默认端口: 9000
- 访问: http://localhost:9000

### 4. Nginx 配置
```nginx
location /api/sim-trade/ {
    proxy_pass http://127.0.0.1:9000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

## API 端点

- `GET /health` - 健康检查
- `GET /reload-config` - 重新加载服务器配置
- `ALL /api/sim-trade/*` - 智能路由转发

## 配置文件

### servers.json
定义所有后端服务器的映射关系:
```json
{
  "servers": [
    {
      "id": 1,
      "name": "生产服务器",
      "ip": "localhost",
      "port": 8001,
      "status": "active"
    }
  ]
}
```

## 添加新服务器

1. 编辑 `servers.json` 添加新服务器配置
2. 访问 `GET /reload-config` 热更新
3. 新用户注册时自动使用新 server_id

## 监控

```bash
# 查看日志
pm2 logs sim-trade-router

# 查看状态
curl http://localhost:9000/health
```
