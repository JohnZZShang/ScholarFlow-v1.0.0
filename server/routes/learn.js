import { Router } from 'express';
import { all, one, run, now, json } from '../db.js';
import { extractPdf, extractUrl, extractOffice } from '../lib/extract.js';
import { extractTerms, coverage, splitSentences, clip } from '../lib/text.js';
import { aiJSON } from '../ai/provider.js';
import { prompts } from '../ai/prompts.js';
import { mockSummary, mockFeynman, mockFirstPrinciples, mockCards, mockQuiz } from '../ai/mock.js';
import { saveArtifact } from '../lib/workspace.js';

export const learnRouter = Router();

const MODE_LABELS = { summary: '结构化摘要', feynman: '费曼讲解', first: '第一性原理', cards: '记忆卡片', quiz: '自测题' };

const sourceMarkdown = (source) =>
  [
    `# ${source.title}`,
    '',
    `- 类型：${source.kind}`,
    `- 来源：${source.origin}`,
    `- 导入时间：${source.created_at}`,
    `- 字数：${source.content.length}`,
    '',
    '---',
    '',
    source.content,
  ].join('\n');

const artifactMarkdown = (source, mode, data) =>
  [
    `# ${source.title} · ${MODE_LABELS[mode] || mode}`,
    '',
    `> 由 ScholarFlow 生成 · ${new Date().toLocaleString('zh-CN')}`,
    '',
    '```json',
    JSON.stringify(data, null, 2),
    '```',
  ].join('\n');

const loadSource = (id) => one('SELECT * FROM learn_sources WHERE id = ?', Number(id));

learnRouter.get('/sources', (req, res) => {
  const rows = all('SELECT * FROM learn_sources ORDER BY id DESC').map((s) => {
    const cards = one('SELECT COUNT(*) AS n FROM cards WHERE source_id = ?', s.id)?.n || 0;
    const due = one('SELECT COUNT(*) AS n FROM cards WHERE source_id = ? AND due <= ?', s.id, now())?.n || 0;
    return {
      id: s.id,
      title: s.title,
      kind: s.kind,
      origin: s.origin,
      chars: (s.meta ? json(s.meta, {})?.chars : 0) || s.content.length,
      createdAt: s.created_at,
      cards,
      due,
    };
  });
  res.json({ sources: rows });
});

learnRouter.post('/sources', async (req, res, next) => {
  try {
    const { title, kind = 'text', text, base64, url } = req.body || {};
    if (process.env.SCHOLARFLOW_PREVIEW === '1' && ['pdf', 'docx', 'pptx'].includes(kind)) {
      return res.status(400).json({ error: '在线预览不支持 PDF/Word/PPT 解析；请粘贴文本或使用桌面版。' });
    }
    let content = String(text || '');
    let finalTitle = (title || '').trim();
    let origin = '粘贴文本';

    if (kind === 'pdf') {
      if (!base64) return res.status(400).json({ error: '缺少 PDF 文件内容' });
      content = await extractPdf(base64);
      origin = '上传 PDF';
      if (!finalTitle) finalTitle = '未命名 PDF 材料';
    } else if (kind === 'docx' || kind === 'pptx') {
      if (!base64) return res.status(400).json({ error: '缺少文件内容' });
      content = await extractOffice(base64, kind);
      origin = kind === 'docx' ? '上传 Word' : '上传 PPT';
      if (!finalTitle) finalTitle = kind === 'docx' ? '未命名 Word 材料' : '未命名课件';
    } else if (kind === 'url') {
      if (!url) return res.status(400).json({ error: '缺少网址' });
      const page = await extractUrl(url);
      content = page.text;
      finalTitle = finalTitle || page.title;
      origin = url;
    }

    content = content.replace(/\u0000/g, '').trim();
    if (content.length < 60) {
      return res.status(400).json({ error: '有效文本过短（少于 60 字），请检查文件是否为扫描版 PDF 或页面是否被反爬拦截' });
    }
    if (!finalTitle) finalTitle = clip(content.replace(/\s+/g, ' '), 24);

    const res2 = run(
      'INSERT INTO learn_sources (title, kind, origin, content, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      finalTitle,
      kind,
      origin,
      content,
      JSON.stringify({ chars: content.length, sentences: splitSentences(content).length }),
      now(),
    );
    const source = loadSource(res2.lastInsertRowid);
    const savedPath = saveArtifact('learn', '', `${source.title}.md`, sourceMarkdown(source));
    res.status(201).json({ source, savedPath });
  } catch (err) {
    next(err);
  }
});

learnRouter.delete('/sources/:id', (req, res) => {
  run('DELETE FROM learn_sources WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

learnRouter.get('/sources/:id', (req, res) => {
  const source = loadSource(req.params.id);
  if (!source) return res.status(404).json({ error: '材料不存在' });
  const artifacts = {};
  for (const row of all('SELECT * FROM learn_artifacts WHERE source_id = ? ORDER BY id DESC', source.id)) {
    if (!artifacts[row.kind]) artifacts[row.kind] = { payload: json(row.payload), provider: row.provider, createdAt: row.created_at };
  }
  res.json({
    source: { ...source, content: source.content },
    artifacts,
    cards: all('SELECT * FROM cards WHERE source_id = ? ORDER BY due ASC, id ASC', source.id),
    attempts: all('SELECT * FROM learn_attempts WHERE source_id = ? ORDER BY id DESC LIMIT 10', source.id).map((a) => ({
      ...a,
      missing: json(a.missing, []),
    })),
    terms: extractTerms(source.content, 18).map((t) => t.term),
  });
});

learnRouter.post('/sources/:id/analyze', async (req, res, next) => {
  try {
    const source = loadSource(req.params.id);
    if (!source) return res.status(404).json({ error: '材料不存在' });
    const { mode } = req.body || {};
    const text = source.content;
    let result;
    let createdCards = [];

    if (mode === 'summary') {
      result = await aiJSON({ ...prompts.summary(text), fallback: () => mockSummary(text), module: 'learn' });
    } else if (mode === 'feynman') {
      result = await aiJSON({ ...prompts.feynman(text), fallback: () => mockFeynman(text), module: 'learn' });
    } else if (mode === 'first') {
      result = await aiJSON({ ...prompts.first(text), fallback: () => mockFirstPrinciples(text), module: 'learn' });
    } else if (mode === 'cards') {
      result = await aiJSON({ ...prompts.cards(text), fallback: () => ({ cards: mockCards(text) }), module: 'learn' });
      const cards = Array.isArray(result.data?.cards) ? result.data.cards : [];
      const stamp = now();
      for (const card of cards.slice(0, 12)) {
        if (!card?.front || !card?.back) continue;
        const exists = one('SELECT id FROM cards WHERE source_id = ? AND front = ?', source.id, card.front);
        if (exists) continue;
        run(
          'INSERT INTO cards (source_id, front, back, ease, interval, reps, lapses, due, created_at) VALUES (?, ?, ?, 2.5, 0, 0, 0, ?, ?)',
          source.id,
          card.front,
          card.back,
          stamp,
          stamp,
        );
      }
      createdCards = all('SELECT * FROM cards WHERE source_id = ? ORDER BY id DESC LIMIT 12', source.id);
    } else if (mode === 'quiz') {
      result = await aiJSON({ ...prompts.quiz(text), fallback: () => ({ items: mockQuiz(text) }), module: 'learn' });
    } else {
      return res.status(400).json({ error: '未知的分析类型' });
    }

    run(
      'INSERT INTO learn_artifacts (source_id, kind, payload, provider, created_at) VALUES (?, ?, ?, ?, ?)',
      source.id,
      mode,
      JSON.stringify(result.data),
      result.provider,
      now(),
    );
    const savedPath = saveArtifact(
      'learn',
      '',
      `${source.title}-${MODE_LABELS[mode] || mode}.md`,
      artifactMarkdown(source, mode, result.data),
    );
    res.json({
      mode,
      data: result.data,
      provider: result.provider,
      warning: result.warning,
      cards: createdCards,
      savedPath,
    });
  } catch (err) {
    next(err);
  }
});

learnRouter.post('/sources/:id/explain', (req, res) => {
  const source = loadSource(req.params.id);
  if (!source) return res.status(404).json({ error: '材料不存在' });
  const answer = String(req.body?.text || '').trim();
  if (answer.length < 20) return res.status(400).json({ error: '先用 20 字以上复述一遍你的理解' });

  const terms = extractTerms(source.content, 18);
  const result = coverage(answer, terms);
  const verdict =
    result.ratio >= 75
      ? '覆盖度很高：主要概念都讲到了，试着再补一句“这个结论在什么条件下不成立”。'
      : result.ratio >= 45
        ? '覆盖了一部分：概念提到了，但概念之间的关系还没讲透，建议按“因为—所以”重写一次。'
        : '覆盖度偏低：你的复述几乎没有落到材料的关键概念上，先回到原文标记名词，再重新讲一遍。';

  run(
    'INSERT INTO learn_attempts (source_id, text, coverage, missing, created_at) VALUES (?, ?, ?, ?, ?)',
    source.id,
    answer,
    result.ratio,
    JSON.stringify(result.missing),
    now(),
  );

  res.json({
    ...result,
    verdict,
    hints: result.missing.slice(0, 5).map((term) => {
      const sentence = splitSentences(source.content).find((s) => s.includes(term));
      return { term, hint: sentence ? clip(sentence, 80) : '回到原文检索该词。' };
    }),
  });
});

learnRouter.get('/cards', (req, res) => {
  const dueOnly = req.query.due === '1';
  const rows = all(
    `SELECT c.*, s.title AS source_title FROM cards c JOIN learn_sources s ON s.id = c.source_id
     ${dueOnly ? 'WHERE c.due <= ?' : ''} ORDER BY c.due ASC, c.id ASC LIMIT 60`,
    ...(dueOnly ? [now()] : []),
  );
  res.json({ cards: rows });
});

learnRouter.post('/cards/:id/review', (req, res) => {
  const card = one('SELECT * FROM cards WHERE id = ?', Number(req.params.id));
  if (!card) return res.status(404).json({ error: '卡片不存在' });
  const grade = Math.max(0, Math.min(5, Number(req.body?.grade ?? 3)));
  let { ease, interval, reps, lapses } = card;
  if (grade < 3) {
    reps = 0;
    interval = 1;
    lapses += 1;
  } else {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 3;
    else interval = Math.min(Math.round(Math.max(interval, 1) * ease), 180);
    ease = Math.max(1.3, Number(ease) + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));
  }
  const due = new Date(Date.now() + interval * 86400000).toISOString();
  run(
    'UPDATE cards SET ease = ?, interval = ?, reps = ?, lapses = ?, due = ?, last_grade = ? WHERE id = ?',
    ease,
    interval,
    reps,
    lapses,
    due,
    grade,
    card.id,
  );
  res.json({ card: one('SELECT * FROM cards WHERE id = ?', card.id) });
});

learnRouter.get('/stats', (req, res) => {
  const total = one('SELECT COUNT(*) AS n FROM cards')?.n || 0;
  const due = one('SELECT COUNT(*) AS n FROM cards WHERE due <= ?', now())?.n || 0;
  const learned = one('SELECT COUNT(*) AS n FROM cards WHERE reps > 0')?.n || 0;
  const sources = one('SELECT COUNT(*) AS n FROM learn_sources')?.n || 0;
  const attempts = one('SELECT COUNT(*) AS n, AVG(coverage) AS avg FROM learn_attempts') || { n: 0, avg: 0 };
  const upcoming = all(
    'SELECT date(due) AS day, COUNT(*) AS n FROM cards WHERE due > ? GROUP BY date(due) ORDER BY day ASC LIMIT 14',
    now(),
  );
  res.json({
    total,
    due,
    learned,
    sources,
    attempts: attempts.n || 0,
    avgCoverage: Math.round(attempts.avg || 0),
    upcoming,
  });
});
