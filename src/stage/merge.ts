import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Collapse every static mesh under `root` into one mesh per material.
 *
 * Instruments, furniture and body parts are built from many small primitives
 * for convenience; drawn as-is they cost one draw call each (twice, with
 * shadows). Baking them into a handful of meshes keeps the scene in a few
 * hundred draw calls even with a full orchestra on stage.
 *
 * Objects flagged `userData.dynamic` (moving parts such as a trombone slide)
 * and instanced meshes are left untouched, along with everything below them.
 */
export function mergeStatic(root: THREE.Object3D): THREE.Object3D {
  root.updateMatrix();
  const identity = new THREE.Matrix4();
  const byMaterial = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; shadow: boolean }>();
  const remove: THREE.Object3D[] = [];

  const visit = (obj: THREE.Object3D, parentMatrix: THREE.Matrix4) => {
    for (const child of [...obj.children]) {
      if (child.userData.dynamic || (child as THREE.InstancedMesh).isInstancedMesh) continue;
      if (child.matrixAutoUpdate) child.updateMatrix();
      const m = parentMatrix.clone().multiply(child.matrix);
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && !Array.isArray(mesh.material)) {
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
        if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
        if (!g.attributes.normal) g.computeVertexNormals();
        g.clearGroups();
        g.applyMatrix4(m);
        const entry = byMaterial.get(mesh.material) ?? { geos: [], shadow: false };
        entry.geos.push(g);
        entry.shadow ||= mesh.castShadow;
        byMaterial.set(mesh.material, entry);
        remove.push(child);
      }
      visit(child, m);
    }
  };
  visit(root, identity);

  // Remove merged meshes, and any groups left empty.
  for (const o of remove) {
    const kids = [...o.children];
    const parent = o.parent!;
    o.removeFromParent();
    // Re-parent non-merged descendants (dynamic parts) so they keep their transforms.
    for (const k of kids) {
      k.applyMatrix4(o.matrix);
      parent.add(k);
    }
  }
  const prune = (o: THREE.Object3D) => {
    for (const c of [...o.children]) {
      prune(c);
      if (!(c as THREE.Mesh).isMesh && c.children.length === 0 && !c.userData.dynamic && c.type === "Group") c.removeFromParent();
    }
  };
  prune(root);

  for (const [material, { geos, shadow }] of byMaterial) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}
