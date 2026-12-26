/**
 * A kart's pieces drawn in a few meshes: the .glb's parts come one mesh per material
 * (~60 a kart and its pilot: its body's colours, each wheel's, the pilot's 15 pieces
 * each with its skeleton), each drawn alone. Here those moving together (a body, a
 * steering wheel, a wheel, the flag: an `anchor`) and alike but for their colour are
 * one mesh, their colour in its vertices; the pilot's skinned pieces one skinned mesh
 * on one skeleton. Same look, ~8 drawn a kart.
 */
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Material,
  Matrix4,
  Mesh,
  MeshToonMaterial,
  Object3D,
  SkinnedMesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** What a merged piece keeps of its geometry (the colour added) */
const PLAIN = ["position", "normal"];
const SKINNED = ["position", "normal", "skinIndex", "skinWeight"];

const relative = new Matrix4();
const inverse = new Matrix4();

/** A toon material's look but its colour (the pieces merged under one) */
function lookKey(material: Material): string | null {
  if (!(material instanceof MeshToonMaterial) || material.map) {
    return null;
  }
  return [
    material.gradientMap?.uuid ?? "",
    material.transparent,
    material.opacity,
    material.depthWrite,
    material.alphaTest,
    material.side,
    material.visible,
  ].join("|");
}

/**
 * `geometry`'s triangles alone (no index), its kept attributes only, moved by
 * `matrix` (mirrored: their winding turned back), its colour in each vertex
 */
function prepared(
  geometry: BufferGeometry,
  keep: readonly string[],
  matrix: Matrix4 | null,
  color: { r: number; g: number; b: number }
): BufferGeometry | null {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(flat.attributes)) {
    if (!keep.includes(name)) {
      flat.deleteAttribute(name);
    }
  }
  for (const name of keep) {
    if (!flat.getAttribute(name)) {
      return null;
    }
  }
  flat.morphAttributes = {};
  if (matrix) {
    flat.applyMatrix4(matrix);
    if (matrix.determinant() < 0) {
      flipWinding(flat);
    }
  }
  const count = flat.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  flat.setAttribute("color", new BufferAttribute(colors, 3));
  return flat;
}

/** Each triangle's last two vertices swapped (a mirrored piece's faces out again) */
export function flipWinding(geometry: BufferGeometry) {
  for (const name of Object.keys(geometry.attributes)) {
    const attribute = geometry.getAttribute(name) as BufferAttribute;
    const size = attribute.itemSize;
    const array = attribute.array;
    for (let v = 0; v + 2 < attribute.count; v += 3) {
      for (let k = 0; k < size; k++) {
        const a = (v + 1) * size + k;
        const b = (v + 2) * size + k;
        const t = array[a];
        array[a] = array[b];
        array[b] = t;
      }
    }
  }
}

/** The merged piece's material: the first's look, white, coloured by its vertices */
function mergedMaterial(first: MeshToonMaterial): MeshToonMaterial {
  const material = first.clone();
  material.name = first.name + "+";
  material.color.set(0xff_ff_ff);
  material.vertexColors = true;
  return material;
}

/** The piece gone: out of its parent, else (it holds others, it moves them) not drawn */
function retire(mesh: Mesh, kept = false) {
  if (mesh.children.length === 0 && !kept) {
    mesh.removeFromParent();
    (mesh.material as Material).dispose();
  } else {
    (mesh.material as Material).visible = false;
  }
}

/** Shown, and every parent up to `top` too */
function shown(o: Object3D, top: Object3D): boolean {
  for (let p: Object3D | null = o; p && p !== top; p = p.parent) {
    if (!p.visible) {
      return false;
    }
  }
  return true;
}

/**
 * The still toon pieces of `root` merged per anchor (the nearest of `anchors` above
 * them: each moves on its own) and look; returns the meshes made (their geometries
 * their own: to dispose)
 */
export function mergeStatic(
  root: Object3D,
  anchors: readonly Object3D[]
): Mesh[] {
  const set = new Set(anchors);
  root.updateWorldMatrix(true, true);
  const groups = new Map<string, { anchor: Object3D; meshes: Mesh[] }>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || (mesh as SkinnedMesh).isSkinnedMesh) {
      return;
    }
    if (Array.isArray(mesh.material) || !shown(mesh, root)) {
      return;
    }
    const look = lookKey(mesh.material);
    if (look === null) {
      return;
    }
    // (one carried by a bone, a hat on the head: moving with it, left alone)
    let anchor: Object3D | null = mesh;
    while (anchor && !set.has(anchor)) {
      if ((anchor as Bone).isBone) {
        return;
      }
      anchor = anchor.parent;
    }
    if (!anchor) {
      return;
    }
    const key = anchor.id + "|" + look;
    const group = groups.get(key) ?? { anchor, meshes: [] };
    group.meshes.push(mesh);
    groups.set(key, group);
  });
  const made: Mesh[] = [];
  for (const { anchor, meshes } of groups.values()) {
    if (meshes.length < 2) {
      continue;
    }
    inverse.copy(anchor.matrixWorld).invert();
    const parts: BufferGeometry[] = [];
    for (const mesh of meshes) {
      relative.multiplyMatrices(inverse, mesh.matrixWorld);
      const part = prepared(
        mesh.geometry,
        PLAIN,
        relative,
        (mesh.material as MeshToonMaterial).color
      );
      if (!part) {
        parts.length = 0;
        break;
      }
      parts.push(part);
    }
    const geometry = parts.length > 0 ? mergeGeometries(parts) : null;
    for (const part of parts) {
      part.dispose();
    }
    if (!geometry) {
      continue;
    }
    const merged = new Mesh(
      geometry,
      mergedMaterial(meshes[0].material as MeshToonMaterial)
    );
    merged.name = "merged";
    merged.castShadow = true;
    for (const mesh of meshes) {
      retire(mesh, mesh === anchor);
    }
    anchor.add(merged);
    made.push(merged);
  }
  return made;
}

/**
 * The pilot's skinned pieces (one skeleton's, one transform's) merged per look into
 * skinned meshes on its first piece's skeleton; returns those made (their geometries
 * their own: to dispose). Pieces of another skeleton or transform left as they are.
 */
export function mergeSkinned(root: Object3D): SkinnedMesh[] {
  const pieces: SkinnedMesh[] = [];
  root.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (mesh.isSkinnedMesh && !Array.isArray(mesh.material)) {
      pieces.push(mesh);
    }
  });
  const first = pieces[0];
  if (!first) {
    return [];
  }
  // (kept now: the first piece itself leaves it with the first look merged)
  const parent = first.parent;
  const sameRig = (mesh: SkinnedMesh) =>
    mesh.parent === parent &&
    mesh.matrix.equals(first.matrix) &&
    mesh.bindMatrix.equals(first.bindMatrix) &&
    mesh.skeleton.bones.length === first.skeleton.bones.length &&
    mesh.skeleton.bones.every((b, i) => b === first.skeleton.bones[i]);
  const groups = new Map<string, SkinnedMesh[]>();
  for (const mesh of pieces) {
    const look = lookKey(mesh.material as Material);
    if (look === null || !sameRig(mesh)) {
      continue;
    }
    groups.set(look, [...(groups.get(look) ?? []), mesh]);
  }
  const made: SkinnedMesh[] = [];
  for (const meshes of groups.values()) {
    if (meshes.length < 2) {
      continue;
    }
    const parts: BufferGeometry[] = [];
    for (const mesh of meshes) {
      const part = prepared(
        mesh.geometry,
        SKINNED,
        null,
        (mesh.material as MeshToonMaterial).color
      );
      if (!part) {
        parts.length = 0;
        break;
      }
      parts.push(part);
    }
    const geometry = parts.length > 0 ? mergeGeometries(parts) : null;
    for (const part of parts) {
      part.dispose();
    }
    if (!geometry) {
      continue;
    }
    const merged = new SkinnedMesh(
      geometry,
      mergedMaterial(meshes[0].material as MeshToonMaterial)
    );
    merged.name = "merged";
    merged.castShadow = true;
    merged.frustumCulled = false;
    merged.matrix.copy(first.matrix);
    merged.matrix.decompose(merged.position, merged.quaternion, merged.scale);
    merged.bind(first.skeleton, first.bindMatrix);
    parent?.add(merged);
    for (const mesh of meshes) {
      retire(mesh);
    }
    made.push(merged);
  }
  return made;
}
