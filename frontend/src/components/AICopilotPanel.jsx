import React, { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';

const QUICK_QUESTIONS = [
  'Why is the spike risk at this level?',
  'Which intervention helps reduce the peak most?',
  'Summarize the current 2-hour trajectory.',
];

export default function AICopilotPanel({ patientId, streamIndex, apiBase }) {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);

  const askQuestion = async (qText) => {
    const q = (qText ?? question).trim();
    if (!q || !patientId) return;
    setQuestion(q);
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_id: patientId, stream_index: streamIndex, question: q }),
      });
      if (res.ok) {
        setResponse(await res.json());
      }
    } catch (err) {
      console.error('AI Copilot error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
        <h3 style={{ fontSize: '1.06rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
          <MessageSquare size={18} style={{ color: 'var(--accent-primary)' }} /> AI Twin Copilot
        </h3>
        <span style={{
          fontSize: '0.72rem',
          fontWeight: 600,
          padding: '2px 8px',
          borderRadius: '5px',
          background: '#EEF3F7',
          color: '#243F58',
          border: '1px solid #DCE5EB',
        }}>
          Grounded in Live Twin State{response?.mode ? ` · ${response.mode === 'gemini' ? 'Gemini' : 'Offline'}` : ''}
        </span>
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '12px' }}>
        Ask questions about this patient&apos;s spike probability, SHAP drivers, and counterfactual interventions.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="btn-secondary"
            onClick={() => askQuestion(q)}
            style={{ fontSize: '0.76rem', padding: '5px 10px' }}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion();
        }}
        style={{ display: 'flex', gap: '8px' }}
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this patient's glucose risk or interventions..."
          style={{ flex: 1 }}
        />
        <button type="submit" className="btn-primary" disabled={loading || !question.trim()}>
          <Send size={14} /> {loading ? 'Analyzing...' : 'Ask'}
        </button>
      </form>

      {response && (
        <div style={{
          marginTop: '14px',
          padding: '12px 14px',
          borderRadius: '8px',
          background: 'var(--bg-surface-subtle)',
          border: '1px solid var(--border-subtle)',
          fontSize: '0.86rem',
          color: 'var(--text-main)',
          lineHeight: 1.5,
        }}>
          <div>{response.answer}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '6px' }}>
            {response.disclaimer}
          </div>
        </div>
      )}
    </div>
  );
}
