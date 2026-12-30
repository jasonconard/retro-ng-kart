import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import type { Challenge, ChallengeKind } from "./challenge-catalog";
import { rotationOf } from "./challenge-courses";
import {
  type PlanGround,
  TRIAL_GRADE,
  clearDisk,
  pathFreeAt,
} from "./course-planner";

/**
 * Le PANNEAU d'un défi, planté à côté de son départ (2026-12-25 : avant, un cercle au
 * sol, qu'on ne voyait qu'en arrivant dessus) : un poteau, une planche au dessin du
 * défi, une flèche vers le parcours. Il fait face au kart arrêté sur le départ, et
 * porte le même dessin au dos. Il n'arrête pas les karts. Dans le maillage du parcours
 * (hub-challenge-courses.ts) : aucun dessin ni matériau de plus.
 *
 * Où : calculé d'avance (challenge-signs.data.ts, tools/challenges/measure-times.ts :
 * signSpot), au sec, hors de la route, des décors et du donneur.
 */

const POST = 15;
const HALF = 12;
const TALL = 16;
const WOOD = "#6e4a2a";
const BOARD = "#f4ecd8";
const INK = "#1d2a44";
const RED = "#e8402a";
const GOLD = "#ffcf3a";
const SKY = "#2fa3d8";
const GREEN = "#3f9a4c";

/** Le bandeau du haut : la famille du défi se lit de loin */
const BAND: Readonly<Partial<Record<ChallengeKind, string>>> = {
  trial: SKY,
  route: SKY,
  climb: SKY,
  drift: "#ff7a1f",
  jump: GOLD,
  duel: RED,
  chase: RED,
  escape: RED,
  delivery: GREEN,
  collect: GREEN,
  precision: GREEN,
  rings: GOLD,
  ascent: "#8a5fd0",
  shards: "#8a5fd0",
  takeoff: RED,
  bags: GREEN,
  landing: GREEN,
  hop: RED,
  lanterns: GOLD,
  wicks: GOLD,
  airboat: RED,
  roots: GREEN,
  night: "#5a4a9a",
};

/** Où planter le panneau : à droite du départ, sinon à gauche, un peu plus loin… */
export function signSpot(
  ground: PlanGround,
  challenge: Challenge
): [number, number] | null {
  const start = challenge.start!;
  const npc = challenge.theme?.course.npc;
  const path =
    challenge.trial?.path ??
    challenge.theme?.course.route?.path ??
    challenge.drift?.gates.map((g) => [g.x, g.y] as [number, number]) ??
    [];
  const a = (challenge.rotation * Math.PI) / 180;
  const [fx, fy] = [Math.sin(a), Math.cos(a)];
  for (const test of [undefined, pathFreeAt]) {
    for (const d of [40, 48, 58, 70, 84, 100]) {
      for (const along of [14, 0, 28, -14, -30]) {
        for (const side of [1, -1]) {
          const x = start.x - fy * d * side + fx * along;
          const y = start.y + fx * d * side + fy * along;
          if (
            !ground.road(x, y) &&
            clearDisk(ground, x, y, 7, TRIAL_GRADE, test) &&
            (!npc || Math.hypot(npc.x - x, npc.y - y) > 26) &&
            path.every(([px, py]) => Math.hypot(px - x, py - y) > 26)
          ) {
            return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
          }
        }
      }
    }
  }
  return null;
}

/** Le panneau dessiné en (x, y), face à qui est sur le départ */
export function drawSign(
  b: LowPolyBuilder,
  challenge: Challenge,
  [x, y, kept]: readonly [number, number, number],
  heightAt: (x: number, y: number) => number
) {
  const start = challenge.start!;
  const h = heightAt(x, y);
  const ground = (Number.isNaN(h) ? kept : h) - 0.6;
  // (la planche regarde le départ ; `u` : vers la droite de qui la lit)
  const turn = (rotationOf(start.x - x, start.y - y) * Math.PI) / 180;
  const [nx, ny] = [Math.sin(turn), Math.cos(turn)];
  const [ux, uy] = [ny, -nx];
  const mid = ground + POST + TALL / 2;
  const v = (px: number, py: number, pz: number): Vec => [px, -py, pz];
  for (const s of [-1, 1]) {
    const [px, py] = [x + ux * s * (HALF - 3), y + uy * s * (HALF - 3)];
    b.prism(
      v(px, py, ground),
      v(px, py, ground + POST + TALL),
      0.9,
      0.9,
      5,
      WOOD
    );
  }
  for (const face of [1, -1]) {
    const at = (u: number, w: number, layer: number): Vec =>
      v(
        x + ux * u * face + nx * face * (1.2 + layer * 0.22),
        y + uy * u * face + ny * face * (1.2 + layer * 0.22),
        mid + w
      );
    const poly = (points: [number, number][], color: string, layer = 1) => {
      for (let i = 1; i < points.length - 1; i++) {
        b.tri(
          at(...points[0], layer),
          at(...points[i], layer),
          at(...points[i + 1], layer),
          color,
          true
        );
      }
    };
    const box = (
      u0: number,
      w0: number,
      u1: number,
      w1: number,
      color: string,
      layer = 1
    ) =>
      poly(
        [
          [u0, w0],
          [u1, w0],
          [u1, w1],
          [u0, w1],
        ],
        color,
        layer
      );
    box(-HALF, -TALL / 2, HALF, TALL / 2, WOOD, 0);
    box(-HALF + 0.9, -TALL / 2 + 0.9, HALF - 0.9, TALL / 2 - 0.9, BOARD, 1);
    box(
      -HALF + 0.9,
      TALL / 2 - 3.4,
      HALF - 0.9,
      TALL / 2 - 0.9,
      BAND[challenge.kind] ?? SKY,
      2
    );
    symbol(challenge.kind, poly, box);
    if (face === 1) {
      pointer(challenge, x, y, [ux, uy], poly);
    }
  }
}

type Poly = (points: [number, number][], color: string, layer?: number) => void;
type Box = (
  u0: number,
  w0: number,
  u1: number,
  w1: number,
  color: string,
  layer?: number
) => void;

const round = (
  cx: number,
  cy: number,
  r: number,
  sides = 10
): [number, number][] =>
  Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

/** Le dessin du défi, à gauche de la planche */
function symbol(kind: ChallengeKind, poly: Poly, box: Box) {
  const [cx, cy] = [-4.8, -1.6];
  switch (kind) {
    case "drift": {
      // (une trace qui serpente)
      const at = [-4.6, -1.5, 1.5, 4.6];
      at.slice(1).forEach((w, i) => {
        const [u0, u1] = i % 2 ? [2.2, -2.2] : [-2.2, 2.2];
        poly(
          [
            [cx + u0 - 0.9, cy + at[i]],
            [cx + u0 + 0.9, cy + at[i]],
            [cx + u1 + 0.9, cy + w],
            [cx + u1 - 0.9, cy + w],
          ],
          INK,
          2
        );
      });
      break;
    }
    case "jump": {
      poly(
        [
          [cx - 4.4, cy - 3.6],
          [cx + 3, cy - 3.6],
          [cx + 3, cy + 0.4],
        ],
        INK,
        2
      );
      poly(round(cx + 1.6, cy + 3, 1.5, 6), RED, 2);
      break;
    }
    case "takeoff": {
      // (un avion vu du dessus)
      box(cx - 0.8, cy - 4.2, cx + 0.8, cy + 4.4, INK, 2);
      box(cx - 4.6, cy - 0.4, cx + 4.6, cy + 1.4, INK, 3);
      box(cx - 2, cy - 4, cx + 2, cy - 2.8, INK, 3);
      break;
    }
    case "bags": {
      box(cx - 4, cy - 3.6, cx + 4, cy + 2.4, RED, 2);
      box(cx - 1.4, cy + 2.4, cx + 1.4, cy + 3.8, INK, 2);
      box(cx - 2.6, cy - 3.6, cx - 1.6, cy + 2.4, GOLD, 3);
      box(cx + 1.6, cy - 3.6, cx + 2.6, cy + 2.4, GOLD, 3);
      break;
    }
    case "wicks": {
      box(cx - 0.5, cy - 5, cx + 0.5, cy + 4.4, INK, 2);
      box(cx - 0.5, cy + 3.6, cx + 3.6, cy + 4.4, INK, 2);
      poly(round(cx + 2.8, cy + 1.2, 2), GOLD, 3);
      break;
    }
    case "airboat": {
      poly(round(cx - 2, cy + 1.4, 3), RED, 2);
      poly(round(cx - 2, cy + 1.4, 1), GOLD, 3);
      box(cx - 4.6, cy - 3.8, cx + 5, cy - 1.8, INK, 3);
      break;
    }
    case "roots": {
      poly(round(cx, cy + 2, 3), GREEN, 2);
      box(cx - 0.8, cy - 3, cx + 0.8, cy + 0.6, INK, 3);
      box(cx - 3, cy - 4.8, cx - 2, cy - 1.6, INK, 2);
      box(cx + 2, cy - 4.8, cx + 3, cy - 1.6, INK, 2);
      break;
    }
    case "hop": {
      poly(round(cx, cy + 1.4, 3.6), RED, 2);
      box(cx - 0.8, cy - 2, cx + 0.8, cy + 5, GOLD, 3);
      box(cx - 1.4, cy - 4.8, cx + 1.4, cy - 3, INK, 2);
      break;
    }
    case "lanterns": {
      box(cx - 2.4, cy - 3, cx + 2.4, cy + 3, RED, 2);
      box(cx - 1.4, cy + 3, cx + 1.4, cy + 4.2, INK, 2);
      poly(round(cx, cy - 0.4, 1.3), GOLD, 3);
      break;
    }
    case "landing": {
      // (une voile au-dessus de la cible)
      poly(
        [
          [cx - 4.4, cy + 1.4],
          [cx + 4.4, cy + 1.4],
          [cx + 2.6, cy + 4.2],
          [cx - 2.6, cy + 4.2],
        ],
        GOLD,
        2
      );
      poly(round(cx, cy - 2.4, 2.2), RED, 2);
      poly(round(cx, cy - 2.4, 1), BOARD, 3);
      break;
    }
    case "rings": {
      poly(round(cx, cy, 4.4), GOLD, 2);
      poly(round(cx, cy, 2.8), BOARD, 3);
      break;
    }
    case "precision": {
      poly(round(cx, cy, 4.4), RED, 2);
      poly(round(cx, cy, 2.8), BOARD, 3);
      poly(round(cx, cy, 1.3, 6), RED, 4);
      break;
    }
    case "ascent": {
      // (des rochers en escalier)
      for (const [k, w] of [-3.6, -0.8, 2].entries()) {
        box(cx - 4.4 + k * 3, cy + w, cx - 1.6 + k * 3, cy + w + 1.8, INK, 2);
      }
      break;
    }
    case "shards": {
      for (const [u, w] of [
        [-2.6, 1.6],
        [2.6, 2],
        [0, -2],
      ]) {
        poly(
          [
            [cx + u, cy + w - 2.4],
            [cx + u + 1.5, cy + w],
            [cx + u, cy + w + 2.4],
            [cx + u - 1.5, cy + w],
          ],
          "#8a5fd0",
          2
        );
      }
      break;
    }
    case "collect": {
      for (const [u, w] of [
        [-2.4, -1.8],
        [2.4, -1.8],
        [0, 2.2],
      ]) {
        poly(round(cx + u, cy + w, 1.9, 7), GREEN, 2);
      }
      break;
    }
    case "delivery": {
      box(cx - 3.8, cy - 3.6, cx + 3.8, cy + 3.4, WOOD, 2);
      box(cx - 0.8, cy - 3.6, cx + 0.8, cy + 3.4, GOLD, 3);
      break;
    }
    case "night": {
      poly(round(cx, cy, 4.2), "#5a4a9a", 2);
      poly(round(cx + 1.9, cy + 1.2, 3.4), BOARD, 3);
      break;
    }
    case "chase":
    case "escape": {
      poly(
        [
          [cx - 4.6, cy - 3.8],
          [cx + 4.6, cy - 3.8],
          [cx, cy + 4.4],
        ],
        RED,
        2
      );
      box(cx - 0.7, cy - 1.4, cx + 0.7, cy + 2, BOARD, 3);
      box(cx - 0.7, cy - 3, cx + 0.7, cy - 1.9, BOARD, 3);
      break;
    }
    case "duel": {
      for (let k = 0; k < 9; k++) {
        const [u, w] = [(k % 3) * 2.8 - 4.2, Math.floor(k / 3) * 2.4 - 3.4];
        box(cx + u, cy + w, cx + u + 2.8, cy + w + 2.4, k % 2 ? BOARD : INK, 2);
      }
      break;
    }
    default: {
      // (un chronomètre)
      box(cx - 0.9, cy + 3.4, cx + 0.9, cy + 5, INK, 2);
      poly(round(cx, cy, 4.2), INK, 2);
      poly(round(cx, cy, 3), BOARD, 3);
      box(cx - 0.4, cy - 0.2, cx + 0.4, cy + 2.5, RED, 4);
    }
  }
}

/** La flèche, à droite de la planche : du côté où part le parcours */
function pointer(
  challenge: Challenge,
  x: number,
  y: number,
  [ux, uy]: readonly [number, number],
  poly: Poly
) {
  const start = challenge.start!;
  const a = (challenge.rotation * Math.PI) / 180;
  // (un point un peu devant le départ : à droite ou à gauche de qui lit la planche)
  const [gx, gy] = [
    start.x + Math.sin(a) * 160 - x,
    start.y + Math.cos(a) * 160 - y,
  ];
  const right = gx * ux + gy * uy > 0 ? 1 : -1;
  const [cx, cy] = [5, -1.6];
  poly(
    [
      [cx + 4.6 * right, cy],
      [cx, cy + 4.4],
      [cx, cy - 4.4],
    ],
    INK,
    2
  );
  poly(
    [
      [cx, cy + 1.6],
      [cx - 4 * right, cy + 1.6],
      [cx - 4 * right, cy - 1.6],
      [cx, cy - 1.6],
    ],
    INK,
    2
  );
}
