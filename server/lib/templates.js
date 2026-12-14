export function parseCsv(csv) {
  const lines = String(csv || '').trim().split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('CSV 至少需要表头与一行数据');
  const splitLine = (line) => {
    const out = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else quoted = !quoted;
      } else if (ch === ',' && !quoted) {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const header = splitLine(lines[0]);
  const rows = lines.slice(1).map(splitLine).filter((r) => r.length === header.length);
  return { header, rows };
}

export function inferColumns(header, rows) {
  const sample = rows.slice(0, 40);
  const numeric = [];
  const categorical = [];
  for (const col of header) {
    const idx = header.indexOf(col);
    const values = sample.map((r) => r[idx]).filter((v) => v !== '' && v != null);
    const numericHits = values.filter((v) => Number.isFinite(Number(v))).length;
    const unique = new Set(values).size;
    const looksLikeId = /(^|_)id$/i.test(col) || /^(id|index)$/i.test(col) || /编号|序号/.test(col);
    if (looksLikeId) continue;
    if (values.length && numericHits / values.length > 0.8 && unique > 2) numeric.push(col);
    else categorical.push(col);
  }
  return { numeric, categorical, sample };
}

const HEAD = `import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

sns.set_theme(style="whitegrid", font_scale=1.05)
df = pd.read_csv("data.csv")
`;

const DEMO_HEAD = `import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

sns.set_theme(style="whitegrid", font_scale=1.05)
# 没有选择数据集时使用示例数据；上传 CSV 后代码会自动读取 data.csv
df = None
`;

const R_CODE = {
  bar: `library(ggplot2)
df <- read.csv("data.csv")
agg <- aggregate(reaction_time_ms ~ group, data = df, FUN = mean)
ggplot(agg, aes(x = group, y = reaction_time_ms, fill = group)) +
  geom_col(width = 0.6) +
  labs(x = "Group", y = "Mean reaction time (ms)") +
  theme_minimal()`,
  scatter: `library(ggplot2)
df <- read.csv("data.csv")
ggplot(df, aes(x = sleep_hours, y = reaction_time_ms, color = group)) +
  geom_point(size = 2, alpha = 0.8) +
  geom_smooth(method = "lm", se = TRUE) +
  labs(x = "Sleep hours", y = "Reaction time (ms)") +
  theme_minimal()`,
  heatmap: `library(ggplot2)
library(reshape2)
df <- read.csv("data.csv")
num <- df[sapply(df, is.numeric)]
cor_mat <- cor(num, use = "complete.obs")
melted <- melt(cor_mat)
ggplot(melted, aes(Var1, Var2, fill = value)) +
  geom_tile() +
  scale_fill_gradient2(low = "#2F6FEB", mid = "white", high = "#E5484D") +
  labs(x = "", y = "", fill = "r") +
  theme_minimal()`,
};

export function buildTemplates({ numeric, categorical, hasDataset }) {
  const num1 = numeric[0] || 'value';
  const num2 = numeric[1] || numeric[0] || 'value';
  const num3 = numeric[2] || num2;
  const cat1 = categorical[0] || 'group';
  const head = hasDataset ? HEAD : `${DEMO_HEAD}
df = pd.DataFrame({"${cat1}": ["A", "B", "C", "D"], "${num1}": [12.4, 15.1, 9.8, 13.6]})
`;
  const py = [
    {
      id: 'bar',
      name: '分组柱状图 + 95% CI',
      desc: '比较不同组别的均值，误差棒用标准误 ×1.96 近似 95% 置信区间。',
      code: `${head}summary = df.groupby("${cat1}")["${num1}"].agg(["mean", "sem"]).reset_index()
fig, ax = plt.subplots(figsize=(6, 4))
ax.bar(summary["${cat1}"], summary["mean"], yerr=summary["sem"] * 1.96,
       capsize=6, color="#2F6FEB", alpha=0.9, edgecolor="white", width=0.6)
ax.set_xlabel("${cat1}")
ax.set_ylabel("${num1}")
ax.set_title("Mean ${num1} by ${cat1} (95% CI)")
`,
      rCode: R_CODE.bar,
    },
    {
      id: 'box',
      name: '箱线图 + 散点',
      desc: '展示分布、离散程度与离群值，适合非正态数据。',
      code: `${head}fig, ax = plt.subplots(figsize=(6, 4))
sns.boxplot(data=df, x="${cat1}", y="${num1}", width=0.5, palette="deep", ax=ax)
sns.stripplot(data=df, x="${cat1}", y="${num1}", color="#1F2937", size=3, alpha=0.55, ax=ax)
ax.set_xlabel("${cat1}")
ax.set_ylabel("${num1}")
ax.set_title("Distribution of ${num1} by ${cat1}")
`,
      rCode: R_CODE.scatter,
    },
    {
      id: 'scatter',
      name: '散点图 + 回归线',
      desc: '观察两个连续变量的关系，并按类别上色。',
      code: `${head}fig, ax = plt.subplots(figsize=(6, 4))
sns.scatterplot(data=df, x="${num1}", y="${num2}", hue="${cat1}", s=55, alpha=0.85, ax=ax)
sns.regplot(data=df, x="${num1}", y="${num2}", scatter=False, color="#111827", ax=ax)
ax.set_xlabel("${num1}")
ax.set_ylabel("${num2}")
ax.set_title("${num2} vs ${num1}")
`,
      rCode: R_CODE.scatter,
    },
    {
      id: 'line',
      name: '趋势折线图',
      desc: '按时间或序号排序后展示变化趋势，可同时画出置信带。',
      code: `${head}df_sorted = df.sort_values("${num1}")
fig, ax = plt.subplots(figsize=(6.5, 4))
ax.plot(df_sorted["${num1}"], df_sorted["${num2}"], color="#2F6FEB", lw=2, marker="o", ms=3)
ax.set_xlabel("${num1}")
ax.set_ylabel("${num2}")
ax.set_title("${num2} across ${num1}")
`,
      rCode: R_CODE.scatter,
    },
    {
      id: 'heatmap',
      name: '相关性热力图',
      desc: '一次性查看多个连续变量之间的相关系数矩阵。',
      code: `${head}cols = ${JSON.stringify(numeric.length ? numeric.slice(0, 8) : [num1, num2, num3])}
corr = df[cols].corr()
fig, ax = plt.subplots(figsize=(6.4, 5))
sns.heatmap(corr, annot=True, fmt=".2f", cmap="vlag", center=0, square=True,
            linewidths=0.6, cbar_kws={"shrink": 0.8}, ax=ax)
ax.set_title("Correlation matrix")
`,
      rCode: R_CODE.heatmap,
    },
    {
      id: 'hist',
      name: '分布直方图 + 核密度',
      desc: '检查变量分布形态、偏态与多峰，是建模前的必要一步。',
      code: `${head}fig, ax = plt.subplots(figsize=(6, 4))
sns.histplot(data=df, x="${num1}", ${hasDataset ? `hue="${cat1}"` : 'color="#2F6FEB"'}, kde=True,
             bins=20, alpha=0.55, ax=ax)
ax.set_xlabel("${num1}")
ax.set_ylabel("Count")
ax.set_title("Distribution of ${num1}")
`,
      rCode: '',
    },
    {
      id: 'forest',
      name: '森林图（效应量 + CI）',
      desc: 'Meta 分析或多组比较的标准呈现方式，替换为你的效应量与置信区间即可。',
      code: `${DEMO_HEAD}import numpy as np

labels = ["Study A", "Study B", "Study C", "Study D"]
est = [0.42, 0.31, 0.55, 0.28]
lo = [0.12, 0.05, 0.22, -0.02]
hi = [0.72, 0.57, 0.88, 0.58]

fig, ax = plt.subplots(figsize=(6.4, 4))
y = np.arange(len(labels))[::-1]
ax.errorbar(est, y, xerr=[np.array(est) - np.array(lo), np.array(hi) - np.array(est)],
            fmt="o", color="#111827", ecolor="#6B7280", capsize=4, ms=6)
ax.axvline(0, color="#E5484D", ls="--", lw=1)
ax.set_yticks(y)
ax.set_yticklabels(labels)
ax.set_xlabel("Effect size (95% CI)")
ax.set_title("Forest plot")
ax.grid(axis="x", alpha=0.3)
`,
      rCode: '',
    },
  ];

  return py.map((t) => ({
    ...t,
    lang: 'python',
    runnable: true,
    rCode: t.rCode || '',
  }));
}

export function suggestChart({ numeric, categorical, hasDataset }) {
  const num1 = numeric[0] || 'value';
  const num2 = numeric[1] || num1;
  const cat1 = categorical[0] || 'group';
  if (!hasDataset) {
    return {
      chart: 'bar',
      reason: '还没有选择数据集，先用分组柱状图模板跑通流程，再替换为你的 CSV。',
      code: '',
    };
  }
  if (numeric.length >= 3) {
    return {
      chart: 'heatmap',
      reason: `检测到 ${numeric.length} 个连续变量（${numeric.slice(0, 4).join('、')}），先看相关矩阵能快速发现共线与潜在关系。`,
      code: '',
    };
  }
  if (numeric.length === 2 && categorical.length >= 1) {
    return {
      chart: 'scatter',
      reason: `${num1} 与 ${num2} 都是连续变量，散点图能直接展示关系形态与离群点（颜色区分 ${cat1}）。`,
      code: '',
    };
  }
  if (numeric.length >= 1 && categorical.length >= 1) {
    return {
      chart: 'bar',
      reason: `${num1} 为连续变量、${cat1} 为分类变量，分组均值柱状图是最直接的对比方式；若分布偏态明显，改用箱线图。`,
      code: '',
    };
  }
  return {
    chart: 'box',
    reason: '当前数据结构更适合用箱线图展示分布差异。',
    code: '',
  };
}
