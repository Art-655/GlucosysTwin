import React from 'react';
import { Activity, Cpu, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function ModelBenchmarks({ metrics, manifest, driftStatus }) {
  if (!metrics) {
    return <div className="glass-panel" style={{ color: 'var(--text-muted)' }}>Loading Model Benchmark Metrics...</div>;
  }

  const modelNames = Object.keys(metrics);
  const championName = modelNames.find((n) => metrics[n]?.is_champion) || (metrics.XGBoost ? 'XGBoost' : modelNames[0]);
  const championCohorts = metrics[championName]?.cohort_metrics || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="glass-panel">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Cpu size={18} style={{ color: 'var(--accent-primary)' }} /> Machine Learning Model Benchmarks
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '20px' }}>
          Patient-grouped, calibrated evaluation of candidate classifiers vs. the naive trend baseline.
        </p>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-card)', color: 'var(--text-muted)' }}>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>Model Name</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>Precision</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>Recall</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>F1 Score</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>ROC-AUC</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>PR-AUC</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>Brier</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>ECE</th>
                <th style={{ padding: '12px 16px', fontWeight: 700 }}>Threshold</th>
              </tr>
            </thead>
            <tbody>
              {modelNames.map((name) => {
                const m = metrics[name];
                const isBest = m.is_champion !== undefined ? m.is_champion : name === 'XGBoost';
                return (
                  <tr
                    key={name}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                      background: isBest ? 'rgba(37, 99, 235, 0.05)' : 'transparent'
                    }}
                  >
                    <td style={{ padding: '14px 16px', fontWeight: 700, color: isBest ? 'var(--accent-primary)' : 'var(--text-main)' }}>
                      {name} {isBest && (
                        <span style={{
                          fontSize: '0.7rem',
                          background: 'rgba(37, 99, 235, 0.1)',
                          color: 'var(--accent-primary)',
                          padding: '2px 7px',
                          borderRadius: '5px',
                          marginLeft: '8px',
                          fontWeight: 700
                        }}>
                          CHAMPION
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.precision.toFixed(4)}</td>
                    <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.recall.toFixed(4)}</td>
                    <td style={{ padding: '14px 16px', fontWeight: 700, color: 'var(--text-main)' }}>{m.f1_score.toFixed(4)}</td>
                    <td style={{ padding: '14px 16px', fontWeight: 700, color: 'var(--accent-primary)' }}>{m.roc_auc.toFixed(4)}</td>
                    <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.pr_auc.toFixed(4)}</td>
                    <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.brier_score !== undefined ? m.brier_score.toFixed(4) : '—'}</td>
                    <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.ece !== undefined ? m.ece.toFixed(4) : '—'}</td>
                    <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>{m.optimal_threshold !== undefined ? m.optimal_threshold.toFixed(2) : '0.50'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Cohort Performance Breakdown */}
      {championCohorts && Object.keys(championCohorts).length > 0 && (
        <div className="glass-panel">
          <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Activity size={18} style={{ color: 'rgb(166, 77, 121)' }} /> Per-Cohort Generalization ({championName})
          </h4>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginBottom: '16px' }}>
            Test-set performance stratified by clinical diabetes status on unseen patients.
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-card)', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>Cohort</th>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>Samples</th>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>Spike Rate</th>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>Precision</th>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>Recall</th>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>F1 Score</th>
                  <th style={{ padding: '10px 14px', fontWeight: 700 }}>ROC-AUC</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(championCohorts).map(([cohort, c]) => (
                  <tr key={cohort} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: 'var(--text-main)' }}>{cohort}</td>
                    <td style={{ padding: '11px 14px', color: 'var(--text-secondary)' }}>{c.n_samples}</td>
                    <td style={{ padding: '11px 14px', color: 'var(--text-secondary)' }}>{(c.spike_rate * 100).toFixed(1)}%</td>
                    <td style={{ padding: '11px 14px', color: 'var(--text-secondary)' }}>{c.precision.toFixed(4)}</td>
                    <td style={{ padding: '11px 14px', color: 'var(--text-secondary)' }}>{c.recall.toFixed(4)}</td>
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: 'var(--text-main)' }}>{c.f1_score.toFixed(4)}</td>
                    <td style={{ padding: '11px 14px', fontWeight: 700, color: 'rgb(166, 77, 121)' }}>{c.roc_auc !== null ? c.roc_auc.toFixed(4) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Model Manifest & Live Feature Drift Status */}
      {(manifest || driftStatus) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
          {manifest && (
            <div className="glass-panel">
              <h4 style={{ fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <ShieldCheck size={18} style={{ color: '#4eba88' }} /> Model Artifact Manifest
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.84rem' }}>
                <div><span style={{ color: 'var(--text-muted)' }}>Version:</span> <strong>{manifest.model_version}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Split:</span> <strong>{manifest.split_strategy}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Calibration:</span> <strong>{manifest.calibration_method}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Features:</span> <strong>{manifest.n_features}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Git Commit:</span> <code>{manifest.git_commit}</code></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Dataset SHA:</span> <code>{manifest.dataset_sha256?.slice(0, 12)}...</code></div>
              </div>
            </div>
          )}

          {driftStatus && (
            <div className="glass-panel">
              <h4 style={{ fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                {driftStatus.drift_detected
                  ? <AlertTriangle size={18} style={{ color: '#e05368' }} />
                  : <ShieldCheck size={18} style={{ color: '#4eba88' }} />}
                Live Feature Drift Monitor
              </h4>
              <p style={{ fontSize: '0.85rem', color: driftStatus.drift_detected ? '#e05368' : '#4eba88', fontWeight: 700, marginBottom: '8px' }}>
                {driftStatus.drift_detected
                  ? `Drift detected on ${driftStatus.drifted_features.length} vital(s) (|z| >= ${driftStatus.z_threshold})`
                  : `All ${driftStatus.checked_features} monitored vitals within training distribution (|z| < ${driftStatus.z_threshold})`}
              </p>
              {driftStatus.drifted_features?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {driftStatus.drifted_features.map((d) => (
                    <div key={d.feature}>
                      <strong>{d.feature}</strong>: {d.value} (train mean {d.train_mean}, z={d.z_score})
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Confusion Matrices Grid */}
      <div className="glass-panel">
        <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '16px' }}>
          Confusion Matrices
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
          {modelNames.map((name) => {
            const cm = metrics[name].confusion_matrix;
            return (
              <div key={name} style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '16px' }}>
                <h5 style={{ color: 'rgb(166, 77, 121)', fontSize: '0.92rem', fontWeight: 800, marginBottom: '12px' }}>{name}</h5>

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'center' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-muted)' }}>
                      <th></th>
                      <th style={{ padding: '4px' }}>Pred 0</th>
                      <th style={{ padding: '4px' }}>Pred 1</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ fontWeight: 700, color: 'var(--text-muted)', textAlign: 'left', padding: '6px' }}>True 0</td>
                      <td style={{ background: 'rgba(166, 77, 121, 0.2)', padding: '8px', borderRadius: '4px', fontWeight: 700, color: 'var(--text-main)' }}>{cm[0][0]}</td>
                      <td style={{ background: 'rgba(224, 83, 104, 0.15)', padding: '8px', borderRadius: '4px', color: '#e05368', fontWeight: 700 }}>{cm[0][1]}</td>
                    </tr>
                    <tr>
                      <td style={{ fontWeight: 700, color: 'var(--text-muted)', textAlign: 'left', padding: '6px' }}>True 1</td>
                      <td style={{ background: 'rgba(224, 83, 104, 0.15)', padding: '8px', borderRadius: '4px', color: '#e05368', fontWeight: 700 }}>{cm[1][0]}</td>
                      <td style={{ background: 'rgba(166, 77, 121, 0.3)', padding: '8px', borderRadius: '4px', fontWeight: 800, color: 'rgb(166, 77, 121)' }}>{cm[1][1]}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
