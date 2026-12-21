import React from 'react';
import { User, Activity, Utensils } from 'lucide-react';
import PredictionView from './PredictionView';

export default function TwinDashboard({ ehr, twinData }) {
  if (!ehr || !twinData) {
    return <div style={{ color: 'var(--text-muted)' }}>Loading patient state...</div>;
  }

  const { current_state, prediction } = twinData;
  const vitals = current_state?.current_vitals || {};
  const profile = current_state?.profile || ehr;

  const bmi = profile.bmi || 0;
  const bmiStatus = bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
  const hba1c = profile.hba1c || 0;
  const hbaStatus = hba1c < 6.5 ? 'Controlled' : hba1c < 8.0 ? 'Elevated' : 'High Risk';

  const gVal = vitals.glucose || 0;
  const gStatus = gVal < 140 ? 'Normal' : gVal < 180 ? 'Elevated' : 'Hyperglycemic';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* EHR Profile Card */}
      <div className="glass-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <User size={18} style={{ color: 'var(--accent-primary)' }} /> Patient Profile (EHR)
          </h3>
          <span style={{
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-card)',
            color: 'var(--text-secondary)',
            padding: '3px 10px',
            borderRadius: '6px',
            fontSize: '0.78rem',
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums'
          }}>
            ID: {profile.patient_id}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <div className="metric-box">
            <span className="metric-label">Age / Sex</span>
            <span className="metric-value">{profile.age} yrs / {profile.sex}</span>
          </div>

          <div className="metric-box">
            <span className="metric-label">BMI</span>
            <span className="metric-value">{bmi.toFixed(1)} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>kg/m²</span></span>
            <span className="metric-delta" style={{
              background: bmi < 25 ? 'rgba(22, 163, 74, 0.1)' : 'rgba(220, 38, 38, 0.1)',
              color: bmi < 25 ? '#16a34a' : '#dc2626'
            }}>
              {bmiStatus}
            </span>
          </div>

          <div className="metric-box">
            <span className="metric-label">HbA1c Level</span>
            <span className="metric-value">{hba1c.toFixed(1)}%</span>
            <span className="metric-delta" style={{
              background: hba1c < 6.5 ? 'rgba(22, 163, 74, 0.1)' : 'rgba(217, 119, 6, 0.12)',
              color: hba1c < 6.5 ? '#16a34a' : '#d97706'
            }}>
              {hbaStatus}
            </span>
          </div>

          <div className="metric-box">
            <span className="metric-label">Diabetes Status</span>
            <span className="metric-value" style={{ fontSize: '1.2rem' }}>{profile.diabetes_status}</span>
          </div>
        </div>

        <div style={{
          background: 'var(--bg-surface-subtle)',
          border: '1px solid var(--border-subtle)',
          padding: '10px 16px',
          borderRadius: '8px',
          marginTop: '14px',
          fontSize: '0.84rem',
          color: 'var(--text-secondary)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '24px'
        }}>
          <div><strong>Medication:</strong> <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{profile.medication || 'None'}</span></div>
          <div><strong>Duration:</strong> <span>{typeof profile.diabetes_duration_years === 'number' ? profile.diabetes_duration_years.toFixed(1) : profile.diabetes_duration_years} yrs</span></div>
          <div><strong>Hypertension:</strong> <span style={{ color: profile.hypertension === 1 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>{profile.hypertension === 1 ? 'Diagnosed' : 'None'}</span></div>
          <div><strong>Family Risk Score:</strong> <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{typeof profile.family_risk_score === 'number' ? profile.family_risk_score.toFixed(2) : profile.family_risk_score} / 1.0</span></div>
        </div>
      </div>

      {/* Vitals Telemetry Monitor */}
      <div className="glass-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Activity size={18} style={{ color: 'var(--accent-primary)' }} /> Current Vitals &amp; Telemetry
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Timestamp: <code style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{vitals.timestamp}</code>
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
          <div className="metric-box">
            <span className="metric-label">CGM Glucose</span>
            <span className="metric-value">{gVal.toFixed(1)} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>mg/dL</span></span>
            <span className="metric-delta" style={{
              background: gVal < 140 ? 'rgba(22, 163, 74, 0.1)' : 'rgba(220, 38, 38, 0.1)',
              color: gVal < 140 ? '#16a34a' : '#dc2626'
            }}>
              {gStatus}
            </span>
          </div>

          <div className="metric-box">
            <span className="metric-label">Heart Rate</span>
            <span className="metric-value">{vitals.heart_rate?.toFixed(0)} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>bpm</span></span>
          </div>

          <div className="metric-box">
            <span className="metric-label">HRV (RMSSD)</span>
            <span className="metric-value">{vitals.hrv?.toFixed(1)} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>ms</span></span>
          </div>

          <div className="metric-box">
            <span className="metric-label">Steps (15m)</span>
            <span className="metric-value">{vitals.steps}</span>
            <span className="metric-delta" style={{ background: 'rgba(13, 148, 136, 0.1)', color: 'var(--accent-secondary)' }}>
              {vitals.activity_level}
            </span>
          </div>

          <div className="metric-box">
            <span className="metric-label">Sleep Duration</span>
            <span className="metric-value">{vitals.sleep_hours?.toFixed(1)} <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>hrs</span></span>
          </div>
        </div>

        {vitals.meal_carbs > 0 && (
          <div style={{
            background: 'rgba(217, 119, 6, 0.08)',
            border: '1px solid rgba(217, 119, 6, 0.25)',
            borderRadius: '8px',
            padding: '10px 16px',
            marginTop: '14px',
            color: '#b45309',
            fontSize: '0.85rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
              <Utensils size={16} /> Recent Meal: {vitals.meal_carbs.toFixed(0)}g Carbs ({vitals.meal_type})
            </div>
            <span style={{ fontSize: '0.74rem', background: 'rgba(217, 119, 6, 0.14)', padding: '3px 8px', borderRadius: '5px', fontWeight: 600 }}>
              Postprandial Absorption
            </span>
          </div>
        )}
      </div>

      <PredictionView prediction={prediction} />
    </div>
  );
}
