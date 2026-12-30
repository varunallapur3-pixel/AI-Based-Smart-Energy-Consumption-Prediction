from pathlib import Path
from typing import List, Optional, Union
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """
    Application Settings loaded from environment variables or .env file.
    """
    PROJECT_NAME: str = "VOLTIX Smart Energy Platform Backend"
    VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # Server binding
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Database
    DATABASE_URL: str = "sqlite:///./voltix.db"
    DB_ECHO: bool = False

    # Optional Gateway / Hardware Ingestion Token (set via VOLTIX_GATEWAY_TOKEN env var)
    GATEWAY_TOKEN: Optional[str] = None

    # Device Lifecycle & Simulation Controls
    DEVICE_OFFLINE_TIMEOUT_SECONDS: int = 30
    ENABLE_SIMULATION: Optional[bool] = None
    LOG_LEVEL: str = "INFO"

    # CORS Origins (comma-separated string or list of origins)
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
    ]

    model_config = SettingsConfigDict(
        env_file=(
            str(BACKEND_DIR / ".env"),
            ".env",
        ),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        """
        Normalized list of CORS origins for fastapi.middleware.cors.CORSMiddleware
        """
        if isinstance(self.CORS_ORIGINS, str):
            return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        return list(self.CORS_ORIGINS)

    @property
    def is_simulation_enabled(self) -> bool:
        """
        Simulation is enabled in development/testing by default,
        and disabled by default when ENVIRONMENT is 'production'.
        """
        if self.ENABLE_SIMULATION is not None:
            return bool(self.ENABLE_SIMULATION)
        return self.ENVIRONMENT.strip().lower() != "production"


settings = Settings()
