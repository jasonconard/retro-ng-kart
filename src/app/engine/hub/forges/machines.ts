import type { BufferGeometry } from "three";
import { type Frame, model } from "../riviera/riviera-shapes";
import type { Spot } from "./foundry-layout";
import { cauldron, gear, lathe, ORE, ring } from "./foundry-shapes";
import { HAMMER_BASE, HAMMER_WAY, WHEEL, wheelToMap } from "./train-layout";
import { SITES } from "./train.data";

/**
 * Les trois grandes machines de la vallée, dehors : le marteau-pilon, la grue à creuset, la
 * roue à godets. Leurs gestes (purs), leurs modèles.
 */

// ---- Le marteau-pilon ----

/** Un coup toutes les tant (s) ; sa course (px), sa chute (s), son repos sur la pièce */
export const BEAT = 5;
const FALL = 0.16;
const REST = 0.35;
const TRAVEL = 25;
/** Il fait sauter un kart posé à moins de ça (px) : au pied, au bord */
export const SHAKE = 135;
const KICK = [0.95, 0.5] as const;

/** La hauteur du marteau au-dessus de la pièce à l'instant `t` (0 : il frappe) */
export function hammerLift(t: number): number {
  const beat = ((t % BEAT) + BEAT) % BEAT;
  if (beat < REST) {
    return 0;
  }
  if (beat > BEAT - FALL) {
    const k = (BEAT - beat) / FALL;
    return TRAVEL * (1 - (1 - k) ** 2);
  }
  // (il remonte par crans, un souffle de vapeur à chaque cran)
  const k = (beat - REST) / (BEAT - FALL - REST - 0.9);
  const step = Math.min(3, k * 3);
  const whole = Math.floor(step);
  const part = Math.min(1, (step - whole) * 2.2);
  return Math.min(TRAVEL, ((whole + part * (2 - part)) / 3) * TRAVEL);
}
/** Le coup est-il tombé entre deux instants ? */
export const struck = (from: number, to: number) =>
  Math.floor(to / BEAT) > Math.floor(from / BEAT);
/** L'élan (px par pas) donné à un kart à `off` px, 0 : trop loin */
export const kick = (off: number) =>
  off < SHAKE ? KICK[0] + ((KICK[1] - KICK[0]) * off) / SHAKE : 0;

const EDGE = HAMMER_BASE;
export function hammerModel(far: boolean): BufferGeometry {
  return model([SITES.hammer[0], SITES.hammer[1]], far, (kit) => {
    const [x, y, z] = SITES.hammer;
    const f = kit.frame(x, y, HAMMER_WAY, z);
    const { u, v } = EDGE;
    kit.slab(f, [-u, u], [-v, v], [-6, 3.4], ORE.trimDark, ORE.trim);
    kit.slab(
      f,
      [-u + 3, u - 3],
      [-v + 3, v - 3],
      [3, 6],
      ORE.stones[0],
      ORE.slab[1]
    );
    // (son enclume, la pièce rouge)
    kit.slab(f, [-7, 7], [-6, 6], [5.6, 12], ORE.iron, ORE.ironLight);
    kit.slab(f, [-5, 5], [-3.4, 3.4], [11.6, 14.4], ORE.hot, ORE.hotter);
    for (const s of [-1, 1]) {
      const [a, b] = [s * 14, s * 21];
      const side: Spot = [Math.min(a, b), Math.max(a, b)];
      kit.slab(f, side, [-6, 6], [5.6, 68], ORE.iron, ORE.ironLight);
      if (!far) {
        for (const h of [10, 28, 46, 62]) {
          kit.slab(
            f,
            [side[0] - 0.5, side[1] + 0.5],
            [-6.5, 6.5],
            [h, h + 3],
            ORE.copper,
            ORE.copperLight,
            true
          );
        }
        // (les glissières)
        kit.slab(
          f,
          [s * 13.2 - 0.9, s * 13.2 + 0.9],
          [-2, 2],
          [14, 66],
          ORE.brass
        );
      }
    }
    kit.slab(
      f,
      [-24, 24],
      [-8, 8],
      [67.6, 78],
      ORE.copperDark,
      ORE.copper,
      true
    );
    kit.slab(
      f,
      [-25, 25],
      [-9, 9],
      [77.6, 80],
      ORE.copper,
      ORE.copperLight,
      true
    );
    // (le cylindre de vapeur)
    kit.drum(f, [0, 0], [79.6, 98], 7.4, 7.4, 12, ORE.copper);
    kit.drum(f, [0, 0], [97.6, 102], 8.2, 3, 12, ORE.brass);
    if (far) {
      return;
    }
    kit.drum(f, [0, 0], [86, 88.4], 8, 8, 12, ORE.brass);
    for (const s of [-1, 1]) {
      const wheel: Frame = (a, o, h) => f(a + s * 16, s * (8.4 + o), 73 + h);
      gear(kit, wheel, 8, 12, ORE.brass, 1.6);
      kit.b.prism(f(s * 7, 0, 92), f(s * 17.5, 0, 92), 1.3, 1.3, 7, ORE.patina);
      kit.b.prism(
        f(s * 17.5, 0, 92),
        f(s * 17.5, 0, 79),
        1.3,
        1.3,
        7,
        ORE.patina
      );
    }
  });
}
/** Le marteau : l'origine sous sa panne, posée sur la pièce */
export const headModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    kit.slab(f, [-6, 6], [-5, 5], [0, 4], ORE.ironLight, ORE.ironLight, true);
    kit.slab(
      f,
      [-11.4, 11.4],
      [-8, 8],
      [3.6, 20],
      ORE.iron,
      ORE.ironLight,
      true
    );
    kit.slab(
      f,
      [-11.9, 11.9],
      [-8.5, 8.5],
      [8, 10.6],
      ORE.copper,
      ORE.copperLight,
      true
    );
    kit.drum(f, [0, 0], [19.6, 56], 2.2, 2.2, 8, ORE.ironLight);
  });
/** L'onde du coup, à plat sur le sol : un anneau de 1 px de rayon */
export const shockModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    const parts = 40;
    const at = (k: number, r: number) =>
      f(
        Math.cos((k / parts) * Math.PI * 2) * r,
        Math.sin((k / parts) * Math.PI * 2) * r,
        0
      );
    for (let k = 0; k < parts; k++) {
      kit.quad(
        at(k, 0.9),
        at(k + 1, 0.9),
        at(k + 1, 1),
        at(k, 1),
        ORE.hotter,
        true
      );
    }
  });

// ---- La grue à creuset ----

/** La portée de sa flèche, sa hauteur ; ses deux caps (rad, carte) : la lave, le moule */
const ARM = 55;
const MAST = 46;
const [CX, CY] = SITES.crane;
const TO_LAVA = Math.atan2(7085 - CY, 25_322 - CX);
const TO_MOULD = Math.atan2(SITES.mould[1] - CY, SITES.mould[0] - CX);
const TURN = 16;

export interface CraneMove {
  way: number;
  /** La hauteur du creuset au-dessus de son sol, sa bascule (rad), ce qu'il contient */
  high: number;
  tilt: number;
  full: boolean;
}
const smooth = (from: number, to: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
export function craneAt(time: number, out: CraneMove): CraneMove {
  const t = ((time % TURN) + TURN) % TURN;
  // (plonge 0-2, remonte 3-5, tourne 5-9, verse 9-12, revient 12-16)
  const down = smooth(0, 2, t) - smooth(3, 5, t);
  const over = smooth(5, 9, t) - smooth(12, 16, t);
  const pour = smooth(9, 10.2, t) - smooth(11.2, 12, t);
  out.way = TO_LAVA + (TO_MOULD - TO_LAVA) * over;
  out.high = 20 - 24 * down;
  out.tilt = pour * 1.5;
  out.full = t > 2.4 && t < 11;
  return out;
}

export function craneModel(far: boolean): BufferGeometry {
  return model([CX, CY], far, (kit) => {
    const f = kit.frame(CX, CY, 0, SITES.crane[2]);
    kit.drum(f, [0, 0], [-6, 5], 10, 9, 12, ORE.trimDark, ORE.trim);
    kit.drum(f, [0, 0], [4.6, 9], 7, 6, 12, ORE.iron, ORE.ironLight);
    kit.drum(f, [0, 0], [8.6, MAST], 3.2, 2.4, 8, ORE.iron);
    if (!far) {
      for (const z of [14, 24, 34]) {
        kit.drum(f, [0, 0], [z, z + 1.6], 3.6, 3.6, 8, ORE.brass);
      }
    }
    const [mx, my, mz] = SITES.mould;
    const m = kit.frame(mx, my, 0.4, mz);
    kit.drum(m, [0, 0], [-4, 6], 9, 8.4, 12, ORE.trimDark, ORE.trim);
    kit.b.prism(
      m(0, 0, 6),
      m(0, 0, 6.4),
      6.6,
      6.6,
      12,
      ORE.hot,
      ORE.hotter,
      true
    );
  });
}
/** La flèche, le long de u : elle tourne en haut du mât */
export const jibModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    for (const v of [-2.2, 2.2]) {
      kit.bar(f(-22, v, 0), f(ARM + 2, v, 0), 0.7, ORE.copper);
      kit.bar(f(0, 0, 11), f(ARM, v, 0.4), 0.4, ORE.iron);
      kit.bar(f(0, 0, 11), f(-22, v, 0.4), 0.4, ORE.iron);
    }
    for (let u = -20; u < ARM; u += 6) {
      kit.bar(f(u, -2.2, 0), f(u + 6, 2.2, 0), 0.35, ORE.copperDark);
    }
    kit.drum(f, [0, 0], [-1, 11.4], 2.8, 1, 8, ORE.brass);
    kit.slab(
      f,
      [-25, -16],
      [-4.5, 4.5],
      [-7, 2],
      ORE.iron,
      ORE.ironLight,
      true
    );
    // (la cabine de la grutière, sa poulie au bout)
    kit.slab(f, [3, 11], [-4, 4], [-8, 0.6], ORE.copperDark, ORE.copper, true);
    const pulley: Frame = (s, o, h) => f(ARM + s, o - 1, h - 1.4);
    ring(kit, pulley, [0, 0], [1, 3], [0, 2], ORE.brass, ORE.copperDark, 10);
  });
export const JIB = MAST + 0.4;
export const REACH = ARM;
/** Le creuset pendu : l'origine à son anse */
export const potModel = (full: boolean): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    cauldron(kit, f, [0, 0], -11, 6, ORE.iron, full);
    for (const s of [-1, 1]) {
      kit.bar(f(0, 0, 0), f(0, s * 6, -4), 0.35, ORE.brass);
    }
  });
/** Sa chaîne : 1 px de haut, étirée jusqu'à la flèche */
export const chainModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    kit.bar(f(0, 0, 0), f(0, 0, 1), 0.4, ORE.ironLight);
  });
/** Le filet de fonte qui tombe dans le moule, 1 px de haut */
export const streamModel = (): BufferGeometry =>
  model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    kit.b.prism(
      f(0, 0, 0),
      f(0, 0, 1),
      1.1,
      0.8,
      6,
      ORE.white,
      ORE.white,
      true
    );
  });

// ---- La roue à godets ----

/** Son tour (s) */
export const SPIN = 14;
export const WHEEL_AT = {
  spot: wheelToMap(0, 0),
  axis: SITES.wheel[2] + WHEEL.axis,
} as const;
const BUCKETS = 10;

/** Ce qui ne tourne pas : ses jambes sur la berge, la rigole, le chaudron */
export function wheelFrame(far: boolean): BufferGeometry {
  return model([SITES.wheel[0], SITES.wheel[1]], far, (kit) => {
    const [x, y, z] = SITES.wheel;
    const f = kit.frame(x, y, WHEEL.way, z);
    const { legs, axis, pot } = WHEEL;
    for (const s of [-1, 1]) {
      kit.bar(f(s * 14, legs, -4), f(0, legs, axis), 1.4, ORE.iron, 6);
      kit.bar(f(s * 11, legs + 14, -4), f(0, legs, axis), 1, ORE.copperDark, 6);
    }
    kit.b.prism(f(0, -4, axis), f(0, legs + 3, axis), 2, 2, 8, ORE.brass);
    // (la rigole, du haut de la roue au chaudron)
    const top = axis + 15;
    for (const s of [-1, 1]) {
      kit.quad(
        f(s * 1.9, 5, top),
        f(s * 1.9, pot, 17),
        f(s * 1.9, pot, 20),
        f(s * 1.9, 5, top + 3),
        ORE.copper
      );
    }
    kit.quad(
      f(-1.7, 5, top),
      f(1.7, 5, top),
      f(1.7, pot, 17),
      f(-1.7, pot, 17),
      ORE.hot,
      true
    );
    kit.bar(f(0, pot - 12, 22), f(0, pot - 12, -3), 1, ORE.iron, 6);
    cauldron(kit, f, [0, pot], 0, 9, ORE.copperDark, true);
  });
}
/** La roue, debout dans le plan de sa rivière : l'origine à son moyeu, u le long d'elle */
export const wheelModel = (far: boolean): BufferGeometry =>
  model([0, 0], far, (kit) => {
    const f = kit.frame(0, 0);
    const { r } = WHEEL;
    for (const v of [-4, 3]) {
      const g: Frame = (s, o, h) => f(s, v + o, h);
      ring(
        kit,
        g,
        [0, 0],
        [r - 7, r - 4],
        [0, 1],
        ORE.copper,
        ORE.copperDark,
        24
      );
      for (let k = 0; k < (far ? 4 : 8); k++) {
        const a = (k / (far ? 4 : 8)) * Math.PI * 2;
        kit.bar(
          f(0, v + 0.5, 0),
          f(Math.cos(a) * (r - 6), v + 0.5, Math.sin(a) * (r - 6)),
          0.8,
          ORE.wood
        );
      }
    }
    if (far) {
      return;
    }
    lathe(
      kit,
      (u, v, z) => f(u, z, v),
      [0, 0],
      [
        [4, -5],
        [4.4, 0],
        [4, 5],
      ],
      10,
      () => ORE.brass
    );
    for (let k = 0; k < BUCKETS; k++) {
      const a = (k / BUCKETS) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // (un godet : son fond vers l'extérieur, sa bouche dans le sens du tour)
      const g: Frame = (out, v, on) => f(c * out - s * on, v, s * out + c * on);
      kit.slab(g, [r - 8, r], [-4.6, 4.6], [-4, 2.4], ORE.iron, ORE.hot, true);
    }
  });
