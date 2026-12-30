import math
from datetime import datetime
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator
from app.models.device import DeviceType, SensorStatus


# Alias SourceType to DeviceType for domain consistency
SourceType = DeviceType


class TelemetryBase(BaseModel):
    """
    Base schema for electrical telemetry metrics.
    Enforces strict physical realism constraints: finite numbers, non-negative electrical magnitudes,
    and power factor bounded in [0.0, 1.0].
    """
    voltage_v: float = Field(
        ...,
        description="Measured line/bus voltage in Volts. Must be non-negative and finite.",
        examples=[5.02],
    )
    shunt_voltage_mv: Optional[float] = Field(
        default=None,
        description="Measured INA219 shunt voltage in millivolts (mV). Must be finite when provided.",
        examples=[12.4],
    )
    current_a: float = Field(
        ...,
        description="Measured current in Amperes. Must be non-negative and finite.",
        examples=[0.25],
    )
    power_w: float = Field(
        ...,
        description="Active real power in Watts. Must be non-negative and finite.",
        examples=[1.25],
    )
    power_factor: Optional[float] = Field(
        default=None,
        description="Dimensionless power factor ratio (cos phi) between 0.0 and 1.0.",
        examples=[0.95],
    )
    frequency_hz: Optional[float] = Field(
        default=None,
        description="AC line frequency in Hertz (Hz). Must be positive and finite when provided.",
        examples=[50.0],
    )
    energy_kwh: Optional[float] = Field(
        default=None,
        description="Optional cumulative energy reading in kilowatt-hours (kWh).",
        examples=[12.45],
    )
    sensor_model: Optional[str] = Field(
        default=None,
        max_length=64,
        description="Originating sensor hardware model (e.g. INA219, PZEM-004T, SIMULATED).",
        examples=["INA219"],
    )
    sensor_status: Optional[str] = Field(
        default="OK",
        max_length=24,
        description="Sensor health status reported with the reading (OK, SENSOR_ERROR, DISCONNECTED).",
        examples=["OK"],
    )
    measurement_type: Optional[str] = Field(
        default=None,
        max_length=8,
        description="Electrical measurement domain: DC or AC.",
        examples=["DC"],
    )
    sequence_id: Optional[int] = Field(
        default=None,
        ge=0,
        description="Monotonic packet sequence ID from hardware for duplicate detection.",
        examples=[42],
    )
    rssi_dbm: Optional[int] = Field(
        default=None,
        ge=-127,
        le=0,
        description="Wi-Fi signal strength in dBm when reported by ESP32.",
        examples=[-54],
    )
    source_type: Optional[SourceType] = Field(
        default=None,
        description="Origin classification: SIMULATED or PHYSICAL. Virtual devices must never be marked PHYSICAL.",
        examples=[SourceType.SIMULATED],
    )
    timestamp: Optional[datetime] = Field(
        default=None,
        description="UTC timestamp of the telemetry reading. Defaults to current server UTC time if omitted.",
    )

    @field_validator("voltage_v", "current_a", "power_w")
    @classmethod
    def validate_non_negative_finite(cls, v: float, info) -> float:
        if not math.isfinite(v):
            raise ValueError(f"{info.field_name} must be a finite numerical value (NaN and Inf are prohibited).")
        if v < 0.0:
            raise ValueError(f"{info.field_name} cannot be negative.")
        return float(v)

    @field_validator("power_factor")
    @classmethod
    def validate_power_factor(cls, v: Optional[float]) -> Optional[float]:
        if v is not None:
            if not math.isfinite(v):
                raise ValueError("power_factor must be a finite numerical value.")
            if v < 0.0 or v > 1.0:
                raise ValueError("power_factor must be bounded between 0.0 and 1.0 inclusive.")
            return float(v)
        return v

    @field_validator("measurement_type")
    @classmethod
    def validate_measurement_type(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            upper = v.strip().upper()
            if upper not in ("DC", "AC"):
                raise ValueError("measurement_type must be 'DC' or 'AC'.")
            return upper
        return v

    @field_validator("shunt_voltage_mv")
    @classmethod
    def validate_shunt_voltage(cls, v: Optional[float]) -> Optional[float]:
        if v is not None:
            if not math.isfinite(v):
                raise ValueError("shunt_voltage_mv must be a finite numerical value.")
            return float(v)
        return v

    @field_validator("sensor_status")
    @classmethod
    def validate_sensor_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            upper = v.strip().upper()
            valid = {s.value for s in SensorStatus}
            if upper not in valid:
                raise ValueError(f"sensor_status must be one of {sorted(valid)}.")
            return upper
        return "OK"

    @field_validator("frequency_hz", "energy_kwh")
    @classmethod
    def validate_optional_finite(cls, v: Optional[float], info) -> Optional[float]:
        if v is not None:
            if not math.isfinite(v):
                raise ValueError(f"{info.field_name} must be a finite numerical value.")
            if v < 0.0:
                raise ValueError(f"{info.field_name} cannot be negative.")
            return float(v)
        return v


class TelemetryCreate(TelemetryBase):
    """
    Ingestion request payload schema for POST /api/telemetry.
    Requires device_id of a registered device.
    Accepts either standard (voltage_v, current_a, power_w) or INA219 native units
    (bus_voltage_v, shunt_voltage_mv, current_ma, power_mw).
    """
    device_id: str = Field(
        ...,
        min_length=1,
        max_length=64,
        description="Unique string identifier of the originating device node.",
        examples=["ESP32_INA219_01"],
    )

    @model_validator(mode="before")
    @classmethod
    def normalize_ina219_units(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        d: Dict[str, Any] = dict(data)
        if "voltage_v" not in d and "bus_voltage_v" in d and d["bus_voltage_v"] is not None:
            d["voltage_v"] = d["bus_voltage_v"]
        if "current_a" not in d and "current_ma" in d and d["current_ma"] is not None:
            d["current_a"] = float(d["current_ma"]) / 1000.0
        if "power_w" not in d and "power_mw" in d and d["power_mw"] is not None:
            d["power_w"] = float(d["power_mw"]) / 1000.0
        return d

    @field_validator("device_id")
    @classmethod
    def validate_device_id(cls, v: str) -> str:
        v_stripped = v.strip()
        if not v_stripped:
            raise ValueError("device_id cannot be blank or empty whitespace.")
        return v_stripped


class TelemetryResponse(TelemetryBase):
    """
    Response schema returning a persisted telemetry reading.
    """
    id: int = Field(..., description="Unique database identifier for the telemetry reading.")
    device_id: str = Field(..., description="Identifier of the reporting device.")
    source_type: SourceType = Field(..., description="Verified source: SIMULATED or PHYSICAL.")
    timestamp: datetime = Field(..., description="UTC timestamp of the persisted reading.")

    model_config = ConfigDict(from_attributes=True)


class EnergyCalculationResponse(BaseModel):
    """
    Trapezoidal numerical energy calculation response.
    """
    device_id: str = Field(..., description="Identifier of the analyzed device.")
    total_energy_kwh: float = Field(
        ...,
        description="Calculated electrical energy in kilowatt-hours (kWh) using trapezoidal integration.",
    )
    samples_count: int = Field(..., description="Total number of telemetry samples evaluated.")
    valid_intervals_count: int = Field(
        ...,
        description="Number of consecutive intervals successfully integrated.",
    )
    skipped_intervals_count: int = Field(
        ...,
        description="Number of intervals skipped due to outage gaps exceeding maximum interval threshold.",
    )
    start_time: Optional[datetime] = Field(
        default=None,
        description="Timestamp of the earliest sample in the evaluated range.",
    )
    end_time: Optional[datetime] = Field(
        default=None,
        description="Timestamp of the latest sample in the evaluated range.",
    )
    calculation_method: str = Field(
        default="Trapezoidal numerical integration: sum((P_i + P_{i+1})/2 * dt / 3,600,000)",
        description="Mathematical technique employed for energy computation.",
    )
    disclaimer: str = Field(
        default=(
            "Calculated energy is a numerical approximation derived from discrete telemetry power samples. "
            "It is not a utility revenue meter-certified measurement."
        ),
        description="Legal and technical disclaimer regarding calculated energy values.",
    )


class SimulationRequest(BaseModel):
    """
    Request parameters for synthetic telemetry generation.
    """
    count: int = Field(default=1, ge=1, le=1000, description="Number of synthetic samples to produce.")
    interval_seconds: float = Field(
        default=5.0,
        ge=0.1,
        le=3600.0,
        description="Elapsed seconds between consecutive simulated readings.",
    )


class SimulationResponse(BaseModel):
    """
    Summary response after generating synthetic telemetry for a virtual device.
    """
    message: str = Field(..., description="Status summary.")
    device_id: str = Field(..., description="Target device identifier.")
    generated_count: int = Field(..., description="Number of readings created and persisted.")
    readings: List[TelemetryResponse] = Field(..., description="List of generated telemetry records.")


class TelemetrySummaryResponse(BaseModel):
    """
    Aggregated summary statistics computed strictly from persisted telemetry readings.
    """
    total_readings: int
    physical_readings: int
    simulated_readings: int
    avg_power_w: float
    peak_power_w: float
    min_power_w: float
    avg_voltage_v: float
    avg_current_a: float
    total_energy_kwh: float
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
