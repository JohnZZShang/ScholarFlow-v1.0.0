import React, { useEffect, useState } from 'react';
import { api, fmtDate, readFileAsText } from '../api';
import { Btn, Panel, Pill, Empty, Field, Loading, CopyBtn } from '../components/UI';
import { useNotify } from '../App';

export default function Analyze() {
  const notify = useNotify();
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
        const picked = data.templates.find((t) => t.id === templateId) || data.templates[0];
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

  const applyTemplate = (t) => {
    setTemplateId(t.id);
    if (lang === 'r') {
      if (!t.rCode) return notify('该模板暂无 R 版本，请改用 Python 或自行改写', 'error');
      setCode(t.rCode);
    } else {
      setCode(t.code);
    }
  };

  const uploadCsv = async (file) => {
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const data = await api('/analyze/datasets', { method: 'POST', body: { name: file.name.replace(/\.csv$/i, ''), csv: text } });
      notify('数据集已导入');
      await loadDatasets(data.dataset.id);
      setDatasetId(data.dataset.id);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const removeDataset = async (id) => {
    try {
      await api(`/analyze/datasets/${id}`, { method: 'DELETE' });
      notify('已删除数据集');
      if (datasetId === id) setDatasetId(null);
      loadDatasets();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const runCode = async () => {
    if (!code.trim()) return notify('代码为空', 'error');
    try {
      setRunning(true);
      setResult(null);
      const data = await api('/analyze/run', { method: 'POST', body: { lang, code, datasetId } });
      setResult(data.run);
      loadRuns();
      if (data.run.ok) notify(data.run.image ? '出图成功' : '运行成功，但没有生成图像');
      else notify('运行出错，查看下方日志', 'error');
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
          <div className="eyebrow">MODULE 04 · VISUALIZE</div>
          <h1 className="page-title">数据展示 · 出版级图表的代码工作台</h1>
          <p className="page-desc">
            上传 CSV，选择图表模板，直接在本机执行 Python（matplotlib / seaborn）出图；R 代码可一键复制到 RStudio。所有图都基于真实数据，而不是示意图。
          </p>
        </div>
        <div className="row">
          <Pill tone="accent">Python 执行</Pill>
          <Pill tone="accent">R 代码导出</Pill>
          <Pill tone="accent">7 类期刊图模板</Pill>
        </div>
      </div>

      <div className="grid grid-side">
        <div className="col">
          <Panel title="数据集" subtitle={`${datasets.length} 个`}>
            <label className="upload-zone" style={{ display: 'block', marginBottom: 12 }}>
              点击上传 CSV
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
                      <div className="list-meta">{d.rows} 行 · {d.columns.length} 列</div>
                    </div>
                    <button type="button" className="btn btn-sm btn-ghost"
                      onClick={(e) => { e.stopPropagation(); removeDataset(d.id); }}>删除</button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title="还没有数据集" desc="上传 CSV 后，模板会自动使用真实列名生成代码。" />
            )}
            {info?.preview?.length > 0 && (
              <div className="mt-16">
                <div className="small dim" style={{ marginBottom: 6 }}>预览（前 8 行）</div>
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
                  <Pill tone="teal">{info.numeric?.length || 0} 个连续变量</Pill>
                  <Pill>{info.categorical?.length || 0} 个分类变量</Pill>
                </div>
              </div>
            )}
          </Panel>

          <Panel title="绘图建议" subtitle="根据当前数据结构自动推荐">
            {suggestion ? (
              <>
                <div className="row" style={{ marginBottom: 8 }}>
                  <Pill tone="accent">{templates.find((t) => t.id === suggestion.chart)?.name || suggestion.chart}</Pill>
                </div>
                <p className="small muted">{suggestion.reason}</p>
                <Btn size="sm" variant="teal" onClick={() => {
                  const t = templates.find((x) => x.id === suggestion.chart);
                  if (t) applyTemplate(t);
                }}>应用这个模板</Btn>
              </>
            ) : <div className="dim small">选择数据集后生成建议。</div>}
            <hr className="divider" />
            <div className="small dim" style={{ lineHeight: 1.8 }}>
              提示：服务器 matplotlib 未安装中文字体，图中标签请使用英文，否则中文会显示为方块。代码在临时目录中执行，超时 30 秒。
            </div>
          </Panel>
        </div>

        <div className="col">
          <Panel title="绘图工作台" extra={
            <div className="row">
              {['python', 'r'].map((l) => (
                <button key={l} type="button" className={`tab ${lang === l ? 'active' : ''}`}
                  style={{ borderBottom: 'none', padding: '5px 10px', borderRadius: 8 }}
                  onClick={() => setLang(l)}>
                  {l === 'python' ? 'Python' : 'R'}
                </button>
              ))}
              <Btn size="sm" variant="primary" loading={running} onClick={runCode}>
                {lang === 'r' ? '检查 R 环境' : '运行并出图'}
              </Btn>
            </div>
          }>
            {lang === 'r' && !rAvailable && (
              <div className="panel tight" style={{ borderColor: 'rgba(245,184,97,0.3)', background: 'rgba(245,184,97,0.06)', marginBottom: 12 }}>
                <span className="small" style={{ color: 'var(--amber)' }}>当前服务器未安装 Rscript，R 代码只能查看与复制，不能直接运行。</span>
              </div>
            )}

            <div className="row" style={{ marginBottom: 12 }}>
              {templates.map((t) => (
                <button key={t.id} type="button" className={`pill ${templateId === t.id ? 'accent' : ''}`}
                  style={{ cursor: 'pointer', padding: '5px 11px' }} onClick={() => applyTemplate(t)}>
                  {t.name}
                </button>
              ))}
            </div>

            <div className="small dim" style={{ marginBottom: 6 }}>
              {templates.find((t) => t.id === templateId)?.desc}
            </div>

            <textarea className="editor" value={code} spellCheck={false} onChange={(e) => setCode(e.target.value)} />

            <div className="row mt-8">
              <Btn variant="primary" loading={running} onClick={runCode}>
                {lang === 'r' ? '检查 R 环境' : '运行代码'}
              </Btn>
              <CopyBtn text={code} label="复制代码" />
              <Btn size="sm" variant="ghost" onClick={() => {
                const t = templates.find((x) => x.id === templateId);
                if (t) applyTemplate(t);
              }}>重置代码</Btn>
              <span className="dim small">{lang === 'python' ? '环境：pandas / numpy / matplotlib / seaborn' : 'R 代码使用 ggplot2'}</span>
            </div>

            {running && <Loading text="正在本机执行 Python…" />}

            {result && (
              <div className="mt-16">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <div className="row">
                    <Pill tone={result.ok ? 'green' : 'red'}>{result.ok ? '运行成功' : '运行失败'}</Pill>
                    <span className="dim small">{result.duration} ms</span>
                  </div>
                  {result.image && <a href={result.image} download="figure.png" className="small">下载 PNG</a>}
                </div>
                {result.image && <img className="output-img" src={result.image} alt="生成的图表" />}
                {result.stdout && <pre className="log mt-12">{result.stdout}</pre>}
                {result.stderr && <pre className="log err mt-8">{result.stderr}</pre>}
              </div>
            )}
          </Panel>

          <Panel title="历史运行" subtitle="点击缩略图可把代码载回编辑器">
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
                      <img src={r.image} alt="历史图" style={{ width: '100%', borderRadius: 8, background: '#fff' }} />
                    ) : (
                      <div className="small dim">无图像输出</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <Empty title="还没有运行记录" desc="运行一次代码，图和日志会自动存档。" />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
