import logging
import sys
from app.core.config import settings


def configure_logging() -> logging.Logger:
    """
    Configure structured application logging for VOLTIX backend.
    Captures device lifecycle, telemetry validation, auth, and ML events.
    """
    level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
    root_logger = logging.getLogger("voltix")
    if not root_logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%dT%H:%M:%SZ",
        )
        handler.setFormatter(formatter)
        root_logger.addHandler(handler)
    root_logger.setLevel(level)
    return root_logger


logger = configure_logging()
