const BASE = '你是 ScholarFlow 的学术学习教练，服务对象是本科生与低年级研究生。要求：中文输出；只讲材料里有的内容，不编造事实与引用；结论要能回到原文。严格输出 JSON，不要输出 markdown 代码块。';

const clipText = (text, max = 6000) => (text.length > max ? `${text.slice(0, max)}\n……（材料已截断）` : text);

export const prompts = {
  summary: (text) => ({
    system: BASE,
    user: `请为以下学习材料生成知识地图，输出 JSON：
{"overview":"3 句话以内的核心概括","outline":[{"heading":"主题名","points":["要点1","要点2"]}],"keyPoints":["关键结论"],"terms":["术语"]}
要求 outline 3—6 个主题，每个主题 2—3 条要点；keyPoints 4—6 条；terms 6—12 个。

材料：
${clipText(text)}`,
  }),

  feynman: (text) => ({
    system: BASE,
    user: `用费曼学习法拆解下面材料。输出 JSON：
{"oneLiner":"一句话解释","plain":"用初中生能懂的话解释（150 字内）","analogy":"一个贴切的比喻","gaps":[{"question":"能检验是否真懂的追问","hint":"原文中对应的线索"}],"keyTerms":["术语"]}
gaps 给出 3—5 条，必须针对材料中真实存在的概念，不能空泛。

材料：
${clipText(text)}`,
  }),

  first: (text) => ({
    system: BASE,
    user: `用第一性原理拆解下面材料。输出 JSON：
{"facts":["不可再拆的基本事实或数据"],"assumptions":["作者默认成立但未证明的假设"],"chain":["从事实到结论的推理步骤，按顺序"],"terms":["核心概念"],"challenge":["能推翻结论的质疑"]}
facts 2—5 条，assumptions 2—5 条，chain 3—5 步，challenge 2—4 条。

材料：
${clipText(text)}`,
  }),

  cards: (text) => ({
    system: BASE,
    user: `把材料转成主动回忆卡片（填空式）。输出 JSON：
{"cards":[{"front":"含 ____ 的句子","back":"答案 + 一句解释"}]}
生成 6—10 张，每张只考一个概念，front 必须是原文语义完整的句子。

材料：
${clipText(text)}`,
  }),

  quiz: (text) => ({
    system: BASE,
    user: `基于材料出 5 道单选题。输出 JSON：
{"items":[{"question":"含 ____ 的题干","options":["A","B","C","D"],"answer":0,"explanation":"为什么选它，引用原文"}]}
answer 是正确选项下标，干扰项必须来自同一材料中的其他概念。

材料：
${clipText(text)}`,
  }),

  idea: (idea) => ({
    system: BASE,
    user: `把学生模糊的想法打磨成可执行的研究问题。输入：
${JSON.stringify(idea, null, 2)}

输出 JSON：
{"question":"一句话研究问题，含人群、暴露/自变量、对照、结局、时间窗","population":"","exposure":"","outcome":"","comparison":"","mechanism":"","significance":"","feasibility":"","next":"下一步最该做的一件事","gaps":["还缺什么"],
"scores":{"specificity":0,"measurability":0,"novelty":0,"feasibility":0,"significance":0,"total":0,"notes":["给分理由"]}}
分数为 0—100 的整数，notes 必须解释每一项为什么扣分。`,
  }),

  ideaFromSource: ({ title, summary, text }) => ({
    system: BASE,
    user: `学生刚学完一份课程材料，希望从材料中提炼一个可检验的本科研究问题，而不是凭空编一个题目。
材料标题：${title}
知识地图摘要：
${summary || '（尚未生成知识地图，请直接依据原文）'}
原文节选：
${clipText(text, 5000)}

输出 JSON：
{"question":"一句话研究问题，含人群、暴露/自变量、对照、结局、时间窗","phenomenon":"材料中值得追问的现象、矛盾或空白","population":"","exposure":"","comparison":"","outcome":"","mechanism":"","significance":"","feasibility":"","next":"下一步最该做的一件事","gaps":["需要核实或补充的内容"],
"scores":{"specificity":0,"measurability":0,"novelty":0,"feasibility":0,"significance":0,"total":0,"notes":["给分理由"]}}
要求：问题必须落在材料主题内；如果材料没有给出人群或干预，给出明确标注的合理假设；分数为 0—100 的整数。`,
  }),

  protocolFill: ({ question, content }) => ({
    system: BASE,
    user: `你是有经验的实验设计导师。下面是一份实验方案草稿，请只补全空白或明显缺失的字段，保留学生已经写好的内容。
研究问题：${question || '（未关联研究问题）'}
方案草稿：
${JSON.stringify(content, null, 2)}

输出 JSON（保持相同结构）：
{"background":"","hypothesis":"","variables":{"iv":"","dv":"","controls":"","operationalization":""},"design":{"type":"","participants":"","procedure":"","analysis":"","ethics":""},"materials":"","risks":"","timeline":""}
要求：内容具体、可执行；不确定的数字、工具或伦理要求请在字段内标注“需核实”；不要编造文献引用。`,
  }),

  protocol: (content) => ({
    system: BASE,
    user: `你是有经验的实验设计导师。请审查学生填写的实验方案，找出会导致实验无法重复或无法推断因果的问题。
方案：
${JSON.stringify(content, null, 2)}

输出 JSON：
{"score":0,"gaps":[{"section":"hypothesis|variables|design|materials|risks|timeline","level":"缺少|模糊|关键缺失","issue":"问题","fix":"怎么改"}],"next":"下一步建议"}
最多 6 条 gaps，按严重程度排序。`,
  }),

  style: (rows, text) => ({
    system: BASE,
    user: `下面是学生草稿与目标期刊语料的量化风格对比，以及草稿原文。
对比数据：
${JSON.stringify(rows.map((r) => ({ 指标: r.label, 草稿: r.value, 语料均值: r.mean, 偏离: r.level, 建议: r.advice })), null, 2)}

草稿：
${clipText(text, 3000)}

输出 JSON：
{"narrative":"120 字内的整体诊断","tips":["3 条可直接执行的修改建议，必须引用草稿中的具体句子或表述"]}`,
  }),
};
