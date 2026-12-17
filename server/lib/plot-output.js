function stripCodeFence(value) {
  const text = String(value || '').trim();
  const match = text.match(/```(?:python|py)?\s*([\s\S]*?)```/i);
  return match ? match[1].trim() : text;
}

function extractBalancedJson(text) {
  const value = String(text || '').trim();
  const fence = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fence ? fence[1].trim() : value;
  const start = source.search(/[\[{]/);
  if (start < 0) return '';
  const open = source[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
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
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return '';
}

/** Models often put raw newlines/tabs inside JSON strings. Escape only those. */
function repairJsonStrings(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') {
        out += '\\r';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) {
        out += `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`;
        continue;
      }
      out += ch;
      continue;
    }
    if (ch === '"') inString = true;
    out += ch;
  }
  return out;
}

function extractStringField(text, field) {
  const source = String(text || '');
  const key = `"${field}"`;
  const keyAt = source.indexOf(key);
  if (keyAt < 0) return '';
  let i = source.indexOf(':', keyAt + key.length);
  if (i < 0) return '';
  i += 1;
  while (i < source.length && /\s/.test(source[i])) i += 1;
  if (source[i] === '"') {
    i += 1;
    let out = '';
    let escaped = false;
    for (; i < source.length; i += 1) {
      const ch = source[i];
      if (escaped) {
        if (ch === 'n') out += '\n';
        else if (ch === 'r') out += '\r';
        else if (ch === 't') out += '\t';
        else if (ch === 'u') {
          const code = parseInt(source.slice(i + 1, i + 5), 16);
          if (Number.isFinite(code)) {
            out += String.fromCharCode(code);
            i += 4;
          }
        } else out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        const rest = source.slice(i + 1);
        // A quote followed by a JSON delimiter ends the string; otherwise it is code content.
        if (/^\s*(?:,|})/.test(rest)) break;
        out += '"';
        continue;
      }
      out += ch;
    }
    return out.trim();
  }
  let rest = source.slice(i);
  const next = rest.search(/,\s*"(?:reply|code)"\s*:/i);
  if (next >= 0) rest = rest.slice(0, next);
  return stripCodeFence(rest).replace(/^["']|["']$/g, '').trim();
}

function normalize(data) {
  if (!data || typeof data !== 'object') return null;
  let code = data.code ?? data.python ?? data.script ?? '';
  if (Array.isArray(code)) code = code.join('\n');
  code = stripCodeFence(String(code));
  if (!code.trim()) return null;
  return {
    reply: String(data.reply || data.explanation || data.message || '').trim().slice(0, 4000),
    code: code.trim(),
  };
}

/**
 * Accepts JSON, fenced JSON, JSON with raw newlines in code, a fenced Python
 * block with prose, <reply>/<code> tags, or plain Python code.
 */
export function parsePlotModelOutput(content) {
  const text = String(content || '').trim();
  if (!text) return null;

  const candidate = extractBalancedJson(text);
  if (candidate) {
    for (const raw of [candidate, repairJsonStrings(candidate)]) {
      try {
        const parsed = normalize(JSON.parse(raw));
        if (parsed) return parsed;
      } catch {
        /* try repaired or next format */
      }
    }
  }

  const fence = text.match(/```(?:python|py)?\s*([\s\S]*?)```/i);
  if (fence) {
    const code = fence[1].trim();
    if (code) {
      return { reply: text.replace(fence[0], '').trim().slice(0, 4000), code };
    }
  }

  const tag = text.match(/<code>\s*([\s\S]*?)<\/code>/i);
  if (tag && tag[1].trim()) {
    const reply = text.match(/<reply>\s*([\s\S]*?)<\/reply>/i)?.[1]?.trim()
      || text.replace(tag[0], '').trim();
    return { reply: reply.slice(0, 4000), code: tag[1].trim() };
  }

  const code = extractStringField(text, 'code');
  if (code) return { reply: extractStringField(text, 'reply').slice(0, 4000), code };

  if (/^\s*(?:import|from)\s+\w/m.test(text) && /\bplt\./.test(text)) {
    return { reply: '', code: text };
  }
  return null;
}
