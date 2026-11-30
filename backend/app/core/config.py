from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "JukeBox API"
    API_PREFIX: str = "/api"
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "*",
    ]

    # Fonte de dados do repositório de músicas ("mysql" ou "csv")
    DATA_SOURCE: str = "csv"
    CSV_PATH: str = str(BACKEND_DIR / "data" / "datasetFiltrado.csv")

    # Configuração MySQL
    DB_HOST: str = "localhost"
    DB_PORT: int = 3306
    DB_USER: str = "root"
    DB_PASSWORD: str = "root123"
    DB_NAME: str = "jukebox"

    # Autenticação e Autorização (JWT HS256)
    JWT_SECRET: str = "jukebox-ufrn-dca3603-super-secret-key-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60

    # Credenciais iniciais de administrador
    ADMIN_LOGIN: str = "juke3321"
    ADMIN_PASSWORD: str = "3321"

    # Limite e cache da API do YouTube Music para agir mais rápido
    YTMUSIC_SEARCH_LIMIT: int = 8
    YTMUSIC_CACHE_TTL_SECONDS: int = 300

    @field_validator("JWT_SECRET")
    @classmethod
    def validate_jwt_secret(cls, value: str) -> str:
        if len(value.encode("utf-8")) < 32:
            raise ValueError("JWT_SECRET deve conter pelo menos 32 bytes")
        return value

    @property
    def database_url(self) -> str:
        return (
            f"mysql+pymysql://{self.DB_USER}:{self.DB_PASSWORD}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"
        )

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
