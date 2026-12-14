import { splitSentences, splitParagraphs, countWords } from './text.js';

const HEDGES = ['may', 'might', 'could', 'possibly', 'likely', 'appear', 'appears', 'suggest', 'suggests', 'seem', 'seems', 'perhaps', 'probably', 'approximately', 'tend', 'tends', 'arguably', '可能', '或许', '似乎', '大致', '倾向于', '往往', '一般来说', '尚不', '有待', '一定程度上', '推测'];
const BOOSTERS = ['显著', '明显', '证明', '证实', '必然', '显然', 'clearly', 'significantly', 'demonstrate', 'demonstrates', 'prove', 'proves', 'must', 'always', 'never', 'strongly', 'substantially', 'robustly'];
const TRANSITIONS = ['因此', '然而', '此外', '综上', '首先', '其次', '最后', '总之', '另一方面', '与此同时', '基于此', '由此可见', 'hence', 'therefore', 'however', 'moreover', 'furthermore', 'thus', 'consequently', 'in addition', 'overall', 'nevertheless', 'whereas', 'although', 'by contrast'];
const CITATIONS = [
  /\[\d+(?:\s*[-,–]\s*\d+)*\]/g,
  /\([A-Z][A-Za-z'’-]+(?:\s+(?:et al\.?|and [A-Z][A-Za-z'’-]+))?,\s*\d{4}[a-z]?\)/g,
  /（[^（）]{0,30}\d{4}[a-z]?[^（）]{0,10}）/g,
];
const PASSIVE_EN = /\b(?:is|are|was|were|be|been|being)\s+(?:\w+ed|\w+en|made|done|shown|found|given|taken|seen)\b/gi;
const PASSIVE_ZH = /被|受到|由[^，。；]{0,12}/g;
const FIRST_PERSON = /\b(?:we|our|us|i|my)\b/gi;
const FIRST_PERSON_ZH = /我们|本文|本研究|笔者|本人/g;

function countMatches(text, re) {
  re.lastIndex = 0;
  const matches = text.match(re);
  return matches ? matches.length : 0;
}

function countTerms(text, terms) {
  const lower = text.toLowerCase();
  let total = 0;
  for (const term of terms) {
    if (/^[a-z'’-]+$/.test(term)) {
      const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
      total += (lower.match(re) || []).length;
    } else {
      let idx = lower.indexOf(term);
      while (idx !== -1) {
        total += 1;
        idx = lower.indexOf(term, idx + term.length);
      }
    }
  }
  return total;
}

export function styleMetrics(text) {
  const source = String(text || '');
  const sentences = splitSentences(source);
  const paragraphs = splitParagraphs(source);
  const words = countWords(source) || 1;
  const per1000 = (n) => Number(((n / words) * 1000).toFixed(2));
  const lengths = sentences.map((s) => countWords(s));
  const avgSentenceLen = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const variance = lengths.length
    ? lengths.reduce((sum, len) => sum + (len - avgSentenceLen) ** 2, 0) / lengths.length
    : 0;

  const enWords = source.toLowerCase().match(/[a-z][a-z'-]+/g) || [];
  const cjkChars = source.match(/[\u4e00-\u9fa5]/g) || [];
  const tokens = [...enWords, ...cjkChars];
  const unique = new Set(tokens).size;
  const enCount = enWords.length || 1;
  const cjkCount = cjkChars.length || 1;
  const nominalEn = countMatches(source, /\b\w+(?:tion|sion|ment|ance|ence|ity|ness)\b/gi);
  const nominalZh = countMatches(source, /[\u4e00-\u9fa5](?:性|化|度|率)/g);
  const passive = countMatches(source, PASSIVE_EN) + countMatches(source, PASSIVE_ZH);
  const citations = CITATIONS.reduce((sum, re) => sum + countMatches(source, re), 0);
  const question = countMatches(source, /[？?]/g);

  return {
    chars: source.length,
    words,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    avgSentenceLen: Number(avgSentenceLen.toFixed(1)),
    sentenceLenSd: Number(Math.sqrt(variance).toFixed(1)),
    longSentenceRatio: lengths.length
      ? Number(((lengths.filter((l) => l > 45).length / lengths.length) * 100).toFixed(1))
      : 0,
    passiveRate: Number(((passive / Math.max(sentences.length, 1)) * 100).toFixed(1)),
    hedgeRate: per1000(countTerms(source, HEDGES)),
    boosterRate: per1000(countTerms(source, BOOSTERS)),
    transitionRate: per1000(countTerms(source, TRANSITIONS)),
    citationRate: per1000(citations),
    firstPersonRate: per1000(countMatches(source, FIRST_PERSON) + countMatches(source, FIRST_PERSON_ZH)),
    nominalizationRate: per1000(
      (nominalEn / enCount) * 100 + (nominalZh / cjkCount) * 100,
    ),
    ttr: Number((unique / Math.max(tokens.length, 1)).toFixed(3)),
    avgParagraphLen: paragraphs.length
      ? Number((words / paragraphs.length).toFixed(1))
      : words,
    questionRate: Number(((question / Math.max(sentences.length, 1)) * 100).toFixed(1)),
  };
}

export const METRICS = [
  { key: 'avgSentenceLen', label: '平均句长', unit: '字/句', high: '句长明显偏长，建议把 40 字以上的句子拆开，保证一句只承载一个主张。', low: '句子偏短碎，可用从句或连接词合并相关命题，让论证更连贯。' },
  { key: 'longSentenceRatio', label: '长句占比', unit: '%', high: '长句比例过高，读者负担重，建议按逻辑层级切分。', low: '长句很少，复杂条件与限定可能表达不足，可适度使用从句。' },
  { key: 'passiveRate', label: '被动语态密度', unit: '/百句', high: '被动结构偏多，主动语态能让行为主体更清楚，尤其是讨论部分。', low: '主动语态占绝对多数，方法部分可适当使用被动以突出程序。' },
  { key: 'hedgeRate', label: '模糊限制语', unit: '/千字', high: '限制语偏多会削弱结论力度，证据充分处可改用更确定的表述。', low: '表述偏绝对，对推断性结论建议补充 may / 可能 等限制语。' },
  { key: 'boosterRate', label: '强断言词', unit: '/千字', high: '强断言偏多，若证据不足易被质疑，需区分观察事实与推论。', low: '结论力度偏弱，可在证据最强处使用 demonstrate / 显著 等表达。' },
  { key: 'transitionRate', label: '逻辑连接词', unit: '/千字', high: '连接词密度偏高，注意不要用连接词掩盖真实的逻辑跳跃。', low: '段落间缺少显式逻辑标记，转折与因果处应补充连接词。' },
  { key: 'citationRate', label: '引用密度', unit: '/千字', high: '引用非常密集，注意整合为自己的论证，而不是罗列文献。', low: '引用密度偏低，关键论断缺少文献支撑，建议补充近五年权威期刊来源。' },
  { key: 'firstPersonRate', label: '第一人称', unit: '/千字', high: '第一人称偏多，可按期刊要求改用「本研究」或被动结构。', low: '几乎没有第一人称，若期刊允许，可用 we 明确研究贡献。' },
  { key: 'nominalizationRate', label: '名词化程度', unit: '/百词', high: '名词化程度高，句子偏抽象，适当改回动词可提升可读性。', low: '名词化不足，语体偏口语化，可将动作压缩为名词短语。' },
  { key: 'ttr', label: '词汇丰富度', unit: 'TTR', high: '词汇变化过大，注意术语一致性，同一概念不要频繁换词。', low: '用词重复较多，可替换部分高频词并精简冗余表达。' },
  { key: 'avgParagraphLen', label: '段长', unit: '字/段', high: '段落偏长，建议按「一个段落一个论点」拆分。', low: '段落偏短，论证展开不足，可将相关证据并入同一段。' },
  { key: 'questionRate', label: '疑问句占比', unit: '%', high: '疑问句偏多，正式论文中应改为陈述式的研究问题表述。', low: '几乎没有疑问句，符合学术语体。' },
];

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function radarDims(metrics) {
  return [
    { label: '句长', value: Math.round(clamp01((metrics.avgSentenceLen - 12) / 50) * 100) },
    { label: '被动语态', value: Math.round(clamp01(metrics.passiveRate / 80) * 100) },
    { label: '模糊限制', value: Math.round(clamp01(metrics.hedgeRate / 25) * 100) },
    { label: '逻辑连接', value: Math.round(clamp01(metrics.transitionRate / 30) * 100) },
    { label: '引用密度', value: Math.round(clamp01(metrics.citationRate / 15) * 100) },
    { label: '词汇丰富', value: Math.round(clamp01((metrics.ttr - 0.3) / 0.55) * 100) },
  ];
}

export function buildProfile(docs) {
  const list = docs.map((d) => styleMetrics(d.text));
  if (!list.length) return null;
  const metrics = {};
  for (const def of METRICS) {
    const values = list.map((m) => m[def.key]);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
    metrics[def.key] = { mean: Number(mean.toFixed(2)), sd: Number(sd.toFixed(2)) };
  }
  const avg = {};
  for (const def of METRICS) avg[def.key] = metrics[def.key].mean;
  return {
    count: list.length,
    docs: docs.map((d, i) => ({ name: d.name, metrics: list[i] })),
    metrics,
    radar: radarDims(avg),
  };
}

export function compareToProfile(text, profile) {
  const metrics = styleMetrics(text);
  const rows = METRICS.map((def) => {
    const value = metrics[def.key];
    const ref = profile?.metrics?.[def.key];
    if (!ref) {
      return { key: def.key, label: def.label, unit: def.unit, value, mean: null, z: null, level: '—', advice: '暂无对照语料' };
    }
    const sd = ref.sd > 0.001 ? ref.sd : Math.max(Math.abs(ref.mean) * 0.15, 0.01);
    const z = (value - ref.mean) / sd;
    const level = z >= 1 ? '偏高' : z <= -1 ? '偏低' : '接近';
    const advice = level === '偏高' ? def.high : level === '偏低' ? def.low : '与所选语料特征一致，保持即可。';
    return { key: def.key, label: def.label, unit: def.unit, value, mean: ref.mean, z: Number(z.toFixed(2)), level, advice };
  });
  return { metrics, radar: radarDims(metrics), rows };
}
