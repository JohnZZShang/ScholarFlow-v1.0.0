import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { all, one, run, now, json, RUNS_DIR } from '../db.js';
import { parseCsv, inferColumns, buildTemplates, suggestChart } from '../lib/templates.js';
import { runDifferential, differentialCsv, volcanoCode, volcanoSvg, pickDefaultGroups } from '../lib/differential.js';
import { runPython, hasR } from '../lib/python.js';
import { callChat, resolveConfig } from '../ai/provider.js';
import { saveArtifact } from '../lib/workspace.js';

export const analyzeRouter = Router();

const IS_PREVIEW = process.env.SCHOLARFLOW_PREVIEW === '1';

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
  const datasetName = (name || '').trim() || '未命名数据集';
  const inserted = run(
    'INSERT INTO datasets (name, csv, rows, columns, created_at) VALUES (?, ?, ?, ?, ?)',
    datasetName,
    csv,
    parsed.rows.length,
    JSON.stringify(parsed.header),
    now(),
  );
  const savedPath = saveArtifact('analyze', '', `${datasetName}.csv`, csv);
  res.status(201).json({
    dataset: { id: Number(inserted.lastInsertRowid), name: datasetName, rows: parsed.rows.length, columns: parsed.header },
    savedPath,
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

analyzeRouter.get('/datasets/:id/groups', (req, res) => {
  const row = one('SELECT * FROM datasets WHERE id = ?', Number(req.params.id));
  if (!row) return res.status(404).json({ error: '数据集不存在' });
  const column = String(req.query.column || '');
  const parsed = parseCsv(row.csv);
  const index = parsed.header.indexOf(column);
  if (index < 0) return res.status(400).json({ error: '分组列不存在' });
  const counts = new Map();
  for (const record of parsed.rows) {
    const value = String(record[index] ?? '').trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
    if (counts.size > 100) break;
  }
  res.json({
    column,
    groups: [...counts.entries()].map(([value, count]) => ({ value, count })),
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
  let volcano = null;
  if (row) {
    const parsed = parseCsv(row.csv);
    const types = inferColumns(parsed.header, parsed.rows);
    info = { numeric: types.numeric, categorical: types.categorical, hasDataset: true };
    const defaultGroups = pickDefaultGroups(parsed.header, parsed.rows, types.categorical);
    if (defaultGroups && types.numeric.length) {
      try {
        volcano = runDifferential({
          header: parsed.header,
          rows: parsed.rows,
          ...defaultGroups,
          features: types.numeric.slice(0, 200),
          method: 'welch',
          alpha: 0.05,
          minAbsLog2FC: 1,
        });
      } catch {
        volcano = null;
      }
    }
  }
  res.json({
    templates: buildTemplates({ ...info, volcano }),
    suggestion: suggestChart({ ...info, volcano }),
    info,
    rAvailable: hasR(),
  });
});

analyzeRouter.post('/differential', async (req, res, next) => {
  try {
    const dataset = one('SELECT * FROM datasets WHERE id = ?', Number(req.body?.datasetId));
    if (!dataset) return res.status(404).json({ error: '数据集不存在' });

    const parsed = parseCsv(dataset.csv);
    const types = inferColumns(parsed.header, parsed.rows);
    const groupCol = String(req.body?.groupCol || types.categorical[0] || '').trim();
    if (!groupCol || !parsed.header.includes(groupCol)) {
      return res.status(400).json({ error: '请选择有效的分组列' });
    }

    const counts = new Map();
    const groupIndex = parsed.header.indexOf(groupCol);
    for (const record of parsed.rows) {
      const value = String(record[groupIndex] ?? '').trim();
      if (value) counts.set(value, (counts.get(value) || 0) + 1);
    }
    const values = [...counts.keys()];
    const groupA = String(req.body?.groupA || values[0] || '').trim();
    const groupB = String(req.body?.groupB || values[1] || '').trim();
    if (!counts.has(groupA) || !counts.has(groupB)) {
      return res.status(400).json({ error: '请选择两个存在的分组' });
    }
    if (groupA === groupB) return res.status(400).json({ error: '组 A 与组 B 不能相同' });
    if ((counts.get(groupA) || 0) < 2 || (counts.get(groupB) || 0) < 2) {
      return res.status(400).json({ error: '每个分组至少需要 2 个样本' });
    }

    const features =
      Array.isArray(req.body?.features) && req.body.features.length
        ? req.body.features.map(String).filter((feature) => types.numeric.includes(feature))
        : types.numeric;
    if (!features.length) return res.status(400).json({ error: '没有可分析的连续变量' });

    const analysis = runDifferential({
      header: parsed.header,
      rows: parsed.rows,
      groupCol,
      groupA,
      groupB,
      features,
      method: req.body?.method,
      alpha: req.body?.alpha,
      minAbsLog2FC: req.body?.minAbsLog2FC,
    });
    if (!analysis.results.length) {
      return res.status(400).json({ error: '两组数据不足，无法计算差异（每个特征每个组至少需要 2 个有效值）' });
    }

    const csv = differentialCsv(analysis.results);
    const savedPaths = [saveArtifact('analyze', '', `${dataset.name}-differential.csv`, csv)].filter(Boolean);
    let image = null;
    let imageType = 'png';
    let stderr = '';
    let duration = 0;

    if (IS_PREVIEW) {
      image = volcanoSvg(analysis);
      imageType = 'svg';
    } else {
      try {
        const code = volcanoCode({ ...analysis, dataFile: 'differential.csv' });
        const result = await runPython(code, dataset.csv, { 'differential.csv': csv });
        duration = result.duration;
        stderr = result.stderr || '';
        if (result.ok && result.image) {
          image = `data:image/png;base64,${result.image}`;
          const png = saveArtifact('analyze', '', `${dataset.name}-volcano.png`, Buffer.from(result.image, 'base64'));
          if (png) savedPaths.push(png);
        }
      } catch (err) {
        stderr = err.message;
      }
      if (!image) {
        image = volcanoSvg(analysis);
        imageType = 'svg';
      }
    }

    if (imageType === 'svg' && image) {
      const svg = Buffer.from(image.split(',')[1] || '', 'base64').toString('utf8');
      const svgPath = saveArtifact('analyze', '', `${dataset.name}-volcano.svg`, svg);
      if (svgPath) savedPaths.push(svgPath);
    }

    const editableCode = volcanoCode({ ...analysis, embed: true });
    res.json({
      analysis: {
        ...analysis,
        image,
        imageType,
        stderr,
        duration,
        csv,
        savedPaths,
        editableCode,
      },
    });
  } catch (err) {
    next(err);
  }
});

analyzeRouter.post('/run', async (req, res, next) => {
  try {
    const { lang = 'python', code = '', datasetId = null } = req.body || {};
    if (!String(code).trim()) return res.status(400).json({ error: '代码为空' });
    if (String(code).length > 40000) return res.status(400).json({ error: '代码过长' });
    if (IS_PREVIEW) {
      return res.status(503).json({ error: '在线预览不执行 Python 代码；差异分析与火山图仍可使用，完整绘图请下载桌面版。' });
    }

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
    const baseName = dataset?.name ? `${dataset.name}-run-${runId}` : `run-${runId}`;
    const savedCodePath = saveArtifact('analyze', '', `${baseName}.${lang === 'r' ? 'R' : 'py'}`, code);
    const savedImagePath = result.image
      ? saveArtifact('analyze', '', `${baseName}.png`, Buffer.from(result.image, 'base64'))
      : null;
    res.json({
      run: {
        id: runId,
        ok: result.ok,
        stdout: result.stdout,
        stderr: result.stderr,
        duration: result.duration,
        lang,
        image: imageName ? `data:image/png;base64,${result.image}` : null,
        python: result.python || null,
      },
      savedPaths: [savedCodePath, savedImagePath].filter(Boolean),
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

/* ------------------------------------------------------------------
   AI plotting assistant: chat-to-code and sample-figure replication
   ------------------------------------------------------------------ */

const PLOT_SYSTEM = `你是 ScholarFlow 的科研绘图助手，服务对象是本科生与低年级研究生。
运行环境固定为：Python 3，已安装 pandas、numpy、matplotlib、seaborn；当前工作目录有一个 data.csv。
平台会在代码执行后自动保存当前 figure，因此代码里不要调用 plt.show() 或 plt.savefig()。
硬性要求：
1. 只使用上述库，禁止联网、读取 data.csv 之外的文件、安装依赖。
2. 轴标签、图例、标题使用英文（服务器没有中文字体）。
3. 代码必须完整、可直接运行，包含必要的 import、取数、绘图与样式设置。
4. 不得修改 data.csv，不得编造列名；列名必须来自给定的数据结构。
5. 输出严格 JSON：{"reply": "给用户的中文说明（2-4 句，说明改了什么、为什么）", "code": "完整 Python 代码"}，不要输出 Markdown 代码块。`;

function datasetContext(datasetId) {
  if (!datasetId) return null;
  const row = one('SELECT * FROM datasets WHERE id = ?', Number(datasetId));
  if (!row) return null;
  const parsed = parseCsv(row.csv);
  const types = inferColumns(parsed.header, parsed.rows);
  return {
    name: row.name,
    rows: row.rows,
    columns: parsed.header,
    numeric: types.numeric,
    categorical: types.categorical,
    preview: parsed.rows.slice(0, 5),
  };
}

function parseModelJson(content) {
  const text = String(content || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  try {
    const data = JSON.parse(raw);
    return { reply: String(data.reply || '').trim(), code: String(data.code || '').trim() };
  } catch {
    return null;
  }
}

function guardCode(code) {
  const value = String(code || '');
  if (!value.trim()) return '模型没有返回代码';
  if (value.length > 40000) return '返回的代码过长（超过 40000 字符）';
  if (/import\s+(requests|socket|subprocess|os\.system)|urllib|shutil\.rmtree|open\(['"]\/(?!tmp)/i.test(value)) {
    return '生成的代码包含被禁止的操作（网络、系统命令或越界文件访问）';
  }
  return null;
}

analyzeRouter.get('/ai-status', (req, res) => {
  const config = resolveConfig('analyze');
  res.json({
    available: Boolean(config),
    name: config?.name || null,
    model: config?.model || null,
    provider: config?.provider || null,
    vision: Boolean(config),
  });
});

analyzeRouter.post('/chat', async (req, res) => {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const userMessages = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-10)
    .map((m) => `${m.role === 'user' ? '用户' : '助手'}：${m.content.slice(0, 2000)}`)
    .join('\n');
  const code = String(req.body?.code || '').slice(0, 20000);
  if (!userMessages.trim()) return res.status(400).json({ error: '请先描述你想要的图或修改' });
  const config = resolveConfig('analyze');
  if (!config) {
    return res.status(409).json({ error: '绘图助手需要模型：请在「模型设置」中配置模型，并为「数据绘图」选择模型' });
  }
  const context = datasetContext(req.body?.datasetId);
  if (!context) return res.status(400).json({ error: '请先选择一个数据集' });

  const user = [
    '数据集信息：',
    JSON.stringify(context),
    '',
    '当前代码：',
    code || '（编辑器为空，请从零生成）',
    '',
    '对话记录：',
    userMessages,
    '',
    '请根据最后一条用户需求修改或生成代码。',
  ].join('\n');

  try {
    const content = await callChat({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      provider: config.provider,
      temperature: 0.2,
      timeout: 120000,
      messages: [
        { role: 'system', content: PLOT_SYSTEM },
        { role: 'user', content: user },
      ],
    });
    const parsed = parseModelJson(content);
    if (!parsed) return res.status(502).json({ error: '模型返回的内容不是合法 JSON，请重试' });
    const problem = guardCode(parsed.code);
    if (problem) return res.status(502).json({ error: problem });
    res.json({ ...parsed, modelName: config.name });
  } catch (err) {
    res.status(502).json({ error: `绘图助手调用失败：${err.message}` });
  }
});

analyzeRouter.post('/replicate', async (req, res) => {
  const imageBase64 = String(req.body?.imageBase64 || '');
  const note = String(req.body?.note || '').slice(0, 500);
  if (!imageBase64) return res.status(400).json({ error: '请先上传样例图' });
  if (imageBase64.length > 8 * 1024 * 1024) return res.status(413).json({ error: '图片过大，请压缩到 8MB 以内' });
  const config = resolveConfig('analyze');
  if (!config) {
    return res.status(409).json({ error: '样例复刻需要模型：请在「模型设置」中配置模型，并为「数据绘图」选择模型' });
  }
  const context = datasetContext(req.body?.datasetId);
  if (!context) return res.status(400).json({ error: '请先选择一个数据集' });

  const instruction = [
    '请复刻用户上传的样例图：图表类型、布局、配色、坐标轴与标注风格。',
    '使用当前数据集可用的列；如果样例需要的列不存在，选择最接近的列并在 reply 中说明。',
    `数据集信息：${JSON.stringify(context)}`,
    note ? `用户补充要求：${note}` : '',
    '只输出 JSON，包含 reply 与 code。',
  ].filter(Boolean).join('\n');

  try {
    const content = await callChat({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      provider: config.provider,
      temperature: 0.2,
      timeout: 120000,
      messages: [
        { role: 'system', content: PLOT_SYSTEM },
        {
          role: 'user',
          content: [
            { type: 'text', text: instruction },
            { type: 'image_url', image_url: { url: `data:image/png;base64,${imageBase64}` } },
          ],
        },
      ],
    });
    const parsed = parseModelJson(content);
    if (!parsed) return res.status(502).json({ error: '模型返回的内容不是合法 JSON，请重试' });
    const problem = guardCode(parsed.code);
    if (problem) return res.status(502).json({ error: problem });
    res.json({ ...parsed, modelName: config.name });
  } catch (err) {
    res.status(502).json({ error: `样例复刻失败：${err.message}` });
  }
});
