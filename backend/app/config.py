"""
应用配置
"""
from pydantic_settings import BaseSettings
from functools import lru_cache
import os


class Settings(BaseSettings):
    """应用设置"""

    # 应用配置
    app_name: str = "Predict Market Aggregator"
    app_env: str = "development"
    debug: bool = True

    # MySQL数据库
    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_user: str = "root"
    mysql_password: str = ""
    mysql_database: str = "predict_market"

    @property
    def mysql_url(self) -> str:
        return f"mysql+aiomysql://{self.mysql_user}:{self.mysql_password}@{self.mysql_host}:{self.mysql_port}/{self.mysql_database}"

    # Redis 缓存
    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_db: int = 0
    redis_password: str = ""
    cache_ttl: int = 30  # 缓存过期时间(秒)，平衡加载速度和数据实时性

    # Platform B API
    platform_b_api_key: str = ""
    platform_b_api_key_1: str = ""
    platform_b_api_key_2: str = ""
    platform_b_chain_id: int = 56

    # Platform A API (no key needed)
    platform_a_gamma_url: str = "https://gamma-api.platform_a.com"
    platform_a_clob_url: str = "https://clob.platform_a.com"

    # Platform C Proxy (美国服务器代理，用于加速 Platform C API 访问)
    platform_c_proxy_url: str = ""
    platform_c_use_proxy: bool = True  # 是否使用代理

    # PandaScore API (电竞数据)
    pandascore_api_key: str = ""

    # DeepSeek API (AI 分析)
    deepseek_api_key: str = ""

    # Dune Analytics API (链上数据)
    dune_api_key: str = ""

    # 6551.io API (新闻 + Twitter 舆情)
    news_api_token: str = ""
    twitter_api_token: str = ""

    # Redis URL
    redis_url: str = "redis://localhost:6379/0"

    @property
    def REDIS_URL(self) -> str:
        """Redis 连接 URL"""
        if self.redis_password:
            return f"redis://:{self.redis_password}@{self.redis_host}:{self.redis_port}/{self.redis_db}"
        return f"redis://{self.redis_host}:{self.redis_port}/{self.redis_db}"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    """获取缓存的设置实例"""
    return Settings()


# 导出 settings 实例供其他模块使用
settings = get_settings()
