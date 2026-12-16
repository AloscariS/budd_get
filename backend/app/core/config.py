"""Environment configuration shared by the API and administrative commands."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "sqlite:///./data/budd_get.db"
    app_origin: str = "http://localhost:3000"
    cookie_secure: bool = False


settings = Settings()
