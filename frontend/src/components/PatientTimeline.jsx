import React from 'react';
import { Clock, Utensils, AlertCircle, Activity } from 'lucide-react';

export default function PatientTimeline({ wearables }) {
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
  );
}
