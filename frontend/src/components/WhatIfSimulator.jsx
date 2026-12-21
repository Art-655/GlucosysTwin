import React, { useState, useEffect } from 'react';
import { FlaskConical, Zap, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function WhatIfSimulator({ currentVitals, onRunSimulation, presetModifications, apiBase }) {
  const [glucose, setGlucose] = useState(currentVitals.glucose || 120);
  const [carbs, setCarbs] = useState(currentVitals.meal_carbs || 0);
  const [sleep, setSleep] = useState(currentVitals.sleep_hours || 7);
  const [steps, setSteps] = useState(currentVitals.steps || 100);
  const [hr, setHr] = useState(currentVitals.heart_rate || 72);
  const [hrv, setHrv] = useState(currentVitals.hrv || 45);

  const [simResult, setSimResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [appliedPresetNotice, setAppliedPresetNotice] = useState(false);
  const [nlText, setNlText] = useState('');
  const [nlNote, setNlNote] = useState('');

  useEffect(() => {
    if (presetModifications && Object.keys(presetModifications).length > 0) {
      if (presetModifications.glucose !== undefined) setGlucose(presetModifications.glucose);
      if (presetModifications.meal_carbs !== undefined) setCarbs(presetModifications.meal_carbs);
      if (presetModifications.sleep_hours !== undefined) setSleep(presetModifications.sleep_hours);
      if (presetModifications.steps !== undefined) setSteps(presetModifications.steps);
      if (presetModifications.heart_rate !== undefined) setHr(presetModifications.heart_rate);
      if (presetModifications.hrv !== undefined) setHrv(presetModifications.hrv);
      setAppliedPresetNotice(true);

      const runPresetSim = async () => {
        setLoading(true);
        try {
          const res = await onRunSimulation({
            glucose: presetModifications.glucose !== undefined ? presetModifications.glucose : parseFloat(glucose),
            meal_carbs: presetModifications.meal_carbs !== undefined ? presetModifications.meal_carbs : parseFloat(carbs),
            sleep_hours: presetModifications.sleep_hours !== undefined ? presetModifications.sleep_hours : parseFloat(sleep),
            steps: presetModifications.steps !== undefined ? presetModifications.steps : parseInt(steps),
            heart_rate: presetModifications.heart_rate !== undefined ? presetModifications.heart_rate : parseFloat(hr),
            hrv: presetModifications.hrv !== undefined ? presetModifications.hrv : parseFloat(hrv)
          });
          setSimResult(res);
        } catch (err) {
          console.error('Error auto-running preset simulation:', err);
        } finally {
          setLoading(false);
        }
      };
      runPresetSim();
    }
  }, [presetModifications]);

  const handleSimulate = async () => {
    setLoading(true);
    const modifications = {
      glucose: parseFloat(glucose),
      meal_carbs: parseFloat(carbs),
      sleep_hours: parseFloat(sleep),
      steps: parseInt(steps),
      heart_rate: parseFloat(hr),
      hrv: parseFloat(hrv)
    };

    try {
      const res = await onRunSimulation(modifications);
      setSimResult(res);
    } catch (err) {
      console.error('Simulation error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleParseNaturalLanguage = async (e) => {
    e.preventDefault();
    if (!nlText.trim()) return;
    setLoading(true);
    const base = apiBase || import.meta.env.VITE_API_BASE || 'http://localhost:8000/api';
    try {
      const parseRes = await fetch(`${base}/ai/parse-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: nlText }),
      });
      if (parseRes.ok) {
        const parsed = await parseRes.json();
        const nextCarbs = parsed.modifications?.meal_carbs ?? carbs;
        const nextSteps = parsed.modifications?.steps ?? steps;
        setCarbs(nextCarbs);
        setSteps(nextSteps);
        setNlNote(parsed.assumptions || '');
        const sim = await onRunSimulation({
          glucose: parseFloat(glucose),
          meal_carbs: parseFloat(nextCarbs),
          sleep_hours: parseFloat(sleep),
          steps: parseInt(nextSteps, 10),
          heart_rate: parseFloat(hr),
          hrv: parseFloat(hrv),
        });
        setSimResult(sim);
      }
    } catch (err) {
      console.error('Natural-language parse error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="glass-panel">
        <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <FlaskConical size={18} style={{ color: 'var(--accent-primary)' }} /> What-If Scenario Simulator
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
          Adjust physiological inputs to evaluate counterfactual spike risk before and after lifestyle interventions.
        </p>
        {appliedPresetNotice && (
          <div style={{
            marginTop: '12px',
            background: 'rgba(22, 163, 74, 0.08)',
            border: '1px solid rgba(22, 163, 74, 0.25)',
            color: '#16a34a',
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '0.83rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontWeight: 600
          }}>
            <CheckCircle2 size={15} /> Loaded intervention parameters into simulator.
          </div>
        )}
      </div>

      <div className="glass-panel">
        <form onSubmit={handleParseNaturalLanguage} style={{ marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
            Describe a meal or activity (AI Event Parser)
          </label>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={nlText}
              onChange={(e) => setNlText(e.target.value)}
              placeholder="e.g., 2 rotis with dal and a 15 min brisk walk"
              style={{ flex: 1, minWidth: '220px' }}
            />
            <button type="submit" className="btn-secondary" disabled={loading || !nlText.trim()}>
              Parse &amp; Simulate
            </button>
          </div>
          {nlNote && (
            <div style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', marginTop: '6px', fontWeight: 500 }}>
              {nlNote}
            </div>
          )}
        </form>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px' }}>
          <div>
            <h4 style={{ color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 700, marginBottom: '14px' }}>Glycemic &amp; Diet</h4>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
                <span>Simulated Glucose</span>
                <strong style={{ color: 'var(--accent-primary)' }}>{glucose} mg/dL</strong>
              </div>
              <input type="range" min="60" max="300" step="5" value={glucose} onChange={(e) => setGlucose(e.target.value)} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
                <span>Meal Carbs Intake</span>
                <strong style={{ color: 'var(--accent-primary)' }}>{carbs}g</strong>
              </div>
              <input type="range" min="0" max="150" step="5" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
            </div>
          </div>

          <div>
            <h4 style={{ color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 700, marginBottom: '14px' }}>Activity &amp; Sleep</h4>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
                <span>Physical Steps (15m)</span>
                <strong style={{ color: 'var(--accent-primary)' }}>{steps}</strong>
              </div>
              <input type="range" min="0" max="3500" step="100" value={steps} onChange={(e) => setSteps(e.target.value)} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
                <span>Sleep Last Night</span>
                <strong style={{ color: '#16a34a' }}>{sleep} hrs</strong>
              </div>
              <input type="range" min="3" max="10" step="0.5" value={sleep} onChange={(e) => setSleep(e.target.value)} />
            </div>
          </div>

          <div>
            <h4 style={{ color: 'var(--text-main)', fontSize: '0.88rem', fontWeight: 700, marginBottom: '14px' }}>Autonomic Vitals</h4>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
                <span>Heart Rate</span>
                <strong style={{ color: '#dc2626' }}>{hr} bpm</strong>
              </div>
              <input type="range" min="50" max="150" step="2" value={hr} onChange={(e) => setHr(e.target.value)} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '5px', fontVariantNumeric: 'tabular-nums' }}>
                <span>HRV RMSSD</span>
                <strong style={{ color: 'var(--accent-primary)' }}>{hrv} ms</strong>
              </div>
              <input type="range" min="10" max="100" step="2" value={hrv} onChange={(e) => setHrv(e.target.value)} />
            </div>
          </div>
        </div>

        <button className="btn-primary" onClick={handleSimulate} disabled={loading} style={{ width: '100%', marginTop: '22px', padding: '11px', fontSize: '0.9rem' }}>
          <Zap size={16} /> {loading ? 'Running Simulation...' : 'Run Scenario Simulation'}
        </button>
      </div>

      {simResult && (
        <div className="glass-panel" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
          <h4 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '14px' }}>
            Simulation Results
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
            <div className="metric-box">
              <span className="metric-label">Baseline Risk</span>
              <span className="metric-value">{simResult.current_risk.toFixed(1)}%</span>
              <span className="metric-delta" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-card)', color: 'var(--text-secondary)' }}>{simResult.current_risk_level}</span>
            </div>

            <div className="metric-box">
              <span className="metric-label">Simulated Risk</span>
              <span className="metric-value">{simResult.simulated_risk.toFixed(1)}%</span>
              <span className="metric-delta" style={{ background: 'rgba(37, 99, 235, 0.1)', color: 'var(--accent-primary)' }}>{simResult.simulated_risk_level}</span>
            </div>

            <div className="metric-box">
              <span className="metric-label">Risk Delta</span>
              <span className="metric-value" style={{ color: simResult.risk_delta_percentage_points > 0 ? '#dc2626' : '#16a34a' }}>
                {simResult.risk_delta_percentage_points > 0 ? `+${simResult.risk_delta_percentage_points.toFixed(1)}%` : `${simResult.risk_delta_percentage_points.toFixed(1)}%`}
              </span>
              <span className="metric-delta" style={{
                background: simResult.risk_delta_percentage_points > 0 ? 'rgba(220, 38, 38, 0.1)' : 'rgba(22, 163, 74, 0.1)',
                color: simResult.risk_delta_percentage_points > 0 ? '#dc2626' : '#16a34a'
              }}>
                {simResult.risk_delta_percentage_points > 0 ? 'Increased Risk' : 'Reduced Risk'}
              </span>
            </div>
          </div>

          <div style={{
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '8px',
            padding: '10px 14px',
            marginTop: '14px',
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertTriangle size={15} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} /> <span><strong>Disclaimer:</strong> {simResult.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}
