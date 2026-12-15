import React, { useEffect, useState } from 'react';
import { api, fmtDate } from '../api';
import { Btn, Panel, Pill, Stat, Empty } from '../components/UI';
import { Bars } from '../components/Charts';
import { useI18n } from '../i18n';

const STAGES = [
  {
    id: 'learn',
    num: '01',
    brief: '把课件变成可复习的结构',
    verb: '学会',
    title: '课程学习 · 打基础',
    key: 'sources',
    unit: '份材料',
    desc: '把课件或论文变成知识地图，再用费曼复述和记忆卡片把理解钉住。',
    tag: '费曼 · 第一性原理 · SM-2',
  },
  {
    id: 'ideate',
    num: '02',
    brief: '五步把直觉变成问题',
    verb: '问对',
    title: '想法点子 · 问对问题',
    key: 'ideas',
    unit: '个问题',
    desc: '五步把你的直觉逼成一个含人群、暴露、对照、结局的可检验问题，并给出评分与缺口。',
    tag: '五步向导 · 五维评分',
  },
  {
    id: 'design',
    num: '03',
    brief: '补齐变量、样本量与统计',
    verb: '设计',
    title: '实验设计 · 可执行',
    key: 'protocols',
    unit: '份方案',
    desc: '写清变量、样本量与统计计划；审查会指出无法重复的地方，并直连权威文献。',
    tag: '功效分析 · 协议审查',
  },
  {
    id: 'analyze',
    num: '04',
    brief: '用代码画出可发表的图',
    verb: '作证',
    title: '数据展示 · 出版级图',
    key: 'runs',
    unit: '次绘图',
    desc: '上传 CSV，选模板、改 Python 代码，在本机直接跑出可放进论文的图。',
    tag: 'Python · R · Matplotlib',
  },
  {
    id: 'write',
    num: '05',
    brief: '按领域语感改写草稿',
    verb: '写作',
    title: '论文写作 · 你的语体',
    key: 'drafts',
    unit: '份草稿',
    desc: '用同领域多篇论文提炼写作指纹，生成模板，再把草稿逐项对照。',
    tag: '写作指纹 · 实时诊断',
  },
];

export default function Dashboard({ go, meta, counts = {} }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/overview').then(setData).catch((e) => setError(e.message));
    api('/learn/stats').then(setStats).catch(() => {});
  }, []);

  const doneCount = STAGES.filter((s) => (counts[s.key] || 0) > 0).length;
  const current = STAGES.find((s) => (counts[s.key] || 0) === 0) || STAGES[4];
  const due = counts.due || 0;

  return (
    <div>
      <section className="hero">
        <div className="hero-inner">
          <div>
            <div className="eyebrow">Research protocol · 00—05</div>
            <h1>
              {t('把一份课件，')}
              <br />
              {t('推成一篇论文。')}
            </h1>
            <p>
              {t('五个阶段，每一步都留下能继续用的产物：知识地图、可检验的问题、实验方案、出版级图表、写作指纹。')}
              {' '}
              {t('平台按真实进度点亮流程，而不是给你一个空白的对话框。')}
            </p>
            <div className="row">
              <Btn variant="primary" onClick={() => go(current.id)}>
                {t('继续：{verb}', { verb: t(current.verb) })}
              </Btn>
              {due > 0 ? (
                <Btn variant="teal" onClick={() => go('learn')}>{t('复习 {n} 张到期卡片', { n: due })}</Btn>
              ) : (
                <Btn variant="ghost" onClick={() => go('ideate')}>{t('先打磨一个问题')}</Btn>
              )}
            </div>
            <div className="hero-note">
              <span className={`pill ${meta?.mode === 'llm' ? 'green' : 'accent'}`}>
                {meta?.mode === 'llm' ? t('大模型 · {model}', { model: meta.model }) : t('本地规则引擎')}
              </span>
              <span>{t('数据保存在本机，不上传云端')}</span>
            </div>
          </div>

          <aside className="hero-aside">
            <div className="hero-aside-label">Flow status</div>
            <strong>{t('{n} / 5 阶段已有产出', { n: doneCount })}</strong>
            <dl className="kv">
              <dt>{t('待复习')}</dt>
              <dd>{due} {t('张卡片')}</dd>
              <dt>{t('当前阶段')}</dt>
              <dd>{t(current.verb)}</dd>
              <dt>{t('累计运行')}</dt>
              <dd>{counts.runs || 0} {t('次绘图')}</dd>
            </dl>
            <div className="dim small">{t('下一步建议：{desc}', { desc: t(current.desc) })}</div>
          </aside>
        </div>

        <div className="protocol" role="list" aria-label={t('研究流程')}>
          {STAGES.map((stage) => {
            const value = counts[stage.key] || 0;
            const state = value > 0 ? 'done' : 'todo';
            return (
              <button
                key={stage.id}
                type="button"
                role="listitem"
                className="protocol-stage"
                data-state={state}
                onClick={() => go(stage.id)}
              >
                <span className="stage-head">
                  <span className="stage-dot" aria-hidden="true" />
                  <span className="stage-num">{stage.num}</span>
                </span>
                <span className="stage-name">{t(stage.verb)}</span>
                <span className="stage-meta">
                  {value > 0 ? `${value} ${t(stage.unit)}` : t('尚未开始')}
                </span>
                <span className="stage-desc">{t(stage.brief)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {error && <Panel><span style={{ color: 'var(--red)' }}>{error}</span></Panel>}

      <div className="grid grid-stats" style={{ marginBottom: 16 }}>
        <Stat label={t('待复习')} value={counts.due ?? '—'} suffix={t('张')} tone={due ? 'var(--warn)' : undefined} />
        <Stat label={t('记忆卡片')} value={counts.cards ?? '—'} suffix={t('张')} />
        <Stat label={t('学习材料')} value={counts.sources ?? '—'} suffix={t('份')} />
        <Stat label={t('研究问题')} value={counts.ideas ?? '—'} suffix={t('个')} />
        <Stat label={t('实验方案')} value={counts.protocols ?? '—'} suffix={t('份')} />
        <Stat label={t('理解覆盖')} value={data?.avgCoverage ?? 0} suffix="%" />
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <Panel
          title={t('复习排期')}
          subtitle={t('SM-2 根据每次评分推算下一次到期日')}
          extra={<Btn size="sm" variant="primary" onClick={() => go('learn')}>{t('去复习')}</Btn>}
        >
          {stats?.upcoming?.length > 0 ? (
            <div>
              <Bars data={stats.upcoming.map((d) => ({ label: String(d.day).slice(5), value: d.n }))} unit={` ${t('张')}`} />
              <div className="dim small mt-12">
                {t('卡片库 {total} 张，其中 {learned} 张已复习至少一次；费曼复述平均覆盖度 {avg}%。', { total: stats.total, learned: stats.learned, avg: stats.avgCoverage })}
              </div>
            </div>
          ) : (
            <Empty
              title={t('暂无排期数据')}
              desc={t('生成一批卡片并复习一次，这里会出现未来两周的到期分布。')}
              action={<Btn size="sm" onClick={() => go('learn')}>{t('创建学习材料')}</Btn>}
            />
          )}
        </Panel>

        <Panel title={t('最近动态')} subtitle={t('各阶段的产出会汇总到这里')}>
          {data?.recent?.length ? (
            <div className="list">
              {data.recent.map((r, i) => (
                <div key={`${r.type}-${i}`} className="list-row" style={{ cursor: 'default' }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="list-title">{r.title}</div>
                    <div className="list-meta">{t(r.type)}</div>
                  </div>
                  <span className="dim small mono">{fmtDate(r.at)}</span>
                </div>
              ))}
            </div>
          ) : (
            <Empty title={t('还没有记录')} desc={t('从任意一个阶段开始，产出会出现在这里。')} />
          )}
        </Panel>
      </div>
    </div>
  );
}
