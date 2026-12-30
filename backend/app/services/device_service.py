import hashlib
import hmac
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from app.core.config import settings
from app.core.logging import logger
from app.models.device import (
    Device,
    DeviceType,
    DeviceStatus,
    SensorStatus,
    DeviceConnectionHistory,
)
from app.schemas.device import (
    DeviceCreate,
    DeviceUpdate,
    DeviceStatsResponse,
    DeviceHeartbeatRequest,
    DeviceHeartbeatResponse,
    DeviceConfigSchema,
    DeviceTokenResponse,
)


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class DeviceService:
    """
    Business logic and database persistence for VOLTIX device management.
    Enforces device uniqueness, integrity, and strict separation between
    virtual (SIMULATED) and hardware (PHYSICAL) devices.
    """

    @staticmethod
    def record_connection_event(
        db: Session,
        device: Device,
        event_type: str,
        detail: Optional[str] = None,
    ) -> None:
        event = DeviceConnectionHistory(
            device_id=device.device_id,
            event_type=event_type,
            status=device.status,
            sensor_status=device.sensor_status,
            detail=detail,
            timestamp=datetime.now(timezone.utc),
        )
        db.add(event)

    @staticmethod
    def refresh_offline_statuses(db: Session) -> int:
        """
        Transition ONLINE devices to OFFLINE if their last_seen exceeds DEVICE_OFFLINE_TIMEOUT_SECONDS.
        Returns the number of devices transitioned.
        """
        timeout_sec = max(5, int(settings.DEVICE_OFFLINE_TIMEOUT_SECONDS))
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=timeout_sec)
        online_devices = db.query(Device).filter(Device.status == DeviceStatus.ONLINE.value).all()
        transitioned = 0
        for dev in online_devices:
            last_seen = _ensure_utc(dev.last_seen)
            if last_seen is not None and last_seen < cutoff:
                dev.status = DeviceStatus.OFFLINE.value
                dev.updated_at = datetime.now(timezone.utc)
                DeviceService.record_connection_event(
                    db,
                    dev,
                    "OFFLINE_TIMEOUT",
                    detail=f"No heartbeat/telemetry for > {timeout_sec}s",
                )
                logger.warning(f"Device '{dev.device_id}' transitioned ONLINE -> OFFLINE (timeout {timeout_sec}s)")
                transitioned += 1
        if transitioned > 0:
            db.commit()
        return transitioned

    @staticmethod
    def get_device_by_device_id(db: Session, device_id: str) -> Device:
        """
        Retrieve a single device by its unique device_id string.
        Raises HTTP 404 if not found.
        """
        DeviceService.refresh_offline_statuses(db)
        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )
        return device

    @staticmethod
    def create_device(db: Session, device_in: DeviceCreate) -> Device:
        """
        Register a new device node.
        Rejects duplicates with HTTP 409 Conflict.
        Never infers a SIMULATED device as PHYSICAL.
        """
        # Proactively check for existing device_id
        existing = db.query(Device).filter(Device.device_id == device_in.device_id).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Device with device_id '{device_in.device_id}' already exists.",
            )

        now = datetime.now(timezone.utc)
        db_device = Device(
            device_id=device_in.device_id,
            name=device_in.name,
            device_type=device_in.device_type.value,
            location=device_in.location,
            status=device_in.status.value,
            sensor_status=device_in.sensor_status.value,
            firmware_version=device_in.firmware_version,
            last_seen=device_in.last_seen,
            created_at=now,
            updated_at=now,
        )

        try:
            db.add(db_device)
            db.flush()
            DeviceService.record_connection_event(
                db,
                db_device,
                "REGISTERED",
                detail=f"Registered {db_device.device_type} device '{db_device.name}'",
            )
            db.commit()
            db.refresh(db_device)
            logger.info(f"Registered device '{db_device.device_id}' ({db_device.device_type}, status={db_device.status})")
            return db_device
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Device with device_id '{device_in.device_id}' already exists.",
            )

    @staticmethod
    def list_devices(
        db: Session,
        device_type: Optional[DeviceType] = None,
        status: Optional[DeviceStatus] = None,
        location: Optional[str] = None,
        skip: int = 0,
        limit: int = 100,
    ) -> List[Device]:
        """
        Retrieve devices with optional filtering and pagination.
        """
        DeviceService.refresh_offline_statuses(db)
        query = db.query(Device)

        if device_type is not None:
            query = query.filter(Device.device_type == device_type.value)

        if status is not None:
            query = query.filter(Device.status == status.value)

        if location is not None and location.strip():
            query = query.filter(Device.location.ilike(f"%{location.strip()}%"))

        return query.order_by(Device.id.asc()).offset(skip).limit(limit).all()

    @staticmethod
    def update_device(db: Session, device_id: str, device_update: DeviceUpdate) -> Device:
        """
        Update an existing device's details.
        Raises HTTP 404 if missing.
        Never automatically infers SIMULATED to PHYSICAL.
        """
        device = DeviceService.get_device_by_device_id(db, device_id)
        update_data = device_update.model_dump(exclude_unset=True)

        for field, value in update_data.items():
            if hasattr(device, field):
                # If enum, use its string value
                if isinstance(value, (DeviceType, DeviceStatus, SensorStatus)):
                    setattr(device, field, value.value)
                else:
                    setattr(device, field, value)

        device.updated_at = datetime.now(timezone.utc)

        try:
            db.commit()
            db.refresh(device)
            return device
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Could not update device '{device_id}' due to a database conflict.",
            )

    @staticmethod
    def delete_device(db: Session, device_id: str) -> Device:
        """
        Delete a device by device_id.
        Raises HTTP 404 if missing.
        """
        device = DeviceService.get_device_by_device_id(db, device_id)
        db.delete(device)
        db.commit()

        # Clean up model artifacts if present
        try:
            from app.ml.model_registry import registry
            registry.delete_device_artifacts(device_id)
        except Exception:
            pass

        return device

    @staticmethod
    def get_device_stats(db: Session) -> DeviceStatsResponse:
        """
        Calculate total devices and counts broken down by device_type and status.
        Guarantees all known types and statuses have explicit integer counts.
        """
        DeviceService.refresh_offline_statuses(db)
        total = db.query(func.count(Device.id)).scalar() or 0

        # Aggregation by device_type
        type_counts_raw = dict(
            db.query(Device.device_type, func.count(Device.id))
            .group_by(Device.device_type)
            .all()
        )
        by_type = {
            DeviceType.SIMULATED.value: type_counts_raw.get(DeviceType.SIMULATED.value, 0),
            DeviceType.PHYSICAL.value: type_counts_raw.get(DeviceType.PHYSICAL.value, 0),
        }

        # Aggregation by status
        status_counts_raw = dict(
            db.query(Device.status, func.count(Device.id))
            .group_by(Device.status)
            .all()
        )
        by_status = {
            DeviceStatus.ONLINE.value: status_counts_raw.get(DeviceStatus.ONLINE.value, 0),
            DeviceStatus.OFFLINE.value: status_counts_raw.get(DeviceStatus.OFFLINE.value, 0),
            DeviceStatus.UNKNOWN.value: status_counts_raw.get(DeviceStatus.UNKNOWN.value, 0),
        }
        if status_counts_raw.get(DeviceStatus.REGISTERED.value, 0) > 0:
            by_status[DeviceStatus.REGISTERED.value] = status_counts_raw[DeviceStatus.REGISTERED.value]

        return DeviceStatsResponse(
            total=total,
            by_type=by_type,
            by_status=by_status,
        )

    @staticmethod
    def generate_device_token(db: Session, device_id: str) -> DeviceTokenResponse:
        """
        Generate and store a SHA-256 hashed per-device authentication token.
        Returns the plaintext token once.
        """
        device = DeviceService.get_device_by_device_id(db, device_id)
        raw_token = f"vtx_{secrets.token_urlsafe(32)}"
        device.device_token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        device.updated_at = datetime.now(timezone.utc)
        DeviceService.record_connection_event(db, device, "TOKEN_ISSUED", detail="Per-device auth token generated")
        db.commit()
        logger.info(f"Issued per-device auth token for '{device_id}'")
        return DeviceTokenResponse(device_id=device_id, device_token=raw_token)

    @staticmethod
    def verify_device_token(device: Device, provided_token: Optional[str]) -> bool:
        """
        Verify a per-device token against the stored SHA-256 hash using constant-time comparison.
        """
        if not device.device_token_hash:
            return False
        if not provided_token:
            return False
        candidate_hash = hashlib.sha256(provided_token.encode("utf-8")).hexdigest()
        return hmac.compare_digest(device.device_token_hash, candidate_hash)

    @staticmethod
    def record_heartbeat(
        db: Session,
        device_id: str,
        payload: DeviceHeartbeatRequest,
    ) -> DeviceHeartbeatResponse:
        """
        Record a device heartbeat, transitioning status -> ONLINE and updating sensor_status independently.
        """
        device = DeviceService.get_device_by_device_id(db, device_id)
        now = datetime.now(timezone.utc)
        prev_status = device.status
        prev_sensor = device.sensor_status

        device.status = DeviceStatus.ONLINE.value
        device.last_seen = now
        device.updated_at = now

        if payload.firmware_version is not None:
            device.firmware_version = payload.firmware_version
        if payload.sensor_status is not None:
            device.sensor_status = payload.sensor_status.value

        if prev_status != DeviceStatus.ONLINE.value:
            DeviceService.record_connection_event(
                db, device, "ONLINE", detail=f"Heartbeat received (rssi={payload.rssi_dbm})"
            )
            logger.info(f"Device '{device_id}' transitioned {prev_status} -> ONLINE via heartbeat")
        elif payload.sensor_status is not None and prev_sensor != device.sensor_status:
            DeviceService.record_connection_event(
                db, device, f"SENSOR_{device.sensor_status}", detail="Sensor status updated via heartbeat"
            )
            logger.warning(f"Device '{device_id}' sensor_status changed {prev_sensor} -> {device.sensor_status}")

        db.commit()
        db.refresh(device)
        return DeviceHeartbeatResponse(
            device_id=device.device_id,
            status=DeviceStatus(device.status),
            sensor_status=SensorStatus(device.sensor_status),
            last_seen=_ensure_utc(device.last_seen) or now,
            server_time=now,
        )

    @staticmethod
    def disconnect_device(
        db: Session,
        device_id: str,
        reason: str = "Explicit disconnect",
    ) -> Device:
        """
        Explicitly mark a device as OFFLINE and record connection history.
        """
        device = DeviceService.get_device_by_device_id(db, device_id)
        device.status = DeviceStatus.OFFLINE.value
        device.updated_at = datetime.now(timezone.utc)
        DeviceService.record_connection_event(db, device, "DISCONNECTED", detail=reason)
        db.commit()
        db.refresh(device)
        logger.info(f"Device '{device_id}' marked OFFLINE ({reason})")
        return device

    @staticmethod
    def get_device_config(db: Session, device_id: str) -> DeviceConfigSchema:
        device = DeviceService.get_device_by_device_id(db, device_id)
        if device.config_json:
            try:
                return DeviceConfigSchema(**json.loads(device.config_json))
            except Exception:
                pass
        return DeviceConfigSchema()

    @staticmethod
    def update_device_config(
        db: Session,
        device_id: str,
        config: DeviceConfigSchema,
    ) -> DeviceConfigSchema:
        device = DeviceService.get_device_by_device_id(db, device_id)
        device.config_json = config.model_dump_json()
        device.updated_at = datetime.now(timezone.utc)
        DeviceService.record_connection_event(db, device, "CONFIG_UPDATED", detail="Device configuration updated")
        db.commit()
        logger.info(f"Updated configuration for device '{device_id}'")
        return config

    @staticmethod
    def get_connection_history(
        db: Session,
        device_id: str,
        limit: int = 50,
    ) -> List[DeviceConnectionHistory]:
        DeviceService.get_device_by_device_id(db, device_id)
        return (
            db.query(DeviceConnectionHistory)
            .filter(DeviceConnectionHistory.device_id == device_id)
            .order_by(DeviceConnectionHistory.timestamp.desc(), DeviceConnectionHistory.id.desc())
            .limit(limit)
            .all()
        )
