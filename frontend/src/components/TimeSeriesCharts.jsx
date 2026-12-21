import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  BarChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend
} from 'recharts';
import { TrendingUp, HeartPulse, Footprints } from 'lucide-react';
import TrajectoryForecastChart from './TrajectoryForecastChart';
import { CHART_COLORS, AXIS_TICK_STYLE, GRID_PROPS, ClinicalTooltip } from './chartTheme';

const RANGE_OPTIONS = [
  { key: 'all', label: 'All', ticks: null },
  { key: '6h', label: '6h', ticks: 24 },
  { key: '3h', label: '3h', ticks: 12 },
  { key: '1h', label: '1h', ticks: 4 },
];

export default function TimeSeriesCharts({ wearables, trajectory }) {
  const [rangeKey, setRangeKey] = useState('all');

  if (!wearables || wearables.length === 0) {
    return <div className="glass-panel" style={{ color: 'var(--text-muted)' }}>No time series data available for plotting.</div>;
  }

  const selectedRange = RANGE_OPTIONS.find((r) => r.key === rangeKey) || RANGE_OPTIONS[0];
  const visibleWearables = selectedRange.ticks ? wearables.slice(-selectedRange.ticks) : wearables;

  const chartData = visibleWearables.map((w) => {
    const dt = new Date(w.timestamp);
    const timeLabel = isNaN(dt.getTime())
      ? w.timestamp.slice(11, 16)
      : dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    return {
      ...w,
      timeLabel,
    };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <TrajectoryForecastChart trajectory={trajectory} />

      {/* Range Zoom Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
          Historical Telemetry Window ({chartData.length} intervals)
        </span>
        <div style={{ display: 'inline-flex', gap: '4px', background: '#EEF3F7', padding: '3px', borderRadius: '8px', border: '1px solid #DCE5EB' }}>
          {RANGE_OPTIONS.map((opt) => {
            const active = rangeKey === opt.key;
            return (
              <button
                key={opt.key}
                onClick={() => setRangeKey(opt.key)}
                style={{
                  border: 'none',
                  borderRadius: '6px',
                  padding: '4px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: active ? CHART_COLORS.secondary : 'transparent',
                  color: active ? '#FFFFFF' : '#64748B',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* B. Continuous Glucose Monitoring */}
      <div className="glass-panel">
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
          <TrendingUp size={17} style={{ color: CHART_COLORS.primary }} /> Continuous Glucose Monitoring
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '14px' }}>
          Measured 15-minute CGM readings (mg/dL) with 180 mg/dL upper reference threshold.
        </p>

        <div style={{ width: '100%', height: 250 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="timeLabel" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} minTickGap={36} tickLine={false} />
              <YAxis domain={['dataMin - 10', 'dataMax + 15']} stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} tickLine={false} width={40} />
              <Tooltip content={<ClinicalTooltip unitMap={{ glucose: 'mg/dL' }} />} />
              <ReferenceLine
                y={180}
                stroke={CHART_COLORS.critical}
                strokeWidth={1.2}
                strokeDasharray="5 4"
                label={{ value: '180 mg/dL', fill: CHART_COLORS.critical, fontSize: 10, fontWeight: 600, position: 'insideTopRight' }}
              />
              <Area
                type="monotone"
                dataKey="glucose"
                name="CGM Glucose"
                stroke={CHART_COLORS.primary}
                strokeWidth={2.2}
                fill="rgba(36, 99, 166, 0.08)"
                dot={false}
                activeDot={{ r: 4, fill: CHART_COLORS.primary }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* C. Heart Rate & HRV (Dual Y-Axis) */}
      <div className="glass-panel">
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
          <HeartPulse size={17} style={{ color: CHART_COLORS.primary }} /> Heart Rate &amp; HRV (RMSSD)
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '14px' }}>
          Separate Y-axes for Heart Rate (bpm, left) and HRV RMSSD (ms, right).
        </p>

        <div style={{ width: '100%', height: 230 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID_PROPS} />
              <XAxis dataKey="timeLabel" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} minTickGap={36} tickLine={false} />
              <YAxis yAxisId="hr" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} tickLine={false} width={38} />
              <YAxis yAxisId="hrv" orientation="right" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} tickLine={false} width={38} />
              <Tooltip content={<ClinicalTooltip unitMap={{ heart_rate: 'bpm', hrv: 'ms' }} />} />
              <Legend verticalAlign="top" align="left" height={30} iconType="plainline" wrapperStyle={{ fontSize: '12px' }} />
              <Line yAxisId="hr" type="monotone" dataKey="heart_rate" name="Heart Rate (bpm)" stroke={CHART_COLORS.primary} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              <Line yAxisId="hrv" type="monotone" dataKey="hrv" name="HRV RMSSD (ms)" stroke={CHART_COLORS.secondary} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* D. Synchronized Physical Activity & Dietary Carbohydrates */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
        <div className="glass-panel">
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <Footprints size={16} style={{ color: CHART_COLORS.secondary }} /> Physical Activity (Steps)
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '12px' }}>
            15-minute step counts (synchronized hover).
          </p>
          <div style={{ width: '100%', height: 195 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} syncId="activityCarbs" margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="timeLabel" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} minTickGap={40} tickLine={false} />
                <YAxis stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} tickLine={false} width={40} />
                <Tooltip content={<ClinicalTooltip unitMap={{ steps: 'steps' }} />} />
                <Bar dataKey="steps" name="Steps" fill={CHART_COLORS.secondary} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel">
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <TrendingUp size={16} style={{ color: CHART_COLORS.intervention }} /> Dietary Carbohydrates (g)
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '12px' }}>
            Logged meal carbohydrate intake (g).
          </p>
          <div style={{ width: '100%', height: 195 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} syncId="activityCarbs" margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="timeLabel" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} minTickGap={40} tickLine={false} />
                <YAxis stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} tickLine={false} width={36} />
                <Tooltip content={<ClinicalTooltip unitMap={{ meal_carbs: 'g' }} />} />
                <Bar dataKey="meal_carbs" name="Carbs" fill={CHART_COLORS.intervention} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
