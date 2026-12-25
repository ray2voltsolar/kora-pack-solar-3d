export const ITEMS = ['mango', 'avenue', 'palm', 'shrub', 'grassclump', 'pottedplant', 'scrubtree', 'plantationtree'];

export async function build(ctx, options = {}) {
  const item = options.item ?? ITEMS[0];
  if (!ITEMS.includes(item)) throw new RangeError('Unknown planting item: ' + item);
  const module = ['mango', 'avenue', 'scrubtree', 'plantationtree'].includes(item)
    ? await import('./planting-broadleaf.js') : await import('./planting-small.js');
  return module.build(ctx, { ...options, item });
}
