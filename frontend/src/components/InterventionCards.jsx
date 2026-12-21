import React from 'react';
import { ArrowRight, ShieldCheck, Clock, Zap, CheckCircle2, ThumbsUp, ThumbsDown } from 'lucide-react';

export default function InterventionCards({ recommendations, onSelectIntervention, onFeedback }) {
  if (!recommendations || recommendations.length === 0) return null;

  const isMaintenanceOnly =
    recommendations.length === 1 && recommendations[0].id === 'rec_safe_maintenance';

  if (isMaintenanceOnly) {
    const rec = recommendations[0];
    return (
      <div
        className="glass-panel"
        style={{
          borderLeft: '4px solid #16a34a',
          background: 'rgba(22, 163, 74, 0.06)',
          marginTop: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
          <ShieldCheck size={19} style={{ color: '#16a34a' }} />
          <h4 style={{ margin: 0, color: 'var(--text-main)', fontSize: '1rem', fontWeight: 700 }}>
            {rec.title}
          </h4>
          <span
            style={{
              background: 'rgba(22, 163, 74, 0.14)',
              color: '#16a34a',
              padding: '2px 8px',
              borderRadius: '5px',
              fontSize: '0.72rem',
              fontWeight: 700
            }}
          >
            SAFE RANGE
          </span>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
          {rec.clinical_rationale}
        </p>
      </div>
    );
  }

  return (
    <div style={{ marginTop: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
          Counterfactual Micro-Interventions
        </h3>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Target: Reduce spike risk below 35%
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
        {recommendations.map((rec, index) => {
          const isSafeAfter = rec.projected_risk < 35;
          const deltaColor = rec.risk_reduction_pp <= -30 ? '#16a34a' : 'var(--accent-primary)';

          return (
            <div
              key={rec.id || index}
              className="glass-panel"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: index === 0 ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-card)',
                background: 'var(--bg-card)'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span
                    style={{
                      background: index === 0 ? 'rgba(37, 99, 235, 0.1)' : 'var(--bg-surface-subtle)',
                      color: index === 0 ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      padding: '2px 8px',
                      borderRadius: '5px',
                      fontSize: '0.73rem',
                      fontWeight: 700
                    }}
                  >
                    Priority {index + 1}
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '0.74rem', fontWeight: 500 }}>
                      <Clock size={12} /> {rec.action_window}
                    </span>
                    <span style={{ background: 'var(--bg-surface-subtle)', color: 'var(--text-secondary)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 600 }}>
                      {rec.difficulty}
                    </span>
                  </div>
                </div>

                <h4 style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '6px' }}>
                  {rec.title}
                </h4>

                <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', lineHeight: 1.45, marginBottom: '12px' }}>
                  {rec.action_summary}
                </p>

                <div
                  style={{
                    background: 'var(--bg-surface-subtle)',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    marginBottom: '12px',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', fontVariantNumeric: 'tabular-nums' }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>Projected Risk Shift:</span>
                    <strong style={{ fontSize: '0.82rem', color: deltaColor }}>
                      {rec.current_risk.toFixed(1)}% <ArrowRight size={12} style={{ display: 'inline', margin: '0 2px' }} /> {rec.projected_risk.toFixed(1)}% ({rec.risk_reduction_pp > 0 ? `+${rec.risk_reduction_pp}` : rec.risk_reduction_pp} pp)
                    </strong>
                  </div>

                  <div style={{ width: '100%', height: '6px', background: 'var(--border-card)', borderRadius: '3px', overflow: 'hidden', position: 'relative' }}>
                    <div
                      style={{
                        width: `${Math.min(100, rec.current_risk)}%`,
                        height: '100%',
                        background: 'rgba(220, 38, 38, 0.35)',
                        position: 'absolute'
                      }}
                    />
                    <div
                      style={{
                        width: `${Math.min(100, rec.projected_risk)}%`,
                        height: '100%',
                        background: isSafeAfter ? '#16a34a' : '#d97706',
                        position: 'absolute',
                        transition: 'width 0.4s ease'
                      }}
                    />
                  </div>
                  {isSafeAfter && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#16a34a', fontSize: '0.72rem', marginTop: '6px', fontWeight: 600 }}>
                      <CheckCircle2 size={12} /> Projected to reach safe range (&lt; 35%)
                    </div>
                  )}
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                  {rec.clinical_rationale}
                </div>
              </div>

              {(onSelectIntervention || onFeedback) && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {onSelectIntervention && (
                    <button
                      className={index === 0 ? 'btn-primary' : 'btn-secondary'}
                      onClick={() => onSelectIntervention(rec.prescribed_modifications)}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.82rem' }}
                    >
                      <Zap size={14} /> Test in Simulator
                    </button>
                  )}
                  {onFeedback && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        title="Accept & prioritize similar"
                        onClick={() => onFeedback(rec.id, true)}
                        style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', color: '#16a34a' }}
                      >
                        <ThumbsUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        title="Skip & deprioritize"
                        onClick={() => onFeedback(rec.id, false)}
                        style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', color: '#64748B' }}
                      >
                        <ThumbsDown size={14} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
