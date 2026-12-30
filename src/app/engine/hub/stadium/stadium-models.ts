import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import {
  CREAM,
  type Frame,
  PAINTS,
  RED,
  RUBBER,
  RUBBER_DARK,
  RUST,
  TAU,
  TIN,
  WOOD,
  WOOD_DARK,
  YELLOW,
  bar,
  face,
  slab,
  write,
} from "../kermesse/kermesse-parts";
import { jitter, lowPoly, pick } from "../progression/climb-models";
import {
  CAR,
  CRANE,
  HUT,
  LEVEL,
  MASTS,
  MID,
  MUD,
  PORTAL,
  PRESS,
  STACKS,
  STANDS,
  STANDS_FROM,
  TIER,
  WALL,
  YARD,
  floorAt,
  inGate,
  polar,
} from "./stadium-layout";

/** Les modèles du stade, autour de son milieu (x vers l'est, y vers le nord, z de la carte) */

const STEEL = "#5c6675";
const STEEL_DARK = "#434c59";
const GLASS = "#9fd6e2";
const MUD_COLORS = ["#4a3223", "#573b29", "#402b1f"];
const WET = "#7a5b45";
const TOP = LEVEL + 14;

export const here = (x: number, y: number, z: number): Vec => [
  x - MID.x,
  MID.y - y,
  z,
];
/** Un objet posé, tourné (rad, monde) : u devant lui, v à sa gauche */
const placed =
  (at: { x: number; y: number }, turn = 0, base = LEVEL): Frame =>
  (u, v, z) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [
      at.x - MID.x + u * c - v * s,
      MID.y - at.y + u * s + v * c,
      base + z,
    ];
  };
const own: Frame = (u, v, z) => [u, v, z];

// ---- Le mur de pneus, la boue ----

export function wallModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    const count = far ? 60 : 174;
    for (let k = 0; k < count; k++) {
      const a = (k * 360) / count;
      if (inGate(a)) {
        continue;
      }
      const [x, y] = polar(a, WALL + 5.5);
      const z = floorAt(x, y);
      const paint = Math.floor(k / (far ? 1 : 3)) % 2 ? RED : CREAM;
      const r = far ? 15 : 5.6;
      const wheels = far
        ? ([[0, 12, paint]] as const)
        : ([
            [0, 3.9, RUBBER],
            [4, 7.9, paint],
            [8, 12, k % 2 ? RUBBER_DARK : RUBBER],
          ] as const);
      for (const [z0, z1, color] of wheels) {
        b.prism(
          here(x, y, z + z0),
          here(x, y, z + z1),
          r,
          r,
          7,
          color,
          RUBBER_DARK,
          true
        );
      }
    }
  });
}

export function mudModel(): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, [angle, away, radius]] of MUD.entries()) {
      const [cx, cy] = polar(angle, away);
      const sides = 22;
      const at = (k: number, share: number): Vec => {
        const a = ((k % sides) / sides) * TAU;
        const r = share * radius * (1 + 0.13 * jitter(k % sides, n, 3));
        const [x, y] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
        return here(x, y, floorAt(x, y) + 0.7);
      };
      const rows = [0, 0.36, 0.7, 1, 1.12];
      for (let k = 0; k < sides; k++) {
        for (let j = 0; j + 1 < rows.length; j++) {
          const p = [
            at(k, rows[j]),
            at(k, rows[j + 1]),
            at(k + 1, rows[j + 1]),
            at(k + 1, rows[j]),
          ];
          const shine = j === 1 && (k * 5 + n) % 7 < 2;
          face(
            b,
            j === 0 ? p.slice(0, 3) : p,
            here(cx, cy, -400),
            j === 3 ? WET : shine ? "#8b7260" : pick(MUD_COLORS, k * 3 + j + n)
          );
        }
      }
    }
  });
}

// ---- Les gradins, leur public ----

export function standsModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, { from, to, tiers, roof }] of STANDS.entries()) {
      const parts = Math.round((to - from) / (far ? 12 : 4));
      const at = (k: number, r: number, z: number): Vec =>
        here(...polar(from + ((to - from) * k) / parts, r), z);
      const back = STANDS_FROM + tiers * TIER.deep;
      const high = TOP + tiers * TIER.high;
      const under = here(
        ...polar((from + to) / 2, (STANDS_FROM + back) / 2),
        -900
      );
      for (let k = 0; k < parts; k++) {
        const wide = (
          r0: number,
          z0: number,
          r1: number,
          z1: number,
          color: string,
          core = under
        ) =>
          face(
            b,
            [
              at(k, r0, z0),
              at(k + 1, r0, z0),
              at(k + 1, r1, z1),
              at(k, r1, z1),
            ],
            core,
            color
          );
        const inner = at(k + 0.5, 3000, TOP);
        const outer = here(MID.x, MID.y, TOP);
        // (une bâche de couleur sur le devant)
        wide(
          STANDS_FROM,
          LEVEL - 4,
          STANDS_FROM,
          TOP + TIER.high,
          pick(PAINTS, k + n * 3),
          inner
        );
        const rows = far ? 1 : tiers;
        for (let t = 0; t < rows; t++) {
          const deep = (tiers / rows) * TIER.deep;
          const rise = (tiers / rows) * TIER.high;
          const r = STANDS_FROM + t * deep;
          const z = TOP + TIER.high + t * rise;
          if (far) {
            wide(r, z, r + deep, z + rise, k % 2 ? "#a5705a" : "#7f8aa0");
            continue;
          }
          wide(r, z, r + deep, z, pick(WOOD, k + t * 2));
          if (t + 1 < rows) {
            wide(r + deep, z, r + deep, z + rise, WOOD_DARK, inner);
          }
        }
        wide(back, LEVEL - 10, back, high + 14, k % 2 ? TIN[0] : TIN[2], outer);
        wide(back - 1, high, back - 1, high + 14, RUST[k % 2], inner);
        if (roof) {
          const lift = high + 52;
          const color = Math.floor(k / 2) % 2 ? RED : CREAM;
          wide(back - 42, lift + 14, back + 6, lift - 5, color);
          wide(
            back - 42,
            lift + 13,
            back + 6,
            lift - 6,
            WOOD_DARK,
            at(k + 0.5, back, 4000)
          );
          if (k % (far ? 2 : 5) === 0) {
            bar(b, at(k, back, high), at(k, back, lift - 6), 1.6, STEEL);
          }
        }
      }
      // (les deux bouts, fermés)
      for (const k of [0, parts]) {
        const core = at(parts / 2, back, TOP);
        face(
          b,
          [
            at(k, STANDS_FROM, LEVEL - 10),
            at(k, back, LEVEL - 10),
            at(k, back, high + 14),
            at(k, STANDS_FROM, TOP + TIER.high),
          ],
          core,
          STEEL
        );
      }
    }
  });
}

/** Les spectateurs qui se lèvent ensemble */
export const CROWDS = 6;
const SKINS = [
  "#f1c9a5",
  "#c98f62",
  "#e8b48c",
  "#8a5a3c",
  "#9fbf6a",
  "#d98a4a",
];
export function crowdModel(group: number): BufferGeometry {
  return lowPoly((b) => {
    let seat = 0;
    for (const { from, to, tiers } of STANDS) {
      for (let t = 0; t < tiers; t++) {
        const r = STANDS_FROM + (t + 0.55) * TIER.deep;
        const step = (9.5 / r) * (360 / TAU);
        for (let a = from + 1; a < to - 1; a += step) {
          seat++;
          const luck = jitter(seat, t, 11);
          // (les bords et le haut, moins pleins)
          if (seat % CROWDS !== group || luck > 0.42) {
            continue;
          }
          const [x, y] = polar(a + luck * 0.35, r);
          const z = TOP + TIER.high * (t + 1);
          const size = 0.9 + 0.16 * jitter(seat, 3, 5);
          const coat = pick(PAINTS, seat * 7 + t * 3);
          b.prism(
            here(x, y, z),
            here(x, y, z + 5.2 * size),
            2.5 * size,
            1.7 * size,
            5,
            coat,
            coat
          );
          b.prism(
            here(x, y, z + 5.2 * size),
            here(x, y, z + 8.4 * size),
            1.6 * size,
            1.3 * size,
            5,
            pick(SKINS, seat * 5 + t),
            seat % 3 ? pick(PAINTS, seat * 3 + 1) : "#4a3a30",
            true
          );
          if (seat % 11 === 4) {
            // (un fanion tenu à bout de bras)
            const pole = here(x + 2, y, z + 15);
            bar(b, here(x + 2, y, z + 4), pole, 0.35, WOOD_DARK, 3);
            b.tri(
              pole,
              [pole[0], pole[1], pole[2] - 5],
              [pole[0] + 7, pole[1], pole[2] - 2.5],
              pick(PAINTS, seat),
              true
            );
          }
        }
      }
    }
  }, 5 + group);
}

// ---- Le portail, les mâts ----

export function gatesModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    // (u vers l'ouest, v vers le nord : on lit l'enseigne en arrivant)
    const portal: Frame = (u, v, z) => here(MID.x - u, PORTAL.y - v, LEVEL + z);
    for (const s of [-1, 1]) {
      const u = s * PORTAL.half;
      for (let k = 0; k < 6; k++) {
        b.prism(
          portal(u, 0, k * 7),
          portal(u, 0, k * 7 + 6.8),
          7.4,
          7.4,
          far ? 5 : 9,
          k % 2 ? RUBBER : pick(PAINTS, k),
          RUBBER_DARK,
          true
        );
      }
      bar(b, portal(u, 0, 40), portal(u, 0, PORTAL.high + 26), 1.8, STEEL);
    }
    slab(
      b,
      portal,
      [-86, 86],
      [-1.5, 1.5],
      [PORTAL.high - 6, PORTAL.high + 26],
      RED,
      RED
    );
    slab(
      b,
      portal,
      [-89, 89],
      [-1.2, 1.2],
      [PORTAL.high - 9, PORTAL.high + 29],
      YELLOW,
      YELLOW
    );
    write(b, portal, "STADE", [0, 2.6, PORTAL.high + 10.5], 13, 1, CREAM);
    write(b, portal, "DE LA CASSE", [0, 2.6, PORTAL.high - 4], 11, 1, YELLOW);
    // (la porte de la dépanneuse : deux fûts rayés)
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const [x, y] = [MID.x + WALL + 14, MID.y + s * 40];
        b.prism(
          here(x, y, LEVEL + k * 6),
          here(x, y, LEVEL + k * 6 + 6),
          5,
          5,
          8,
          k % 2 ? CREAM : RED,
          STEEL,
          true
        );
      }
    }
    for (const a of MASTS.angles) {
      const [x, y] = polar(a, MASTS.r);
      const mast = here(x, y, LEVEL - 12);
      const top = here(x, y, LEVEL + MASTS.high);
      b.prism(mast, top, 4, 2, 5, STEEL, STEEL, true);
      // (la rampe regarde le milieu)
      const toward = Math.atan2(MID.y - y, MID.x - x);
      const lamp: Frame = (u, v, z) =>
        here(
          x + Math.cos(toward) * v - Math.sin(toward) * u,
          y + Math.sin(toward) * v + Math.cos(toward) * u,
          LEVEL + MASTS.high + z
        );
      slab(b, lamp, [-17, 17], [-1.5, 1.5], [-4, 14], STEEL_DARK);
      for (let k = 0; k < (far ? 0 : 6); k++) {
        const [u, z] = [-11 + (k % 3) * 11, 1 + Math.floor(k / 3) * 8];
        const p = [
          lamp(u - 4, 2.2, z - 3),
          lamp(u + 4, 2.2, z - 3),
          lamp(u + 4, 2.2, z + 3),
          lamp(u - 4, 2.2, z + 3),
        ];
        b.tri(p[0], p[1], p[2], "#fff6d8", true, true);
        b.tri(p[0], p[2], p[3], "#fff6d8", true, true);
      }
    }
  });
}

// ---- Les épaves ----

/** Une voiture de casse : `flat`, passée à la presse */
export function wreckOn(
  b: LowPolyBuilder,
  at: Frame,
  color: string,
  flat: boolean,
  seed = 0
) {
  const [l, w] = [CAR.long / 2, CAR.wide / 2];
  const bent = 1.4 * jitter(seed, 1, 7);
  if (flat) {
    slab(b, at, [-l, l], [-w, w], [0.3, CAR.high * 0.62], color, color);
    slab(
      b,
      at,
      [-l * 0.5 + bent, l * 0.35 + bent],
      [-w * 0.9, w * 0.9],
      [CAR.high * 0.62, CAR.high - 0.2],
      STEEL_DARK,
      pick(RUST, seed)
    );
    for (const u of [-l * 0.62, l * 0.62]) {
      for (const s of [-1, 1]) {
        slab(
          b,
          at,
          [u - 2.6, u + 2.6],
          [s * w - 0.5, s * w + 0.9],
          [0.4, 3],
          RUBBER
        );
      }
    }
    return;
  }
  slab(b, at, [-l, l], [-w, w], [2.4, 7], color, color);
  slab(
    b,
    at,
    [-l * 0.5, l * 0.28],
    [-w * 0.86, w * 0.86],
    [7, 11.4],
    GLASS,
    color
  );
  // (le capot soulevé, une portière arrachée)
  slab(
    b,
    (u, v, z) => at(u, v, z + (u - l * 0.3) * 0.32),
    [l * 0.3, l * 0.98],
    [-w * 0.8, w * 0.8],
    [7, 7.7],
    pick(RUST, seed)
  );
  for (const [u, s] of [
    [-0.62, -1],
    [-0.62, 1],
    [0.62, 1],
  ] as const) {
    const wheel = (v: number) => at(u * l, s * (w + v), 2.7);
    b.prism(wheel(-1.4), wheel(1), 2.7, 2.7, 8, RUBBER, RUBBER_DARK, true);
  }
}

export function yardModel(far = false): BufferGeometry {
  return lowPoly((b) => {
    for (const [n, one] of STACKS.entries()) {
      for (let k = 0; k < one.cars; k++) {
        const slip = 1.6 * jitter(n, k, 9);
        const at = placed(
          { x: one.x + slip, y: one.y - slip * 0.6 },
          one.turn + 0.09 * jitter(k, n, 2),
          LEVEL + k * CAR.high
        );
        const color = pick(PAINTS, n * 3 + k * 5);
        if (far) {
          slab(b, at, [-15, 15], [-7.5, 7.5], [0, CAR.high], color);
        } else {
          wreckOn(b, at, color, true, n + k);
        }
      }
    }
    // La cabane de la patronne
    const hut = placed(HUT);
    const [l, w] = [HUT.long / 2, HUT.wide / 2];
    slab(b, hut, [-l, l], [-w, w], [0, HUT.high - 4], TIN[1], TIN[1]);
    slab(
      b,
      (u, v, z) => hut(u, v, z + v * 0.14),
      [-l - 3, l + 3],
      [-w - 3, w + 3],
      [HUT.high - 2, HUT.high],
      RUST[0],
      RUST[1]
    );
    slab(b, hut, [-4, 4], [-w - 0.4, -w], [0, 13], WOOD_DARK);
    slab(b, hut, [8, 16], [-w - 0.4, -w], [6, 12], GLASS);
    // La presse : son socle, ses quatre colonnes, son chapeau (le plateau bouge)
    const press = placed(PRESS);
    slab(
      b,
      press,
      [-PRESS.long / 2, PRESS.long / 2],
      [-PRESS.wide / 2, PRESS.wide / 2],
      [0, 5],
      STEEL,
      STEEL_DARK
    );
    for (const u of [-17, 17]) {
      for (const v of [-11, 11]) {
        slab(
          b,
          press,
          [u - 2, u + 2],
          [v - 2, v + 2],
          [5, PRESS.high - 6],
          YELLOW
        );
      }
    }
    slab(
      b,
      press,
      [-PRESS.long / 2, PRESS.long / 2],
      [-PRESS.wide / 2, PRESS.wide / 2],
      [PRESS.high - 6, PRESS.high],
      YELLOW,
      STEEL
    );
    if (!far) {
      wreckOn(b, placed(PRESS, 0, LEVEL + 5), PAINTS[1], true, 4);
    }
    // Le pied de la grue
    b.prism(
      here(CRANE.x, CRANE.y, LEVEL),
      here(CRANE.x, CRANE.y, LEVEL + 8),
      11,
      9,
      8,
      STEEL_DARK,
      STEEL,
      true
    );
    b.prism(
      here(CRANE.x, CRANE.y, LEVEL + 8),
      here(CRANE.x, CRANE.y, LEVEL + CRANE.high - 14),
      3.4,
      2.8,
      6,
      YELLOW,
      YELLOW,
      true
    );
    // La clôture de tôle, sauf devant les deux chemins
    const fence = (x0: number, y0: number, x1: number, y1: number) => {
      const long = Math.hypot(x1 - x0, y1 - y0);
      const parts = Math.round(long / (far ? 70 : 18));
      const turn = Math.atan2(y0 - y1, x1 - x0);
      const at = placed({ x: x0, y: y0 }, turn);
      for (let k = 0; k < parts; k++) {
        const u = (k * long) / parts;
        const tall = 13 + 2 * jitter(k, x0 + y0, 4);
        slab(
          b,
          at,
          [u, u + long / parts - 0.5],
          [-0.5, 0.5],
          [0, tall],
          k % 4 === 1 ? pick(PAINTS, k) : pick([...TIN, ...RUST], k * 3)
        );
      }
    };
    const { x0, y0, x1, y1 } = YARD;
    fence(x0, y1, x1, y1);
    fence(x1, y1, x1, y0);
    fence(x1, y0, 6722, y0);
    fence(6658, y0, x0, y0);
    fence(x0, y0, x0, 10_112);
    fence(x0, 10_192, x0, y1);
    // Un tas de pneus
    for (let k = 0; k < (far ? 0 : 26); k++) {
      const a = k * 2.4;
      const r = 3 + 17 * Math.sqrt(k / 26);
      const p = here(
        6718 + Math.cos(a) * r,
        10_150 + Math.sin(a) * r,
        LEVEL + 12 * Math.max(0, 1 - r / 20)
      );
      b.prism(
        p,
        [p[0] + jitter(k, 1, 1), p[1] + jitter(k, 2, 1), p[2] + 3.6],
        5.4,
        5.4,
        8,
        k % 6 ? RUBBER : pick(PAINTS, k),
        RUBBER_DARK,
        true
      );
    }
  });
}

/** Le plateau de la presse */
export const plateModel = () =>
  lowPoly((b) => {
    slab(b, own, [-15, 15], [-10, 10], [0, 3], STEEL_DARK, STEEL);
    b.prism([0, 0, 3], [0, 0, 17], 2.6, 2.6, 6, "#cfd6de", "#cfd6de", true);
  });

/** Le bras de la grue, une voiture au bout de son aimant ; autour de son mât */
export const jibModel = () =>
  lowPoly((b) => {
    const reach = CRANE.reach;
    slab(b, own, [-24, reach], [-2.4, 2.4], [0, 4], YELLOW, YELLOW);
    slab(b, own, [-28, -16], [-5, 5], [-7, 4], STEEL_DARK, STEEL);
    slab(b, own, [-6, 6], [-5, 5], [-9, 0], RED, RED);
    slab(b, own, [6, 6.4], [-4, 4], [-8, -2], GLASS);
    bar(b, [reach - 4, 0, 0], [reach - 4, 0, -24], 0.5, STEEL_DARK, 3);
    b.prism(
      [reach - 4, 0, -28],
      [reach - 4, 0, -24],
      7,
      5,
      8,
      STEEL,
      STEEL_DARK,
      true
    );
    wreckOn(b, (u, v, z) => [reach - 4 - v, u, z - 39.4], PAINTS[2], false, 6);
  });

/** La dépanneuse, le nez vers u > 0 ; ses roues au sol */
export const truckModel = () =>
  lowPoly((b) => {
    slab(b, own, [-20, 20], [-7, 7], [4, 7], STEEL_DARK, STEEL);
    slab(b, own, [6, 20], [-7.4, 7.4], [6, 13], RED, RED);
    slab(b, own, [5, 14], [-6.8, 6.8], [13, 20], GLASS, RED);
    slab(b, own, [20, 21.5], [-7.6, 7.6], [4, 7.4], CREAM);
    slab(b, own, [-19, 5], [-7.4, 7.4], [7, 9.4], YELLOW, WOOD_DARK);
    // (la potence, son câble, son crochet)
    bar(b, [-4, 0, 9], [-22, 0, 24], 1.4, YELLOW);
    bar(b, [-14, 0, 9], [-16, 0, 19], 1, STEEL);
    bar(b, [-22, 0, 24], [-23, 0, 12], 0.4, STEEL_DARK, 3);
    for (const s of [-1, 1]) {
      slab(
        b,
        own,
        [20, 21.8],
        [s * 5 - 1.4, s * 5 + 1.4],
        [8.4, 11],
        "#fff2c4"
      );
      for (const u of [-13, 12]) {
        b.prism(
          [u, s * 5.4, 4],
          [u, s * 8.2, 4],
          4,
          4,
          10,
          RUBBER,
          "#c9ced4",
          true
        );
      }
    }
    slab(b, own, [8, 11], [-4, 4], [20, 22.4], "#ffb03a", "#ffcf6a");
  });

/** L'épave qu'elle traîne, le nez en l'air derrière elle ; repère de la dépanneuse */
export const haulModel = () =>
  lowPoly((b) => {
    wreckOn(
      b,
      (u, v, z) => [-38 + u * 0.95, v, 1 + z + (u + 15) * 0.27],
      PAINTS[3],
      false,
      2
    );
  });
