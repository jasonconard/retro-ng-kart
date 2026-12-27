import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  BOATS,
  type BoatKind,
  MOORED,
  SEA,
  type Spot,
  YACHT,
} from "./riviera-layout";
import { INK, Kit, model, person, type Frame } from "./riviera-shapes";

/**
 * Les bateaux du port. Repère : l'étrave vers +x, z = 0 à la flottaison. Un modèle par
 * sorte (posé autant de fois qu'il faut), et un seul amas pour tous, vus de loin.
 */

/** Une coque : des tranches de la poupe (t = 0) à l'étrave (1) */
function hull(
  kit: Kit,
  f: Frame,
  long: number,
  beam: number,
  [low, high]: Spot,
  paint: { side: string; line: string; keel: string; deck: string },
  stern = 0.78
) {
  const cuts = kit.far ? 3 : 9;
  const shape = (k: number) => {
    const t = k / cuts;
    const wide =
      t < 0.45
        ? stern + (1 - stern) * Math.sin((t / 0.45) * (Math.PI / 2))
        : Math.cos(((t - 0.45) / 0.55) * (Math.PI / 2)) ** 0.62;
    const w = (beam / 2) * Math.max(0.015, wide);
    const z = low + (high - low) * t * t;
    // (l'étrave s'élance : la flottaison finit avant le pont)
    const u = (t - 0.5) * long;
    const wet = u - long * 0.1 * t * t;
    return { u, wet, w, z };
  };
  for (let k = 0; k < cuts; k++) {
    const [a, b] = [shape(k), shape(k + 1)];
    for (const s of [-1, 1]) {
      const water = (c: typeof a) => f(c.wet, s * c.w * 0.82, -0.2);
      const band = (c: typeof a) =>
        f(c.wet + (c.u - c.wet) * 0.3, s * c.w * 0.88, c.z * 0.32);
      const rail = (c: typeof a) => f(c.u, s * c.w, c.z);
      kit.quad(
        f(a.wet, 0, -2.5),
        f(b.wet, 0, -2.5),
        water(b),
        water(a),
        paint.keel
      );
      if (kit.far) {
        kit.quad(water(a), water(b), rail(b), rail(a), paint.side);
      } else {
        kit.quad(water(a), water(b), band(b), band(a), paint.line);
        kit.quad(band(a), band(b), rail(b), rail(a), paint.side);
      }
    }
    kit.quad(
      f(a.u, -a.w, a.z - 0.3),
      f(b.u, -b.w, b.z - 0.3),
      f(b.u, b.w, b.z - 0.3),
      f(a.u, a.w, a.z - 0.3),
      paint.deck
    );
  }
  const back = shape(0);
  kit.quad(
    f(back.wet, -back.w * 0.82, -0.5),
    f(back.wet, back.w * 0.82, -0.5),
    f(back.u, back.w, back.z),
    f(back.u, -back.w, back.z),
    paint.side
  );
}

/** Une cabine aux flancs rentrés, sa bande de vitres, son toit */
function cabin(
  kit: Kit,
  f: Frame,
  [u0, u1]: Spot,
  half: number,
  [z0, z1]: Spot,
  rake: number,
  color: string,
  glass: string,
  id = -1
) {
  const ring = (t: number, grow = 0): Vec[] => {
    const z = z0 + (z1 - z0) * t;
    const w = half * (1 - 0.14 * t) + grow;
    const [a, b] = [u0 + rake * 0.35 * t - grow, u1 - rake * t + grow];
    return [
      f(a, -w, z),
      f(b - half * 0.35, -w, z),
      f(b, -w * 0.45, z),
      f(b, w * 0.45, z),
      f(b - half * 0.35, w, z),
      f(a, w, z),
    ];
  };
  const wrap = (t0: number, t1: number, tint: string, grow = 0) => {
    const [p, q] = [ring(t0, grow), ring(t1, grow)];
    p.forEach((_, k) => {
      const n = (k + 1) % p.length;
      kit.quad(p[k], p[n], q[n], q[k], tint);
    });
  };
  wrap(0, 1, color);
  if (id >= 0) {
    kit.window(id, () => wrap(0.38, 0.82, glass, 0.18));
  } else {
    wrap(0.38, 0.82, glass, 0.18);
  }
  const top = ring(1, 0.5);
  for (let k = 1; k + 1 < top.length; k++) {
    kit.tri(top[0], top[k], top[k + 1], color);
  }
}

const HULLS = {
  white: { side: INK.white, line: INK.navy, keel: "#b5473c", deck: INK.teak },
  navy: { side: INK.navy, line: INK.gold, keel: "#b5473c", deck: INK.teak },
  mint: { side: "#8fd0c4", line: INK.white, keel: "#3b5d6e", deck: INK.teak },
  wood: { side: "#a5602f", line: INK.white, keel: "#7c2f28", deck: "#d8a868" },
} as const;

/** Un voilier : ses mâts, ses voiles ferlées sous leur housse, ses haubans */
function sailer(kit: Kit, f: Frame, kind: "voilier" | "sloop") {
  const { long, beam, tall } = BOATS[kind];
  const big = kind === "voilier";
  hull(kit, f, long, beam, [3.4, 5], big ? HULLS.white : HULLS.navy, 0.62);
  const mast = long * 0.08;
  const top = tall - 1;
  const cover = big ? "#2f6fae" : INK.red;
  if (kit.far) {
    kit.bar(f(mast, 0, 3), f(mast, 0, top), 0.7, INK.ivory, 3);
    kit.bar(f(mast, 0, 10), f(-long * 0.36, 0, 9), 1.2, cover, 3);
    return;
  }
  cabin(
    kit,
    f,
    [-long * 0.14, long * 0.22],
    beam * 0.27,
    [3.2, 6.4],
    3,
    INK.white,
    INK.glassDark,
    2
  );
  // (le cockpit creux, la barre)
  kit.slab(
    f,
    [-long * 0.4, -long * 0.17],
    [-beam * 0.22, beam * 0.22],
    [3, 3.7],
    INK.woodDark
  );
  kit.drum(f, [-long * 0.33, 0], [3.7, 6.6], 0.3, 0.3, 4, INK.steel);
  kit.panel(
    f,
    [-long * 0.33 - 0.2, -long * 0.33 + 0.2],
    0,
    [5.2, 8],
    INK.steel
  );
  kit.drum(f, [mast, 0], [3, top], 0.55, 0.32, 6, INK.ivory);
  // (la bôme, la voile ferlée, le foc roulé)
  kit.b.prism(
    f(mast, 0, 9.4),
    f(-long * 0.38, 0, 8.8),
    0.35,
    0.3,
    4,
    INK.steel
  );
  kit.b.prism(
    f(mast - 0.6, 0, 10.8),
    f(-long * 0.37, 0, 9.6),
    1.5,
    0.7,
    6,
    cover
  );
  kit.b.prism(
    f(long * 0.46, 0, 6),
    f(mast + 1, 0, top * 0.9),
    0.55,
    0.2,
    5,
    INK.white
  );
  const wire = (p: Vec, q: Vec) => kit.bar(p, q, 0.09, "#8d9aa3", 3);
  wire(f(-long * 0.49, 0, 3.6), f(mast, 0, top));
  const spread = top * 0.55;
  for (const s of [-1, 1]) {
    kit.bar(
      f(mast, 0, spread),
      f(mast, s * beam * 0.26, spread + 0.4),
      0.16,
      INK.steel,
      3
    );
    wire(
      f(mast - 1, s * beam * 0.48, 4),
      f(mast, s * beam * 0.26, spread + 0.4)
    );
    wire(f(mast, s * beam * 0.26, spread + 0.4), f(mast, 0, top));
    for (let k = 0; k < 6; k++) {
      // (les pare-battages, contre le ponton)
      if (k % 2) {
        kit.b.prism(
          f(-long * 0.3 + k * 4.5, s * beam * 0.5, 0.8),
          f(-long * 0.3 + k * 4.5, s * beam * 0.5, 3),
          0.6,
          0.6,
          5,
          INK.white
        );
      }
    }
  }
  kit.bulb(f(mast, 0, top + 0.6), 0.5);
  kit.tri(
    f(mast, 0, top - 1.5),
    f(mast, 0, top - 4.5),
    f(mast - 5, 0.4, top - 3),
    big ? INK.red : INK.gold
  );
}

/** Une vedette : deux étages de vitres, une plage de bain, des banquettes */
function cruiser(kit: Kit, f: Frame) {
  const { long, beam } = BOATS.vedette;
  hull(kit, f, long, beam, [4.6, 7.4], HULLS.white, 0.9);
  cabin(kit, f, [-9, 11], beam * 0.36, [5, 10], 6, INK.white, INK.glassDark, 5);
  if (kit.far) {
    return;
  }
  cabin(kit, f, [-9, 3], beam * 0.29, [10, 13.4], 4, INK.white, INK.glassDark);
  kit.slab(
    f,
    [-long * 0.5 - 4, -long * 0.5 + 0.5],
    [-beam * 0.38, beam * 0.38],
    [0.6, 1.4],
    INK.teak
  );
  kit.slab(f, [-20, -15], [-beam * 0.34, beam * 0.34], [4.6, 6.4], "#f3c7a6");
  kit.slab(
    f,
    [-20.6, -19.6],
    [-beam * 0.34, beam * 0.34],
    [6.4, 8.4],
    INK.white
  );
  // (l'arceau, l'antenne, le bain de soleil de la plage avant)
  for (const s of [-1, 1]) {
    kit.bar(
      f(-7, s * beam * 0.26, 13),
      f(-9.4, s * beam * 0.22, 17),
      0.45,
      INK.white
    );
    railing(kit, f, s, [2, long * 0.44], beam, 6.2);
  }
  kit.bar(f(-9.4, -beam * 0.22, 17), f(-9.4, beam * 0.22, 17), 0.6, INK.white);
  kit.bar(f(-9.4, 1.4, 17), f(-11.4, 1.4, 19.8), 0.14, INK.steel, 3);
  kit.slab(f, [11, 17], [-2.6, 2.6], [6, 7.6], "#f3c7a6", INK.ivory);
  kit.bulb(f(-9.4, 0, 18), 0.5);
}

/** Une filière sur chandeliers, du milieu vers l'étrave */
function railing(
  kit: Kit,
  f: Frame,
  s: number,
  [u0, u1]: Spot,
  beam: number,
  z: number
) {
  const parts = 5;
  const at = (k: number, h: number) => {
    const t = k / parts;
    const u = u0 + (u1 - u0) * t;
    return f(u, s * (beam / 2) * (0.92 - 0.78 * t ** 2.2), z + t * t * 1.6 + h);
  };
  for (let k = 0; k < parts; k++) {
    kit.bar(at(k, 2.6), at(k + 1, 2.6), 0.16, INK.steel, 3);
    kit.bar(at(k, 0), at(k, 2.6), 0.14, INK.steel, 3);
  }
}

/** Un canot d'acajou : son pare-brise, ses sièges crème */
function runabout(kit: Kit, f: Frame) {
  const { long, beam } = BOATS.canot;
  hull(kit, f, long, beam, [2.8, 4], HULLS.wood, 0.86);
  if (kit.far) {
    return;
  }
  kit.slab(f, [-8, 1.5], [-beam * 0.36, beam * 0.36], [2.6, 3.2], INK.woodDark);
  for (const u of [-6.6, -1.6]) {
    kit.slab(
      f,
      [u - 1, u + 1],
      [-beam * 0.32, beam * 0.32],
      [3, 4.4],
      INK.cream
    );
    kit.slab(
      f,
      [u - 1.6, u - 1],
      [-beam * 0.32, beam * 0.32],
      [3, 6],
      INK.cream
    );
  }
  kit.quad(
    f(2, -beam * 0.36, 3.6),
    f(2, beam * 0.36, 3.6),
    f(0.8, beam * 0.3, 6.4),
    f(0.8, -beam * 0.3, 6.4),
    "#a9d6e4"
  );
  kit.slab(f, [5, 5.6], [-beam * 0.34, beam * 0.34], [3.4, 3.9], INK.gold);
  kit.bar(f(10, 0, 3.8), f(10, 0, 6), 0.16, INK.gold, 3);
}

const draw: Readonly<Record<BoatKind, (kit: Kit, f: Frame) => void>> = {
  voilier: (kit, f) => sailer(kit, f, "voilier"),
  sloop: (kit, f) => sailer(kit, f, "sloop"),
  vedette: cruiser,
  canot: runabout,
};

/** Un bateau seul, à l'origine */
export const boatModel = (kind: BoatKind): BufferGeometry =>
  model([0, 0], false, (kit) => draw[kind](kit, kit.frame(0, 0)));

/** Tous les bateaux amarrés, vus de loin */
export const farBoats = ([ox, oy]: Spot): BufferGeometry =>
  model([ox, oy], true, (kit) => {
    for (const { kind, x, y, way } of MOORED) {
      draw[kind](kit, kit.frame(x, y, way, SEA));
    }
  });

/** Un grand yacht blanc : trois ponts bas et longs, tout sous YACHT_TOP */
export function yachtModel(far = false): BufferGeometry {
  return model([0, 0], far, (kit) => {
    const f = kit.frame(0, 0);
    const { long, beam } = YACHT;
    hull(
      kit,
      f,
      long,
      beam,
      [5.4, 8.6],
      { side: INK.white, line: INK.navy, keel: INK.navy, deck: INK.teak },
      0.86
    );
    cabin(
      kit,
      f,
      [-30, 20],
      beam * 0.38,
      [5.4, 11],
      9,
      INK.white,
      INK.glassDark,
      1
    );
    cabin(
      kit,
      f,
      [-22, 10],
      beam * 0.31,
      [11, 15.6],
      8,
      INK.white,
      INK.glassDark,
      6
    );
    if (far) {
      return;
    }
    cabin(
      kit,
      f,
      [-14, -1],
      beam * 0.22,
      [15.6, 18.6],
      4,
      INK.white,
      INK.glassDark
    );
    // (les ponts dépassent derrière les cabines, sur leurs montants)
    kit.slab(
      f,
      [-38, -28],
      [-beam * 0.38, beam * 0.38],
      [10.6, 11.2],
      INK.white,
      INK.teak,
      true
    );
    kit.slab(
      f,
      [-29, -20],
      [-beam * 0.31, beam * 0.31],
      [15.2, 15.8],
      INK.white,
      INK.teak,
      true
    );
    for (const s of [-1, 1]) {
      kit.bar(
        f(-37.4, s * beam * 0.35, 5.4),
        f(-37.4, s * beam * 0.35, 10.8),
        0.4,
        INK.steel
      );
      railing(kit, f, s, [16, long * 0.45], beam, 7);
      for (let k = 0; k < 6; k++) {
        // (les hublots de la coque)
        const u = -24 + k * 8;
        kit.window(9 + k, () =>
          kit.panel(
            f,
            [u - 1.2, u + 1.2],
            s * (beam * 0.485),
            [3, 4.4],
            INK.glassDark
          )
        );
      }
    }
    // (la plage arrière : un bassin, des transats ; la piste ronde de l'avant)
    kit.slab(
      f,
      [-long * 0.5 - 4, -long * 0.5 + 1],
      [-beam * 0.4, beam * 0.4],
      [0.8, 1.6],
      INK.teak
    );
    kit.slab(f, [-44, -39.5], [-5, 5], [5, 5.9], INK.white, "#6fd0e0");
    for (const v of [-6, -2, 2, 6]) {
      kit.slab(f, [-36, -32], [v - 1, v + 1], [11.2, 12], INK.navy, INK.ivory);
    }
    kit.drum(f, [29, 0], [7, 7.7], 5, 5, 12, INK.navy, INK.sand);
    // (l'arceau du radar, sous le vol des karts)
    for (const s of [-1, 1]) {
      kit.bar(f(-13, s * 3, 18), f(-15, s * 2.4, 20.6), 0.4, INK.white);
    }
    kit.bar(f(-15, -2.6, 20.6), f(-15, 2.6, 20.6), 0.5, INK.white);
    kit.drum(f, [-7, 0], [18.6, 20.6], 1.4, 0.7, 8, INK.white);
    kit.bulb(f(-15, 0, 21.4), 0.5);
    kit.tri(
      f(-long * 0.5, 0, 5.6),
      f(-long * 0.5, 0, 9.6),
      f(-long * 0.5 - 6, 0.5, 8.4),
      INK.gold
    );
    for (const [k, [u, v]] of (
      [
        [-41, 7],
        [24, 3],
        [-25, -3],
      ] as const
    ).entries()) {
      person(
        kit,
        kit.frame(u, -v, 0, k === 2 ? 15.8 : 5.4 + k * 1.8),
        90 + k,
        k < 2,
        0.72
      );
    }
  });
}
