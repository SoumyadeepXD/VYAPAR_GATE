import os
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Server
    PORT: int = 8000
    HOST: str = "0.0.0.0"

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./vyapar_gate.db"

    # Local AI Configuration (NO EXTERNAL CLOUD LLM APIS)
    MODEL_NAME: str = "Qwen/Qwen3-8B"
    MODEL_PATH: str = ""
    MODEL_BACKEND: str = "local"  # "vllm", "ollama", "transformers", "local"
    MODEL_DEVICE: str = "auto"    # "auto", "cuda", "mps", "cpu"
    LOCAL_LLM_URL: str = "http://127.0.0.1:8001"

    # Razorpay Test Mode Credentials
    RAZORPAY_KEY_ID: str = "rzp_test_mock_key_id"
    RAZORPAY_KEY_SECRET: str = "rzp_test_mock_key_secret"

    # Deterministic Merchant Security Policies (Paise)
    SESSION_CAP_PAISE: int = 1000000        # ₹10,000 max per session/order
    VELOCITY_CAP_PAISE: int = 3000000       # ₹30,000 max per 10-minute window
    VELOCITY_WINDOW_SECONDS: int = 600      # 10 minutes
    DISCOUNT_CEILING_PERCENT: int = 10      # 10% maximum discount ceiling
    ORDER_TIMEOUT_MS: int = 5000            # Gateway timeout threshold

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
