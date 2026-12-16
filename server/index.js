import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { all, one, now } from './db.js';
import { aiStatus } from './ai/provider.js';
import { learnRouter } from './routes/learn.js';
import { ideateRouter } from './routes/ideate.js';
import { designRouter } from './routes/design.js';
import { analyzeRouter } from './routes/analyze.js';
import { writeRouter } from './routes/write.js';
import { modelsRouter } from './routes/models.js';
import { translateRouter } from './routes/translate.js';
import { workspaceRouter } from './routes/workspace.js';
import { langOf, translateError } from './i18n.js';

const app = express();
const PORT = Number(process.env.PORT || 5178);
const HOST = process.env.HOST || undefined;
const DIST = path.resolve(process.cwd(), 'dist');

app.use(express.json({ limit: '30mb' }));

// language + error-message translation for API responses
app.use((req, res, next) => {
  req.lang = langOf(req);
  const send = res.json.bind(res);
  res.json = (body) => {
    if (req.lang === 'en' && body && typeof body.error === 'string') {
      const localized = translateError('en', body.error);
      if (localized !== body.error) body = { ...body, error: localized };
    }
    return send(body);
  };
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true, time: now() }));
app.get('/api/meta', (req, res) =>
  res.json({ ...aiStatus(req.lang), preview: process.env.SCHOLARFLOW_PREVIEW === '1' }),
);

app.get('/api/overview', (req, res) => {
  const due = one('SELECT COUNT(*) AS n FROM cards WHERE due <= ?', now())?.n || 0;
  const cards = one('SELECT COUNT(*) AS n FROM cards')?.n || 0;
  const sources = one('SELECT COUNT(*) AS n FROM learn_sources')?.n || 0;
  const ideas = one('SELECT COUNT(*) AS n FROM ideas')?.n || 0;
  const protocols = one('SELECT COUNT(*) AS n FROM protocols')?.n || 0;
  const runs = one('SELECT COUNT(*) AS n FROM runs')?.n || 0;
  const corpusDocs = one('SELECT COUNT(*) AS n FROM corpus')?.n || 0;
  const fields = one('SELECT COUNT(DISTINCT field) AS n FROM corpus')?.n || 0;
  const drafts = one('SELECT COUNT(*) AS n FROM drafts')?.n || 0;
  const avgCoverage = Math.round(one('SELECT AVG(coverage) AS v FROM learn_attempts')?.v || 0);
  const recent = [
    ...all('SELECT id, title, created_at FROM learn_sources ORDER BY id DESC LIMIT 3').map((r) => ({
      type: '学习材料',
      title: r.title,
      at: r.created_at,
    })),
    ...all('SELECT id, title, created_at FROM ideas ORDER BY id DESC LIMIT 3').map((r) => ({
      type: '研究问题',
      title: r.title,
      at: r.created_at,
    })),
    ...all('SELECT id, title, updated_at FROM protocols ORDER BY updated_at DESC LIMIT 3').map((r) => ({
      type: '实验方案',
      title: r.title,
      at: r.updated_at,
    })),
    ...all('SELECT id, lang, created_at FROM runs ORDER BY id DESC LIMIT 3').map((r) => ({
      type: '绘图运行',
      title: `${r.lang === 'r' ? 'R' : 'Python'} 绘图代码`,
      at: r.created_at,
    })),
  ]
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 6);

  res.json({
    counts: { due, cards, sources, ideas, protocols, runs, corpusDocs, fields, drafts },
    avgCoverage,
    recent,
    ai: aiStatus(),
  });
});

app.use('/api/learn', learnRouter);
app.use('/api/ideas', ideateRouter);
app.use('/api/design', designRouter);
app.use('/api/analyze', analyzeRouter);
app.use('/api/write', writeRouter);
app.use('/api/models', modelsRouter);
app.use('/api/translate', translateRouter);
app.use('/api/workspace', workspaceRouter);

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.type('text/plain').send('前端尚未构建：请先运行 npm run build，或用 npm run dev:web 启动开发服务器。');
  });
}

app.use((req, res) => res.status(404).json({ error: '接口不存在' }));

app.use((err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error('[ScholarFlow]', err);
  res.status(err.status || 500).json({ error: err.message || '服务器内部错误' });
});

app.listen(PORT, HOST, () => {
  console.log(`ScholarFlow API 已启动：http://localhost:${PORT}`);
  console.log(`生成引擎：${aiStatus().provider}`);
});
