import {sizeFor} from './surfaces-core.js';
import {buildGround, GROUND_ITEMS} from './surfaces-ground.js';

import {buildSheet, SHEET_ITEMS} from './surfaces-sheet.js';
export const ITEMS = [...GROUND_ITEMS,...SHEET_ITEMS];
const materials = new WeakMap();

export async function build(ctx, {item, detail = 'high', ...options}) {
  if (!ITEMS.includes(item)) throw new Error('Unknown surface: '+item);
  let cache = materials.get(ctx.renderer);
  if (!cache) materials.set(ctx.renderer,cache = new Map());
  const key = JSON.stringify([item,sizeFor(ctx,detail),!!ctx.isPhone,Object.entries(options).sort()]);
  if (cache.has(key)) return cache.get(key);
  const generate = async () => {
    if (GROUND_ITEMS.includes(item)) return buildGround(ctx,{item,detail,...options});
    if (!SHEET_ITEMS.includes(item)) throw new Error('Missing sheet surface: '+item);
    return buildSheet(ctx,{item,detail,...options});
  };
  const pending = generate();
  cache.set(key,pending);
  try { return await pending; } catch (error) { cache.delete(key); throw error; }
}
