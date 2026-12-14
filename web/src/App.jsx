import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import Dashboard from './pages/Dashboard';
import Learn from './pages/Learn';
import Ideate from './pages/Ideate';
import Design from './pages/Design';
import Analyze from './pages/Analyze';
import Write from './pages/Write';

const NAV = [
  { id: 'dashboard', index: '00', label: '总览' },
  { id: 'learn', index: '01', label: '课程学习' },
  { id: 'ideate', index: '02', label: '想法点子' },
  { id: 'design', index: '03', label: '实验设计' },
  { id: 'analyze', index: '04', label: '数据展示' },
  { id: 'write', index: '05', label: '论文写作' },
];

const ToastContext = createContext(() => {});
export const useNotify = () => useContext(ToastContext);

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return { page: 'dashboard', params: {} };
  const [page, qs] = raw.split('?');
  return { page: page || 'dashboard', params: Object.fromEntries(new URLSearchParams(qs || '')) };
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [meta, setMeta] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    api('/meta').then(setMeta).catch(() => {});
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  const go = useCallback((page, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    window.location.hash = `#${page}${qs ? `?${qs}` : ''}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const pageProps = { go, notify, params: route.params };

  return (
    <ToastContext.Provider value={notify}>
      <div className="shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">SF</div>
            <div>
              <div className="brand-name">ScholarFlow</div>
              <div className="brand-sub">LEARN · RESEARCH · WRITE</div>
            </div>
          </div>
          <nav className="nav">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${route.page === item.id ? 'active' : ''}`}
                onClick={() => go(item.id)}
              >
                <span className="nav-index">{item.index}</span>
                {item.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-foot">
            <div className="engine-chip">
              <div style={{ marginBottom: 4 }}>
                生成引擎：<b>{meta?.mode === 'llm' ? '大模型' : '本地规则'}</b>
              </div>
              <div style={{ lineHeight: 1.6 }}>
                {meta?.mode === 'llm' ? `已连接 ${meta.model}` : '未配置 LLM_API_KEY，使用可复现的规则引擎'}
              </div>
            </div>
            <div className="dim" style={{ fontSize: 10.5, padding: '0 4px' }}>
              数据全部保存在本机 data/app.db
            </div>
          </div>
        </aside>

        <main className="main">
          <div className="main-inner">
            {route.page === 'learn' && <Learn {...pageProps} />}
            {route.page === 'ideate' && <Ideate {...pageProps} />}
            {route.page === 'design' && <Design {...pageProps} />}
            {route.page === 'analyze' && <Analyze {...pageProps} />}
            {route.page === 'write' && <Write {...pageProps} />}
            {route.page === 'dashboard' && <Dashboard {...pageProps} meta={meta} />}
          </div>
        </main>
      </div>
      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </ToastContext.Provider>
  );
}
