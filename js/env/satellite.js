// ============================================================================
//  Satellite ground images (assets/sat.json): fetch, decode and mip levels.
// ============================================================================
import { bitmapLevels, completeMips } from './util.js';

const root = new URL('../../', import.meta.url);

async function read(path) {
  const response = await fetch(new URL(path, root));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

export const readSurvey = async () => (await read('assets/sat.json')).json();

/** One image of the survey -> { texture, extent: Vector4(minX, minY, width, height) in PLAN metres }. */
export async function loadImage({ THREE, maxAnisotropy }, { file, minX, minY, maxX, maxY }) {
  let texture;
  if (typeof createImageBitmap === 'function') {
    const blob = await (await read(file)).blob();
    try {
      const image = await createImageBitmap(blob, { imageOrientation: 'flipY' });
      const levels = await bitmapLevels(image);
      texture = new THREE.Texture(image);
      texture.flipY = false; texture.mipmaps = levels; texture.generateMipmaps = false;
      texture.addEventListener('dispose', () => levels.forEach((level) => level.close()));   // kept until then for a context restoration
    } catch { /* some mobile browsers cannot resize bitmaps */ }
  }
  if (!texture) texture = completeMips(await new THREE.TextureLoader().loadAsync(new URL(file, root).href));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = Math.min(8, maxAnisotropy || 1);
  texture.needsUpdate = true;
  return { texture, extent: new THREE.Vector4(minX, minY, maxX - minX, maxY - minY) };
}
