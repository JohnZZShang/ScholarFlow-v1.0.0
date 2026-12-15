import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitSentences } from './text.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PAIRS = JSON.parse(fs.readFileSync(path.join(DIR, 'translate', 'dict.json'), 'utf8'));
const PATTERNS = JSON.parse(fs.readFileSync(path.join(DIR, 'translate', 'patterns.json'), 'utf8'));

const MAX_ZH_TERM = Math.max(...PAIRS.map((p) => p.zh.length));
const PATTERN_CACHE = PATTERNS.map((p) => ({ ...p, re: new RegExp(p.match) }));

const CJK_RUN = /[\u4e00-\u9fa5]+/g;
const PROTECT = [
  /https?:\/\/[^\s，。；]+/g,
  /\b[\w.+-]+@[\w.-]+\.\w+\b/g,
  /\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+\b/g,
  /\[\d+(?:\s*[-,–]\s*\d+)*\]/g,
  /\([A-Za-z][^)]{0,48}\d{4}[a-z]?\)/g,
  /`[^`]{1,80}`/g,
];

function protect(text) {
  const store = [];
  let out = text;
  for (const re of PROTECT) {
    out = out.replace(re, (match) => {
      store.push(match);
      return `\u0000${store.length - 1}\u0000`;
    });
  }
  return { out, store };
}

function restore(text, store) {
  return text.replace(/\u0000(\d+)\u0000/g, (_, i) => store[Number(i)] ?? '');
}

export function buildMaps(extra = []) {
  const zhMap = new Map();
  const enMap = new Map();
  for (const pair of PAIRS) {
    if (!zhMap.has(pair.zh)) zhMap.set(pair.zh, pair.en);
    const key = pair.en.toLowerCase();
    if (!enMap.has(key)) enMap.set(key, pair.zh);
  }
  for (const term of extra) {
    const source = String(term.source || '').trim();
    const target = String(term.target || '').trim();
    if (!source || !target) continue;
    if (term.source_lang === 'en') enMap.set(source.toLowerCase(), target);
    else zhMap.set(source, target);
  }
  return { zhMap, enMap, maxZh: Math.max(MAX_ZH_TERM, ...extra.filter((t) => t.source_lang !== 'en').map((t) => t.source.length)) };
}

export function detectDirection(text) {
  const cjk = (String(text).match(/[\u4e00-\u9fa5]/g) || []).length;
  const latin = (String(text).match(/[A-Za-z]/g) || []).length;
  if (!cjk && !latin) return 'zh2en';
  return cjk >= latin * 0.6 ? 'zh2en' : 'en2zh';
}

function newStats() {
  return { matched: 0, total: 0, unmatched: new Map() };
}

function flushUnmatched(buffer, stats) {
  if (!buffer) return;
  stats.unmatched.set(buffer, (stats.unmatched.get(buffer) || 0) + 1);
}

function translateZhRun(run, ctx) {
  const parts = [];
  let buffer = '';
  let i = 0;
  while (i < run.length) {
    let hit = null;
    const maxLen = Math.min(ctx.maps.maxZh, run.length - i);
    for (let len = maxLen; len >= 1; len -= 1) {
      const chunk = run.slice(i, i + len);
      if (ctx.maps.zhMap.has(chunk)) {
        hit = { chunk, en: ctx.maps.zhMap.get(chunk) };
        break;
      }
    }
    if (hit) {
      flushUnmatched(buffer, ctx.stats);
      buffer = '';
      parts.push(hit.en);
      ctx.stats.matched += hit.chunk.length;
      ctx.stats.total += hit.chunk.length;
      i += hit.chunk.length;
    } else {
      buffer += run[i];
      ctx.stats.total += 1;
      i += 1;
    }
  }
  flushUnmatched(buffer, ctx.stats);
  return parts.join(' ');
}

function translateZhText(text, ctx) {
  let out = '';
  let last = 0;
  CJK_RUN.lastIndex = 0;
  let match;
  while ((match = CJK_RUN.exec(text))) {
    out += text.slice(last, match.index);
    out += translateZhRun(match[0], ctx);
    last = match.index + match[0].length;
  }
  out += text.slice(last);
  return out;
}

function lookupEn(map, word) {
  const key = word.toLowerCase();
  if (map.has(key)) return map.get(key);
  const tries = [];
  if (key.endsWith('ies')) tries.push(key.slice(0, -3) + 'y');
  if (key.endsWith('es')) tries.push(key.slice(0, -2));
  if (key.endsWith('s')) tries.push(key.slice(0, -1));
  if (key.endsWith('ed')) tries.push(key.slice(0, -2), key.slice(0, -1));
  if (key.endsWith('ing')) tries.push(key.slice(0, -3), key.slice(0, -3) + 'e');
  for (const candidate of tries) {
    if (map.has(candidate)) return map.get(candidate);
  }
  return null;
}

function translateEnText(text, ctx) {
  const tokens = text.match(/[A-Za-z][A-Za-z'-]*|\d+(?:[.,]\d+)?%?|[^\sA-Za-z\d]/g) || [];
  let out = '';
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    let hit = null;
    let consumed = 1;
    if (/^[A-Za-z]/.test(token)) {
      for (let len = Math.min(3, tokens.length - i); len >= 1; len -= 1) {
        const phrase = tokens.slice(i, i + len).map((w) => w.toLowerCase()).join(' ');
        if (ctx.maps.enMap.has(phrase)) {
          hit = ctx.maps.enMap.get(phrase);
          consumed = len;
          break;
        }
      }
    }
    if (!hit && /^[A-Za-z]/.test(token)) {
      const lemma = lookupEn(ctx.maps.enMap, token);
      if (lemma) hit = lemma;
    }
    if (hit) {
      const span = tokens.slice(i, i + consumed).join(' ');
      ctx.stats.matched += span.length;
      ctx.stats.total += span.length;
    } else if (/^[A-Za-z]/.test(token)) {
      ctx.stats.total += token.length;
      ctx.stats.unmatched.set(token.toLowerCase(), (ctx.stats.unmatched.get(token.toLowerCase()) || 0) + 1);
    }
    const piece = hit || token;
    if (out && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(piece) && !hit) out += ' ';
    out += piece;
    i += consumed - 1;
  }
  return out;
}

function cleanupZhToEn(text) {
  return text
    .replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '$1')
    .replace(/([\u4e00-\u9fa5])\s+(?=[，。；：！？、（）「」《》,.;:!?()])/g, '$1')
    .replace(/，/g, ', ')
    .replace(/。/g, '. ')
    .replace(/；/g, '; ')
    .replace(/：/g, ': ')
    .replace(/、/g, ', ')
    .replace(/！/g, '! ')
    .replace(/？/g, '? ')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/「/g, '"')
    .replace(/」/g, '"')
    .replace(/《/g, '"')
    .replace(/》/g, '"')
    .replace(/\s+([,.;:!?%)])/g, '$1')
    .replace(/,{2,}/g, ',')
    .replace(/,\s*\./g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/\(\s+/g, '(')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .trim();
}

function cleanupEnToZh(text) {
  return text
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([A-Za-z0-9])\s+(?=[A-Za-z0-9])/g, '$1 ')
    .replace(/,/g, '，')
    .replace(/\./g, '。')
    .replace(/;/g, '；')
    .replace(/:/g, '：')
    .replace(/\?/g, '？')
    .replace(/!/g, '！')
    .replace(/\(/g, '（')
    .replace(/\)/g, '）')
    .replace(/([\u4e00-\u9fa5])([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])([\u4e00-\u9fa5])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function applyPattern(sentence, direction, ctx, depth = 0) {
  if (depth > 1) return null;
  for (const pattern of PATTERN_CACHE) {
    if (pattern.dir !== direction) continue;
    const match = sentence.match(pattern.re);
    if (!match) continue;
    return pattern.out.replace(/\$(\d)/g, (_, n) => {
      const group = (match[Number(n)] || '').replace(/^[\s，。；：、,.!?;:]+|[\s，。；：、,.!?;:]+$/g, '');
      if (!group) return '';
      return direction === 'zh2en' ? translateZhText(group, ctx) : translateEnText(group, ctx);
    });
  }
  return null;
}

function capitalize(text) {
  return text.replace(/^([a-z])/, (m) => m.toUpperCase());
}

export function translateText(input, { direction = 'auto', glossary = [] } = {}) {
  const source = String(input || '').trim();
  if (!source) {
    return { translated: '', direction: 'zh2en', coverage: 0, unmatched: [], matched: 0, total: 0 };
  }
  if (source.length > 8000) {
    const err = new Error('单次翻译上限 8000 字，请分段处理');
    err.code = 'TOO_LONG';
    throw err;
  }
  const dir = direction === 'auto' ? detectDirection(source) : direction;
  const ctx = { maps: buildMaps(glossary), stats: newStats() };
  const { out: guarded, store } = protect(source);
  const sentences = splitSentences(guarded).length ? splitSentences(guarded) : [guarded];

  const translatedSentences = sentences.map((raw) => {
    const sentence = raw.replace(/[。．.!?！？；;]\s*$/, '').trim();
    if (!sentence) return '';
    const patterned = applyPattern(sentence, dir, ctx);
    if (patterned) return patterned;
    return dir === 'zh2en' ? translateZhText(sentence, ctx) : translateEnText(sentence, ctx);
  });

  let translated = translatedSentences.filter(Boolean).join(dir === 'zh2en' ? ' ' : '');
  translated = dir === 'zh2en' ? cleanupZhToEn(translated) : cleanupEnToZh(translated);
  if (dir === 'zh2en') translated = capitalize(translated);
  translated = restore(translated, store);

  const coverage = ctx.stats.total ? Math.round((ctx.stats.matched / ctx.stats.total) * 100) : 0;
  const unmatched = [...ctx.stats.unmatched.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([term, count]) => ({ term, count }));

  return {
    translated,
    direction: dir,
    coverage,
    unmatched,
    matched: ctx.stats.matched,
    total: ctx.stats.total,
  };
}

export function engineInfo() {
  return {
    engine: 'rule-dict-v1',
    terms: PAIRS.length,
    patterns: PATTERNS.length,
    directions: ['zh2en', 'en2zh'],
  };
}
