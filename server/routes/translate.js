import { Router } from 'express';
import { all, one, run, now } from '../db.js';
import { engineInfo, translateText } from '../lib/translate.js';
import { aiText, resolveConfig } from '../ai/provider.js';

export const translateRouter = Router();

const loadGlossary = () =>
  all('SELECT id, source, source_lang, target, note, created_at FROM glossary_terms ORDER BY id ASC').map((row) => ({
    id: row.id,
    source: row.source,
    sourceLang: row.source_lang,
    target: row.target,
    note: row.note,
    createdAt: row.created_at,
  }));

translateRouter.get('/status', (req, res) => {
  const model = resolveConfig('write');
  res.json({
    ...engineInfo(),
    glossary: one('SELECT COUNT(*) AS n FROM glossary_terms')?.n || 0,
    llm: model ? { available: true, model: model.model, name: model.name } : { available: false, model: null, name: null },
  });
});

translateRouter.get('/glossary', (req, res) => {
  res.json({ terms: loadGlossary() });
});

translateRouter.post('/glossary', (req, res) => {
  const source = String(req.body?.source || '').trim();
  const target = String(req.body?.target || '').trim();
  const sourceLang = req.body?.sourceLang === 'en' ? 'en' : 'zh';
  if (!source || !target) return res.status(400).json({ error: '请填写源词与译词' });
  if (source.length > 40 || target.length > 60) return res.status(400).json({ error: '术语过长，请保持单词或短语' });
  try {
    run(
      'INSERT INTO glossary_terms (source, source_lang, target, note, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(source_lang, source) DO UPDATE SET target = excluded.target, note = excluded.note',
      source,
      sourceLang,
      target,
      String(req.body?.note || '').slice(0, 120),
      now(),
    );
    res.status(201).json({ terms: loadGlossary() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

translateRouter.delete('/glossary/:id', (req, res) => {
  run('DELETE FROM glossary_terms WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

translateRouter.post('/', async (req, res) => {
  const source = String(req.body?.text || '').trim();
  const direction = ['zh2en', 'en2zh', 'auto'].includes(req.body?.direction) ? req.body.direction : 'auto';
  const engine = req.body?.engine === 'llm' ? 'llm' : 'offline';
  if (!source) return res.status(400).json({ error: '请先输入要翻译的文本' });
  if (source.length > 8000) return res.status(400).json({ error: '单次翻译上限 8000 字，请分段处理' });

  const started = Date.now();
  if (engine === 'llm') {
    const model = resolveConfig('write');
    if (!model) {
      return res.status(409).json({ error: '大模型翻译需要先在「模型设置」中配置模型，并为论文写作选择模型' });
    }
    const toEnglish = direction === 'zh2en' || (direction === 'auto' && /[\u4e00-\u9fa5]/.test(source));
    const result = await aiText({
      system:
        'You are a precise academic translator. Translate the user text faithfully. Keep numbers, units, citations, URLs and terminology unchanged. Output only the translation, with no explanation.',
      user: `Translate into ${toEnglish ? 'English' : 'Chinese'}:\n\n${source}`,
      module: 'write',
      temperature: 0.2,
    });
    if (!result.text) {
      return res.status(502).json({ error: `翻译失败：${result.warning || '模型没有返回内容'}` });
    }
    return res.json({
      translated: result.text.trim(),
      engine: 'llm',
      direction: toEnglish ? 'zh2en' : 'en2zh',
      coverage: null,
      unmatched: [],
      modelName: result.modelName,
      elapsed: Date.now() - started,
    });
  }

  const glossary = all('SELECT source, source_lang, target FROM glossary_terms');
  const result = translateText(source, { direction, glossary });
  res.json({ ...result, engine: 'offline', elapsed: Date.now() - started });
});
