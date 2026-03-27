"""
Odds Compare API
多平台 NBA 赔率对比
"""
import asyncio
import os
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Dict
from collections import defaultdict, deque
from pathlib import Path

import httpx
from fastapi import APIRouter, Query

router = APIRouter()

# 加载 .env 文件
def load_env():
    # 尝试多个位置
    possible_paths = [
        Path(__file__).parent.parent.parent.parent / ".env",  # predict-market/.env
        Path(__file__).parent.parent.parent / ".env",  # backend/.env
    ]
    for env_path in possible_paths:
        if env_path.exists():
            with open(env_path, encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#') and '=' in line:
                        key, value = line.split('=', 1)
                        if key not in os.environ:
                            os.environ[key] = value
            break

load_env()

# ============ 配置 ============

ODDS_API_KEY = os.getenv("ODDS_API_KEY", "")
POLYMARKET_GAMMA_API = "https://gamma-api.platform_a.com"
KALSHI_API = "https://api.elections.platform_c.com/trade-api/v2"
ODDS_API_URL = "https://api.the-odds-api.com/v4"

NBA_TAG_ID = "745"  # Platform A NBA tag
NBA_SERIES = "KXNBAGAME"  # Platform C NBA series

# 缓存
cache = {
    "data": None,
    "timestamp": None,
    "duration": 120  # 120秒缓存，减少外部API调用频率
}

# 历史数据存储
game_history = defaultdict(lambda: {
    'diff_history': deque(maxlen=60),
    'poly_history': deque(maxlen=60),
    'platform_c_history': deque(maxlen=60),
    'timestamps': deque(maxlen=60)
})

# ============ 球队映射 ============

TEAM_LOGOS = {
    'ATL': 'https://a.espncdn.com/i/teamlogos/nba/500/atl.png',
    'BOS': 'https://a.espncdn.com/i/teamlogos/nba/500/bos.png',
    'BKN': 'https://a.espncdn.com/i/teamlogos/nba/500/bkn.png',
    'CHA': 'https://a.espncdn.com/i/teamlogos/nba/500/cha.png',
    'CHI': 'https://a.espncdn.com/i/teamlogos/nba/500/chi.png',
    'CLE': 'https://a.espncdn.com/i/teamlogos/nba/500/cle.png',
    'DAL': 'https://a.espncdn.com/i/teamlogos/nba/500/dal.png',
    'DEN': 'https://a.espncdn.com/i/teamlogos/nba/500/den.png',
    'DET': 'https://a.espncdn.com/i/teamlogos/nba/500/det.png',
    'GSW': 'https://a.espncdn.com/i/teamlogos/nba/500/gs.png',
    'HOU': 'https://a.espncdn.com/i/teamlogos/nba/500/hou.png',
    'IND': 'https://a.espncdn.com/i/teamlogos/nba/500/ind.png',
    'LAC': 'https://a.espncdn.com/i/teamlogos/nba/500/lac.png',
    'LAL': 'https://a.espncdn.com/i/teamlogos/nba/500/lal.png',
    'MEM': 'https://a.espncdn.com/i/teamlogos/nba/500/mem.png',
    'MIA': 'https://a.espncdn.com/i/teamlogos/nba/500/mia.png',
    'MIL': 'https://a.espncdn.com/i/teamlogos/nba/500/mil.png',
    'MIN': 'https://a.espncdn.com/i/teamlogos/nba/500/min.png',
    'NOP': 'https://a.espncdn.com/i/teamlogos/nba/500/no.png',
    'NYK': 'https://a.espncdn.com/i/teamlogos/nba/500/ny.png',
    'OKC': 'https://a.espncdn.com/i/teamlogos/nba/500/okc.png',
    'ORL': 'https://a.espncdn.com/i/teamlogos/nba/500/orl.png',
    'PHI': 'https://a.espncdn.com/i/teamlogos/nba/500/phi.png',
    'PHX': 'https://a.espncdn.com/i/teamlogos/nba/500/phx.png',
    'POR': 'https://a.espncdn.com/i/teamlogos/nba/500/por.png',
    'SAC': 'https://a.espncdn.com/i/teamlogos/nba/500/sac.png',
    'SAS': 'https://a.espncdn.com/i/teamlogos/nba/500/sa.png',
    'TOR': 'https://a.espncdn.com/i/teamlogos/nba/500/tor.png',
    'UTA': 'https://a.espncdn.com/i/teamlogos/nba/500/utah.png',
    'WAS': 'https://a.espncdn.com/i/teamlogos/nba/500/wsh.png',
}

NBA_TEAMS = {
    'ATL': ('Hawks', 'Atlanta', 'Atlanta Hawks'),
    'BOS': ('Celtics', 'Boston', 'Boston Celtics'),
    'BKN': ('Nets', 'Brooklyn', 'Brooklyn Nets'),
    'CHA': ('Hornets', 'Charlotte', 'Charlotte Hornets'),
    'CHI': ('Bulls', 'Chicago', 'Chicago Bulls'),
    'CLE': ('Cavaliers', 'Cleveland', 'Cleveland Cavaliers'),
    'DAL': ('Mavericks', 'Dallas', 'Dallas Mavericks'),
    'DEN': ('Nuggets', 'Denver', 'Denver Nuggets'),
    'DET': ('Pistons', 'Detroit', 'Detroit Pistons'),
    'GSW': ('Warriors', 'Golden State', 'Golden State Warriors'),
    'HOU': ('Rockets', 'Houston', 'Houston Rockets'),
    'IND': ('Pacers', 'Indiana', 'Indiana Pacers'),
    'LAC': ('Clippers', 'Los Angeles C', 'Los Angeles Clippers'),
    'LAL': ('Lakers', 'Los Angeles L', 'Los Angeles Lakers'),
    'MEM': ('Grizzlies', 'Memphis', 'Memphis Grizzlies'),
    'MIA': ('Heat', 'Miami', 'Miami Heat'),
    'MIL': ('Bucks', 'Milwaukee', 'Milwaukee Bucks'),
    'MIN': ('Timberwolves', 'Minnesota', 'Minnesota Timberwolves'),
    'NOP': ('Pelicans', 'New Orleans', 'New Orleans Pelicans'),
    'NYK': ('Knicks', 'New York K', 'New York Knicks'),
    'OKC': ('Thunder', 'Oklahoma City', 'Oklahoma City Thunder'),
    'ORL': ('Magic', 'Orlando', 'Orlando Magic'),
    'PHI': ('76ers', 'Philadelphia', 'Philadelphia 76ers'),
    'PHX': ('Suns', 'Phoenix', 'Phoenix Suns'),
    'POR': ('Trail Blazers', 'Portland', 'Portland Trail Blazers'),
    'SAC': ('Kings', 'Sacramento', 'Sacramento Kings'),
    'SAS': ('Spurs', 'San Antonio', 'San Antonio Spurs'),
    'TOR': ('Raptors', 'Toronto', 'Toronto Raptors'),
    'UTA': ('Jazz', 'Utah', 'Utah Jazz'),
    'WAS': ('Wizards', 'Washington', 'Washington Wizards'),
}

POLYMARKET_TO_CODE = {v[0]: k for k, v in NBA_TEAMS.items()}
KALSHI_TO_CODE = {v[1]: k for k, v in NBA_TEAMS.items()}
FULLNAME_TO_CODE = {v[2]: k for k, v in NBA_TEAMS.items()}


def normalize_team_name(name: str, platform: str = 'platform_a') -> Optional[str]:
    """标准化球队名称为代码"""
    name = name.strip()
    if platform == 'platform_a':
        return POLYMARKET_TO_CODE.get(name)
    elif platform == 'platform_c':
        return KALSHI_TO_CODE.get(name)
    elif platform in ['odds_api', 'manifold']:
        return FULLNAME_TO_CODE.get(name)
    else:
        return (POLYMARKET_TO_CODE.get(name) or
                KALSHI_TO_CODE.get(name) or
                FULLNAME_TO_CODE.get(name))


# ============ API 获取函数 ============

async def fetch_platform_a_games(client: httpx.AsyncClient, date_filter: Optional[str] = None) -> List[Dict]:
    """获取 Platform A NBA 比赛"""
    try:
        params = {
            'closed': 'false',
            'tag_id': NBA_TAG_ID,
            'limit': '100'
        }
        response = await client.get(f"{POLYMARKET_GAMMA_API}/events", params=params)
        response.raise_for_status()
        events = response.json()

        games = []
        for event in events:
            title = event.get('title', '')
            slug = event.get('slug', '')

            if ' vs. ' not in title:
                continue

            if date_filter and date_filter not in slug:
                continue

            teams = title.split(' vs. ')
            if len(teams) != 2:
                continue

            away_team = teams[0].strip()
            home_team = teams[1].strip()

            away_code = normalize_team_name(away_team, 'platform_a')
            home_code = normalize_team_name(home_team, 'platform_a')

            if not away_code or not home_code:
                continue

            # 查找主市场
            winner_market = None
            for market in event.get('markets', []):
                question = market.get('question', '')
                if question == title:
                    winner_market = market
                    break

            if not winner_market:
                for market in event.get('markets', []):
                    question = market.get('question', '')
                    if 'Moneyline' in question and '1H' not in question:
                        winner_market = market
                        break

            if not winner_market:
                continue

            try:
                import json
                import math
                outcomes = json.loads(winner_market.get('outcomes', '[]'))
                prices = json.loads(winner_market.get('outcomePrices', '[]'))

                if len(outcomes) != 2 or len(prices) != 2:
                    continue

                outcome_data = []
                for outcome, price in zip(outcomes, prices):
                    team_code = normalize_team_name(outcome, 'platform_a')
                    if team_code:
                        outcome_data.append({
                            'code': team_code,
                            'raw_prob': float(price) * 100
                        })

                if len(outcome_data) != 2:
                    continue

                # 标准化概率
                prob1 = outcome_data[0]['raw_prob']
                prob2 = outcome_data[1]['raw_prob']
                floor1 = math.floor(prob1)
                floor2 = math.floor(prob2)
                remainder = 100 - (floor1 + floor2)

                if prob1 <= prob2:
                    outcome_data[0]['prob'] = floor1 + remainder
                    outcome_data[1]['prob'] = floor2
                else:
                    outcome_data[0]['prob'] = floor1
                    outcome_data[1]['prob'] = floor2 + remainder

                probs = {
                    outcome_data[0]['code']: outcome_data[0]['prob'],
                    outcome_data[1]['code']: outcome_data[1]['prob']
                }

                games.append({
                    'platform': 'Platform A',
                    'away_team': away_team,
                    'home_team': home_team,
                    'away_code': away_code,
                    'home_code': home_code,
                    'away_prob': probs.get(away_code, 0),
                    'home_prob': probs.get(home_code, 0),
                    'slug': slug,
                    'end_date': winner_market.get('endDate', ''),
                    'url': f'https://platform_a.com/event/{slug}',
                })
            except Exception:
                continue

        return games
    except Exception as e:
        print(f"[OddsCompare] Platform A error: {e}")
        return []


async def fetch_platform_c_games(client: httpx.AsyncClient) -> List[Dict]:
    """获取 Platform C NBA 比赛"""
    try:
        params = {
            'series_ticker': NBA_SERIES,
            'status': 'open',
            'limit': '100'
        }
        response = await client.get(f"{KALSHI_API}/markets", params=params)
        response.raise_for_status()
        data = response.json()
        markets = data.get('markets', [])

        games_dict = defaultdict(dict)

        for market in markets:
            title = market.get('title', '')

            if 'Winner?' not in title:
                continue

            ticker = market.get('ticker', '')
            parts = ticker.split('-')
            if len(parts) < 3:
                continue

            game_id = parts[1]
            team_code = parts[2]

            title_clean = title.replace(' Winner?', '')
            # 支持 "vs" 和 "at" 两种格式
            if ' vs ' in title_clean:
                teams = title_clean.split(' vs ')
            elif ' at ' in title_clean:
                teams = title_clean.split(' at ')
            else:
                continue

            if len(teams) != 2:
                continue

            away_team = teams[0].strip()
            home_team = teams[1].strip()

            away_code = normalize_team_name(away_team, 'platform_c')
            home_code = normalize_team_name(home_team, 'platform_c')

            if not away_code or not home_code:
                continue

            # 获取价格 - 优先使用 last_price，如果为0则使用 bid/ask 中间价
            last_price = market.get('last_price', 0)
            if last_price == 0:
                # 使用 yes_bid 和 yes_ask 的中间价
                yes_bid = market.get('yes_bid', 0)
                yes_ask = market.get('yes_ask', 0)
                if yes_bid > 0 and yes_ask > 0:
                    last_price = (yes_bid + yes_ask) / 2
                elif yes_bid > 0:
                    last_price = yes_bid
                elif yes_ask > 0:
                    last_price = yes_ask

            if game_id not in games_dict:
                games_dict[game_id] = {
                    'platform': 'Platform C',
                    'away_team': away_team,
                    'home_team': home_team,
                    'away_code': away_code,
                    'home_code': home_code,
                    'close_time': market.get('close_time', ''),
                    'ticker': ticker,
                }

            if team_code == away_code:
                games_dict[game_id]['away_prob'] = last_price
            elif team_code == home_code:
                games_dict[game_id]['home_prob'] = last_price

        games = []
        for game_id, game_data in games_dict.items():
            if 'away_prob' in game_data and 'home_prob' in game_data:
                # Platform C URL format: /markets/{series_ticker}/{series_slug}/{event_ticker}
                # Example: /markets/kxnbagame/professional-basketball-game/kxnbagame-25nov29nopgsw
                series_ticker = NBA_SERIES.lower()  # kxnbagame
                series_slug = 'professional-basketball-game'
                # game_id is like "25NOV28CHICHA", event_ticker should be "kxnbagame-25nov28chicha"
                event_ticker = f'{series_ticker}-{game_id.lower()}'
                game_data['url'] = f'https://platform_c.com/markets/{series_ticker}/{series_slug}/{event_ticker}'
                games.append(game_data)

        return games
    except Exception as e:
        print(f"[OddsCompare] Platform C error: {e}")
        return []


async def fetch_odds_api_games(client: httpx.AsyncClient) -> List[Dict]:
    """获取 The Odds API NBA 比赛"""
    if not ODDS_API_KEY:
        print("[OddsCompare] Odds API key not configured")
        return []

    try:
        params = {
            'apiKey': ODDS_API_KEY,
            'regions': 'us',
            'markets': 'h2h',
            'oddsFormat': 'american'
        }
        response = await client.get(
            f"{ODDS_API_URL}/sports/basketball_nba/odds",
            params=params
        )
        response.raise_for_status()
        events = response.json()

        games = []
        for event in events:
            away_team = event.get('away_team', '')
            home_team = event.get('home_team', '')

            away_code = normalize_team_name(away_team, 'odds_api')
            home_code = normalize_team_name(home_team, 'odds_api')

            if not away_code or not home_code:
                continue

            # 计算平均赔率
            bookmakers = event.get('bookmakers', [])
            if not bookmakers:
                continue

            away_probs = []
            home_probs = []
            bookmaker_list = []

            for bookmaker in bookmakers:
                for market in bookmaker.get('markets', []):
                    if market.get('key') != 'h2h':
                        continue
                    outcomes = market.get('outcomes', [])
                    for outcome in outcomes:
                        name = outcome.get('name', '')
                        price = outcome.get('price', 0)
                        # 美式赔率转换为概率
                        if price > 0:
                            prob = 100 / (price + 100) * 100
                        else:
                            prob = abs(price) / (abs(price) + 100) * 100

                        if name == away_team:
                            away_probs.append(prob)
                        elif name == home_team:
                            home_probs.append(prob)

                    bookmaker_list.append({
                        'name': bookmaker.get('title', ''),
                        'key': bookmaker.get('key', '')
                    })

            if away_probs and home_probs:
                games.append({
                    'platform': 'OddsAPI',
                    'away_team': away_team,
                    'home_team': home_team,
                    'away_code': away_code,
                    'home_code': home_code,
                    'away_prob': sum(away_probs) / len(away_probs),
                    'home_prob': sum(home_probs) / len(home_probs),
                    'bookmakers': bookmaker_list[:5],
                    'commence_time': event.get('commence_time', ''),
                })

        return games
    except Exception as e:
        print(f"[OddsCompare] Odds API error: {e}")
        return []


def match_games(poly_games: List[Dict], platform_c_games: List[Dict]) -> List[tuple]:
    """匹配两个平台的比赛"""
    matched = []
    for poly_game in poly_games:
        for platform_c_game in platform_c_games:
            if (poly_game['away_code'] == platform_c_game['away_code'] and
                poly_game['home_code'] == platform_c_game['home_code']):
                matched.append((poly_game, platform_c_game))
                break
    return matched


def match_additional_platform(base_games: List[Dict], additional_games: List[Dict]) -> Dict:
    """匹配额外平台的比赛（支持主客场顺序不同的情况）"""
    matched_dict = {}
    for base_game in base_games:
        game_key = f"{base_game['away_code']}@{base_game['home_code']}"
        matched_dict[game_key] = None

        for add_game in additional_games:
            # 完全匹配
            if (add_game['away_code'] == base_game['away_code'] and
                add_game['home_code'] == base_game['home_code']):
                matched_dict[game_key] = add_game
                break
            # 主客场顺序相反的匹配
            elif (add_game['away_code'] == base_game['home_code'] and
                  add_game['home_code'] == base_game['away_code']):
                # 交换概率以匹配 base_game 的顺序
                swapped_game = add_game.copy()
                swapped_game['away_prob'] = add_game['home_prob']
                swapped_game['home_prob'] = add_game['away_prob']
                swapped_game['away_code'] = base_game['away_code']
                swapped_game['home_code'] = base_game['home_code']
                matched_dict[game_key] = swapped_game
                break

    return matched_dict


def calculate_comparisons(
    matched_games: List[tuple],
    odds_games: Optional[List[Dict]] = None
) -> List[Dict]:
    """计算赔率对比"""
    comparisons = []
    current_time = datetime.now(timezone.utc)

    # 匹配 Odds API 数据
    odds_dict = {}
    if odds_games:
        base_games = [poly_game for poly_game, _ in matched_games]
        odds_dict = match_additional_platform(base_games, odds_games)

    for poly_game, platform_c_game in matched_games:
        away_diff = abs(poly_game['away_prob'] - platform_c_game['away_prob'])
        home_diff = abs(poly_game['home_prob'] - platform_c_game['home_prob'])
        max_diff = max(away_diff, home_diff)

        game_time = poly_game.get('end_date', '')[:16] if poly_game.get('end_date') else ''
        game_key = f"{poly_game['away_code']}@{poly_game['home_code']}"

        # 历史数据
        history = game_history[game_key]
        history['diff_history'].append(max_diff)
        history['poly_history'].append((poly_game['away_prob'], poly_game['home_prob']))
        history['platform_c_history'].append((platform_c_game['away_prob'], platform_c_game['home_prob']))
        history['timestamps'].append(current_time.isoformat())

        # 计算趋势
        trend = 'stable'
        trend_value = 0
        if len(history['diff_history']) >= 10:
            recent_avg = sum(list(history['diff_history'])[-5:]) / 5
            older_avg = sum(list(history['diff_history'])[-10:-5]) / 5
            trend_value = recent_avg - older_avg
            if trend_value > 0.5:
                trend = 'increasing'
            elif trend_value < -0.5:
                trend = 'decreasing'

        # 计算价格变化
        poly_change = {'away': 0, 'home': 0}
        platform_c_change = {'away': 0, 'home': 0}
        if len(history['poly_history']) >= 10:
            old_poly = history['poly_history'][-10]
            poly_change['away'] = round(poly_game['away_prob'] - old_poly[0], 1)
            poly_change['home'] = round(poly_game['home_prob'] - old_poly[1], 1)

            old_platform_c = history['platform_c_history'][-10]
            platform_c_change['away'] = round(platform_c_game['away_prob'] - old_platform_c[0], 1)
            platform_c_change['home'] = round(platform_c_game['home_prob'] - old_platform_c[1], 1)

        # 计算套利分数 (0-100)
        arb_score = 0
        arb_score += min(max_diff * 5, 50)
        if trend == 'increasing':
            arb_score += min(abs(trend_value) * 10, 20)
        if len(history['diff_history']) >= 5:
            recent_diffs = list(history['diff_history'])[-5:]
            volatility = max(recent_diffs) - min(recent_diffs)
            arb_score += min(volatility * 3, 15)
        if max_diff >= 8:
            arb_score += 15
        elif max_diff >= 5:
            arb_score += 10

        arb_score = min(round(arb_score), 100)

        # 获取 Odds API 数据
        odds_game = odds_dict.get(game_key)

        comparison = {
            'away_team': poly_game['away_team'],
            'home_team': poly_game['home_team'],
            'away_code': poly_game['away_code'],
            'home_code': poly_game['home_code'],
            'away_logo': TEAM_LOGOS.get(poly_game['away_code'], ''),
            'home_logo': TEAM_LOGOS.get(poly_game['home_code'], ''),
            'platform_a': {
                'away': round(poly_game['away_prob'], 1),
                'home': round(poly_game['home_prob'], 1),
                'url': poly_game.get('url', '')
            },
            'platform_c': {
                'away': round(platform_c_game['away_prob'], 1),
                'home': round(platform_c_game['home_prob'], 1),
                'url': platform_c_game.get('url', '')
            },
            'odds_api': {
                'away': round(odds_game['away_prob'], 1) if odds_game else None,
                'home': round(odds_game['home_prob'], 1) if odds_game else None,
                'bookmakers': odds_game.get('bookmakers', []) if odds_game else []
            } if odds_game else None,
            'diff': {
                'away': round(away_diff, 1),
                'home': round(home_diff, 1),
                'max': round(max_diff, 1)
            },
            'trend': {
                'direction': trend,
                'value': round(trend_value, 1)
            },
            'price_change': {
                'platform_a': poly_change,
                'platform_c': platform_c_change
            },
            'arbitrage_score': arb_score,
            'game_time': game_time,
        }

        comparisons.append(comparison)

    comparisons.sort(key=lambda x: (x['arbitrage_score'], x['diff']['max']), reverse=True)
    return comparisons


# ============ API 路由 ============

@router.get("/odds-compare/nba")
async def get_nba_odds(
    include_odds_api: bool = Query(True, description="是否包含 The Odds API 数据")
):
    """获取 NBA 赔率对比数据"""
    global cache

    # 检查缓存
    now = datetime.now(timezone.utc)
    if cache['data'] and cache['timestamp']:
        elapsed = (now - cache['timestamp']).total_seconds()
        if elapsed < cache['duration']:
            return cache['data']

    async with httpx.AsyncClient(timeout=30.0) as client:
        today = datetime.now().strftime('%Y-%m-%d')
        tomorrow = (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d')

        # 并发获取数据
        tasks = [
            fetch_platform_a_games(client, today),
            fetch_platform_a_games(client, tomorrow),
            fetch_platform_c_games(client),
        ]
        if include_odds_api and ODDS_API_KEY:
            tasks.append(fetch_odds_api_games(client))

        results = await asyncio.gather(*tasks, return_exceptions=True)

        poly_today = results[0] if not isinstance(results[0], Exception) else []
        poly_tomorrow = results[1] if not isinstance(results[1], Exception) else []
        platform_c_games = results[2] if not isinstance(results[2], Exception) else []
        odds_games = results[3] if len(results) > 3 and not isinstance(results[3], Exception) else []

        poly_games = poly_today + poly_tomorrow

        # 匹配比赛
        matched = match_games(poly_games, platform_c_games)
        comparisons = calculate_comparisons(matched, odds_games if include_odds_api else None)

        # 按日期分组
        today_games = []
        tomorrow_games = []

        for game in comparisons:
            game_date = game['game_time'][:10] if game['game_time'] else ''
            if game_date == today:
                today_games.append(game)
            elif game_date == tomorrow:
                tomorrow_games.append(game)

        result = {
            'success': True,
            'sport': 'nba',
            'timestamp': now.isoformat(),
            'dates': {
                'today': today,
                'tomorrow': tomorrow
            },
            'stats': {
                'total_games': len(comparisons),
                'today_games': len(today_games),
                'tomorrow_games': len(tomorrow_games),
                'platform_a_total': len(poly_games),
                'platform_c_total': len(platform_c_games),
                'odds_api_total': len(odds_games),
                'matched': len(matched)
            },
            'games': {
                'today': today_games,
                'tomorrow': tomorrow_games,
                'all': comparisons
            }
        }

        # 更新缓存
        cache['data'] = result
        cache['timestamp'] = now

        return result


@router.get("/odds-compare/arbitrage")
async def get_arbitrage_opportunities(
    min_score: int = Query(30, description="最小套利分数"),
    min_diff: float = Query(3.0, description="最小差价百分比")
):
    """获取套利机会"""
    data = await get_nba_odds(include_odds_api=True)

    if not data.get('success'):
        return data

    all_games = data['games']['all']

    opportunities = [
        game for game in all_games
        if game['arbitrage_score'] >= min_score and game['diff']['max'] >= min_diff
    ]

    return {
        'success': True,
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'total': len(opportunities),
        'opportunities': opportunities
    }


@router.get("/odds-compare/config")
async def get_config():
    """获取配置信息"""
    return {
        'platforms': {
            'platform_a': {
                'enabled': True,
                'name': 'Platform A',
                'fee': 2.0
            },
            'platform_c': {
                'enabled': True,
                'name': 'Platform C',
                'fee': 7.0
            },
            'odds_api': {
                'enabled': bool(ODDS_API_KEY),
                'name': 'The Odds API',
                'description': '传统博彩聚合'
            }
        },
        'sports': ['nba'],
        'cache_duration': cache['duration']
    }
