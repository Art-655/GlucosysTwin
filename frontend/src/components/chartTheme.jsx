import React from 'react';

export const CHART_COLORS = {
  primary: '#2463A6',     // Historical glucose, CGM, Heart rate
  secondary: '#168C89',   // Intervened forecast, HRV, Steps
  intervention: '#D99A36',// Dietary carbohydrates
  critical: '#D85C61',    // Critical threshold (180 mg/dL), Risk-increasing SHAP
  reference: '#8996A5',   // Unmitigated forecast, Lower threshold (70 mg/dL), Axis ticks
  grid: '#DCE3EA',        // Subtle horizontal gridlines
};

export const AXIS_TICK_STYLE = {
  fontSize: 11,
  fill: '#64748B',
  fontFamily: "'Inter', sans-serif",
};

export const GRID_PROPS = {
  stroke: CHART_COLORS.grid,
  strokeDasharray: '3 3',
  vertical: false,
};

export function ClinicalTooltip({ active, payload, label, unitMap = {} }) {
  if (!active || !payload || payload.length === 0) return null;

  const firstPayload = payload[0]?.payload || {};
  const fullTimestamp = firstPayload.timestamp || label;
  const isFuture = firstPayload.is_future;

  return (
    <div style={{
      background: '#FFFFFF',
      border: '1px solid #DCE5EB',
      borderRadius: '8px',
      padding: '10px 12px',
      color: '#172B40',
      fontSize: '0.8rem',
      boxShadow: '0 4px 12px rgba(23, 43, 64, 0.08)',
      minWidth: '185px',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '10px',
        paddingBottom: '6px',
        marginBottom: '6px',
        borderBottom: '1px solid #EEF3F7',
      }}>
        <span className="mono" style={{ fontWeight: 600, fontSize: '0.76rem', color: '#172B40' }}>
          {typeof fullTimestamp === 'string' && fullTimestamp.length > 16 ? fullTimestamp.slice(0, 16) : fullTimestamp}
        </span>
        {isFuture !== undefined && (
          <span style={{
            fontSize: '0.68rem',
            fontWeight: 600,
            padding: '1px 6px',
            borderRadius: '4px',
            background: isFuture ? 'rgba(22, 140, 137, 0.1)' : 'rgba(36, 99, 166, 0.1)',
            color: isFuture ? CHART_COLORS.secondary : CHART_COLORS.primary,
          }}>
            {isFuture ? 'Predicted' : 'Measured'}
          </span>
        )}
      </div>

      {payload.map((entry, idx) => {
        if (entry.value === null || entry.value === undefined) return null;
        const unit = unitMap[entry.dataKey] ?? '';
        const formatted = Array.isArray(entry.value)
          ? `${Number(entry.value[0]).toFixed(1)} – ${Number(entry.value[1]).toFixed(1)} ${unit}`.trim()
          : `${Number(entry.value).toFixed(entry.dataKey === 'steps' ? 0 : 1)} ${unit}`.trim();

        return (
          <div key={idx} style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            marginTop: '3px',
            fontVariantNumeric: 'tabular-nums',
          }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748B', fontWeight: 500 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: entry.color || CHART_COLORS.reference }} />
              {entry.name}
            </span>
            <span className="mono" style={{ fontWeight: 600, color: '#172B40' }}>
              {formatted}
            </span>
          </div>
        );
      })}
    </div>
  );
}
