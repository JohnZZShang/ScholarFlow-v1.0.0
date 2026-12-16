import { Router } from 'express';
import { all, one, run, now } from '../db.js';
import {
  MODULES,
  aiStatus,
  listProfiles,
  maskKey,
  normalizeModelName,
  normalizeProvider,
  readSettings,
  resolveConfig,
  saveSettings,
  testProfile,
} from '../ai/provider.js';

export const modelsRouter = Router();

const IS_PREVIEW = process.env.SCHOLARFLOW_PREVIEW === '1';
const PREVIEW_ERROR = '在线预览不保存模型配置与 API Key；请下载桌面版使用大模型功能。';

const shape = (p) => ({
  id: p.id,
  name: p.name,
  provider: normalizeProvider(p.provider, p.base_url),
  baseUrl: p.base_url,
  model: normalizeModelName(p.base_url, p.model),
  keyMask: maskKey(p.api_key),
  hasKey: Boolean(p.api_key),
  updatedAt: p.updated_at,
});

const validate = ({ name, baseUrl, model }) => {
  if (!name || !String(name).trim()) throw new Error('请填写配置名称');
  if (!baseUrl || !/^https?:\/\//i.test(String(baseUrl).trim())) throw new Error('Base URL 需要以 http:// 或 https:// 开头');
  if (!model || !String(model).trim()) throw new Error('请填写模型名称');
};

modelsRouter.get('/', (req, res) => {
  const profiles = listProfiles();
  const settings = readSettings();
  const effective = Object.fromEntries(
    MODULES.map((m) => {
      const config = resolveConfig(m.key);
      return [m.key, config ? { name: config.name, model: config.model, provider: config.provider, source: config.source } : null];
    }),
  );
  res.json({
    profiles: profiles.map(shape),
    settings,
    modules: MODULES,
    effective,
    ai: aiStatus(req.lang),
    preview: IS_PREVIEW,
    envFallback: Boolean(process.env.LLM_API_KEY || process.env.OPENAI_API_KEY),
  });
});

modelsRouter.post('/', (req, res) => {
  if (IS_PREVIEW) return res.status(403).json({ error: PREVIEW_ERROR });
  try {
    const { name, baseUrl, model, apiKey } = req.body || {};
    validate({ name, baseUrl, model });
    const provider = normalizeProvider(req.body?.provider, baseUrl);
    const stamp = now();
    const inserted = run(
      'INSERT INTO model_profiles (name, base_url, api_key, model, provider, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      String(name).trim(),
      String(baseUrl).trim().replace(/\/$/, ''),
      String(apiKey || '').trim(),
      normalizeModelName(baseUrl, model),
      provider,
      stamp,
      stamp,
    );
    const id = Number(inserted.lastInsertRowid);
    const settings = readSettings();
    if (!settings.defaultProfileId) {
      saveSettings({ ...settings, defaultProfileId: id });
    }
    res.status(201).json({ profile: shape(one('SELECT * FROM model_profiles WHERE id = ?', id)) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

modelsRouter.put('/:id', (req, res) => {
  if (IS_PREVIEW) return res.status(403).json({ error: PREVIEW_ERROR });
  try {
    const id = Number(req.params.id);
    const existing = one('SELECT * FROM model_profiles WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: '模型配置不存在' });
    const name = req.body?.name ?? existing.name;
    const baseUrl = req.body?.baseUrl ?? existing.base_url;
    const model = req.body?.model ?? existing.model;
    validate({ name, baseUrl, model });
    const apiKey = req.body?.apiKey ? String(req.body.apiKey).trim() : existing.api_key;
    const provider = normalizeProvider(req.body?.provider ?? existing.provider, baseUrl);
    run(
      'UPDATE model_profiles SET name = ?, base_url = ?, api_key = ?, model = ?, provider = ?, updated_at = ? WHERE id = ?',
      String(name).trim(),
      String(baseUrl).trim().replace(/\/$/, ''),
      apiKey,
      normalizeModelName(baseUrl, model),
      provider,
      now(),
      id,
    );
    res.json({ profile: shape(one('SELECT * FROM model_profiles WHERE id = ?', id)) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

modelsRouter.delete('/:id', (req, res) => {
  if (IS_PREVIEW) return res.status(403).json({ error: PREVIEW_ERROR });
  const id = Number(req.params.id);
  const existing = one('SELECT * FROM model_profiles WHERE id = ?', id);
  if (!existing) return res.status(404).json({ error: '模型配置不存在' });
  run('DELETE FROM model_profiles WHERE id = ?', id);
  const settings = readSettings();
  const modules = { ...settings.modules };
  for (const key of Object.keys(modules)) {
    if (Number(modules[key]) === id) delete modules[key];
  }
  const remaining = all('SELECT id FROM model_profiles ORDER BY id');
  if (!remaining.length) {
    saveSettings({ mode: 'single', defaultProfileId: null, modules: {} });
  } else {
    const defaultProfileId =
      settings.defaultProfileId === id ? remaining[0].id : settings.defaultProfileId;
    saveSettings({ ...settings, modules, defaultProfileId });
  }
  res.json({ ok: true });
});

modelsRouter.post('/:id/test', async (req, res) => {
  if (IS_PREVIEW) return res.status(403).json({ error: PREVIEW_ERROR });
  const profile = one('SELECT * FROM model_profiles WHERE id = ?', Number(req.params.id));
  if (!profile) return res.status(404).json({ error: '模型配置不存在' });
  try {
    const result = await testProfile({
      baseUrl: profile.base_url,
      apiKey: req.body?.apiKey || profile.api_key,
      model: profile.model,
      provider: profile.provider,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(502).json({ error: err.message.slice(0, 300) });
  }
});

modelsRouter.put('/settings/flow', (req, res) => {
  if (IS_PREVIEW) return res.status(403).json({ error: PREVIEW_ERROR });
  const { mode, defaultProfileId, modules } = req.body || {};
  const profiles = all('SELECT id FROM model_profiles');
  if (!profiles.length) return res.status(400).json({ error: '请先添加至少一个模型配置' });
  const ids = new Set(profiles.map((p) => p.id));
  const nextMode = mode === 'per_module' ? 'per_module' : 'single';
  const fallbackId = ids.has(Number(defaultProfileId)) ? Number(defaultProfileId) : profiles[0].id;
  const nextModules = {};
  if (nextMode === 'per_module' && modules && typeof modules === 'object') {
    for (const m of MODULES) {
      if (ids.has(Number(modules[m.key]))) nextModules[m.key] = Number(modules[m.key]);
    }
  }
  saveSettings({ mode: nextMode, defaultProfileId: fallbackId, modules: nextModules });
  res.json({ settings: readSettings() });
});
