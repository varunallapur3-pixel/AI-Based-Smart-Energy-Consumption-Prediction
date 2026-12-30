from datetime import datetime, timezone
from typing import Optional, List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.core.logging import logger
from app.models.device import Device, DeviceType, DeviceStatus, SensorStatus
from app.models.telemetry import Telemetry
from app.services.device_service import DeviceService
from app.schemas.telemetry import (
    TelemetryCreate,
    SourceType,
    EnergyCalculationResponse,
    TelemetrySummaryResponse,
)
from app.services.energy_calculator import calculate_trapezoidal_energy


class TelemetryService:
    """
    Business logic and database persistence for VOLTIX telemetry ingestion and retrieval.
    Enforces hardware vs simulation integrity and provides numerical energy integration.
    """

    @staticmethod
    def ingest_telemetry(db: Session, telemetry_in: TelemetryCreate) -> Telemetry:
        """
        Store a validated telemetry reading in the database.
        Validates originating device existence, guards against pretending simulated data is physical,
        and updates device last_seen timestamp.
        """
        device = db.query(Device).filter(Device.device_id == telemetry_in.device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device '{telemetry_in.device_id}' not found. Cannot ingest telemetry for an unregistered device.",
            )

        # Integrity guard: Never allow simulated readings to be labeled as physical hardware data
        if device.device_type == DeviceType.SIMULATED.value:
            if telemetry_in.source_type == DeviceType.PHYSICAL:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"Cannot label reading as PHYSICAL: device '{telemetry_in.device_id}' is registered as SIMULATED. "
                        "Virtual devices must never produce genuine physical hardware data."
                    ),
                )
            resolved_source = DeviceType.SIMULATED.value
        else:
            resolved_source = (
                telemetry_in.source_type.value
                if telemetry_in.source_type is not None
                else DeviceType.PHYSICAL.value
            )

        # Normalize timestamp to UTC regardless of input timezone offset or DST status
        if telemetry_in.timestamp is not None:
            if telemetry_in.timestamp.tzinfo is not None:
                reading_timestamp = telemetry_in.timestamp.astimezone(timezone.utc)
            else:
                reading_timestamp = telemetry_in.timestamp.replace(tzinfo=timezone.utc)
        else:
            reading_timestamp = datetime.now(timezone.utc)

        # Handle sensor error / disconnection without storing fake 0.0 readings
        incoming_sensor_status = (telemetry_in.sensor_status or SensorStatus.OK.value).upper()
        if incoming_sensor_status in (SensorStatus.SENSOR_ERROR.value, SensorStatus.DISCONNECTED.value):
            prev_sensor = device.sensor_status
            device.last_seen = reading_timestamp
            device.updated_at = datetime.now(timezone.utc)
            if resolved_source == DeviceType.PHYSICAL.value:
                device.status = DeviceStatus.ONLINE.value
            device.sensor_status = incoming_sensor_status
            if prev_sensor != incoming_sensor_status:
                DeviceService.record_connection_event(
                    db,
                    device,
                    f"SENSOR_{incoming_sensor_status}",
                    detail="Telemetry rejected because sensor reported error/disconnection",
                )
            db.commit()
            logger.warning(
                f"Rejected telemetry for '{device.device_id}': sensor_status={incoming_sensor_status}"
            )
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Sensor on device '{device.device_id}' reported {incoming_sensor_status}. "
                    "Reading not stored to prevent invalid data."
                ),
            )

        # Duplicate packet detection using (device_id, sequence_id) when provided
        if telemetry_in.sequence_id is not None:
            existing = (
                db.query(Telemetry)
                .filter(
                    Telemetry.device_id == device.device_id,
                    Telemetry.sequence_id == telemetry_in.sequence_id,
                )
                .order_by(Telemetry.id.desc())
                .first()
            )
            if existing is not None:
                return existing

        resolved_measurement = telemetry_in.measurement_type
        if resolved_measurement is None and telemetry_in.sensor_model:
            if "INA219" in telemetry_in.sensor_model.upper():
                resolved_measurement = "DC"

        db_telemetry = Telemetry(
            device_id=device.device_id,
            voltage_v=telemetry_in.voltage_v,
            shunt_voltage_mv=telemetry_in.shunt_voltage_mv,
            current_a=telemetry_in.current_a,
            power_w=telemetry_in.power_w,
            power_factor=telemetry_in.power_factor,
            frequency_hz=telemetry_in.frequency_hz,
            energy_kwh=telemetry_in.energy_kwh,
            sensor_model=telemetry_in.sensor_model,
            sensor_status=incoming_sensor_status,
            measurement_type=resolved_measurement,
            sequence_id=telemetry_in.sequence_id,
            rssi_dbm=telemetry_in.rssi_dbm,
            source_type=resolved_source,
            timestamp=reading_timestamp,
        )

        db.add(db_telemetry)

        # Update last_seen, sensor_status, and ONLINE status on originating device
        prev_status = device.status
        prev_sensor = device.sensor_status
        device.last_seen = reading_timestamp
        device.updated_at = datetime.now(timezone.utc)
        device.sensor_status = incoming_sensor_status
        if resolved_source == DeviceType.PHYSICAL.value:
            device.status = DeviceStatus.ONLINE.value
            if prev_status != DeviceStatus.ONLINE.value:
                DeviceService.record_connection_event(
                    db, device, "ONLINE", detail="Device online via physical telemetry"
                )
        if prev_sensor != incoming_sensor_status:
            DeviceService.record_connection_event(
                db, device, f"SENSOR_{incoming_sensor_status}", detail="Sensor operational"
            )

        db.commit()
        db.refresh(db_telemetry)
        return db_telemetry

    @staticmethod
    def get_telemetry_reading(db: Session, reading_id: int) -> Telemetry:
        """
        Retrieve a single telemetry record by primary key id.
        Raises HTTP 404 if missing.
        """
        reading = db.query(Telemetry).filter(Telemetry.id == reading_id).first()
        if not reading:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Telemetry reading with id '{reading_id}' not found.",
            )
        return reading

    @staticmethod
    def get_latest_telemetry(db: Session, device_id: Optional[str] = None) -> Telemetry:
        """
        Retrieve the most recent telemetry reading (optionally filtered by device_id).
        Raises HTTP 404 if no reading exists (or if device does not exist).
        """
        if device_id:
            DeviceService.get_device_by_device_id(db, device_id)
            reading = (
                db.query(Telemetry)
                .filter(Telemetry.device_id == device_id)
                .order_by(Telemetry.timestamp.desc(), Telemetry.id.desc())
                .first()
            )
        else:
            reading = (
                db.query(Telemetry)
                .order_by(Telemetry.timestamp.desc(), Telemetry.id.desc())
                .first()
            )
        if not reading:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No telemetry readings found.",
            )
        return reading

    @staticmethod
    def list_telemetry(
        db: Session,
        device_id: Optional[str] = None,
        source_type: Optional[SourceType] = None,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        skip: int = 0,
        limit: int = 100,
        order: str = "desc",
    ) -> List[Telemetry]:
        """
        Retrieve telemetry records supporting range filtering and pagination.
        """
        query = db.query(Telemetry)

        if device_id:
            query = query.filter(Telemetry.device_id == device_id)

        if source_type:
            query = query.filter(Telemetry.source_type == source_type.value)

        if start_time:
            query = query.filter(Telemetry.timestamp >= start_time)

        if end_time:
            query = query.filter(Telemetry.timestamp <= end_time)

        if order == "asc":
            query = query.order_by(Telemetry.timestamp.asc(), Telemetry.id.asc())
        else:
            query = query.order_by(Telemetry.timestamp.desc(), Telemetry.id.desc())

        return query.offset(skip).limit(limit).all()

    @staticmethod
    def get_device_telemetry(
        db: Session,
        device_id: str,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        skip: int = 0,
        limit: int = 100,
        order: str = "desc",
    ) -> List[Telemetry]:
        """
        Retrieve historical telemetry records specifically for a device.
        Raises HTTP 404 if the device does not exist.
        """
        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )

        return TelemetryService.list_telemetry(
            db=db,
            device_id=device_id,
            start_time=start_time,
            end_time=end_time,
            skip=skip,
            limit=limit,
            order=order,
        )

    @staticmethod
    def calculate_device_energy(
        db: Session,
        device_id: str,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        max_gap_seconds: float = 300.0,
    ) -> EnergyCalculationResponse:
        """
        Compute integrated energy consumption (kWh) using trapezoidal numerical integration.
        """
        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )

        query = db.query(Telemetry).filter(Telemetry.device_id == device_id)

        if start_time:
            query = query.filter(Telemetry.timestamp >= start_time)

        if end_time:
            query = query.filter(Telemetry.timestamp <= end_time)

        readings = query.order_by(Telemetry.timestamp.asc()).all()

        calc_result = calculate_trapezoidal_energy(readings, max_gap_seconds=max_gap_seconds)

        return EnergyCalculationResponse(
            device_id=device_id,
            total_energy_kwh=calc_result.total_energy_kwh,
            samples_count=calc_result.samples_count,
            valid_intervals_count=calc_result.valid_intervals_count,
            skipped_intervals_count=calc_result.skipped_intervals_count,
            start_time=calc_result.start_time,
            end_time=calc_result.end_time,
            calculation_method=calc_result.calculation_method,
            disclaimer=calc_result.disclaimer,
        )

    @staticmethod
    def get_telemetry_summary(
        db: Session,
        device_id: Optional[str] = None,
        source_type: Optional[SourceType] = None,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
    ) -> TelemetrySummaryResponse:
        """
        Compute aggregated summary statistics strictly from persisted telemetry rows.
        """
        query = db.query(Telemetry)
        if device_id:
            query = query.filter(Telemetry.device_id == device_id)
        if source_type:
            query = query.filter(Telemetry.source_type == source_type.value)
        if start_time:
            query = query.filter(Telemetry.timestamp >= start_time)
        if end_time:
            query = query.filter(Telemetry.timestamp <= end_time)

        readings = query.order_by(Telemetry.timestamp.asc()).all()
        if not readings:
            return TelemetrySummaryResponse(
                total_readings=0,
                physical_readings=0,
                simulated_readings=0,
                avg_power_w=0.0,
                peak_power_w=0.0,
                min_power_w=0.0,
                avg_voltage_v=0.0,
                avg_current_a=0.0,
                total_energy_kwh=0.0,
                start_time=None,
                end_time=None,
            )

        powers = [r.power_w for r in readings]
        voltages = [r.voltage_v for r in readings]
        currents = [r.current_a for r in readings]
        physical_count = sum(1 for r in readings if r.source_type == DeviceType.PHYSICAL.value)
        simulated_count = len(readings) - physical_count

        # Compute integrated energy across all readings (or per device if multiple)
        total_energy = 0.0
        by_device: dict[str, list[Telemetry]] = {}
        for r in readings:
            by_device.setdefault(r.device_id, []).append(r)
        for dev_readings in by_device.values():
            calc = calculate_trapezoidal_energy(dev_readings, max_gap_seconds=300.0)
            total_energy += calc.total_energy_kwh

        return TelemetrySummaryResponse(
            total_readings=len(readings),
            physical_readings=physical_count,
            simulated_readings=simulated_count,
            avg_power_w=round(sum(powers) / len(powers), 3),
            peak_power_w=round(max(powers), 3),
            min_power_w=round(min(powers), 3),
            avg_voltage_v=round(sum(voltages) / len(voltages), 3),
            avg_current_a=round(sum(currents) / len(currents), 4),
            total_energy_kwh=round(total_energy, 6),
            start_time=readings[0].timestamp,
            end_time=readings[-1].timestamp,
        )
