"""
DeepSeek AI 服务
用于 CS2 比赛预测分析
"""
import os
import httpx
import json
from typing import Optional, Dict, Any
from datetime import datetime, timedelta

DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions"


class DeepSeekService:
    def __init__(self):
        self.api_key = os.getenv("DEEPSEEK_API_KEY", "")
        # AI 分析缓存 (按战队名称缓存, 30分钟过期)
        self._cache: Dict[str, tuple] = {}  # key -> (data, expire_time)
        self.cache_ttl = 30 * 60  # 30分钟

    def _get_cache_key(self, team1: str, team2: str) -> str:
        """生成缓存 key，确保战队顺序无关"""
        teams = sorted([team1.lower(), team2.lower()])
        return f"ai-{teams[0]}-vs-{teams[1]}"

    def _get_cache(self, key: str) -> Optional[Any]:
        """获取缓存"""
        if key in self._cache:
            data, expire_time = self._cache[key]
            if datetime.now() < expire_time:
                return data
            del self._cache[key]
        return None

    def _set_cache(self, key: str, data: Any):
        """设置缓存"""
        self._cache[key] = (data, datetime.now() + timedelta(seconds=self.cache_ttl))

    async def analyze_match(self, match_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        分析比赛，返回 AI 预测

        match_data 结构:
        {
            "team1": {"name": str, "ranking": int, "winRate": float, ...},
            "team2": {"name": str, "ranking": int, "winRate": float, ...},
            "headToHead": {"totalMatches": int, "team1Wins": int, "team2Wins": int},
            "platform_a": {"team1Odds": float, "team2Odds": float, "volume": float},
            "tournament": {"name": str, "tier": str, "stage": str},
            "bestOf": int
        }
        """
        team1_name = match_data.get("team1", {}).get("name", "Team 1")
        team2_name = match_data.get("team2", {}).get("name", "Team 2")

        # 检查缓存
        cache_key = self._get_cache_key(team1_name, team2_name)
        cached = self._get_cache(cache_key)
        if cached:
            return {"analysis": cached["analysis"], "raw": cached["raw"], "cached": True}

        if not self.api_key:
            return {"error": "DEEPSEEK_API_KEY not configured", "analysis": None}

        prompt = self._build_analysis_prompt(match_data)

        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    DEEPSEEK_API_URL,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {self.api_key}"
                    },
                    json={
                        "model": "deepseek-chat",
                        "messages": [
                            {
                                "role": "system",
                                "content": self._get_system_prompt()
                            },
                            {
                                "role": "user",
                                "content": prompt
                            }
                        ],
                        "temperature": 0.7,
                        "max_tokens": 2000,
                    }
                )

                if response.status_code != 200:
                    return {
                        "error": f"DeepSeek API error: {response.status_code}",
                        "details": response.text,
                        "analysis": None
                    }

                data = response.json()
                content = data.get("choices", [{}])[0].get("message", {}).get("content", "")

                if not content:
                    return {"error": "Empty response from AI", "analysis": None}

                # 尝试解析 JSON
                try:
                    json_content = content
                    # 处理可能的 markdown 代码块
                    import re
                    json_match = re.search(r'```(?:json)?\s*([\s\S]*?)```', content)
                    if json_match:
                        json_content = json_match.group(1).strip()

                    analysis = json.loads(json_content)

                    # 存入缓存
                    self._set_cache(cache_key, {"analysis": analysis, "raw": content})

                    return {"analysis": analysis, "raw": content, "cached": False}

                except json.JSONDecodeError:
                    return {
                        "analysis": None,
                        "raw": content,
                        "error": "Failed to parse AI response as JSON",
                        "cached": False
                    }

        except Exception as e:
            return {"error": str(e), "analysis": None}

    def _get_system_prompt(self) -> str:
        """系统提示词"""
        return """你是一位专业的CS2电竞分析师,拥有丰富的比赛预测经验。你需要基于提供的数据进行深度分析,给出专业的胜负预测。

分析要求:
1. 结合 Platform A 赔率数据和实际战队数据进行对比分析
2. 分析赔率是否合理,是否存在价值投注机会
3. 考虑战队近期状态、地图池优劣、选手个人能力
4. 给出明确的胜负预测和置信度
5. 使用专业的电竞术语
6. 回复使用中文

输出格式要求(JSON):
{
  "prediction": {
    "winner": "战队名称",
    "confidence": 65,
    "score": "2-1",
    "reasoning": "简短的预测理由"
  },
  "marketAnalysis": {
    "platform_aFair": true,
    "valueBet": "哪队有价值" 或 null,
    "expectedValue": 5.2,
    "analysis": "Platform A赔率分析"
  },
  "keyMatchups": [
    "关键对位分析1",
    "关键对位分析2"
  ],
  "mapPrediction": {
    "team1Pick": "地图名",
    "team2Pick": "地图名",
    "decider": "地图名",
    "analysis": "地图BP分析"
  },
  "riskFactors": [
    "风险因素1",
    "风险因素2"
  ],
  "summary": "200字左右的专业总结分析"
}"""

    def _build_analysis_prompt(self, data: Dict[str, Any]) -> str:
        """构建分析提示"""
        team1 = data.get("team1", {})
        team2 = data.get("team2", {})
        h2h = data.get("headToHead", {})
        poly = data.get("platform_a", {})
        tournament = data.get("tournament", {})
        best_of = data.get("bestOf", 3)

        # 格式化选手信息
        team1_players = ", ".join([
            f"{p.get('nickname', p.get('name', 'Unknown'))} ({p.get('role', 'N/A')}, Rating: {p.get('rating', 'N/A')})"
            for p in team1.get("roster", [])
        ]) or "数据暂无"

        team2_players = ", ".join([
            f"{p.get('nickname', p.get('name', 'Unknown'))} ({p.get('role', 'N/A')}, Rating: {p.get('rating', 'N/A')})"
            for p in team2.get("roster", [])
        ]) or "数据暂无"

        # 格式化地图数据
        team1_maps = ", ".join([
            f"{m.get('map', 'Unknown')}: {m.get('winRate', 0):.1f}%"
            for m in team1.get("mapStats", [])
        ]) or "数据暂无"

        team2_maps = ", ".join([
            f"{m.get('map', 'Unknown')}: {m.get('winRate', 0):.1f}%"
            for m in team2.get("mapStats", [])
        ]) or "数据暂无"

        # Platform A 赔率处理
        team1_odds = poly.get("team1Odds", 2.0)
        team2_odds = poly.get("team2Odds", 2.0)
        volume = poly.get("volume", 0)

        return f"""
## 比赛信息
- 赛事: {tournament.get('name', '未知赛事')} ({tournament.get('tier', 'A')}级) - {tournament.get('stage', '未知阶段')}
- 赛制: BO{best_of}

## {team1.get('name', 'Team 1')} 数据
- 世界排名: #{team1.get('ranking', 'N/A')}
- 总胜率: {team1.get('winRate', 50):.1f}%
- 近期胜率(近10场): {team1.get('recentWinRate', 50):.1f}%
- 阵容: {team1_players}
- 地图胜率: {team1_maps}

## {team2.get('name', 'Team 2')} 数据
- 世界排名: #{team2.get('ranking', 'N/A')}
- 总胜率: {team2.get('winRate', 50):.1f}%
- 近期胜率(近10场): {team2.get('recentWinRate', 50):.1f}%
- 阵容: {team2_players}
- 地图胜率: {team2_maps}

## 历史交锋
- 总场次: {h2h.get('totalMatches', 0)}
- {team1.get('name', 'Team 1')}: {h2h.get('team1Wins', 0)}胜
- {team2.get('name', 'Team 2')}: {h2h.get('team2Wins', 0)}胜

## Platform A 实时赔率
- {team1.get('name', 'Team 1')}: {team1_odds:.2f} (隐含胜率: {(100 / team1_odds) if team1_odds > 0 else 0:.1f}%)
- {team2.get('name', 'Team 2')}: {team2_odds:.2f} (隐含胜率: {(100 / team2_odds) if team2_odds > 0 else 0:.1f}%)
- 市场交易量: ${volume / 1000:.0f}K

请基于以上数据进行专业分析,给出胜负预测。注意分析 Platform A 赔率是否反映了真实的胜率,是否存在价值投注机会。
"""


# 单例
deepseek_service = DeepSeekService()
