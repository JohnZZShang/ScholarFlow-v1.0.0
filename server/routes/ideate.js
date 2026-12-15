import { Router } from 'express';
import { all, one, run, now, json } from '../db.js';
import { aiJSON } from '../ai/provider.js';
import { prompts } from '../ai/prompts.js';
import { structureIdea, scoreIdea, coachIdeaStep } from '../ai/mock.js';
import { clip } from '../lib/text.js';
import { saveArtifact } from '../lib/workspace.js';

export const ideateRouter = Router();

const SCORE_LABELS = {
  specificity: '具体性',
  measurability: '可测量性',
  novelty: '新颖性',
  feasibility: '可行性',
  significance: '重要性',
  total: '综合',
};

const ideaMarkdown = (idea) => {
  const s = idea.structured || {};
  const scores = idea.scores || {};
  return [
    `# ${idea.title}`,
    '',
    `- 领域：${idea.domain || '未填写'}`,
    `- 创建时间：${idea.createdAt}`,
    '',
    '## 研究问题',
    s.question || '（待补充）',
    '',
    '## 研究对象',
    s.population || '（待补充）',
    '',
    '## 自变量 / 暴露',
    s.exposure || '（待补充）',
    '',
    '## 因变量 / 结局',
    s.outcome || '（待补充）',
    '',
    '## 对照条件',
    s.comparison || '（待补充）',
    '',
    '## 可能机制',
    s.mechanism || '（待补充）',
    '',
    '## 研究意义',
    s.significance || '（待补充）',
    '',
    '## 可行性',
    s.feasibility || '（待补充）',
    '',
    '## 下一步',
    s.next || '（待补充）',
    '',
    '## 研究缺口',
    ...(Array.isArray(s.gaps) && s.gaps.length ? s.gaps.map((g) => `- ${g}`) : ['- 暂无']),
    '',
    '## 问题质量评分',
    ...Object.keys(SCORE_LABELS)
      .filter((k) => typeof scores[k] === 'number')
      .map((k) => `- ${SCORE_LABELS[k]}：${Math.round(scores[k])}`),
    '',
    `> 由 ScholarFlow 生成 · ${new Date().toLocaleString('zh-CN')}`,
  ].join('\n');
};

const buildTitle = (structured) => {
  const exposure = clip(structured.exposure || '', 16);
  const outcome = clip(structured.outcome || '', 16);
  if (exposure && outcome) return `${exposure}对${outcome}的影响`;
  return clip(structured.question || '未命名研究问题', 30);
};

const parseIdea = (row) => ({
  id: row.id,
  title: row.title,
  domain: row.domain,
  raw: row.raw,
  structured: json(row.structured, {}),
  scores: json(row.scores, {}),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

ideateRouter.get('/', (req, res) => {
  res.json({ ideas: all('SELECT * FROM ideas ORDER BY id DESC').map(parseIdea) });
});

ideateRouter.get('/:id', (req, res) => {
  const row = one('SELECT * FROM ideas WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '问题不存在' });
  res.json({ idea: parseIdea(row) });
});

ideateRouter.delete('/:id', (req, res) => {
  run('DELETE FROM ideas WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

ideateRouter.post('/', async (req, res) => {
  const payload = req.body || {};
  const idea = {
    phenomenon: String(payload.phenomenon || '').trim(),
    population: String(payload.population || '').trim(),
    exposure: String(payload.exposure || '').trim(),
    outcome: String(payload.outcome || '').trim(),
    comparison: String(payload.comparison || '').trim(),
    mechanism: String(payload.mechanism || '').trim(),
    significance: String(payload.significance || '').trim(),
    constraints: String(payload.constraints || '').trim(),
    domain: String(payload.domain || '').trim(),
    raw: String(payload.raw || '').trim(),
  };
  if (!idea.phenomenon) return res.status(400).json({ error: '请先描述你观察到的现象' });

  const fallback = () => ({ ...structureIdea(idea), scores: scoreIdea(idea) });
  const result = await aiJSON({ ...prompts.idea(idea), fallback, temperature: 0.4, module: 'ideate' });
  const data = result.data || {};
  const base = fallback();
  const structured = {
    question: data.question || base.question,
    population: data.population || idea.population,
    exposure: data.exposure || idea.exposure,
    outcome: data.outcome || idea.outcome,
    comparison: data.comparison || idea.comparison,
    mechanism: data.mechanism || idea.mechanism,
    significance: data.significance || idea.significance,
    feasibility: data.feasibility || idea.constraints,
    next: data.next || base.next,
    gaps: Array.isArray(data.gaps) ? data.gaps : base.gaps,
  };
  const scores = data.scores && typeof data.scores === 'object' ? { ...scoreIdea(idea), ...data.scores } : scoreIdea(idea);
  const title = (payload.title || '').trim() || buildTitle(structured);
  const stamp = now();
  const inserted = run(
    'INSERT INTO ideas (title, domain, raw, structured, scores, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    title,
    idea.domain,
    idea.raw,
    JSON.stringify(structured),
    JSON.stringify(scores),
    stamp,
    stamp,
  );
  const parsed = parseIdea(one('SELECT * FROM ideas WHERE id = ?', inserted.lastInsertRowid));
  const savedPath = saveArtifact('ideate', '', `${parsed.title}.md`, ideaMarkdown(parsed));
  res.status(201).json({
    idea: parsed,
    provider: result.provider,
    warning: result.warning,
    savedPath,
  });
});

ideateRouter.post('/lint', (req, res) => {
  const { step = 'phenomenon', value = '' } = req.body || {};
  res.json(coachIdeaStep(step, value));
});
