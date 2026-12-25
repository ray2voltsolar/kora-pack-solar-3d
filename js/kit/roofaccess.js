// Roof access and roof services kit: ladder, walkway, guardrail, lifeline, skylight, vent, gutter, downpipe, water point, cable tray.
import * as safety from './roofaccess-safety.js';
import * as water from './roofaccess-water.js';
const BUILDERS = { ...safety.builders, ...water.builders };
export const ITEMS = ['catladder', 'walkway', 'guardrail', 'lifeline', 'skylight', 'roofvent', 'gutterbay', 'downpipe', 'watertap', 'tray'];
export async function build(ctx, { item, detail = 'high', ...options } = {}) {
  const make = BUILDERS[item]; if (!make) throw new Error(`roofaccess: unknown item "${item}"`);
  return make(ctx, { detail, ...options });
}
