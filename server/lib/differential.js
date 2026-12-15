const EPS = 1e-12;
const MAX_EMBEDDED_POINTS = 200;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

const sampleVariance = (values) => {
  if (values.length < 2) return 0;
  const m = mean(values);
  return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1);
};

const gammaln = (value) => {
  const cof = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.1208650973866179e-2,
    -0.5395239384953e-5,
  ];
  let x = value;
  let y = value;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j += 1) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
};

function betacf(a, b, x) {
  const MAXIT = 200;
  const TINY = 3e-7;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < TINY) break;
  }
  return h;
}

function betai(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function studentTCDF(t, df) {
  const x = df / (df + t * t);
  const p = 0.5 * betai(df / 2, 0.5, x);
  return t > 0 ? 1 - p : p;
}

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * ax);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
  return sign * y;
}

const normalCDF = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

export function welchTest(a, b) {
  const nA = a.length;
  const nB = b.length;
  if (nA < 2 || nB < 2) return { statistic: 0, p: 1 };
  const mA = mean(a);
  const mB = mean(b);
  const vA = sampleVariance(a);
  const vB = sampleVariance(b);
  const se2 = vA / nA + vB / nB;
  if (!(se2 > EPS)) return { statistic: 0, p: 1 };
  const t = (mA - mB) / Math.sqrt(se2);
  const df = (se2 * se2) / ((vA / nA) ** 2 / (nA - 1) + (vB / nB) ** 2 / (nB - 1));
  if (!(df > 0)) return { statistic: t, p: 1 };
  const p = 2 * (1 - studentTCDF(Math.abs(t), df));
  return { statistic: t, p: Math.min(1, Math.max(0, p)) };
}

export function rankSumTest(a, b) {
  const nA = a.length;
  const nB = b.length;
  if (nA < 2 || nB < 2) return { statistic: 0, p: 1 };
  const combined = [
    ...a.map((value) => ({ value, group: 0 })),
    ...b.map((value) => ({ value, group: 1 })),
  ].sort((x, y) => x.value - y.value);

  const ranks = new Array(combined.length);
  const tieSizes = [];
  let i = 0;
  while (i < combined.length) {
    let j = i;
    while (j + 1 < combined.length && combined[j + 1].value === combined[i].value) j += 1;
    const rank = (i + j + 2) / 2;
    for (let k = i; k <= j; k += 1) ranks[k] = rank;
    tieSizes.push(j - i + 1);
    i = j + 1;
  }

  let rankA = 0;
  combined.forEach((item, index) => {
    if (item.group === 0) rankA += ranks[index];
  });

  const u = rankA - (nA * (nA + 1)) / 2;
  const mu = (nA * nB) / 2;
  const n = nA + nB;
  const tieSum = tieSizes.reduce((sum, size) => sum + (size ** 3 - size), 0);
  const variance = ((nA * nB) / 12) * (n + 1 - tieSum / (n * (n - 1)));
  if (!(variance > EPS)) return { statistic: u, p: 1 };
  const z = Math.max(0, (Math.abs(u - mu) - 0.5) / Math.sqrt(variance));
  const p = 2 * (1 - normalCDF(z));
  return { statistic: u, p: Math.min(1, Math.max(0, p)) };
}

export function bhAdjust(pValues) {
  const m = pValues.length;
  if (!m) return [];
  const indexed = pValues
    .map((p, index) => ({ p: Number.isFinite(p) ? p : 1, index }))
    .sort((a, b) => a.p - b.p);
  const adjusted = new Array(m);
  let previous = 1;
  for (let k = m - 1; k >= 0; k -= 1) {
    const { p, index } = indexed[k];
    const value = Math.min(previous, (p * m) / (k + 1));
    adjusted[index] = Math.min(1, Math.max(0, value));
    previous = adjusted[index];
  }
  return adjusted;
}

const numericValue = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const clampNumber = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

export function runDifferential({
  header,
  rows,
  groupCol,
  groupA,
  groupB,
  features,
  method = 'welch',
  alpha = 0.05,
  minAbsLog2FC = 1,
  pseudocount = 1e-9,
}) {
  const groupIndex = header.indexOf(groupCol);
  if (groupIndex < 0) throw new Error('分组列不存在');
  if (!groupA || !groupB || groupA === groupB) throw new Error('请选择两个不同的分组');

  const testMethod = method === 'wilcoxon' ? 'wilcoxon' : 'welch';
  const fdrAlpha = clampNumber(alpha, 0.0001, 0.99, 0.05);
  const lfcThreshold = clampNumber(minAbsLog2FC, 0, 100, 1);
  const pseudo = Math.max(clampNumber(pseudocount, 1e-12, 1e6, 1e-9), 1e-12);

  const groupSizes = { [groupA]: 0, [groupB]: 0 };
  for (const row of rows) {
    const group = String(row[groupIndex] ?? '').trim();
    if (group === groupA) groupSizes[groupA] += 1;
    else if (group === groupB) groupSizes[groupB] += 1;
  }
  const featureList = Array.isArray(features) && features.length ? features : header.filter((col) => col !== groupCol);

  const results = [];
  for (const feature of featureList) {
    if (feature === groupCol) continue;
    const index = header.indexOf(feature);
    if (index < 0) continue;
    const a = [];
    const b = [];
    for (const row of rows) {
      const group = String(row[groupIndex] ?? '').trim();
      if (group !== groupA && group !== groupB) continue;
      const value = numericValue(row[index]);
      if (value === null) continue;
      if (group === groupA) a.push(value);
      else b.push(value);
    }
    if (a.length < 2 || b.length < 2) continue;

    const meanA = mean(a);
    const meanB = mean(b);
    const test = testMethod === 'wilcoxon' ? rankSumTest(a, b) : welchTest(a, b);
    const log2FC = Math.log2((Math.max(meanB, 0) + pseudo) / (Math.max(meanA, 0) + pseudo));
    results.push({
      feature,
      nA: a.length,
      nB: b.length,
      meanA,
      meanB,
      log2FC,
      statistic: test.statistic,
      p: Number.isFinite(test.p) ? test.p : 1,
    });
  }

  const adjusted = bhAdjust(results.map((row) => row.p));
  results.forEach((row, index) => {
    row.fdr = adjusted[index] ?? 1;
    row.significant = row.fdr <= fdrAlpha && Math.abs(row.log2FC) >= lfcThreshold;
    row.direction = row.significant ? (row.log2FC >= 0 ? 'up' : 'down') : 'ns';
  });

  results.sort((x, y) => x.p - y.p || Math.abs(y.log2FC) - Math.abs(x.log2FC));

  const summary = results.reduce(
    (acc, row) => {
      if (row.direction === 'up') acc.up += 1;
      else if (row.direction === 'down') acc.down += 1;
      else acc.ns += 1;
      return acc;
    },
    { up: 0, down: 0, ns: 0 },
  );

  return {
    results,
    summary: { ...summary, total: results.length },
    groupCol,
    groupA,
    groupB,
    groupSizes,
    method: testMethod,
    alpha: fdrAlpha,
    minAbsLog2FC: lfcThreshold,
    nA: results[0]?.nA ?? 0,
    nB: results[0]?.nB ?? 0,
  };
}

const csvCell = (value) => {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function differentialCsv(results) {
  const header = 'feature,nA,nB,meanA,meanB,log2FC,p,fdr,direction';
  const lines = results.map((row) =>
    [
      csvCell(row.feature),
      row.nA,
      row.nB,
      Number(row.meanA).toPrecision(6),
      Number(row.meanB).toPrecision(6),
      Number(row.log2FC).toFixed(6),
      Number(row.p).toExponential(6),
      Number(row.fdr).toExponential(6),
      row.direction,
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export function pickDefaultGroups(header, rows, categorical) {
  for (const column of categorical) {
    const index = header.indexOf(column);
    if (index < 0) continue;
    const values = [];
    const seen = new Set();
    for (const row of rows) {
      const value = String(row[index] ?? '').trim();
      if (!value || seen.has(value)) continue;
      seen.add(value);
      values.push(value);
      if (values.length >= 2) break;
    }
    if (values.length >= 2) return { groupCol: column, groupA: values[0], groupB: values[1] };
  }
  return null;
}

const asciiLabel = (value, fallback) => {
  const text = String(value || '');
  if (!/^[\x20-\x7E]+$/.test(text)) return fallback;
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
};

export function volcanoSvg({
  results,
  groupA,
  groupB,
  alpha = 0.05,
  minAbsLog2FC = 1,
  width = 720,
  height = 560,
}) {
  const points = results.filter((row) => Number.isFinite(row.log2FC) && Number.isFinite(row.p));
  const fdrAlpha = clampNumber(alpha, 0.0001, 0.99, 0.05);
  const lfc = clampNumber(minAbsLog2FC, 0, 100, 1);
  const margin = { left: 76, right: 24, top: 44, bottom: 62 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const xValues = points.map((row) => row.log2FC);
  const yValues = points.map((row) => -Math.log10(Math.max(row.p, 1e-50)));
  let xMin = Math.min(-lfc, ...xValues, 0);
  let xMax = Math.max(lfc, ...xValues, 0);
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMin === xMax) {
    xMin = -2;
    xMax = 2;
  }
  const xPad = (xMax - xMin) * 0.06 || 0.5;
  xMin -= xPad;
  xMax += xPad;
  const yMax = Math.max(1, ...yValues, -Math.log10(fdrAlpha)) * 1.06;

  const sx = (value) => margin.left + ((value - xMin) / (xMax - xMin)) * plotW;
  const sy = (value) => margin.top + plotH - (value / yMax) * plotH;

  const sorted = [...points].sort((a, b) => a.p - b.p);
  const shown = [...sorted.filter((row) => row.significant), ...sorted.filter((row) => !row.significant)].slice(0, 2000);
  const color = (row) => (row.significant ? (row.log2FC >= 0 ? '#E5484D' : '#2F6FEB') : '#9CA3AF');
  const circles = shown
    .map((row) => `<circle cx="${sx(row.log2FC).toFixed(1)}" cy="${sy(-Math.log10(Math.max(row.p, 1e-50))).toFixed(1)}" r="3" fill="${color(row)}" fill-opacity="0.68" />`)
    .join('');

  const xticks = Array.from({ length: 5 }, (_, i) => xMin + (i / 4) * (xMax - xMin));
  const yticks = Array.from({ length: 5 }, (_, i) => (i / 4) * yMax);
  const tickMarkup = [
    ...xticks.map((value) => `<text x="${sx(value).toFixed(1)}" y="${margin.top + plotH + 20}" text-anchor="middle" font-size="11" fill="#6B7280">${value.toFixed(1)}</text>`),
    ...yticks.map((value) => `<text x="${margin.left - 10}" y="${(sy(value) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#6B7280">${value.toFixed(1)}</text>`),
  ].join('');

  const escapeXml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const labelA = /^[\x20-\x7E]+$/.test(String(groupA || '')) ? String(groupA) : 'Group A';
  const labelB = /^[\x20-\x7E]+$/.test(String(groupB || '')) ? String(groupB) : 'Group B';
  const labels = sorted
    .slice(0, 5)
    .map((row, index) => {
      const dx = index % 2 === 0 ? 6 : -6;
      const anchor = index % 2 === 0 ? 'start' : 'end';
      return `<text x="${(sx(row.log2FC) + dx).toFixed(1)}" y="${(sy(-Math.log10(Math.max(row.p, 1e-50))) - 6).toFixed(1)}" text-anchor="${anchor}" font-size="9" fill="#374151">${escapeXml(row.feature)}</text>`;
    })
    .join('');

  const up = points.filter((row) => row.direction === 'up').length;
  const down = points.filter((row) => row.direction === 'down').length;
  const ns = points.length - up - down;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Volcano plot">
  <rect width="${width}" height="${height}" fill="#ffffff" />
  <text x="${width / 2}" y="26" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="600" fill="#111827">Volcano plot</text>
  <line x1="${margin.left}" y1="${margin.top + plotH}" x2="${margin.left + plotW}" y2="${margin.top + plotH}" stroke="#9CA3AF" stroke-width="1" />
  <line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${margin.top + plotH}" stroke="#9CA3AF" stroke-width="1" />
  <line x1="${sx(-lfc).toFixed(1)}" y1="${margin.top}" x2="${sx(-lfc).toFixed(1)}" y2="${margin.top + plotH}" stroke="#6B7280" stroke-dasharray="5 4" stroke-width="1" />
  <line x1="${sx(lfc).toFixed(1)}" y1="${margin.top}" x2="${sx(lfc).toFixed(1)}" y2="${margin.top + plotH}" stroke="#6B7280" stroke-dasharray="5 4" stroke-width="1" />
  <line x1="${margin.left}" y1="${sy(-Math.log10(fdrAlpha)).toFixed(1)}" x2="${margin.left + plotW}" y2="${sy(-Math.log10(fdrAlpha)).toFixed(1)}" stroke="#6B7280" stroke-dasharray="5 4" stroke-width="1" />
  ${circles}
  ${labels}
  ${tickMarkup}
  <text x="${margin.left + plotW / 2}" y="${height - 18}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#374151">log2 fold change (${escapeXml(labelB)} vs ${escapeXml(labelA)})</text>
  <text transform="translate(18 ${margin.top + plotH / 2}) rotate(-90)" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#374151">-log10 p-value</text>
  <g font-family="Arial, Helvetica, sans-serif" font-size="11" fill="#374151">
    <circle cx="${width - 168}" cy="${margin.top + 12}" r="4" fill="#E5484D" fill-opacity="0.8" /><text x="${width - 158}" y="${margin.top + 16}">Up (${up})</text>
    <circle cx="${width - 168}" cy="${margin.top + 32}" r="4" fill="#2F6FEB" fill-opacity="0.8" /><text x="${width - 158}" y="${margin.top + 36}">Down (${down})</text>
    <circle cx="${width - 168}" cy="${margin.top + 52}" r="4" fill="#9CA3AF" fill-opacity="0.8" /><text x="${width - 158}" y="${margin.top + 56}">NS (${ns})</text>
  </g>
</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export function volcanoCode({
  results,
  groupA,
  groupB,
  alpha = 0.05,
  minAbsLog2FC = 1,
  method = 'welch',
  embed = false,
  dataFile = 'differential.csv',
}) {
  const labelA = asciiLabel(groupA, 'Group A');
  const labelB = asciiLabel(groupB, 'Group B');
  const fdrAlpha = clampNumber(alpha, 0.0001, 0.99, 0.05);
  const lfc = clampNumber(minAbsLog2FC, 0, 100, 1);

  let preamble;
  let reader;
  if (embed) {
    const sorted = [...results].sort((x, y) => x.p - y.p);
    const significant = sorted.filter((row) => row.significant);
    const picked = [...significant, ...sorted.filter((row) => !row.significant)].slice(0, MAX_EMBEDDED_POINTS);
    const payload = picked.map((row) => ({
      feature: String(row.feature),
      log2FC: Number(row.log2FC.toFixed(4)),
      p: Number(row.p.toPrecision(6)),
      fdr: Number(row.fdr.toPrecision(6)),
    }));
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
    preamble = `data = json.loads(base64.b64decode("${encoded}").decode("utf-8"))
df = pd.DataFrame(data, columns=["feature", "log2FC", "p", "fdr"])
`;
  } else {
    preamble = '';
    reader = `df = pd.read_csv("${dataFile}")
`;
  }

  const methodLabel = method === 'wilcoxon' ? 'Wilcoxon rank-sum' : 'Welch t-test';
  const title = `Volcano plot (${methodLabel}, BH FDR)`;

  return `import base64
import json
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

${preamble}${reader || ''}df["neglog10"] = -np.log10(df["p"].clip(lower=1e-50))

alpha = ${fdrAlpha}
lfc = ${lfc}
up = df[(df["fdr"] <= alpha) & (df["log2FC"] >= lfc)]
down = df[(df["fdr"] <= alpha) & (df["log2FC"] <= -lfc)]
ns = df[~df.index.isin(up.index) & ~df.index.isin(down.index)]

fig, ax = plt.subplots(figsize=(6.4, 5))
ax.scatter(ns["log2FC"], ns["neglog10"], s=16, c="#9CA3AF", alpha=0.55, linewidths=0, label=f"NS ({len(ns)})")
ax.scatter(down["log2FC"], down["neglog10"], s=22, c="#2F6FEB", alpha=0.85, linewidths=0, label=f"Down ({len(down)})")
ax.scatter(up["log2FC"], up["neglog10"], s=22, c="#E5484D", alpha=0.85, linewidths=0, label=f"Up ({len(up)})")
ax.axhline(-np.log10(alpha), color="#6B7280", ls="--", lw=1)
ax.axvline(-lfc, color="#6B7280", ls="--", lw=1)
ax.axvline(lfc, color="#6B7280", ls="--", lw=1)

for i, (_, row) in enumerate(df.nsmallest(5, "p").iterrows()):
    align = "left" if i % 2 == 0 else "right"
    dx = 5 if i % 2 == 0 else -5
    ax.annotate(str(row["feature"]), (row["log2FC"], row["neglog10"]), fontsize=7, alpha=0.85,
                xytext=(dx, 4), textcoords="offset points", ha=align)

ax.set_xlabel("log2 fold change (${labelB} vs ${labelA})")
ax.set_ylabel("-log10 p-value")
ax.set_title("${title}")
ax.spines["top"].set_visible(False)
ax.spines["right"].set_visible(False)
ax.legend(frameon=False, loc="lower right")
plt.tight_layout()
`;
}
