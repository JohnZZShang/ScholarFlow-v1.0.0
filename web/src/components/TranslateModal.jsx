import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Btn, Modal, Field, Pill, Loading, CopyBtn } from './UI';
import { useI18n } from '../i18n';

const DIRECTIONS = [
  { id: 'auto', zh: '自动检测', en: 'Auto' },
  { id: 'zh2en', zh: '中→英', en: 'ZH → EN' },
  { id: 'en2zh', zh: '英→中', en: 'EN → ZH' },
];

export default function TranslateModal({ open, onClose, notify }) {
  const { t } = useI18n();
  const [status, setStatus] = useState(null);
  const [glossary, setGlossary] = useState([]);
  const [text, setText] = useState('');
  const [direction, setDirection] = useState('auto');
  const [engine, setEngine] = useState('offline');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [needModel, setNeedModel] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);
  const [term, setTerm] = useState({ source: '', target: '' });

  const loadMeta = async () => {
    try {
      const [s, g] = await Promise.all([api('/translate/status'), api('/translate/glossary')]);
      setStatus(s);
      setGlossary(g.terms || []);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  useEffect(() => {
    if (!open) return;
    setResult(null);
    setError('');
    setNeedModel(false);
    setEngine('offline');
    loadMeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = async () => {
    if (!text.trim()) {
      setError(t('请先输入要翻译的文本'));
      return;
    }
    setBusy(true);
    setError('');
    setNeedModel(false);
    try {
      const data = await api('/translate', { method: 'POST', body: { text, direction, engine } });
      setResult(data);
      setStatus((prev) => (prev ? { ...prev, glossary } : prev));
    } catch (e) {
      setError(e.message);
      setNeedModel(e.message.includes('模型'));
    } finally {
      setBusy(false);
    }
  };

  const saveTerm = async (autoRetry = false) => {
    if (!term.source.trim() || !term.target.trim()) return notify(t('请填写源词与译词'), 'error');
    try {
      const data = await api('/translate/glossary', {
        method: 'POST',
        body: { source: term.source.trim(), target: term.target.trim(), sourceLang: direction === 'en2zh' ? 'en' : 'zh' },
      });
      setGlossary(data.terms || []);
      setTerm({ source: '', target: '' });
      notify(t('已保存术语'));
      if (autoRetry && text.trim()) run();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const removeTerm = async (id) => {
    try {
      await api(`/translate/glossary/${id}`, { method: 'DELETE' });
      setGlossary((prev) => prev.filter((x) => x.id !== id));
      notify(t('已删除'));
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const pickUnmatched = (word) => {
    setTerm({ source: word, target: '' });
    setShowGlossary(true);
  };

  return (
    <Modal
      open={open}
      title={t('翻译工具')}
      onClose={onClose}
      footer={
        <>
          <span className="dim small">
            {t('离线引擎按术语与句式逐句转换，适合快速理解与术语对照；长句请人工校对。')}
          </span>
          <Btn variant="ghost" onClick={onClose}>{t('关闭')}</Btn>
        </>
      }
    >
      <div className="row" style={{ marginBottom: 12 }}>
        {DIRECTIONS.map((d) => (
          <button key={d.id} type="button" className={`pill ${direction === d.id ? 'accent' : ''}`}
            style={{ cursor: 'pointer', padding: '5px 11px' }} onClick={() => setDirection(d.id)}>
            {t(d.zh)}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <button type="button" className={`pill ${engine === 'offline' ? 'teal' : ''}`}
          style={{ cursor: 'pointer', padding: '5px 11px' }} onClick={() => setEngine('offline')}>
          {t('离线词典')}
        </button>
        <button type="button" className={`pill ${engine === 'llm' ? 'accent' : ''}`}
          style={{ cursor: 'pointer', padding: '5px 11px', opacity: status?.llm?.available ? 1 : 0.5 }}
          onClick={() => setEngine('llm')} title={status?.llm?.available ? '' : t('需要先配置模型')}>
          {t('大模型（非离线）')}
        </button>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div>
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="small muted">{t('原文')}</span>
            <div className="row">
              <span className="dim small">{text.replace(/\s/g, '').length} {t('字')}</span>
              <Btn size="sm" variant="ghost" onClick={() => { setText(''); setResult(null); setError(''); }}>{t('清空')}</Btn>
            </div>
          </div>
          <textarea rows={11} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={t('粘贴或输入要翻译的段落（上限 8000 字）')} />
          <div className="row mt-8">
            <Btn variant="primary" loading={busy} onClick={run}>{t('翻译')}</Btn>
            {status && (
              <span className="dim small">
                {engine === 'offline'
                  ? `${status.terms} ${t('术语')} · ${status.patterns} ${t('句式')}`
                  : status.llm?.available
                    ? status.llm.model
                    : t('需要先配置模型')}
              </span>
            )}
          </div>
        </div>

        <div>
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="small muted">{t('译文')}</span>
            {result && <CopyBtn text={result.translated} label={t('复制译文')} />}
          </div>

          {busy && <Loading text={t('翻译中…')} />}

          {!busy && error && (
            <div className="panel tight" style={{ borderColor: 'color-mix(in srgb, var(--danger) 35%, transparent)', background: 'color-mix(in srgb, var(--danger) 6%, transparent)' }}>
              <div className="small" style={{ color: 'var(--danger)', lineHeight: 1.7 }}>{error}</div>
              {needModel && (
                <Btn size="sm" className="mt-8" onClick={() => window.dispatchEvent(new Event('scholarflow:models'))}>
                  {t('打开模型设置')}
                </Btn>
              )}
            </div>
          )}

          {!busy && !error && !result && (
            <div className="empty" style={{ padding: '24px 12px' }}>
              <div className="empty-title">{t('还没有译文')}</div>
              <p className="empty-desc">{t('输入一段中文或英文，离线引擎会按术语表逐句转换，并告诉你哪些词没有覆盖。')}</p>
            </div>
          )}

          {!busy && result && (
            <div>
              <div className="row" style={{ marginBottom: 8 }}>
                <Pill tone="accent">{result.direction === 'zh2en' ? 'ZH → EN' : 'EN → ZH'}</Pill>
                <Pill>{result.engine === 'llm' ? t('大模型') : t('离线词典')}</Pill>
                {result.coverage != null && <Pill tone={result.coverage >= 60 ? 'green' : 'amber'}>{t('覆盖率')} {result.coverage}%</Pill>}
              </div>
              <div className="rewrite-box" style={{ maxHeight: 300 }}>{result.translated}</div>

              {result.unmatched?.length > 0 && (
                <div className="mt-12">
                  <div className="small dim" style={{ marginBottom: 6 }}>{t('未命中术语（点击补充译法）')}</div>
                  <div className="term-chips">
                    {result.unmatched.map((u) => (
                      <button key={u.term} type="button" className="term" style={{ cursor: 'pointer' }}
                        onClick={() => pickUnmatched(u.term)}>
                        {u.term}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <hr className="divider" />

      <div className="row-between">
        <button type="button" className="settings-btn" style={{ width: 'auto' }} onClick={() => setShowGlossary((v) => !v)}>
          {t('个人术语表')} · {glossary.length}
        </button>
        <span className="dim small">{t('术语优先于内置词典，仅保存在本机')}</span>
      </div>

      {showGlossary && (
        <div className="mt-12">
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <Field label={t('术语')} hint={t('中文或英文原词')}>
              <input type="text" value={term.source} onChange={(e) => setTerm({ ...term, source: e.target.value })} />
            </Field>
            <Field label={t('译词')}>
              <input type="text" value={term.target} onChange={(e) => setTerm({ ...term, target: e.target.value })} />
            </Field>
            <Btn size="sm" variant="primary" style={{ marginBottom: 13 }} onClick={() => saveTerm(true)}>{t('保存术语')}</Btn>
          </div>
          {glossary.length ? (
            <div className="list" style={{ maxHeight: 180, overflowY: 'auto' }}>
              {glossary.map((g) => (
                <div key={g.id} className="list-row" style={{ cursor: 'default' }}>
                  <span className="small"><span className="mono">{g.source}</span> → {g.target}</span>
                  <Btn size="sm" variant="ghost" onClick={() => removeTerm(g.id)}>{t('删除')}</Btn>
                </div>
              ))}
            </div>
          ) : (
            <div className="dim small">{t('还没有自定义术语')}</div>
          )}
        </div>
      )}
    </Modal>
  );
}
