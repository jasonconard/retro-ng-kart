import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import {
  chance,
  type Frame,
  type Kit,
  model,
  pickOf,
} from "../riviera/riviera-shapes";
import {
  BACK,
  BUTTRESSES,
  CHIMNEYS,
  FRONT,
  FURNACE,
  HALL,
  LANTERNS,
  PAWS,
  type Spot,
  TALL,
  VAT,
  VATS,
  YARD,
} from "./foundry-layout";
import {
  above,
  arch,
  disc,
  type Edge,
  flat,
  gear,
  lantern,
  masonry,
  ORE,
  ring,
} from "./foundry-shapes";

/**
 * Le dehors de la grande fonderie : une tête de taupe géante pour façade (ses lunettes de
 * soudeur allumées, son nez de cuivre, ses pattes sur le parvis), une nef de pierre noire
 * sous un toit de cuivre, ses cheminées et ses cuves. Dans la lumière de l'île.
 */

const { long, half: W, nave, wall } = HALL;
/** Ce qui se pose sur un mur s'y enfonce un peu : son dos ne vibre pas avec la pierre */
const SUNK = wall - 0.4;
/** Le haut de la grande cheminée, au-dessus du haut-fourneau */
export const STACK = { r: 15, top: 186 } as const;

/** Le profil de la façade : les épaules des bas-côtés, le pignon de la nef */
const gable: Edge = (v) => {
  const s = Math.abs(v);
  if (s < 16) {
    return 126;
  }
  if (s < nave + 5) {
    return 122 - (s - 16) * 0.68;
  }
  return 74 - (s - nave - 5) * 0.42;
};
const GABLE_CUTS = [-61, -16, 16, 61];
const cross =
  (f: Frame, u: number, way: number): Frame =>
  (s, o, z) =>
    f(u + o * way, s, z);

/** Un mur de bout percé de sa porte : ses deux faces, son épaisseur, son couronnement */
function endWall(
  kit: Kit,
  f: Frame,
  u: number,
  way: number,
  door: typeof FRONT | typeof BACK,
  top: Edge
) {
  const g = cross(f, u, way);
  const line = arch(door, kit.far ? 6 : 16);
  const cuts = [...line.map(([s]) => s), ...GABLE_CUTS];
  masonry(kit, g, [-W - wall, W + wall], above(door), top, {
    cuts,
    o: wall,
    seed: u,
  });
  // (le couronnement de pierre claire)
  const marks = [-W - wall, ...GABLE_CUTS, W + wall];
  for (let k = 1; k < marks.length; k++) {
    const [a, b] = [marks[k - 1], marks[k]];
    const [za, zb] = [top(a + 0.05), top(b - 0.05)];
    kit.quad(
      g(a, -wall, za),
      g(b, -wall, zb),
      g(b, wall + 1, zb),
      g(a, wall + 1, za),
      ORE.trim
    );
    kit.quad(
      g(a, wall + 1, za),
      g(b, wall + 1, zb),
      g(b, wall + 1, zb - 3),
      g(a, wall + 1, za - 3),
      ORE.trimDark
    );
  }
  if (kit.far) {
    return;
  }
  // (l'arc : ses claveaux de cuivre et de pierre, son ébrasement)
  const outer = arch(door, 16, 5);
  for (let k = 1; k < line.length; k++) {
    kit.quad(
      g(line[k - 1][0], wall + 1, line[k - 1][1]),
      g(line[k][0], wall + 1, line[k][1]),
      g(outer[k][0], wall + 1, outer[k][1]),
      g(outer[k - 1][0], wall + 1, outer[k - 1][1]),
      k % 2 ? ORE.copper : ORE.trim
    );
    kit.quad(
      g(line[k - 1][0], -wall, line[k - 1][1]),
      g(line[k][0], -wall, line[k][1]),
      g(line[k][0], wall + 1, line[k][1]),
      g(line[k - 1][0], wall + 1, line[k - 1][1]),
      ORE.copperDark
    );
  }
  for (const side of [-1, 1]) {
    const s = door.v + side * door.half;
    kit.slab(
      g,
      [s + side * 0.05, s + side * 5],
      [-wall + 0.6, wall + 1],
      [0, door.spring],
      ORE.trimDark,
      ORE.trim
    );
    // (l'ébrasement va jusqu'au mur de dedans ; le montant s'arrête avant lui)
    kit.quad(
      g(s, -wall, 0),
      g(s, wall + 1, 0),
      g(s, wall + 1, door.spring),
      g(s, -wall, door.spring),
      ORE.trimDark
    );
  }
}

/** Le visage : ses lunettes, leur sangle, son nez, ses moustaches, ses dents */
function face(kit: Kit, f: Frame) {
  const g = cross(f, 0, -1);
  for (const side of [-1, 1]) {
    const eye: Spot = [side * 25, 77];
    kit.window(side + 3, () => disc(kit, g, eye, 13, wall + 1.6, ORE.glass));
    ring(kit, g, eye, [12.4, 17], [SUNK, wall + 6], ORE.copper, ORE.copperDark);
    if (kit.far) {
      continue;
    }
    ring(
      kit,
      g,
      eye,
      [16.6, 18.4],
      [SUNK, wall + 3.4],
      ORE.brass,
      ORE.copperDark
    );
    // (les croisillons, un éclat de lumière)
    kit.panel(
      g,
      [eye[0] - 12.6, eye[0] + 12.6],
      wall + 2.4,
      [76.3, 77.7],
      ORE.iron
    );
    kit.panel(
      g,
      [eye[0] - 0.7, eye[0] + 0.7],
      wall + 2.4,
      [64.4, 89.6],
      ORE.iron
    );
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      kit.b.blob(
        g(eye[0] + Math.cos(a) * 14.8, wall + 6, eye[1] + Math.sin(a) * 14.8),
        0.9,
        0.9,
        ORE.brass,
        0.02
      );
    }
    // (la sangle de cuir, sa boucle)
    kit.slab(
      g,
      [side * 41, side * 60],
      [SUNK, wall + 1.6],
      [72, 82],
      ORE.woodDark,
      ORE.wood
    );
    kit.slab(
      g,
      [side * 47, side * 53],
      [SUNK, wall + 2.4],
      [70.6, 83.4],
      ORE.brass
    );
    // (les moustaches de fer)
    for (const [dz, reach] of [
      [3, 40],
      [-0.5, 44],
      [-4, 38],
    ] as const) {
      kit.bar(
        g(side * 11, wall + 9, 60 + dz * 0.4),
        g(side * reach, wall + 5, 60 + dz * 1.5),
        0.7,
        ORE.trim,
        3
      );
    }
    // (deux dents d'ivoire au-dessus de la porte)
    kit.slab(
      g,
      [side * 0.6, side * 6.6],
      [wall + 1, wall + 4],
      [44, 53],
      "#efe3c8"
    );
  }
  // (le pont des lunettes, le museau de fourrure, le nez rose)
  kit.slab(g, [-9, 9], [SUNK, wall + 5], [75, 80], ORE.copperDark, ORE.copper);
  const { b } = kit;
  b.prism(
    g(0, wall, 61),
    g(0, wall + 13, 60),
    15,
    10.5,
    12,
    ORE.fur,
    ORE.furLight
  );
  b.blob(g(0, wall + 14, 61), 9.5, 8, ORE.pink, 0.02);
  for (const side of [-1, 1]) {
    b.blob(g(side * 3.4, wall + 21.6, 60), 1.8, 1.8, "#8a4444", 0.02);
  }
  // (une horloge de cuivre au pignon)
  ring(
    kit,
    g,
    [0, 108],
    [7, 9],
    [SUNK, wall + 2],
    ORE.copper,
    ORE.copperDark,
    14
  );
  disc(kit, g, [0, 108], 7.2, wall + 0.8, "#f0e2c0", false, 14);
  kit.bar(g(0, wall + 1.4, 108), g(0, wall + 1.4, 113.6), 0.5, ORE.iron, 3);
  kit.bar(g(0, wall + 1.4, 108), g(3.6, wall + 1.4, 106.4), 0.5, ORE.iron, 3);
}

/** Les ailes d'un bout : deux fenêtres voûtées, un bandeau, des piliers de cuivre ferrés */
function wings(
  kit: Kit,
  f: Frame,
  u: number,
  way: number,
  free: readonly number[]
) {
  const g = cross(f, u, way);
  for (const s of free) {
    const hole = { v: s, half: 8, spring: 30, top: 38 };
    const [line, rim] = [arch(hole, 8), arch(hole, 8, 2.4)];
    kit.window(Math.abs(s) + way, () => {
      kit.panel(g, [s - 8, s + 8], wall + 0.5, [16, 30], ORE.glass);
      for (let n = 1; n < line.length; n++) {
        kit.tri(
          g(line[n - 1][0], wall + 0.5, line[n - 1][1]),
          g(line[n][0], wall + 0.5, line[n][1]),
          g(s, wall + 0.5, 30),
          ORE.glass
        );
      }
    });
    for (let n = 1; n < line.length; n++) {
      kit.quad(
        g(line[n - 1][0], wall + 1.2, line[n - 1][1]),
        g(line[n][0], wall + 1.2, line[n][1]),
        g(rim[n][0], wall + 1.2, rim[n][1]),
        g(rim[n - 1][0], wall + 1.2, rim[n - 1][1]),
        ORE.copper
      );
    }
    for (const side of [-1, 1]) {
      kit.panel(
        g,
        [s + side * 8, s + side * 10.4],
        wall + 1.2,
        [14, 30],
        ORE.copper
      );
    }
    kit.panel(g, [s - 0.6, s + 0.6], wall + 1, [16, 38], ORE.iron);
    kit.panel(g, [s - 8, s + 8], wall + 1, [24, 25.2], ORE.iron);
    kit.slab(g, [s - 12, s + 12], [SUNK, wall + 2.4], [13, 15], ORE.trim);
  }
  for (const side of [-1, 1]) {
    const edge = side * (W - 1);
    kit.slab(
      g,
      [edge - 4, edge + 4],
      [SUNK, wall + 2.6],
      [0, 56],
      ORE.trimDark,
      ORE.trim
    );
    for (const z of [8, 28, 48]) {
      kit.slab(
        g,
        [edge - 4.6, edge + 4.6],
        [SUNK, wall + 3.2],
        [z, z + 2],
        ORE.copper
      );
    }
    const inner = side * (nave + 1);
    kit.slab(
      g,
      [inner - 3, inner + 3],
      [SUNK, wall + 2],
      [54, 86],
      ORE.trimDark,
      ORE.trim
    );
    kit.slab(
      g,
      [inner - 3.6, inner + 3.6],
      [SUNK, wall + 2.6],
      [70, 72],
      ORE.copper
    );
    // (un bandeau de cuivre sur l'aile)
    kit.slab(
      g,
      [side * (nave + 4), side * (W - 5)],
      [SUNK, wall + 1.2],
      [48, 50],
      ORE.copper
    );
  }
}

/** Une patte posée sur le parvis : sa fourrure de pierre, ses griffes de cuivre */
function paw(kit: Kit, f: Frame, side: number) {
  const { u, v, r } = PAWS;
  const at = side * v;
  const { b } = kit;
  b.blob(f(u + 5, at, 8), r + 2, 11, ORE.fur, 0.05);
  b.blob(f(u - 1, at, 6), r, 8, ORE.furLight, 0.05);
  if (kit.far) {
    return;
  }
  for (let k = 0; k < 4; k++) {
    const s = at + (k - 1.5) * 5.4;
    const out = 2.4 - Math.abs(k - 1.5);
    b.blob(f(u - 8 - out, s, 4.4), 3.4, 4, ORE.pink, 0.03);
    b.prism(
      f(u - 9 - out, s, 4.6),
      f(u - 18 - out, s, 0.4),
      2,
      0.2,
      6,
      ORE.copperLight
    );
  }
}

/** Un long côté : ses pierres, ses fenêtres rougeoyantes, ses contreforts */
function flank(kit: Kit, f: Frame, side: number) {
  const g: Frame = (s, o, z) => f(s, side * (W + o), z);
  masonry(kit, g, [0, long], flat(0), flat(TALL.eave), {
    o: wall,
    seed: side * 50,
    wide: 17.5,
  });
  // (les hautes fenêtres de la nef)
  const h: Frame = (s, o, z) => f(s, side * (nave + o), z);
  masonry(kit, h, [0, long], flat(TALL.lean - 3), flat(TALL.clere), {
    o: wall,
    seed: side * 9,
    wide: 35,
  });
  const bays = 8;
  for (let k = 0; k < bays; k++) {
    const s = (k + 0.5) * (long / bays);
    kit.window(k + (side > 0 ? 6 : 0), () =>
      kit.panel(h, [s - 11, s + 11], wall + 0.5, [66, 78], ORE.glass)
    );
    if (kit.far) {
      kit.window(k + 3, () =>
        kit.panel(g, [s - 6, s + 6], wall + 0.4, [12, 32], ORE.glass)
      );
      continue;
    }
    for (const q of [-5.5, 0, 5.5]) {
      kit.panel(h, [s + q - 0.5, s + q + 0.5], wall + 0.9, [66, 78], ORE.iron);
    }
    for (const z of [65, 78]) {
      kit.slab(
        h,
        [s - 12.4, s + 12.4],
        [SUNK, wall + 1.8],
        [z, z + 1.4],
        ORE.copper
      );
    }
    // (en bas : une fenêtre voûtée dans son cadre de cuivre)
    const low = arch({ v: s, half: 7, spring: 25, top: 32 }, 8);
    const rim = arch({ v: s, half: 7, spring: 25, top: 32 }, 8, 1.8);
    kit.window(k + 3, () => {
      kit.panel(g, [s - 7, s + 7], wall + 0.4, [11, 25], ORE.glass);
      for (let n = 1; n < low.length; n++) {
        kit.tri(
          g(low[n - 1][0], wall + 0.4, low[n - 1][1]),
          g(low[n][0], wall + 0.4, low[n][1]),
          g(s, wall + 0.4, 25),
          ORE.glass
        );
      }
    });
    for (let n = 1; n < low.length; n++) {
      kit.quad(
        g(low[n - 1][0], wall + 1, low[n - 1][1]),
        g(low[n][0], wall + 1, low[n][1]),
        g(rim[n][0], wall + 1, rim[n][1]),
        g(rim[n - 1][0], wall + 1, rim[n - 1][1]),
        ORE.copper
      );
    }
    for (const way of [-1, 1]) {
      kit.panel(
        g,
        [s + way * 7, s + way * 8.8],
        wall + 1,
        [10, 25],
        ORE.copper
      );
    }
    kit.panel(g, [s - 0.5, s + 0.5], wall + 0.8, [11, 32], ORE.iron);
    kit.panel(g, [s - 7, s + 7], wall + 0.8, [18.5, 19.5], ORE.iron);
    kit.slab(g, [s - 9.6, s + 9.6], [SUNK, wall + 2], [8.6, 10], ORE.trim);
  }
  if (kit.far) {
    return;
  }
  // (le soubassement, la corniche)
  kit.slab(g, [0, long], [SUNK, wall + 1.4], [0, 6], ORE.trimDark, ORE.trim);
  kit.slab(
    g,
    [-SUNK, long + SUNK],
    [SUNK, wall + 2.4],
    [TALL.eave - 2.4, TALL.eave],
    ORE.copperDark,
    ORE.copper
  );
  for (const u of BUTTRESSES) {
    kit.slab(
      g,
      [u - 3.4, u + 3.4],
      [0, wall + 5],
      [0, 30],
      ORE.trimDark,
      ORE.trim
    );
    kit.quad(
      g(u - 3.4, wall + 5, 30),
      g(u + 3.4, wall + 5, 30),
      g(u + 3.4, wall, 40),
      g(u - 3.4, wall, 40),
      ORE.trim
    );
    for (const way of [-1, 1]) {
      kit.tri(
        g(u + way * 3.4, wall, 30),
        g(u + way * 3.4, wall + 5, 30),
        g(u + way * 3.4, wall, 40),
        ORE.trimDark
      );
    }
    kit.slab(g, [u - 3.9, u + 3.9], [0, wall + 5.6], [14, 15.4], ORE.copper);
  }
}

/** Les toits de cuivre : leurs feuilles, leurs joints, un peu de vert-de-gris */
function roofs(kit: Kit, f: Frame) {
  const parts = kit.far ? 1 : 20;
  const sheet = (k: number, seed: number) => {
    const t = chance(k, seed);
    return t > 0.86
      ? ORE.patina
      : pickOf([ORE.copper, ORE.copperDark, "#b56635"], k + seed);
  };
  for (const side of [-1, 1]) {
    const slope = (
      [v0, z0]: Spot,
      [v1, z1]: Spot,
      seed: number,
      rows: number
    ) => {
      for (let k = 0; k < parts; k++) {
        const [a, b] = [(k * long) / parts, ((k + 1) * long) / parts];
        for (let n = 0; n < rows; n++) {
          const at = (t: number): Spot => [
            v0 + (v1 - v0) * t,
            z0 + (z1 - z0) * t,
          ];
          const [p, q] = [at(n / rows), at((n + 1) / rows)];
          kit.quad(
            f(a, side * p[0], p[1]),
            f(b, side * p[0], p[1]),
            f(b, side * q[0], q[1]),
            f(a, side * q[0], q[1]),
            sheet(k + n * 7, seed)
          );
        }
        if (!kit.far && k > 0) {
          kit.bar(
            f(a, side * v0, z0 + 0.4),
            f(a, side * v1, z1 + 0.4),
            0.6,
            ORE.copperDark,
            3
          );
        }
      }
    };
    const rows = kit.far ? 1 : 2;
    slope(
      [W + wall + 3, TALL.eave - 0.6],
      [nave + wall, TALL.lean],
      side + 2,
      rows
    );
    slope([nave + wall + 3, TALL.clere - 1.6], [0, TALL.ridge], side + 8, rows);
  }
  // (le lanterneau du faîte : ses fentes rougeoient)
  const [u0, u1] = [34, 206];
  const low = TALL.ridge - 6;
  for (const side of [-1, 1]) {
    const g: Frame = (s, o, z) => f(s, side * (9 + o), z);
    kit.panel(g, [u0, u1], 0, [low, low + 13], ORE.iron);
    const slits = kit.far ? 1 : 12;
    for (let k = 0; k < slits; k++) {
      const [a, b] = [
        u0 + ((u1 - u0) * k) / slits,
        u0 + ((u1 - u0) * (k + 1)) / slits,
      ];
      kit.panel(g, [a + 2, b - 2], 0.4, [low + 5, low + 11], ORE.hot, true);
    }
    kit.quad(
      f(u0 - 3, side * 13, low + 12),
      f(u1 + 3, side * 13, low + 12),
      f(u1 + 3, 0, low + 19),
      f(u0 - 3, 0, low + 19),
      side > 0 ? ORE.copper : ORE.copperDark
    );
  }
  for (const u of [u0, u1]) {
    kit.quad(
      f(u, -9, low),
      f(u, 9, low),
      f(u, 9, low + 13),
      f(u, -9, low + 13),
      ORE.iron
    );
    kit.tri(f(u, -9, low + 13), f(u, 9, low + 13), f(u, 0, low + 18), ORE.iron);
  }
}

/** Une cheminée de pierre cerclée de cuivre, son bord rougeoyant */
function chimney(kit: Kit, f: Frame, at: Spot, r: number, [z0, z1]: Spot) {
  const sides = kit.far ? 5 : 12;
  const parts = kit.far ? 1 : 6;
  const wide = (t: number) => r * (1 - 0.34 * t);
  for (let k = 0; k < parts; k++) {
    const [t0, t1] = [k / parts, (k + 1) / parts];
    const z = (t: number) => z0 + (z1 - z0) * t;
    kit.drum(
      f,
      at,
      [z(t0), z(t1)],
      wide(t0),
      wide(t1),
      sides,
      pickOf(ORE.stones, k + r)
    );
    if (!kit.far && k > 0) {
      kit.drum(
        f,
        at,
        [z(t0) - 1.4, z(t0) + 1.4],
        wide(t0) + 0.8,
        wide(t0) + 0.7,
        sides,
        ORE.copper
      );
    }
  }
  if (kit.far) {
    return;
  }
  const rim = r * 0.66;
  kit.drum(
    f,
    at,
    [z1, z1 + 5],
    rim + 1,
    rim + 3,
    sides,
    ORE.copperDark,
    ORE.iron
  );
  kit.b.prism(
    f(...at, z1 + 5),
    f(...at, z1 + 5.4),
    rim + 1,
    rim + 1,
    sides,
    ORE.hot,
    ORE.hotter,
    true
  );
}

/** Une cuve de cuivre ventrue, ses cerclages, son tuyau vers le mur du fond */
function vat(kit: Kit, f: Frame, at: Spot) {
  const { r, high } = VAT;
  kit.drum(f, at, [0, 4], r + 1, r + 1, 12, ORE.trimDark, ORE.trim);
  kit.drum(f, at, [4, high], r, r, 12, ORE.copper);
  kit.b.blob(f(...at, high), r, 9, ORE.copperLight, 0.02);
  for (const z of [6, 34]) {
    kit.drum(f, at, [z, z + 1.8], r + 0.7, r + 0.7, 12, ORE.brass);
  }
  const [u, v] = at;
  kit.bar(f(u, v, high + 6), f(u, v, high + 14), 2.2, ORE.copperDark, 6);
  kit.bar(f(u, v, high + 13), f(long, v, high + 13), 2.2, ORE.copperDark, 6);
  kit.drum(f, [u, v], [high + 8, high + 10], 3.4, 3.4, 8, ORE.brass);
}

/** Le parvis : de grandes dalles, deux filets de cuivre qui mènent à la porte */
function yard(kit: Kit, f: Frame) {
  const { from, half } = YARD;
  const [nu, nv] = [8, 9];
  const [du, dv] = [-from / nu, (half * 2) / nv];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [a, b] = [from + i * du, -half + j * dv];
      kit.quad(
        f(a, b, 0.3),
        f(a + du, b, 0.3),
        f(a + du, b + dv, 0.3),
        f(a, b + dv, 0.3),
        pickOf(ORE.slab, chance(i, j) * 9)
      );
    }
  }
  for (const side of [-1, 1]) {
    kit.quad(
      f(from, side * 29, 0.42),
      f(0, side * 29, 0.42),
      f(0, side * 31, 0.42),
      f(from, side * 31, 0.42),
      ORE.copper
    );
    kit.slab(
      f,
      [from, -SUNK],
      [side * half, side * (half + 2.4)],
      [0, 1.2],
      ORE.trimDark,
      ORE.trim
    );
  }
  // (l'empreinte d'une patte, au milieu)
  const palm: Spot = [-62, 0];
  const spot = ([u, v]: Spot, r: number) => {
    for (let k = 0; k < 10; k++) {
      const at = (n: number): Vec => {
        const a = (n / 10) * Math.PI * 2;
        return f(u + Math.cos(a) * r, v + Math.sin(a) * r * 1.1, 0.44);
      };
      kit.tri(at(k), at(k + 1), f(u, v, 0.44), ORE.copper);
    }
  };
  spot(palm, 8);
  for (let k = 0; k < 5; k++) {
    const a = (k - 2) * 0.42;
    spot([palm[0] + Math.cos(a) * 14, Math.sin(a) * 16], 2.6);
  }
}

export function outsideModel(far: boolean): BufferGeometry {
  return model([0, 0], far, (kit) => {
    const f = kit.frame(0, 0);
    endWall(kit, f, 0, -1, FRONT, gable);
    endWall(kit, f, long, 1, BACK, gable);
    face(kit, f);
    for (const side of [-1, 1]) {
      flank(kit, f, side);
      paw(kit, f, side);
    }
    roofs(kit, f);
    chimney(kit, f, [FURNACE.u, FURNACE.v], STACK.r, [96, STACK.top]);
    for (const [u, v, r, top] of CHIMNEYS) {
      chimney(kit, f, [u, v], r, [0, top]);
    }
    if (far) {
      return;
    }
    VATS.forEach((at) => vat(kit, f, at));
    yard(kit, f);
    LANTERNS.forEach((at) => lantern(kit, f, at));
    wings(kit, f, 0, -1, [-78, 78]);
    wings(kit, f, long, 1, [6]);
    // (au dos : une grande roue dentée, et son œil allumé)
    const back = cross(f, long, 1);
    const sign: Frame = (x, o, z) => back(x, wall + 0.3 + o, 86 + z);
    gear(kit, sign, 21, 14, ORE.copper, 3);
    kit.window(4, () => disc(kit, sign, [0, 0], 14.8, 0.8, ORE.glass));
  });
}
