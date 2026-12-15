import { Router } from 'express';
import { all, one, run, now, json } from '../db.js';
import { buildProfile, compareToProfile, styleMetrics, METRICS } from '../lib/analysis.js';
import { aiJSON, aiText, resolveConfig } from '../ai/provider.js';
import { prompts } from '../ai/prompts.js';
import { mockStyleNarrative } from '../ai/mock.js';
import { clip } from '../lib/text.js';
import { listSkills, skillPrompt } from '../skills/index.js';
import { saveArtifact } from '../lib/workspace.js';

export const writeRouter = Router();

const draftMarkdown = (draft) =>
  [
    `# ${draft.title}`,
    '',
    `- 领域：${draft.field || '未指定'}`,
    `- 章节：${draft.section || '未指定'}`,
    `- 更新时间：${draft.updated_at || draft.updatedAt || new Date().toISOString()}`,
    '',
    '---',
    '',
    draft.text || '（空白草稿）',
  ].join('\n');

writeRouter.get('/skills', (req, res) => {
  const model = resolveConfig('write');
  res.json({
    skills: listSkills(),
    ready: Boolean(model),
    model: model ? { name: model.name, model: model.model } : null,
  });
});

writeRouter.post('/rewrite', async (req, res) => {
  const { text, skill } = req.body || {};
  const source = String(text || '').trim();
  if (source.length < 60) return res.status(400).json({ error: '至少粘贴 60 字，才能做语体改写' });
  if (source.length > 12000) return res.status(400).json({ error: '单次改写上限 12000 字，请分段处理' });
  const preset = skillPrompt(skill);
  if (!preset) return res.status(400).json({ error: '未知的写作技能' });
  if (!resolveConfig('write')) {
    return res.status(409).json({ error: '该技能需要大模型：请先在左下角「模型设置」中配置模型，并为「论文写作」选择模型' });
  }

  const result = await aiText({ system: preset.system, user: source, module: 'write', temperature: 0.55 });
  if (!result.text) {
    return res.status(502).json({ error: `改写失败：${result.warning || '模型没有返回内容'}`, model: result.modelName });
  }
  const cleaned = result.text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
  const stamp = new Date().toLocaleString('zh-CN').replace(/[\\/:*?"<>|]/g, '-');
  const savedPath = saveArtifact('write', 'rewrites', `${preset.name}-${stamp}.md`, cleaned);
  res.json({
    rewritten: cleaned,
    skill: { id: preset.id, name: preset.name, lang: preset.lang },
    provider: result.provider,
    modelName: result.modelName,
    before: styleMetrics(source),
    after: styleMetrics(cleaned),
    savedPath,
  });
});

writeRouter.get('/corpus', (req, res) => {
  const rows = all('SELECT * FROM corpus ORDER BY field ASC, id ASC');
  const groups = {};
  for (const row of rows) {
    groups[row.field] = groups[row.field] || [];
    groups[row.field].push({ id: row.id, name: row.name, chars: row.text.length, createdAt: row.created_at, text: row.text });
  }
  res.json({
    fields: Object.keys(groups).map((field) => ({ field, docs: groups[field] })),
    total: rows.length,
  });
});

writeRouter.post('/corpus', (req, res) => {
  const { field, name, text } = req.body || {};
  if (!field || !String(field).trim()) return res.status(400).json({ error: '请填写领域名称' });
  if (!text || String(text).trim().length < 120) return res.status(400).json({ error: '语料过短（少于 120 字），无法提取写作特征' });
  const inserted = run(
    'INSERT INTO corpus (field, name, text, created_at) VALUES (?, ?, ?, ?)',
    String(field).trim(),
    (name || '').trim() || `语料 ${new Date().toLocaleDateString('zh-CN')}`,
    String(text).trim(),
    now(),
  );
  res.status(201).json({ id: Number(inserted.lastInsertRowid) });
});

writeRouter.delete('/corpus/:id', (req, res) => {
  run('DELETE FROM corpus WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

const profileHandler = (req, res) => {
  const raw = req.method === 'POST' ? req.body?.field : req.query.field;
  const field = raw ? String(raw) : null;
  const docs = field
    ? all('SELECT * FROM corpus WHERE field = ? ORDER BY id ASC', field)
    : all('SELECT * FROM corpus ORDER BY id ASC');
  if (!docs.length) return res.json({ profile: null, field });
  const profile = buildProfile(docs.map((d) => ({ name: d.name, text: d.text })));
  res.json({ profile, field: field || '全部语料' });
};

writeRouter.get('/profile', profileHandler);
writeRouter.post('/profile', profileHandler);

writeRouter.post('/analyze', async (req, res) => {
  const { text, field, docIds } = req.body || {};
  if (!text || String(text).trim().length < 30) {
    return res.status(400).json({ error: '草稿至少需要 30 字才能做特征分析' });
  }
  let docs = [];
  if (Array.isArray(docIds) && docIds.length) {
    const placeholders = docIds.map(() => '?').join(',');
    docs = all(`SELECT * FROM corpus WHERE id IN (${placeholders})`, ...docIds.map(Number));
  } else if (field) {
    docs = all('SELECT * FROM corpus WHERE field = ?', String(field));
  } else {
    docs = all('SELECT * FROM corpus ORDER BY id ASC');
  }
  if (!docs.length) return res.status(400).json({ error: '所选领域暂无对照语料，请先添加论文语料' });
  const profile = buildProfile(docs.map((d) => ({ name: d.name, text: d.text })));
  const compared = compareToProfile(text, profile);
  const fallback = () => mockStyleNarrative(compared.rows);
  const result = await aiJSON({
    ...prompts.style(compared.rows, String(text)),
    fallback,
    temperature: 0.4,
    module: 'write',
  });
  res.json({
    ...compared,
    narrative: result.data?.narrative || fallback().narrative,
    tips: Array.isArray(result.data?.tips) ? result.data.tips : fallback().tips,
    provider: result.provider,
    warning: result.warning,
    evaluatedDocs: docs.map((d) => d.name),
  });
});

const templateHandler = (req, res) => {
  const raw = req.method === 'POST' ? req.body?.field : req.query.field;
  const field = raw ? String(raw) : null;
  const docs = field
    ? all('SELECT * FROM corpus WHERE field = ? ORDER BY id ASC', field)
    : all('SELECT * FROM corpus ORDER BY id ASC');
  if (!docs.length) return res.status(400).json({ error: '暂无语料，无法生成写作特征模板' });
  const profile = buildProfile(docs.map((d) => ({ name: d.name, text: d.text })));
  const m = (key) => profile.metrics[key]?.mean ?? 0;
  const sd = (key) => profile.metrics[key]?.sd ?? 0;
  const describe = (key) => {
    const def = METRICS.find((x) => x.key === key);
    return `${def.label}：${m(key)}${def.unit === 'TTR' ? '' : def.unit}（语料内标准差 ${sd(key)}）`;
  };
  const highPassive = m('passiveRate') > 35;
  const highHedge = m('hedgeRate') > 12;
  const frames = [
    highPassive ? 'X 被 Y 显著影响（被动式，主语后置）' : 'X 显著影响 Y（主动式，突出行为主体）',
    highHedge ? '结果提示，X 可能与 Y 有关，但因果推断仍受限。' : '结果表明，X 会改变 Y，这一效应对 Z 尤为明显。',
    '在控制 A、B 之后，C 的中介效应为 ……（报告 β 与 95% CI）。',
    '与既有研究不同，本研究发现 ……，这可能源于 ……。',
  ];
  const template = [
    `# 写作特征模板｜${field || '全部语料'}`,
    '',
    `语料来源：${docs.length} 篇（${docs.map((d) => d.name).join('；')}）`,
    '',
    '## 一、量化特征基线',
    ...['avgSentenceLen', 'longSentenceRatio', 'passiveRate', 'hedgeRate', 'boosterRate', 'transitionRate', 'citationRate', 'firstPersonRate', 'nominalizationRate', 'ttr'].map((k) => `- ${describe(k)}`),
    '',
    '## 二、可复用句式框架',
    ...frames.map((f, i) => `${i + 1}. ${f}`),
    '',
    '## 三、写作约束（可直接作为提示词）',
    `请以“${field || '该领域'}”期刊论文的语体写作，满足：平均句长控制在 ${Math.round(m('avgSentenceLen') - sd('avgSentenceLen'))}—${Math.round(m('avgSentenceLen') + sd('avgSentenceLen'))} 字；被动语态密度约 ${Math.round(m('passiveRate'))}/百句；每千字使用 ${Math.round(m('hedgeRate'))} 处模糊限制语、${Math.round(m('transitionRate'))} 处逻辑连接词；每千字引用约 ${Math.round(m('citationRate'))} 次；避免第一人称过度使用。`,
    '',
    `> 由 ScholarFlow 基于 ${docs.length} 篇语料自动统计生成 · ${new Date().toLocaleString('zh-CN')}`,
  ].join('\n');
  const savedPath = saveArtifact('write', '', `${field || '全部语料'}-写作特征模板.md`, template);
  res.json({ template, field: field || '全部语料', profile, savedPath });
};

writeRouter.get('/template', templateHandler);
writeRouter.post('/template', templateHandler);

writeRouter.get('/drafts', (req, res) => {
  const rows = all('SELECT * FROM drafts ORDER BY updated_at DESC').map((d) => ({
    id: d.id,
    title: d.title,
    field: d.field,
    section: d.section,
    text: d.text,
    chars: d.text?.length || 0,
    updatedAt: d.updated_at,
  }));
  res.json({ drafts: rows });
});

writeRouter.get('/drafts/:id', (req, res) => {
  const row = one('SELECT * FROM drafts WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '草稿不存在' });
  res.json({ draft: { ...row, metrics: row.metrics ? json(row.metrics, null) : null } });
});

writeRouter.post('/drafts', (req, res) => {
  const { title, field, section, text = '' } = req.body || {};
  const stamp = now();
  const inserted = run(
    'INSERT INTO drafts (title, field, section, text, metrics, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    (title || '').trim() || '未命名草稿',
    field || '',
    section || '引言',
    String(text),
    JSON.stringify(styleMetrics(String(text))),
    stamp,
    stamp,
  );
  const draft = one('SELECT * FROM drafts WHERE id = ?', inserted.lastInsertRowid);
  const savedPath = saveArtifact('write', '', `${draft.title}.md`, draftMarkdown(draft));
  res.status(201).json({ draft, savedPath });
});

writeRouter.put('/drafts/:id', (req, res) => {
  const row = one('SELECT * FROM drafts WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '草稿不存在' });
  const { title, field, section, text } = req.body || {};
  const nextText = text ?? row.text;
  run(
    'UPDATE drafts SET title = ?, field = ?, section = ?, text = ?, metrics = ?, updated_at = ? WHERE id = ?',
    (title || row.title).trim(),
    field ?? row.field,
    section ?? row.section,
    nextText,
    JSON.stringify(styleMetrics(nextText)),
    now(),
    row.id,
  );
  const updated = one('SELECT * FROM drafts WHERE id = ?', row.id);
  const savedPath = saveArtifact('write', '', `${updated.title}.md`, draftMarkdown(updated));
  res.json({ draft: updated, savedPath });
});

writeRouter.delete('/drafts/:id', (req, res) => {
  run('DELETE FROM drafts WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});
