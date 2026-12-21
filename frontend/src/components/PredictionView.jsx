import React from 'react';
import { Target, Clock } from 'lucide-react';
import InterventionCards from './InterventionCards';

export default function PredictionView({ prediction, recommendations, onSelectIntervention, onFeedback }) {
  if (!prediction) return null;

  const riskPct = prediction.risk_percentage || 0;
  const riskLevel = prediction.risk_level || 'LOW';
  const horizon = prediction.prediction_horizon || '2 hours';
  const threshold = prediction.threshold_mgdl || 40;

  const borderC = riskLevel === 'HIGH' ? '#dc2626' : riskLevel === 'MODERATE' ? '#E6A23C' : '#16a34a';
  const bgC = riskLevel === 'HIGH' ? 'rgba(220, 38, 38, 0.08)' : riskLevel === 'MODERATE' ? 'rgba(230, 162, 60, 0.12)' : 'rgba(22, 163, 74, 0.08)';
  const badgeT = riskLevel === 'HIGH' ? 'HIGH RISK FORECAST' : riskLevel === 'MODERATE' ? 'MODERATE RISK FORECAST' : 'LOW RISK FORECAST';

  const msg = riskLevel === 'HIGH'
    ? `Elevated likelihood (${riskPct.toFixed(1)}%) of a glucose excursion (>= ${threshold} mg/dL) over the next ${horizon}.`
    : riskLevel === 'MODERATE'
    ? `Moderate glucose elevation risk (${riskPct.toFixed(1)}%) detected over the next ${horizon}.`
    : `Stable glycemic trajectory predicted (${riskPct.toFixed(1)}% spike probability) for the next ${horizon}.`;

  const recommendation = riskLevel === 'HIGH'
    ? 'Suggested action: Evaluate light post-meal walking or dietary carb moderation in the simulator.'
    : riskLevel === 'MODERATE'
    ? 'Suggested action: Monitor CGM trend lines and limit high-glycemic snacks.'
    : 'Suggested action: Maintain current activity and nutrition routine.';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="glass-panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Target size={18} style={{ color: borderC }} /> 2-Hour Spike Risk Prediction
          </h3>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', alignItems: 'center' }}>
          {/* Risk Probability Card */}
          <div style={{
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-card)',
            borderRadius: '10px',
            padding: '22px',
            textAlign: 'center'
          }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Calibrated Spike Probability
            </span>
            <div style={{ fontSize: '3.2rem', fontWeight: 700, color: borderC, lineHeight: 1.1, margin: '8px 0', fontVariantNumeric: 'tabular-nums' }}>
              {riskPct.toFixed(1)}<span style={{ fontSize: '1.5rem' }}>%</span>
            </div>
            <div style={{
              display: 'inline-block',
              background: bgC,
              border: `1px solid ${borderC}`,
              color: borderC,
              padding: '3px 12px',
              borderRadius: '6px',
              fontSize: '0.76rem',
              fontWeight: 700
            }}>
              {riskLevel} RISK
            </div>

            <div style={{ width: '100%', height: '7px', background: 'var(--border-card)', borderRadius: '4px', marginTop: '16px', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, riskPct)}%`, height: '100%', background: borderC, transition: 'width 0.4s ease' }}></div>
            </div>
          </div>

          {/* Summary Card */}
          <div style={{ background: bgC, borderLeft: `4px solid ${borderC}`, borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: borderC, marginBottom: '6px' }}>
              {badgeT}
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '12px', lineHeight: 1.5 }}>
              {msg}
            </p>
            <div style={{
              fontSize: '0.83rem',
              color: 'var(--text-main)',
              background: 'var(--bg-card)',
              padding: '10px 14px',
              borderRadius: '6px',
              border: '1px solid var(--border-card)'
            }}>
              {recommendation}
            </div>

            <div style={{ display: 'flex', gap: '20px', marginTop: '14px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Target size={13} /> <strong>Target:</strong> Delta Glucose &gt;= {threshold} mg/dL
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Clock size={13} /> <strong>Horizon:</strong> {horizon} (8 x 15m)
              </div>
            </div>
          </div>
        </div>
      </div>

      {recommendations && recommendations.length > 0 && (
        <InterventionCards
          recommendations={recommendations}
          onSelectIntervention={onSelectIntervention}
          onFeedback={onFeedback}
        />
      )}
    </div>
  );
}
