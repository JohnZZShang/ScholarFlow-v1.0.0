import { all, one, run, json, now } from '../db.js';
import { t } from '../i18n.js';

const ENV_BASE = (process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const ENV_KEY = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
const ENV_MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';

export const MODULES = [
  { key: 'learn', label: '课程学习', hint: '知识地图、费曼讲解、卡片与自测题' },
  { key: 'ideate', label: '想法点子', hint: '问题打磨与五维评分' },
  { key: 'design', label: '实验设计', hint: '方案审查与缺口诊断' },
  { key: 'write', label: '论文写作', hint: '写作风格诊断' },
  { key: 'analyze', label: '数据绘图', hint: '科研绘图代码对话与样例复刻' },
];

const SETTINGS_KEY = 'models';

export function readSettings() {
  const row = one('SELECT value FROM settings WHERE key = ?', SETTINGS_KEY);
  const parsed = row ? json(row.value, {}) : {};
  return {
    mode: parsed.mode === 'per_module' ? 'per_module' : 'single',
    defaultProfileId: parsed.defaultProfileId ? Number(parsed.defaultProfileId) : null,
    modules: parsed.modules && typeof parsed.modules === 'object' ? parsed.modules : {},
  };
}

export function saveSettings(next) {
  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    SETTINGS_KEY,
    JSON.stringify(next),
  );
}

export function listProfiles() {
  return all('SELECT * FROM model_profiles ORDER BY id ASC');
}

export function resolveConfig(moduleKey) {
  const profiles = listProfiles();
  if (profiles.length) {
    const settings = readSettings();
    const chosen =
      settings.mode === 'per_module' && settings.modules?.[moduleKey]
        ? settings.modules[moduleKey]
        : settings.defaultProfileId;
    const profile = profiles.find((p) => p.id === Number(chosen)) || profiles[0];
    return {
      source: 'custom',
      profileId: profile.id,
      name: profile.name,
      baseUrl: profile.base_url.replace(/\/$/, ''),
      apiKey: profile.api_key || '',
      model: profile.model,
    };
  }
  if (ENV_KEY) {
    return { source: 'env', profileId: null, name: '环境变量', baseUrl: ENV_BASE, apiKey: ENV_KEY, model: ENV_MODEL };
  }
  return null;
}

export function aiStatus(lang = 'zh') {
  const profiles = listProfiles();
  const settings = readSettings();
  if (profiles.length) {
    const current = resolveConfig('learn');
    return {
      mode: 'llm',
      provider: settings.mode === 'per_module' ? t(lang, '分模块自定义模型') : t(lang, '统一自定义模型'),
      model: current?.model || null,
      profiles: profiles.length,
      perModule: settings.mode === 'per_module',
      note:
        settings.mode === 'per_module'
          ? t(lang, '已配置 {n} 个模型，各模块按设置调用。', { n: profiles.length })
          : t(lang, '全部模块使用「{name}」的 {model}。', {
              name: current?.name || profiles[0].name,
              model: current?.model || '',
            }),
    };
  }
  return {
    mode: ENV_KEY ? 'llm' : 'rule',
    provider: ENV_KEY ? t(lang, '环境变量模型') : t(lang, '本地规则引擎'),
    model: ENV_KEY ? ENV_MODEL : null,
    profiles: 0,
    perModule: false,
    note: ENV_KEY
      ? t(lang, '已通过环境变量连接 {model}；在「模型设置」中可改为可视化配置。', { model: ENV_MODEL })
      : t(lang, '尚未配置模型，当前使用本地规则引擎（关键词抽取 + 结构化模板），可离线运行。'),
  };
}

export function maskKey(key) {
  const value = String(key || '');
  if (!value) return '';
  if (value.length <= 8) return '••••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

function stripFence(text) {
  const trimmed = String(text || '').trim();
  const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  return match ? match[1].trim() : trimmed;
}

async function requestOnce({ baseUrl, apiKey, model, messages, temperature, jsonMode, signal }) {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      temperature,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages,
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    const err = new Error(`HTTP ${res.status} ${detail.slice(0, 200)}`);
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  const payload = await res.json();
  return payload?.choices?.[0]?.message?.content || '';
}

export async function callChat({ baseUrl, apiKey, model, messages, temperature = 0.3, jsonMode = true, timeout = 60000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    try {
      return await requestOnce({ baseUrl, apiKey, model, messages, temperature, jsonMode, signal: controller.signal });
    } catch (err) {
      // some OpenAI-compatible servers reject response_format; retry once in plain mode
      if (jsonMode && /response_format|json_object/i.test(String(err.detail || err.message))) {
        return await requestOnce({ baseUrl, apiKey, model, messages, temperature, jsonMode: false, signal: controller.signal });
      }
      throw err;
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`请求超时（${Math.round(timeout / 1000)} 秒），模型服务未响应`);
    }
    if (/fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(err.message)) {
      throw new Error(`无法连接 ${baseUrl}，请检查 Base URL 与网络（${err.message}）`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function aiJSON({ system, user, fallback, temperature = 0.3, module }) {
  const config = resolveConfig(module);
  if (!config) {
    return { data: fallback(), provider: 'rule', warning: null, modelName: null };
  }
  try {
    const content = await callChat({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      temperature,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    const parsed = JSON.parse(stripFence(content));
    return { data: parsed, provider: 'llm', warning: null, modelName: config.name };
  } catch (err) {
    return {
      data: fallback(),
      provider: 'rule',
      warning: `模型「${config.name}」调用失败，已回退到规则引擎：${err.message}`,
      modelName: config.name,
    };
  }
}

export async function aiText({ system, user, module, temperature = 0.6, timeout = 120000 }) {
  const config = resolveConfig(module);
  if (!config) {
    return { text: null, provider: 'rule', warning: '尚未配置模型', modelName: null };
  }
  try {
    const raw = await callChat({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      temperature,
      jsonMode: false,
      timeout,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    return { text: String(raw || '').trim(), provider: 'llm', warning: null, modelName: config.name };
  } catch (err) {
    return { text: null, provider: 'rule', warning: err.message, modelName: config.name };
  }
}

export async function testProfile({ baseUrl, apiKey, model }) {
  const started = Date.now();
  const content = await callChat({
    baseUrl,
    apiKey,
    model,
    temperature: 0,
    jsonMode: false,
    timeout: 25000,
    messages: [
      { role: 'system', content: '你是一个连通性测试助手。' },
      { role: 'user', content: '请只回复两个字：正常' },
    ],
  });
  return { latency: Date.now() - started, reply: String(content).trim().slice(0, 80) };
}

export function touchProfile(id) {
  run('UPDATE model_profiles SET updated_at = ? WHERE id = ?', now(), id);
}
