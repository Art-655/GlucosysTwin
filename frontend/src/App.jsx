import React, { useState, useEffect, Suspense, lazy } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import TwinDashboard from './components/TwinDashboard';

const TimeSeriesCharts = lazy(() => import('./components/TimeSeriesCharts'));
const PredictionView = lazy(() => import('./components/PredictionView'));
const SHAPExplainer = lazy(() => import('./components/SHAPExplainer'));
const AICopilotPanel = lazy(() => import('./components/AICopilotPanel'));
const WhatIfSimulator = lazy(() => import('./components/WhatIfSimulator'));
const PatientTimeline = lazy(() => import('./components/PatientTimeline'));
const ModelBenchmarks = lazy(() => import('./components/ModelBenchmarks'));

import { Activity, TrendingUp, Target, FlaskConical, Clock, Cpu } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000/api';

export default function App() {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [streamIndex, setStreamIndex] = useState(32);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const [activeTab, setActiveTab] = useState('twin_dashboard');

  const [ehr, setEhr] = useState(null);
  const [wearables, setWearables] = useState([]);
  const [twinData, setTwinData] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [driftStatus, setDriftStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [simulatorPreset, setSimulatorPreset] = useState(null);
  const [theme] = useState('light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // 1. Fetch Patients & Model Benchmarks on mount
  useEffect(() => {
    async function initData() {
      try {
        const [resP, resM, resMan] = await Promise.all([
          fetch(`${API_BASE}/patients`),
          fetch(`${API_BASE}/models/metrics`),
          fetch(`${API_BASE}/models/manifest`)
        ]);

        const patientsList = await resP.json();
        const metricsData = await resM.json();
        const manifestData = resMan.ok ? await resMan.json() : null;

        setPatients(patientsList);
        setMetrics(metricsData);
        setManifest(manifestData);

        if (patientsList.length > 0) {
          setSelectedPatientId(patientsList[0].patient_id);
        }
      } catch (err) {
        console.error('Failed to initialize API data:', err);
      } finally {
        setLoading(false);
      }
    }
    initData();
  }, []);

  useEffect(() => {
    if (activeTab !== 'benchmarks') return;
    const vitals = twinData?.current_state?.current_vitals;
    if (!vitals) return;
    const controller = new AbortController();
    const numericVitals = {};
    for (const key of ['glucose', 'heart_rate', 'hrv', 'steps', 'sleep_hours', 'meal_carbs']) {
      if (typeof vitals[key] === 'number' && !Number.isNaN(vitals[key])) {
        numericVitals[key] = vitals[key];
      }
    }
    fetch(`${API_BASE}/models/drift-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ features: numericVitals }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setDriftStatus(data))
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('Drift check failed:', err);
      });
    return () => controller.abort();
  }, [twinData, activeTab]);

  // 2a. Fetch static EHR only when patient changes
  useEffect(() => {
    if (!selectedPatientId) return;
    const controller = new AbortController();
    fetch(`${API_BASE}/patients/${selectedPatientId}/ehr`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => setEhr(data))
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('Error fetching EHR:', err);
      });
    return () => controller.abort();
  }, [selectedPatientId]);

  // 2b. Fetch wearable stream & twin state when patient or streamIndex changes
  useEffect(() => {
    if (!selectedPatientId) return;
    const controller = new AbortController();

    async function fetchPatientTwin() {
      try {
        const [resWear, resTwin] = await Promise.all([
          fetch(`${API_BASE}/patients/${selectedPatientId}/wearables?stream_index=${streamIndex}`, { signal: controller.signal }),
          fetch(`${API_BASE}/patients/${selectedPatientId}/twin?stream_index=${streamIndex}`, { signal: controller.signal })
        ]);

        const wearData = await resWear.json();
        const twinRes = await resTwin.json();

        setWearables(wearData);
        setTwinData(twinRes);
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error fetching twin data:', err);
        }
      }
    }

    fetchPatientTwin();
    return () => controller.abort();
  }, [selectedPatientId, streamIndex]);

  // 3. Auto-play effect for streaming
  useEffect(() => {
    let interval = null;
    if (isAutoPlay) {
      interval = setInterval(() => {
        setStreamIndex((prev) => prev + 1);
      }, 1500);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isAutoPlay]);

  const handleNextTick = () => {
    setStreamIndex((prev) => prev + 1);
  };

  const handleResetStream = () => {
    setStreamIndex(32);
  };

  const handleRunSimulation = async (modifications) => {
    const res = await fetch(`${API_BASE}/twin/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: selectedPatientId,
        stream_index: streamIndex,
        modifications
      })
    });
    return await res.json();
  };

  const handleSelectIntervention = (modifications) => {
    setSimulatorPreset({ ...modifications });
    setActiveTab('whatif');
  };

  const handleInterventionFeedback = async (recId, accepted) => {
    if (!selectedPatientId) return;
    try {
      const res = await fetch(`${API_BASE}/patients/${selectedPatientId}/recommendations/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rec_id: recId, accepted, stream_index: streamIndex }),
      });
      if (res.ok) {
        const data = await res.json();
        setTwinData((prev) => (prev ? { ...prev, recommendations: data.recommendations } : prev));
      }
    } catch (err) {
      console.error('Feedback error:', err);
    }
  };

  const totalReadings = patients.find((p) => p.patient_id === selectedPatientId)?.total_sensor_readings || 1344;

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', justifyContent: 'center', alignItems: 'center', background: 'var(--bg-app)', color: 'var(--text-main)' }}>
        <span style={{ fontSize: '1rem', fontWeight: 600 }}>Loading Glucosys Twin...</span>
      </div>
    );
  }

  return (
    <div className="app-container">
      <Sidebar
        patients={patients}
        selectedPatientId={selectedPatientId}
        onSelectPatient={(id) => {
          setSelectedPatientId(id);
          setStreamIndex(32);
        }}
        streamIndex={streamIndex}
        totalReadings={totalReadings}
        onNextTick={handleNextTick}
        onResetStream={handleResetStream}
        isAutoPlay={isAutoPlay}
        onToggleAutoPlay={() => setIsAutoPlay(!isAutoPlay)}
        metrics={metrics}
      />

      <div className="main-content">
        <Header patientId={selectedPatientId} />

        {/* Tab Navigation */}
        <div className="tabs-container">
          <button
            className={`tab-button ${activeTab === 'twin_dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('twin_dashboard')}
          >
            <Activity size={16} /> Twin Dashboard
          </button>

          <button
            className={`tab-button ${activeTab === 'timeseries' ? 'active' : ''}`}
            onClick={() => setActiveTab('timeseries')}
          >
            <TrendingUp size={16} /> Time Series Signals
          </button>

          <button
            className={`tab-button ${activeTab === 'prediction_shap' ? 'active' : ''}`}
            onClick={() => setActiveTab('prediction_shap')}
          >
            <Target size={16} /> Spike Prediction & SHAP
          </button>

          <button
            className={`tab-button ${activeTab === 'whatif' ? 'active' : ''}`}
            onClick={() => setActiveTab('whatif')}
          >
            <FlaskConical size={16} /> What-If Simulator
          </button>

          <button
            className={`tab-button ${activeTab === 'timeline' ? 'active' : ''}`}
            onClick={() => setActiveTab('timeline')}
          >
            <Clock size={16} /> Patient Timeline
          </button>

          <button
            className={`tab-button ${activeTab === 'benchmarks' ? 'active' : ''}`}
            onClick={() => setActiveTab('benchmarks')}
          >
            <Cpu size={16} /> Model Benchmarks
          </button>
        </div>

        {/* Tab Contents */}
        <Suspense fallback={<div className="glass-panel" style={{ color: 'var(--text-muted)' }}>Loading view...</div>}>
          {activeTab === 'twin_dashboard' && <TwinDashboard ehr={ehr} twinData={twinData} />}

          {activeTab === 'timeseries' && (
            <TimeSeriesCharts
              wearables={wearables}
              trajectory={twinData?.trajectory}
              presetModifications={simulatorPreset}
            />
          )}

          {activeTab === 'prediction_shap' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <PredictionView
                prediction={twinData?.prediction}
                recommendations={twinData?.recommendations}
                onSelectIntervention={handleSelectIntervention}
                onFeedback={handleInterventionFeedback}
              />
              <AICopilotPanel
                patientId={selectedPatientId}
                streamIndex={streamIndex}
                apiBase={API_BASE}
              />
              <SHAPExplainer explanation={twinData?.explanation} />
            </div>
          )}

          {activeTab === 'whatif' && (
            <WhatIfSimulator
              patientId={selectedPatientId}
              streamIndex={streamIndex}
              currentVitals={twinData?.current_state?.current_vitals || {}}
              onRunSimulation={handleRunSimulation}
              presetModifications={simulatorPreset}
              apiBase={API_BASE}
            />
          )}

          {activeTab === 'timeline' && (
            <PatientTimeline
              wearables={wearables}
              patientId={selectedPatientId}
              streamIndex={streamIndex}
              apiBase={API_BASE}
            />
          )}

          {activeTab === 'benchmarks' && (
            <ModelBenchmarks metrics={metrics} manifest={manifest} driftStatus={driftStatus} />
          )}
        </Suspense>
      </div>
    </div>
  );
}
