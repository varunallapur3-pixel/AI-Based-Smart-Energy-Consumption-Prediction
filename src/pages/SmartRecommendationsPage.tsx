import React, { useMemo } from 'react';
import { Lightbulb, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useTelemetry } from '../contexts/TelemetryContext';

interface Recommendation {
  id: string;
  title: string;
  reason: string;
  measurement: string;
  severity: 'warning' | 'info' | 'success';
  action: string;
  origin: 'RULE_BASED';
}

export const SmartRecommendationsPage: React.FC = () => {
  const { reading, oscilloscopeBuffer, hardwareState, heartbeatSecAgo } = useTelemetry();

  const recommendations: Recommendation[] = useMemo(() => {
    const list: Recommendation[] = [];
    const isDc = reading.measurementType === 'DC';

    if (hardwareState === 'CONNECTION_LOST') {
      list.push({
        id: 'rec_offline',
        title: 'Hardware Stopped Reporting',
        reason: 'The ESP32 telemetry stream dropped unexpectedly.',
        measurement: `State: ${hardwareState}`,
        severity: 'warning',
        action: 'Check USB-C power, Wi-Fi signal strength, and verify the ESP32 IP in Live Monitoring.',
        origin: 'RULE_BASED',
      });
    } else if (hardwareState === 'CONNECTED' && heartbeatSecAgo > 10) {
      list.push({
        id: 'rec_stale',
        title: 'Telemetry Interval Delayed',
        reason: 'No new sensor packet has arrived within the expected 10-second window.',
        measurement: `Last packet: ${heartbeatSecAgo}s ago`,
        severity: 'warning',
        action: 'Inspect ESP32 serial logs for I2C bus stalls or Wi-Fi packet drops.',
        origin: 'RULE_BASED',
      });
    }

    const nonZero = oscilloscopeBuffer.filter((p) => p.power > 0);
    if (nonZero.length >= 5) {
      const avgPower = nonZero.reduce((s, p) => s + p.power, 0) / nonZero.length;
      if (reading.power > avgPower * 1.25 && reading.power > 0.05) {
        list.push({
          id: 'rec_spike',
          title: 'Load Consuming More Power Than Baseline',
          reason: 'Instantaneous power draw is >25% above the recent 60-second rolling average.',
          measurement: `Current: ${reading.power.toFixed(3)} W vs Baseline: ${avgPower.toFixed(3)} W`,
          severity: 'warning',
          action: isDc
            ? 'Verify LED/resistor load resistance and check for unintended short or parallel load.'
            : 'Inspect connected appliances for sudden compressor or motor startup.',
          origin: 'RULE_BASED',
        });
      }

      const voltages = nonZero.map((p) => p.voltage);
      const vSpread = Math.max(...voltages) - Math.min(...voltages);
      if (isDc && vSpread > 0.35) {
        list.push({
          id: 'rec_v_unstable',
          title: 'DC Bus Voltage Fluctuation Detected',
          reason: 'Bus voltage spread exceeded 0.35V across the recent 60-second window.',
          measurement: `Voltage spread: Δ${vSpread.toFixed(2)} V DC`,
          severity: 'warning',
          action: 'Check jumper wire contacts on VIN+/VIN- and ensure a stable 5V DC supply.',
          origin: 'RULE_BASED',
        });
      }
    }

    if (hardwareState === 'CONNECTED' && !reading.isSimulated && list.length === 0) {
      list.push({
        id: 'rec_nominal',
        title: `${isDc ? 'DC Prototype' : 'AC'} Operating Nominally`,
        reason: 'Voltage, current, and power readings are stable within normal operating bounds.',
        measurement: `${reading.voltage.toFixed(2)} V • ${reading.current.toFixed(3)} A • ${reading.power.toFixed(3)} W`,
        severity: 'success',
        action: 'Continue collecting physical telemetry to enable backend ML forecasting (>=15 samples).',
        origin: 'RULE_BASED',
      });
    }

    if (hardwareState === 'DISCONNECTED') {
      list.push({
        id: 'rec_connect',
        title: 'Connect ESP32 + INA219 for Live Insights',
        reason: 'No physical hardware is currently streaming telemetry.',
        measurement: 'Hardware State: DISCONNECTED',
        severity: 'info',
        action: 'Open the Hardware Wizard in the top bar to connect your ESP32 over Wi-Fi or USB Serial.',
        origin: 'RULE_BASED',
      });
    }

    return list;
  }, [reading, oscilloscopeBuffer, hardwareState, heartbeatSecAgo]);

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <div>
        <div className="text-xs font-mono uppercase tracking-wider text-[#4CD7F6]">
          RULE-BASED HEURISTICS // SENSOR-AWARE ADVISOR
        </div>
        <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9] mt-1">
          Smart Recommendations
        </h1>
        <p className="text-xs text-[#94A3B8] mt-0.5">
          Practical recommendations derived strictly from live measurements. Rule-based heuristics are clearly separated from trained AI forecasts.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recommendations.map((rec) => (
          <div
            key={rec.id}
            className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {rec.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-[#FFB95F]" />
                ) : rec.severity === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#4EDEA3]" />
                ) : (
                  <Info className="w-4 h-4 text-[#4CD7F6]" />
                )}
                <h2 className="text-sm font-semibold text-[#F1F5F9]">{rec.title}</h2>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171F33] text-[#94A3B8] border border-white/5">
                RULE-BASED
              </span>
            </div>

            <p className="text-xs text-[#94A3B8]">{rec.reason}</p>

            <div className="p-2.5 rounded-lg bg-[#0B1326] font-mono text-xs text-[#4CD7F6] border border-white/5">
              {rec.measurement}
            </div>

            <div className="flex items-start gap-2 text-xs text-[#F1F5F9] pt-1">
              <Lightbulb className="w-4 h-4 text-[#FFB95F] shrink-0 mt-0.5" />
              <span>{rec.action}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
