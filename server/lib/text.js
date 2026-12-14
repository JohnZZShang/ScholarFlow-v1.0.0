const EN_STOP = new Set(
  ('a an the and or but if then than that this these those of in on at to for from by with without within into over under as is are was were be been being it its it’s we our us they their them he she his her i you your not no nor so such can could may might must should would will shall do does did done have has had having more most less least very much many other others also however therefore thus although while because about across against between during before after above below up down out off again further once here there when where why how all any both each few some own same too only just now via using used use based study studies results show shows shown suggest suggests may might seem seems appear appears et al')
    .split(/\s+/),
);

const FUNC_CHARS = new Set(
  '的了是在和与及就都而其它这那有把被让得着过吗呢吧啊很更又还也不没能将所由之并且如则因故即使给向自该此或虽却只已再才从来去后前地等个些种次名位项条只各每关'.split(''),
);

const GENERIC_TERMS = new Set([
  '研究', '学习', '问题', '情况', '方面', '东西', '内容', '可以', '必须', '需要', '进行', '通过',
  '由于', '因此', '例如', '包括', '以及', '其中', '这些', '那些', '称为', '具有', '不同', '一定',
  '往往', '可能', '主要', '相关', '各种', '一些', '很多', '时候', '地方', '部分', '之间', '之后',
  '之前', '如下', '上述', '总之', '同时', '一个', '这个', '那个', '我们', '他们', '自己', '什么',
]);

export function splitSentences(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/(?<=[。！？；!?;])|(?<=[.])\s+(?=[A-Z(])|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

export function splitParagraphs(text) {
  return String(text || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function cjkSequences(text) {
  return String(text).match(/[\u4e00-\u9fa5]+/g) || [];
}

export function countWords(text) {
  const cjk = (String(text).match(/[\u4e00-\u9fa5]/g) || []).length;
  const en = (String(text).match(/[A-Za-z]+/g) || []).length;
  return cjk + en;
}

export function extractTerms(text, topN = 14) {
  const source = String(text || '');
  const freq = new Map();
  const bump = (term, weight = 1) => {
    const key = term.toLowerCase();
    const prev = freq.get(key) || { score: 0, count: 0 };
    freq.set(key, { score: prev.score + weight, count: prev.count + 1 });
  };

  for (const word of source.toLowerCase().match(/[a-z][a-z-]{3,}/g) || []) {
    if (EN_STOP.has(word)) continue;
    bump(word, 1.2);
  }

  for (const seq of cjkSequences(source)) {
    for (let n = 2; n <= 4; n += 1) {
      for (let i = 0; i + n <= seq.length; i += 1) {
        const gram = seq.slice(i, i + n);
        if (FUNC_CHARS.has(gram[0]) || FUNC_CHARS.has(gram[gram.length - 1])) continue;
        if (/^[一二三四五六七八九十]+$/.test(gram)) continue;
        if (/[的了是在和与及就都而其它这那把被让得着过吗呢吧啊]/.test(gram.slice(1, -1))) continue;
        bump(gram, n === 2 ? 1 : n === 3 ? 1.4 : 1.6);
      }
    }
  }

  const entries = [...freq.entries()]
    .map(([term, value]) => ({ term, ...value }))
    .filter((t) => t.score >= 1.6)
    .sort((a, b) => b.score - a.score || b.term.length - a.term.length);

  const dedupe = (pool) => {
    const kept = [];
    for (const item of pool) {
      if (GENERIC_TERMS.has(item.term)) continue;
      if (kept.some((k) => k.term.includes(item.term))) continue;
      const shorter = kept.findIndex((k) => item.term.includes(k.term) && item.score >= k.score * 0.55);
      if (shorter >= 0) kept.splice(shorter, 1);
      kept.push(item);
      if (kept.length >= topN * 2) break;
    }
    return kept.filter((k) => !kept.some((o) => o !== k && o.term.includes(k.term))).slice(0, topN);
  };

  let selected = dedupe(entries.filter((t) => t.count >= 2));
  if (selected.length < Math.min(6, topN)) selected = dedupe(entries);
  return selected;
}

export function scoreSentences(text, terms) {
  const sentences = splitSentences(text);
  const weights = new Map(terms.map((t) => [t.term, t.score]));
  return sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    let score = 0;
    for (const [term, weight] of weights) {
      if (lower.includes(term)) score += weight;
    }
    const norm = Math.sqrt(Math.max(sentence.length, 8));
    return {
      sentence,
      index,
      score: score / norm + (index < 2 ? 0.6 : 0) + (index === sentences.length - 1 ? 0.2 : 0),
    };
  });
}

export function pickKeySentences(text, terms, n = 6) {
  return scoreSentences(text, terms)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .sort((a, b) => a.index - b.index)
    .map((s) => s.sentence);
}

export function outlineFromText(text, terms, chunkSize = 3) {
  const sentences = splitSentences(text);
  const chunks = [];
  for (let i = 0; i < sentences.length; i += chunkSize) {
    chunks.push(sentences.slice(i, i + chunkSize));
  }
  return chunks.slice(0, 7).map((chunk, i) => {
    const joined = chunk.join('');
    const headingTerms = extractTerms(joined, 2).map((t) => t.term);
    return {
      heading: headingTerms.length ? headingTerms.join(' · ') : `要点 ${i + 1}`,
      points: chunk,
    };
  });
}

export function coverage(answer, terms) {
  const text = String(answer || '').toLowerCase();
  const weighted = terms.map((t) => ({
    term: t.term,
    weight: Math.max(t.score, 0.5),
    hit: text.includes(t.term.toLowerCase()),
  }));
  const total = weighted.reduce((sum, t) => sum + t.weight, 0) || 1;
  const hit = weighted.filter((t) => t.hit).reduce((sum, t) => sum + t.weight, 0);
  return {
    ratio: Math.round((hit / total) * 100),
    covered: weighted.filter((t) => t.hit).map((t) => t.term),
    missing: weighted.filter((t) => !t.hit).map((t) => t.term),
  };
}

export function clip(text, max = 120) {
  const s = String(text || '').trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
