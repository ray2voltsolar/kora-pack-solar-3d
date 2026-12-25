// ============================================================================
//  shading-scene.js — rays against the registered 3D objects instead of the simple solids of study-geometry.js.
//  Loaded only on request (createShadingAnalyzer ... { source: 'scene' }): it checks that what is drawn casts the shadows that are counted.
//  Every Mesh and InstancedMesh becomes one world-space triangle list with a three-mesh-bvh index. Objects are read whether or not they are
//  visible; userData.noOcclusion leaves a mesh out; userData.occluderCategory 'vegetation' marks trees (on the mesh or any parent).
// ============================================================================
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const category = (mesh) => { for (let o = mesh; o; o = o.parent) if (o.userData.occluderCategory) return o.userData.occluderCategory; return 'other'; };

function buildIndex(jobs) {
  if (!jobs.length) return null;
  let verts = 0, tris = 0;
  for (const { mesh } of jobs) { const n = mesh.isInstancedMesh ? mesh.count : 1, g = mesh.geometry; verts += g.attributes.position.count * n; tris += Math.floor((g.index ?? g.attributes.position).count / 3) * n; }
  const position = new Float32Array(verts * 3), index = new Uint32Array(tris * 3), M = new THREE.Matrix4(), I = new THREE.Matrix4(), p = new THREE.Vector3();
  let v = 0, k = 0;
  for (const { mesh } of jobs) {
    mesh.updateWorldMatrix(true, false);
    const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index, count = Math.floor((idx ?? pos).count / 3) * 3;
    for (let n = 0; n < (mesh.isInstancedMesh ? mesh.count : 1); n++) {
      M.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(n, I); M.multiply(I); }
      for (let i = 0; i < count; i++) index[k++] = v + (idx ? idx.getX(i) : i);
      for (let i = 0; i < pos.count; i++) p.fromBufferAttribute(pos, i).applyMatrix4(M).toArray(position, 3 * v++);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return { geometry, bvh: new MeshBVH(geometry), tris };
}

export function sceneSource(roots, { includeVegetation, includeNeighbours } = {}) {
  const jobs = [], seen = new Set();
  for (const root of roots) root.traverse((mesh) => {
    if (!mesh.isMesh || seen.has(mesh) || mesh.userData.noOcclusion || !mesh.geometry.attributes.position) return;
    seen.add(mesh);
    const cat = category(mesh);
    if ((cat === 'vegetation' && includeVegetation === false) || (cat === 'neighbours' && includeNeighbours === false)) return;
    jobs.push({ mesh, cat });
  });
  const veg = jobs.filter((j) => j.cat === 'vegetation'), all = buildIndex(jobs), base = veg.length ? buildIndex(jobs.filter((j) => j.cat !== 'vegetation')) : null;
  const ray = new THREE.Ray();
  const caster = (ix) => (x, y, z, dx, dy, dz) => { if (!ix) return false; ray.origin.set(x, y, z); ray.direction.set(dx, dy, dz); return ix.bvh.raycastFirst(ray, THREE.DoubleSide) !== null; };
  const trees = veg.reduce((a, j) => a + (j.mesh.userData.occluderCount ?? 0), 0);
  return {
    objects: jobs.length, trees, triangles: all?.tris ?? 0,
    lines: [`Counted: ${jobs.length} registered objects of the 3D scene, ${(all?.tris ?? 0).toLocaleString('en-IN')} triangles.`],
    occluded: caster(all), occludedBase: veg.length ? caster(base) : null,
    dispose() { all?.geometry.dispose(); base?.geometry.dispose(); },
  };
}
