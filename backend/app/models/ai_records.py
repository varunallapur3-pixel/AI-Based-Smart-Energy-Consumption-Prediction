from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, Text, DateTime, ForeignKey, Index
from app.core.database import Base


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


class AnomalyRecord(Base):
    """
    Persisted anomaly detection record (either ML IsolationForest or rule-based threshold).
    """
    __tablename__ = "anomaly_records"

    id = Column(Integer, primary_key=True, autoincrement=True, index=True)
    device_id = Column(
        String(64),
        ForeignKey("devices.device_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    telemetry_id = Column(
        Integer,
        ForeignKey("telemetry.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    anomaly_score = Column(Float, nullable=False)
    is_anomaly = Column(Boolean, nullable=False, default=True)
    detection_source = Column(String(32), nullable=False, default="ML_ISOLATION_FOREST")
    contributing_factors = Column(Text, nullable=True)
    voltage_v = Column(Float, nullable=True)
    current_a = Column(Float, nullable=True)
    power_w = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        Index("ix_anomaly_device_ts", "device_id", "timestamp"),
    )


class PredictionResult(Base):
    """
    Persisted forecast result history for a device.
    """
    __tablename__ = "prediction_results"

    id = Column(Integer, primary_key=True, autoincrement=True, index=True)
    device_id = Column(
        String(64),
        ForeignKey("devices.device_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    model_name = Column(String(64), nullable=False)
    model_version = Column(String(32), nullable=False)
    horizon_steps = Column(Integer, nullable=False)
    predicted_power_w = Column(Float, nullable=False)
    forecast_json = Column(Text, nullable=False)
    is_experimental = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    __table_args__ = (
        Index("ix_prediction_device_ts", "device_id", "created_at"),
    )
