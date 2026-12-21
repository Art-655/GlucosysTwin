import React, { useState, useEffect } from 'react';
import { Search, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, CartesianGrid } from 'recharts';
import { CHART_COLORS, AXIS_TICK_STYLE } from './chartTheme';

export default function SHAPExplainer({ explanation }) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 640 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  if (!explanation) return null;

  const topFeatures = explanation.top_features || [];
  const riskIncreasers = topFeatures.filter((item) => item.shap_value > 0).slice(0, 4);
  const riskDecreasers = topFeatures.filter((item) => item.shap_value < 0).slice(0, 4);

  const chartData = [...topFeatures].reverse().map((f) => ({
    name: f.feature_name,
    shap: f.shap_value,
    val: f.feature_value
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="glass-panel">
        <h3 style={{ fontSize: '1.06rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Search size={18} style={{ color: CHART_COLORS.primary }} /> SHAP Feature Contributions
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '14px' }}>
          Local feature attribution showing how each variable shifts predicted 2-hour spike probability.
        </p>

        <div style={{ width: '100%', height: isMobile ? 280 : 320 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={chartData}
              margin={{ top: 8, right: isMobile ? 12 : 24, left: 4, bottom: 0 }}
            >
              <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" stroke={CHART_COLORS.grid} tick={AXIS_TICK_STYLE} tickLine={false} />
              <YAxis
                type="category"
                dataKey="name"
                stroke={CHART_COLORS.grid}
                tick={{ ...AXIS_TICK_STYLE, fill: '#172B40', fontSize: isMobile ? 10 : 11 }}
                width={isMobile ? 96 : 145}
                tickFormatter={(val) => (isMobile && String(val).length > 14 ? `${String(val).slice(0, 13)}…` : val)}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: '#FFFFFF',
                  border: '1px solid #DCE5EB',
                  borderRadius: '8px',
                  color: '#172B40',
                  fontSize: '0.8rem',
                  boxShadow: '0 4px 12px rgba(23, 43, 64, 0.08)',
                }}
                formatter={(val) => [Number(val).toFixed(4), 'SHAP Value']}
              />
              <Bar dataKey="shap" radius={[0, 3, 3, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.shap > 0 ? CHART_COLORS.critical : CHART_COLORS.secondary} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
        <div className="glass-panel" style={{ borderLeft: `4px solid ${CHART_COLORS.critical}` }}>
          <h4 style={{ color: CHART_COLORS.critical, fontSize: '0.92rem', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ArrowUpRight size={16} /> Factors Increasing Risk
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontVariantNumeric: 'tabular-nums' }}>
            {riskIncreasers.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                <span><strong>{item.feature_name}</strong> ({typeof item.feature_value === 'number' ? item.feature_value.toFixed(1) : item.feature_value})</span>
                <span className="mono" style={{ color: CHART_COLORS.critical, fontWeight: 600 }}>+{typeof item.shap_value === 'number' ? item.shap_value.toFixed(3) : item.shap_value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel" style={{ borderLeft: `4px solid ${CHART_COLORS.secondary}` }}>
          <h4 style={{ color: CHART_COLORS.secondary, fontSize: '0.92rem', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ArrowDownRight size={16} /> Factors Decreasing Risk
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontVariantNumeric: 'tabular-nums' }}>
            {riskDecreasers.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                <span><strong>{item.feature_name}</strong> ({typeof item.feature_value === 'number' ? item.feature_value.toFixed(1) : item.feature_value})</span>
                <span className="mono" style={{ color: CHART_COLORS.secondary, fontWeight: 600 }}>{typeof item.shap_value === 'number' ? item.shap_value.toFixed(3) : item.shap_value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
