import type { BufferGeometry } from "three";

/**
 * Les pièces ouvertes d'un modèle : ses arêtes qui n'ont qu'une facette, en boucles. Une
 * boucle à plat, au-dessus du sol, est un dessous qu'on n'a pas fermé (LowPolyBuilder.prism
 * et box n'en ont pas) : on voit dedans si l'on passe dessous. Rien du jeu ne l'importe.
 */
export interface OpenLoop {
  /** Son milieu (repère du modèle), son rayon, vers où elle bée (1 : dessous) */
  x: number;
  y: number;
  z: number;
  r: number;
  down: number;
}

type P = readonly [number, number, number];

export function openLoops(geometry: BufferGeometry): OpenLoop[] {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = flat.getAttribute("position");
  const points: P[] = [];
  const ids = new Map<string, number>();
  const idAt = (k: number) => {
    const p = [pos.getX(k), pos.getY(k), pos.getZ(k)] as const;
    const key = p.map((v) => Math.round(v * 50)).join(",");
    let id = ids.get(key);
    if (id === undefined) {
      id = points.length;
      points.push(p);
      ids.set(key, id);
    }
    return id;
  };
  const edges = new Map<string, [number, number]>();
  for (let t = 0; t < pos.count; t += 3) {
    const tri = [idAt(t), idAt(t + 1), idAt(t + 2)];
    for (let e = 0; e < 3; e++) {
      const [a, b] = [tri[e], tri[(e + 1) % 3]];
      if (a === b) {
        continue;
      }
      // (l'arête déjà vue dans l'autre sens : fermée)
      if (!edges.delete(`${b}>${a}`)) {
        edges.set(`${a}>${b}`, [a, b]);
      }
    }
  }
  const next = new Map<number, number[]>();
  for (const [a, b] of edges.values()) {
    next.set(a, [...(next.get(a) ?? []), b]);
  }
  const out: OpenLoop[] = [];
  while (next.size > 0) {
    const [start] = next.keys();
    const loop: number[] = [];
    let at: number | undefined = start;
    while (at !== undefined && next.has(at)) {
      loop.push(at);
      const to: number[] = next.get(at)!;
      const one = to.pop();
      if (to.length === 0) {
        next.delete(at);
      }
      at = one;
      if (at === start) {
        break;
      }
    }
    if (at !== start || loop.length < 3) {
      continue;
    }
    const ring = loop.map((k) => points[k]);
    const mid = [0, 1, 2].map(
      (i) => ring.reduce((sum, p) => sum + p[i], 0) / ring.length
    );
    // (l'aire orientée de la boucle : le côté du vide)
    const n = [0, 0, 0];
    for (const [k, p] of ring.entries()) {
      const q = ring[(k + 1) % ring.length];
      const [a, b] = [p, q].map((v) => v.map((c, i) => c - mid[i]));
      n[0] += a[1] * b[2] - a[2] * b[1];
      n[1] += a[2] * b[0] - a[0] * b[2];
      n[2] += a[0] * b[1] - a[1] * b[0];
    }
    const long = Math.hypot(...n) || 1;
    out.push({
      x: mid[0],
      y: mid[1],
      z: mid[2],
      r: Math.max(
        ...ring.map((p) => Math.hypot(...p.map((c, i) => c - mid[i])))
      ),
      down: n[2] / long,
    });
  }
  return out;
}
