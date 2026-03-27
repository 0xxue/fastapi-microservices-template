import os
"""
模拟跟单路由服务 - 智能分发请求到对应服务器
支持N台服务器动态扩展
"""
import json
import httpx
from fastapi import FastAPI, Request, Response, HTTPException
from fastapi.responses import StreamingResponse
import logging
from pathlib import Path
import re

# 配置日志
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="SimTrade Router Service")

# 配置文件路径
CONFIG_FILE = Path(__file__).parent / "servers.json"

# 服务器映射表（内存缓存）
SERVER_MAP = {}

def load_server_config():
    """加载服务器配置"""
    global SERVER_MAP
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            config = json.load(f)
            SERVER_MAP = {
                str(server['id']): {
                    'url': f"http://{server['ip']}:{server['port']}",
                    'name': server['name'],
                    'status': server.get('status', 'active')
                }
                for server in config['servers']
                if server.get('status') != 'disabled'
            }
        logger.info(f"✅ 加载服务器配置成功: {len(SERVER_MAP)} 台服务器")
        return True
    except Exception as e:
        logger.error(f"❌ 加载配置失败: {e}")
        return False

def extract_server_id(request: Request) -> str:
    """
    从请求中提取server_id
    优先级：
    1. Authorization token中的user_id
    2. 路径参数中的user_id
    3. 查询参数中的user_id
    4. 默认server_id=1（生产服务器）
    """
    # 1. 尝试从 Authorization header 提取
    auth_header = request.headers.get("Authorization", "")
    if auth_header:
        # 简单实现：从token中提取user_id
        # 实际应该解析JWT token
        match = re.search(r'u_(\d+)_', auth_header)
        if match:
            return match.group(1)

    # 2. 从路径中提取 user_id
    path = request.url.path
    match = re.search(r'/user/info/u_(\d+)_', path)
    if match:
        return match.group(1)

    # 3. 从查询参数提取
    if 'user_id' in request.query_params:
        user_id = request.query_params['user_id']
        match = re.search(r'u_(\d+)_', user_id)
        if match:
            return match.group(1)

    # 4. 默认路由到服务器1（生产服务器）
    return "1"

def get_backend_server(server_id: str) -> str:
    """获取后端服务器URL"""
    server = SERVER_MAP.get(server_id)

    if not server or server['status'] != 'active':
        # 如果服务器不存在或不可用，回退到服务器1
        logger.warning(f"⚠️  服务器 {server_id} 不可用，回退到服务器1")
        server_id = "1"
        server = SERVER_MAP.get("1")

    if not server:
        raise HTTPException(status_code=503, detail="没有可用的后端服务器")

    return server['url']

@app.on_event("startup")
async def startup_event():
    """启动时加载配置"""
    load_server_config()

@app.get("/reload-config")
async def reload_config():
    """重新加载配置（热更新）"""
    success = load_server_config()
    if success:
        return {"status": "ok", "servers": len(SERVER_MAP)}
    else:
        raise HTTPException(status_code=500, detail="配置加载失败")

@app.get("/health")
async def health_check():
    """健康检查"""
    return {
        "status": "ok",
        "service": "sim-trade-router",
        "servers": len(SERVER_MAP)
    }

@app.get("/api/sim-trade/stats")
async def get_aggregated_stats():
    """
    聚合所有服务器的统计数据
    返回系统总体统计（所有服务器的总和）
    """
    total_users = 0
    total_follows = 0
    max_follows = 0
    total_open_positions = 0

    # 查询所有活跃服务器
    async with httpx.AsyncClient(timeout=10.0) as client:
        for server_id, server_info in SERVER_MAP.items():
            if server_info['status'] != 'active':
                continue

            try:
                # 查询每个服务器的stats
                url = f"{server_info['url']}/api/sim-trade/stats"
                response = await client.get(url)
                if response.status_code == 200:
                    stats = response.json()
                    total_users += stats.get('total_users', 0)
                    total_follows += stats.get('total_follows', 0)
                    max_follows += stats.get('max_follows', 0)
                    total_open_positions += stats.get('total_open_positions', 0)
            except Exception as e:
                logger.warning(f"⚠️  获取服务器 {server_id} 统计失败: {e}")
                continue

    return {
        "total_users": total_users,
        "total_follows": total_follows,
        "max_follows": max_follows,
        "total_open_positions": total_open_positions,
        "available_slots": max_follows - total_follows
    }

@app.get("/api/sim-trade/check-nickname")
async def check_nickname_globally(nickname: str):
    """
    全局检查昵称是否已被使用（跨所有服务器）
    返回: {"available": true/false, "server_id": X}
    """
    # 查询所有活跃服务器
    async with httpx.AsyncClient(timeout=10.0) as client:
        for server_id, server_info in SERVER_MAP.items():
            if server_info['status'] != 'active':
                continue

            try:
                # 检查每个服务器是否有该昵称
                url = f"{server_info['url']}/api/sim-trade/check-nickname-local"
                response = await client.get(url, params={"nickname": nickname})
                if response.status_code == 200:
                    result = response.json()
                    if not result.get('available', True):
                        # 昵称已被使用
                        return {
                            "available": False,
                            "server_id": server_id,
                            "message": f"昵称已在服务器{server_id}被使用"
                        }
            except Exception as e:
                logger.warning(f"⚠️  检查服务器 {server_id} 昵称失败: {e}")
                continue

    # 所有服务器都没有该昵称
    return {
        "available": True,
        "message": "昵称可用"
    }

async def check_global_seats() -> tuple[int, int]:
    """检查全局席位使用情况，返回 (当前使用, 总容量)"""
    total_follows = 0
    max_follows = 0

    async with httpx.AsyncClient(timeout=10.0) as client:
        for server_id, server_info in SERVER_MAP.items():
            if server_info['status'] != 'active':
                continue
            try:
                url = f"{server_info['url']}/api/sim-trade/stats"
                response = await client.get(url)
                if response.status_code == 200:
                    stats = response.json()
                    total_follows += stats.get('total_follows', 0)
                    max_follows += stats.get('max_follows', 0)
            except Exception as e:
                logger.warning(f"⚠️  获取服务器 {server_id} 统计失败: {e}")

    return total_follows, max_follows

@app.api_route("/api/sim-trade/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def route_request(request: Request, path: str):
    """
    智能路由请求到对应的后端服务器
    """
    # 特殊规则1：所有注册请求强制路由到扩展服务器（server_id=2）
    if path == "register":
        server_id = "2"  # 强制使用扩展服务器
        logger.info(f"🆕 注册请求，强制路由到扩展服务器(server_id=2)")
    # 特殊规则2：添加跟单前检查全局席位
    elif path == "follow" and request.method == "POST":
        # 检查全局席位
        current, maximum = await check_global_seats()
        if current >= maximum:
            raise HTTPException(
                status_code=400,
                detail=f"系统跟单已满 ({current}/{maximum})，暂时无法添加新跟单"
            )
        logger.info(f"✅ 全局席位检查通过: {current}/{maximum}")
        # 提取server_id，路由到用户所在服务器
        server_id = extract_server_id(request)
    else:
        # 提取server_id
        server_id = extract_server_id(request)

    # 获取后端服务器URL
    backend_url = get_backend_server(server_id)

    # 构建完整URL
    full_url = f"{backend_url}/api/sim-trade/{path}"

    # 添加查询参数
    if request.url.query:
        full_url += f"?{request.url.query}"

    logger.info(f"📡 路由: server_id={server_id}, path={path}, backend={backend_url}")

    try:
        # 准备请求
        headers = dict(request.headers)
        # 移除hop-by-hop headers
        for header in ['host', 'connection', 'keep-alive', 'transfer-encoding']:
            headers.pop(header, None)

        # 转发请求
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.request(
                method=request.method,
                url=full_url,
                headers=headers,
                content=await request.body(),
                follow_redirects=True
            )

            # 构建响应
            response_headers = dict(response.headers)
            # 移除hop-by-hop headers
            for header in ['connection', 'keep-alive', 'transfer-encoding']:
                response_headers.pop(header, None)

            return Response(
                content=response.content,
                status_code=response.status_code,
                headers=response_headers
            )

    except httpx.TimeoutException:
        logger.error(f"❌ 请求超时: {full_url}")
        raise HTTPException(status_code=504, detail="后端服务器响应超时")
    except httpx.ConnectError:
        logger.error(f"❌ 连接失败: {full_url}")
        raise HTTPException(status_code=503, detail="无法连接到后端服务器")
    except Exception as e:
        logger.error(f"❌ 路由失败: {e}")
        raise HTTPException(status_code=500, detail=f"路由错误: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=9000, log_level="info")
