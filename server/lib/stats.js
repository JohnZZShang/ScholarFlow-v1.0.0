function normInv(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  let q;
  let r;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= phigh) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

export function normCdf(x) {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

export function powerAnalysis({ alpha = 0.05, power = 0.8, delta, sd, design = 'between', dropout = 0 }) {
  const effect = Math.abs(delta) / Math.abs(sd);
  if (!Number.isFinite(effect) || effect <= 0) {
    throw new Error('效应量必须大于 0，请检查均值差与标准差');
  }
  const zA = normInv(1 - alpha / 2);
  const zB = normInv(power);
  const perGroupRaw = design === 'within'
    ? Math.pow((zA + zB) / effect, 2)
    : 2 * Math.pow((zA + zB) / effect, 2);
  const perGroup = Math.ceil(perGroupRaw);
  const inflated = Math.ceil(perGroup / Math.max(1 - dropout, 0.01));
  const achieved = (n) => {
    const se = design === 'within' ? 1 / Math.sqrt(n) : Math.sqrt(2 / n);
    const lambda = effect / se;
    return Math.max(0, Math.min(0.999, normCdf(lambda - zA) + normCdf(-lambda - zA)));
  };
  return {
    effect: Number(effect.toFixed(3)),
    perGroup,
    total: design === 'within' ? perGroup : perGroup * 2,
    inflatedPerGroup: inflated,
    inflatedTotal: design === 'within' ? inflated : inflated * 2,
    achievedPower: Number(achieved(perGroup).toFixed(3)),
    zAlpha: Number(zA.toFixed(3)),
    zBeta: Number(zB.toFixed(3)),
    design,
  };
}
