import React, { useEffect, useState } from 'react';
import { api, fmtDate } from '../api';
import { Btn, Panel, Pill, Stat, Empty } from '../components/UI';
import { Bars } from '../components/Charts';

const MODULES = [
  {
    id: 'learn',
    num: '01',
    title: '课程学习 · 打基础',
    desc: '上传课件、论文或网页，自动生成知识地图；用费曼法讲一遍、用第一性原理拆一遍，再按记忆曲线安排复习。',
    tag: '费曼 · 第一性原理 · SM-2',
  },
  {
    id: 'ideate',
    num: '02',
    title: '想法点子 · 问对问题',
    desc: '五步向导把“我觉得熬夜会影响学习”逼成一个含人群、暴露、对照、结局的可检验问题，并给出可测量性评分。',
    tag: '逐步引导 · 问题评分',
  },
  {
    id: 'design',
    num: '03',
    title: '实验设计 · 可执行',
    desc: '变量与操作化、样本量与功效、程序与统计计划逐项填写；导师式审查指出缺口，并直接检索 Crossref / OpenAlex 顶刊文献。',
    tag: '功效分析 · 权威文献',
  },
  {
    id: 'analyze',
    num: '04',
    title: '数据展示 · 出版级图',
    desc: '选数据集、挑图表模板、改 Python 代码，一键在本机执行并出图；R 代码可复制到 RStudio 运行。',
    tag: 'Python · R · Matplotlib',
  },
  {
    id: 'write',
    num: '05',
    title: '论文写作 · 你的语体',
    desc: '导入同领域多篇论文，自动提炼句长、语态、引用密度等写作特征，生成个性化模板；草稿实时对比诊断。',
    tag: '写作指纹 · 实时诊断',
  },
];

export default function Dashboard({ go, meta }) {
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/overview').then(setData).catch((e) => setError(e.message));
    api('/learn/stats').then(setStats).catch(() => {});
  }, []);

  const counts = data?.counts || {};

  return (
    <div>
      <div className="hero">
        <div className="eyebrow">UNDERGRADUATE RESEARCH OS</div>
        <h1>
          从一个模糊的念头，
          <br />
          走到一份能被审稿的研究。
        </h1>
        <p>
          ScholarFlow 把「学会 → 问对 → 设计 → 作证 → 写作」串成一条可追踪的流水线。
          每一步都有具体的产出物，而不是停留在聊天记录里。
        </p>
        <div className="row">
          <Btn variant="primary" onClick={() => go('learn')}>进入课程学习</Btn>
          <Btn onClick={() => go('ideate')}>打磨一个研究问题</Btn>
          <Btn variant="ghost" onClick={() => go('design')}>继续实验设计</Btn>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <Pill tone={meta?.mode === 'llm' ? 'green' : 'accent'}>
            {meta?.mode === 'llm' ? `大模型引擎 · ${meta.model}` : '本地规则引擎（可离线）'}
          </Pill>
          <span className="dim small">所有数据保存在本机 SQLite，不上传云端</span>
        </div>
      </div>

      {error && <Panel><span style={{ color: 'var(--red)' }}>{error}</span></Panel>}

      <div className="grid grid-stats" style={{ marginBottom: 16 }}>
        <Stat label="今日待复习" value={counts.due ?? '—'} suffix="张" tone={counts.due ? 'var(--amber)' : undefined} />
        <Stat label="记忆卡片" value={counts.cards ?? '—'} suffix="张" />
        <Stat label="学习材料" value={counts.sources ?? '—'} suffix="份" />
        <Stat label="研究问题" value={counts.ideas ?? '—'} suffix="个" />
        <Stat label="实验方案" value={counts.protocols ?? '—'} suffix="份" />
        <Stat label="理解覆盖度" value={data?.avgCoverage ?? 0} suffix="%" />
      </div>

      <div className="grid grid-3" style={{ marginBottom: 16 }}>
        {MODULES.map((m) => (
          <div key={m.id} className="module-card" onClick={() => go(m.id)} role="button" tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && go(m.id)}>
            <div className="row-between">
              <span className="module-num">{m.num}</span>
              <Pill>{m.tag}</Pill>
            </div>
            <h3>{m.title}</h3>
            <p>{m.desc}</p>
          </div>
        ))}
        <div className="module-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
          <div className="module-num">FLOW</div>
          <div className="flow" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
            <span><b>学会</b> → 材料变知识地图</span>
            <span><b>问对</b> → 模糊想法变问题</span>
            <span><b>设计</b> → 问题变可执行方案</span>
            <span><b>作证</b> → 数据变成图</span>
            <span><b>写作</b> → 图与结论变成论文</span>
          </div>
          <div className="small dim">每个模块的产出会自动流向下一个模块。</div>
        </div>
      </div>

      <div className="grid grid-2">
        <Panel title="今日复习" subtitle="按遗忘曲线排期，答不上的卡片会立刻回到队列" extra={
          <Btn size="sm" variant="primary" onClick={() => go('learn')}>去复习</Btn>
        }>
          {counts.due ? (
            <div>
              <div className="stat-value" style={{ fontSize: 34 }}>{counts.due}<small>张卡片到期</small></div>
              <p className="small muted mb-0">
                建议先用 10 分钟完成到期卡片，再开始新材料。连续复习比一次性背完更有效。
              </p>
              <div className="row mt-12">
                <Pill tone="amber">到期即复习</Pill>
                <span className="dim small">复习结果会用 SM-2 算法调整下一次间隔</span>
              </div>
            </div>
          ) : (
            <Empty
              title="今天没有到期卡片"
              desc="去课程学习模块生成卡片，系统会按 1 / 3 / 7 / 15 天的节奏为你排期。"
              action={<Btn size="sm" onClick={() => go('learn')}>创建学习材料</Btn>}
            />
          )}
          {stats?.upcoming?.length > 0 && (
            <div className="mt-16">
              <div className="small dim" style={{ marginBottom: 4 }}>未来复习排期（SM-2 自动推算）</div>
              <Bars data={stats.upcoming.map((d) => ({ label: String(d.day).slice(5), value: d.n }))} unit=" 张" />
              <div className="dim small mt-8">
                卡片库共 {stats.total} 张，其中 {stats.learned} 张已至少复习一次；费曼复述平均覆盖度 {stats.avgCoverage}%。
              </div>
            </div>
          )}
        </Panel>

        <Panel title="最近动态" subtitle="你在平台上的产出会自动汇总">
          {data?.recent?.length ? (
            <div className="list">
              {data.recent.map((r, i) => (
                <div key={`${r.type}-${i}`} className="list-row" style={{ cursor: 'default' }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="list-title">{r.title}</div>
                    <div className="list-meta">{r.type}</div>
                  </div>
                  <span className="dim small">{fmtDate(r.at)}</span>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="还没有记录" desc="从任意一个模块开始，产出会出现在这里。" />
          )}
        </Panel>
      </div>
    </div>
  );
}
