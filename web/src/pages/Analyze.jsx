import React, { useEffect, useState } from 'react';
import { api, fmtDate, readFileAsText } from '../api';
import { Btn, Panel, Pill, Empty, Field, Loading, CopyBtn, Tabs } from '../components/UI';
import { useNotify } from '../App';
import { useI18n } from '../i18n';

export default function Analyze() {
  const notify = useNotify();
  const { t } = useI18n();
  const [datasets, setDatasets] = useState([]);
  const [datasetId, setDatasetId] = useState(null);
  const [info, setInfo] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [suggestion, setSuggestion] = useState(null);
  const [rAvailable, setRAvailable] = useState(true);
  const [templateId, setTemplateId] = useState('bar');
  const [lang, setLang] = useState('python');
  const [code, setCode] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [runs, setRuns] = useState([]);
  const [mode, setMode] = useState('templates');
  const [ai, setAi] = useState(null);
  const [chat, setChat] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [sample, setSample] = useState({ image: null, note: '', reply: '', busy: false });

  const loadDatasets = async (selectId) => {
    const data = await api('/analyze/datasets');
    setDatasets(data.datasets);
    const target = selectId || datasetId || data.datasets[0]?.id || null;
    if (target) setDatasetId(target);
  };

  const loadRuns = () => api('/analyze/runs').then((d) => setRuns(d.runs)).catch(() => {});

  useEffect(() => {
    loadDatasets().catch((e) => notify(e.message, 'error'));
    loadRuns();
    api('/analyze/ai-status').then(setAi).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!datasetId) return;
    let alive = true;
    api(`/analyze/templates?datasetId=${datasetId}`)
      .then((data) => {
        if (!alive) return;
        setTemplates(data.templates);
        setSuggestion(data.suggestion);
        setInfo(data.info);
        setRAvailable(data.rAvailable);
        const picked = data.templates.find((tpl) => tpl.id === templateId) || data.templates[0];
        if (picked) {
          setTemplateId(picked.id);
          setCode(lang === 'r' ? picked.rCode || '' : picked.code);
        }
      })
      .catch((e) => notify(e.message, 'error'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId, lang]);

  useEffect(() => {
    if (!datasetId) return;
    api(`/analyze/datasets/${datasetId}`)
      .then((d) => setInfo((prev) => ({ ...prev, preview: d.preview, numeric: d.numeric, categorical: d.categorical })))
      .catch(() => {});
  }, [datasetId]);

  const applyTemplate = (tpl) => {
    setTemplateId(tpl.id);
    if (lang === 'r') {
      if (!tpl.rCode) return notify(t('该模板暂无 R 版本，请改用 Python 或自行改写'), 'error');
      setCode(tpl.rCode);
    } else {
      setCode(tpl.code);
    }
  };

  const uploadCsv = async (file) => {
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const data = await api('/analyze/datasets', { method: 'POST', body: { name: file.name.replace(/\.csv$/i, ''), csv: text } });
      notify(t('数据集已导入'));
      await loadDatasets(data.dataset.id);
      setDatasetId(data.dataset.id);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const removeDataset = async (id) => {
    try {
      await api(`/analyze/datasets/${id}`, { method: 'DELETE' });
      notify(t('已删除数据集'));
      if (datasetId === id) setDatasetId(null);
      loadDatasets();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const openModelSettings = () => window.dispatchEvent(new Event('scholarflow:models'));

  const sendChat = async (preset) => {
    const text = String(preset || chatInput || '').trim();
    if (!text) return notify(t('先描述你想要的图或修改'), 'error');
    if (!ai?.available) {
      notify(t('绘图助手需要先在「模型设置」中为「数据绘图」选择模型'), 'error');
      return;
    }
    const messages = [...chat, { role: 'user', content: text }];
    setChat(messages);
    setChatInput('');
    setChatBusy(true);
    try {
      const data = await api('/analyze/chat', { method: 'POST', body: { messages, code, datasetId } });
      setChat([...messages, { role: 'assistant', content: data.reply || t('已更新代码') }]);
      if (data.code) {
        setCode(data.code);
        notify(t('已把新代码写入编辑器，运行看看'));
      }
    } catch (e) {
      setChat([...messages, { role: 'assistant', content: e.message }]);
      notify(e.message, 'error');
    } finally {
      setChatBusy(false);
    }
  };

  const askFix = () => {
    setMode('chat');
    sendChat(`${t('运行报错，请修复代码：')}\n${String(result?.stderr || '').slice(0, 1200)}`);
  };

  const readSample = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1280;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          resolve(dataUrl.slice(dataUrl.indexOf(',') + 1));
        };
        img.onerror = reject;
        img.src = String(reader.result || '');
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const replicate = async () => {
    if (!sample.image) return notify(t('请先上传样例图'), 'error');
    if (!ai?.available) {
      notify(t('样例复刻需要先在「模型设置」中为「数据绘图」选择模型'), 'error');
      return;
    }
    setSample((prev) => ({ ...prev, busy: true, reply: '' }));
    try {
      const data = await api('/analyze/replicate', {
        method: 'POST',
        body: { imageBase64: sample.image, note: sample.note, datasetId },
      });
      setSample((prev) => ({ ...prev, busy: false, reply: data.reply || '' }));
      if (data.code) {
        setCode(data.code);
        setMode('templates');
        notify(t('已按样例生成代码，运行看看'));
      }
    } catch (e) {
      setSample((prev) => ({ ...prev, busy: false, reply: e.message }));
      notify(e.message, 'error');
    }
  };

  const runCode = async () => {
    if (!code.trim()) return notify(t('代码为空'), 'error');
    try {
      setRunning(true);
      setResult(null);
      const data = await api('/analyze/run', { method: 'POST', body: { lang, code, datasetId } });
      setResult(data.run);
      loadRuns();
      if (data.run.ok) notify(data.run.image ? t('出图成功') : t('运行成功，但没有生成图像'));
      else notify(t('运行出错，查看下方日志'), 'error');
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">STAGE 04 / 05 · VISUALIZE</div>
          <h1 className="page-title">{t('数据展示 · 出版级图表的代码工作台')}</h1>
          <p className="page-desc">
            {t('上传 CSV，选择图表模板，直接在本机执行 Python（matplotlib / seaborn）出图；R 代码可一键复制到 RStudio。所有图都基于真实数据，而不是示意图。')}
          </p>
        </div>
        <div className="row">
          <Pill tone="accent">{t('Python 执行')}</Pill>
          <Pill tone="accent">{t('R 代码导出')}</Pill>
          <Pill tone="accent">{t('7 类期刊图模板')}</Pill>
        </div>
      </div>

      <div className="grid grid-side">
        <div className="col">
          <Panel title={t('数据集')} subtitle={t('{n} 个', { n: datasets.length })}>
            <label className="upload-zone" style={{ display: 'block', marginBottom: 12 }}>
              {t('点击上传 CSV')}
              <input type="file" accept=".csv,text/csv" style={{ display: 'none' }}
                onChange={(e) => uploadCsv(e.target.files?.[0])} />
            </label>
            {datasets.length ? (
              <div className="list">
                {datasets.map((d) => (
                  <div key={d.id} className={`list-row ${datasetId === d.id ? 'active' : ''}`}
                    onClick={() => setDatasetId(d.id)} role="button" tabIndex={0}>
                    <div style={{ minWidth: 0 }}>
                      <div className="list-title">{d.name}</div>
                      <div className="list-meta">{t('{n} 行 · {m} 列', { n: d.rows, m: d.columns.length })}</div>
                    </div>
                    <button type="button" className="btn btn-sm btn-ghost"
                      onClick={(e) => { e.stopPropagation(); removeDataset(d.id); }}>{t('删除')}</button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title={t('还没有数据集')} desc={t('上传 CSV 后，模板会自动使用真实列名生成代码。')} />
            )}
            {info?.preview?.length > 0 && (
              <div className="mt-16">
                <div className="small dim" style={{ marginBottom: 6 }}>{t('预览（前 8 行）')}</div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="table">
                    <thead>
                      <tr>{datasets.find((d) => d.id === datasetId)?.columns.map((c) => <th key={c}>{c}</th>)}</tr>
                    </thead>
                    <tbody>
                      {info.preview.map((row, i) => (
                        <tr key={i}>{row.map((v, j) => <td key={j} className="mono" style={{ fontSize: 11 }}>{v}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="row mt-8">
                  <Pill tone="teal">{t('{n} 个连续变量', { n: info.numeric?.length || 0 })}</Pill>
                  <Pill>{t('{n} 个分类变量', { n: info.categorical?.length || 0 })}</Pill>
                </div>
              </div>
            )}
          </Panel>

          <Panel title={t('绘图建议')} subtitle={t('根据当前数据结构自动推荐')}>
            {suggestion ? (
              <>
                <div className="row" style={{ marginBottom: 8 }}>
                  <Pill tone="accent">{templates.find((tpl) => tpl.id === suggestion.chart)?.name || suggestion.chart}</Pill>
                </div>
                <p className="small muted">{suggestion.reason}</p>
                <Btn size="sm" variant="teal" onClick={() => {
                  const tpl = templates.find((x) => x.id === suggestion.chart);
                  if (tpl) applyTemplate(tpl);
                }}>{t('应用这个模板')}</Btn>
              </>
            ) : <div className="dim small">{t('选择数据集后生成建议。')}</div>}
            <hr className="divider" />
            <div className="small dim" style={{ lineHeight: 1.8 }}>
              {t('提示：服务器 matplotlib 未安装中文字体，图中标签请使用英文，否则中文会显示为方块。代码在临时目录中执行，超时 30 秒。')}
            </div>
          </Panel>
        </div>

        <div className="col">
          <Panel title={t('绘图工作台')} extra={
            <div className="row">
              {['python', 'r'].map((l) => (
                <button key={l} type="button" className={`tab ${lang === l ? 'active' : ''}`}
                  style={{ borderBottom: 'none', padding: '5px 10px', borderRadius: 8 }}
                  onClick={() => setLang(l)}>
                  {l === 'python' ? 'Python' : 'R'}
                </button>
              ))}
              <Btn size="sm" variant="primary" loading={running} onClick={runCode}>
                {lang === 'r' ? t('检查 R 环境') : t('运行并出图')}
              </Btn>
            </div>
          }>
            {lang === 'r' && !rAvailable && (
              <div className="panel tight" style={{ borderColor: 'rgba(245,184,97,0.3)', background: 'rgba(245,184,97,0.06)', marginBottom: 12 }}>
                <span className="small" style={{ color: 'var(--amber)' }}>{t('当前服务器未安装 Rscript，R 代码只能查看与复制，不能直接运行。')}</span>
              </div>
            )}

            <Tabs
              tabs={[
                { id: 'templates', label: t('模板绘图') },
                { id: 'chat', label: t('对话改图') },
                { id: 'replicate', label: t('样例复刻') },
              ]}
              value={mode}
              onChange={setMode}
            />

            {ai && !ai.available && mode !== 'templates' && (
              <div className="panel tight" style={{ borderColor: 'color-mix(in srgb, var(--warn) 35%, transparent)', background: 'color-mix(in srgb, var(--warn) 7%, transparent)', marginBottom: 12 }}>
                <div className="small" style={{ color: 'var(--warn)', lineHeight: 1.7 }}>
                  {t('绘图助手需要模型：请先在「模型设置」中为「数据绘图」选择模型。')}
                </div>
                <Btn size="sm" className="mt-8" onClick={openModelSettings}>{t('打开模型设置')}</Btn>
              </div>
            )}

            {mode === 'templates' && (
              <div style={{ marginBottom: 12 }}>
                <div className="chart-gallery">
                  {templates.map((tpl) => (
                    <button key={tpl.id} type="button"
                      className={`chart-card ${templateId === tpl.id ? 'active' : ''}`}
                      onClick={() => applyTemplate(tpl)} title={t(tpl.desc)}>
                      {t(tpl.name)}
                    </button>
                  ))}
                </div>
                <div className="small dim" style={{ marginTop: 8 }}>
                  {t(templates.find((tpl) => tpl.id === templateId)?.desc || '')}
                </div>
              </div>
            )}

            {mode === 'chat' && (
              <div style={{ marginBottom: 12 }}>
                <div className="ai-chat">
                  {chat.length === 0 && (
                    <div className="dim small">
                      {t('直接描述你想要的图，或让模型修改现有代码。例如：“把配色改成蓝色系，并加上误差棒”。')}
                    </div>
                  )}
                  {chat.map((m, i) => (
                    <div key={i} className={`chat-msg ${m.role}`}>{m.content}</div>
                  ))}
                  {chatBusy && <div className="dim small">{t('模型正在读代码并改写…')}</div>}
                </div>
                <div className="row" style={{ marginTop: 8 }}>
                  <input type="text" value={chatInput} placeholder={t('说说你想怎么改这张图')}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !chatBusy && sendChat()} />
                  <Btn variant="primary" size="sm" loading={chatBusy} onClick={() => sendChat()}>{t('发送')}</Btn>
                </div>
                <div className="row mt-8">
                  {[t('优化配色和字体'), t('改成箱线图'), t('添加显著性标注'), t('让图和组别对应更清楚')].map((q) => (
                    <button key={q} type="button" className="pill" style={{ cursor: 'pointer' }} onClick={() => sendChat(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'replicate' && (
              <div style={{ marginBottom: 12 }}>
                <label className="upload-zone" style={{ display: 'block', marginBottom: 10 }}>
                  {t('上传一张样例图，模型会按它的风格与图形结构复刻')}
                  <input type="file" accept="image/*" style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const b64 = await readSample(file);
                        setSample((prev) => ({ ...prev, image: b64, reply: '' }));
                      } catch {
                        notify(t('读取图片失败'), 'error');
                      }
                    }} />
                </label>
                {sample.image && (
                  <img className="sample-preview" src={`data:image/jpeg;base64,${sample.image}`} alt={t('样例图')} />
                )}
                <Field label={t('补充要求（可选）')} hint={t('例如：只保留两条曲线，图例放右上角')}>
                  <input type="text" value={sample.note} placeholder={t('想强调或舍弃的部分')}
                    onChange={(e) => setSample((prev) => ({ ...prev, note: e.target.value }))} />
                </Field>
                <Btn variant="primary" size="sm" loading={sample.busy} onClick={replicate} disabled={!sample.image}>
                  {t('复刻这张图')}
                </Btn>
                {sample.reply && <div className="quote mt-12">{sample.reply}</div>}
              </div>
            )}

            <textarea className="editor" value={code} spellCheck={false} onChange={(e) => setCode(e.target.value)} />

            <div className="row mt-8">
              <Btn variant="primary" loading={running} onClick={runCode}>
                {lang === 'r' ? t('检查 R 环境') : t('运行代码')}
              </Btn>
              <CopyBtn text={code} label={t('复制代码')} />
              <Btn size="sm" variant="ghost" onClick={() => {
                const tpl = templates.find((x) => x.id === templateId);
                if (tpl) applyTemplate(tpl);
              }}>{t('重置代码')}</Btn>
              <span className="dim small">{lang === 'python' ? t('环境：pandas / numpy / matplotlib / seaborn') : t('R 代码使用 ggplot2')}</span>
            </div>

            {running && <Loading text={t('正在本机执行 Python…')} />}

            {result && (
              <div className="mt-16">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <div className="row">
                    <Pill tone={result.ok ? 'green' : 'red'}>{result.ok ? t('运行成功') : t('运行失败')}</Pill>
                    <span className="dim small">{result.duration} ms</span>
                  </div>
                  {result.image && <a href={result.image} download="figure.png" className="small">{t('下载 PNG')}</a>}
                </div>
                {result.image && <img className="output-img" src={result.image} alt={t('生成的图表')} />}
                {result.stdout && <pre className="log mt-12">{result.stdout}</pre>}
                {result.stderr && <pre className="log err mt-8">{result.stderr}</pre>}
                {!result.ok && (
                  <Btn size="sm" variant="teal" className="mt-8" onClick={askFix}>
                    {t('让 AI 修复这段报错')}
                  </Btn>
                )}
              </div>
            )}
          </Panel>

          <Panel title={t('历史运行')} subtitle={t('点击缩略图可把代码载回编辑器')}>
            {runs.length ? (
              <div className="cards-grid">
                {runs.map((r) => (
                  <div key={r.id} className="flashcard" style={{ minHeight: 0, cursor: 'pointer' }}
                    onClick={() => { setCode(r.code); setLang(r.lang === 'r' ? 'r' : 'python'); setResult(r); }}>
                    <div className="row-between">
                      <Pill tone={r.ok ? 'teal' : 'red'}>{r.lang.toUpperCase()}</Pill>
                      <span className="dim small">{fmtDate(r.createdAt)}</span>
                    </div>
                    {r.image ? (
                      <img src={r.image} alt={t('历史图')} style={{ width: '100%', borderRadius: 8, background: 'var(--sheet)' }} />
                    ) : (
                      <div className="small dim">{t('无图像输出')}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <Empty title={t('还没有运行记录')} desc={t('运行一次代码，图和日志会自动存档。')} />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
