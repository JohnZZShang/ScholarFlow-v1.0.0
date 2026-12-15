import { Router } from 'express';
import { all, one, run, now, json } from '../db.js';
import { aiJSON } from '../ai/provider.js';
import { prompts } from '../ai/prompts.js';
import { coachProtocol } from '../ai/mock.js';
import { searchLiterature } from '../lib/literature.js';
import { powerAnalysis } from '../lib/stats.js';
import { clip } from '../lib/text.js';
import { saveArtifact } from '../lib/workspace.js';

export const designRouter = Router();

const emptyContent = () => ({
  background: '',
  hypothesis: '',
  variables: { iv: '', dv: '', controls: '', operationalization: '' },
  design: { type: '随机对照实验', participants: '', procedure: '', analysis: '', ethics: '' },
  materials: '',
  risks: '',
  timeline: '',
});

const parseProtocol = (row) => ({
  id: row.id,
  ideaId: row.idea_id,
  title: row.title,
  content: json(row.content, emptyContent()),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const protocolMarkdown = (title, c) =>
  [
    `# ${title}`,
    '',
    '## 0. 研究背景',
    c.background || '（待填写）',
    '',
    '## 1. 研究假设',
    c.hypothesis || '（待填写）',
    '',
    '## 2. 变量与操作化',
    `- 自变量：${c.variables?.iv || '（待填写）'}`,
    `- 因变量：${c.variables?.dv || '（待填写）'}`,
    `- 控制变量：${c.variables?.controls || '（待填写）'}`,
    `- 操作化定义：${c.variables?.operationalization || '（待填写）'}`,
    '',
    '## 3. 研究设计',
    `- 设计类型：${c.design?.type || '（待填写）'}`,
    `- 参与者与样本量：${c.design?.participants || '（待填写）'}`,
    `- 实验程序：${c.design?.procedure || '（待填写）'}`,
    `- 统计分析：${c.design?.analysis || '（待填写）'}`,
    `- 伦理审查：${c.design?.ethics || '（待填写）'}`,
    '',
    '## 4. 材料与工具',
    c.materials || '（待填写）',
    '',
    '## 5. 风险与应对',
    c.risks || '（待填写）',
    '',
    '## 6. 时间线',
    c.timeline || '（待填写）',
    '',
    `> 由 ScholarFlow 导出 · ${new Date().toLocaleString('zh-CN')}`,
  ].join('\n');

designRouter.get('/protocols', (req, res) => {
  const rows = all('SELECT * FROM protocols ORDER BY id DESC').map((row) => {
    const idea = row.idea_id ? one('SELECT title FROM ideas WHERE id = ?', row.idea_id) : null;
    return { id: row.id, title: row.title, ideaId: row.idea_id, ideaTitle: idea?.title || null, updatedAt: row.updated_at };
  });
  res.json({ protocols: rows });
});

designRouter.get('/protocols/:id', (req, res) => {
  const row = one('SELECT * FROM protocols WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '方案不存在' });
  const idea = row.idea_id ? one('SELECT * FROM ideas WHERE id = ?', row.idea_id) : null;
  res.json({
    protocol: parseProtocol(row),
    idea: idea ? { id: idea.id, title: idea.title, structured: json(idea.structured, {}) } : null,
  });
});

designRouter.post('/protocols', (req, res) => {
  const { ideaId, title } = req.body || {};
  const idea = ideaId ? one('SELECT * FROM ideas WHERE id = ?', Number(ideaId)) : null;
  const structured = idea ? json(idea.structured, {}) : {};
  const content = emptyContent();
  if (structured.question) {
    content.hypothesis = `与${structured.comparison || '对照条件'}相比，${structured.exposure || '自变量'}会改变${structured.outcome || '结局指标'}。`;
    content.variables.iv = structured.exposure || '';
    content.variables.dv = structured.outcome || '';
    content.design.participants = structured.population || '';
  }
  const stamp = now();
  const inserted = run(
    'INSERT INTO protocols (idea_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    idea ? idea.id : null,
    (title || '').trim() || (idea ? `方案：${clip(idea.title, 40)}` : '未命名实验方案'),
    JSON.stringify(content),
    stamp,
    stamp,
  );
  res.status(201).json({ protocol: parseProtocol(one('SELECT * FROM protocols WHERE id = ?', inserted.lastInsertRowid)) });
});

designRouter.put('/protocols/:id', (req, res) => {
  const row = one('SELECT * FROM protocols WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '方案不存在' });
  const { title, content } = req.body || {};
  run(
    'UPDATE protocols SET title = ?, content = ?, updated_at = ? WHERE id = ?',
    (title || row.title).trim(),
    JSON.stringify(content ?? json(row.content, emptyContent())),
    now(),
    row.id,
  );
  const updated = one('SELECT * FROM protocols WHERE id = ?', row.id);
  const savedPath = saveArtifact(
    'design',
    '',
    `${updated.title}.md`,
    protocolMarkdown(updated.title, json(updated.content, emptyContent())),
  );
  res.json({ protocol: parseProtocol(updated), savedPath });
});

designRouter.delete('/protocols/:id', (req, res) => {
  run('DELETE FROM protocols WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

designRouter.post('/protocols/:id/coach', async (req, res) => {
  const row = one('SELECT * FROM protocols WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '方案不存在' });
  const content = json(row.content, emptyContent());
  const result = await aiJSON({ ...prompts.protocol(content), fallback: () => coachProtocol(content), module: 'design' });
  res.json({ review: result.data, provider: result.provider, warning: result.warning });
});

designRouter.get('/protocols/:id/export', (req, res) => {
  const row = one('SELECT * FROM protocols WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '方案不存在' });
  const c = json(row.content, emptyContent());
  const md = protocolMarkdown(row.title, c);
  const savedPath = saveArtifact('design', '', `${row.title}.md`, md);
  res.json({ markdown: md, filename: `${row.title.replace(/[\\/:*?"<>|]/g, '_')}.md`, savedPath });
});

designRouter.post('/literature', async (req, res, next) => {
  try {
    const { query, source = 'crossref', limit = 8 } = req.body || {};
    const results = await searchLiterature(query, { source, limit: Number(limit) });
    res.json({ results, source });
  } catch (err) {
    if (err.name === 'AbortError' || /fetch failed|ENOTFOUND|EAI_AGAIN/.test(err.message)) {
      return res.status(502).json({ error: '无法连接文献数据库，请检查网络后重试' });
    }
    next(err);
  }
});

designRouter.post('/power', (req, res) => {
  const { alpha = 0.05, power = 0.8, delta, sd, design = 'between', dropout = 0 } = req.body || {};
  try {
    const result = powerAnalysis({
      alpha: Number(alpha),
      power: Number(power),
      delta: Number(delta),
      sd: Number(sd),
      design,
      dropout: Number(dropout),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
