import { volcanoCode } from './differential.js';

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

function demoVolcanoCode() {
  const results = [];
  let seed = 17;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 220; i += 1) {
    const log2FC = (rand() - 0.5) * 6;
    const p = Math.max(1e-12, Math.min(1, Math.exp(-Math.abs(log2FC) * 2.1) * (0.25 + rand() * 0.9)));
    const fdr = Math.min(1, p * 2);
    results.push({ feature: `Gene${i + 1}`, log2FC, p, fdr, significant: fdr <= 0.05 && Math.abs(log2FC) >= 1 });
  }
  return volcanoCode({
    results,
    groupA: 'Control',
    groupB: 'Treatment',
    alpha: 0.05,
    minAbsLog2FC: 1,
    method: 'welch',
    embed: true,
  });
}

export function buildTemplates({ numeric, categorical, hasDataset, volcano }) {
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
    {
      id: 'groupbar',
      name: '分组柱状图（双分类）',
      desc: '两个分类变量交叉比较均值，适合组间×条件的交互展示。',
      code: `${head}cat2 = ${JSON.stringify(categorical[1] || cat1)}
pivot = df.groupby(["${cat1}", cat2])["${num1}"].mean().unstack()
fig, ax = plt.subplots(figsize=(6.6, 4))
pivot.plot(kind="bar", ax=ax, color=["#2F6FEB", "#34D6C0", "#F5B861"])
ax.set_xlabel("${cat1}")
ax.set_ylabel("Mean ${num1}")
ax.set_title("Mean ${num1} by ${cat1} and " + cat2)
ax.legend(title=cat2, frameon=False)
`,
      rCode: '',
    },
    {
      id: 'stacked',
      name: '堆叠柱状图（构成）',
      desc: '展示每个类别内部的组成比例，适合计数或占比。',
      code: `${head}cat2 = ${JSON.stringify(categorical[1] || cat1)}
counts = df.groupby(["${cat1}", cat2]).size().unstack(fill_value=0)
fig, ax = plt.subplots(figsize=(6.4, 4))
counts.plot(kind="bar", stacked=True, ax=ax, color=["#2F6FEB", "#34D6C0", "#F5B861", "#F07178"])
ax.set_xlabel("${cat1}")
ax.set_ylabel("Count")
ax.set_title("Composition of " + cat2 + " within ${cat1}")
ax.legend(title=cat2, frameon=False)
`,
      rCode: '',
    },
    {
      id: 'lineci',
      name: '折线图 + 95% 置信带',
      desc: '按组展示均值趋势，阴影为 bootstrap 置信区间。',
      code: `${head}fig, ax = plt.subplots(figsize=(6.6, 4))
sns.lineplot(data=df, x="${num1}", y="${num2}", hue="${cat1}", errorbar=("ci", 95), ax=ax)
ax.set_xlabel("${num1}")
ax.set_ylabel("${num2}")
ax.set_title("${num2} vs ${num1} with 95% CI")
`,
      rCode: '',
    },
    {
      id: 'area',
      name: '面积图（累计趋势）',
      desc: '强调随时间或序号的累积变化，比折线更有体积感。',
      code: `${head}x = df["${num1}"]
y = df["${num2}"]
fig, ax = plt.subplots(figsize=(6.6, 4))
ax.fill_between(x, y, color="#2F6FEB", alpha=0.25)
ax.plot(x, y, color="#2F6FEB", lw=2)
ax.set_xlabel("${num1}")
ax.set_ylabel("${num2}")
ax.set_title("${num2} across ${num1}")
`,
      rCode: '',
    },
    {
      id: 'violin',
      name: '小提琴图（分布对比）',
      desc: '同时展示分布形状、中位数与离群值，适合多组比较。',
      code: `${head}fig, ax = plt.subplots(figsize=(6.4, 4))
sns.violinplot(data=df, x="${cat1}", y="${num1}", inner="quartile", palette="deep", ax=ax)
ax.set_xlabel("${cat1}")
ax.set_ylabel("${num1}")
ax.set_title("Distribution of ${num1} by ${cat1}")
`,
      rCode: '',
    },
    {
      id: 'density',
      name: '核密度图（多组叠加）',
      desc: '比较组间分布形态，比直方图更平滑。',
      code: `${head}fig, ax = plt.subplots(figsize=(6.4, 4))
sns.kdeplot(data=df, x="${num1}", hue="${cat1}", fill=True, alpha=0.35, ax=ax)
ax.set_xlabel("${num1}")
ax.set_ylabel("Density")
ax.set_title("Density of ${num1} by ${cat1}")
`,
      rCode: '',
    },
    {
      id: 'bubble',
      name: '气泡图（三变量）',
      desc: '用横轴、纵轴与气泡大小同时编码三个连续变量。',
      code: `${head}fig, ax = plt.subplots(figsize=(6.4, 4.2))
sizes = 40 + 260 * (df["${num3}"] - df["${num3}"].min()) / (df["${num3}"].max() - df["${num3}"].min() + 1e-9)
ax.scatter(df["${num1}"], df["${num2}"], s=sizes, alpha=0.6, color="#2F6FEB", edgecolor="white")
ax.set_xlabel("${num1}")
ax.set_ylabel("${num2}")
ax.set_title("${num2} vs ${num1}, bubble size = ${num3}")
`,
      rCode: '',
    },
    {
      id: 'roc',
      name: 'ROC 曲线（二分示例）',
      desc: '以中位数切分构造二分类标签，演示 ROC 与 AUC 画法。',
      code: `${head}import numpy as np
y_true = (df["${num1}"] > df["${num1}"].median()).astype(int).to_numpy()
scores = df["${num2}"].to_numpy()
order = np.argsort(-scores)
y = y_true[order]
tp = np.cumsum(y); fp = np.cumsum(1 - y)
tpr = np.r_[0, tp / max(y.sum(), 1)]
fpr = np.r_[0, fp / max((1 - y).sum(), 1)]
auc_value = float(np.trapezoid(tpr, fpr))
fig, ax = plt.subplots(figsize=(5.2, 5))
ax.plot(fpr, tpr, color="#2F6FEB", lw=2, label=f"AUC = {auc_value:.3f}")
ax.plot([0, 1], [0, 1], ls="--", color="#9CA3AF", lw=1)
ax.set_xlabel("False positive rate")
ax.set_ylabel("True positive rate")
ax.set_title("ROC curve")
ax.legend(frameon=False, loc="lower right")
`,
      rCode: '',
    },
    {
      id: 'radar',
      name: '雷达图（多指标画像）',
      desc: '把多个连续指标归一化后对比 2—3 个组的整体轮廓。',
      code: `${head}import numpy as np
cols = ${JSON.stringify(numeric.length ? numeric.slice(0, 6) : [num1])}
norm = df[cols].apply(lambda s: (s - s.min()) / (s.max() - s.min() + 1e-9))
norm["${cat1}"] = df["${cat1}"]
means = norm.groupby("${cat1}")[cols].mean()
angles = np.linspace(0, 2 * np.pi, len(cols), endpoint=False).tolist()
angles += angles[:1]
fig, ax = plt.subplots(figsize=(5.6, 5), subplot_kw={"polar": True})
for name, row in means.head(3).iterrows():
    values = row.tolist(); values += values[:1]
    ax.plot(angles, values, lw=2, label=str(name))
    ax.fill(angles, values, alpha=0.08)
ax.set_xticks(angles[:-1]); ax.set_xticklabels(cols, fontsize=8)
ax.set_title("Normalized profile by ${cat1}")
ax.legend(frameon=False, loc="upper right", bbox_to_anchor=(1.25, 1.1))
`,
      rCode: '',
    },
    {
      id: 'dual',
      name: '双轴折线图',
      desc: '两个量纲不同的指标共享横轴，分别用左右坐标轴。',
      code: `${head}fig, ax1 = plt.subplots(figsize=(6.6, 4))
ax2 = ax1.twinx()
ax1.plot(df["${num1}"], df["${num2}"], color="#2F6FEB", lw=2, label="${num2}")
ax2.plot(df["${num1}"], df["${num3}"], color="#F07178", lw=2, ls="--", label="${num3}")
ax1.set_xlabel("${num1}")
ax1.set_ylabel("${num2}", color="#2F6FEB")
ax2.set_ylabel("${num3}", color="#F07178")
ax1.set_title("${num2} and ${num3} across ${num1}")
`,
      rCode: '',
    },
    {
      id: 'volcano',
      name: '火山图（差异分析）',
      desc: volcano && volcano.results?.length
        ? '对第一个分组列的两组做 Welch t 检验与 BH 校正，展示 log2FC 与 -log10 p，并标注显著上调/下调特征。'
        : '用示例差异结果展示火山图样式；选择带分组列的数据集后会自动替换为真实统计结果。',
      code: volcano && volcano.results?.length ? volcanoCode({ ...volcano, embed: true }) : demoVolcanoCode(),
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

export function suggestChart({ numeric, categorical, hasDataset, volcano }) {
  const num1 = numeric[0] || 'value';
  const num2 = numeric[1] || num1;
  const cat1 = categorical[0] || 'group';
  if (hasDataset && volcano && (volcano.summary?.up || 0) + (volcano.summary?.down || 0) > 0) {
    const signal = volcano.summary.up + volcano.summary.down;
    return {
      chart: 'volcano',
      reason: `按「${volcano.groupCol}」分组后发现 ${signal} 个显著差异特征，火山图可同时展示效应量与显著性。`,
      code: '',
    };
  }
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
