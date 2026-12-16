import React, { useEffect, useState } from 'react';
import { api, fmtDate } from '../api';
import { Btn, Panel, Pill, Empty, Field, ScoreBar, CopyBtn, Tabs } from '../components/UI';
import { useNotify } from '../App';
import { useI18n } from '../i18n';

const STEPS = [
  {
    id: 0,
    name: '现象',
    title: '你观察到了什么反常？',
    desc: '先不要写“我想研究 X”。写清楚：谁、在什么情境下、出现了什么与预期不符的结果。',
    fields: ['domain', 'phenomenon'],
    main: 'phenomenon',
  },
  {
    id: 1,
    name: '对象',
    title: '这个现象发生在谁身上？',
    desc: '人群要能被抽样：年龄段、身份、纳入与排除标准。范围过大是本科生选题最常见的失败原因。',
    fields: ['population'],
    main: 'population',
  },
  {
    id: 2,
    name: '对照',
    title: '和什么相比？',
    desc: '没有对照就没有“影响”。写下你要比较的两组条件，以及自变量的具体操纵方式。',
    fields: ['exposure', 'comparison'],
    main: 'exposure',
  },
  {
    id: 3,
    name: '结局',
    title: '“变好了”用什么数值体现？',
    desc: '结局必须可测量：量表分数、反应时、浓度、正确率。同时想清楚测量时间窗。',
    fields: ['outcome'],
    main: 'outcome',
  },
  {
    id: 4,
    name: '机制',
    title: '为什么会这样？有什么价值？',
    desc: '给出一个可以被检验的机制猜测，并说明如果结论成立，谁会用得上它。',
    fields: ['mechanism', 'significance', 'constraints'],
    main: 'mechanism',
  },
];

const EMPTY = {
  domain: '', phenomenon: '', population: '', exposure: '', comparison: '',
  outcome: '', mechanism: '', significance: '', constraints: '',
};

const FIELDS = [
  ['domain', '所属领域', '例如：心理学 / 认知神经科学'],
  ['phenomenon', '观察到的现象', '例如：我发现同学在连续熬夜后更容易在选择题上“看错题干”，而且这种情况在需要抑制冲动选项时更明显。'],
  ['population', '研究对象', '例如：18—25 岁在校本科生，排除有睡眠障碍或正在服用精神类药物者'],
  ['exposure', '自变量 / 暴露', '例如：连续 3 晚睡眠限制至 5 小时（用活动记录仪客观记录）'],
  ['comparison', '对照条件', '例如：同周期正常睡眠（≥7.5 小时）'],
  ['outcome', '结局指标', '例如：Go/No-Go 任务的 No-Go 正确率（%）与反应时（ms）'],
  ['mechanism', '可能的机制', '例如：睡眠剥夺降低前额叶代谢，而抑制控制依赖前额叶'],
  ['significance', '研究意义', '例如：为高校作息干预与考试安排提供依据'],
  ['constraints', '时间与资源约束', '例如：校内睡眠实验室可用，单次实验 4 小时，6 周内可完成招募'],
];

export default function Ideate({ go, params }) {
  const { t } = useI18n();
  const notify = useNotify();
  const [ideas, setIdeas] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState(0);
  const [lint, setLint] = useState(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(null);
  const [view, setView] = useState('wizard');
  const [sources, setSources] = useState([]);
  const [sourceId, setSourceId] = useState(params?.sourceId ? Number(params.sourceId) : '');
  const [quickText, setQuickText] = useState('');
  const [quickBusy, setQuickBusy] = useState('');

  const loadIdeas = () => api('/ideas').then((d) => setIdeas(d.ideas)).catch((e) => notify(e.message, 'error'));

  useEffect(() => { loadIdeas(); }, []); // eslint-disable-line

  useEffect(() => {
    api('/learn/sources')
      .then((d) => setSources(d.sources || []))
      .catch(() => setSources([]));
  }, []);

  useEffect(() => {
    if (!params?.sourceId) return;
    setSourceId(Number(params.sourceId));
    setView('quick');
  }, [params?.sourceId]);

  useEffect(() => {
    const value = form[STEPS[step].main] || '';
    const timer = setTimeout(() => {
      api('/ideas/lint', { method: 'POST', body: { step: STEPS[step].main, value } })
        .then(setLint)
        .catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [form, step]);

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const generate = async () => {
    try {
      setBusy(true);
      const data = await api('/ideas', { method: 'POST', body: form });
      setActive(data.idea);
      setView('detail');
      setForm(EMPTY);
      setStep(0);
      if (data.warning) notify(data.warning, 'error');
      else notify(t('研究问题已生成，并完成可测量性评分'));
      await loadIdeas();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const generateFromSource = async () => {
    if (!sourceId) return notify(t('请选择一份课程材料'), 'error');
    try {
      setQuickBusy('source');
      const data = await api('/ideas/from-source', { method: 'POST', body: { sourceId } });
      setActive(data.idea);
      setView('detail');
      if (data.warning) notify(data.warning, 'error');
      else notify(data.provider === 'llm' ? t('已从材料提炼研究问题') : t('已用规则引擎提炼研究问题'));
      await loadIdeas();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setQuickBusy('');
    }
  };

  const generateCustom = async () => {
    const text = quickText.trim();
    if (text.length < 8) return notify(t('请输入完整一些的研究问题'), 'error');
    try {
      setQuickBusy('custom');
      const data = await api('/ideas', { method: 'POST', body: { phenomenon: text, raw: text, title: '' } });
      setActive(data.idea);
      setView('detail');
      setQuickText('');
      if (data.warning) notify(data.warning, 'error');
      else notify(t('研究问题已生成，并完成可测量性评分'));
      await loadIdeas();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setQuickBusy('');
    }
  };

  const openIdea = (idea) => {
    setActive(idea);
    setView('detail');
  };

  const removeIdea = async (id) => {
    try {
      await api(`/ideas/${id}`, { method: 'DELETE' });
      if (active?.id === id) setActive(null);
      notify(t('已删除'));
      loadIdeas();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const current = STEPS[step];
  const previewQuestion = t('在{population}中，与{comparison}相比，{exposure}是否会改变{outcome}？', {
    population: form.population || t('〔研究对象〕'),
    comparison: form.comparison || t('〔对照条件〕'),
    exposure: form.exposure || t('〔自变量〕'),
    outcome: form.outcome || t('〔结局指标〕'),
  });
  const canGenerate = form.phenomenon.trim().length >= 10 && form.outcome.trim().length >= 4;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">STAGE 02 / 05 · QUESTION</div>
          <h1 className="page-title">{t('想法点子 · 把模糊的念头问成一个问题')}</h1>
          <p className="page-desc">
            {t('大多数本科课题失败，不是因为做不出来，而是因为一开始就没问清楚。这个模块用五步把你的直觉逼成含人群、暴露、对照、结局的可检验问题，并给出可测量性评分。')}
          </p>
        </div>
        <div className="row">
          <Pill tone="accent">{t('五步引导')}</Pill>
          <Pill tone="accent">{t('实时措辞检查')}</Pill>
          <Pill tone="accent">{t('五维评分')}</Pill>
        </div>
      </div>

      <div className="grid grid-side">
        <div className="col">
          <Panel title={t('我的研究问题')} subtitle={t('{n} 个', { n: ideas.length })}>
            {ideas.length ? (
              <div className="list scroll-y">
                {ideas.map((idea) => (
                  <div key={idea.id} className={`list-row ${active?.id === idea.id ? 'active' : ''}`}
                    onClick={() => openIdea(idea)} role="button" tabIndex={0}>
                    <div style={{ minWidth: 0 }}>
                      <div className="list-title">{idea.title}</div>
                      <div className="list-meta">
                        {fmtDate(idea.updatedAt)} · {t('综合 {score} 分', { score: idea.scores?.total ?? '—' })}
                      </div>
                    </div>
                    <button type="button" className="btn btn-sm btn-ghost"
                      onClick={(e) => { e.stopPropagation(); removeIdea(idea.id); }}>{t('删除')}</button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title={t('还没有保存的问题')} desc={t('完成右侧五步向导，第一个问题就会被记录在这里。')} />
            )}
          </Panel>

          <Panel title={t('为什么先问清楚')}>
            <ul className="small muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.9 }}>
              <li>{t('“熬夜影响学习”无法被反驳，也无法被测量。')}</li>
              <li>{t('加上人群、暴露剂量、对照与结局，它才变成一个实验。')}</li>
              <li>{t('问题越具体，样本量、统计方法与伦理审查都越容易通过。')}</li>
            </ul>
          </Panel>
        </div>

        <div className="col">
          <Panel>
            <Tabs
              tabs={[
                { id: 'wizard', label: t('五步向导') },
                { id: 'quick', label: t('从材料/自定义') },
                { id: 'detail', label: active ? t('问题详情') : t('问题详情（空）') },
              ]}
              value={view}
              onChange={setView}
            />

            {view === 'wizard' && (
              <div>
                <div className="step-line">
                  {STEPS.map((s) => (
                    <div key={s.id} className={`step-dot ${step >= s.id ? 'done' : ''}`} />
                  ))}
                </div>
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <Pill tone="accent">{t('第 {step} / 5 步 · {name}', { step: step + 1, name: t(current.name) })}</Pill>
                  <span className="dim small">{t('{n} 个字段', { n: current.fields.length })}</span>
                </div>
                <h3 style={{ fontSize: 17, margin: '10px 0 6px' }}>{t(current.title)}</h3>
                <p className="muted small" style={{ marginTop: 0 }}>{t(current.desc)}</p>

                {current.fields.map((key) => {
                  const meta = FIELDS.find(([k]) => k === key);
                  return (
                    <Field key={key} label={t(meta[1])} hint={meta[0] === current.main ? t(meta[2]) : undefined}>
                      <textarea
                        rows={key === 'phenomenon' ? 5 : 3}
                        value={form[key]}
                        placeholder={t(meta[2])}
                        onChange={(e) => update(key, e.target.value)}
                      />
                    </Field>
                  );
                })}

                {lint?.tips?.length > 0 && (
                  <div className="panel tight" style={{ background: 'rgba(245,184,97,0.06)', borderColor: 'rgba(245,184,97,0.22)' }}>
                    <div className="small" style={{ color: 'var(--amber)', marginBottom: 6 }}>{t('实时检查')}</div>
                    <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                      {lint.tips.map((tip, i) => <li key={i}>{tip}</li>)}
                    </ul>
                    <div className="dim small" style={{ marginTop: 6 }}>{lint.hint}</div>
                  </div>
                )}

                {step === 4 && (
                  <div className="panel tight mt-12" style={{ background: 'var(--panel-2)' }}>
                    <div className="small dim" style={{ marginBottom: 4 }}>{t('问题预览')}</div>
                    <div style={{ fontSize: 13.5, lineHeight: 1.8 }}>{previewQuestion}</div>
                  </div>
                )}

                <div className="row mt-16">
                  <Btn onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>{t('上一步')}</Btn>
                  {step < 4 ? (
                    <Btn variant="primary" onClick={() => setStep((s) => Math.min(4, s + 1))}>{t('下一步')}</Btn>
                  ) : (
                    <Btn variant="primary" loading={busy} onClick={generate} disabled={!canGenerate}>{t('生成研究问题并评分')}</Btn>
                  )}
                  <span className="dim small">{t('生成后会自动记录，并可直接进入实验设计')}</span>
                </div>
              </div>
            )}

            {view === 'quick' && (
              <div>
                <div className="panel-title" style={{ fontSize: 13, marginBottom: 8 }}>{t('从课程材料提炼问题')}</div>
                <p className="dim small" style={{ marginTop: 0 }}>{t('优先使用材料的知识地图摘要；尚未生成时直接读取材料原文。')}</p>
                {sources.length ? (
                  <>
                    <Field label={t('选择课程材料')}>
                      <select value={sourceId} onChange={(e) => setSourceId(Number(e.target.value) || '')}>
                        <option value="">{t('请选择一份课程材料')}</option>
                        {sources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                      </select>
                    </Field>
                    <Btn variant="primary" loading={quickBusy === 'source'} disabled={!sourceId} onClick={generateFromSource}>
                      {t('从材料提炼研究问题')}
                    </Btn>
                  </>
                ) : (
                  <Empty title={t('还没有课程材料')} desc={t('先到「课程学习」上传材料，或直接在下方输入问题。')}
                    action={<Btn size="sm" onClick={() => go('learn')}>{t('去课程学习')}</Btn>} />
                )}

                <hr className="divider" />

                <div className="panel-title" style={{ fontSize: 13, marginBottom: 8 }}>{t('直接输入研究问题')}</div>
                <Field label={t('自定义问题')} hint={t('可以只写一句初步问题，系统会补全人群、对照与结局')}>
                  <textarea rows={4} value={quickText}
                    placeholder={t('例如：睡眠不足是否会让大学生在需要抑制冲动的选择题上更容易出错？')}
                    onChange={(e) => setQuickText(e.target.value)} />
                </Field>
                <Btn variant="primary" loading={quickBusy === 'custom'} disabled={quickText.trim().length < 8} onClick={generateCustom}>
                  {t('生成并评分')}
                </Btn>
              </div>
            )}

            {view === 'detail' && (
              active ? (
                <div>
                  <div className="row-between" style={{ marginBottom: 8 }}>
                    <Pill tone="teal">{active.domain || t('未填写领域')}</Pill>
                    <span className="dim small">{fmtDate(active.updatedAt)}</span>
                  </div>
                  <h3 style={{ fontSize: 17, lineHeight: 1.6, margin: '4px 0 12px' }}>{active.structured?.question}</h3>
                  <div className="row" style={{ marginBottom: 14 }}>
                    <CopyBtn text={active.structured?.question || ''} label={t('复制问题')} />
                    <Btn size="sm" variant="primary" onClick={() => go('design', { ideaId: active.id })}>{t('去设计实验')}</Btn>
                  </div>

                  <div className="grid grid-2">
                    <div>
                      <div className="panel-title" style={{ fontSize: 13, marginBottom: 10 }}>{t('五维评分')}</div>
                      <ScoreBar label={t('具体性')} value={active.scores?.specificity ?? 0} />
                      <ScoreBar label={t('可测量性')} value={active.scores?.measurability ?? 0} />
                      <ScoreBar label={t('新颖性')} value={active.scores?.novelty ?? 0} />
                      <ScoreBar label={t('可行性')} value={active.scores?.feasibility ?? 0} />
                      <ScoreBar label={t('重要性')} value={active.scores?.significance ?? 0} />
                      <div className="divider" />
                      <ScoreBar label={t('综合')} value={active.scores?.total ?? 0} />
                    </div>
                    <div>
                      <div className="panel-title" style={{ fontSize: 13, marginBottom: 10 }}>{t('结构化要素')}</div>
                      <dl className="kv">
                        <dt>{t('研究对象')}</dt><dd>{active.structured?.population || '—'}</dd>
                        <dt>{t('自变量')}</dt><dd>{active.structured?.exposure || '—'}</dd>
                        <dt>{t('对照')}</dt><dd>{active.structured?.comparison || '—'}</dd>
                        <dt>{t('结局')}</dt><dd>{active.structured?.outcome || '—'}</dd>
                        <dt>{t('机制')}</dt><dd>{active.structured?.mechanism || '—'}</dd>
                        <dt>{t('可行性')}</dt><dd>{active.structured?.feasibility || '—'}</dd>
                      </dl>
                    </div>
                  </div>

                  {active.structured?.gaps?.length > 0 && (
                    <div className="panel tight mt-12" style={{ background: 'rgba(240,113,120,0.05)', borderColor: 'rgba(240,113,120,0.2)' }}>
                      <div className="small" style={{ color: 'var(--red)', marginBottom: 6 }}>{t('还需要补齐')}</div>
                      <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                        {active.structured.gaps.map((g, i) => <li key={i}>{g}</li>)}
                      </ul>
                    </div>
                  )}

                  {active.scores?.notes?.length > 0 && (
                    <div className="mt-12">
                      <div className="small dim" style={{ marginBottom: 6 }}>{t('评分理由')}</div>
                      <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                        {active.scores.notes.map((n, i) => <li key={i}>{n}</li>)}
                      </ul>
                    </div>
                  )}

                  <div className="quote mt-12">{t('下一步：{next}', { next: active.structured?.next })}</div>
                </div>
              ) : (
                <Empty title={t('还没有选中的问题')} desc={t('先在向导里完成五步，或在左侧选择一个问题。')} />
              )
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
