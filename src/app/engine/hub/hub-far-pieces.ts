import { BufferAttribute, BufferGeometry } from "three";
import { LAMP } from "./hub-light";

/**
 * A prop's poorer model made from its own (the props without a hand-made one,
 * hub-props.ts AUTO_FAR): its small pieces left out, the bolts, the window frames, the
 * pipes, the crates (unseen from afar), its big volumes kept whole. A piece: the
 * triangles touching each other (sharing a corner), a box, a roof, a cylinder; dropped
 * when it fits in a cube `size` wide (model units), kept when one of its faces glows at
 * night (a window lit: hub-light.ts LAMP in its red), as the scene from afar is. Every
 * attribute kept as it is (the variants' marks, the turning parts...).
 */
export function withoutSmallPieces(
  geometry: BufferGeometry,
  size: number
): BufferGeometry {
  const position = geometry.getAttribute("position");
  const color = geometry.getAttribute("color");
  const count = position.count;
  const triangles = Math.floor(count / 3);
  // (the triangles joined by their shared corners: one parent per triangle)
  const parent = new Int32Array(triangles);
  for (let t = 0; t < triangles; t++) {
    parent[t] = t;
  }
  const root = (t: number): number => {
    while (parent[t] !== t) {
      parent[t] = parent[parent[t]];
      t = parent[t];
    }
    return t;
  };
  const corners = new Map<string, number>();
  const key = (i: number) =>
    `${Math.round(position.getX(i) * 1000)},${Math.round(
      position.getY(i) * 1000
    )},${Math.round(position.getZ(i) * 1000)}`;
  for (let i = 0; i < triangles * 3; i++) {
    const t = Math.floor(i / 3);
    const k = key(i);
    const other = corners.get(k);
    if (other === undefined) {
      corners.set(k, t);
    } else {
      const a = root(t);
      const b = root(other);
      if (a !== b) {
        parent[a] = b;
      }
    }
  }
  // (each piece's box, and whether it glows)
  const boxes = new Map<number, number[]>();
  const glows = new Set<number>();
  for (let i = 0; i < triangles * 3; i++) {
    const r = root(Math.floor(i / 3));
    let box = boxes.get(r);
    if (!box) {
      box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      boxes.set(r, box);
    }
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.min(box[2], z);
    box[3] = Math.max(box[3], x);
    box[4] = Math.max(box[4], y);
    box[5] = Math.max(box[5], z);
    if (color && color.getX(i) >= LAMP) {
      glows.add(r);
    }
  }
  const big = (r: number) => {
    const box = boxes.get(r) as number[];
    return (
      glows.has(r) ||
      box[3] - box[0] > size ||
      box[4] - box[1] > size ||
      box[5] - box[2] > size
    );
  };
  const kept: number[] = [];
  for (let t = 0; t < triangles; t++) {
    if (big(root(t))) {
      kept.push(t * 3, t * 3 + 1, t * 3 + 2);
    }
  }
  // (nothing big: the model as it is)
  if (kept.length === 0 || kept.length === triangles * 3) {
    return geometry;
  }
  const model = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const width = attribute.itemSize;
    const from = attribute.array;
    const to = new Float32Array(kept.length * width);
    kept.forEach((i, k) => {
      for (let j = 0; j < width; j++) {
        to[k * width + j] = from[i * width + j];
      }
    });
    model.setAttribute(name, new BufferAttribute(to, width));
  }
  geometry.dispose();
  model.computeBoundingSphere();
  return model;
}
