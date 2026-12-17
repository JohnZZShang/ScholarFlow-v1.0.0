import { all, one, run, json, now } from '../db.js';
import { t } from '../i18n.js';

const ENV_BASE = (process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const ENV_KEY = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
const ENV_MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';

export function normalizeProvider(value, baseUrl = '') {
  const tag = String(value || '').toLowerCase();
  if (tag === 'anthropic' || tag === 'claude') return 'anthropic';
  if (tag === 'openai' || tag === 'openai-compatible' || tag === 'compatible') return 'openai';
  return /anthropic\.com|claude/i.test(String(baseUrl || '')) ? 'anthropic' : 'openai';
}

const OFFICIAL_MODEL_HOST = /^https?:\/\/(?:api\.)?(?:openai\.com|anthropic\.com|deepseek\.com)(?:[/:]|$)/i;

/**
 * Official providers use lower-case model ids. Users often type "DeepSeek-Chat"
 * and get a confusing HTTP 400, so normalise only for known official hosts and
 * leave custom/self-hosted model ids untouched.
 */
export function normalizeModelName(baseUrl, model) {
  const value = String(model || '').trim();
  return OFFICIAL_MODEL_HOST.test(String(baseUrl || '').trim()) ? value.toLowerCase() : value;
}

function errorDetail(detail) {
  const raw = String(detail || '').trim();
  try {
    const parsed = JSON.parse(raw);
    const message = parsed?.error?.message || parsed?.message || parsed?.error;
    if (typeof message === 'string' && message.trim()) return message.trim();
  } catch {
    /* not JSON */
  }
  return raw;
}

function httpError(status, detail) {
  const message = errorDetail(detail).slice(0, 300) || '接口返回错误';
  const hint =
    /model/i.test(message) && /(supported|not found|does not exist|invalid)/i.test(message)
      ? '模型名称区分大小写，请与接口支持列表完全一致。'
      : '';
  return new Error(`HTTP ${status} ${message}${hint ? `（${hint}）` : ''}`);
}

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
      provider: normalizeProvider(profile.provider, profile.base_url),
      baseUrl: profile.base_url.replace(/\/$/, ''),
      apiKey: profile.api_key || '',
      model: normalizeModelName(profile.base_url, profile.model),
    };
  }
  if (ENV_KEY) {
    return {
      source: 'env',
      profileId: null,
      name: '环境变量',
      provider: normalizeProvider(process.env.LLM_PROVIDER, ENV_BASE),
      baseUrl: ENV_BASE,
      apiKey: ENV_KEY,
      model: normalizeModelName(ENV_BASE, ENV_MODEL),
    };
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
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  if ((candidate.startsWith('{') && candidate.endsWith('}')) || (candidate.startsWith('[') && candidate.endsWith(']'))) {
    return candidate;
  }
  const start = candidate.search(/[\[{]/);
  if (start < 0) return candidate;
  const open = candidate[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return candidate.slice(start, i + 1);
    }
  }
  return candidate;
}

async function requestOpenAI({ baseUrl, apiKey, model, messages, temperature, jsonMode, signal }) {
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
    const err = httpError(res.status, detail);
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  const payload = await res.json();
  return payload?.choices?.[0]?.message?.content || '';
}

function anthropicEndpoint(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (/\/messages$/i.test(base)) return base;
  if (/\/v1$/i.test(base)) return `${base}/messages`;
  return `${base}/v1/messages`;
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((part) => part && part.type === 'text')
      .map((part) => String(part.text || ''))
      .join('\n');
  }
  return content == null ? '' : String(content);
}

function toAnthropicContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return textOf(content);
  const blocks = [];
  for (const part of content) {
    if (!part) continue;
    if (part.type === 'text') {
      blocks.push({ type: 'text', text: String(part.text || '') });
    } else if (part.type === 'image_url') {
      const url = String(part.image_url?.url || '');
      const match = /^data:([^;]+);base64,(.+)$/s.exec(url);
      if (match) {
        blocks.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
      } else if (/^https?:\/\//i.test(url)) {
        blocks.push({ type: 'image', source: { type: 'url', url } });
      }
    } else if (part.type === 'image' && part.source) {
      blocks.push(part);
    }
  }
  return blocks.length ? blocks : '';
}

function toAnthropicMessages(messages = []) {
  const system = [];
  const converted = [];
  for (const message of messages) {
    if (!message || !message.role) continue;
    if (message.role === 'system') {
      const text = textOf(message.content);
      if (text) system.push(text);
      continue;
    }
    if (message.role !== 'user' && message.role !== 'assistant') continue;
    converted.push({ role: message.role, content: toAnthropicContent(message.content) });
  }
  return { system: system.join('\n\n'), messages: converted };
}

async function requestAnthropic({ baseUrl, apiKey, model, messages, temperature, maxTokens, signal }) {
  const { system, messages: converted } = toAnthropicMessages(messages);
  const res = await fetch(anthropicEndpoint(baseUrl), {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      ...(apiKey ? { 'x-api-key': apiKey } : {}),
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature,
      ...(system ? { system } : {}),
      messages: converted,
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    const err = httpError(res.status, detail);
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  const payload = await res.json();
  const blocks = Array.isArray(payload?.content) ? payload.content : [];
  return blocks
    .filter((block) => block && block.type === 'text')
    .map((block) => String(block.text || ''))
    .join('');
}

export async function callChat({
  baseUrl,
  apiKey,
  model,
  provider,
  messages,
  temperature = 0.3,
  jsonMode = true,
  timeout = 60000,
  maxTokens = 4096,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const mode = normalizeProvider(provider, baseUrl);
  try {
    if (mode === 'anthropic') {
      return await requestAnthropic({
        baseUrl,
        apiKey,
        model,
        messages,
        temperature,
        maxTokens,
        signal: controller.signal,
      });
    }
    try {
      return await requestOpenAI({ baseUrl, apiKey, model, messages, temperature, jsonMode, signal: controller.signal });
    } catch (err) {
      // some OpenAI-compatible servers reject response_format; retry once in plain mode
      if (jsonMode && /response_format|json_object/i.test(String(err.detail || err.message))) {
        return await requestOpenAI({
          baseUrl,
          apiKey,
          model,
          messages,
          temperature,
          jsonMode: false,
          signal: controller.signal,
        });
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
      provider: config.provider,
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
      provider: config.provider,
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

export async function testProfile({ baseUrl, apiKey, model, provider }) {
  const started = Date.now();
  const content = await callChat({
    baseUrl,
    apiKey,
    model: normalizeModelName(baseUrl, model),
    provider,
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
