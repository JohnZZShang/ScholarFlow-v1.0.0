import React, { useEffect, useMemo, useState } from 'react';
import { api, fmtDate, readFileAsText } from '../api';
import { Btn, Panel, Pill, Empty, Field, Tabs, CopyBtn, Loading } from '../components/UI';
import { Radar } from '../components/Charts';
import { useNotify } from '../App';

const SECTIONS = ['摘要', '引言', '方法', '结果', '讨论', '结论'];

export default function Write() {
  const notify = useNotify();
  const [tab, setTab] = useState('template');
  const [fields, setFields] = useState([]);
  const [field, setField] = useState('');
  const [profile, setProfile] = useState(null);
  const [template, setTemplate] = useState('');
  const [busy, setBusy] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [draft, setDraft] = useState({ id: null, title: '未命名草稿', section: '引言', text: '' });
  const [analysis, setAnalysis] = useState(null);
  const [newDoc, setNewDoc] = useState({ field: '', name: '', text: '' });

  const loadCorpus = async () => {
    const data = await api('/write/corpus');
    setFields(data.fields);
    if (!field && data.fields.length) setField(data.fields[0].field);
  };

  const loadProfile = async (f) => {
    if (!f) return;
    const data = await api('/write/profile', { method: 'POST', body: { field: f } });
    setProfile(data.profile);
  };

  const loadDrafts = () => api('/write/drafts').then((d) => setDrafts(d.drafts)).catch(() => {});

  useEffect(() => {
    loadCorpus().catch((e) => notify(e.message, 'error'));
    loadDrafts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadProfile(field);
    setAnalysis(null);
    setTemplate('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field]);

  const makeTemplate = async () => {
    try {
      setBusy('template');
      const data = await api('/write/template', { method: 'POST', body: { field } });
      setTemplate(data.template);
      notify('写作特征模板已生成');
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const addDoc = async () => {
    try {
      setBusy('doc');
      await api('/write/corpus', {
        method: 'POST',
        body: { field: newDoc.field || field, name: newDoc.name, text: newDoc.text },
      });
      notify('语料已加入，特征基线已更新');
      setNewDoc({ field: newDoc.field || field, name: '', text: '' });
      await loadCorpus();
      loadProfile(field);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const removeDoc = async (id) => {
    try {
      await api(`/write/corpus/${id}`, { method: 'DELETE' });
      await loadCorpus();
      loadProfile(field);
      notify('语料已删除');
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const saveDraft = async (silent = false) => {
    try {
      setBusy('save');
      if (draft.id) {
        await api(`/write/drafts/${draft.id}`, { method: 'PUT', body: { ...draft, field } });
      } else {
        const data = await api('/write/drafts', { method: 'POST', body: { ...draft, field } });
        setDraft((prev) => ({ ...prev, id: data.draft.id }));
      }
      if (!silent) notify('草稿已保存');
      loadDrafts();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const analyzeDraft = async () => {
    if (draft.text.trim().length < 30) return notify('草稿至少 30 字', 'error');
    try {
      setBusy('analyze');
      const data = await api('/write/analyze', { method: 'POST', body: { text: draft.text, field } });
      setAnalysis(data);
      if (data.warning) notify(data.warning, 'error');
      else notify('已完成写作特征诊断');
      if (draft.id) saveDraft(true);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const openDraft = (d) => {
    setDraft({ id: d.id, title: d.title, section: d.section || '引言', text: d.text });
    setAnalysis(null);
    setTab('draft');
  };

  const downloadTemplate = () => {
    const blob = new Blob([template], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `写作特征模板-${field}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentDocs = useMemo(() => fields.find((f) => f.field === field)?.docs || [], [fields, field]);
  const corpusRadar = profile?.radar?.map((d) => d.value) || [];
  const labels = profile?.radar?.map((d) => d.label) || [];
  const rows = analysis?.rows || [];

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">MODULE 05 · WRITE</div>
          <h1 className="page-title">论文写作 · 让文字带上你的领域指纹</h1>
          <p className="page-desc">
            选择一个领域，平台会统计该领域多篇论文的句长、语态、限制语、引用密度等 12 项特征，生成可复用的个性化写作模板；你的草稿会与之逐项对比，指出偏差最大的三处。
          </p>
        </div>
        <div className="row">
          <Pill tone="accent">风格指纹</Pill>
          <Pill tone="accent">雷达对比</Pill>
          <Pill tone="accent">可导出模板</Pill>
        </div>
      </div>

      <Panel className="tight" style={{ marginBottom: 16 }}>
        <div className="row-between">
          <div className="row">
            <span className="small dim">研究领域</span>
            <select value={field} onChange={(e) => setField(e.target.value)} style={{ width: 240 }}>
              {fields.map((f) => <option key={f.field} value={f.field}>{f.field}（{f.docs.length} 篇语料）</option>)}
            </select>
            {profile && <Pill tone="teal">{profile.count} 篇语料基线</Pill>}
          </div>
          <div className="row">
            <Btn size="sm" onClick={() => setTab('corpus')}>管理语料</Btn>
            <Btn size="sm" variant="primary" loading={busy === 'template'} onClick={makeTemplate}>生成写作模板</Btn>
          </div>
        </div>
      </Panel>

      <Panel>
        <Tabs
          tabs={[
            { id: 'template', label: '写作特征模板' },
            { id: 'draft', label: '草稿诊断' },
            { id: 'corpus', label: `语料库（${fields.reduce((s, f) => s + f.docs.length, 0)}）` },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'template' && (
          <div className="grid grid-2">
            <div>
              <div className="panel-title" style={{ fontSize: 13, marginBottom: 8 }}>领域写作指纹</div>
              {profile ? (
                <>
                  <Radar labels={labels} series={[{ name: field, color: '#5b8cff', values: corpusRadar }]} size={280} />
                  <table className="table mt-12">
                    <thead><tr><th>指标</th><th>均值</th><th>批内标准差</th></tr></thead>
                    <tbody>
                      {['avgSentenceLen', 'passiveRate', 'hedgeRate', 'transitionRate', 'citationRate', 'ttr'].map((k) => {
                        const label = { avgSentenceLen: '平均句长', passiveRate: '被动语态', hedgeRate: '模糊限制语', transitionRate: '连接词', citationRate: '引用密度', ttr: '词汇丰富度' }[k];
                        return (
                          <tr key={k}>
                            <td>{label}</td>
                            <td className="mono">{profile.metrics?.[k]?.mean ?? '—'}</td>
                            <td className="mono dim">{profile.metrics?.[k]?.sd ?? '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              ) : <Empty title="该领域暂无可用语料" desc="在语料库中上传 2 篇以上同领域论文，即可生成特征基线。" />}
            </div>
            <div>
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div className="panel-title" style={{ fontSize: 13 }}>个性化写作模板</div>
                {template && (
                  <div className="row">
                    <CopyBtn text={template} label="复制全文" />
                    <Btn size="sm" variant="ghost" onClick={downloadTemplate}>下载 .md</Btn>
                  </div>
                )}
              </div>
              {busy === 'template' ? (
                <Loading text="正在统计语料特征…" />
              ) : template ? (
                <pre className="log" style={{ maxHeight: 560 }}>{template}</pre>
              ) : (
                <Empty title="还没有生成模板" desc="模板包含量化基线、可复用句式框架，以及一段可直接粘贴给大模型的写作约束提示词。"
                  action={<Btn variant="primary" loading={busy === 'template'} onClick={makeTemplate}>生成写作特征模板</Btn>} />
              )}
            </div>
          </div>
        )}

        {tab === 'draft' && (
          <div className="grid grid-2">
            <div>
              <div className="row" style={{ marginBottom: 10 }}>
                <select value={draft.id || ''} style={{ width: 200 }}
                  onChange={(e) => {
                    const d = drafts.find((x) => x.id === Number(e.target.value));
                    if (d) openDraft(d);
                  }}>
                  <option value="">新草稿</option>
                  {drafts.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
                <input type="text" value={draft.title} placeholder="草稿标题"
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })} style={{ flex: 1 }} />
                <select value={draft.section} onChange={(e) => setDraft({ ...draft, section: e.target.value })} style={{ width: 110 }}>
                  {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <textarea className="editor" style={{ minHeight: 420 }} value={draft.text} spellCheck={false}
                placeholder="把你写的段落粘贴进来，点击「诊断」查看与领域语料的差异…"
                onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
              <div className="row mt-8">
                <Btn variant="primary" loading={busy === 'analyze'} onClick={analyzeDraft}>诊断写作特征</Btn>
                <Btn size="sm" loading={busy === 'save'} onClick={() => saveDraft()}>保存草稿</Btn>
                <span className="dim small">{draft.text.replace(/\s/g, '').length} 字</span>
              </div>

              {analysis && (
                <div className="panel tight mt-12" style={{ background: 'var(--panel-2)' }}>
                  <div className="row-between" style={{ marginBottom: 8 }}>
                    <span className="panel-title" style={{ fontSize: 13 }}>诊断结论</span>
                    <span className={`badge-provider ${analysis.provider === 'llm' ? 'llm' : ''}`}>
                      {analysis.provider === 'llm' ? '大模型诊断' : '规则引擎诊断'}
                    </span>
                  </div>
                  <p className="small muted" style={{ marginTop: 0 }}>{analysis.narrative}</p>
                  {analysis.tips?.length > 0 && (
                    <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--amber)' }}>
                      {analysis.tips.map((t, i) => <li key={i} style={{ marginBottom: 4 }}>{t}</li>)}
                    </ul>
                  )}
                  <div className="dim small mt-8">对比语料：{analysis.evaluatedDocs?.join('；')}</div>
                </div>
              )}
            </div>

            <div>
              <div className="panel-title" style={{ fontSize: 13, marginBottom: 8 }}>草稿 vs 语料基线</div>
              {analysis ? (
                <>
                  <Radar
                    labels={analysis.radar.map((d) => d.label)}
                    series={[
                      { name: '语料基线', color: '#5b8cff', values: analysis.radar.map((d, i) => analysis.rows?.length ? (profile?.radar?.[i]?.value ?? d.value) : d.value) },
                      { name: '我的草稿', color: '#34d6c0', values: analysis.radar.map((d) => d.value) },
                    ]}
                    size={280}
                  />
                  <table className="table">
                    <thead><tr><th>指标</th><th>草稿</th><th>语料</th><th>偏离</th></tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.key}>
                          <td>{r.label}</td>
                          <td className="mono">{r.value}</td>
                          <td className="mono dim">{r.mean ?? '—'}</td>
                          <td>
                            <span className={`pill ${r.level === '接近' ? 'green' : r.level === '偏高' ? 'amber' : r.level === '偏低' ? 'accent' : ''}`}>
                              {r.level}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="list mt-12">
                    {rows.filter((r) => r.level === '偏高' || r.level === '偏低').slice(0, 4).map((r) => (
                      <div key={r.key} className="panel tight" style={{ background: 'rgba(245,184,97,0.05)' }}>
                        <div className="small"><b>{r.label}</b>（{r.value} vs {r.mean}）</div>
                        <div className="dim small">{r.advice}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <Empty title="还没有诊断结果" desc="粘贴草稿并点击「诊断写作特征」，平台会用 12 项指标与领域语料逐项比对。" />
              )}
            </div>
          </div>
        )}

        {tab === 'corpus' && (
          <div className="grid grid-2">
            <div>
              <div className="panel-title" style={{ fontSize: 13, marginBottom: 10 }}>现有语料</div>
              {fields.length ? fields.map((group) => (
                <div key={group.field} style={{ marginBottom: 16 }}>
                  <div className="row" style={{ marginBottom: 6 }}>
                    <Pill tone="accent">{group.field}</Pill>
                    <span className="dim small">{group.docs.length} 篇</span>
                  </div>
                  <div className="list">
                    {group.docs.map((d) => (
                      <div key={d.id} className="list-row" style={{ cursor: 'default' }}>
                        <div style={{ minWidth: 0 }}>
                          <div className="list-title">{d.name}</div>
                          <div className="list-meta">{d.chars} 字 · {fmtDate(d.createdAt)}</div>
                        </div>
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => removeDoc(d.id)}>删除</button>
                      </div>
                    ))}
                  </div>
                </div>
              )) : <Empty title="还没有语料" desc="上传同领域论文的引言或全文（.txt / .md），至少 2 篇才能形成稳定基线。" />}
            </div>

            <div>
              <div className="panel-title" style={{ fontSize: 13, marginBottom: 10 }}>添加论文语料</div>
              <Field label="所属领域">
                <input type="text" value={newDoc.field || field} placeholder="例如：心理学"
                  onChange={(e) => setNewDoc({ ...newDoc, field: e.target.value })} />
              </Field>
              <Field label="语料名称">
                <input type="text" value={newDoc.name} placeholder="例如：Smith et al. 2023 引言"
                  onChange={(e) => setNewDoc({ ...newDoc, name: e.target.value })} />
              </Field>
              <Field label="正文" hint="建议粘贴引言 + 讨论部分，至少 300 字">
                <textarea rows={9} value={newDoc.text} onChange={(e) => setNewDoc({ ...newDoc, text: e.target.value })}
                  placeholder="把论文中的段落粘贴到这里…" />
              </Field>
              <label className="upload-zone" style={{ display: 'block', marginBottom: 10 }}>
                或上传 .txt / .md 文件
                <input type="file" accept=".txt,.md,text/plain" style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await readFileAsText(file);
                    setNewDoc((prev) => ({ ...prev, text, name: prev.name || file.name.replace(/\.(txt|md)$/i, '') }));
                  }} />
              </label>
              <Btn variant="primary" className="btn-block" loading={busy === 'doc'} onClick={addDoc}>加入语料库</Btn>
              <div className="dim small mt-8">
                平台在本地统计特征，不会上传语料；内置的 4 个领域示例语料可用于对比不同学科的写作差异。
              </div>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
