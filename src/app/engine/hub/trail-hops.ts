import { InstancedMesh, Matrix4, MeshBasicMaterial, Scene } from "three";
import type { IslandStrip } from "./hub-platforms";
import { coinMesh } from "./race/race-treats-view";

/**
 * LES BOSSES DE LA ROUTE : entre deux lieux, un petit tremplin sur une moitié de la route,
 * à prendre dans les deux sens, et cinq pièces sur la courbe du saut. Les cinq d'affilée :
 * un bonus et un turbo à la réception. La série revient au bout de cinq minutes. En balade
 * seulement (HubService).
 *
 * Leurs places sont relevées une fois pour toutes sur les routes de l'île : droites, à peu
 * près plates, au sec, loin des lieux, des boss et des circuits.
 */

/** x, y, l'axe de la route (degrés), le sol à chacun des SPOTS le long de l'axe (px) */
type Hop = readonly [number, number, number, readonly number[]];
const SPOTS = [-140, -80, -26, 0, 26, 80, 140] as const;
export const TRAIL_HOPS: readonly Hop[] = [
  [15_226.1, 5813.2, -55.6, [88.7, 90, 90.3, 90.2, 90.1, 89.3, 87.6]],
  [13_670.4, 6582.2, -21.6, [83.8, 83.8, 83.8, 83.8, 83.8, 83.8, 83.8]],
  [13_178.2, 11_246.9, -5.8, [78.3, 78.1, 78.2, 78.1, 78.1, 78, 78]],
  [16_382.4, 14_934.3, 27, [116.1, 117, 118.7, 120.8, 121.8, 123.9, 125.5]],
  [18_662.7, 15_777.6, 18.2, [82.8, 83.7, 84.5, 84.7, 84.8, 84.3, 82.5]],
  [11_383.7, 5874.1, -70.9, [98.4, 101.3, 103.5, 104.7, 105.5, 106.8, 107.8]],
  [25_350, 18_491.8, 89.1, [21.4, 21.4, 21.4, 21.4, 21.4, 21.4, 21.5]],
  [24_781.8, 7603.4, -37, [68.6, 70.4, 70.1, 69.6, 69.4, 69.3, 69.3]],
  [12_407.6, 17_550.8, -21.6, [14.4, 14.4, 14.4, 14.4, 14.4, 14.4, 14.4]],
  [8925.4, 15_423.8, 32, [78.8, 78.8, 78.8, 78.8, 78.8, 78.7, 78.1]],
  [11_004.3, 7642.8, -26, [72.9, 72.3, 71.5, 71.1, 71.1, 70.2, 69.8]],
  [15_513.8, 10_108.8, 46.9, [81.1, 82.1, 82.2, 82.2, 82.3, 82, 81.9]],
  [7578, 13_584.3, 88.7, [77.4, 76.3, 75.4, 75.1, 74.8, 74.8, 75.3]],
  [21_736, 15_952.6, 91.8, [90.1, 90.9, 88.5, 87.2, 85.5, 82.8, 81.9]],
  [14_352.9, 8359.5, 57.2, [70.7, 70.9, 71.4, 71.8, 71.9, 72.6, 73.7]],
  [21_832.6, 9209.9, -7.7, [75.1, 75.1, 75.1, 75.1, 75.1, 75.1, 74.9]],
];

const LONG = 24;
const HALF = 10;
const RISE = 4;
/** Les pièces d'une série, ce que vaut chacune, le bonus de la série complète */
export const SERIES = 5;
export const SERIES_BONUS = 5;
/** Le turbo d'une série complète */
export const SERIES_BOOST = { boost: 1.35, time: 900 };
/** Une série complète se prend d'un trait (ms) */
const AT_ONCE = 5000;
/** Elle revient (ms) */
export const SERIES_BACK = 5 * 60_000;
const REACH = 10;
const REACH_UP = 15;
/** Les pièces se posent du côté opposé au kart tant qu'il est plus loin que ça (px) */
const TURN_FAR = 230;
/** On dessine et on ramasse à cette distance au plus (px) */
const SEEN = 1100;
/** Un kart lancé : sa vitesse (px par pas) et la pesanteur, pour la courbe */
const PACE = 2.5;
const FALL = 0.011;

/** Le sol à `d` px de la bosse, le long de la route */
function groundAt(ground: readonly number[], d: number): number {
  for (let k = 1; k < SPOTS.length; k++) {
    if (d <= SPOTS[k] || k === SPOTS.length - 1) {
      const t = (d - SPOTS[k - 1]) / (SPOTS[k] - SPOTS[k - 1]);
      return ground[k - 1] + (ground[k] - ground[k - 1]) * t;
    }
  }
  return ground[0];
}

/** Ses deux pentes, dos à dos : on décolle à la crête, d'où qu'on vienne */
export const trailStrips = (): IslandStrip[] =>
  TRAIL_HOPS.flatMap(([x, y, deg, ground]) => {
    const [ux, uy] = way(deg);
    const top: [number, number, number] = [x, y, ground[3] + RISE];
    return [-LONG, LONG].map((d) => ({
      a: [x + ux * d, y + uy * d, groundAt(ground, d)] as [
        number,
        number,
        number,
      ],
      b: top,
      half: HALF,
    }));
  });

function way(deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
}

/** La place de la pièce `k` d'une bosse, pour un kart qui roule dans ce sens (1 ou -1) */
export function coinSpot(
  [x, y, deg, ground]: Hop,
  dir: 1 | -1,
  k: number
): [number, number, number] {
  const [ux, uy] = way(deg);
  const out = 16 + k * 16;
  const t = out / PACE;
  const rise = ground[3] + RISE - groundAt(ground, -LONG * dir);
  const arc = ground[3] + RISE + 3 + ((PACE * rise) / LONG) * t - FALL * t * t;
  const d = out * dir;
  return [x + ux * d, y + uy * d, Math.max(groundAt(ground, d) + 4, arc)];
}

interface Series {
  hop: Hop;
  dir: 1 | -1;
  spots: [number, number, number][];
  taken: boolean[];
  count: number;
  /** La première prise (-Infinity : entière) */
  since: number;
}

export interface TrailKart {
  x: number;
  y: number;
  h: number;
  airborne: boolean;
}

/** `coin` : une pièce ; `series` : la dernière des cinq, d'un trait */
export type TrailEvent = "coin" | "series" | null;

export class TrailHops {
  /** Prises de suite : la hauteur du son */
  streak = 0;
  private readonly series: Series[];
  private readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();

  constructor(private readonly scene: Scene) {
    this.series = TRAIL_HOPS.map((hop) => ({
      hop,
      dir: 1,
      spots: Array.from({ length: SERIES }, (_, k) => coinSpot(hop, 1, k)),
      taken: Array.from({ length: SERIES }, () => false),
      count: 0,
      since: -Infinity,
    }));
    const { geometry, material } = coinMesh();
    // (deux bosses au plus à portée de vue : elles sont à 1 700 px l'une de l'autre)
    this.mesh = new InstancedMesh(geometry, material, SERIES * 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  tick(kart: TrailKart, now: number): TrailEvent {
    for (const one of this.series) {
      const [x, y, deg] = one.hop;
      const [dx, dy] = [kart.x - x, kart.y - y];
      if (Math.abs(dx) > SEEN || Math.abs(dy) > SEEN) {
        continue;
      }
      if (one.count > 0 && now - one.since >= SERIES_BACK) {
        one.taken.fill(false);
        one.count = 0;
      }
      const a = (deg * Math.PI) / 180;
      const along = dx * Math.cos(a) + dy * Math.sin(a);
      if (Math.abs(along) > TURN_FAR && one.count === 0) {
        this.face(one, along < 0 ? 1 : -1);
      }
      const event = this.pick(one, kart, now);
      if (event) {
        return event;
      }
    }
    return null;
  }

  render(kart: { x: number; y: number }, now: number, shown: boolean) {
    const { mesh, matrix } = this;
    let n = 0;
    for (const { hop, spots, taken } of shown ? this.series : []) {
      if (Math.hypot(kart.x - hop[0], kart.y - hop[1]) > SEEN) {
        continue;
      }
      for (let k = 0; k < SERIES && n < SERIES * 3; k++) {
        if (taken[k]) {
          continue;
        }
        const [x, y, h] = spots[k];
        matrix.makeRotationZ(((now % 1500) / 1500) * Math.PI * 2 + k * 0.4);
        matrix.setPosition(x, -y, h + Math.sin(now / 380 + k) * 0.4);
        mesh.setMatrixAt(n++, matrix);
      }
    }
    mesh.count = n;
    if (n > 0) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }

  private face(one: Series, dir: 1 | -1) {
    if (one.dir !== dir) {
      one.dir = dir;
      one.spots = one.spots.map((_, k) => coinSpot(one.hop, dir, k));
    }
  }

  private pick(one: Series, kart: TrailKart, now: number): TrailEvent {
    for (let k = 0; k < SERIES; k++) {
      const [x, y, h] = one.spots[k];
      if (
        one.taken[k] ||
        Math.abs(kart.x - x) > REACH ||
        Math.abs(kart.y - y) > REACH ||
        Math.abs(kart.h + 3 - h) > REACH_UP
      ) {
        continue;
      }
      one.taken[k] = true;
      if (one.count === 0) {
        one.since = now;
      }
      this.streak = one.count++;
      return one.count === SERIES && now - one.since < AT_ONCE
        ? "series"
        : "coin";
    }
    return null;
  }
}
