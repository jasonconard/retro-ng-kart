import type { RoutePoint } from "./route-courses";

/**
 * Où vont les flèches au sol d'un itinéraire (hub-route-arrows.ts les dessine) : une
 * tous les ARROW_GAP px du tracé, tournée vers la suite, couchée sur la chaussée. Des
 * fonctions pures, sans rien allouer par image.
 */

/** L'écart entre deux flèches (px) */
export const ARROW_GAP = 48;
/** Une flèche : sa largeur, une part de la route (moins de la moitié), ses bornes (px) */
const ARROW_SHARE = 0.42;
const ARROW_WIDTH = [8, 15] as const;
/** Sa longueur, fois sa largeur : étirée, comme les flèches peintes des routes (vue rasante) */
export const ARROW_LENGTH = 1.5;
/**
 * Au-dessus du sol (px) : au-dessus du ruban de la route (chunks.ts ROAD_LIFT, celui
 * des carrefours), comme les plaques de turbo (hub-boost.ts LIFT)
 */
export const ARROW_LIFT = 2;
/** Le relief à moins de ça de la chaussée (px) : c'est elle ; sinon un pont, un tunnel */
const ROAD_LEVEL = 8;

type HeightAt = (x: number, y: number) => number;

/** Une flèche : son milieu, la hauteur de la chaussée, son sens (unitaire), sa largeur */
export interface RouteArrow {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  /** La montée de la chaussée le long du tracé (px par px) */
  slope: number;
  width: number;
}

/** Les flèches d'un tracé, du départ à l'arrivée */
export function routeArrows(points: readonly RoutePoint[]): RouteArrow[] {
  const arrows: RouteArrow[] = [];
  let left = ARROW_GAP;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let at = left;
    for (; at <= length; at += ARROW_GAP) {
      const t = at / length;
      // (le sens lu d'un point avant à un point après : pas celui d'un seul segment)
      const p = points[Math.max(0, i - 2)];
      const n = points[Math.min(points.length - 1, i + 1)];
      const reach = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
      arrows.push({
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        z: a[2] + (b[2] - a[2]) * t,
        dx: (n[0] - p[0]) / reach,
        dy: (n[1] - p[1]) / reach,
        slope: (b[2] - a[2]) / length,
        width: arrowWidth(Math.min(p[3], a[3], b[3], n[3])),
      });
    }
    left = at - length;
  }
  return arrows;
}

/** La largeur d'une flèche sur une route de cette demi-largeur (px) */
export function arrowWidth(half: number): number {
  return Math.max(
    ARROW_WIDTH[0],
    Math.min(ARROW_WIDTH[1], 2 * half * ARROW_SHARE)
  );
}

/**
 * La chaussée en un point : le relief s'il est à sa hauteur, sinon celle du tracé ; un
 * tracé sans hauteur (course-line.ts) suit le relief
 */
function roadAt(heightAt: HeightAt, x: number, y: number, kept: number) {
  const h = heightAt(x, y);
  return Math.abs(h - kept) <= ROAD_LEVEL || Number.isNaN(kept) ? h : kept;
}

/**
 * La matrice (colonnes : la droite, l'avant, le dessus, le milieu ; monde : x, -y, z)
 * d'une flèche couchée sur la chaussée : penchée comme elle dans les deux sens, montée
 * de ce qu'il faut pour qu'aucun de ses points ne soit sous le sol
 */
export function layArrow(
  arrow: RouteArrow,
  heightAt: HeightAt,
  out: Float32Array,
  offset: number
) {
  const { x, y, z, dx, dy, slope, width } = arrow;
  const w = width / 2;
  const l = (width * ARROW_LENGTH) / 2;
  // (la droite du sens, sur la carte, y vers le bas)
  const rx = -dy;
  const ry = dx;
  const at = (f: number, r: number) =>
    roadAt(
      heightAt,
      x + dx * l * f + rx * w * r,
      y + dy * l * f + ry * w * r,
      z + slope * l * f
    );
  const front = at(1, 0);
  const back = at(-1, 0);
  const right = at(0, 1);
  const left = at(0, -1);
  const along = (front - back) / 2;
  const across = (right - left) / 2;
  const middle = (front + back + right + left) / 4;
  let raise = 0;
  for (let f = -1; f <= 1; f++) {
    for (let r = -1; r <= 1; r++) {
      raise = Math.max(raise, at(f, r) - (middle + along * f + across * r));
    }
  }
  out[offset] = rx * width;
  out[offset + 1] = -ry * width;
  out[offset + 2] = across * 2;
  out[offset + 3] = 0;
  out[offset + 4] = dx * l * 2;
  out[offset + 5] = -dy * l * 2;
  out[offset + 6] = along * 2;
  out[offset + 7] = 0;
  out[offset + 8] = 0;
  out[offset + 9] = 0;
  out[offset + 10] = 1;
  out[offset + 11] = 0;
  out[offset + 12] = x;
  out[offset + 13] = -y;
  out[offset + 14] = middle + raise + ARROW_LIFT;
  out[offset + 15] = 1;
}

/** Plus loin que ça de la flèche la plus proche (px) : cherchée sur tout le tracé */
const LOST = 260;
/** Les flèches regardées autour de la dernière (le tracé peut repasser à côté) */
const WINDOW = 8;

/**
 * La flèche la plus proche du kart, près de la dernière trouvée (`hint`) ; perdue
 * (une chute, le défi repris) : sur tout le tracé
 */
export function nearestArrow(
  arrows: readonly RouteArrow[],
  x: number,
  y: number,
  hint: number
): number {
  let best = hint;
  let near = Infinity;
  for (const all of [false, true]) {
    const from = all ? 0 : Math.max(0, hint - WINDOW);
    const to = all ? arrows.length : Math.min(arrows.length, hint + WINDOW + 1);
    for (let k = from; k < to; k++) {
      const d = Math.hypot(arrows[k].x - x, arrows[k].y - y);
      if (d < near) {
        near = d;
        best = k;
      }
    }
    if (near <= LOST) {
      break;
    }
  }
  return best;
}
