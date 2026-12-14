import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { all, one, run, now, json, RUNS_DIR } from '../db.js';
import { parseCsv, inferColumns, buildTemplates, suggestChart } from '../lib/templates.js';
import { runPython, hasR } from '../lib/python.js';

export const analyzeRouter = Router();

const readImage = (filename) => {
  if (!filename) return null;
  const file = path.join(RUNS_DIR, filename);
  if (!fs.existsSync(file)) return null;
  return `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
};

analyzeRouter.get('/datasets', (req, res) => {
  const rows = all('SELECT id, name, rows, columns, created_at FROM datasets ORDER BY id DESC').map((d) => ({
    id: d.id,
    name: d.name,
    rows: d.rows,
    columns: json(d.columns, []),
    createdAt: d.created_at,
  }));
  res.json({ datasets: rows });
});

analyzeRouter.post('/datasets', (req, res) => {
  const { name, csv } = req.body || {};
  if (!csv || typeof csv !== 'string') return res.status(400).json({ error: '缺少 CSV 内容' });
  if (csv.length > 6 * 1024 * 1024) return res.status(400).json({ error: 'CSV 过大（上限 6MB）' });
  let parsed;
  try {
    parsed = parseCsv(csv);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  if (parsed.rows.length > 20000) return res.status(400).json({ error: '数据行数超过 20000，建议先在本地抽样' });
  const inserted = run(
    'INSERT INTO datasets (name, csv, rows, columns, created_at) VALUES (?, ?, ?, ?, ?)',
    (name || '').trim() || '未命名数据集',
    csv,
    parsed.rows.length,
    JSON.stringify(parsed.header),
    now(),
  );
  res.status(201).json({
    dataset: { id: Number(inserted.lastInsertRowid), name, rows: parsed.rows.length, columns: parsed.header },
  });
});

analyzeRouter.get('/datasets/:id', (req, res) => {
  const row = one('SELECT * FROM datasets WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '数据集不存在' });
  const parsed = parseCsv(row.csv);
  const types = inferColumns(parsed.header, parsed.rows);
  res.json({
    dataset: { id: row.id, name: row.name, rows: row.rows, columns: json(row.columns, []) },
    preview: parsed.rows.slice(0, 8),
    numeric: types.numeric,
    categorical: types.categorical,
  });
});

analyzeRouter.delete('/datasets/:id', (req, res) => {
  run('DELETE FROM datasets WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

analyzeRouter.get('/templates', (req, res) => {
  const datasetId = req.query.datasetId ? Number(req.query.datasetId) : null;
  const row = datasetId ? one('SELECT * FROM datasets WHERE id = ?', datasetId) : null;
  let info = { numeric: [], categorical: [], hasDataset: false };
  if (row) {
    const parsed = parseCsv(row.csv);
    const types = inferColumns(parsed.header, parsed.rows);
    info = { numeric: types.numeric, categorical: types.categorical, hasDataset: true };
  }
  res.json({
    templates: buildTemplates(info),
    suggestion: suggestChart(info),
    info,
    rAvailable: hasR(),
  });
});

analyzeRouter.post('/run', async (req, res, next) => {
  try {
    const { lang = 'python', code = '', datasetId = null } = req.body || {};
    if (!String(code).trim()) return res.status(400).json({ error: '代码为空' });
    if (String(code).length > 40000) return res.status(400).json({ error: '代码过长' });

    if (lang === 'r' && !hasR()) {
      const inserted = run(
        'INSERT INTO runs (dataset_id, lang, code, ok, image, stdout, stderr, duration, created_at) VALUES (?, ?, ?, 0, NULL, ?, ?, 0, ?)',
        datasetId,
        'r',
        code,
        '',
        '当前服务器未安装 Rscript，无法执行 R 代码。代码已保存，可复制到本地 RStudio 运行；或切换为 Python 直接运行。',
        now(),
      );
      return res.status(200).json({
        run: {
          id: Number(inserted.lastInsertRowid),
          ok: false,
          image: null,
          stdout: '',
          stderr: '当前服务器未安装 Rscript，无法执行 R 代码。',
          duration: 0,
          lang: 'r',
        },
      });
    }

    const dataset = datasetId ? one('SELECT * FROM datasets WHERE id = ?', Number(datasetId)) : null;
    const result = await runPython(code, dataset?.csv || null);
    const inserted = run(
      'INSERT INTO runs (dataset_id, lang, code, ok, image, stdout, stderr, duration, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)',
      datasetId || null,
      lang,
      code,
      result.ok ? 1 : 0,
      String(result.stdout || '').slice(0, 20000),
      String(result.stderr || '').slice(0, 20000),
      result.duration,
      now(),
    );
    const runId = Number(inserted.lastInsertRowid);
    let imageName = null;
    if (result.image) {
      imageName = `run-${runId}.png`;
      fs.writeFileSync(path.join(RUNS_DIR, imageName), Buffer.from(result.image, 'base64'));
      run('UPDATE runs SET image = ? WHERE id = ?', imageName, runId);
    }
    res.json({
      run: {
        id: runId,
        ok: result.ok,
        stdout: result.stdout,
        stderr: result.stderr,
        duration: result.duration,
        lang,
        image: imageName ? `data:image/png;base64,${result.image}` : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

analyzeRouter.get('/runs', (req, res) => {
  const rows = all('SELECT * FROM runs ORDER BY id DESC LIMIT 12');
  res.json({
    runs: rows.map((r) => ({
      id: r.id,
      lang: r.lang,
      code: r.code,
      ok: Boolean(r.ok),
      stdout: r.stdout,
      stderr: r.stderr,
      duration: r.duration,
      createdAt: r.created_at,
      image: readImage(r.image),
    })),
  });
});

analyzeRouter.delete('/runs/:id', (req, res) => {
  const row = one('SELECT * FROM runs WHERE id = ?', Number(req.params.id));
  if (row?.image) fs.rmSync(path.join(RUNS_DIR, row.image), { force: true });
  run('DELETE FROM runs WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});
