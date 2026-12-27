import type { BufferGeometry } from "three";
import {
  GATE,
  PAVE,
  PENNANT,
  PITS,
  PODIUM,
  STAND,
  STANDS,
  type Spot,
  TOWER,
  pitAt,
} from "./riviera-layout";
import type { RivieraPlan } from "./riviera-plan";
import {
  CLOTHS,
  type Frame,
  INK,
  type Kit,
  TAU,
  chance,
  model,
  pennants,
  person,
  pickOf,
} from "./riviera-shapes";

/**
 * Ce qui fait du quai un circuit : les tribunes et leur public, l'arche de départ, la
 * tour de chronométrage, le podium, les stands du paddock, les fanions. Rien au-dessus de
 * la piste à moins de GATE.clear px.
 */

/** Un rang de gradins : sa profondeur, sa montée ; le premier rang */
const ROW = { deep: 7, rise: 4.6, first: 6, floor: 5 } as const;
const SEAT = 5.7;

/** Une tribune : u vers le sud, v vers la ville, z au-dessus du quai */
const standFrame =
  (kit: Kit, [y0, y1]: Spot): Frame =>
  (u, v, z) =>
    kit.at(STAND.x + v, (y0 + y1) / 2 + u, PAVE + z);

export const standsMiddle = (): Spot => [
  STAND.x + STAND.deep / 2,
  (STANDS[0][0] + STANDS.at(-1)[1]) / 2,
];

export function standsModel(far = false): BufferGeometry {
  return model(standsMiddle(), far, (kit) => {
    STANDS.forEach((ends, k) => stand(kit, ends, k));
  });
}

function stand(kit: Kit, ends: Spot, k: number) {
  const f = standFrame(kit, ends);
  const half = (ends[1] - ends[0]) / 2;
  const cloth = CLOTHS[[0, 1, 2][k]];
  const { deep, rows, roof } = STAND;
  const [front, back] = [roof - PAVE + 4, roof - PAVE - 4];
  // (le mur de devant, sa toile de couleur)
  kit.slab(f, [-half, half], [0, 2], [0, 7], INK.ivory);
  if (kit.far) {
    kit.quad(
      f(-half, 2, 6),
      f(half, 2, 6),
      f(half, deep, 28),
      f(-half, deep, 28),
      "#b98d7a"
    );
    for (let n = 0; n < 7; n++) {
      const u = -half + 8 + n * ((2 * half - 16) / 6);
      kit.quad(
        f(u - 5, 8, 14),
        f(u + 5, 8, 14),
        f(u + 5, 38, 32),
        f(u - 5, 38, 32),
        pickOf(CLOTHS, n)
      );
    }
  } else {
    for (let n = 0; n < 9; n++) {
      const step = (2 * half) / 9;
      kit.panel(
        f,
        [-half + n * step, -half + (n + 1) * step],
        -0.15,
        [1, 6],
        n % 2 ? INK.white : cloth
      );
    }
    for (let n = 0; n < rows; n++) {
      const v = ROW.first + n * ROW.deep;
      const z = ROW.floor + n * ROW.rise;
      kit.slab(
        f,
        [-half, half],
        [v - 1.6, deep - 2],
        [n ? z - ROW.rise : 0, z],
        INK.sand,
        INK.stone
      );
      // (le banc, coupé par deux escaliers)
      for (const [a, b] of [
        [-half + 3, -half / 3 - 2.5],
        [-half / 3 + 2.5, half / 3 - 2.5],
        [half / 3 + 2.5, half - 3],
      ]) {
        kit.slab(
          f,
          [a, b],
          [v + 2.6, v + 4.6],
          [z, z + 1.8],
          n % 2 ? INK.white : cloth
        );
      }
    }
  }
  kit.slab(f, [-half, half], [deep - 2, deep], [0, back], INK.cream);
  // (l'auvent rayé, son lambrequin, ses mâts)
  const stripes = kit.far ? 5 : 11;
  const step = (2 * half + 4) / stripes;
  for (let n = 0; n < stripes; n++) {
    const [a, b] = [-half - 2 + n * step, -half - 2 + (n + 1) * step];
    const tint = n % 2 ? INK.white : cloth;
    kit.quad(
      f(a, 0, front),
      f(b, 0, front),
      f(b, deep + 2, back),
      f(a, deep + 2, back),
      tint
    );
    if (!kit.far) {
      kit.quad(
        f(a, 0, front),
        f(b, 0, front),
        f(b, 0, front - 3),
        f(a, 0, front - 3),
        tint
      );
      kit.tri(
        f(a, 0, front - 3),
        f(b, 0, front - 3),
        f((a + b) / 2, 0, front - 5.4),
        tint
      );
    }
  }
  const masts = kit.far ? 2 : 5;
  for (let n = 0; n < masts; n++) {
    const u = -half + 1.5 + (n * (2 * half - 3)) / (masts - 1);
    kit.drum(f, [u, 1.4], [0, front], 0.7, 0.6, 6, INK.gold);
    if (kit.far) {
      continue;
    }
    kit.drum(
      f,
      [u, 1.4],
      [front, front + 11],
      0.4,
      0.25,
      4,
      INK.white,
      INK.gold
    );
    kit.tri(
      f(u, 1.4, front + 10.6),
      f(u, 1.4, front + 5.6),
      f(u + 7.5, 3, front + 8),
      pickOf(CLOTHS, k + n)
    );
    kit.bar(
      f(u, 1.4, front - 9),
      f(u, deep - 2, back - 0.6),
      0.35,
      INK.gold,
      3
    );
  }
}

/** Le public : la moitié des places paires (0) ou impaires (1), pour qu'il s'agite */
export function crowdModel(part: 0 | 1): BufferGeometry {
  return model(standsMiddle(), false, (kit) => {
    STANDS.forEach((ends, k) => {
      const f = standFrame(kit, ends);
      const half = (ends[1] - ends[0]) / 2;
      for (let n = 0; n < STAND.rows; n++) {
        const seats = Math.floor((2 * half - 8) / SEAT);
        for (let i = 0; i < seats; i++) {
          const u = -half + 5 + i * SEAT;
          const id = k * 1000 + n * 100 + i;
          const aisle = Math.abs(Math.abs(u) - half / 3) < 3.6;
          if (i % 2 !== part || aisle || chance(id, 4) < 0.14) {
            continue;
          }
          const v = ROW.first + n * ROW.deep + 2.2;
          const z = ROW.floor + n * ROW.rise + chance(id, 7) * 0.8;
          // (tournés vers la piste : leur devant vers -v)
          person(
            kit,
            (a, b, h) => f(u + b, v - a, z + h),
            id,
            chance(id, 6) > 0.6,
            0.92
          );
        }
      }
    });
  });
}

/** Un soleil d'or à douze rayons, dans le plan (u, z) d'un cadre */
export function sun(kit: Kit, f: Frame, [u, z]: Spot, v: number, r: number) {
  const at = (k: number, d: number) =>
    f(u + Math.cos((k / 12) * TAU) * d, v, z + Math.sin((k / 12) * TAU) * d);
  for (let k = 0; k < 12; k++) {
    kit.tri(at(k, r), at(k + 1, r), f(u, v, z), INK.gold, true);
    kit.tri(
      at(k + 0.15, r * 1.15),
      at(k + 0.85, r * 1.15),
      at(k + 0.5, r * (k % 2 ? 1.9 : 1.5)),
      "#f3c65a"
    );
  }
}

/** L'arche de départ : deux piles, sa poutre à damier, ses feux, son soleil */
export function startGate(kit: Kit, plan: RivieraPlan) {
  const { gate } = plan;
  // (u en travers de la piste, v vers l'avant)
  const g = kit.frame(gate.x, gate.y, gate.way);
  const f: Frame = (u, v, z) => g(v, u, z);
  const base = gate.z;
  const { off, half, clear, top } = GATE;
  const [low, high] = [base + clear + 6, base + top - 3];
  for (const s of [-1, 1]) {
    const c = s * off;
    kit.slab(
      f,
      [c - half, c + half],
      [-half, half],
      [PAVE, base + top],
      INK.cream
    );
    if (kit.far) {
      continue;
    }
    kit.slab(
      f,
      [c - half - 0.8, c + half + 0.8],
      [-half - 0.8, half + 0.8],
      [PAVE, PAVE + 7],
      INK.stone
    );
    for (let k = 0; k < 4; k++) {
      const z = PAVE + 14 + k * 12;
      kit.slab(
        f,
        [c - half - 0.3, c + half + 0.3],
        [-half - 0.3, half + 0.3],
        [z, z + 5],
        INK.red
      );
    }
    kit.slab(
      f,
      [c - half - 1, c + half + 1],
      [-half - 1, half + 1],
      [base + top, base + top + 2],
      INK.gold
    );
    kit.drum(
      f,
      [c, 0],
      [base + top + 2, base + top + 16],
      0.5,
      0.3,
      5,
      INK.white,
      INK.gold
    );
    kit.tri(
      f(c, 0, base + top + 15.6),
      f(c, 0, base + top + 9),
      f(c - s * 10, 1, base + top + 12.4),
      INK.red
    );
  }
  kit.slab(f, [-off, off], [-2.6, 2.6], [low, high], INK.navy, INK.gold, true);
  if (kit.far) {
    kit.panel(f, [-off, off], 3, [low + 4, high - 4], INK.white);
    kit.panel(f, [-off, off], -3, [low + 4, high - 4], INK.white);
    return;
  }
  const cols = 32;
  const size = ((off - half) * 2) / cols;
  for (const v of [-2.8, 2.8]) {
    for (let k = 0; k < cols; k++) {
      for (let n = 0; n < 3; n++) {
        const u = -off + half + k * size;
        const z = low + 1.6 + (n * (high - low - 3.2)) / 3;
        if (Math.abs(u + size / 2) < 13) {
          continue;
        }
        kit.panel(
          f,
          [u, u + size],
          v,
          [z, z + (high - low - 3.2) / 3],
          (k + n) % 2 ? INK.white : "#26303c"
        );
      }
    }
    // (le médaillon, au milieu)
    const s = Math.sign(v);
    const disc = (k: number, r: number) =>
      f(
        Math.cos((k / 16) * TAU) * r,
        v + s * 0.6,
        (low + high) / 2 + 5 + Math.sin((k / 16) * TAU) * r
      );
    for (let k = 0; k < 16; k++) {
      kit.tri(
        disc(k, 11.4),
        disc(k + 1, 11.4),
        f(0, v + s * 0.6, (low + high) / 2 + 5),
        INK.navy
      );
      kit.quad(
        disc(k, 11.4),
        disc(k + 1, 11.4),
        disc(k + 1, 12.8),
        disc(k, 12.8),
        INK.gold
      );
    }
    sun(kit, f, [0, (low + high) / 2 + 5], v + s * 1, 5);
  }
  for (let k = 0; k < 5; k++) {
    // (les feux, tournés vers la grille : elle attend derrière la ligne)
    const u = (k - 2) * 7;
    kit.slab(
      f,
      [u - 2.6, u + 2.6],
      [-1.6, 1.6],
      [base + clear, low],
      "#26303c",
      "#26303c",
      true
    );
    const lens = (n: number) =>
      f(
        u + Math.cos((n / 8) * TAU) * 1.9,
        -1.9,
        base + clear + 3 + Math.sin((n / 8) * TAU) * 1.9
      );
    for (let n = 0; n < 8; n++) {
      kit.tri(
        lens(n),
        lens(n + 1),
        f(u, -1.9, base + clear + 3),
        k < 4 ? "#ff4a3a" : "#5ee07a",
        true
      );
    }
  }
  for (let k = 0; k <= 20; k++) {
    kit.bulb(f(-off + 4 + (k * (2 * off - 8)) / 20, 0, high + 1.2), 0.7);
  }
}

/** La tour de chronométrage : son horloge, son tableau, sa vigie vitrée */
export function timingTower(kit: Kit) {
  const { x, y, half, tall } = TOWER;
  const f = kit.frame(x, y, 0, PAVE);
  const top = tall - 20;
  kit.slab(
    f,
    [-half + 1, half - 1],
    [-half + 1, half - 1],
    [0, top],
    INK.cream
  );
  kit.slab(
    f,
    [-half - 1.5, half + 1.5],
    [-half - 1.5, half + 1.5],
    [top, top + 2],
    INK.navy,
    INK.navy,
    true
  );
  kit.window(6, () =>
    kit.slab(f, [-half, half], [-half, half], [top + 2, top + 11], INK.glass)
  );
  kit.slab(
    f,
    [-half - 2, half + 2],
    [-half - 2, half + 2],
    [top + 11, top + 13],
    INK.red,
    INK.ivory,
    true
  );
  if (kit.far) {
    return;
  }
  kit.slab(f, [-half, half], [-half, half], [0, 4], INK.stone);
  for (const [u, v] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    kit.slab(
      f,
      [u * half - 0.6, u * half + 0.6],
      [v * half - 0.6, v * half + 0.6],
      [top + 2, top + 11],
      INK.ivory
    );
  }
  // (vers la piste : le classement, des bandes de couleur ; au-dessus, l'horloge)
  const east: Frame = (a, b, z) => f(b, a, z);
  kit.slab(east, [-5.4, 5.4], [half - 1, half - 0.2], [8, 36], "#26303c");
  for (let k = 0; k < 8; k++) {
    const z = 32.4 - k * 3.3;
    kit.panel(east, [-4.6, -2.6], half, [z, z + 2.2], pickOf(CLOTHS, k), true);
    kit.panel(
      east,
      [-1.8, 4.4 - chance(k, 3) * 3],
      half,
      [z, z + 2.2],
      INK.warm,
      true
    );
  }
  for (const s of [-1, 1]) {
    const g: Frame = s > 0 ? east : (a, b, z) => f(-b, a, z);
    const dial = (n: number, r: number) =>
      g(
        Math.cos((n / 12) * TAU) * r,
        half - 0.2,
        44.5 + Math.sin((n / 12) * TAU) * r
      );
    for (let n = 0; n < 12; n++) {
      kit.tri(
        dial(n, 5.6),
        dial(n + 1, 5.6),
        g(0, half - 0.2, 44.5),
        INK.white
      );
      kit.quad(
        dial(n, 5.6),
        dial(n + 1, 5.6),
        dial(n + 1, 6.6),
        dial(n, 6.6),
        INK.gold
      );
    }
    kit.panel(g, [-0.4, 0.4], half + 0.1, [44.2, 48.6], INK.navy);
    kit.panel(g, [-0.2, 3.2], half + 0.1, [44.1, 45], INK.navy);
  }
  kit.drum(f, [0, 0], [top + 13, tall + 6], 0.5, 0.25, 5, INK.steel, INK.red);
  kit.bar(f(-3, 0, tall), f(3, 0, tall), 0.2, INK.steel, 3);
  kit.bulb(f(0, 0, tall + 6.6), 0.7, "#ff4a3a");
}

/** Le podium, face aux tribunes ; au milieu, un voilier d'or sur sa vague */
export function podium(kit: Kit) {
  const { x, y, u, v } = PODIUM;
  // (a vers la piste, b vers le sud)
  const f = kit.frame(x, y, 0, PAVE);
  kit.slab(f, [-v, v], [-u, u], [0, 1.6], INK.navy, INK.red);
  for (const [b, tall, color] of [
    [0, 9, INK.gold],
    [-15, 6.4, INK.steel],
    [15, 4.6, "#c98a5a"],
  ] as const) {
    kit.slab(f, [-3, 7], [b - 7, b + 7], [1.6, tall], INK.ivory, INK.white);
    kit.panel(
      (s, o, z) => f(o, s, z),
      [b - 4.4, b + 4.4],
      7.2,
      [2.6, tall - 1],
      color
    );
  }
  const side: Frame = (s, o, z) => f(o, s, z);
  const strips = kit.far ? 1 : 10;
  for (let k = 0; k < strips; k++) {
    const [p, q] = [k, k + 1].map((n) => -u + 1 + (n * (2 * u - 2)) / strips);
    kit.slab(
      side,
      [p, q],
      [-v, -v + 1.2],
      [1.6, 25],
      k % 2 ? INK.white : CLOTHS[0]
    );
  }
  kit.slab(side, [-u, u], [-v - 0.4, -v + 2], [25, 27], INK.gold);
  if (kit.far) {
    return;
  }
  const [cx, z] = [2, 9];
  kit.drum(f, [cx, 0], [z, z + 1.6], 2.6, 2.2, 8, INK.navy);
  for (let k = 0; k < 5; k++) {
    const a = -3.4 + k * 1.7;
    kit.b.prism(
      f(cx - 1, a, z + 1.4),
      f(cx + 1, a, z + 1.4 + (k % 2)),
      1,
      0.9,
      5,
      "#3b9fc0"
    );
  }
  kit.b.prism(f(cx, -3.4, z + 4.2), f(cx, 3.4, z + 3.6), 0.4, 1.3, 5, INK.gold);
  kit.tri(
    f(cx, 0.4, z + 4),
    f(cx, 0.4, z + 12.5),
    f(cx, -3.6, z + 4.6),
    "#f6cf6a",
    true
  );
  kit.tri(
    f(cx, 1, z + 4),
    f(cx, 0.8, z + 11),
    f(cx, 3.6, z + 4.4),
    INK.gold,
    true
  );
  for (const s of [-1, 1]) {
    kit.b.blob(f(8, s * 22, 3.6), 2.6, 2.8, INK.leaf, 0.2);
    kit.b.blob(f(8, s * 19, 3), 1.8, 1.8, "#ffd84f", 0.2);
  }
}

/** Un stand du paddock : son garage ouvert, son auvent, un kart à l'atelier */
export function pitStall(kit: Kit, k: number) {
  const { x, y } = pitAt(k);
  // (a vers les tribunes, b en travers)
  const g = kit.frame(x, y, Math.PI, PAVE);
  const f: Frame = g;
  const half = PITS.deep / 2;
  const cloth = pickOf(CLOTHS, k);
  const front: Frame = (s, o, z) => f(o, s, z);
  kit.slab(f, [-half, -half + 1.4], [-20, 20], [-2, 21], INK.cream);
  for (const s of [-1, 1]) {
    kit.slab(
      f,
      [-half, half],
      [s * 19.3 - 0.7, s * 19.3 + 0.7],
      [-2, 21],
      INK.cream
    );
  }
  kit.slab(
    f,
    [-half - 0.6, half + 0.6],
    [-20.4, 20.4],
    [21, 25],
    cloth,
    INK.ivory,
    true
  );
  if (kit.far) {
    return;
  }
  kit.panel(front, [-18.6, 18.6], -half + 1.6, [0, 21], "#8a93a0");
  kit.panel(front, [-18.6, 18.6], half + 0.8, [22, 24], INK.white);
  for (let n = 0; n < 6; n++) {
    const b = -18 + n * 6;
    kit.quad(
      front(b, half, 21),
      front(b + 6, half, 21),
      front(b + 6, half + 8, 17.4),
      front(b, half + 8, 17.4),
      n % 2 ? INK.white : cloth
    );
  }
  // (des pneus en pile, une armoire à outils, un kart sur ses chandelles)
  for (const [a, b, count] of [
    [-6, -14, 4],
    [-1, -14.6, 2],
    [-6.4, 14, 3],
  ]) {
    for (let n = 0; n < count; n++) {
      kit.drum(
        f,
        [a, b],
        [n * 2.2, n * 2.2 + 2],
        2.6,
        2.6,
        8,
        "#2c2f36",
        "#565b66"
      );
    }
  }
  kit.slab(f, [-10, -6.4], [4, 10], [0, 9], INK.red, INK.steel);
  kit.slab(f, [-10, -6.3], [4.4, 9.6], [3, 3.6], INK.steel);
  const kart: Frame = (a, b, z) => f(a + 1, b - 2, z + 2);
  kit.slab(
    kart,
    [-5.6, 5],
    [-2.2, 2.2],
    [0.6, 2.4],
    pickOf(CLOTHS, k + 2),
    pickOf(CLOTHS, k + 2),
    true
  );
  kit.slab(kart, [3, 6.4], [-1.4, 1.4], [0.8, 3], INK.white);
  kit.slab(kart, [-5, -3.4], [-1.8, 1.8], [2.4, 6], "#2c2f36");
  for (const [a, b] of [
    [-4, -3.2],
    [-4, 3.2],
    [3.6, -3],
    [3.6, 3],
  ]) {
    kit.b.prism(
      kart(a, b - 0.9, 0.6),
      kart(a, b + 0.9, 0.6),
      1.7,
      1.7,
      8,
      "#2c2f36",
      INK.steel,
      true
    );
  }
  person(kit, (a, b, z) => f(5 - a, 9 + b, z), 300 + k);
}

/** Deux mâts et leur guirlande de fanions, haut au-dessus de la piste */
export function streamers(kit: Kit, feet: readonly [Spot, Spot], k: number) {
  const [p, q] = feet.map(([x, y]) => kit.at(x, y, PAVE + PENNANT.tall - 2));
  for (const [x, y] of feet) {
    const f = kit.frame(x, y, 0, PAVE);
    kit.drum(
      f,
      [0, 0],
      [0, PENNANT.tall],
      kit.far ? 0.9 : 0.7,
      0.5,
      kit.far ? 3 : 6,
      INK.white,
      INK.gold
    );
    if (!kit.far) {
      kit.drum(f, [0, 0], [0, 4], 1.6, 1.2, 6, INK.gold);
      for (let n = 1; n < 5; n++) {
        kit.drum(
          f,
          [0, 0],
          [n * 12, n * 12 + 4],
          0.85,
          0.85,
          6,
          pickOf(CLOTHS, k)
        );
      }
      kit.b.blob(f(0, 0, PENNANT.tall + 1), 1.4, 1.4, INK.gold, 0.02);
    }
  }
  pennants(kit, p, q, PENNANT.sag, 17, 4.6);
}
