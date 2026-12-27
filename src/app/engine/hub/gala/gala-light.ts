import type { BufferGeometry } from "three";
import { GLOW } from "../hub-light";
import { CHANDELIERS, GALLERY, MIDDLE, TALL, WING } from "./gala-layout";

/**
 * La lumière de la salle, peinte une fois pour toutes dans ses couleurs : les lustres
 * brûlent jour et nuit, le soleil du dehors n'entre pas (celui de l'île éclairait un mur
 * et laissait l'autre gris). Les facettes qui luisent gardent leur couleur.
 */

/** Le ton chaud des bougies */
const WARM = [1.04, 0.96, 0.82] as const;

/** La lumière reçue en (u, v, z) par une facette de normale (nu, nv, nz) */
export function roomLight(
  u: number,
  v: number,
  z: number,
  nu: number,
  nv: number,
  nz: number
): number {
  // (une facette couchée en prend plus ; deux murs qui se touchent se distinguent)
  let sum = 0.4 + 0.08 * Math.abs(nz) + 0.05 * Math.abs(nv);
  for (const [cu, cv, low, r] of CHANDELIERS) {
    const [du, dv, dz] = [cu - u, cv - v, low - z];
    const away = Math.hypot(du, dv, dz) || 1;
    const face = Math.abs(du * nu + dv * nv + dz * nz) / away;
    const reach = 34 + r * 2.6;
    sum += (0.62 * (0.35 + 0.65 * face)) / (1 + (away / reach) ** 2);
  }
  // (le plafond : la lumière des lustres y remonte)
  if (z > TALL.eave) {
    sum += 0.2 * Math.abs(nz);
  }
  // (sous la galerie, l'ombre)
  const wall = Math.min(u - WING.u0, WING.u1 - u, v - WING.v0, WING.v1 - v);
  if (z < TALL.gallery && wall < GALLERY + 1) {
    sum *= 0.86 + 0.08 * Math.max(0, wall / GALLERY);
  }
  return Math.min(1.12, sum);
}

/** Peint la lumière dans un modèle : `placed` à sa place dans la salle, sinon sans lieu */
export function bakeRoom(geometry: BufferGeometry, placed = true) {
  const at = geometry.getAttribute("position");
  const color = geometry.getAttribute("color");
  for (let k = 0; k < at.count; k += 3) {
    const [ax, ay, az] = [at.getX(k), at.getY(k), at.getZ(k)];
    const [bx, by, bz] = [
      at.getX(k + 1) - ax,
      at.getY(k + 1) - ay,
      at.getZ(k + 1) - az,
    ];
    const [cx, cy, cz] = [
      at.getX(k + 2) - ax,
      at.getY(k + 2) - ay,
      at.getZ(k + 2) - az,
    ];
    let [nx, ny, nz] = [
      by * cz - bz * cy,
      bz * cx - bx * cz,
      bx * cy - by * cx,
    ];
    const long = Math.hypot(nx, ny, nz) || 1;
    [nx, ny, nz] = [nx / long, ny / long, nz / long];
    for (let n = k; n < k + 3; n++) {
      if (color.getX(n) > 1.5) {
        color.setX(n, color.getX(n) - GLOW);
        continue;
      }
      const light = placed
        ? roomLight(
            MIDDLE[0] + at.getX(n),
            MIDDLE[1] - at.getY(n),
            at.getZ(n),
            nx,
            -ny,
            nz
          )
        : 0.72 + 0.16 * Math.abs(nz) + 0.1 * nx - 0.06 * ny;
      color.setXYZ(
        n,
        color.getX(n) * light * WARM[0],
        color.getY(n) * light * WARM[1],
        color.getZ(n) * light * WARM[2]
      );
    }
  }
  color.needsUpdate = true;
  return geometry;
}
