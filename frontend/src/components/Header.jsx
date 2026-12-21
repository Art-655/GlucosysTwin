import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function Header() {
  return (
    <div style={{ marginBottom: '24px' }}>
      <div className="glass-panel" style={{ padding: '22px 28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <img
                src="/favicon.svg"
                alt="Glucosys Twin"
                width={26}
                height={26}
                style={{ borderRadius: '6px' }}
              />
              <h1 className="title-gradient" style={{ fontSize: '1.5rem', margin: 0, letterSpacing: '-0.02em' }}>
                Glucosys Twin
              </h1>
              <span style={{
                background: 'rgba(22, 140, 137, 0.1)',
                border: '1px solid rgba(22, 140, 137, 0.25)',
                color: 'var(--accent-primary)',
                padding: '2px 9px',
                borderRadius: '6px',
                fontSize: '0.72rem',
                fontWeight: 600
              }}>
                Research Prototype
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 600, letterSpacing: '0.06em', marginTop: '4px' }}>
              GLUCOSE INTELLIGENCE PLATFORM
            </p>
          </div>
        </div>
      </div>

      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-card)',
        borderLeft: '4px solid #E6A23C',
        borderRadius: '8px',
        padding: '11px 16px',
        color: 'var(--text-main)',
        fontSize: '0.84rem',
        marginTop: '14px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px'
      }}>
        <AlertTriangle size={18} style={{ color: '#E6A23C', flexShrink: 0 }} />
        <div>
          <strong>RESEARCH PROOF-OF-CONCEPT:</strong> Glucosys Twin uses synthetic patient &amp; wearable sensor telemetry for demonstration. This platform is not intended for clinical diagnosis, treatment, or direct medical decision-making.
        </div>
      </div>
    </div>
  );
}
