// ============================================================================
//  climate.js — how much of the light is direct sun, month by month.
//  A shadow cuts off the direct beam, a hidden part of the sky cuts the diffuse light: a full-year shading loss needs the real share of
//  the two, not the clear-sky share. Used by the published study (tools/shading-study.mjs) and by the full-year analysis in the browser.
//  Source: NASA POWER climatology 2001 to 2025 for the 1-degree cell of the site, horizontal plane, kWh/m2 a day, scaled here to the
//  yearly total in site.ENERGY_BASIS (diffuse share of the year: 46 %).
// ============================================================================
import { ENERGY_BASIS } from '../site-data.js';

const GLOBAL = [4.9183, 5.9064, 6.4224, 6.6456, 6.2057, 5.5049, 5.0983, 5.1362, 5.2061, 4.7215, 4.2197, 4.1112];
const DIFFUSE = [2.1394, 2.2123, 2.4158, 2.4514, 2.6011, 2.8135, 2.8363, 2.7910, 2.6352, 2.3357, 2.0242, 2.0167];
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const year = GLOBAL.reduce((a, g, i) => a + g * DAYS[i], 0), k = ENERGY_BASIS.irradiationHorizontal / year;

/** Horizontal irradiation per month, Wh/m2: [{ global, diffuse, beam }] for January to December. */
export const MONTHLY_HORIZONTAL = GLOBAL.map((g, i) => ({ global: g * DAYS[i] * k * 1000, diffuse: DIFFUSE[i] * DAYS[i] * k * 1000, beam: (g - DIFFUSE[i]) * DAYS[i] * k * 1000 }));

/** Scale clear-sky samples of one month (each weighted by hours x dayWeight) so that they add up to that month's beam and diffuse light. */
export function scaleToClimate(samples, month) {
  let beam = 0, diffuse = 0;
  for (const s of samples) { const w = s.hours * s.dayWeight; beam += s.dni * s.dir[1] * w; diffuse += s.dhi * w; }
  const M = MONTHLY_HORIZONTAL[month - 1], kb = M.beam / beam, kd = M.diffuse / diffuse;
  for (const s of samples) { s.dni *= kb; s.dhi *= kd; s.ghi = s.dni * s.dir[1] + s.dhi; }
  return samples;
}
