const BASE = (process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const KEY = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
const MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';

export function aiStatus() {
  return {
    mode: KEY ? 'llm' : 'rule',
    provider: KEY ? 'OpenAI 兼容接口' : '本地规则引擎',
    model: KEY ? MODEL : null,
    note: KEY
      ? `已连接 ${MODEL}，所有生成结果由大模型产出。`
      : '未配置 LLM_API_KEY，当前使用本地规则引擎（关键词抽取 + 结构化模板），结果可复现、无需联网。',
  };
}

function stripFence(text) {
  const trimmed = String(text || '').trim();
  const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  return match ? match[1].trim() : trimmed;
}

export async function aiJSON({ system, user, fallback, temperature = 0.3 }) {
  if (!KEY) {
    return { data: fallback(), provider: 'rule', warning: null };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    const res = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        model: MODEL,
        temperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`HTTP ${res.status} ${detail.slice(0, 160)}`);
    }
    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content || '';
    const parsed = JSON.parse(stripFence(content));
    return { data: parsed, provider: 'llm', warning: null };
  } catch (err) {
    return {
      data: fallback(),
      provider: 'rule',
      warning: `大模型调用失败，已回退到规则引擎：${err.message}`,
    };
  }
}
