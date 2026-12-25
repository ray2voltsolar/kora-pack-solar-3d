// Instances a kit item: one InstancedMesh per material part. matrices: THREE.Matrix4[] in the parent's frame.
export function placeInstances(ctx, kitItem, matrices, { name = kitItem.name, colors = null } = {}) {
  const { THREE } = ctx;
  const group = new THREE.Group(); group.name = name;
  for (const p of kitItem.parts) {
    const mesh = new THREE.InstancedMesh(p.geometry, p.material, matrices.length);
    mesh.name = `${name}/${p.name}`;
    matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); if (colors && p.tint) mesh.setColorAt(i, colors[i]); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = p.castShadow !== false; mesh.receiveShadow = p.receiveShadow !== false;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}
