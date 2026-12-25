// Gate and compound edge items: gates, security room, boundary wall, kerb, flagpole, low wall, bollard light.
// Each item's file is loaded only when the item is asked for (steel: gates, flagpole, bollard light; masonry: the rest).
const STEEL = ['slidinggate', 'wicketgate', 'flagpole', 'bollardlight'], MASONRY = ['securityroom', 'wallsegment', 'kerb', 'lowwall'];
export const ITEMS = ['slidinggate', 'wicketgate', 'securityroom', 'wallsegment', 'kerb', 'flagpole', 'lowwall', 'bollardlight'];

export async function build(ctx, { item = ITEMS[0], detail = 'high', ...options } = {}) {
  if (!STEEL.includes(item) && !MASONRY.includes(item)) throw new Error(`gate kit: unknown item ${item}`);
  const { BUILDERS } = STEEL.includes(item) ? await import('./gate-steel.js') : await import('./gate-masonry.js');
  return BUILDERS[item](ctx, { detail, ...options });
}
