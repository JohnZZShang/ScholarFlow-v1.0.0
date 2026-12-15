import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import Dashboard from './pages/Dashboard';
import Learn from './pages/Learn';
import Ideate from './pages/Ideate';
import Design from './pages/Design';
import Analyze from './pages/Analyze';
import Write from './pages/Write';
import ModelsPanel from './components/ModelsPanel';
import WorkspacePanel from './components/WorkspacePanel';
import TranslateModal from './components/TranslateModal';
import { useI18n } from './i18n';

const NAV = [
  { id: 'dashboard', index: '00', label: '总览', key: null },
  { id: 'learn', index: '01', label: '课程学习', key: 'sources', unit: '份材料' },
  { id: 'ideate', index: '02', label: '想法点子', key: 'ideas', unit: '个问题' },
  { id: 'design', index: '03', label: '实验设计', key: 'protocols', unit: '份方案' },
  { id: 'analyze', index: '04', label: '数据展示', key: 'runs', unit: '次绘图' },
  { id: 'write', index: '05', label: '论文写作', key: 'drafts', unit: '份草稿' },
];

const ToastContext = createContext(() => {});
export const useNotify = () => useContext(ToastContext);

const THEME_KEY = 'scholarflow.theme';

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return { page: 'dashboard', params: {} };
  const [page, qs] = raw.split('?');
  return { page: page || 'dashboard', params: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5Z" />
    </svg>
  );
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [meta, setMeta] = useState(null);
  const [counts, setCounts] = useState({});
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(readTheme);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const { lang, setLang, t } = useI18n();

  useEffect(() => {
    const openModels = () => setModelsOpen(true);
    const openTranslate = () => setTranslateOpen(true);
    const openWorkspace = () => setWorkspaceOpen(true);
    window.addEventListener('scholarflow:models', openModels);
    window.addEventListener('scholarflow:translate', openTranslate);
    window.addEventListener('scholarflow:workspace', openWorkspace);
    return () => {
      window.removeEventListener('scholarflow:models', openModels);
      window.removeEventListener('scholarflow:translate', openTranslate);
      window.removeEventListener('scholarflow:workspace', openWorkspace);
    };
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    api('/meta').then(setMeta).catch(() => {});
    api('/overview').then((d) => setCounts(d.counts || {})).catch(() => {});
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage disabled */
    }
  }, [theme]);

  // refresh stage counts when navigating between modules
  useEffect(() => {
    api('/overview').then((d) => setCounts(d.counts || {})).catch(() => {});
  }, [route.page, theme]);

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
              <div className="brand-sub">research protocol</div>
            </div>
          </div>

          <nav className="nav" aria-label={t('研究流程')}>
            {NAV.map((item) => {
              const value = item.key ? counts[item.key] || 0 : 0;
              const state = item.key && value > 0 ? 'done' : 'todo';
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${route.page === item.id ? 'active' : ''}`}
                  data-state={state}
                  aria-current={route.page === item.id ? 'page' : undefined}
                  onClick={() => go(item.id)}
                  title={item.key ? `${value} ${t(item.unit)}` : t('研究流程总览')}
                >
                  <span className="nav-node" aria-hidden="true" />
                  <span className="nav-index">{item.index}</span>
                  <span className="nav-label">{t(item.label)}</span>
                  {item.key && value > 0 && <span className="nav-count">{value}</span>}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-foot">
            <button type="button" className="settings-btn" onClick={() => setModelsOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.09A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" />
              </svg>
              {t('模型设置')}
              <span className="settings-state" data-on={meta?.mode === 'llm'} />
            </button>
            <button type="button" className="settings-btn" onClick={() => setWorkspaceOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l1.8 2h8A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z" />
              </svg>
              {t('工作目录')}
            </button>
            <button type="button" className="settings-btn" onClick={() => setTranslateOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M4 5h9M8 3v2M6 5c.6 3.2 2.4 5.4 5 7M11 19l4.2-10 4.2 10M12.6 16h5.2" />
              </svg>
              {t('翻译')}
            </button>
            <div className="theme-switch" role="group" aria-label={t('界面语言')}>
              <button type="button" aria-pressed={lang === 'zh'} onClick={() => setLang('zh')}>中文</button>
              <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            </div>
            <div className="theme-switch" role="group" aria-label={t('明暗外观')}>
              <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
                <SunIcon /> {t('明亮')}
              </button>
              <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
                <MoonIcon /> {t('暗色')}
              </button>
            </div>
            <div className="engine-chip">
              <div className="engine-label">Generation engine</div>
              <div>
                <b>{meta?.mode === 'llm' ? t('大模型') : t('本地规则')}</b>
                <span style={{ margin: '0 5px', opacity: 0.4 }}>/</span>
                {meta?.mode === 'llm' ? meta.model : t('可离线运行')}
              </div>
            </div>
            <div className="dim" style={{ fontSize: 10, letterSpacing: '0.04em' }}>
              {t('数据保存在本机')}
            </div>
          </div>
        </aside>

        <main className="main">
          {meta?.preview && (
            <div className="preview-banner">
              <span>
                {t('在线预览：使用本地规则引擎，数据重启后清空；不保存 API Key，Python 绘图与 PDF/Word/PPT 解析请下载桌面版。')}
              </span>
              <a href="https://github.com/JohnZZShang/ScholarFlow-v1.0.0/releases/latest" target="_blank" rel="noreferrer">
                {t('下载桌面版')}
              </a>
            </div>
          )}
          <div className="main-inner">
            {route.page === 'learn' && <Learn {...pageProps} />}
            {route.page === 'ideate' && <Ideate {...pageProps} />}
            {route.page === 'design' && <Design {...pageProps} />}
            {route.page === 'analyze' && <Analyze {...pageProps} />}
            {route.page === 'write' && <Write {...pageProps} />}
            {route.page === 'dashboard' && <Dashboard {...pageProps} meta={meta} counts={counts} />}
          </div>
        </main>
      </div>
      <TranslateModal open={translateOpen} onClose={() => setTranslateOpen(false)} notify={notify} />
      <WorkspacePanel open={workspaceOpen} onClose={() => setWorkspaceOpen(false)} notify={notify} />
      <ModelsPanel
        open={modelsOpen}
        onClose={() => setModelsOpen(false)}
        notify={notify}
        onSaved={() => {
          api('/meta').then(setMeta).catch(() => {});
          api('/overview').then((d) => setCounts(d.counts || {})).catch(() => {});
          window.dispatchEvent(new Event('scholarflow:models-updated'));
        }}
      />
      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </ToastContext.Provider>
  );
}
