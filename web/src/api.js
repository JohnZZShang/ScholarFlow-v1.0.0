const isEnglish = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      'X-Lang': isEnglish() ? 'en' : 'zh',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    throw new Error(data.error || (isEnglish() ? `Request failed (${res.status})` : `请求失败（${res.status}）`));
  }
  return data;
}

export const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const locale = isEnglish() ? 'en-US' : 'zh-CN';
  return d.toLocaleString(locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
};

export const fmtDay = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.round((d.setHours(0, 0, 0, 0) - now.setHours(0, 0, 0, 0)) / 86400000);
  const en = isEnglish();
  if (diff === 0) return en ? 'Today' : '今天';
  if (diff === 1) return en ? 'Tomorrow' : '明天';
  if (diff === -1) return en ? 'Yesterday' : '昨天';
  if (diff > 0) return en ? `in ${diff} days` : `${diff} 天后`;
  return en ? `${-diff} days ago` : `${-diff} 天前`;
};

export const readFileAsText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsText(file);
  });

export const readFileAsBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
