import React, { useState } from 'react';

export function Panel({ title, subtitle, extra, children, className = '', ...rest }) {
  return (
    <section className={`panel ${className}`} {...rest}>
      {(title || extra) && (
        <div className="panel-head">
          <div>
            <h2 className="panel-title">{title}</h2>
            {subtitle && <div className="panel-sub" style={{ margin: '4px 0 0' }}>{subtitle}</div>}
          </div>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}

export function Btn({ children, variant = 'default', size, loading, className = '', ...rest }) {
  const cls = ['btn', variant !== 'default' ? `btn-${variant}` : '', size === 'sm' ? 'btn-sm' : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <button type="button" className={cls} disabled={loading || rest.disabled} {...rest}>
      {loading ? <span className="spin" /> : null}
      {children}
    </button>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`tab ${value === tab.id ? 'active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Pill({ children, tone = '' }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function Empty({ title, desc, action }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {desc && <p className="empty-desc">{desc}</p>}
      {action}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <div className="field">
      {label && <label>{label}</label>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function CopyBtn({ text, label = '复制', size = 'sm' }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text || '');
      setDone(true);
      setTimeout(() => setDone(false), 1400);
    } catch {
      setDone(false);
    }
  };
  return (
    <Btn size={size} variant="ghost" onClick={copy}>
      {done ? '已复制' : label}
    </Btn>
  );
}

export function Stat({ label, value, suffix, tone }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={tone ? { color: tone } : undefined}>
        {value}
        {suffix ? <small>{suffix}</small> : null}
      </div>
    </div>
  );
}

export function ScoreBar({ label, value }) {
  return (
    <div className="score-row">
      <span className="score-label">{label}</span>
      <span className="score-track">
        <span className="score-fill" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </span>
      <span className="score-num">{Math.round(value)}</span>
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(3,7,14,0.72)', zIndex: 80,
        display: 'grid', placeItems: 'center', padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="panel"
        style={{ width: 'min(760px, 100%)', maxHeight: '86vh', overflow: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between" style={{ marginBottom: 14 }}>
          <h2 className="panel-title">{title}</h2>
          <Btn size="sm" variant="ghost" onClick={onClose}>关闭</Btn>
        </div>
        {children}
        {footer && <div className="row mt-16">{footer}</div>}
      </div>
    </div>
  );
}

export function Loading({ text = '生成中…' }) {
  return (
    <div className="row" style={{ padding: '26px 0', justifyContent: 'center', color: 'var(--dim)' }}>
      <span className="spin" /> {text}
    </div>
  );
}
