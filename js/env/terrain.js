// ============================================================================
//  LAND OUTSIDE THE BOUNDARY WALL (WORLD frame; levels from site.outsideZ): satellite ground draped over the fall
//  of the site, village road, side road, earth track, woodland on the horizon.
//  The mesh has a hole where the plot is; its inner edge is the wall line (site.COMPOUND.polygonB).
// ============================================================================
import { build } from '../kit/surfaces.js';
import { loadImage, readSurvey } from './satellite.js';
import { groundMaterial, noiseTexture, roadMaterial } from './terrain-material.js';
import { ribbonGeometry, ringGeometry, strewStones, treelineGeometry } from './terrain-mesh.js';

export async function buildTerrain(ctx) {
  const { THREE } = ctx, group = new THREE.Group(); group.name = 'terrain';
  const value = (v) => ({ value: v });
  const uniforms = {
    noiseTile: value(noiseTexture(ctx)), soilTile: value(null), grassTile: value(null), asphaltTile: value(null), soilNormal: value(null), hasTiles: value(0),
    nearImage: value(null), farImage: value(null), nearExtent: value(new THREE.Vector4(0, 0, 1, 1)), farExtent: value(new THREE.Vector4(0, 0, 1, 1)),
    hasNear: value(0), hasFar: value(0), showImage: value(1),
  };
  const stats = { tris: 0, drawCalls: 0 };
  function add(name, geometry, material, order = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name; mesh.receiveShadow = true; mesh.renderOrder = order;
    group.add(mesh); stats.tris += geometry.index.count / 3; stats.drawCalls++;
    return mesh;
  }
  const ground = add('land outside the wall', ringGeometry(ctx), groundMaterial(ctx, uniforms), -6);
  add('village road, side road and track', ribbonGeometry(ctx, ground.geometry), roadMaterial(ctx, uniforms), -5);
  stats.tris -= ground.geometry.index.count / 3;
  ground.geometry = strewStones(ctx, ground.geometry);      // after the roads, which are laid on the bare land
  stats.tris += ground.geometry.index.count / 3;

  const show = (key, { texture, extent }) => {
    uniforms[key + 'Image'].value = texture; uniforms[key + 'Extent'].value = extent; uniforms['has' + (key === 'near' ? 'Near' : 'Far')].value = 1;
    ctx.invalidate();
  };
  const survey = await readSurvey().catch(() => null);      // without the images the land keeps its plain earth colour
  const load = (key, name) => (survey ? loadImage(ctx, survey[name]).then((image) => show(key, image)) : Promise.resolve())
    .catch((error) => console.warn(`[terrain] ${name}: ${error.message || error}`));
  const satellite = load('near', 'z18');
  let treeline = null;

  return {
    group, ground, satellite, stats,
    attribution: survey?.attribution || '',
    setSatelliteVisible(on) { uniforms.showImage.value = on ? 1 : 0; ctx.invalidate(); },
    setContextVisible(on) { if (treeline) treeline.visible = !!on; ctx.invalidate(); },
    async finish() {
      const far = load('far', 'z17');
      const tile = async (item) => { const s = await build(ctx, { item, detail: ctx.quality === 'low' ? 'low' : 'high' }); await ctx.breathe?.(); return s; };
      treeline = add('woodland on the horizon', treelineGeometry(ctx), new THREE.MeshLambertMaterial({ name: 'woodland on the horizon', vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .5, depthWrite: false }), -7);
      treeline.receiveShadow = false;
      const soil = await tile('redsoil');
      uniforms.soilTile.value = soil.material.map; uniforms.soilNormal.value = soil.material.normalMap;
      uniforms.grassTile.value = (await tile('lawn')).material.map;
      uniforms.asphaltTile.value = (await tile('asphalt')).material.map;
      uniforms.hasTiles.value = 1;
      ctx.invalidate();
      await far;
    },
  };
}
