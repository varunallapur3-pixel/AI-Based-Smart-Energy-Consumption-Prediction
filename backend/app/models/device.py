import enum
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Index, CheckConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base


class DeviceType(str, enum.Enum):
    """
    Device categorization.
    Strictly distinguishes SIMULATED and PHYSICAL devices.
    Never infer or represent simulated devices as physical hardware.
    """
    SIMULATED = "SIMULATED"
    PHYSICAL = "PHYSICAL"


class DeviceStatus(str, enum.Enum):
    """
    Operational lifecycle status of an energy monitoring device:
    UNREGISTERED -> REGISTERED -> ONLINE -> OFFLINE (with UNKNOWN preserved for legacy compatibility).
    """
    UNREGISTERED = "UNREGISTERED"
    REGISTERED = "REGISTERED"
    ONLINE = "ONLINE"
    OFFLINE = "OFFLINE"
    UNKNOWN = "UNKNOWN"


class SensorStatus(str, enum.Enum):
    """
    Operational status of the attached electrical sensor (e.g. INA219)
    kept separate from ESP32 Wi-Fi/device connectivity status.
    """
    UNKNOWN = "UNKNOWN"
    OK = "OK"
    SENSOR_ERROR = "SENSOR_ERROR"
    DISCONNECTED = "DISCONNECTED"


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


class Device(Base):
    """
    SQLAlchemy model representing an energy monitoring node / meter in VOLTIX.
    Supports simulated virtual devices for development/testing and physical hardware nodes.
    """
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, autoincrement=True, index=True)
    device_id = Column(String(64), unique=True, index=True, nullable=False)
    name = Column(String(128), nullable=False)
    device_type = Column(
        String(16),
        CheckConstraint("device_type IN ('SIMULATED', 'PHYSICAL')", name="check_device_type"),
        nullable=False,
        default=DeviceType.SIMULATED.value,
    )
    location = Column(String(128), nullable=False)
    status = Column(
        String(16),
        CheckConstraint(
            "status IN ('UNREGISTERED', 'REGISTERED', 'ONLINE', 'OFFLINE', 'UNKNOWN')",
            name="check_device_status",
        ),
        nullable=False,
        default=DeviceStatus.REGISTERED.value,
    )
    sensor_status = Column(
        String(24),
        nullable=False,
        default=SensorStatus.UNKNOWN.value,
    )
    firmware_version = Column(String(64), nullable=True)
    device_token_hash = Column(String(128), nullable=True)
    config_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
    last_seen = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    telemetry_readings = relationship(
        "Telemetry",
        back_populates="device",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    connection_history = relationship(
        "DeviceConnectionHistory",
        back_populates="device",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return (
            f"<Device(id={self.id}, device_id='{self.device_id}', name='{self.name}', "
            f"type='{self.device_type}', status='{self.status}', sensor_status='{self.sensor_status}')>"
        )


class DeviceConnectionHistory(Base):
    """
    Audit log of device lifecycle and sensor status transitions
    (REGISTERED, ONLINE, OFFLINE, DISCONNECTED, SENSOR_ERROR, SENSOR_OK).
    """
    __tablename__ = "device_connection_history"

    id = Column(Integer, primary_key=True, autoincrement=True, index=True)
    device_id = Column(
        String(64),
        ForeignKey("devices.device_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type = Column(String(32), nullable=False)
    status = Column(String(16), nullable=False)
    sensor_status = Column(String(24), nullable=True)
    detail = Column(Text, nullable=True)
    timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    device = relationship("Device", back_populates="connection_history")

    __table_args__ = (
        Index("ix_conn_history_device_ts", "device_id", "timestamp"),
    )
