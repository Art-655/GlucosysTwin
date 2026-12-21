import React, { useEffect, useState } from 'react';
import { Clock, Utensils, AlertCircle, Activity, Sparkles } from 'lucide-react';

export default function PatientTimeline({ wearables, patientId, streamIndex, apiBase }) {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    if (!patientId || !apiBase) return;
    const controller = new AbortController();
    fetch(`${apiBase}/patients/${patientId}/timeline-summary?stream_index=${streamIndex}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setSummary(data))
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('Timeline summary error:', err);
      });
    return () => controller.abort();
  }, [patientId, streamIndex, apiBase]);

  if (!wearables || wearables.length === 0) {
    return <div className="glass-panel" style={{ color: 'var(--text-muted)' }}>No event history available.</div>;
  }

  const events = [];
  [...wearables].reverse().forEach((w) => {
    const ts = w.timestamp;
    const g = w.glucose;
    const carbs = w.meal_carbs;
    const mtype = w.meal_type;
    const steps = w.steps;

    if (carbs > 0) {
      events.push({
        id: `meal-${ts}`,
        timestamp: ts,
        icon: <Utensils size={15} style={{ color: '#d97706' }} />,
        type: 'Meal Ingestion',
        details: `${carbs.toFixed(0)}g carbs (${mtype})`,
        glucose: `${g.toFixed(1)} mg/dL`,
        severity: 'Moderate',
        color: '#d97706'
      });
    }
    if (g >= 160) {
      events.push({
        id: `high-${ts}`,
        timestamp: ts,
        icon: <AlertCircle size={15} style={{ color: '#dc2626' }} />,
        type: 'Hyperglycemia Alert',
        details: `Glucose elevated to ${g.toFixed(1)} mg/dL`,
        glucose: `${g.toFixed(1)} mg/dL`,
        severity: 'High',
        color: '#dc2626'
      });
    }
    if (steps >= 1000) {
      events.push({
        id: `steps-${ts}`,
        timestamp: ts,
        icon: <Activity size={15} style={{ color: '#16a34a' }} />,
        type: 'Physical Activity',
        details: `${steps} steps recorded`,
        glucose: `${g.toFixed(1)} mg/dL`,
        severity: 'Positive',
        color: '#16a34a'
      });
    }
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {summary && summary.bullets && (
        <div className="glass-panel" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <Sparkles size={17} style={{ color: 'var(--accent-primary)' }} /> AI Longitudinal Pattern Summary
            </h3>
            {summary.metrics?.time_in_range_pct !== undefined && (
              <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 600, background: '#EEF3F7', padding: '3px 9px', borderRadius: '6px', color: '#243F58' }}>
                TIR: {summary.metrics.time_in_range_pct}% · Mean: {summary.metrics.mean_glucose_mgdl} mg/dL
              </span>
            )}
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'flex', flexDirection: 'column', gap: '6px', lineHeight: 1.45 }}>
            {summary.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="glass-panel">
        <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Clock size={18} style={{ color: 'var(--accent-primary)' }} /> Chronological Event Log
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginBottom: '18px' }}>
          Audit trail of meal logs, physical activity bursts, and hyperglycemia alerts.
        </p>

        {events.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No major physiological events recorded in recent history.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {events.slice(0, 15).map((evt) => (
              <div
                key={evt.id}
                style={{
                  background: 'var(--bg-surface-subtle)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ padding: '7px', background: 'var(--bg-card)', borderRadius: '6px', border: '1px solid var(--border-card)' }}>
                    {evt.icon}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-main)' }}>{evt.type}</div>
                    <div style={{ fontSize: '0.81rem', color: 'var(--text-secondary)' }}>{evt.details}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '18px', marginLeft: 'auto', fontSize: '0.81rem', fontVariantNumeric: 'tabular-nums' }}>
                  <div>Glucose: <strong style={{ color: 'var(--text-main)' }}>{evt.glucose}</strong></div>
                  <div style={{ color: evt.color, fontWeight: 600 }}>{evt.severity}</div>
                  <div style={{ color: 'var(--text-muted)' }}>{evt.timestamp.slice(0, 16)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
