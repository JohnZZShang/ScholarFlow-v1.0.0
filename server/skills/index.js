import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'server', 'skills');

const DEFINITIONS = [
  {
    id: 'zh',
    name: '中文语体改写',
    lang: 'zh',
    desc: '面向中文生物医学文本：长短句交错、弱化直线因果、补足边界与不确定性，贴近资深作者语感。',
    file: 'humanize-zh.md',
    fields: '生物 / 医学 / 临床',
  },
  {
    id: 'en',
    name: '英文语体改写',
    lang: 'en',
    desc: '面向英文生物医学稿件：对齐 NEJM / Nature Medicine 等刊的句法节奏、效应量表述与限定语习惯。',
    file: 'humanize-en.md',
    fields: 'Biomedical / Clinical',
  },
];

const OUTPUT_RULE = `

--------------------------------------------------------------------
【平台输出约束】
1. 只输出改写后的正文，不要输出修改说明、对照表、前后对比或“以下是改写”。
2. 不要使用 Markdown 代码块包裹正文。
3. 保留原文的语言（中文原文输出中文，英文原文输出英文）。
4. 不得新增、修改或编造任何数据、样本量、统计量、引用条目与结论方向。
5. 若原文缺少伦理、注册或数据可用性声明，不要虚构，只在正文末尾以【提示】列出需要作者补充的项。`;

const cache = new Map();

export function listSkills() {
  return DEFINITIONS.map((def) => {
    const skill = loadSkill(def.id);
    return {
      id: def.id,
      name: def.name,
      lang: def.lang,
      desc: def.desc,
      fields: def.fields,
      chars: skill?.prompt?.length || 0,
    };
  });
}

export function loadSkill(id) {
  const def = DEFINITIONS.find((s) => s.id === id);
  if (!def) return null;
  if (!cache.has(id)) {
    const file = path.join(ROOT, def.file);
    const prompt = fs.readFileSync(file, 'utf8');
    cache.set(id, { ...def, prompt });
  }
  return cache.get(id);
}

export function skillPrompt(id) {
  const skill = loadSkill(id);
  if (!skill) return null;
  return {
    id: skill.id,
    name: skill.name,
    lang: skill.lang,
    system: `${skill.prompt}${OUTPUT_RULE}`,
  };
}
