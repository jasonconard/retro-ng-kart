import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  type Frame,
  INK,
  type Kit,
  model,
  TAU,
} from "../riviera/riviera-shapes";
import { EAST_ORIGIN } from "./gala-east";
import { EAST, EAST_DOORS } from "./gala-east-layout";
import {
  BAY,
  corners,
  DOOR,
  GLASS,
  type Spot,
  TALL,
  WING,
} from "./gala-layout";
import {
  archLine,
  archTrim,
  BALL,
  domain,
  type Hall,
  HUE,
  ORIGIN,
  pierced,
  type Side,
  sides,
  windowAt,
} from "./gala-room";

/**
 * Les deux ailes vues du dehors : façades crème à pilastres et balcons, portails à colonnes,
 * pavillons d'angle, toit d'ardoise complet, verrière de fer vert. Les vitres du toit sont
 * à part (gala-view.ts) ; de loin, tout tient dans une silhouette.
 */

const IRON = "#3f7a66";
const IRON_DARK = "#2f5c4d";
const { eave, roof, glass, vault } = TALL;
/** Le mur, vu du dehors : `o` vers l'extérieur, 0 sur sa face */
const outward =
  ({ g }: Side): Frame =>
  (s, o, z) =>
    g(s, -WING.wall - o, z);

/** Une haute fenêtre, éclairée la nuit */
function window(
  kit: Kit,
  g: Frame,
  s: number,
  [half, z0, spring, top]: readonly [number, number, number, number],
  id: number
) {
  const line = archLine(s, half, spring, top, kit.far ? 2 : 8);
  kit.window(id, () => {
    kit.panel(g, [s - half, s + half], 0.3, [z0, spring], INK.glassDark);
    for (let k = 1; k < line.length; k++) {
      kit.tri(
        g(line[k - 1][0], 0.3, line[k - 1][1]),
        g(line[k][0], 0.3, line[k][1]),
        g(s, 0.3, spring),
        INK.glass
      );
    }
  });
  if (kit.far) {
    return;
  }
  archTrim(kit, g, s, [half, spring, top], 0.7, 1.4, INK.ivory, 8, z0);
  kit.panel(g, [s - 0.35, s + 0.35], 0.6, [z0, top - 0.4], INK.ivory);
  for (const z of [(z0 + spring) / 2, spring]) {
    kit.panel(g, [s - half, s + half], 0.6, [z - 0.3, z + 0.3], INK.ivory);
  }
  kit.slab(
    g,
    [s - half - 2, s + half + 2],
    [0, 1.5],
    [z0 - 1.2, z0],
    INK.ivory
  );
  kit.slab(g, [s - 1.1, s + 1.1], [0, 1.3], [top - 0.4, top + 2.6], INK.gold);
}

function balcony(kit: Kit, g: Frame, s: number, half: number, z: number) {
  kit.slab(
    g,
    [s - half, s + half],
    [0, 5],
    [z - 1.4, z],
    INK.ivory,
    INK.sand,
    true
  );
  for (const side of [-1, 1]) {
    const at = s + side * (half - 2);
    kit.quad(
      g(at, 0, z - 6),
      g(at, 4, z - 1.4),
      g(at, 0, z - 1.4),
      g(at, 0, z - 6),
      INK.stone
    );
    kit.bar(
      g(s + side * half, 0, z + 5),
      g(s + side * half, 4.7, z + 5),
      0.35,
      INK.gold
    );
  }
  const count = Math.round(half);
  for (let k = 0; k <= count; k++) {
    const at = s - half + (k / count) * half * 2;
    kit.panel(g, [at - 0.25, at + 0.25], 4.7, [z, z + 5], INK.iron);
  }
  kit.bar(g(s - half, 4.7, z + 5), g(s + half, 4.7, z + 5), 0.45, INK.gold);
}

function bay(kit: Kit, g: Frame, s: number, id: number, open: boolean) {
  // (une fenêtre du bas sur deux est une vraie : elle donne dans la salle)
  for (const side of kit.far ? [0] : [-15, 15]) {
    const at = open && !kit.far ? s : s + side;
    const half = kit.far ? 11 : open ? 9 : 5.4;
    if (!open || side <= 0) {
      window(kit, g, at, [half, 6, 23, open ? 32 : 28], id + side);
    }
    window(kit, g, s + side, [kit.far ? 10 : 5, 38, 48, 53], id + 3 + side);
  }
  if (kit.far) {
    return;
  }
  if (open) {
    balcony(kit, g, s, 24, 37);
  }
  // (un cartouche entre les deux fenêtres de l'étage)
  kit.panel(g, [s - 5, s + 5], 0.3, [41, 52], INK.gold);
  kit.panel(g, [s - 4.2, s + 4.2], 0.5, [41.8, 51.2], INK.sand);
}

/** Le portail : ses deux colonnes, son arc doré, son fronton */
function portal(kit: Kit, g: Frame, s: number) {
  const { half, spring, top } = DOOR;
  archTrim(kit, g, s, [half, spring, top], 0.8, 3, INK.gold, kit.far ? 4 : 16);
  // (l'épaisseur du mur, dans le passage)
  const line = archLine(s, half, spring, top, kit.far ? 4 : 16);
  const jambs: readonly Spot[] = [[s - half, 0], ...line, [s + half, 0]];
  for (let k = 1; k < jambs.length; k++) {
    const [a, b] = [jambs[k - 1], jambs[k]];
    kit.quad(
      g(a[0], 0, a[1]),
      g(b[0], 0, b[1]),
      g(b[0], -WING.wall * 2, b[1]),
      g(a[0], -WING.wall * 2, a[1]),
      INK.ivory
    );
  }
  for (const side of [-1, 1]) {
    const at = s + side * 32;
    kit.slab(g, [at - 3, at + 3], [0, 8], [0, 3], INK.stone);
    kit.drum(g, [at, 5], [3, 41], 2.2, 1.8, kit.far ? 4 : 10, INK.ivory);
    kit.slab(g, [at - 3, at + 3], [0, 8], [41, 44], INK.gold);
  }
  kit.slab(
    g,
    [s - 37, s + 37],
    [0, 8.6],
    [44, 47.5],
    INK.ivory,
    INK.sand,
    true
  );
  const tip: readonly [Vec, Vec, Vec] = [
    g(s - 38, 8.8, 47.5),
    g(s + 38, 8.8, 47.5),
    g(s, 8.8, 60),
  ];
  kit.tri(...tip, INK.cream);
  for (const side of [-1, 1]) {
    kit.quad(
      g(s + side * 39, 9.4, 47.4),
      g(s, 9.4, 61),
      g(s, 0, 61),
      g(s + side * 39, 0, 47.4),
      side > 0 ? INK.slate : INK.slateLight
    );
    kit.bar(g(s + side * 39, 9.4, 47.6), g(s, 9.4, 61), 0.8, INK.gold);
  }
  if (!kit.far) {
    // (un soleil doré)
    const at = (k: number, r: number) =>
      g(
        s + Math.cos((k / 16) * TAU) * r,
        9.1,
        52.4 + Math.sin((k / 16) * TAU) * r
      );
    for (let k = 0; k < 16; k++) {
      kit.tri(at(k, 2.6), at(k + 1, 2.6), g(s, 9.1, 52.4), INK.gold);
      if (k % 2) {
        kit.tri(at(k - 0.4, 2.6), at(k + 0.4, 2.6), at(k, 4.2), INK.gold);
      }
    }
  }
}

function face(kit: Kit, side: Side, seed: number, west: boolean) {
  const g = outward(side);
  const { from, to, door, name } = side;
  const count = (to - from) / BAY;
  for (let k = 0; k < count; k++) {
    const [a, b] = [from + k * BAY, from + (k + 1) * BAY];
    const mid = (a + b) / 2;
    if (door !== undefined && Math.abs(mid - door) < BAY) {
      continue;
    }
    kit.panel(g, [a, b], 0, [0, eave], INK.cream);
    const open =
      windowAt(k) && !(west && name === "west" && mid > 990 && mid < 1210);
    bay(kit, g, mid, seed + k * 5, open);
    if (!kit.far) {
      kit.slab(g, [a, b], [0, 1.4], [0, 4], INK.stone);
      kit.slab(g, [a, b], [0, 1.3], [33.4, 35.2], INK.ivory, INK.ivory, true);
    }
  }
  if (door !== undefined) {
    pierced(kit, g, [door - BAY, door + BAY], door, 0, eave, INK.cream);
    portal(kit, g, door);
    if (!kit.far) {
      for (const s of [door - 48, door + 48]) {
        window(kit, g, s, [5, 8, 24, 29], seed + s);
        window(kit, g, s, [5, 38, 48, 53], seed + s + 2);
      }
    }
  }
  if (!kit.far) {
    for (let k = 1; k < count; k++) {
      // (des pilastres doubles, leurs chapiteaux dorés)
      const s = from + k * BAY;
      if (door !== undefined && Math.abs(s - door) < BAY) {
        continue;
      }
      for (const d of [-2.4, 2.4]) {
        kit.slab(g, [s + d - 1.3, s + d + 1.3], [0, 1.6], [4, 55], INK.ivory);
        kit.slab(g, [s + d - 1.8, s + d + 1.8], [0, 2.2], [52.6, 55], INK.gold);
      }
    }
  }
  kit.slab(g, [from, to], [0, 3], [eave - 4, eave], INK.ivory, INK.sand, true);
}

/** Le toit : trois rangs d'ardoise, la terrasse de plomb, les lucarnes, les cheminées */
function roofs(kit: Kit, f: Frame, hall: Hall) {
  const { u0, u1, v0, v1 } = hall;
  const west = hall === BALL;
  const ring = (d: number): readonly Spot[] => [
    [u0 + d, v0 + d],
    [u1 - d, v0 + d],
    [u1 - d, v1 - d],
    [u0 + d, v1 - d],
  ];
  const rows: readonly (readonly [number, number])[] = kit.far
    ? [
        [-4, eave],
        [14, roof],
      ]
    : [
        [-4, eave],
        [1, eave + 9],
        [6, eave + 17],
        [14, roof],
      ];
  const slates = [INK.slateDark, INK.slate, INK.slateLight];
  for (let n = 1; n < rows.length; n++) {
    const [low, high] = [ring(rows[n - 1][0]), ring(rows[n][0])];
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      kit.quad(
        f(...low[k], rows[n - 1][1]),
        f(...low[m], rows[n - 1][1]),
        f(...high[m], rows[n][1]),
        f(...high[k], rows[n][1]),
        slates[(n - 1) % 3]
      );
    }
  }
  // (le dessus monte doucement jusqu'au pied de la verrière)
  const [a0, a1, b0, b1] = west ? GLASS : CROWN;
  const inner: readonly Spot[] = [
    [a0 - 3, b0 - 3],
    [a1 + 3, b0 - 3],
    [a1 + 3, b1 + 3],
    [a0 - 3, b1 + 3],
  ];
  const outer = ring(14);
  for (let k = 0; k < 4; k++) {
    const m = (k + 1) % 4;
    kit.quad(
      f(...outer[k], roof),
      f(...outer[m], roof),
      f(...inner[m], glass),
      f(...inner[k], glass),
      k % 2 ? "#7c8b9a" : "#8896a4"
    );
    if (!kit.far) {
      kit.bar(f(...outer[k], roof), f(...outer[m], roof), 0.9, INK.gold);
      kit.bar(f(...inner[k], glass), f(...inner[m], glass), 2, INK.ivory);
    }
  }
  if (!west) {
    crown(kit, f);
  }
  if (kit.far) {
    return;
  }
  sides(f, hall).forEach((side, n) => {
    const g = outward(side);
    const count = (side.to - side.from) / BAY;
    for (let k = 0; k < count; k++) {
      const s = side.from + (k + 0.5) * BAY;
      const z = eave + 3;
      // (une lucarne à fronton rond)
      // (elle ne traverse ni le mur, ni la voussure de la salle)
      kit.slab(g, [s - 6, s + 6], [-5, 0.6], [z - 2, z + 12], INK.ivory);
      kit.slab(g, [s - 6, s + 6], [-8, -5], [z + 6, z + 12], INK.ivory);
      window(
        kit,
        (a, o, h) => g(a, o + 0.6, h),
        s,
        [3.4, z + 1, z + 7, z + 10],
        n * 17 + k * 3
      );
      for (const d of [-1, 1]) {
        kit.quad(
          g(s + d * 7.4, 2, z + 11.6),
          g(s, 2, z + 16.4),
          g(s, -13, z + 16.4),
          g(s + d * 7.4, -13, z + 11.6),
          d > 0 ? INK.slate : INK.slateLight
        );
      }
      kit.tri(
        g(s - 7, 1.6, z + 11.8),
        g(s + 7, 1.6, z + 11.8),
        g(s, 1.6, z + 16),
        INK.gold
      );
    }
  });
  for (const [u, v] of [
    [u0 + 60, 960],
    [u1 - 60, 960],
    [u0 + 60, 1260],
    [u1 - 60, 1260],
  ]) {
    kit.slab(
      f,
      [u - 7, u + 7],
      [v - 4, v + 4],
      [roof - 2, roof + 16],
      INK.stone,
      INK.shade
    );
    kit.slab(
      f,
      [u - 8, u + 8],
      [v - 5, v + 5],
      [roof + 14, roof + 16.4],
      INK.ivory
    );
    for (const d of [-4, 0, 4]) {
      kit.drum(f, [u + d, v], [roof + 16.4, roof + 21], 1.4, 1.1, 6, "#b0674a");
    }
  }
}

/** Le faîte de l'aile est : un second toit d'ardoise, son lanternon, sa crête dorée */
const CROWN = [810, 1110, 1010, 1210] as const;
function crown(kit: Kit, f: Frame) {
  const [a0, a1, b0, b1] = CROWN;
  const mid = (b0 + b1) / 2;
  const top = glass + 24;
  const [c0, c1] = [a0 + 60, a1 - 60];
  for (const b of [b0, b1]) {
    kit.quad(
      f(a0, b, glass),
      f(a1, b, glass),
      f(c1, mid, top),
      f(c0, mid, top),
      b === b0 ? INK.slate : INK.slateLight
    );
  }
  kit.tri(f(a0, b0, glass), f(a0, b1, glass), f(c0, mid, top), INK.slateDark);
  kit.tri(f(a1, b0, glass), f(a1, b1, glass), f(c1, mid, top), INK.slateDark);
  kit.bar(f(c0, mid, top), f(c1, mid, top), 1, INK.gold);
  const at: Spot = [(a0 + a1) / 2, mid];
  const sides = kit.far ? 5 : 10;
  kit.drum(f, at, [top - 4, top + 5], 13, 13, sides, INK.ivory);
  kit.window(5, () =>
    kit.drum(f, at, [top + 5, top + 17], 11, 11, sides, INK.glass)
  );
  if (!kit.far) {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU;
      const p: Spot = [at[0] + Math.cos(a) * 11.4, at[1] + Math.sin(a) * 11.4];
      kit.drum(f, p, [top + 5, top + 17], 0.9, 0.9, 5, INK.ivory);
    }
    kit.drum(f, at, [top + 17, top + 19], 13.4, 13.4, sides, INK.gold);
  }
  kit.drum(f, at, [top + 19, top + 28], 12.4, 6, sides, INK.slate);
  kit.drum(f, at, [top + 28, top + 34], 6, 0.6, sides, INK.slateDark);
  kit.bar(f(...at, top + 34), f(...at, top + 46), 0.6, INK.gold);
}

/** Un pavillon d'angle, tout entier dehors : son dôme d'ardoise à pans */
function pavilion(kit: Kit, f: Frame, [u, v]: Spot, seed: number) {
  const half = 12;
  const high = 72;
  kit.slab(f, [u - half, u + half], [v - half, v + half], [0, high], INK.cream);
  if (!kit.far) {
    for (const [z0, z1, out] of [
      [0, 4, 1],
      [33.4, 35.4, 0.8],
      [high - 4, high, 2.4],
    ]) {
      kit.slab(
        f,
        [u - half - out, u + half + out],
        [v - half - out, v + half + out],
        [z0, z1],
        z0 ? INK.ivory : INK.stone,
        INK.sand,
        true
      );
    }
    for (let k = 0; k < 4; k++) {
      const [c, s] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
      const g: Frame = (a, o, z) =>
        f(u + c * (half + o) - s * a, v + s * (half + o) + c * a, z);
      window(kit, g, 0, [4.4, 8, 22, 27], seed + k);
      window(kit, g, 0, [4.4, 39, 49, 54], seed + k + 4);
      for (const d of [-1, 1]) {
        kit.slab(
          g,
          [d * half - 1.6, d * half + 1.6],
          [-1.6, 0.8],
          [4, high - 4],
          INK.ivory
        );
      }
    }
  }
  const rows: readonly Spot[] = [
    [half + 2, high],
    [half + 0.6, high + 11],
    [half - 5, high + 20],
    [2.4, high + 27],
  ];
  for (let n = 1; n < rows.length; n++) {
    const [[r0, z0], [r1, z1]] = [rows[n - 1], rows[n]];
    const at = (k: number, r: number, z: number) =>
      f(u + (k % 4 === 0 || k % 4 === 3 ? -r : r), v + (k % 4 < 2 ? -r : r), z);
    for (let k = 0; k < 4; k++) {
      kit.quad(
        at(k, r0, z0),
        at(k + 1, r0, z0),
        at(k + 1, r1, z1),
        at(k, r1, z1),
        [INK.slateDark, INK.slate, INK.slateLight][(n + k) % 3]
      );
    }
  }
  kit.drum(f, [u, v], [high + 26, high + 31], 2.4, 1.2, 6, INK.gold);
  kit.bar(f(u, v, high + 31), f(u, v, high + 42), 0.45, INK.gold);
}

const RIBS = 10;
const ARC = 12;
/** Un point de la voûte de verre : `k` le long, `t` de 0 (nord) à 1 (sud) */
function vaultPoint(f: Frame, k: number, t: number, parts = RIBS): Vec {
  const [a0, a1, b0, b1] = GLASS;
  const a = Math.PI * (1 - t);
  return f(
    a0 + ((a1 - a0) * k) / parts,
    (b0 + b1) / 2 + (Math.cos(a) * (b1 - b0)) / 2,
    glass + Math.sin(a) * (vault - glass)
  );
}

function ironwork(kit: Kit, f: Frame) {
  for (let k = 0; k <= RIBS; k++) {
    const thick = k === 0 || k === RIBS ? 1.3 : 0.75;
    for (let n = 0; n < ARC; n++) {
      kit.bar(
        vaultPoint(f, k, n / ARC),
        vaultPoint(f, k, (n + 1) / ARC),
        thick,
        k % 2 ? IRON : IRON_DARK
      );
    }
  }
  for (const n of [0, 2, 4, 6, 8, 10, 12]) {
    kit.bar(
      vaultPoint(f, 0, n / ARC),
      vaultPoint(f, RIBS, n / ARC),
      n === 6 ? 1.3 : 0.6,
      n === 6 ? INK.gold : IRON
    );
  }
  // (les deux pignons : des rayons)
  const [, , b0, b1] = GLASS;
  for (const k of [0, RIBS]) {
    const u = GLASS[k ? 1 : 0];
    const heart = f(u, (b0 + b1) / 2, glass);
    for (let n = 1; n < ARC; n++) {
      kit.bar(heart, vaultPoint(f, k, n / ARC), 0.5, IRON);
    }
    kit.bar(f(u, b0, glass), f(u, b1, glass), 1, IRON_DARK);
  }
}

/** Les vitres de la voûte et de ses pignons */
function panes(kit: Kit, f: Frame, parts: number, color: string) {
  const arc = kit.far ? 6 : ARC;
  for (let n = 0; n < arc; n++) {
    const [t0, t1] = [n / arc, (n + 1) / arc];
    for (let k = 0; k < parts; k++) {
      kit.quad(
        vaultPoint(f, k, t0, parts),
        vaultPoint(f, k + 1, t0, parts),
        vaultPoint(f, k + 1, t1, parts),
        vaultPoint(f, k, t1, parts),
        color
      );
    }
    for (const k of [0, parts]) {
      kit.tri(
        vaultPoint(f, k, t0, parts),
        vaultPoint(f, k, t1, parts),
        f(GLASS[k ? 1 : 0], (GLASS[2] + GLASS[3]) / 2, glass),
        color
      );
    }
  }
}

/** L'aile est, comme une salle : ses murs, ses portes */
const EAST_WING: Hall = { ...EAST, doors: EAST_DOORS };

export function facadeModel(far: boolean, west = true): BufferGeometry {
  const hall = west ? BALL : EAST_WING;
  return model(west ? ORIGIN : EAST_ORIGIN, far, (kit) => {
    const f = domain(kit);
    const walls = sides(f, hall);
    walls.forEach((side, k) => face(kit, side, k * 11, west));
    roofs(kit, f, hall);
    corners(hall).forEach((at, k) => pavilion(kit, f, at, k * 7));
    if (west) {
      if (far) {
        panes(kit, f, 1, "#86bccb");
      } else {
        ironwork(kit, f);
      }
    }
    if (far) {
      // (la salle allumée, par les portes)
      for (const { g, door } of walls) {
        if (door !== undefined) {
          kit.panel(
            g,
            [door - DOOR.half, door + DOOR.half],
            WING.wall,
            [0, DOOR.top],
            HUE.flame,
            true
          );
        }
      }
    }
  });
}

/** La verrière : à part, transparente, le ciel au travers */
export function glassModel(): BufferGeometry {
  return model(ORIGIN, false, (kit) =>
    panes(kit, domain(kit), RIBS, "#d9f3ff")
  );
}
