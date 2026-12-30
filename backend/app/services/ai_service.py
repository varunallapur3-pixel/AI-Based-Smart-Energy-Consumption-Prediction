"""
VOLTIX AI Engine — High-Level AI Service.
Coordinates ML training, forecast inference, anomaly evaluation, and artifact management.
"""

import json
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
import numpy as np

from app.core.logging import logger
from app.models.device import Device
from app.models.telemetry import Telemetry
from app.models.ai_records import AnomalyRecord, PredictionResult
from app.services.device_service import DeviceService
from app.ml.feature_engineering import (
    build_forecasting_dataset,
    build_anomaly_features,
    _extract_numeric,
    _extract_timestamp,
)
from app.ml.forecasting import PowerForecaster, MODEL_NAME as FC_MODEL_NAME, MODEL_VERSION as FC_VERSION
from app.ml.anomaly_detection import AnomalyDetector, MODEL_NAME as AD_MODEL_NAME, MODEL_VERSION as AD_VERSION
from app.ml.model_registry import registry, ModelRegistry
from app.schemas.ai import (
    TrainResponse,
    ForecastResponse,
    AnomalyResponse,
    ModelStatusResponse,
    ForecastMetrics,
    AnomalyMetrics,
)

MIN_TRAIN_SAMPLES = 15


class AIService:
    """
    Business orchestration for ML training, time-series forecasting, and anomaly detection.
    """

    @staticmethod
    def train_device_models(
        db: Session,
        device_id: str,
        min_samples: int = MIN_TRAIN_SAMPLES,
        custom_registry: Optional[ModelRegistry] = None,
    ) -> TrainResponse:
        """
        Train both supervised forecasting and unsupervised anomaly models on device telemetry.
        Persists serialized artifacts and metadata.
        """
        reg = custom_registry or registry

        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )

        # Load all historical telemetry strictly for this device, sorted chronologically
        readings = (
            db.query(Telemetry)
            .filter(Telemetry.device_id == device_id)
            .order_by(Telemetry.timestamp.asc())
            .all()
        )

        if len(readings) < min_samples:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Insufficient historical telemetry for device '{device_id}'. "
                    f"At least {min_samples} valid readings are required to train models (found {len(readings)})."
                ),
            )

        # 1. Feature Engineering
        try:
            X_fore, y_fore, _, _, median_interval = build_forecasting_dataset(
                readings, min_samples=min_samples
            )
            X_anom, _, _, _ = build_anomaly_features(readings, min_samples=min_samples)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Data preparation error: {exc}",
            )

        # 2. Train Forecasting Model
        forecaster = PowerForecaster()
        forecast_model, forecast_metrics = forecaster.train_and_evaluate(X_fore, y_fore)

        # 3. Train Anomaly Detection Model
        detector = AnomalyDetector()
        anomaly_model, anomaly_metrics, baseline_stats = detector.train(X_anom)

        # 4. Save Artifacts & Metadata
        now_utc = datetime.now(timezone.utc)
        metadata = {
            "device_id": device_id,
            "device_type": device.device_type,
            "training_timestamp": now_utc.isoformat(),
            "samples_count": len(readings),
            "valid_samples_count": len(X_fore),
            "median_interval_sec": median_interval,
            "forecasting_metrics": forecast_metrics.model_dump(),
            "anomaly_metrics": anomaly_metrics.model_dump(),
            "baseline_stats": baseline_stats,
        }

        reg.save_device_artifacts(
            device_id=device_id,
            forecast_model=forecast_model,
            anomaly_model=anomaly_model,
            metadata=metadata,
        )

        return TrainResponse(
            device_id=device_id,
            status="trained",
            training_timestamp=now_utc,
            samples_count=len(readings),
            forecasting_metrics=forecast_metrics,
            anomaly_metrics=anomaly_metrics,
            is_experimental=True,
        )

    @staticmethod
    def generate_forecast(
        db: Session,
        device_id: str,
        horizon_steps: int = 5,
        custom_registry: Optional[ModelRegistry] = None,
    ) -> ForecastResponse:
        """
        Generate future active power consumption forecasts using trained model.
        """
        reg = custom_registry or registry

        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )

        model, metadata = reg.load_forecast_model(device_id)
        if model is None or metadata is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"No valid trained forecasting model found for device '{device_id}'. "
                    f"Please call POST /api/ai/train/{device_id} first."
                ),
            )

        # Retrieve recent readings to initialize autoregressive lag state
        recent_readings = (
            db.query(Telemetry)
            .filter(Telemetry.device_id == device_id)
            .order_by(Telemetry.timestamp.desc())
            .limit(20)
            .all()
        )

        # Filter out invalid readings
        valid_recent = [
            r for r in recent_readings
            if _extract_numeric(r, "power_w") is not None
            and _extract_numeric(r, "voltage_v") is not None
            and _extract_timestamp(r) is not None
        ]

        if len(valid_recent) < 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient recent telemetry for device '{device_id}' to initialize forecast state (requires >= 3 valid readings).",
            )

        median_dt = float(metadata.get("median_interval_sec", 5.0))
        forecast_steps = PowerForecaster.forecast_multistep(
            model=model,
            latest_telemetry=valid_recent,
            horizon_steps=horizon_steps,
            median_interval_sec=median_dt,
        )

        # Persist prediction history
        if forecast_steps:
            pred_record = PredictionResult(
                device_id=device_id,
                model_name=FC_MODEL_NAME,
                model_version=FC_VERSION,
                horizon_steps=horizon_steps,
                predicted_power_w=forecast_steps[0].predicted_power_w,
                forecast_json=json.dumps([s.model_dump(mode="json") for s in forecast_steps]),
                is_experimental=True,
                created_at=datetime.now(timezone.utc),
            )
            db.add(pred_record)
            db.commit()

        return ForecastResponse(
            device_id=device_id,
            model_name=FC_MODEL_NAME,
            model_version=FC_VERSION,
            horizon_steps=horizon_steps,
            sampling_interval_seconds=median_dt,
            forecast=forecast_steps,
            is_experimental=True,
        )

    @staticmethod
    def detect_anomalies(
        db: Session,
        device_id: str,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        skip: int = 0,
        limit: int = 100,
        threshold: Optional[float] = None,
        custom_registry: Optional[ModelRegistry] = None,
    ) -> AnomalyResponse:
        """
        Identify telemetry anomalies using the device's trained IsolationForest model.
        """
        reg = custom_registry or registry

        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )

        model, metadata = reg.load_anomaly_model(device_id)
        if model is None or metadata is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"No valid trained anomaly model found for device '{device_id}'. "
                    f"Please call POST /api/ai/train/{device_id} first."
                ),
            )

        query = db.query(Telemetry).filter(Telemetry.device_id == device_id)
        if start_time:
            query = query.filter(Telemetry.timestamp >= start_time)
        if end_time:
            query = query.filter(Telemetry.timestamp <= end_time)

        readings = query.order_by(Telemetry.timestamp.desc()).all()

        if not readings:
            return AnomalyResponse(
                device_id=device_id,
                total_evaluated=0,
                anomaly_count=0,
                anomalies=[],
                is_experimental=True,
            )

        try:
            X_anom, ts_anom, ids_anom, _ = build_anomaly_features(readings, min_samples=1)
        except ValueError:
            return AnomalyResponse(
                device_id=device_id,
                total_evaluated=0,
                anomaly_count=0,
                anomalies=[],
                is_experimental=True,
            )

        baseline_stats = metadata.get("baseline_stats", {})

        all_anomalies = AnomalyDetector.detect_and_explain(
            model=model,
            baseline_stats=baseline_stats,
            X=X_anom,
            timestamps=ts_anom,
            ids=ids_anom,
            device_id=device_id,
            threshold=threshold,
        )

        # Persist newly detected ML anomaly records (deduplicated by telemetry_id + source)
        if all_anomalies:
            existing_ids = {
                row[0]
                for row in db.query(AnomalyRecord.telemetry_id)
                .filter(
                    AnomalyRecord.device_id == device_id,
                    AnomalyRecord.detection_source == "ML_ISOLATION_FOREST",
                )
                .all()
                if row[0] is not None
            }
            new_records = 0
            for item in all_anomalies[:50]:
                if item.id not in existing_ids:
                    db.add(
                        AnomalyRecord(
                            device_id=device_id,
                            telemetry_id=item.id,
                            timestamp=item.timestamp,
                            anomaly_score=item.anomaly_score,
                            is_anomaly=item.is_anomaly,
                            detection_source="ML_ISOLATION_FOREST",
                            contributing_factors=json.dumps(item.contributing_factors),
                            voltage_v=item.voltage_v,
                            current_a=item.current_a,
                            power_w=item.power_w,
                        )
                    )
                    new_records += 1
            if new_records > 0:
                db.commit()
                logger.info(f"Persisted {new_records} ML anomaly record(s) for '{device_id}'")

        paginated = all_anomalies[skip : skip + limit]

        return AnomalyResponse(
            device_id=device_id,
            total_evaluated=len(readings),
            anomaly_count=len(all_anomalies),
            anomalies=paginated,
            is_experimental=True,
        )

    @staticmethod
    def get_model_status(
        db: Session,
        device_id: str,
        custom_registry: Optional[ModelRegistry] = None,
    ) -> ModelStatusResponse:
        """
        Query status and evaluation metrics for device models.
        """
        reg = custom_registry or registry

        device = db.query(Device).filter(Device.device_id == device_id).first()
        if not device:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device with device_id '{device_id}' not found.",
            )

        info = reg.get_model_status(device_id)
        metadata = info.get("metadata") or {}

        training_ts = None
        if "training_timestamp" in metadata:
            try:
                training_ts = datetime.fromisoformat(metadata["training_timestamp"])
            except Exception:
                pass

        return ModelStatusResponse(
            device_id=device_id,
            forecast_model_status=info["forecast_model_status"],
            anomaly_model_status=info["anomaly_model_status"],
            forecast_model_version=FC_VERSION if info["forecast_model_status"] == "ready" else None,
            anomaly_model_version=AD_VERSION if info["anomaly_model_status"] == "ready" else None,
            last_trained=training_ts,
            training_sample_count=metadata.get("samples_count"),
            evaluation_metrics={
                "forecasting": metadata.get("forecasting_metrics"),
                "anomaly": metadata.get("anomaly_metrics"),
            } if metadata else None,
            is_experimental=True,
        )

    @staticmethod
    def get_prediction_history(db: Session, device_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        DeviceService.get_device_by_device_id(db, device_id)
        rows = (
            db.query(PredictionResult)
            .filter(PredictionResult.device_id == device_id)
            .order_by(PredictionResult.created_at.desc(), PredictionResult.id.desc())
            .limit(limit)
            .all()
        )
        return [
            {
                "id": r.id,
                "device_id": r.device_id,
                "model_name": r.model_name,
                "model_version": r.model_version,
                "horizon_steps": r.horizon_steps,
                "predicted_power_w": r.predicted_power_w,
                "is_experimental": r.is_experimental,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]

    @staticmethod
    def evaluate_rule_based_alerts(db: Session, device_id: str, limit: int = 50) -> Dict[str, Any]:
        """
        Evaluate deterministic threshold-based electrical alerts (distinct from ML IsolationForest).
        Uses device's configured thresholds from DeviceConfigSchema.
        """
        cfg = DeviceService.get_device_config(db, device_id)
        readings = (
            db.query(Telemetry)
            .filter(Telemetry.device_id == device_id)
            .order_by(Telemetry.timestamp.desc())
            .limit(limit)
            .all()
        )
        alerts = []
        for r in readings:
            reasons = []
            if r.voltage_v > cfg.over_voltage_threshold_v:
                reasons.append(f"Over-voltage: {r.voltage_v:.2f}V > {cfg.over_voltage_threshold_v}V")
            if r.current_a > cfg.over_current_threshold_a:
                reasons.append(f"Over-current: {r.current_a:.3f}A > {cfg.over_current_threshold_a}A")
            if r.power_w > cfg.over_power_threshold_w:
                reasons.append(f"High-consumption spike: {r.power_w:.2f}W > {cfg.over_power_threshold_w}W")
            if reasons:
                alerts.append({
                    "telemetry_id": r.id,
                    "timestamp": r.timestamp.isoformat(),
                    "detection_source": "RULE_BASED_THRESHOLD",
                    "voltage_v": r.voltage_v,
                    "current_a": r.current_a,
                    "power_w": r.power_w,
                    "reasons": reasons,
                })
        return {
            "device_id": device_id,
            "detection_source": "RULE_BASED_THRESHOLD",
            "evaluated_readings": len(readings),
            "alert_count": len(alerts),
            "thresholds": cfg.model_dump(),
            "alerts": alerts,
        }
