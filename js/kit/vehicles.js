// Generic vehicles for the yard and the portico. No brand, badge or number plate anywhere.
// Options: color: [r, g, b] linear paint colour (cars, lorry cab, motorcycle tank).
// Each kind's file is loaded only when it is asked for.
export const ITEMS = ['saloon', 'suv', 'hatchback', 'motorcycle', 'lorry'];

export async function build(ctx, { item = 'saloon', detail = 'high', ...options } = {}) {
  if (item === 'motorcycle') return (await import('./vehicles-motorcycle.js')).buildMotorcycle(ctx, { detail, ...options });
  if (item === 'lorry') return (await import('./vehicles-lorry.js')).buildLorry(ctx, { detail, ...options });
  if (!ITEMS.includes(item)) throw new Error(`vehicles: unknown item ${item}`);
  return (await import('./vehicles-cars.js')).buildCar(ctx, { item, detail, ...options });
}
