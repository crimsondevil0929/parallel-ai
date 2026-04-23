"""Application configuration loaded from environment variables."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Service
    service_name: str = "parallel-analytics"
    log_level: str = "INFO"
    port: int = 8000

    # API auth — the Next.js app calls us with this shared secret.
    # This is the only gatekeeper at the edge; the API is not customer-facing.
    internal_api_key: str = "dev-internal-key-change-me"

    # Supabase (we use the service role key to write results back)
    supabase_url: str = ""
    supabase_service_key: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
