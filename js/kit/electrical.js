// Electrical yard and plant kit: consumer switchyard, transformer, AC outdoor units, generator enclosure, exhaust stacks.
// 'stack' is the slim single-shaft stack beside the south extension ('chimney' is the same item under the name the briefs use);
// 'twinflue' is the pair of rusty flues on a lattice mast behind the north sheds.
// Each item's file is loaded only when the item is asked for (yard: switchyard, transformer; plant: the rest).
const YARD = ['switchyard', 'transformer'];
export const ITEMS = ['switchyard', 'transformer', 'acunit', 'acunitlarge', 'gensetcontainer', 'chimney', 'stack', 'twinflue'];

export async function build(ctx, { item = ITEMS[0], detail = 'high', ...options } = {}) {
  if (!ITEMS.includes(item)) throw new Error(`electrical kit: unknown item '${item}'`);
  const mod = YARD.includes(item) ? await import('./electrical-yard.js') : await import('./electrical-plant.js');
  return mod[item](ctx, detail === 'low' ? 'low' : 'high', options);
}
