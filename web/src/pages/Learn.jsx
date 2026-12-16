import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, fmtDay, fmtDate, readFileAsBase64, readFileAsText } from '../api';
import { Btn, Panel, Pill, Tabs, Empty, Field, Loading, CopyBtn } from '../components/UI';
import { Gauge } from '../components/Charts';
import { useNotify } from '../App';
import { useI18n } from '../i18n';

const TABS = [
  { id: 'summary', label: '知识地图' },
  { id: 'feynman', label: '费曼学习法' },
  { id: 'first', label: '第一性原理' },
  { id: 'cards', label: '记忆卡片' },
  { id: 'quiz', label: '自测题' },
];

function Provider({ provider }) {
  const { t } = useI18n();
  if (!provider) return null;
  return (
    <span className={`badge-provider ${provider === 'llm' ? 'llm' : ''}`}>
      {provider === 'llm' ? t('大模型生成') : t('规则引擎生成')}
    </span>
  );
}

function ReviewBox({ card, onGrade, busy }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => setShow(false), [card?.id]);
  if (!card) return null;
  return (
    <div className="flashcard" style={{ minHeight: 190 }}>
      <div className="row-between">
        <Pill tone="accent">{card.source_title || t('本材料')}</Pill>
        <span className="dim small">{t('第 {n} 次接触', { n: card.reps + 1 })}</span>
      </div>
      <div className="front">{card.front}</div>
      {show ? (
        <>
          <div className="back">{card.back}</div>
          <div className="row" style={{ marginTop: 'auto' }}>
            {[
              [0, '忘记', 'red'],
              [2, '困难', 'amber'],
              [3, '一般', ''],
              [4, '熟练', 'teal'],
              [5, '秒答', 'green'],
            ].map(([grade, label, tone]) => (
              <Btn key={grade} size="sm" variant={tone === 'green' ? 'teal' : 'default'} loading={busy}
                onClick={() => onGrade(grade)}>
                {t(label)}
              </Btn>
            ))}
          </div>
        </>
      ) : (
        <div className="row" style={{ marginTop: 'auto' }}>
          <Btn size="sm" variant="primary" onClick={() => setShow(true)}>{t('显示答案')}</Btn>
          <span className="dim small">{t('先在心里回答，再翻面')}</span>
        </div>
      )}
    </div>
  );
}

export default function Learn({ go }) {
  const notify = useNotify();
  const { t } = useI18n();
  const [sources, setSources] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [tab, setTab] = useState('summary');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ mode: 'text', title: '', text: '', url: '', file: null });
  const [explain, setExplain] = useState('');
  const [explainResult, setExplainResult] = useState(null);
  const [dueQueue, setDueQueue] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const selectedRef = useRef(null);

  const selectSource = (id) => {
    selectedRef.current = id;
    setSelectedId(id);
  };

  const loadSources = async (selectId) => {
    const data = await api('/learn/sources');
    setSources(data.sources);
    const target = selectId || selectedRef.current || data.sources[0]?.id || null;
    if (target) selectSource(target);
  };

  useEffect(() => {
    loadSources().catch((e) => notify(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    selectedRef.current = selectedId;
    if (!selectedId) {
      setDetail(null);
      return;
    }
    setDetail(null);
    setExplainResult(null);
    setQuizAnswers({});
    api(`/learn/sources/${selectedId}`)
      .then(setDetail)
      .catch((e) => notify(e.message, 'error'));
  }, [selectedId, notify]);

  useEffect(() => {
    if (tab !== 'cards') return;
    api('/learn/cards?due=1')
      .then((d) => setDueQueue(d.cards))
      .catch(() => setDueQueue([]));
  }, [tab, detail]);

  const createSource = async () => {
    if (busy) return;
    try {
      setBusy('create');
      let payload;
      if (form.mode === 'file') {
        if (!form.file) throw new Error(t('请选择文件'));
        const name = form.file.name;
        const ext = (name.split('.').pop() || '').toLowerCase();
        const fallbackTitle = form.title || name.replace(/\.\w+$/, '');
        if (ext === 'txt' || ext === 'md') {
          const text = await readFileAsText(form.file);
          payload = { kind: 'text', text, title: fallbackTitle };
        } else if (['pdf', 'docx', 'pptx'].includes(ext)) {
          const base64 = await readFileAsBase64(form.file);
          payload = { kind: ext, base64, title: fallbackTitle };
        } else {
          throw new Error(t('不支持的文件类型，请上传 PDF / Word / PPT / TXT / Markdown'));
        }
      } else if (form.mode === 'url') {
        if (!form.url.trim()) throw new Error(t('请填写网址'));
        payload = { kind: 'url', url: form.url.trim(), title: form.title };
      } else {
        if (form.text.trim().length < 60) throw new Error(t('文本至少需要 60 字'));
        payload = { kind: 'text', text: form.text, title: form.title };
      }
      const data = await api('/learn/sources', { method: 'POST', body: payload });
      notify(t('材料已加入，正在建立知识地图…'));
      setForm({ mode: form.mode, title: '', text: '', url: '', file: null });
      await loadSources(data.source.id);
      analyze('summary', data.source.id);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const analyze = async (mode, sourceId = selectedId) => {
    if (!sourceId) return;
    setBusy(mode);
    try {
      const data = await api(`/learn/sources/${sourceId}/analyze`, { method: 'POST', body: { mode } });
      if (sourceId === selectedRef.current) {
        const fresh = await api(`/learn/sources/${sourceId}`);
        setDetail(fresh);
      }
      if (data.warning) notify(data.warning, 'error');
      else notify(mode === 'cards' ? t('已生成 {n} 张卡片', { n: data.cards?.length || 0 }) : t('生成完成'));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const submitExplain = async () => {
    if (!selectedId) return;
    try {
      setBusy('explain');
      const data = await api(`/learn/sources/${selectedId}/explain`, { method: 'POST', body: { text: explain } });
      setExplainResult(data);
      const fresh = await api(`/learn/sources/${selectedId}`);
      setDetail(fresh);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const gradeCard = async (cardId, grade) => {
    try {
      setBusy('review');
      await api(`/learn/cards/${cardId}/review`, { method: 'POST', body: { grade } });
      setDueQueue((q) => q.filter((c) => c.id !== cardId));
      if (selectedId) {
        const fresh = await api(`/learn/sources/${selectedId}`);
        setDetail(fresh);
      }
      notify(grade >= 3 ? t('已排入下一次复习') : t('已加入短期重学队列'));
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const removeSource = async (id) => {
    try {
      await api(`/learn/sources/${id}`, { method: 'DELETE' });
      notify(t('材料已删除'));
      if (selectedId === id) { selectedRef.current = null; setSelectedId(null); }
      loadSources();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const artifact = detail?.artifacts || {};
  const terms = detail?.terms || [];
  const quiz = useMemo(() => artifact.quiz?.payload?.items || [], [artifact.quiz]);
  const dueCards = detail?.cards?.filter((c) => new Date(c.due) <= new Date()) || [];
  const nextCards = detail?.cards?.filter((c) => new Date(c.due) > new Date()) || [];

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">STAGE 01 / 05 · FOUNDATION</div>
          <h1 className="page-title">{t('课程学习 · 快速打基础')}</h1>
          <p className="page-desc">
            {t('上传课件、教材或网页，先让材料变成可检索的知识结构；再用费曼法暴露理解漏洞，用第一性原理拆开因果链，最后交给记忆曲线管理复习节奏。')}
          </p>
        </div>
        <div className="row">
          <Pill tone="accent">{t('费曼')}</Pill>
          <Pill tone="accent">{t('第一性原理')}</Pill>
          <Pill tone="accent">{t('SM-2 记忆曲线')}</Pill>
        </div>
      </div>

      <div className="grid grid-side">
        <div className="col">
          <Panel title={t('新增学习材料')} subtitle={t('支持粘贴文本、上传 PDF / Word / PPT / TXT / Markdown、网页链接')}>
            <div className="row" style={{ marginBottom: 12 }}>
              {[
                ['text', '粘贴文本'],
                ['file', '上传文件'],
                ['url', '网页链接'],
              ].map(([mode, label]) => (
                <button key={mode} type="button" className={`tab ${form.mode === mode ? 'active' : ''}`}
                  style={{ borderBottom: 'none', padding: '5px 10px', borderRadius: 8 }}
                  onClick={() => setForm({ ...form, mode })}>
                  {t(label)}
                </button>
              ))}
            </div>
            <Field label={t('标题（可留空自动生成）')}>
              <input type="text" value={form.title} placeholder={t('例如：第 4 章 认知负荷理论')}
                onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            {form.mode === 'text' && (
              <Field label={t('材料正文')} hint={t('建议 300 字以上，否则抽取式摘要效果会变差')}>
                <textarea rows={7} value={form.text} placeholder={t('把课件或文献内容粘贴到这里…')}
                  onChange={(e) => setForm({ ...form, text: e.target.value })} />
              </Field>
            )}
            {form.mode === 'file' && (
              <Field label={t('课件 / 论文文件')} hint={t('支持 PDF、Word (.docx)、PPT (.pptx)、TXT、Markdown；扫描版 PDF 可能无法抽取文字')}>
                <input type="file" accept=".pdf,.docx,.pptx,.txt,.md,application/pdf"
                  onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })} />
              </Field>
            )}
            {form.mode === 'url' && (
              <Field label={t('网页地址')} hint={t('仅抓取正文文本，登录页与动态渲染页面可能失败')}>
                <input type="text" value={form.url} placeholder="https://…"
                  onChange={(e) => setForm({ ...form, url: e.target.value })} />
              </Field>
            )}
            <Btn variant="primary" className="btn-block" loading={busy === 'create'} onClick={createSource}>
              {t('建立知识地图')}
            </Btn>
          </Panel>

          <Panel title={t('我的材料')} subtitle={t('{n} 份', { n: sources.length })}>
            {sources.length ? (
              <div className="list scroll-y">
                {sources.map((s) => (
                  <div key={s.id} className={`list-row ${selectedId === s.id ? 'active' : ''}`}
                    onClick={() => selectSource(s.id)} role="button" tabIndex={0}>
                    <div style={{ minWidth: 0 }}>
                      <div className="list-title">{s.title}</div>
                      <div className="list-meta">
                        {{ pdf: 'PDF', docx: 'Word', pptx: 'PPT', url: t('网页'), demo: t('示例'), text: t('文本') }[s.kind] || s.kind} · {t('{n} 张卡片', { n: s.cards })}
                        {s.due ? ` · ${t('{n} 待复习', { n: s.due })}` : ''}
                      </div>
                    </div>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={(e) => { e.stopPropagation(); removeSource(s.id); }}>
                      {t('删除')}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title={t('还没有材料')} desc={t('粘贴一段课件内容，30 秒内得到知识地图与复习卡片。')} />
            )}
          </Panel>
        </div>

        <div className="col">
          {!detail ? (
            <Panel><Loading text={t('加载材料…')} /></Panel>
          ) : (
            <Panel>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <div>
                  <h2 className="panel-title" style={{ fontSize: 17 }}>{detail.source.title}</h2>
                  <div className="dim small">
                    {detail.source.origin} · {t('{n} 字 · 加入于 {date}', { n: detail.source.content.length, date: fmtDate(detail.source.created_at) })}
                  </div>
                </div>
                <div className="row">
                  <Btn size="sm" variant="primary" onClick={() => go('ideate', { sourceId: detail.source.id })}>
                    {t('基于这份材料提问题')}
                  </Btn>
                  <Pill>{detail.source.kind.toUpperCase()}</Pill>
                </div>
              </div>

              <Tabs tabs={TABS.map((item) => ({ ...item, label: t(item.label) }))} value={tab} onChange={setTab} />

              {tab === 'summary' && (
                <div>
                  {artifact.summary ? (
                    <>
                      <div className="row-between" style={{ marginBottom: 10 }}>
                        <span className="dim small">{artifact.summary.createdAt ? fmtDate(artifact.summary.createdAt) : ''}</span>
                        <Provider provider={artifact.summary.provider} />
                      </div>
                      <p className="quote">{artifact.summary.payload.overview}</p>
                      <div className="term-chips" style={{ margin: '14px 0' }}>
                        {(artifact.summary.payload.terms || terms).slice(0, 12).map((term) => (
                          <span key={term} className="term">{term}</span>
                        ))}
                      </div>
                      <div>
                        {(artifact.summary.payload.outline || []).map((item, i) => (
                          <div key={i} className="knowledge-item">
                            <div className="knowledge-head">{i + 1}. {item.heading}</div>
                            <ul>
                              {item.points.map((p, j) => <li key={j}>{p}</li>)}
                            </ul>
                          </div>
                        ))}
                      </div>
                      <div className="row mt-12">
                        <Btn size="sm" onClick={() => analyze('summary')} loading={busy === 'summary'}>{t('重新生成')}</Btn>
                        <CopyBtn text={JSON.stringify(artifact.summary.payload, null, 2)} label={t('复制大纲')} />
                      </div>
                    </>
                  ) : (
                    <Empty title={t('还没有知识地图')} desc={t('系统会抽取关键句与术语，按主题切成可复习的块。')}
                      action={<Btn variant="primary" loading={busy === 'summary'} onClick={() => analyze('summary')}>{t('生成知识地图')}</Btn>} />
                  )}
                  <details className="raw">
                    <summary>{t('查看原始材料')}</summary>
                    <div>{detail.source.content}</div>
                  </details>
                </div>
              )}

              {tab === 'feynman' && (
                <div>
                  {artifact.feynman ? (
                    <>
                      <div className="row-between" style={{ marginBottom: 10 }}>
                        <Pill tone="accent">{t('费曼四步')}</Pill>
                        <Provider provider={artifact.feynman.provider} />
                      </div>
                      <div className="quote" style={{ marginBottom: 14 }}>{artifact.feynman.payload.oneLiner}</div>
                      <p style={{ fontSize: 13.5, lineHeight: 1.9 }}>{artifact.feynman.payload.plain}</p>
                      <div className="panel tight" style={{ background: 'var(--panel-2)', margin: '12px 0' }}>
                        <div className="small dim" style={{ marginBottom: 4 }}>{t('类比')}</div>
                        <div style={{ fontSize: 13 }}>{artifact.feynman.payload.analogy}</div>
                      </div>
                      <div className="panel-title" style={{ fontSize: 13, marginBottom: 8 }}>{t('能检验你是否真懂的追问')}</div>
                      <div className="list">
                        {(artifact.feynman.payload.gaps || []).map((g, i) => (
                          <div key={i} className="panel tight" style={{ background: 'rgba(245,184,97,0.05)', borderColor: 'rgba(245,184,97,0.2)' }}>
                            <div style={{ fontSize: 12.5, marginBottom: 6 }}>{g.question}</div>
                            <div className="dim small">{t('线索：{hint}', { hint: g.hint })}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <Empty title={t('还没有生成讲解')} desc={t('费曼法会先给你一份「说人话」的版本，再给出暴露漏洞的追问。')}
                      action={<Btn variant="primary" loading={busy === 'feynman'} onClick={() => analyze('feynman')}>{t('生成费曼讲解')}</Btn>} />
                  )}

                  <hr className="divider" />
                  <div className="panel-title" style={{ fontSize: 13, marginBottom: 6 }}>{t('现在轮到你讲一遍')}</div>
                  <p className="dim small">{t('不要看材料，用自己的话解释核心概念。系统会把你的表述与原文关键概念做覆盖比对。')}</p>
                  <textarea rows={6} value={explain} placeholder={t('假设你在给一个高中生讲这段内容…')}
                    onChange={(e) => setExplain(e.target.value)} style={{ marginTop: 8 }} />
                  <div className="row mt-8">
                    <Btn variant="primary" size="sm" loading={busy === 'explain'} onClick={submitExplain} disabled={explain.trim().length < 20}>
                      {t('检查我的理解')}
                    </Btn>
                    <span className="dim small">{t('{n} 字', { n: explain.trim().length })}</span>
                  </div>

                  {explainResult && (
                    <div className="panel tight mt-12" style={{ background: 'var(--panel-2)' }}>
                      <Gauge value={explainResult.ratio} label={t('覆盖度')} />
                      <p className="small muted" style={{ margin: '8px 0' }}>{explainResult.verdict}</p>
                      {explainResult.hints?.length > 0 && (
                        <>
                          <div className="small dim" style={{ marginBottom: 6 }}>{t('还缺这些关键概念：')}</div>
                          <div className="list">
                            {explainResult.hints.map((h) => (
                              <div key={h.term} style={{ fontSize: 12.5 }}>
                                <span className="pill amber">{h.term}</span>
                                <div className="dim" style={{ marginTop: 4 }}>{h.hint}</div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {detail.attempts?.length > 0 && (
                    <details className="raw">
                      <summary>{t('历史尝试（{n}）', { n: detail.attempts.length })}</summary>
                      <div className="list mt-8">
                        {detail.attempts.map((a) => (
                          <div key={a.id} className="list-row" style={{ cursor: 'default' }}>
                            <span className="small" style={{ maxWidth: '75%' }}>{a.text.slice(0, 80)}…</span>
                            <span className="pill teal">{Math.round(a.coverage)}%</span>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}

              {tab === 'first' && (
                <div>
                  {artifact.first ? (
                    <>
                      <div className="row-between" style={{ marginBottom: 12 }}>
                        <Pill tone="teal">{t('事实 → 假设 → 推理 → 质疑')}</Pill>
                        <Provider provider={artifact.first.provider} />
                      </div>
                      {[
                        ['基本事实（不可再拆）', artifact.first.payload.facts, 'teal'],
                        ['隐含假设（需要你验证）', artifact.first.payload.assumptions, 'amber'],
                        ['推理链条', artifact.first.payload.chain, 'accent'],
                        ['可以推翻结论的质疑', artifact.first.payload.challenge, 'red'],
                      ].map(([title, list, tone]) => (
                        <div key={title} style={{ marginBottom: 16 }}>
                          <div className="row" style={{ marginBottom: 6 }}>
                            <Pill tone={tone}>{t(title)}</Pill>
                          </div>
                          <div className="list">
                            {(list || []).map((item, i) => (
                              <div key={i} className="panel tight" style={{ background: 'var(--panel-2)', fontSize: 12.5 }}>
                                {title === '推理链条' ? <><span className="mono dim">{i + 1}.</span> {item}</> : item}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                      <Btn size="sm" onClick={() => analyze('first')} loading={busy === 'first'}>{t('重新拆解')}</Btn>
                    </>
                  ) : (
                    <Empty title={t('还没有拆解')} desc={t('把材料拆成事实、假设与推理链，才能知道结论到底靠什么站着。')}
                      action={<Btn variant="primary" loading={busy === 'first'} onClick={() => analyze('first')}>{t('用第一性原理拆解')}</Btn>} />
                  )}
                </div>
              )}

              {tab === 'cards' && (
                <div>
                  <div className="row-between" style={{ marginBottom: 10 }}>
                    <div className="panel-title" style={{ fontSize: 13 }}>{t('到期队列（全部材料）')}</div>
                    <Pill tone="amber">{t('{n} 张', { n: dueQueue.length })}</Pill>
                  </div>
                  {dueQueue.length ? (
                    <ReviewBox card={dueQueue[0]} busy={busy === 'review'} onGrade={(g) => gradeCard(dueQueue[0].id, g)} />
                  ) : (
                    <Empty title={t('队列已清空')} desc={t('今天到期的卡片都复习完了。新卡片会在 10 分钟后进入队列。')} />
                  )}

                  <hr className="divider" />
                  <div className="row-between" style={{ marginBottom: 10 }}>
                    <div className="panel-title" style={{ fontSize: 13 }}>{t('本材料卡片')}</div>
                    <div className="row">
                      <Pill>{t('{n} 张', { n: detail.cards.length })}</Pill>
                      <Btn size="sm" loading={busy === 'cards'} onClick={() => analyze('cards')}>{t('从材料生成')}</Btn>
                    </div>
                  </div>
                  {detail.cards.length ? (
                    <div className="list">
                      {detail.cards.map((c) => (
                        <div key={c.id} className="list-row" style={{ cursor: 'default' }}>
                          <div style={{ minWidth: 0 }}>
                            <div className="list-title" style={{ whiteSpace: 'normal' }}>{c.front}</div>
                            <div className="list-meta">
                              {t('间隔 {n} 天 · 难度系数 {ease} · {day}复习', { n: c.interval, ease: Number(c.ease).toFixed(2), day: fmtDay(c.due) })}
                            </div>
                          </div>
                          {new Date(c.due) <= new Date() ? <Pill tone="amber">{t('到期')}</Pill> : <Pill>{t('已排期')}</Pill>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty title={t('还没有卡片')} desc={t('从材料里抽填空卡片，按 SM-2 算法安排复习。')} />
                  )}
                  {nextCards.length > 0 && (
                    <div className="dim small mt-12">
                      {t('下一次复习：{day}（共 {n} 张待排期）', { day: fmtDay(nextCards[0].due), n: nextCards.length })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'quiz' && (
                <div>
                  {artifact.quiz ? (
                    <>
                      <div className="row-between" style={{ marginBottom: 12 }}>
                        <Pill tone="accent">{t('{n} 道单选题', { n: quiz.length })}</Pill>
                        <Provider provider={artifact.quiz.provider} />
                      </div>
                      {quiz.map((q, qi) => {
                        const picked = quizAnswers[qi];
                        return (
                          <div key={qi} className="panel tight" style={{ marginBottom: 12, background: 'var(--panel-2)' }}>
                            <div style={{ fontSize: 13, marginBottom: 10, lineHeight: 1.7 }}>
                              <span className="mono dim">{String(qi + 1).padStart(2, '0')}</span> {q.question}
                            </div>
                            {q.options.map((opt, oi) => {
                              const state = picked == null ? '' : oi === Number(q.answer) ? 'correct' : picked === oi ? 'wrong' : '';
                              return (
                                <button key={oi} type="button" className={`quiz-option ${state}`}
                                  onClick={() => setQuizAnswers((prev) => ({ ...prev, [qi]: oi }))}>
                                  {String.fromCharCode(65 + oi)}. {opt}
                                </button>
                              );
                            })}
                            {picked != null && (
                              <div className={`small mt-8 ${picked === Number(q.answer) ? '' : 'dim'}`}
                                style={{ color: picked === Number(q.answer) ? 'var(--green)' : 'var(--red)' }}>
                                {picked === Number(q.answer) ? t('正确。') : t('正确答案：{letter}。', { letter: String.fromCharCode(65 + Number(q.answer)) })} {q.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <Btn size="sm" onClick={() => analyze('quiz')} loading={busy === 'quiz'}>{t('重新出题')}</Btn>
                    </>
                  ) : (
                    <Empty title={t('还没有自测题')} desc={t('基于材料出单选题，错题会提示你回到原文哪一句。')}
                      action={<Btn variant="primary" loading={busy === 'quiz'} onClick={() => analyze('quiz')}>{t('生成自测题')}</Btn>} />
                  )}
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
