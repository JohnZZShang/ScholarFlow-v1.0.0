import { extractTerms, pickKeySentences, outlineFromText, clip } from '../lib/text.js';

const sentenceWith = (text, term) =>
  (text.split(/(?<=[。！？；;.!?])/).find((s) => s.includes(term)) || '').trim();

export function mockSummary(text) {
  const terms = extractTerms(text, 14);
  const keyPoints = pickKeySentences(text, terms, 6);
  const outline = outlineFromText(text, terms);
  const names = terms.slice(0, 3).map((t) => t.term);
  return {
    overview: `材料围绕 ${names.join('、')} 展开，核心结论可以概括为：${clip(keyPoints[0] || '', 80)}`,
    outline,
    keyPoints,
    terms: terms.map((t) => t.term),
    method: '规则引擎：关键词加权 + 抽取式摘要（上传材料后离线生成，不调用外部模型）',
  };
}

export function mockFeynman(text) {
  const terms = extractTerms(text, 10);
  const keys = pickKeySentences(text, terms, 5);
  const t = terms.map((x) => x.term);
  const gaps = terms.slice(0, 5).map((term) => {
    const evidence = sentenceWith(text, term.term);
    return {
      question: `「${term.term}」在这里扮演什么角色？如果把它拿掉，材料中的结论还成立吗？`,
      hint: evidence ? clip(evidence, 90) : '回到原文找到这个词首次出现的位置。',
    };
  });
  return {
    oneLiner: clip(keys[0] || '', 100),
    plain: `用大白话说：这段材料想解决的问题是「${t[0] || '这个概念'}」为什么重要。它先给出一个可以观察的事实，再解释背后的原因，最后说明这个原因在什么条件下才成立。你可以把它复述成：${clip(keys[1] || keys[0] || '', 90)}`,
    analogy: `把「${t[0] || '核心概念'}」想成一个容量固定的背包：能装的东西有限，装多了就必须先取出一些。材料里的「${t[1] || '限制条件'}」就是决定能装多少的那条规则。`,
    gaps,
    keyTerms: t.slice(0, 6),
    method: '规则引擎：术语抽取 + 关键句定位生成追问',
  };
}

export function mockFirstPrinciples(text, terms = []) {
  const all = terms.length ? terms : extractTerms(text, 10);
  const sentences = text.split(/(?<=[。！？；;.!?])/).map((s) => s.trim()).filter(Boolean);
  const factRe = /\d|%|称为|定义|指的是|约为|等于|定律|原理/;
  const assumeRe = /假设|认为|通常|一般|往往|应该|必须|假定|如果/;
  const facts = sentences.filter((s) => factRe.test(s)).slice(0, 4);
  const assumptions = sentences.filter((s) => assumeRe.test(s)).slice(0, 4);
  return {
    facts: facts.length ? facts : sentences.slice(0, 3),
    assumptions: assumptions.length ? assumptions : ['材料中没有显式写出假设，需要你补出：作者的结论依赖哪条默认前提？'],
    chain: pickKeySentences(text, all, 4),
    terms: all.slice(0, 8).map((x) => x.term),
    challenge: [
      `如果「${all[1]?.term || '前提条件'}」不成立，结论会往哪个方向变化？`,
      `把材料中的「${all[0]?.term || '核心概念'}」替换成相反的情况，会出现什么反例？`,
      `作者用哪一条基本事实支撑了最强的那个断言？`,
    ],
    method: '规则引擎：事实句 / 假设句模式识别',
  };
}

function clozeCard(sentence, term) {
  const index = sentence.indexOf(term);
  if (index === -1) return null;
  const front = `${sentence.slice(0, index)}____${sentence.slice(index + term.length)}`;
  return { front: clip(front, 160), back: `${term}\n\n原文：${clip(sentence, 160)}` };
}

export function mockCards(text, limit = 8) {
  const terms = extractTerms(text, limit + 6);
  const cards = [];
  const used = new Set();
  for (const term of terms) {
    if (used.has(term.term)) continue;
    const sentence = sentenceWith(text, term.term);
    if (!sentence || sentence.length < 15) continue;
    const card = clozeCard(sentence, term.term);
    if (card) {
      cards.push(card);
      used.add(term.term);
    }
    if (cards.length >= limit) break;
  }
  return cards;
}

export function mockQuiz(text, limit = 5) {
  const terms = extractTerms(text, 16);
  const items = [];
  for (const term of terms) {
    const sentence = sentenceWith(text, term.term);
    if (!sentence || sentence.length < 18) continue;
    const distractors = terms
      .filter((t) => t.term !== term.term && Math.abs(t.score - term.score) < term.score * 1.5)
      .slice(0, 3)
      .map((t) => t.term);
    while (distractors.length < 3) {
      const fallback = terms.find((t) => t.term !== term.term && !distractors.includes(t.term))?.term;
      if (!fallback) break;
      distractors.push(fallback);
    }
    if (distractors.length < 3) continue;
    const options = [term.term, ...distractors];
    const rotation = items.length % options.length;
    const rotated = [...options.slice(rotation), ...options.slice(0, rotation)];
    const index = sentence.indexOf(term.term);
    if (index < 0) continue;
    items.push({
      question: `${sentence.slice(0, index)}____${sentence.slice(index + term.term.length)}`,
      options: rotated,
      answer: rotated.indexOf(term.term),
      explanation: `原文：${clip(sentence, 160)}`,
    });
    if (items.length >= limit) break;
  }
  return items;
}

const VAGUE = ['一些', '很多', '各种', '相关', '东西', '方面', '比较好', '更好', '差不多', '之类', '等等', '感觉', '好像'];
const MEASURE = ['测量', '问卷', '量表', '任务', '评分', '浓度', '反应时', '正确率', '准确率', '问卷', '题项', '秒', '毫秒', '次数', '频率'];
const COMPARE = ['相比', '对照', '相比于', '与控制组', '差异', '升高', '降低', '增加', '减少', '高于', '低于'];
const POPULATION = ['大学生', '中学生', '小学生', '儿童', '青少年', '成年人', '老年', '患者', '被试', '参与者', '样本', '人群'];
const MECHANISM = ['机制', '中介', '调节', '原因', '路径', '因为', '导致', '通过'];
const SIG = ['政策', '临床', '教学', '教育', '应用', '价值', '干预', '公共卫生', '产业'];

function countHits(text, list) {
  return list.filter((w) => text.includes(w)).length;
}

function clampScore(n) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function scoreIdea(idea) {
  const joined = [idea.phenomenon, idea.population, idea.exposure, idea.outcome, idea.comparison, idea.mechanism, idea.significance, idea.constraints]
    .filter(Boolean)
    .join(' ');
  const vagueHits = countHits(joined, VAGUE);
  let specificity = 28;
  specificity += countHits(joined, POPULATION) ? 12 : 0;
  specificity += countHits(joined, MEASURE) ? 12 : 0;
  specificity += countHits(joined, COMPARE) ? 10 : 0;
  specificity += /\d/.test(joined) ? 8 : 0;
  specificity += joined.length > 60 ? 8 : 0;
  specificity += countHits(joined, MECHANISM) ? 8 : 0;
  specificity -= Math.min(vagueHits * 6, 24);

  const measurability = clampScore(
    30 +
      (idea.outcome ? 22 : 0) +
      (countHits(idea.outcome || '', MEASURE) ? 20 : 0) +
      (idea.exposure ? 14 : 0) +
      (idea.comparison ? 14 : 0),
  );
  const novelty = clampScore(
    34 +
      (idea.mechanism && idea.mechanism.length > 20 ? 22 : 0) +
      (String(idea.phenomenon || '').length > 30 ? 16 : 0) +
      (idea.constraints ? 8 : 0) -
      (joined.length < 40 ? 10 : 0),
  );
  const feasibility = clampScore(
    36 +
      (idea.constraints ? 24 : 0) +
      (idea.population ? 14 : 0) +
      (/(周|天|小时|个月|校内|实验室)/.test(joined) ? 14 : 0) -
      (/(全国|跨国|十年|全部)/.test(joined) ? 12 : 0),
  );
  const significance = clampScore(28 + (countHits(joined, SIG) ? 26 : 0) + (idea.significance && idea.significance.length > 25 ? 24 : 0));
  const total = Math.round(specificity * 0.3 + measurability * 0.28 + novelty * 0.14 + feasibility * 0.16 + significance * 0.12);

  const notes = [];
  if (!idea.population) notes.push('尚未说明研究对象：补上人群、年龄段与排除标准，问题才能被抽样。');
  if (!idea.outcome) notes.push('缺少结局指标：想清楚“变好了”用什么数值体现。');
  if (!idea.comparison) notes.push('缺少对照：没有比较对象时，“影响”无法被识别。');
  if (vagueHits) notes.push(`检测到 ${vagueHits} 处模糊表述，已提示替换为可测量的定义。`);
  if (specificity >= 75) notes.push('人群—暴露—结局三要素齐全，已经是一个可以落地的问题。');
  else if (specificity >= 45) notes.push('已有基本要素，但剂量、时间窗或排除标准仍可写得更精确。');
  else notes.push('问题仍偏笼统：先补上人群与结局，再谈机制。');
  if (!idea.comparison && !idea.constraints) notes.push('缺少对照与资源约束，可行性评分会被压低。');
  return {
    specificity: clampScore(specificity),
    measurability,
    novelty,
    feasibility,
    significance,
    total,
    notes,
  };
}

export function structureIdea(idea) {
  const pop = idea.population || '目标人群';
  const exp = idea.exposure || '关键自变量';
  const out = idea.outcome || '结局指标';
  const cmp = idea.comparison || '对照条件';
  const question = `在${pop}中，与${cmp}相比，${exp}是否会改变${out}？${
    idea.mechanism ? `其潜在机制可能涉及${clip(idea.mechanism, 40)}。` : ''
  }`;
  const gaps = [];
  if (!idea.population) gaps.push('研究对象过于笼统，先确定人群与排除标准。');
  if (!idea.exposure) gaps.push('自变量还不够具体：它是一次性暴露，还是持续一段时间？');
  if (!idea.outcome) gaps.push('结局需要可量化：确定测量工具、单位与时间窗。');
  if (!idea.comparison) gaps.push('缺少对照条件，任何“影响”都无法被识别。');
  if (!idea.constraints) gaps.push('没有时间与资源约束，方案容易过度扩张。');
  if (!gaps.length) gaps.push('问题已具备可操作性，下一步进入实验设计并核查效应量依据。');
  return {
    question,
    population: pop,
    exposure: exp,
    outcome: out,
    comparison: cmp,
    mechanism: idea.mechanism || '',
    significance: idea.significance || '',
    feasibility: idea.constraints || '',
    next: '先检索该主题的元分析或系统综述，用已有效应量支撑样本量估算。',
    gaps,
  };
}

export function ideaFromMaterial(source, summary) {
  const terms =
    Array.isArray(summary?.terms) && summary.terms.length
      ? summary.terms
      : extractTerms(source.content, 8).map((t) => t.term);
  const text = String(source.content || '');
  const firstMatch = (pattern) => {
    const match = text.match(pattern);
    return match ? match[1].trim() : '';
  };
  const overview = summary?.overview || clip(text.replace(/\s+/g, ' '), 180);
  const topic = terms[0] || source.title;
  const population =
    firstMatch(/([\u4e00-\u9fa5]{0,6}(?:大学生|本科生|研究生|学生|被试|参与者|患者|儿童|青少年))/) ||
    '材料涉及的目标人群（需明确年龄段与纳入标准）';
  const exposure =
    firstMatch(/在([^，。；]{2,40}?)(?:的)?条件下/) ||
    `材料中的关键条件「${topic}」（需具体化剂量与操纵方式）`;
  const measure = firstMatch(/(正确率|错误率|反应时|成绩|得分|认知负荷|迁移表现)/);
  const task = firstMatch(/(Go\/No-Go|Stroop|N-back|问卷|量表)/i);
  const outcome =
    [task, measure].filter(Boolean).join(' ') || '材料中的主要结局指标（需选择并量化）';
  const comparison = firstMatch(/与([^，。；]{2,30}?)相比/) || '常规条件或空白对照';
  const seed = {
    phenomenon: overview,
    population,
    exposure,
    comparison,
    outcome,
    mechanism: '',
    significance: `为「${topic}」相关实践提供可检验的证据`,
    constraints: '一学期内、校内可招募的样本',
    domain: terms.slice(0, 3).join(' / ') || source.title,
  };
  const structured = structureIdea(seed);
  return { ...structured, domain: seed.domain, scores: scoreIdea(seed), title: `基于《${source.title}》的研究问题` };
}

const isBlank = (value) => !String(value ?? '').trim();

export function fillProtocol(content, idea) {
  const structured = idea?.structured || {};
  const question = structured.question || '';
  const next = JSON.parse(JSON.stringify(content || {}));
  next.variables = next.variables || {};
  next.design = next.design || {};
  const set = (target, key, value) => {
    if (isBlank(target[key]) && !isBlank(value)) target[key] = value;
  };
  const comparison = structured.comparison || '对照条件';
  const exposure = structured.exposure || '自变量';
  const outcome = structured.outcome || '结局指标';
  const iv = structured.exposure || '自变量（需具体化：剂量、持续时间、操纵方式）';
  const dv = structured.outcome || '主要结局指标（需给出量表/任务、单位与测量时间窗）';

  set(next.variables, 'iv', iv);
  set(next.variables, 'dv', dv);
  set(next.variables, 'controls', '年龄、性别、基线水平等混杂因素（需按学科补充）');
  set(next.variables, 'operationalization', '写明每个变量的测量工具、单位、评分者与时间窗（需核实）');
  set(
    next,
    'background',
    question
      ? `本研究拟回答：${question}\n现有材料提示该问题尚未被充分检验，需补充 2—3 句同领域文献背景（需核实）。`
      : '本研究拟回答一个可检验的实证问题；现有课程材料提示该问题尚未被充分检验，需补充 2—3 句同领域文献背景（需核实）。',
  );
  set(
    next,
    'hypothesis',
    question
      ? `与${comparison}相比，${exposure}会改变${outcome}；若成立，将为相关教学设计提供依据。`
      : `核心假设：${iv}会改变${dv}；需补充方向、剂量与理论依据（需核实）。`,
  );
  set(next.design, 'type', '随机对照实验');
  set(
    next.design,
    'participants',
    structured.population
      ? `${structured.population}；样本量需用功效分析确认，并写明纳入/排除标准。`
      : '目标人群与样本量（需用功效分析确认，并写明纳入/排除标准）',
  );
  set(next.design, 'procedure', '1. 招募与筛选；2. 知情同意与基线测量；3. 随机分组并实施干预；4. 在预设时间窗测量结局；5. 数据清洗与分析。');
  set(
    next.design,
    'analysis',
    '先做描述统计与基线平衡检查；主要结局采用与设计匹配的检验（如两组 t 检验/协方差分析）；报告效应量与 95% CI；显著性水平 α=0.05。',
  );
  set(next.design, 'ethics', '知情同意、匿名化、可随时退出；涉及人类被试需通过伦理审查（需核实）。');
  set(next, 'materials', '问卷/实验任务/设备/指导语清单（需补充具体名称与版本）。');
  set(next, 'risks', '招募不足、脱失、测量误差与练习效应；对应预案：扩大招募渠道、意向性分析、标准化培训与随机化顺序。');
  set(next, 'timeline', '第 1—2 周：伦理与材料准备；第 3—5 周：招募与基线；第 6—8 周：干预与测量；第 9—10 周：分析与写作。');
  return next;
}

export function coachProtocol(content) {
  const sections = [
    ['hypothesis', '研究假设', content.hypothesis],
    ['variables', '变量与操作化', Object.values(content.variables || {}).join(' ')],
    ['design', '研究设计与程序', Object.values(content.design || {}).join(' ')],
    ['materials', '材料与工具', content.materials],
    ['risks', '风险与伦理', content.risks],
    ['timeline', '时间线', content.timeline],
  ];
  const gaps = [];
  for (const [key, label, value] of sections) {
    const text = String(value || '').trim();
    if (text.length < 12) {
      gaps.push({ section: key, level: '缺少', issue: `${label} 尚未填写或过于简短`, fix: `至少写出：做什么、怎么做、如何判断成功。` });
    } else if (/一些|大概|差不多|比较好|等等|之类/.test(text)) {
      gaps.push({ section: key, level: '模糊', issue: `${label} 中存在不可操作的表述`, fix: '把“比较好/一些”替换为具体数值、工具名称或时间窗。' });
    }
  }
  const designText = Object.values(content.design || {}).join(' ');
  if (!/(n\s*=|样本量|每组|power|功效)/i.test(designText)) {
    gaps.push({ section: 'design', level: '关键缺失', issue: '没有样本量或统计功效说明', fix: '用平台的功效计算器，按预期效应量给出每组人数与脱落率。' });
  }
  if (!/(随机|匹配|对照|平衡)/.test(designText)) {
    gaps.push({ section: 'design', level: '关键缺失', issue: '缺少对照与随机化策略', fix: '说明对照组条件与分配方式，否则无法排除混杂。' });
  }
  const filled = sections.filter(([, , v]) => String(v || '').trim().length >= 12).length;
  return {
    score: Math.round((filled / sections.length) * 100),
    gaps: gaps.slice(0, 6),
    next: gaps.length
      ? `优先补齐：${gaps[0].issue}。${gaps[0].fix}`
      : '协议要素已齐全，建议请导师或同学做一次“逐条复现”审查：只读你的协议，能否重复出实验？',
    method: '规则引擎：结构完整性 + 可操作表述检查',
  };
}

export function coachIdeaStep(step, value) {
  const text = String(value || '');
  const tips = [];
  if (step === 'phenomenon') {
    if (text.length < 25) tips.push('先把现象写成“谁在什么情境下出现了什么反常”，而不是“我想研究 X”。');
    tips.push('追问三次“为什么”，把第一层现象推进到第二层机制。');
  }
  if (step === 'population') {
    if (!countHits(text, POPULATION)) tips.push('人群需要可识别：年龄段、身份、排除标准缺一不可。');
  }
  if (step === 'outcome') {
    if (!countHits(text, MEASURE)) tips.push('结局要能落到一个数值：量表分、反应时、浓度、比例。');
    tips.push('想清楚测量时间窗：暴露后立即测，还是一周后测？');
  }
  if (text.length < 12) tips.push('当前内容过短，先写满一句完整的话，再进行打磨。');
  return { tips, hint: '好的研究问题通常能被一句话复述，并且包含人群、暴露、对照、结局与时间窗。' };
}

export function mockStyleNarrative(rows) {
  const high = rows.filter((r) => r.level === '偏高').slice(0, 3);
  const low = rows.filter((r) => r.level === '偏低').slice(0, 3);
  const parts = [];
  if (!high.length && !low.length) {
    parts.push('你的草稿与所选语料的写作特征基本一致，可以直接进入逐段打磨。');
  } else {
    if (high.length) parts.push(`与语料相比，你的草稿在 ${high.map((r) => r.label).join('、')} 上偏高。`);
    if (low.length) parts.push(`在 ${low.map((r) => r.label).join('、')} 上偏低。`);
    parts.push('优先处理对审稿人观感影响最大的两项：句长与断言强度。');
  }
  return { narrative: parts.join(''), tips: [...high, ...low].slice(0, 3).map((r) => `${r.label}：${r.advice}`) };
}
