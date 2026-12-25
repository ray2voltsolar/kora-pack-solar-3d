// ============================================================================
//  energy.js — year-1 generation before and after near shading, per month and roof plane.
//  Basis: the specific yield of each roof plane in site.PVGIS (kWh/kWp per month), the same figures as site.systemSummary().
// ============================================================================
import * as site from '../site-data.js';

const kwpOf = (m) => (m.wp ?? site.MODULE.wp) / 1000;
const sum = (a) => a.reduce((x, y) => x + y, 0);

/** Unshaded kWh of every module in every month: Float64Array(12 x N), index month0 * N + i. The year's total is rounded to 100 kWh as in systemSummary(). */
export function moduleMonthEnergyWeights(modules = site.computeLayout(), yields = site.PVGIS) {
  const N = modules.length, weights = new Float64Array(12 * N);
  modules.forEach((m, i) => {
    const monthly = yields[m.plane]?.monthly;
    if (!monthly) throw new Error(`energy: no yield for roof plane "${m.plane}"`);
    monthly.forEach((kwhPerKwp, month) => { weights[month * N + i] = kwpOf(m) * kwhPerKwp; });
  });
  const total = sum(weights), scale = total ? (Math.round(total / 100) * 100 || total) / total : 1;
  return weights.map((v) => v * scale);
}

/** Generation before shading: { kwp, annualKwh, monthlyKwh[12], perPlane: { [id]: { modules, kwp, annualKwh, monthlyKwh } } } */
export function unshadedEnergy(modules = site.computeLayout()) {
  const { perPlane, unshadedMonthlyKwh: monthlyKwh, unshadedAnnualKwh: annualKwh, kwp } = shadingAdjustedEnergy(modules, null);
  return { kwp, annualKwh, monthlyKwh, perPlane: Object.fromEntries(Object.entries(perPlane).map(([id, p]) => [id, { modules: p.modules, kwp: p.kwp, annualKwh: p.unshadedKwh, monthlyKwh: p.unshadedMonthlyKwh }])) };
}

/**
 * Generation after shading.
 * @param shading  result of runYear() (loss by module and month) or runDay() (that day's loss used for every month: indicative only); null = no shading
 * @returns { basis: 'none'|'year'|'day', kwp, annualKwh, unshadedAnnualKwh, lossKwh, lossPct, monthlyKwh, unshadedMonthlyKwh, monthlyLossPct,
 *            perPlane: { [id]: { modules, kwp, annualKwh, unshadedKwh, unshadedMonthlyKwh, lossKwh, lossPct } }, specificYield, co2TonnesPerYear }
 */
export function shadingAdjustedEnergy(modules, shading) {
  const N = modules.length, weights = moduleMonthEnergyWeights(modules), basis = shading ? shading.kind : 'none';
  const lossOf = basis === 'year' ? (i, m) => shading.perModuleMonthlyLoss[m * N + i] : basis === 'day' ? (i) => shading.perModuleLoss[i] : () => 0;
  const monthlyKwh = new Array(12).fill(0), unshadedMonthlyKwh = new Array(12).fill(0), perPlane = {};
  modules.forEach((mod, i) => {
    const p = (perPlane[mod.plane] ??= { modules: 0, kwp: 0, annualKwh: 0, unshadedKwh: 0, unshadedMonthlyKwh: new Array(12).fill(0) });
    p.modules++; p.kwp += kwpOf(mod);
    for (let m = 0; m < 12; m++) {
      const free = weights[m * N + i], kwh = free * (1 - lossOf(i, m));
      monthlyKwh[m] += kwh; unshadedMonthlyKwh[m] += free; p.annualKwh += kwh; p.unshadedKwh += free; p.unshadedMonthlyKwh[m] += free;
    }
  });
  for (const p of Object.values(perPlane)) { p.lossKwh = p.unshadedKwh - p.annualKwh; p.lossPct = 100 * p.lossKwh / p.unshadedKwh; }
  const annualKwh = sum(monthlyKwh), unshadedAnnualKwh = sum(unshadedMonthlyKwh), kwp = sum(modules.map(kwpOf));
  return { basis, kwp, annualKwh, unshadedAnnualKwh, lossKwh: unshadedAnnualKwh - annualKwh, lossPct: 100 * (1 - annualKwh / unshadedAnnualKwh),
    monthlyKwh, unshadedMonthlyKwh, monthlyLossPct: monthlyKwh.map((v, m) => 100 * (1 - v / unshadedMonthlyKwh[m])), perPlane,
    specificYield: annualKwh / kwp, co2TonnesPerYear: annualKwh * site.GRID_EMISSION_FACTOR / 1000 };
}
