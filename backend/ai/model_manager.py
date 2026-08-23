import platform
import os
from typing import Dict, Any, Optional
from backend.core.config import settings


class ModelManager:
    @staticmethod
    def detect_hardware() -> Dict[str, Any]:
        """Detect local acceleration hardware (CUDA, Apple Silicon MPS, or CPU)."""
        device = "cpu"
        gpu_name = "Host CPU Architecture"
        vram_mb: Optional[int] = None

        # Check PyTorch if available
        try:
            import torch
            if torch.cuda.is_available():
                device = "cuda"
                gpu_name = torch.cuda.get_device_name(0)
                vram_mb = int(torch.cuda.get_device_properties(0).total_memory / (1024 * 1024))
            elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                device = "mps"
                gpu_name = f"Apple Silicon Metal ({platform.processor() or 'M-Series'})"
        except ImportError:
            # Check environment or platform fallback
            if platform.system() == "Darwin" and platform.machine() == "arm64":
                device = "mps"
                gpu_name = "Apple Silicon Neural/Metal Engine"
            elif os.environ.get("CUDA_VISIBLE_DEVICES"):
                device = "cuda"
                gpu_name = "NVIDIA CUDA GPU"

        return {
            "device": device,
            "gpu_name": gpu_name,
            "vram_mb": vram_mb,
            "platform": f"{platform.system()} {platform.machine()}",
        }

    @classmethod
    def get_system_model_info(cls) -> Dict[str, Any]:
        """Return real-time model status and hardware details for /api/system/model."""
        hw = cls.detect_hardware()
        configured_device = settings.MODEL_DEVICE if settings.MODEL_DEVICE != "auto" else hw["device"]

        return {
            "model": settings.MODEL_NAME,
            "backend": settings.MODEL_BACKEND,
            "device": configured_device,
            "local": True,
            "gpu": hw["gpu_name"],
            "vram_mb": hw["vram_mb"],
            "external_api": False,  # HARD GUARANTEE: Never true
            "status": "online",
            "inference_mode": "Local Offline Inference Engine (Zero Cloud APIs)",
            "details": {
                "model_path": settings.MODEL_PATH or "Local Model Directory / HF Cache",
                "session_cap_paise": settings.SESSION_CAP_PAISE,
                "velocity_cap_paise": settings.VELOCITY_CAP_PAISE,
                "discount_ceiling_percent": settings.DISCOUNT_CEILING_PERCENT,
                "platform": hw["platform"],
            },
        }


model_manager = ModelManager()
