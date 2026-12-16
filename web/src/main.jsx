import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './i18n';
import './styles.css';

class UIErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ScholarFlow] UI error', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const en = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const message = String(this.state.error?.message || this.state.error || '');
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--bg, #f5f8fd)',
          color: 'var(--text, #1f2937)',
        }}
      >
        <div style={{ maxWidth: 560, textAlign: 'center' }}>
          <h1 style={{ fontSize: 18, margin: '0 0 10px' }}>{en ? 'Something went wrong' : '界面遇到错误'}</h1>
          <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--dim, #6b7280)', wordBreak: 'break-word' }}>
            {message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: 8,
              padding: '8px 18px',
              border: 'none',
              borderRadius: 8,
              background: '#2f6feb',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            {en ? 'Reload' : '重新加载'}
          </button>
        </div>
      </div>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <LanguageProvider>
    <UIErrorBoundary>
      <App />
    </UIErrorBoundary>
  </LanguageProvider>,
);
