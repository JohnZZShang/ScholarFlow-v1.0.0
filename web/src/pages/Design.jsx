import React, { useEffect, useState } from 'react';
import { api, fmtDate } from '../api';
import { Btn, Panel, Pill, Empty, Field, ScoreBar, Modal, CopyBtn, Loading } from '../components/UI';
import { useNotify } from '../App';
import { useI18n } from '../i18n';

export default function Design({ params, go }) {
  const notify = useNotify();
  const { t } = useI18n();
  const [protocols, setProtocols] = useState([]);
  const [ideas, setIdeas] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState(null);
  const [busy, setBusy] = useState('');
  const [review, setReview] = useState(null);
  const [exported, setExported] = useState(null);
  const [createIdeaId, setCreateIdeaId] = useState(params.ideaId || '');

  const [lit, setLit] = useState({ query: '', source: 'crossref', results: [], loading: false, done: false });
  const [power, setPower] = useState({ alpha: 0.05, power: 0.8, delta: 3, sd: 6, design: 'between', dropout: 0.15 });
  const [powerResult, setPowerResult] = useState(null);

  const loadProtocols = async (selectId) => {
    const data = await api('/design/protocols');
    setProtocols(data.protocols);
    const target = selectId || selectedId || data.protocols[0]?.id;
    if (target) setSelectedId(target);
  };

  useEffect(() => {
    loadProtocols().catch((e) => notify(e.message, 'error'));
    api('/ideas').then((d) => setIdeas(d.ideas)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setDetail(null);
    setReview(null);
    api(`/design/protocols/${selectedId}`)
      .then((d) => {
        setDetail(d);
        setTitle(d.protocol.title);
        setContent(d.protocol.content);
        setLit((prev) => ({ ...prev, query: prev.query || d.idea?.structured?.question || '' }));
      })
      .catch((e) => notify(e.message, 'error'));
  }, [selectedId, notify]);

  const patch = (path, value) => {
    setContent((prev) => {
      const next = JSON.parse(JSON.stringify(prev || {}));
      const keys = path.split('.');
      let cursor = next;
      for (let i = 0; i < keys.length - 1; i += 1) {
        cursor[keys[i]] = cursor[keys[i]] || {};
        cursor = cursor[keys[i]];
      }
      cursor[keys[keys.length - 1]] = value;
      return next;
    });
  };

  const save = async (silent = false) => {
    if (!selectedId) return;
    try {
      setBusy('save');
      await api(`/design/protocols/${selectedId}`, { method: 'PUT', body: { title, content } });
      await loadProtocols(selectedId);
      if (!silent) notify(t('方案已保存'));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const createProtocol = async () => {
    try {
      setBusy('create');
      const data = await api('/design/protocols', { method: 'POST', body: { ideaId: createIdeaId || null } });
      if (data.warning) {
        notify(t('方案已创建，但大模型调用失败，已用规则引擎补全'), 'error');
      } else {
        notify(data.provider === 'llm' ? t('方案已创建，已由大模型补全空缺') : t('方案已创建（规则引擎补全骨架）'));
      }
      await loadProtocols(data.protocol.id);
      setSelectedId(data.protocol.id);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const fillGaps = async () => {
    if (!selectedId) return;
    try {
      setBusy('fill');
      await api(`/design/protocols/${selectedId}`, { method: 'PUT', body: { title, content } });
      const data = await api(`/design/protocols/${selectedId}/fill`, { method: 'POST' });
      setDetail((prev) => (prev ? { ...prev, protocol: data.protocol } : prev));
      setTitle(data.protocol.title);
      setContent(data.protocol.content);
      if (data.warning) notify(data.warning, 'error');
      else notify(t('已补全 {n} 个空缺字段', { n: data.filled || 0 }));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const removeProtocol = async (p) => {
    if (!window.confirm(t('删除方案「{title}」？导出到工作目录的文件不会被删除。', { title: p.title }))) return;
    try {
      await api(`/design/protocols/${p.id}`, { method: 'DELETE' });
      notify(t('方案已删除'));
      const remaining = protocols.filter((item) => item.id !== p.id);
      setProtocols(remaining);
      if (selectedId === p.id) {
        if (remaining.length) {
          setSelectedId(remaining[0].id);
          await loadProtocols(remaining[0].id);
        } else {
          setSelectedId(null);
          setDetail(null);
          setContent(null);
        }
      } else {
        await loadProtocols(selectedId);
      }
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const runCoach = async () => {
    if (!selectedId) return;
    try {
      setBusy('coach');
      await api(`/design/protocols/${selectedId}`, { method: 'PUT', body: { title, content } });
      const data = await api(`/design/protocols/${selectedId}/coach`, { method: 'POST' });
      setReview(data.review);
      if (data.warning) notify(data.warning, 'error');
      else notify(t('审查完成'));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const doExport = async () => {
    if (!selectedId) return;
    try {
      await save(true);
      const data = await api(`/design/protocols/${selectedId}/export`);
      setExported(data);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const searchLit = async () => {
    if (!lit.query.trim()) return notify(t('请输入检索关键词'), 'error');
    setLit((prev) => ({ ...prev, loading: true, done: false }));
    try {
      const data = await api('/design/literature', { method: 'POST', body: { query: lit.query, source: lit.source, limit: 8 } });
      setLit((prev) => ({ ...prev, results: data.results, loading: false, done: true }));
      if (!data.results.length) notify(t('没有检索到结果，试试更通用的英文关键词'), 'error');
    } catch (e) {
      setLit((prev) => ({ ...prev, loading: false }));
      notify(e.message, 'error');
    }
  };

  const citation = (r) => `${r.authors ? `${r.authors}. ` : ''}${r.title}. ${r.journal || ''}${r.year ? `, ${r.year}` : ''}.${r.doi ? ` https://doi.org/${r.doi}` : ''}`;

  const addToBackground = (r) => {
    const line = `${r.authors || '作者'}（${r.year || 'n.d.'}）在《${r.journal || '未知期刊'}》报告了相关证据；`;
    patch('background', `${content?.background ? `${content.background}\n` : ''}${line}`);
    notify(t('已加入研究背景，记得保存'));
  };

  const calcPower = async () => {
    try {
      const data = await api('/design/power', { method: 'POST', body: power });
      setPowerResult(data);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const download = () => {
    if (!exported) return;
    const blob = new Blob([exported.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exported.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">STAGE 03 / 05 · DESIGN</div>
          <h1 className="page-title">{t('实验设计 · 把问题变成可执行的方案')}</h1>
          <p className="page-desc">
            {t('逐项填写变量、样本量、程序与统计计划；导师式审查会指出「无法重复」与「无法推断因果」的具体位置，同时可以直接检索 Crossref / OpenAlex 的权威期刊文献。')}
          </p>
        </div>
        <div className="row">
          <Pill tone="accent">{t('功效分析')}</Pill>
          <Pill tone="accent">{t('协议的重复性审查')}</Pill>
          <Pill tone="accent">{t('Markdown 导出')}</Pill>
        </div>
      </div>

      <div className="grid grid-side">
        <div className="col">
          <Panel title={t('从研究问题创建')} subtitle={t('问题来自「想法点子」模块')}>
            <Field label={t('选择问题')}>
              <select value={createIdeaId} onChange={(e) => setCreateIdeaId(e.target.value)}>
                <option value="">{t('不关联（自由撰写）')}</option>
                {ideas.map((idea) => <option key={idea.id} value={idea.id}>{idea.title}</option>)}
              </select>
            </Field>
            <Btn variant="primary" className="btn-block" loading={busy === 'create'} onClick={createProtocol}>
              {t('创建实验方案')}
            </Btn>
            {params.ideaId && (
              <div className="dim small mt-8">{t('已从「想法点子」携带问题进入，直接点击创建即可。')}</div>
            )}
          </Panel>

          <Panel title={t('我的方案')} subtitle={t('{n} 份', { n: protocols.length })}>
            {protocols.length ? (
              <div className="list scroll-y">
                {protocols.map((p) => (
                  <div key={p.id} className={`list-row ${selectedId === p.id ? 'active' : ''}`}
                    onClick={() => setSelectedId(p.id)} role="button" tabIndex={0}>
                    <div style={{ minWidth: 0 }}>
                      <div className="list-title">{p.title}</div>
                      <div className="list-meta">{p.ideaTitle ? t('来自：{title}', { title: p.ideaTitle }) : t('独立方案')}</div>
                    </div>
                    <button type="button" className="btn btn-sm btn-ghost"
                      onClick={(e) => { e.stopPropagation(); removeProtocol(p); }}>{t('删除')}</button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title={t('还没有方案')} desc={t('选择一个研究问题，30 秒生成可编辑的实验方案骨架。')} />
            )}
          </Panel>

          <Panel title={t('样本量速算')} subtitle={t('两独立样本均值比较（正态近似）')}>
            <div className="grid grid-2" style={{ gap: 8 }}>
              {[
                ['delta', '预期均值差 Δ', '0.1'],
                ['sd', '标准差 σ', '0.1'],
                ['alpha', '显著性 α', '0.01'],
                ['power', '功效 1-β', '0.01'],
                ['dropout', '脱落率', '0.01'],
              ].map(([key, label, step]) => (
                <Field key={key} label={t(label)}>
                  <input type="number" step={step} value={power[key]}
                    onChange={(e) => setPower({ ...power, [key]: e.target.value })} />
                </Field>
              ))}
            </div>
            <Field label={t('设计类型')}>
              <select value={power.design} onChange={(e) => setPower({ ...power, design: e.target.value })}>
                <option value="between">{t('组间比较（两组）')}</option>
                <option value="within">{t('组内/配对比较')}</option>
              </select>
            </Field>
            <Btn size="sm" className="btn-block" onClick={calcPower}>{t('计算所需样本量')}</Btn>
            {powerResult && (
              <div className="mt-12 small">
                <div className="row-between"><span className="dim">{t('效应量 d')}</span><b className="mono">{powerResult.effect}</b></div>
                <div className="row-between"><span className="dim">{t('每组样本量')}</span><b className="mono">{powerResult.perGroup}</b></div>
                <div className="row-between"><span className="dim">{t('总样本量')}</span><b className="mono">{powerResult.total}</b></div>
                <div className="row-between"><span className="dim">{t('考虑脱落')}</span><b className="mono">{powerResult.inflatedTotal}</b></div>
                <div className="row-between"><span className="dim">{t('实际功效')}</span><b className="mono">{powerResult.achievedPower}</b></div>
                <div className="dim" style={{ marginTop: 6 }}>{t('把「总样本量」写进方案的参与者部分，审查就不会判为缺失。')}</div>
              </div>
            )}
          </Panel>
        </div>

        <div className="col">
          {!selectedId ? (
            <Panel>
              <Empty title={t('还没有方案')} desc={t('选择一个研究问题，30 秒生成可编辑的实验方案骨架。')} />
            </Panel>
          ) : !detail || !content ? (
            <Panel><Loading text={t('加载方案…')} /></Panel>
          ) : (
            <>
              <Panel>
                <div className="row-between" style={{ marginBottom: 12 }}>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
                    style={{ fontSize: 16, fontWeight: 600, maxWidth: 520 }} />
                  <div className="row">
                    <Btn size="sm" loading={busy === 'save'} onClick={() => save()}>{t('保存')}</Btn>
                    <Btn size="sm" variant="teal" loading={busy === 'fill'} onClick={fillGaps}>{t('AI 补全空缺')}</Btn>
                    <Btn size="sm" variant="teal" loading={busy === 'coach'} onClick={runCoach}>{t('AI 审查')}</Btn>
                    <Btn size="sm" variant="ghost" onClick={doExport}>{t('导出')}</Btn>
                  </div>
                </div>

                {detail.idea?.structured?.question && (
                  <div className="quote" style={{ marginBottom: 14 }}>
                    {t('来源问题：{q}', { q: detail.idea.structured.question })}
                  </div>
                )}

                <Field label={t('研究背景')} hint={t('用 2—3 句说明已知什么、缺什么、本方案补哪一块')}>
                  <textarea rows={4} value={content.background || ''} onChange={(e) => patch('background', e.target.value)} />
                </Field>

                <Field label={t('研究假设')} hint={t('方向明确、可被证伪的陈述句')}>
                  <textarea rows={3} value={content.hypothesis || ''} onChange={(e) => patch('hypothesis', e.target.value)} />
                </Field>

                <div className="panel-title" style={{ fontSize: 13, margin: '16px 0 8px' }}>{t('变量与操作化')}</div>
                <div className="grid grid-2" style={{ gap: 10 }}>
                  <Field label={t('自变量 / 干预')}>
                    <textarea rows={2} value={content.variables?.iv || ''} onChange={(e) => patch('variables.iv', e.target.value)} />
                  </Field>
                  <Field label={t('因变量 / 结局')}>
                    <textarea rows={2} value={content.variables?.dv || ''} onChange={(e) => patch('variables.dv', e.target.value)} />
                  </Field>
                  <Field label={t('控制变量')}>
                    <textarea rows={2} value={content.variables?.controls || ''} onChange={(e) => patch('variables.controls', e.target.value)} />
                  </Field>
                  <Field label={t('操作化定义')}>
                    <textarea rows={2} value={content.variables?.operationalization || ''} onChange={(e) => patch('variables.operationalization', e.target.value)} />
                  </Field>
                </div>

                <div className="panel-title" style={{ fontSize: 13, margin: '16px 0 8px' }}>{t('研究设计与程序')}</div>
                <div className="grid grid-2" style={{ gap: 10 }}>
                  <Field label={t('设计类型')}>
                    <input type="text" value={content.design?.type || ''} onChange={(e) => patch('design.type', e.target.value)} />
                  </Field>
                  <Field label={t('参与者与样本量')} hint={t('写清 N、分组、功效依据')}>
                    <textarea rows={2} value={content.design?.participants || ''} onChange={(e) => patch('design.participants', e.target.value)} />
                  </Field>
                  <Field label={t('实验程序')}>
                    <textarea rows={3} value={content.design?.procedure || ''} onChange={(e) => patch('design.procedure', e.target.value)} />
                  </Field>
                  <Field label={t('统计分析计划')}>
                    <textarea rows={3} value={content.design?.analysis || ''} onChange={(e) => patch('design.analysis', e.target.value)} />
                  </Field>
                </div>

                <Field label={t('伦理审查与风险控制')}>
                  <textarea rows={2} value={content.design?.ethics || ''} onChange={(e) => patch('design.ethics', e.target.value)} />
                </Field>

                <div className="grid grid-3" style={{ gap: 10 }}>
                  <Field label={t('材料与工具')}>
                    <textarea rows={3} value={content.materials || ''} onChange={(e) => patch('materials', e.target.value)} />
                  </Field>
                  <Field label={t('风险与应对')}>
                    <textarea rows={3} value={content.risks || ''} onChange={(e) => patch('risks', e.target.value)} />
                  </Field>
                  <Field label={t('时间线')}>
                    <textarea rows={3} value={content.timeline || ''} onChange={(e) => patch('timeline', e.target.value)} />
                  </Field>
                </div>

                {review && (
                  <div className="panel tight mt-12" style={{ background: 'var(--panel-2)' }}>
                    <div className="row-between" style={{ marginBottom: 8 }}>
                      <span className="panel-title" style={{ fontSize: 13 }}>{t('导师式审查')}</span>
                      <span className={`badge-provider ${review.provider === 'llm' ? 'llm' : ''}`}>
                        {review.provider === 'llm' ? t('大模型审查') : t('规则引擎审查')}
                      </span>
                    </div>
                    <ScoreBar label={t('完整度')} value={review.score ?? 0} />
                    {review.gaps?.length ? (
                      <div className="list mt-8">
                        {review.gaps.map((g, i) => (
                          <div key={i} className="panel tight" style={{ background: 'rgba(240,113,120,0.04)' }}>
                            <div className="row" style={{ marginBottom: 4 }}>
                              <Pill tone={g.level === '关键缺失' ? 'red' : 'amber'}>{t(g.level)}</Pill>
                              <span className="small">{g.issue}</span>
                            </div>
                            <div className="dim small">→ {g.fix}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="small" style={{ color: 'var(--green)' }}>{t('没有发现结构性缺口，可以请同学只读协议复现一次。')}</div>
                    )}
                    <div className="quote mt-12">{review.next}</div>
                  </div>
                )}
              </Panel>

              <Panel title={t('权威文献调研')} subtitle={t('Crossref / OpenAlex / PubMed 实时检索，无需 API Key')}>
                <div className="row" style={{ marginBottom: 12 }}>
                  <input type="text" value={lit.query} placeholder={t('英文关键词效果更好，例如 sleep restriction inhibitory control')}
                    onChange={(e) => setLit({ ...lit, query: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && searchLit()} style={{ flex: 1, minWidth: 220 }} />
                  <select value={lit.source} onChange={(e) => setLit({ ...lit, source: e.target.value })} style={{ width: 170 }}>
                    <option value="crossref">{t('Crossref（综合）')}</option>
                    <option value="openalex">{t('OpenAlex（引用量）')}</option>
                    <option value="pubmed">{t('PubMed（医学）')}</option>
                  </select>
                  <Btn variant="primary" loading={lit.loading} onClick={searchLit}>{t('检索')}</Btn>
                </div>

                {lit.loading && <Loading text={t('正在检索文献…')} />}
                {!lit.loading && lit.results.length > 0 && (
                  <div className="scroll-y" style={{ maxHeight: 430 }}>
                    {lit.results.map((r, i) => (
                      <div key={i} className="lit-item">
                        <div className="lit-title">{r.title}</div>
                        <div className="lit-meta">
                          {r.tier && <Pill tone="green">{t(r.tier)}</Pill>}
                          {r.journal && <span>{r.journal}</span>}
                          <span>{r.year || '—'}</span>
                          <span>{t('被引 {n}', { n: r.citations })}</span>
                          <span className="dim">{r.source}</span>
                        </div>
                        {r.abstract && <div className="dim small" style={{ marginTop: 6 }}>{r.abstract}</div>}
                        <div className="row mt-8">
                          {r.url && <a className="small" href={r.url} target="_blank" rel="noreferrer">{t('查看原文')}</a>}
                          <CopyBtn text={citation(r)} label={t('复制引用')} />
                          <Btn size="sm" variant="ghost" onClick={() => addToBackground(r)}>{t('加入研究背景')}</Btn>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {!lit.loading && lit.done && !lit.results.length && (
                  <Empty title={t('没有结果')} desc={t('尝试更通用的英文关键词，或换一个数据库。')} />
                )}
                {!lit.done && !lit.loading && (
                  <div className="dim small">{t('建议先用 2—3 个核心英文术语检索，再用「顶刊」标签筛选权威来源。')}</div>
                )}
              </Panel>
            </>
          )}
        </div>
      </div>

      <Modal open={Boolean(exported)} title={t('导出实验方案')} onClose={() => setExported(null)}
        footer={<><Btn variant="primary" onClick={download}>{t('下载 .md')}</Btn><CopyBtn text={exported?.markdown || ''} label={t('复制全文')} /></>}>
        <pre className="log" style={{ maxHeight: 460 }}>{exported?.markdown}</pre>
      </Modal>
    </div>
  );
}
