import type { BufferGeometry } from "three";
import { PALACE, PALACE_FOUNTAIN, type Spot } from "./riviera-layout";
import { fountain } from "./riviera-quay";
import {
  CLOTHS,
  FLOWERS,
  type Frame,
  INK,
  type Kit,
  TAU,
  awning,
  chance,
  dome,
  model,
  palm,
  parasolTable,
  person,
  pickOf,
} from "./riviera-shapes";

/**
 * Le palace, entre la montée et la corniche : façades crème à moulures dorées, balcons,
 * stores rayés, toit d'ardoise, une coupole au milieu, une rotonde à l'est et, devant
 * l'épingle, sa terrasse à balustrade. Origine : le milieu de son corps ; hauteurs
 * au-dessus de la mer.
 */

const { x, y, ground, noble, storey, eave, u: ENDS, v: HALF } = PALACE;
const { rotunda, terrace, stoop, root } = PALACE;
/** Le bord du toit, le haut de l'ardoise, sa pente rentrée */
const ROOF = { top: eave + 20, inset: 9 } as const;
/** L'avant-corps du milieu */
const HEART: Spot = [-41, 1];
const PROUD = 4;

/** Une fenêtre à petit fronton, son balcon, son store */
function bay(
  kit: Kit,
  f: Frame,
  u: number,
  v: number,
  z: number,
  id: number,
  look: { balcony?: boolean; blind?: string; wide?: number; tall?: number }
) {
  const half = (look.wide ?? 6.4) / 2;
  const tall = look.tall ?? 11;
  const base = z + 1.4;
  if (kit.far) {
    kit.window(id, () =>
      kit.panel(
        f,
        [u - half, u + half],
        v + 0.5,
        [base, base + tall],
        INK.glass
      )
    );
    return;
  }
  // (l'encadrement en relief, la vitre dedans, ses croisillons)
  kit.slab(
    f,
    [u - half - 1.1, u + half + 1.1],
    [v, v + 0.5],
    [base - 0.8, base + tall + 1.1],
    INK.ivory
  );
  kit.window(id, () =>
    kit.panel(f, [u - half, u + half], v + 0.62, [base, base + tall], INK.glass)
  );
  kit.panel(f, [u - 0.3, u + 0.3], v + 0.78, [base, base + tall], INK.ivory);
  kit.panel(
    f,
    [u - half, u + half],
    v + 0.78,
    [base + tall * 0.68, base + tall * 0.68 + 0.6],
    INK.ivory
  );
  kit.tri(
    f(u - half - 1.6, v + 0.9, base + tall + 1),
    f(u + half + 1.6, v + 0.9, base + tall + 1),
    f(u, v + 0.9, base + tall + 3),
    INK.gold
  );
  if (look.balcony) {
    const out = v + 4;
    kit.slab(
      f,
      [u - half - 2, u + half + 2],
      [v, out],
      [z - 0.6, z + 0.5],
      INK.ivory,
      INK.sand,
      true
    );
    // (le garde-corps ventru : ses barreaux, sa main courante dorée)
    for (let k = 0; k <= 5; k++) {
      const at = u - half - 1.7 + (k / 5) * (2 * half + 3.4);
      kit.panel(
        f,
        [at - 0.28, at + 0.28],
        out - 0.3,
        [z + 0.5, z + 4.2],
        INK.iron
      );
    }
    kit.slab(
      f,
      [u - half - 2, u + half + 2],
      [out - 0.6, out],
      [z + 4.1, z + 4.8],
      INK.gold
    );
    for (const side of [-1, 1]) {
      const at = u + side * (half + 1.8);
      kit.quad(
        f(at, v, z + 4.4),
        f(at, out, z + 4.4),
        f(at, out, z + 2.2),
        f(at, v, z + 2.2),
        INK.iron
      );
    }
    if (chance(id, u) > 0.45) {
      kit.b.blob(
        f(u, out + 0.1, z + 4.6),
        2.2,
        1.1,
        pickOf(FLOWERS, id + u),
        0.3
      );
    }
  }
  if (look.blind) {
    awning(
      kit,
      f,
      [u - half - 1, u + half + 1],
      [v + 0.7, base + tall + 0.4],
      [v + 4.6, base + tall - 4],
      5,
      look.blind
    );
  }
}

/** Une arcade du rez-de-chaussée : sa porte vitrée ronde, son store long */
function arcade(kit: Kit, f: Frame, u: number, v: number, id: number) {
  const [z, r, spring] = [ground, 3.9, ground + 10];
  if (kit.far) {
    kit.window(id, () =>
      kit.panel(f, [u - r, u + r], v + 0.4, [z, spring + 3], INK.glassDark)
    );
    return;
  }
  const arc = (k: number, grow: number, out: number) => {
    const a = (k / 6) * Math.PI;
    return f(
      u - Math.cos(a) * (r + grow),
      v + out,
      spring + Math.sin(a) * (r + grow)
    );
  };
  kit.window(id, () => {
    kit.panel(f, [u - r, u + r], v + 0.35, [z, spring], INK.glassDark);
    for (let k = 0; k < 6; k++) {
      kit.tri(
        arc(k, 0, 0.35),
        arc(k + 1, 0, 0.35),
        f(u, v + 0.35, spring),
        INK.glassDark
      );
    }
  });
  for (let k = 0; k < 6; k++) {
    kit.quad(
      arc(k, 0, 0.7),
      arc(k + 1, 0, 0.7),
      arc(k + 1, 1.3, 0.7),
      arc(k, 1.3, 0.7),
      k === 2 || k === 3 ? INK.gold : INK.ivory
    );
  }
  for (const side of [-1, 1]) {
    kit.panel(
      f,
      [u + side * r, u + side * (r + 1.3)],
      v + 0.7,
      [z, spring],
      INK.ivory
    );
  }
  kit.panel(f, [u - 0.3, u + 0.3], v + 0.6, [z, spring + r], INK.ivory);
}

/** Une façade entière, de u0 à u1, à `v` du milieu ; `bays` : ses travées */
function facade(
  kit: Kit,
  f: Frame,
  [u0, u1]: Spot,
  v: number,
  count: number,
  seed: number,
  skip: (u: number) => boolean = () => false
) {
  const step = (u1 - u0) / count;
  for (let k = 0; k < count; k++) {
    const u = u0 + (k + 0.5) * step;
    if (!skip(u)) {
      arcade(kit, f, u, v, seed + k * 3);
    }
    for (let n = 0; n < 3; n++) {
      if (kit.far && k % 2) {
        continue;
      }
      bay(kit, f, u, v, noble + n * storey, seed + k * 5 + n * 7, {
        balcony: n < 2,
        blind: n === 0 ? CLOTHS[0] : undefined,
        tall: n === 2 ? 9.6 : 11,
        wide: kit.far ? 8 : undefined,
      });
    }
    if (!kit.far && k > 0) {
      // (un pilastre entre deux travées, son chapiteau doré)
      const at = u0 + k * step;
      kit.slab(
        f,
        [at - 0.9, at + 0.9],
        [v, v + 0.8],
        [noble + 1, eave - 3],
        INK.ivory
      );
      kit.slab(
        f,
        [at - 1.4, at + 1.4],
        [v, v + 1.2],
        [eave - 5, eave - 3],
        INK.gold
      );
    }
  }
}

/** Le tour de la rotonde et du corps, vu de dessus : un bandeau en saillie */
function belt(kit: Kit, f: Frame, out: number, [z0, z1]: Spot, color: string) {
  const v = HALF + out;
  kit.slab(f, [ENDS[0] - out, ENDS[1]], [-v, v], [z0, z1], color, color, true);
  drumAt(kit, f, rotunda.r + out, [z0, z1], color);
  kit.slab(
    f,
    [HEART[0] - out, HEART[1] + out],
    [-v - PROUD, v + PROUD],
    [z0, z1],
    color,
    color,
    true
  );
}

const ROUND = 18;
function drumAt(kit: Kit, f: Frame, r: number, [z0, z1]: Spot, color: string) {
  const sides = kit.far ? 10 : ROUND;
  kit.drum(f, [rotunda.u, 0], [z0, z1], r, r, sides, color);
}

/** Une tourelle d'angle à dôme d'ardoise */
function turret(kit: Kit, f: Frame, [u, v]: Spot, seed: number) {
  const sides = kit.far ? 6 : 8;
  kit.drum(f, [u, v], [ground, eave + 6], 9.5, 9.5, sides, INK.cream);
  if (!kit.far) {
    kit.drum(f, [u, v], [eave + 3.6, eave + 6.4], 10.8, 10.8, 8, INK.ivory);
    kit.drum(f, [u, v], [noble - 1.4, noble + 0.6], 10.3, 10.3, 8, INK.ivory);
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * TAU;
      const g: Frame = (s, o, z) => {
        const r = 9.5 * Math.cos(Math.PI / 8) + o;
        return f(
          u + Math.cos(a) * r - Math.sin(a) * s,
          v + Math.sin(a) * r + Math.cos(a) * s,
          z
        );
      };
      for (let n = 0; n < 3; n++) {
        const z = noble + 2 + n * storey;
        kit.slab(g, [-2.4, 2.4], [0, 0.4], [z - 0.8, z + 10.8], INK.ivory);
        kit.window(seed + k * 3 + n, () =>
          kit.panel(g, [-1.6, 1.6], 0.55, [z, z + 10], INK.glass)
        );
      }
    }
  }
  dome(
    kit,
    f,
    [u, v],
    [
      [10.6, eave + 6.2],
      [10, eave + 13],
      [7, eave + 20],
      [2.6, eave + 25],
      [0.8, eave + 29],
    ],
    sides,
    [INK.slate, INK.slateLight, INK.slateDark],
    kit.far ? 0 : Math.PI / 8
  );
  kit.drum(f, [u, v], [eave + 28, eave + 36], 0.9, 0.1, 4, INK.gold);
}

/** Le toit d'ardoise du corps, ses lucarnes, ses cheminées */
function mansard(kit: Kit, f: Frame) {
  const { top, inset } = ROOF;
  const low = eave + 3;
  const ring = (d: number): Spot[] => [
    [ENDS[0] + d, -HALF + d],
    [ENDS[1], -HALF + d],
    [ENDS[1], HALF - d],
    [ENDS[0] + d, HALF - d],
  ];
  const [out, back] = [ring(0.5), ring(inset)];
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    // (trois rangs d'ardoise, d'un ton à l'autre)
    const rows = kit.far ? 1 : 3;
    for (let r = 0; r < rows; r++) {
      const mix = (a: Spot, b: Spot, t: number) =>
        f(
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          low + (top - low) * t
        );
      const [t0, t1] = [r / rows, (r + 1) / rows];
      kit.quad(
        mix(out[k], back[k], t0),
        mix(out[n], back[n], t0),
        mix(out[n], back[n], t1),
        mix(out[k], back[k], t1),
        [INK.slateDark, INK.slate, INK.slateLight][r]
      );
    }
  }
  kit.quad(
    f(...back[0], top),
    f(...back[1], top),
    f(...back[2], top),
    f(...back[3], top),
    "#8b97a3"
  );
  if (kit.far) {
    return;
  }
  // (la crête dorée ; les lucarnes rondes ; les cheminées)
  for (const side of [-1, 1]) {
    kit.slab(
      f,
      [ENDS[0] + inset, ENDS[1]],
      [side * (HALF - inset) - 0.5, side * (HALF - inset) + 0.5],
      [top, top + 1.4],
      INK.gold
    );
    for (let k = 0; k < 10; k++) {
      const u = ENDS[0] + 14 + k * 14.4;
      if (u > HEART[0] - 5 && u < HEART[1] + 5) {
        continue;
      }
      const g: Frame = (s, o, z) => f(u + s, side * (HALF - 7.5 + o), z);
      const z = low + 4;
      kit.slab(g, [-3, 3], [0, 6.4], [z - 3, z + 7], INK.ivory);
      kit.window(k * 5 + side, () =>
        kit.panel(g, [-1.9, 1.9], 6.6, [z - 0.5, z + 5.6], INK.glass)
      );
      kit.quad(
        g(-3.8, 7.2, z + 7),
        g(0, 7.2, z + 9.6),
        g(0, -2, z + 9.6),
        g(-3.8, -2, z + 7),
        INK.slate
      );
      kit.quad(
        g(3.8, 7.2, z + 7),
        g(0, 7.2, z + 9.6),
        g(0, -2, z + 9.6),
        g(3.8, -2, z + 7),
        INK.slateLight
      );
      kit.tri(
        g(-3.4, 6.6, z + 7),
        g(3.4, 6.6, z + 7),
        g(0, 6.6, z + 9.4),
        INK.gold
      );
    }
  }
  for (const u of [-74, -52, 20, 36]) {
    const v = u % 4 ? 10 : -10;
    kit.slab(
      f,
      [u - 3, u + 3],
      [v - 2, v + 2],
      [top, top + 9],
      INK.stone,
      INK.shade
    );
    for (const d of [-1.5, 1.5]) {
      kit.drum(f, [u + d, v], [top + 9, top + 11.6], 0.9, 0.8, 5, "#b0674a");
    }
  }
}

/** L'avant-corps : ses colonnes, son fronton, sa coupole d'ardoise et d'or */
function heart(kit: Kit, f: Frame) {
  const [u0, u1] = HEART;
  const mid = (u0 + u1) / 2;
  const v = HALF + PROUD;
  kit.slab(f, [u0, u1], [-v, v], [root, eave], INK.cream);
  const peak = eave + 15;
  for (const side of [-1, 1]) {
    const g: Frame = (s, o, z) => f(mid + side * s, side * o, z);
    const half = (u1 - u0) / 2;
    kit.tri(
      g(-half - 2, v + 1.6, eave + 3),
      g(half + 2, v + 1.6, eave + 3),
      g(0, v + 1.6, peak),
      INK.ivory
    );
    // (les deux pans du fronton, jusqu'à la coupole)
    for (const s of [-1, 1]) {
      kit.quad(
        g(s * (half + 3), v + 2.4, eave + 2.6),
        g(0, v + 2.4, peak + 1.2),
        g(0, 0, peak + 1.2),
        g(s * (half + 3), 0, eave + 2.6),
        s > 0 ? INK.slate : INK.slateLight
      );
    }
    if (kit.far) {
      for (let n = 0; n < 3; n++) {
        bay(kit, g, 0, v, noble + n * storey, n + 3, { wide: 26 });
      }
      continue;
    }
    // (un soleil doré au fronton)
    const sun = (k: number, r: number) =>
      g(
        Math.cos((k / 12) * TAU) * r,
        v + 2,
        eave + 7.4 + Math.sin((k / 12) * TAU) * r
      );
    for (let k = 0; k < 12; k++) {
      kit.tri(
        sun(k, 2.4),
        sun(k + 1, 2.4),
        g(0, v + 2, eave + 7.4),
        INK.gold,
        true
      );
      if (k % 2) {
        kit.tri(sun(k - 0.4, 2.6), sun(k + 0.4, 2.6), sun(k, 4.4), INK.gold);
      }
    }
    for (const s of [-1, 1]) {
      for (const at of [half - 1.6, half - 14.2]) {
        const c = s * at;
        kit.drum(g, [c, v + 1.6], [noble, eave - 1], 1.5, 1.25, 8, INK.ivory);
        kit.slab(g, [c - 2, c + 2], [v, v + 3.4], [eave - 3.4, eave], INK.gold);
        kit.slab(g, [c - 2, c + 2], [v, v + 3.4], [noble, noble + 2], INK.sand);
      }
    }
    for (const s of [-1, 0, 1]) {
      for (let n = 0; n < 3; n++) {
        bay(kit, g, s * 12.6, v, noble + n * storey, 11 + n * 3 + s, {
          balcony: true,
          blind: n === 0 ? CLOTHS[0] : undefined,
          tall: n === 2 ? 9.6 : 11.6,
          wide: 7,
        });
      }
    }
  }
  // La grande coupole
  const sides = kit.far ? 8 : 12;
  kit.drum(
    f,
    [mid, 0],
    [ROOF.top - 6, ROOF.top + 13],
    17,
    17,
    sides,
    INK.cream
  );
  if (!kit.far) {
    kit.drum(
      f,
      [mid, 0],
      [ROOF.top + 11, ROOF.top + 14],
      18.6,
      18.6,
      12,
      INK.ivory
    );
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) / 12) * TAU;
      const g: Frame = (s, o, z) => {
        const r = 17 * Math.cos(Math.PI / 12) + o;
        return f(
          mid + Math.cos(a) * r - Math.sin(a) * s,
          Math.sin(a) * r + Math.cos(a) * s,
          z
        );
      };
      kit.window(k * 3, () =>
        kit.panel(g, [-2.4, 2.4], 0.4, [ROOF.top + 1, ROOF.top + 9], INK.glass)
      );
      kit.slab(g, [3.6, 5.2], [0, 1], [ROOF.top - 6, ROOF.top + 11], INK.ivory);
    }
  }
  const z = ROOF.top + 13.6;
  dome(
    kit,
    f,
    [mid, 0],
    [
      [18, z],
      [17.4, z + 8],
      [14, z + 16],
      [8.6, z + 22],
      [4.4, z + 24.6],
    ],
    sides,
    [INK.slate, INK.slateLight, INK.slate, INK.slateDark]
  );
  if (!kit.far) {
    // (ses côtes dorées)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      const at = (r: number, h: number) =>
        f(mid + Math.cos(a) * r, Math.sin(a) * r, z + h);
      kit.bar(at(18, 0), at(17.6, 8), 0.5, INK.gold, 3);
      kit.bar(at(17.6, 8), at(14.2, 16), 0.5, INK.gold, 3);
      kit.bar(at(14.2, 16), at(8.8, 22), 0.5, INK.gold, 3);
    }
  }
  kit.drum(f, [mid, 0], [z + 24, z + 31], 4, 4, 8, INK.ivory);
  kit.window(4, () =>
    kit.drum(f, [mid, 0], [z + 25.4, z + 29.6], 4.15, 4.15, 8, INK.glass)
  );
  kit.drum(f, [mid, 0], [z + 31, z + 37], 4.8, 0.6, 8, INK.gold);
  kit.drum(f, [mid, 0], [z + 36, z + 50], 0.4, 0.3, 4, INK.white, INK.gold);
  kit.tri(
    f(mid, 0, z + 49),
    f(mid, 0, z + 43.5),
    f(mid + 11, 2, z + 46),
    INK.red
  );
}

/** La rotonde de l'est : le grand salon, sa coupole basse */
function rotundaPart(kit: Kit, f: Frame) {
  const { u, r } = rotunda;
  drumAt(kit, f, r, [root, eave], INK.cream);
  const bays = 9;
  for (let k = 0; k < bays; k++) {
    // (le demi-tour qui dépasse du corps)
    const a = -Math.PI / 2 + ((k + 0.5) / bays) * Math.PI;
    const g: Frame = (s, o, z) => {
      const d = r + o - 0.4;
      return f(
        u + Math.cos(a) * d - Math.sin(a) * s,
        Math.sin(a) * d + Math.cos(a) * s,
        z
      );
    };
    for (let n = 0; n < 3; n++) {
      if (kit.far && k % 2) {
        continue;
      }
      bay(kit, g, 0, 0, noble + n * storey, k * 5 + n, {
        balcony: n > 0 && n < 3,
        blind: n === 0 ? CLOTHS[0] : undefined,
        wide: kit.far ? 9 : 5.6,
        tall: n === 2 ? 9.6 : 11.4,
      });
    }
  }
  const z = eave + 3;
  dome(
    kit,
    f,
    [u, 0],
    [
      [r + 0.6, z],
      [r - 1, z + 9],
      [r - 8, z + 18],
      [r - 18, z + 25],
      [5, z + 28],
    ],
    kit.far ? 10 : ROUND,
    [INK.slate, INK.slateLight, INK.slateDark]
  );
  kit.drum(f, [u, 0], [z + 27.4, z + 33], 5, 5, 8, INK.ivory);
  kit.drum(f, [u, 0], [z + 33, z + 38], 5.8, 0.6, 8, INK.gold);
  kit.drum(f, [u, 0], [z + 37, z + 45], 0.5, 0.1, 4, INK.gold);
}

/** Une balustrade d'un point à l'autre : ses balustres, sa main courante, ses vases */
export function balustrade(
  kit: Kit,
  f: Frame,
  points: readonly Spot[],
  z: number,
  tall = 5.4
) {
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b] = [points[k], points[k + 1]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const g: Frame = (u, v, h) =>
      f(a[0] + u * c - v * s, a[1] + u * s + v * c, z + h);
    kit.slab(g, [0, long], [-0.9, 0.9], [tall - 1, tall], INK.ivory);
    if (kit.far) {
      kit.panel(g, [0, long], 0, [0, tall - 1], INK.sand);
      continue;
    }
    kit.slab(g, [0, long], [-0.9, 0.9], [0, 0.8], INK.ivory);
    const count = Math.max(1, Math.round(long / 2.6));
    for (let n = 0; n < count; n++) {
      const u = ((n + 0.5) / count) * long;
      kit.drum(g, [u, 0], [0.8, tall - 1], 0.75, 0.42, 4, INK.cream);
    }
    kit.slab(g, [-1.5, 1.5], [-1.5, 1.5], [0, tall + 0.8], INK.ivory);
    kit.drum(
      g,
      [0, 0],
      [tall + 0.8, tall + 3],
      0.8,
      1.7,
      6,
      INK.sand,
      INK.leaf
    );
    kit.b.blob(g(0, 0, tall + 3.8), 1.8, 1.4, pickOf(FLOWERS, k), 0.3);
  }
}

/** La terrasse devant l'épingle : son damier, ses tables, ses curieux */
function terracePart(kit: Kit, f: Frame) {
  const [v0, v1] = terrace.v;
  const u1 = terrace.u;
  // (les coins rabattus, comme la piste qui tourne autour)
  const rim: Spot[] = [
    [62, v0],
    [u1 - 14, v0],
    [u1, v0 + 14],
    [u1, v1 - 14],
    [u1 - 14, v1],
    [62, v1],
  ];
  for (let k = 0; k + 1 < rim.length; k++) {
    const [a, b] = [rim[k], rim[k + 1]];
    kit.quad(
      f(...a, root),
      f(...b, root),
      f(...b, noble),
      f(...a, noble),
      INK.sand
    );
    if (!kit.far) {
      kit.quad(
        f(...a, noble - 3),
        f(...b, noble - 3),
        f(...b, noble - 1.6),
        f(...a, noble - 1.6),
        INK.shade
      );
    }
  }
  if (kit.far) {
    kit.quad(
      f(62, v0, noble),
      f(u1, v0 + 8, noble),
      f(u1, v1 - 8, noble),
      f(62, v1, noble),
      "#ecd3bd"
    );
    balustrade(kit, f, rim, noble);
    return;
  }
  const tile = 8.25;
  const nu = Math.ceil((u1 - 62) / tile);
  const nv = Math.ceil((v1 - v0) / tile);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [a, b] = [62 + i * tile, v0 + j * tile];
      const [c, d] = [Math.min(u1, a + tile), Math.min(v1, b + tile)];
      const cut = (p: number, q: number): Spot => {
        const over =
          Math.max(
            p - (u1 - 14) + (v0 + 14 - q),
            p - (u1 - 14) + (q - v1 + 14)
          ) - 14;
        return over > 0 ? [p - over, q] : [p, q];
      };
      const [p, q, r, s] = [cut(a, b), cut(c, b), cut(c, d), cut(a, d)];
      kit.quad(
        f(...p, noble),
        f(...q, noble),
        f(...r, noble),
        f(...s, noble),
        (i + j) % 2 ? INK.ivory : "#e9b9a0"
      );
    }
  }
  balustrade(kit, f, rim, noble);
  const tables: readonly Spot[] = [
    [98, -18],
    [103, 2],
    [97, 21],
  ];
  tables.forEach(([u, v], k) =>
    parasolTable(kit, x + u, y + v, noble, k ? 2 : 0)
  );
  for (const [k, [u, v, way]] of (
    [
      [111, -6, 0],
      [111, 10, 0.2],
      [109, -15, -0.4],
      [104, 27, 0.9],
      [93, -28, -1.2],
      [112, 15, 0],
    ] as const
  ).entries()) {
    person(kit, kit.frame(x + u, y + v, way, noble), 40 + k, k % 3 === 0);
  }
  palm(kit, x + 92, y - 25, noble, 0.55);
  palm(kit, x + 92, y + 28, noble, 0.55);
}

/** La grande entrée, au sud : le perron, le tapis, la marquise de verre */
function entrance(kit: Kit, f: Frame) {
  const { u, half, deep } = stoop;
  const v = HALF + PROUD;
  const steps = kit.far ? 2 : 7;
  for (let k = 0; k < steps; k++) {
    const z = ground - (k * (ground - root)) / steps;
    const out = v + 6 + (deep * k) / steps;
    kit.slab(
      f,
      [u - half + 6, u + half - 6],
      [v, out],
      [z - 3, z],
      INK.ivory,
      k % 2 ? INK.cream : INK.ivory
    );
    kit.slab(
      f,
      [u - 5, u + 5],
      [out - deep / steps, out + 0.25],
      [z - 2, z + 0.25],
      INK.red
    );
  }
  // (les portes, hautes et claires)
  kit.window(4, () =>
    kit.panel(f, [u - 11, u + 11], v + 0.6, [ground, ground + 15], INK.warm)
  );
  if (kit.far) {
    kit.slab(
      f,
      [u - 17, u + 17],
      [v, v + 15],
      [ground + 16, ground + 18],
      INK.gold
    );
    return;
  }
  for (const s of [-11, -5.5, 0, 5.5, 11]) {
    kit.slab(
      f,
      [u + s - 0.6, u + s + 0.6],
      [v + 0.6, v + 1.4],
      [ground, ground + 15.4],
      INK.gold
    );
  }
  // (la marquise en éventail)
  const fan = (k: number, r: number, z: number) => {
    const a = (k / 10) * Math.PI;
    return f(u - Math.cos(a) * r * 1.15, v + Math.sin(a) * r, z);
  };
  for (let k = 0; k < 10; k++) {
    kit.tri(
      fan(k, 16, ground + 16.4),
      fan(k + 1, 16, ground + 16.4),
      f(u, v, ground + 20),
      k % 2 ? "#bfe0ea" : "#a5d0df"
    );
    kit.quad(
      fan(k, 16, ground + 16.4),
      fan(k + 1, 16, ground + 16.4),
      fan(k + 1, 16, ground + 14.6),
      fan(k, 16, ground + 14.6),
      INK.gold
    );
    kit.bar(
      fan(k, 16, ground + 16.5),
      f(u, v, ground + 20.2),
      0.22,
      INK.gold,
      3
    );
    kit.bulb(fan(k + 0.5, 16.2, ground + 14.2), 0.6);
  }
  for (const s of [-1, 1]) {
    kit.drum(
      f,
      [u + s * 14, v + 9],
      [root, ground + 15.4],
      0.8,
      0.7,
      6,
      INK.gold
    );
    kit.drum(
      f,
      [u + s * 14, v + 3],
      [root, ground + 1.5],
      2.2,
      2.2,
      6,
      INK.ivory
    );
    kit.b.blob(f(u + s * 14, v + 3, ground + 5), 2.6, 4, INK.leafDark, 0.12);
    person(
      kit,
      kit.frame(x + u + s * 8, y + v + 4, Math.PI / 2, ground),
      s > 0 ? 71 : 73
    );
  }
}

export function palaceModel(far = false): BufferGeometry {
  return model([x, y], far, (kit) => {
    const f = kit.frame(x, y);
    // Le corps, son soubassement à refends
    kit.slab(f, ENDS, [-HALF, HALF], [root, eave], INK.cream);
    kit.slab(
      f,
      [ENDS[0] - 1, ENDS[1]],
      [-HALF - 1, HALF + 1],
      [root, ground],
      INK.stone
    );
    if (!far) {
      for (let k = 1; k < 5; k++) {
        const z = ground + k * 4.4;
        kit.slab(
          f,
          [ENDS[0] - 0.25, ENDS[1]],
          [-HALF - 0.25, HALF + 0.25],
          [z, z + 0.6],
          INK.sand
        );
      }
    }
    const south = f;
    const north: Frame = (u, v, z) => f(-u, -v, z);
    const west: Frame = (u, v, z) => f(-v, u, z);
    const [u0, u1] = [ENDS[0] + 9, HEART[0] - 1];
    const [u2, u3] = [HEART[1] + 1, rotunda.u - 2];
    facade(kit, south, [u0, u1], HALF, 4, 1);
    facade(kit, south, [u2, u3], HALF, 4, 5);
    facade(kit, north, [-u1, -u0], HALF, 4, 3);
    facade(kit, north, [-u3, -u2], HALF, 4, 9);
    facade(kit, west, [-HALF + 9, HALF - 9], -ENDS[0], 4, 6);
    heart(kit, f);
    rotundaPart(kit, f);
    belt(kit, f, 1.4, [noble - 2.4, noble - 0.4], INK.ivory);
    belt(kit, f, 1.8, [eave - 1, eave + 1.4], INK.ivory);
    belt(kit, f, 3, [eave + 1.4, eave + 3.2], INK.gold);
    mansard(kit, f);
    turret(kit, f, [ENDS[0] + 2, -HALF + 2], 1);
    turret(kit, f, [ENDS[0] + 2, HALF - 2], 8);
    terracePart(kit, f);
    entrance(kit, f);
    fountain(kit, PALACE_FOUNTAIN, PALACE_FOUNTAIN.z);
  });
}
