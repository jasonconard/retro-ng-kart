import {
  type BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from "three";
import type { Hollow } from "../tiny/hollow";

type Place = (u: number, v: number, z: number) => readonly number[];

/**
 * Rouler d'un point à l'autre, sur `half` de part et d'autre, de `low` à `high` au-dessus :
 * les facettes que ces lignes traversent (un muret, une marche). `place` : le repère du
 * lieu (u, v, z) → celui du modèle.
 */
export function inTheWay(
  geometries: readonly BufferGeometry[],
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  size: { half: number; low: number; high: number },
  place: Place
): string[] {
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = geometries.map((one) => new Mesh(one, material));
  const [du, dv] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(du, dv);
  const ray = new Raycaster();
  const out: string[] = [];
  for (let i = -4; i <= 4; i++) {
    const off = (size.half * i) / 4;
    for (let k = 0; k <= 8; k++) {
      const up = size.low + ((size.high - size.low) * k) / 8;
      const [a, b] = [from, to].map(
        ([u, v, z]) =>
          new Vector3(
            ...(place(u + (dv / long) * off, v - (du / long) * off, z + up) as [
              number,
              number,
              number,
            ])
          )
      );
      ray.far = a.distanceTo(b);
      ray.set(a, b.sub(a).normalize());
      for (const { distance } of ray.intersectObjects(meshes, false)) {
        out.push(
          `${off.toFixed(1)} en travers, +${up.toFixed(1)}, à ${distance.toFixed(0)}`
        );
      }
    }
  }
  material.dispose();
  return out;
}

/**
 * Regarder dans un creux (tiny/hollow.ts) : de chaque œil, des rayons tout autour. Un rayon
 * qui s'enfonce dans la matière sans avoir rencontré de facette passe par un trou du
 * dessin ; une facette en plein vide est un muret qu'on traverse. Rien du jeu ne l'importe.
 */
export interface Look {
  eye: readonly [number, number, number];
  /** Le trou, ou la facette, en repère du lieu */
  at: readonly [number, number, number];
}

export function lookAround(
  geometries: readonly BufferGeometry[],
  hollow: Hollow,
  eyes: readonly (readonly [number, number, number])[],
  options: {
    place: Place;
    /** Jusqu'où on regarde */
    far: number;
    /** De tant dans la matière sans facette : un trou ; de tant dans le vide : un muret */
    deep?: number;
    free?: number;
    /** Où l'on regarde (sans : partout) */
    within?: (u: number, v: number, z: number) => boolean;
    rays?: number;
  }
): { holes: Look[]; walls: Look[]; rays: number } {
  const { place, far, deep = 2.5, free = 1.6, within, rays = 160 } = options;
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = geometries.map((one) => new Mesh(one, material));
  const ray = new Raycaster();
  const holes: Look[] = [];
  const walls: Look[] = [];
  let cast = 0;
  for (const eye of eyes) {
    const from = new Vector3(...(place(...eye) as [number, number, number]));
    for (let k = 0; k < rays; k++) {
      // (une sphère régulière)
      const z = 1 - (2 * (k + 0.5)) / rays;
      const a = k * 2.399_963;
      const flat = Math.sqrt(1 - z * z);
      const d = [Math.cos(a) * flat, Math.sin(a) * flat, z] as const;
      const spot = (t: number) =>
        [eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t] as const;
      const to = new Vector3(
        ...(place(...spot(1)) as [number, number, number])
      );
      ray.set(from, to.sub(from).normalize());
      ray.far = far;
      const hit = ray.intersectObjects(meshes, false)[0]?.distance ?? Infinity;
      cast++;
      if (hit < far) {
        const seen = spot(hit);
        if (hollow.clear(...seen) > free && (within?.(...seen) ?? true)) {
          walls.push({ eye, at: seen });
        }
      }
      for (let t = 0; t < Math.min(hit, far); t += 0.5) {
        const past = spot(t);
        if (within && !within(...past)) {
          continue;
        }
        if (hollow.clear(...past) < -deep) {
          holes.push({ eye, at: past });
          break;
        }
      }
    }
  }
  material.dispose();
  return { holes, walls, rays: cast };
}

/** Les rayons qui ne rencontrent rien, sortis par la bouche mis à part (`out`) */
export function skyThrough(
  geometry: BufferGeometry,
  eyes: readonly (readonly [number, number, number])[],
  out: (eye: Vector3, way: Vector3) => boolean,
  rays = 400
): string[] {
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  const ray = new Raycaster();
  const found: string[] = [];
  for (const spot of eyes) {
    const eye = new Vector3(...spot);
    for (let k = 0; k < rays; k++) {
      const z = (k + 0.5) / rays;
      const flat = Math.sqrt(1 - z * z);
      const a = k * 2.399_963;
      const way = new Vector3(Math.cos(a) * flat, Math.sin(a) * flat, z);
      ray.set(eye, way);
      if (ray.intersectObject(mesh, false).length === 0 && !out(eye, way)) {
        found.push(
          `${spot.join(", ")} vers ${way
            .toArray()
            .map((v) => v.toFixed(2))
            .join(", ")}`
        );
      }
    }
  }
  material.dispose();
  return found;
}
