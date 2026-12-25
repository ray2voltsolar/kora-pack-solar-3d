// Production-hall interior kit. Loaded only when the visitor goes inside; each group of items is its own lazy module.
const GROUP = {
  portalframe: 'building', purlinbay: 'building', highwindow: 'building', striplight: 'building', roomstair: 'building',
  palletcartons: 'goods', sheetstack: 'goods', worktable: 'goods', rackbay: 'goods',
  offsetpress: 'machines', foldergluer: 'machines',
};
const LOAD = {
  building: () => import('./hall-building.js'),
  goods: () => import('./hall-goods.js'),
  machines: () => import('./hall-machines.js'),
};
export const ITEMS = Object.keys(GROUP);
export async function build(ctx, options) {
  const group = GROUP[options.item];
  if (!group) throw new Error(`hall kit: unknown item "${options.item}"`);
  return (await LOAD[group]()).build(ctx, options);
}
