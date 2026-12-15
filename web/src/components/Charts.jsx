import React from 'react';
import { useI18n } from '../i18n';

const polar = (cx, cy, radius, angle, value) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [cx + Math.cos(rad) * radius * (value / 100), cy + Math.sin(rad) * radius * (value / 100)];
};

export function Radar({ labels, series, size = 260 }) {
  const { t } = useI18n();
  const cx = size / 2;
  const cy = size / 2 + 4;
  const radius = size / 2 - 38;
  const n = labels.length;
  const step = 360 / n;
  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <svg width="100%" viewBox={`-20 0 ${size + 40} ${size + 10}`} role="img" aria-label={t('特征雷达图')}>
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={labels.map((_, i) => polar(cx, cy, radius, i * step, ring * 100).join(',')).join(' ')}
          fill="none"
          stroke="var(--rule)"
          strokeWidth="1"
        />
      ))}
      {labels.map((label, i) => {
        const [x, y] = polar(cx, cy, radius, i * step, 100);
        const [lx, ly] = polar(cx, cy, radius + 20, i * step, 100);
        return (
          <g key={label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--rule)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              fill="var(--dim)"
              fontSize="10"
              textAnchor={Math.abs(lx - cx) < 6 ? 'middle' : lx > cx ? 'start' : 'end'}
              dominantBaseline="middle"
            >
              {label}
            </text>
          </g>
        );
      })}
      {series.map((s) => {
        const points = s.values.map((v, i) => polar(cx, cy, radius, i * step, v).join(',')).join(' ');
        return (
          <g key={s.name}>
            <polygon points={points} fill={s.color} fillOpacity="0.14" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
            {s.values.map((v, i) => {
              const [x, y] = polar(cx, cy, radius, i * step, v);
              return <circle key={i} cx={x} cy={y} r="2.6" fill={s.color} />;
            })}
          </g>
        );
      })}
      <g transform={`translate(${cx - 62}, ${size + 2})`}>
        {series.map((s, i) => (
          <g key={s.name} transform={`translate(${i * 78}, 0)`}>
            <rect width="8" height="8" rx="2" y="-6" fill={s.color} />
            <text x="13" y="2" fontSize="10" fill="var(--dim)">{s.name}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export function Gauge({ value = 0, label = '', size = 108 }) {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(100, value)) / 100);
  return (
    <div className="gauge">
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--sheet-3)" strokeWidth="7" />
        <circle
          cx="50" cy="50" r={radius} fill="none" stroke="url(#gaugeGrad)" strokeWidth="7"
          strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset}
          transform="rotate(-90 50 50)"
        />
        <defs>
          <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--blueprint)" />
            <stop offset="100%" stopColor="var(--signal)" />
          </linearGradient>
        </defs>
        <text x="50" y="54" textAnchor="middle" fontSize="18" fill="var(--ink)" fontFamily="var(--font-mono)">
          {Math.round(value)}
        </text>
      </svg>
      <div>
        <div className="stat-label">{label}</div>
        <div className="small dim">理解覆盖度</div>
      </div>
    </div>
  );
}

export function Bars({ data, height = 120, unit = '' }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height, paddingTop: 8 }}>
      {data.map((d) => (
        <div key={d.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <div style={{ fontSize: 10, color: 'var(--dim)', fontFamily: 'var(--font-mono)' }}>{d.value}{unit}</div>
          <div
            style={{
              width: '100%', maxWidth: 32, height: Math.max(4, (d.value / max) * (height - 42)),
              borderRadius: '4px 4px 1px 1px',
              background: 'var(--blueprint)', opacity: 0.82,
            }}
            title={`${d.label}: ${d.value}${unit}`}
          />
          <div style={{ fontSize: 10, color: 'var(--dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', fontFamily: 'var(--font-mono)' }}>
            {d.label}
          </div>
        </div>
      ))}
    </div>
  );
}
