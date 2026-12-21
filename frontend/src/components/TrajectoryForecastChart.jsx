import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend
} from 'recharts';
import { Activity } from 'lucide-react';
import { CHART_COLORS, AXIS_TICK_STYLE, GRID_PROPS, ClinicalTooltip } from './chartTheme';

export default function TrajectoryForecastChart({ trajectory }) {
  const summary = trajectory?.summary;
  const anchorTime = trajectory?.anchor_time || 'NOW';

  let chartData = [];
  if (trajectory?.combined_points && trajectory.combined_points.length > 0) {
    chartData = trajectory.combined_points;
  } else if (trajectory?.forecast_points) {
    const hist = (trajectory.historical_points || []).map((p) => ({
      time: p.time,
      timestamp: p.timestamp,
      glucose_historical: p.glucose_historical,
      glucose_unmitigated: p.is_anchor ? p.glucose_historical : null,
      glucose_intervened: p.is_anchor ? p.glucose_historical : null,
      is_anchor: p.is_anchor || false,
      is_future: false,
    }));
    const fore = trajectory.forecast_points.map((p) => ({
      time: p.time,
      timestamp: p.timestamp,
      glucose_historical: null,
      glucose_unmitigated: p.glucose_unmitigated,
      glucose_intervened: p.glucose_intervened,
      uncertainty_range: p.uncertainty_range,
      is_anchor: false,
      is_future: true,
    }));
    chartData = [...hist, ...fore];
  }

  const unmitPeak = summary?.projected_peak_glucose ?? 0;
  const walkPeak = summary?.intervened_peak_glucose ?? 0;
  const reduction = summary?.peak_blunting_reduction_mgdl ?? Math.round(unmitPeak - walkPeak);
  const interventionLabel = summary?.intervention_title || 'Postprandial walking';

  return (
    <div className="glass-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
        <div>
          <h3 style={{ fontSize: '1.06rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Activity size={18} style={{ color: CHART_COLORS.primary }} /> 2-Hour Glucose Trajectory
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '3px' }}>
            Measured CGM history vs. unmitigated and intervened 2-hour quantile forecasts.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontVariantNumeric: 'tabular-nums' }}>
          <div style={{
            background: '#EEF3F7',
            border: '1px solid #DCE5EB',
            borderRadius: '6px',
            padding: '5px 10px',
            color: '#172B40',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}>
            Unmitigated Peak: <span className="mono">{unmitPeak} mg/dL</span>
          </div>
          <div style={{
            background: 'rgba(22, 140, 137, 0.1)',
            border: '1px solid rgba(22, 140, 137, 0.25)',
            borderRadius: '6px',
            padding: '5px 10px',
            color: CHART_COLORS.secondary,
            fontSize: '0.78rem',
            fontWeight: 600,
          }}>
            Intervened Peak: <span className="mono">{walkPeak} mg/dL</span> ({reduction > 0 ? `-${reduction}` : reduction} mg/dL)
          </div>
        </div>
      </div>

      <div style={{ width: '100%', height: 330 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 12, right: 20, left: 4, bottom: 10 }}>
            <CartesianGrid {...GRID_PROPS} />

            <XAxis
              dataKey="time"
              stroke={CHART_COLORS.grid}
              tick={AXIS_TICK_STYLE}
              minTickGap={24}
              tickLine={false}
            />

            <YAxis
              domain={[50, 240]}
              ticks={[60, 80, 100, 120, 140, 160, 180, 200, 220, 240]}
              stroke={CHART_COLORS.grid}
              tick={AXIS_TICK_STYLE}
              tickLine={false}
              width={42}
              label={{
                value: 'mg/dL',
                angle: -90,
                position: 'insideLeft',
                fill: '#64748B',
                fontSize: 11,
              }}
            />

            {/* Critical Upper Threshold (180 mg/dL) */}
            <ReferenceLine
              y={180}
              stroke={CHART_COLORS.critical}
              strokeWidth={1.2}
              strokeDasharray="5 4"
              label={{ value: '180 mg/dL', fill: CHART_COLORS.critical, position: 'insideTopRight', fontSize: 10, fontWeight: 600 }}
            />

            {/* Lower Reference Threshold (70 mg/dL) */}
            <ReferenceLine
              y={70}
              stroke={CHART_COLORS.reference}
              strokeWidth={1}
              strokeDasharray="2 3"
              label={{ value: '70 mg/dL', fill: CHART_COLORS.reference, position: 'insideBottomRight', fontSize: 10 }}
            />

            {/* Forecast Start Anchor */}
            {anchorTime && (
              <ReferenceLine
                x={anchorTime}
                stroke={CHART_COLORS.primary}
                strokeWidth={1.5}
                strokeDasharray="3 3"
                label={{ value: 'Forecast Start', fill: CHART_COLORS.primary, position: 'top', fontSize: 10, fontWeight: 600 }}
              />
            )}

            <Tooltip
              content={
                <ClinicalTooltip
                  unitMap={{
                    glucose_historical: 'mg/dL',
                    glucose_unmitigated: 'mg/dL',
                    glucose_intervened: 'mg/dL',
                    uncertainty_range: 'mg/dL',
                  }}
                />
              }
            />

            <Legend
              verticalAlign="top"
              align="left"
              height={36}
              content={() => (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', paddingBottom: '10px', fontSize: '12px', color: '#172B40', fontWeight: 500 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 16, height: 2.5, background: CHART_COLORS.primary, display: 'inline-block' }} />
                    Historical Glucose
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 16, borderTop: `2px dashed ${CHART_COLORS.reference}`, display: 'inline-block' }} />
                    Unmitigated Forecast
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 16, height: 2.5, background: CHART_COLORS.secondary, display: 'inline-block' }} />
                    Intervention Forecast
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 14, height: 10, background: 'rgba(137, 150, 165, 0.24)', border: '1px solid rgba(137, 150, 165, 0.55)', borderRadius: '2px', display: 'inline-block' }} />
                    80% Confidence Band (p10–p90)
                  </span>
                </div>
              )}
            />

            <Area
              type="monotone"
              dataKey="uncertainty_range"
              name="80% Confidence Band (p10–p90)"
              stroke="none"
              fill="rgba(137, 150, 165, 0.14)"
              connectNulls
            />

            <Line
              type="monotone"
              dataKey="glucose_historical"
              name="Historical Glucose"
              stroke={CHART_COLORS.primary}
              strokeWidth={2.2}
              dot={false}
              activeDot={{ r: 4, fill: CHART_COLORS.primary }}
              connectNulls={false}
            />

            <Line
              type="monotone"
              dataKey="glucose_unmitigated"
              name="Unmitigated Forecast"
              stroke={CHART_COLORS.reference}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, fill: CHART_COLORS.reference }}
              connectNulls={false}
            />

            <Line
              type="monotone"
              dataKey="glucose_intervened"
              name="Intervention Forecast"
              stroke={CHART_COLORS.secondary}
              strokeWidth={2.4}
              dot={false}
              activeDot={{ r: 4, fill: CHART_COLORS.secondary }}
              connectNulls={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div style={{
        marginTop: '12px',
        padding: '10px 14px',
        borderRadius: '8px',
        background: '#EEF3F7',
        border: '1px solid #DCE5EB',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px',
        fontSize: '0.82rem',
        color: '#243F58',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div>
            <strong>Clinical Trajectory Insight:</strong>{' '}
            {unmitPeak > 180
              ? <>Unmitigated forecast peaks at <span className="mono" style={{ color: CHART_COLORS.critical, fontWeight: 700 }}>{unmitPeak} mg/dL</span> (above 180 mg/dL).</>
              : <>Unmitigated forecast peaks at <span className="mono" style={{ fontWeight: 700 }}>{unmitPeak} mg/dL</span> (within 70–180 mg/dL).</>}
          </div>
          <div>
            <strong>{interventionLabel}</strong> accelerates peripheral glucose uptake (GLUT4) to {unmitPeak > 180 ? 'lower' : 'further lower'} the projected peak to <span className="mono" style={{ color: CHART_COLORS.secondary, fontWeight: 700 }}>{walkPeak} mg/dL</span>.
          </div>
        </div>
        <div className="mono" style={{ color: '#64748B', fontSize: '0.76rem', fontWeight: 600 }}>
          Target: 70–180 mg/dL
        </div>
      </div>
    </div>
  );
}
