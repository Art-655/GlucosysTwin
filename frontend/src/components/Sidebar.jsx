import React from 'react';
import { Users, FastForward, RotateCcw, Play, Pause } from 'lucide-react';

export default function Sidebar({
  patients,
  selectedPatientId,
  onSelectPatient,
  streamIndex,
  totalReadings,
  onNextTick,
  onResetStream,
  isAutoPlay,
  onToggleAutoPlay
}) {
  const progressPct = totalReadings > 0 ? Math.min(100, Math.round((streamIndex / totalReadings) * 100)) : 0;

  return (
    <div className="sidebar">
      {/* Brand Header */}
      <div style={{ paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
          <img
            src="/favicon.svg"
            alt="Glucosys Twin Icon"
            width={34}
            height={34}
            style={{ borderRadius: '8px', flexShrink: 0 }}
          />
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.01em' }}>
              Glucosys Twin
            </h2>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: 0 }}>
              Patient &amp; CGM Telemetry
            </p>
          </div>
        </div>
      </div>

      {/* Patient Selector */}
      <div>
        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          marginBottom: '6px'
        }}>
          <Users size={15} style={{ color: 'var(--accent-primary)' }} /> Patient Profile
        </label>
        <select
          value={selectedPatientId}
          onChange={(e) => onSelectPatient(e.target.value)}
          style={{ width: '100%', fontWeight: 500, cursor: 'pointer' }}
        >
          {patients.map((p) => (
            <option key={p.patient_id} value={p.patient_id}>
              {p.patient_id} ({p.age}y {p.sex}, {p.diabetes_status})
            </option>
          ))}
        </select>
      </div>

      {/* Wearable Streaming Controls */}
      <div style={{
        background: 'var(--bg-surface-subtle)',
        border: '1px solid var(--border-card)',
        borderRadius: '10px',
        padding: '14px'
      }}>
        <h3 style={{
          fontSize: '0.84rem',
          fontWeight: 600,
          color: 'var(--text-main)',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '7px'
        }}>
          <FastForward size={15} style={{ color: 'var(--accent-primary)' }} /> Replay Stream (15m)
        </h3>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
          <button
            className="btn-primary"
            onClick={onToggleAutoPlay}
            style={{ flex: 1, padding: '8px 10px', fontSize: '0.8rem' }}
          >
            {isAutoPlay ? <Pause size={13} /> : <Play size={13} />} {isAutoPlay ? 'Pause' : 'Start'}
          </button>

          <button
            className="btn-secondary"
            onClick={onNextTick}
            style={{
              padding: '8px 12px',
              fontSize: '0.8rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <FastForward size={13} /> +15m Tick
          </button>
        </div>

        <button
          className="btn-secondary"
          onClick={onResetStream}
          style={{ width: '100%', padding: '8px 10px', fontSize: '0.8rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}
        >
          <RotateCcw size={13} /> Reset Window
        </button>

        <div style={{ marginTop: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
            <span>Window Progress</span>
            <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{streamIndex} / {totalReadings}</span>
          </div>
          <div style={{ width: '100%', height: '6px', background: 'var(--border-card)', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{
              width: `${progressPct}%`,
              height: '100%',
              background: 'var(--accent-primary)',
              transition: 'width 0.3s ease'
            }}></div>
          </div>
        </div>
      </div>

      {/* Subtle Research Environment Indicator */}
      <div style={{
        marginTop: 'auto',
        paddingTop: '14px',
        borderTop: '1px solid var(--border-subtle)',
        fontSize: '0.74rem',
        color: 'var(--text-muted)',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px'
      }}>
        <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Research Environment</span>
        <span>Synthetic 15-min CGM Cohort (v1.0)</span>
      </div>
    </div>
  );
}
