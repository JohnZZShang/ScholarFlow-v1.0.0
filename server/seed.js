const CORPUS = [
  {
    field: '心理学',
    name: '示例语料 A｜工作记忆与学业表现（纵向追踪）',
    text: '近年来，工作记忆容量与学业表现之间的关系受到广泛关注。多项研究表明，工作记忆容量能够预测阅读理解与数学问题解决的成绩（Alloway et al., 2005）。然而，这一关系可能受到加工速度与注意控制的调节，其机制仍有待进一步澄清。本研究采用纵向追踪设计，试图检验工作记忆容量对学业成绩的影响是否具有稳定性。我们认为，现有证据尚不足以支持单一因果路径的解释，未来研究需要更严格的实验操纵。',
  },
  {
    field: '心理学',
    name: '示例语料 B｜n-back 任务与数学成绩',
    text: '本研究招募了 312 名大学生，采用 n-back 任务测量工作记忆容量，并收集其期末成绩。结果显示，工作记忆容量与数学成绩呈显著正相关（r = 0.41）。进一步的中介分析表明，注意控制在其中起部分中介作用。这些结果支持了工作记忆的多成分模型，并为教学干预提供了依据。',
  },
  {
    field: '计算机科学',
    name: '示例语料 A｜Multi-hop RAG',
    text: 'Existing retrieval-augmented generation systems often fail when the evidence spans multiple documents. We present a multi-hop retrieval framework that iteratively reformulates queries and aggregates evidence across sources. Across three benchmarks, our method improves answer accuracy by 11.4% over strong baselines. These gains suggest that query reformulation is a critical component, although the approach may incur additional latency in large collections.',
  },
  {
    field: '计算机科学',
    name: '示例语料 B｜图神经网络的跨文档检索',
    text: '本文提出一种基于图神经网络的跨文档检索方法。该方法首先构建实体共现图，随后通过消息传递学习节点表示。实验表明，该方法在多个数据集上优于基线模型。我们认为，图结构能够有效缓解长文本中的信息丢失问题，但其计算开销仍然较高。',
  },
  {
    field: '材料科学',
    name: '示例语料 A｜二维二硫化钼薄膜',
    text: '我们制备了不同厚度的二维二硫化钼薄膜，并系统表征了其光致发光特性。随着层数减少，带隙由间接跃迁转为直接跃迁，发光强度显著增强。该现象可能与量子限域效应有关。本文结果为二维材料在光电器件中的应用提供了实验依据。',
  },
  {
    field: '材料科学',
    name: '示例语料 B｜钙钛矿电池钝化策略',
    text: 'Perovskite solar cells have attracted intense interest owing to their rapidly rising power conversion efficiency. Here we report a passivation strategy using a bifunctional molecule that suppresses surface defects. Devices retain 92% of their initial efficiency after 1000 hours of operation. The observed improvement appears to arise from reduced non-radiative recombination, and further optimization could reasonably be expected.',
  },
  {
    field: '公共卫生',
    name: '示例语料 A｜PM2.5 与儿童就诊',
    text: '本研究基于某省 2019—2023 年的监测数据，分析空气细颗粒物暴露与儿童呼吸道就诊量之间的关联。采用分布滞后非线性模型控制气象因素后，PM2.5 浓度每升高 10 μg/m³，就诊风险增加 3.2%（95% CI: 1.8%—4.7%）。结果提示，短期暴露可能存在滞后效应，但生态学设计限制了因果推断。',
  },
  {
    field: '公共卫生',
    name: '示例语料 B｜基层卫生服务障碍',
    text: '人口老龄化对基层卫生服务体系提出了新的要求。通过对 12 个社区卫生服务中心的访谈，我们发现人力资源短缺与信息系统碎片化是最突出的障碍。因此，建议在政策层面加强全科医生培养，并推动区域健康信息平台建设。上述建议需要更大规模的实证检验。',
  },
];

const LEARN_DEMO = {
  title: '工作记忆与认知负荷：学习为什么会失败',
  text: '工作记忆是人在短时间内保持并操作信息的有限系统。经典研究认为，其容量约为四个组块，且这一限制是学习过程的核心瓶颈。当学习材料中的元素相互作用强烈时，学习者必须同时在工作记忆中保持多个元素，这种负荷被称为内在认知负荷。材料呈现方式不当产生的额外负担，则被称为外在认知负荷。二者共同占用有限的工作记忆资源，一旦超出容量，理解就会中断。因此，教学设计的关键并不是增加信息量，而是减少无关负荷，并让相关负荷指向图式的建构。例如，把文字与图示在空间上整合，可以减少注意力在两者之间来回切换的成本，这一效应被称为空间邻近效应。另一个常被忽视的因素是学习者已有知识：专家可以把多个元素组织成一个组块，因此同样的材料对新手而言负荷更高。这意味着，任何关于学习效率的结论都必须说明它适用于哪一类学习者。',
};

function makeCsv() {
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const lines = ['participant_id,group,reaction_time_ms,accuracy,sleep_hours,age'];
  for (let i = 1; i <= 60; i += 1) {
    const treated = i % 2 === 0;
    const sleep = 5.2 + rand() * 3.4;
    const base = 620 - (treated ? 46 : 0) - (sleep - 6.8) * 24 + rand() * 90;
    const rt = Math.max(280, Math.round(base));
    const acc = Math.min(1, Math.max(0.42, (treated ? 0.78 : 0.7) + rand() * 0.16 - (6.8 - sleep) * 0.012));
    lines.push(`${i},${treated ? 'treatment' : 'control'},${rt},${acc.toFixed(3)},${sleep.toFixed(1)},${18 + Math.round(rand() * 6)}`);
  }
  return lines.join('\n');
}

const DEMO_IDEA = {
  title: '睡眠不足是否会削弱大学生的抑制控制能力？',
  domain: '心理学 / 认知神经科学',
  raw: '我想研究熬夜和注意力之间的关系，感觉同学们熬夜以后更容易冲动，但不确定怎么测量。',
  structured: {
    question: '在 18—25 岁大学生中，与保证 8 小时睡眠相比，连续 3 晚睡眠限制至 5 小时是否会降低抑制控制任务（Go/No-Go）中的正确率？',
    population: '18—25 岁在校大学生，无睡眠障碍与精神疾病史',
    exposure: '连续 3 晚睡眠限制（卧床 5 小时）vs 正常睡眠（≥7.5 小时）',
    outcome: 'Go/No-Go 任务的 No-Go 正确率与反应时',
    mechanism: '前额叶皮层在睡眠剥夺后代谢下降，抑制控制依赖该区域',
    feasibility: '可在校内睡眠实验室完成，单次实验约 4 小时，样本可在 6 周内招募完毕',
    next: '先检索睡眠限制与抑制控制的元分析，确认效应量后再决定样本量',
  },
  scores: {
    specificity: 82,
    measurability: 88,
    novelty: 61,
    feasibility: 79,
    significance: 74,
    total: 77,
    notes: [
      '已明确人群、暴露与结局，具备可操作性',
      '建议补充效应量依据，用于样本量估算',
      '“熬夜”这类口语表达已替换为可测量的暴露定义',
    ],
  },
};

const DEMO_PROTOCOL = {
  title: '睡眠限制对大学生抑制控制的影响：随机对照实验',
  content: {
    hypothesis: '连续 3 晚睡眠限制至 5 小时会显著降低 Go/No-Go 任务 No-Go 正确率，并延长 No-Go 反应时；效应在基线抑制控制较差者中更明显。',
    variables: {
      iv: '睡眠条件（限制 5 小时 / 正常 ≥7.5 小时），组间随机分配',
      dv: 'No-Go 正确率（%）、No-Go 反应时（ms）',
      controls: '年龄、性别、 Chronotype、咖啡因摄入、实验前一周睡眠时长、任务顺序',
      operationalization: '睡眠时长用活动记录仪（actigraphy）客观记录，辅以睡眠日记；抑制控制用 64 试次 Go/No-Go 任务。',
    },
    design: {
      type: '随机对照实验（两组前后测）',
      participants: '计划招募 64 人（每组 32 人），按 α=0.05、power=0.80、预期效应量 d=0.7 估算，考虑 15% 脱落。',
      procedure: '第 1 天基线测评与佩戴活动记录仪；第 2—4 天执行睡眠条件；第 5 天上午 9:00 统一进行任务测评，控制光照与咖啡因。',
      analysis: '以基线成绩为协变量的 ANCOVA；报告效应量与 95% 置信区间；对缺失数据采用多重插补。',
      ethics: '知情同意、睡眠限制风险告知、中途退出机制，通过伦理委员会审查。',
    },
    materials: '活动记录仪、Go/No-Go 实验程序（PsychoPy）、睡眠日记、咖啡因摄入问卷。',
    risks: '睡眠限制可能引起短期困倦与情绪波动，设置中途终止标准与随访问询。',
    timeline: '第 1—2 周方案定稿与伦理申请；第 3—6 周招募与实验；第 7—8 周数据分析与撰写。',
  },
};

export function seedIfEmpty({ all, one, run, now }) {
  const stamp = now();
  const corpusCount = one('SELECT COUNT(*) AS n FROM corpus')?.n ?? 0;
  if (corpusCount === 0) {
    for (const doc of CORPUS) {
      run('INSERT INTO corpus (field, name, text, created_at) VALUES (?, ?, ?, ?)', doc.field, doc.name, doc.text, stamp);
    }
  }

  const sourceCount = one('SELECT COUNT(*) AS n FROM learn_sources')?.n ?? 0;
  if (sourceCount === 0) {
    const res = run(
      'INSERT INTO learn_sources (title, kind, origin, content, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      LEARN_DEMO.title,
      'demo',
      '内置示例',
      LEARN_DEMO.text,
      JSON.stringify({ chars: LEARN_DEMO.text.length }),
      stamp,
    );
    const sourceId = Number(res.lastInsertRowid);
    const due = new Date().toISOString();
    run(
      'INSERT INTO cards (source_id, front, back, ease, interval, reps, lapses, due, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      sourceId,
      '工作记忆容量约为 ____ 个组块，这一限制是学习过程的核心瓶颈。',
      '四个组块。容量限制使同时保持多个元素变得困难，因此教学设计要控制负荷。',
      2.5,
      1,
      1,
      0,
      due,
      stamp,
    );
  }

  const datasetCount = one('SELECT COUNT(*) AS n FROM datasets')?.n ?? 0;
  if (datasetCount === 0) {
    const csv = makeCsv();
    run(
      'INSERT INTO datasets (name, csv, rows, columns, created_at) VALUES (?, ?, ?, ?, ?)',
      '示例数据：睡眠与反应时',
      csv,
      60,
      JSON.stringify(['participant_id', 'group', 'reaction_time_ms', 'accuracy', 'sleep_hours', 'age']),
      stamp,
    );
  }

  const ideaCount = one('SELECT COUNT(*) AS n FROM ideas')?.n ?? 0;
  if (ideaCount === 0) {
    const res = run(
      'INSERT INTO ideas (title, domain, raw, structured, scores, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      DEMO_IDEA.title,
      DEMO_IDEA.domain,
      DEMO_IDEA.raw,
      JSON.stringify(DEMO_IDEA.structured),
      JSON.stringify(DEMO_IDEA.scores),
      stamp,
      stamp,
    );
    const ideaId = Number(res.lastInsertRowid);
    run(
      'INSERT INTO protocols (idea_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ideaId,
      DEMO_PROTOCOL.title,
      JSON.stringify(DEMO_PROTOCOL.content),
      stamp,
      stamp,
    );
  }
}
