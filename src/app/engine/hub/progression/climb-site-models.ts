import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { CLIMB_FOLK, FOLK_SIZE } from "./climb-folk";
import {
  CLAW_MARK,
  jitter,
  lowPoly,
  pick,
  quad,
  stoneOf,
} from "./climb-models";
import {
  BELL,
  CAMPFIRE,
  CAVE_CRYSTALS,
  CAVE_VAULT,
  CAVE_WALL,
  CHERRY,
  ClimbSite,
  climbSite,
  ClimbSiteId,
  ermitagePines,
  FRESCO,
  ICE_CART,
  Massif,
  POND,
  REFUGE,
  Spot,
  TENT,
  TERRACES,
} from "./climb-sites";

/**
 * Les lieux qu'on n'atteint qu'en grimpant, dessinés sur leurs propres nombres
 * (climb-sites.ts), dans leur repère : x à droite, y vers le fond, z au-dessus du pied.
 * Un lieu, une seule géométrie de près (rochers, décors, habitants) et une de loin (ses
 * rochers et ce qui se voit d'en bas) : un appel de dessin chacune.
 */

/** Les massifs s'enfoncent d'autant dans un sol jamais plat */
const ROOT = 100;
const WOOD = "#8a5f3a";
const WOOD_DARK = "#5f3f26";
const WOOD_PALE = "#b98a55";
const STONE = "#8f8d92";
const STONE_DARK = "#6f6d74";
const SNOW = "#f3f8fc";
const SNOW_SHADE = "#dfeaf3";
const GOLD = "#e0a83a";
const WINDOW = "#ffc873";
const FLAGS = ["#3f7fd0", "#f4f4f0", "#d8412f", "#3d9c52", "#f0b93a"];

// ---- Les rochers ----

/** Le contour, un point tous les `step` px au plus */
function outline(points: readonly Spot[], step: number): Spot[] {
  const out: Spot[] = [];
  for (const [k, a] of points.entries()) {
    const b = points[(k + 1) % points.length];
    const cuts = Math.max(
      1,
      Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)
    );
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Un massif : ses flancs à facettes, son dessus, son bord de neige ou de feuilles */
function massifRock(
  b: LowPolyBuilder,
  massif: Massif,
  seed: number,
  far: boolean
) {
  const { from, top, look } = massif;
  const colors = stoneOf(look, massif.stone);
  const ring = outline(massif.points, far ? 90 : 26);
  const count = ring.length;
  const low = from === 0 ? -ROOT : from;
  const rows = Math.max(1, Math.round((top - low) / (far ? 90 : 30)));
  const middle = massif.points.reduce(
    (sum, p) => [
      sum[0] + p[0] / massif.points.length,
      sum[1] + p[1] / massif.points.length,
    ],
    [0, 0]
  );
  const spot = (i: number, j: number): Vec => {
    const k = i % count;
    const [x, y] = ring[k];
    const long = Math.hypot(x - middle[0], y - middle[1]) || 1;
    // (jamais plus de 2 px dehors : le sol du kart et les parois marquées sont au ras)
    const out =
      j === rows || far ? 0 : Math.min(2, -2 + 4.5 * jitter(k, j, seed));
    const slip = j === rows || j === 0 ? 0 : 7 * jitter(j, k, seed + 9);
    return [
      x + ((x - middle[0]) / long) * out,
      y + ((y - middle[1]) / long) * out,
      low + ((top - low) * j) / rows + slip,
    ];
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < count; i++) {
      quad(
        b,
        [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
        pick(colors.rock, i * 3 + j * 5 + jitter(i, j, seed) * 2),
        pick(colors.rock, i + j * 7 + 1)
      );
    }
  }
  if (massif.peak) {
    // Un éperon : sa pointe penchée, la neige sur sa moitié haute
    const tip: Vec = [
      middle[0] + 6 * jitter(1, seed, 2),
      middle[1] + 6 * jitter(2, seed, 2),
      top + massif.peak,
    ];
    const half = (i: number): Vec => {
      const v = spot(i, rows);
      const t = 0.45 + 0.12 * jitter(i % count, 8, seed);
      return [
        v[0] + (tip[0] - v[0]) * t,
        v[1] + (tip[1] - v[1]) * t,
        v[2] + (tip[2] - v[2]) * t,
      ];
    };
    for (let i = 0; i < count; i++) {
      quad(
        b,
        [spot(i, rows), spot(i + 1, rows), half(i + 1), half(i)],
        pick(colors.rock, i * 2),
        pick(colors.rock, i + 3)
      );
      b.tri(half(i), half(i + 1), tip, pick(colors.top, i));
    }
    return;
  }
  massifTop(b, ring, middle, top, colors.top, seed);
  if (!far) {
    drips(b, ring, middle, top, colors.top, seed);
  }
}

/** Le dessus plat d'un massif : des anneaux de moins en moins fournis vers le milieu */
function massifTop(
  b: LowPolyBuilder,
  ring: readonly Spot[],
  middle: readonly number[],
  top: number,
  colors: readonly string[],
  seed: number
) {
  const tone = (k: number) => pick(colors, 9 + 9 * jitter(k, 4, seed));
  let outer = ring.map(([x, y]): Vec => [x, y, top]);
  let shade = 0;
  for (const share of [0.76, 0.48, 0.2]) {
    const count = Math.max(4, Math.round(outer.length / 2));
    const inner = Array.from({ length: count }, (_, k): Vec => {
      const v = outer[Math.floor((k * outer.length) / count)];
      const old = share === 0.76 ? 1 : share + 0.28;
      const t = (share / old) * (1 + 0.1 * jitter(k, count, seed));
      return [
        middle[0] + (v[0] - middle[0]) * t,
        middle[1] + (v[1] - middle[1]) * t,
        top,
      ];
    });
    let last = 0;
    for (let i = 0; i < outer.length; i++) {
      const next = Math.floor(((i + 1) * count) / outer.length);
      const c = outer[(i + 1) % outer.length];
      b.tri(outer[i], c, inner[last % count], tone(shade++));
      if (next !== last) {
        b.tri(c, inner[next % count], inner[last % count], tone(shade++));
        last = next;
      }
    }
    outer = inner;
  }
  for (let i = 0; i < outer.length; i++) {
    b.tri(
      outer[i],
      outer[(i + 1) % outer.length],
      [middle[0], middle[1], top],
      tone(shade++)
    );
  }
}

/** Des langues de neige, de feuilles ou de sable qui débordent du bord, inégales */
function drips(
  b: LowPolyBuilder,
  ring: readonly Spot[],
  middle: readonly number[],
  top: number,
  colors: readonly string[],
  seed: number
) {
  const off = ([x, y]: Spot): Vec => {
    const long = Math.hypot(x - middle[0], y - middle[1]) || 1;
    return [x + (x - middle[0]) / long, y + (y - middle[1]) / long, top + 0.2];
  };
  for (const [i, from] of ring.entries()) {
    const [p, q] = [off(from), off(ring[(i + 1) % ring.length])];
    const at = (t: number, down: number): Vec => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t,
      top + 0.2 - down,
    ];
    // (un liseré, puis une langue ou deux, parfois aucune)
    const color = pick(colors, i);
    const cut = 0.4 + 0.25 * jitter(i, 5, seed);
    const deep = (k: number) => 2 + 13 * Math.max(0, jitter(i, k, seed));
    quad(b, [at(0, 0), at(1, 0), at(1, 2), at(0, 2)], color);
    b.tri(at(0, 1.8), at(cut * 0.55, 2 + deep(3)), at(cut, 1.8), color, true);
    b.tri(at(cut, 1.8), at(cut + 0.3, 2 + deep(7)), at(1, 1.8), color, true);
  }
}

// ---- Les pièces ----

/** Un toit à deux pentes, son faîte le long de x */
function gable(
  b: LowPolyBuilder,
  o: Vec,
  wide: number,
  deep: number,
  tall: number,
  color: string,
  under: string
) {
  const [x, y, z] = o;
  const [w, d] = [wide / 2, deep / 2];
  const ridge = (s: number): Vec => [x + s * w * 0.92, y, z + tall];
  const eave = (s: number, t: number): Vec => [x + s * w, y + t * d, z];
  for (const t of [-1, 1]) {
    quad(b, [eave(-1, t), eave(1, t), ridge(1), ridge(-1)], color);
    // (sa tranche)
    quad(
      b,
      [
        eave(-1, t),
        eave(1, t),
        [x + w, y + t * d, z - 2],
        [x - w, y + t * d, z - 2],
      ],
      under
    );
  }
  for (const s of [-1, 1]) {
    b.tri(eave(s, -1), eave(s, 1), ridge(s), under, true);
  }
  quad(
    b,
    [
      [x - w, y - d, z - 2],
      [x + w, y - d, z - 2],
      [x + w, y + d, z - 2],
      [x - w, y + d, z - 2],
    ],
    under
  );
}

/** Une face brillante (une fenêtre, une braise), tournée vers −y */
function pane(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  wide: number,
  tall: number,
  color: string
) {
  const p: Vec[] = [
    [x - wide / 2, y, z],
    [x + wide / 2, y, z],
    [x + wide / 2, y, z + tall],
    [x - wide / 2, y, z + tall],
  ];
  b.tri(p[0], p[1], p[2], color, true, true);
  b.tri(p[0], p[2], p[3], color, true, true);
}

/** Une corde de petits drapeaux, de a à b, qui pend au milieu */
function flags(b: LowPolyBuilder, from: Vec, to: Vec, sag: number) {
  const count = Math.round(
    Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 7
  );
  const at = (t: number): Vec => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t - sag * 4 * t * (1 - t),
  ];
  for (let k = 0; k < count; k++) {
    const p = at(k / count);
    const q = at((k + 0.72) / count);
    const color = FLAGS[k % FLAGS.length];
    const low = (v: Vec): Vec => [v[0], v[1] + 0.8, v[2] - 5];
    b.tri(p, q, low(q), color, true);
    b.tri(p, low(q), low(p), color, true);
    const r = at((k + 1) / count);
    b.tri(p, r, [r[0], r[1], r[2] - 0.5], WOOD_DARK, true);
  }
}

function pine(b: LowPolyBuilder, o: Vec, size: number, seed: number) {
  const [x, y, z] = o;
  b.prism([x, y, z - 1], [x, y, z + 9 * size], 2.2, 1.8, 5, WOOD_DARK);
  for (const [k, [r, low, high]] of [
    [11, 7, 21],
    [8.6, 16, 30],
    [6, 25, 40],
  ].entries()) {
    const lean = jitter(k, seed, 4) * 0.8;
    b.prism(
      [x, y, z + low * size],
      [x + lean, y, z + high * size],
      r * size,
      0.3,
      7,
      k % 2 ? "#3a6a58" : "#2f5a4b"
    );
    b.prism(
      [x, y, z + (low + 5) * size],
      [x + lean, y, z + (high + 0.6) * size],
      r * 0.66 * size,
      0.3,
      7,
      SNOW
    );
  }
}

/** Une lanterne de pierre */
function lantern(b: LowPolyBuilder, x: number, y: number, z: number) {
  b.box([x, y, z - 0.5], 7, 7, 2, 0, STONE_DARK);
  b.prism([x, y, z + 1], [x, y, z + 7], 1.7, 1.5, 6, STONE);
  b.box([x, y, z + 7], 6, 6, 1.2, 0, STONE_DARK);
  b.prism([x, y, z + 8.2], [x, y, z + 11.6], 1.8, 1.8, 6, STONE_DARK);
  pane(b, x, y - 1.95, z + 8.6, 2, 2.6, WINDOW);
  b.pyramid([x, y, z + 11.4], 8.6, 4, Math.PI / 4, STONE);
}

/** Des chevrons orange au sol : par là, la suite */
function chevrons(b: LowPolyBuilder, points: readonly Spot[], z: number) {
  for (let k = 0; k + 1 < points.length; k++) {
    const [x, y] = points[k];
    const [nx, ny] = points[k + 1];
    const long = Math.hypot(nx - x, ny - y);
    const [ux, uy] = [(nx - x) / long, (ny - y) / long];
    for (let s = 10; s < long - 6; s += 26) {
      const at = (along: number, side: number): Vec => [
        x + ux * (s + along) - uy * side,
        y + uy * (s + along) + ux * side,
        z + 0.35,
      ];
      for (const side of [-1, 1]) {
        quad(
          b,
          [at(6, 0), at(2.6, 0), at(-3, side * 5.6), at(0.4, side * 5.6)],
          CLAW_MARK
        );
      }
    }
  }
}

/** Un habitant, à sa place, tourné comme il faut */
function folk(b: LowPolyBuilder, site: ClimbSite, z: number, id: string) {
  const one = CLIMB_FOLK.find((who) => who.id === id && who.site === site.id);
  if (!one) {
    return;
  }
  const from = b.vertexCount;
  villagerModel(b, one.look);
  b.resize(from, FOLK_SIZE);
  // (son visage est vers +y ; `turn` tourne vers la gauche)
  b.turn(from, [0, 0, 0], (one.turn * Math.PI) / 180);
  b.shift(from, one.x, one.y);
  b.lift(from, z);
}

function crystal(
  b: LowPolyBuilder,
  x: number,
  y: number,
  z: number,
  size: number,
  seed: number
) {
  for (let k = 0; k < 5; k++) {
    const a = k * 1.9 + seed;
    const lean = k === 0 ? 0 : 5 * size;
    const tall = (k === 0 ? 20 : 11 + 3 * jitter(k, seed, 2)) * size;
    const mid: Vec = [
      x + Math.cos(a) * lean * 0.7,
      y + Math.sin(a) * lean * 0.7,
      z + tall * 0.72,
    ];
    const tip: Vec = [x + Math.cos(a) * lean, y + Math.sin(a) * lean, z + tall];
    const r = (k === 0 ? 3.4 : 2.1) * size;
    b.prism([x, y, z - 1], mid, r * 0.8, r, 5, k % 2 ? "#6fd0f2" : "#8fe0fa");
    b.prism(mid, tip, r, 0.2, 5, k % 2 ? "#c9f3ff" : "#aeeaff");
  }
}

/** Une image de points, un caractère par point (espace : rien), sur un mur vers −y */
function drawing(
  b: LowPolyBuilder,
  art: readonly string[],
  x: number,
  y: number,
  z: number,
  size: number,
  colors: Readonly<Record<string, string>>
) {
  for (const [row, line] of art.entries()) {
    // (les points de même couleur d'une rangée : un seul trait, au bord irrégulier)
    for (let k = 0; k < line.length;) {
      const mark = line[k];
      let end = k + 1;
      while (end < line.length && line[end] === mark) {
        end++;
      }
      if (mark !== " ") {
        const wear = 0.22 * size * jitter(k, row, 6);
        const [x0, x1] = [x + k * size + wear, x + end * size + wear];
        const top = z + (art.length - row) * size;
        quad(
          b,
          [
            [x0, y, top - size * 1.04],
            [x1, y, top - size * 1.04 + wear * 0.5],
            [x1, y, top],
            [x0, y, top + wear * 0.5],
          ],
          colors[mark] ?? colors["#"]
        );
      }
      k = end;
    }
  }
}

// ---- L'Ermitage des Cimes ----

function refuge(b: LowPolyBuilder, z: number, far: boolean) {
  const { x, y, wide, deep, tall } = REFUGE;
  const front = y - deep / 2;
  b.box([x, y, z - 1], wide + 4, deep + 4, 6, 0, STONE);
  b.box([x, y, z + 5], wide - 4, deep - 4, tall - 9, 0, "#a4613f");
  gable(b, [x, y, z + 28], wide + 14, deep + 14, 19, SNOW, WOOD_DARK);
  // (le petit toit du milieu, plus haut)
  b.box([x, y, z + 38], 34, 24, 16, 0, "#b56e47");
  gable(b, [x, y, z + 53], 46, 34, 14, SNOW, WOOD_DARK);
  b.prism([x, y, z + 65], [x, y, z + 78], 1.6, 0.3, 6, GOLD);
  if (far) {
    return;
  }
  // La porte, les fenêtres allumées, les poteaux de l'auvent
  b.box([x, front + 1.6, z + 5], 15, 2, 17, 0, WOOD_DARK);
  b.box([x, front + 1, z + 5], 11.6, 2, 15, 0, "#c0392b");
  b.blob([x + 3.6, front - 0.4, z + 12], 0.9, 0.9, GOLD, 0);
  b.box([x, front - 4, z - 0.5], 20, 8, 3.4, 0, STONE_DARK);
  for (const dx of [-34, -21, 21, 34]) {
    b.box([x + dx, front + 1.6, z + 11], 9.4, 1.6, 10, 0, WOOD_DARK);
    pane(b, x + dx, front + 0.6, z + 12, 7, 8, WINDOW);
    b.box([x + dx, front + 0.4, z + 15.6], 7.4, 0.6, 0.8, 0, WOOD_DARK);
  }
  for (const dx of [-9, 9]) {
    pane(b, x + dx, y - 12.3, z + 42, 7, 7, WINDOW);
  }
  for (const dx of [-46, -14, 14, 46]) {
    b.prism(
      [x + dx, front - 3, z],
      [x + dx, front - 3, z + 27],
      1.3,
      1.1,
      6,
      WOOD
    );
  }
  // Une cheminée, du bois rangé contre le mur
  b.box([x + 36, y + 6, z + 34], 7, 7, 18, 0, STONE);
  b.box([x + 36, y + 6, z + 52], 8.6, 8.6, 2, 0, SNOW);
  for (let k = 0; k < 9; k++) {
    const row = k < 4 ? 0 : k < 7 ? 1 : 2;
    const slot = [k, k - 4 + 0.5, k - 7 + 1][row];
    b.prism(
      [x + wide / 2 + 3.4, front + 8 + slot * 4, z + 2 + row * 3.4],
      [x + wide / 2 + 13, front + 8 + slot * 4, z + 2 + row * 3.4],
      1.9,
      1.9,
      6,
      WOOD_PALE,
      WOOD_DARK
    );
  }
}

function ermitage(b: LowPolyBuilder, site: ClimbSite, far: boolean) {
  const [T1, T2, T3, T4] = TERRACES;
  refuge(b, T4, far);
  for (const [k, tree] of ermitagePines().entries()) {
    pine(b, [tree.x, tree.y, tree.z], tree.size, k);
  }
  // La cloche et son portique, tout au bord
  const { x, y } = BELL;
  for (const dx of [-7, 7]) {
    b.prism([x + dx, y, T4 - 1], [x + dx, y, T4 + 27], 1.3, 1.1, 6, WOOD);
  }
  b.box([x, y, T4 + 25], 20, 2.4, 2.4, 0, WOOD_DARK);
  b.pyramid([x, y, T4 + 28], 24, 7, 0, SNOW);
  b.prism([x, y, T4 + 11], [x, y, T4 + 22], 5.2, 3, 9, GOLD);
  if (far) {
    return;
  }
  b.blob([x, y, T4 + 10.6], 1.5, 1.6, WOOD_DARK, 0);
  lantern(b, -34, 352, T4);
  lantern(b, 58, 346, T4);
  // Des drapeaux du refuge à la cloche et aux lanternes
  const roof: Vec = [REFUGE.x, REFUGE.y - 14, T4 + 62];
  flags(b, roof, [x, y, T4 + 30], 7);
  b.prism([-48, 372, T4 - 1], [-48, 372, T4 + 34], 1.2, 0.8, 5, WOOD);
  flags(b, roof, [-48, 372, T4 + 33], 8);
  flags(b, [-48, 372, T4 + 33], [x, y, T4 + 30], 9);
  // La terrasse : une table basse et son thé, un banc, une longue-vue vers le sud
  b.box([18, 398, T4], 14, 9, 0.8, 0, WOOD_DARK);
  b.box([18, 398, T4 + 0.6], 15, 10, 1.4, 0, WOOD);
  b.blob([16, 398, T4 + 3.6], 2, 1.7, "#4f8a8b", 0.05);
  b.prism([21, 399, T4 + 2], [21, 399, T4 + 3.6], 0.9, 1.1, 6, "#f4f1e8");
  for (const dx of [-3.5, 3.5]) {
    b.prism([24 + dx, 344, T4], [24, 340, T4 + 9], 0.6, 0.6, 4, WOOD_DARK);
  }
  b.prism(
    [24, 345, T4 + 8.4],
    [24, 333, T4 + 10.6],
    1.5,
    2.1,
    8,
    GOLD,
    "#cfe9f5"
  );
  // Le camp : la tente ouverte, le feu et ses pierres, les caisses, la corde
  const { wide, deep, tall } = TENT;
  const [tx, ty] = [TENT.x, TENT.y];
  const ridge = (s: number): Vec => [tx, ty + (s * deep) / 2, T2 + tall];
  const foot = (s: number, t: number): Vec => [
    tx + (t * wide) / 2,
    ty + (s * deep) / 2,
    T2,
  ];
  for (const t of [-1, 1]) {
    quad(
      b,
      [foot(-1, t), foot(1, t), ridge(1), ridge(-1)],
      t < 0 ? "#e2702c" : "#f08a3c"
    );
  }
  for (const s of [-1, 1]) {
    b.tri(foot(s, -1), foot(s, 1), ridge(s), "#3b2a24", true);
    b.tri(
      foot(s, -1),
      [tx - 5, ty + (s * deep) / 2 + s * 0.4, T2],
      ridge(s),
      "#ffb060",
      true
    );
    b.tri(
      foot(s, 1),
      [tx + 5, ty + (s * deep) / 2 + s * 0.4, T2],
      ridge(s),
      "#ffb060",
      true
    );
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.blob(
      [CAMPFIRE.x + Math.cos(a) * 5, CAMPFIRE.y + Math.sin(a) * 5, T2 + 0.8],
      1.7,
      1.5,
      k % 2 ? STONE : STONE_DARK
    );
  }
  for (const a of [0.3, 1.4, 2.5]) {
    b.prism(
      [CAMPFIRE.x - Math.cos(a) * 4, CAMPFIRE.y - Math.sin(a) * 4, T2 + 0.8],
      [CAMPFIRE.x + Math.cos(a) * 4, CAMPFIRE.y + Math.sin(a) * 4, T2 + 2.4],
      0.9,
      0.9,
      5,
      WOOD_DARK
    );
  }
  b.box([-112, 206, T2], 10, 10, 9, 0.3, WOOD);
  b.box([-111, 206, T2 + 9], 7, 6, 5, 0.9, WOOD_PALE);
  b.prism([-100, 214, T2 + 0.4], [-100, 214, T2 + 2.6], 4, 4, 9, "#d8c08a");
  folk(b, site, T2, "gaston-piolet");
  folk(b, site, T4, "frere-mousqueton");
  // La suite du chemin, d'une paroi à l'autre
  chevrons(
    b,
    [
      [24, 44],
      [150, 60],
      [214, 150],
      [214, 262],
    ],
    T1
  );
  chevrons(
    b,
    [
      [124, 278],
      [40, 262],
      [-70, 250],
      [-140, 270],
    ],
    T2
  );
  chevrons(
    b,
    [
      [-155, 334],
      [-160, 420],
      [-128, 452],
    ],
    T3
  );
}

// ---- Le Jardin suspendu ----

function jardin(b: LowPolyBuilder, site: ClimbSite, far: boolean) {
  const z = site.walls[0].height;
  // Le grand cerisier : on le voit dépasser d'en bas
  const { x, y, r } = CHERRY;
  b.prism([x, y, z - 2], [x + 4, y + 2, z + 30], r, r * 0.55, 8, "#6b4636");
  for (const [dx, dy, h, size, color] of [
    [0, 0, 52, 25, "#f7a8c6"],
    [-21, 8, 44, 17, "#f48fb5"],
    [22, 6, 46, 18, "#ffc3d8"],
    [6, -18, 42, 16, "#ffb3cd"],
    [-8, 19, 57, 15, "#f9b8d0"],
  ] as const) {
    b.prism(
      [x + 3, y + 1, z + 22],
      [x + dx, y + dy, z + h - 3],
      2.4,
      1.2,
      5,
      "#6b4636"
    );
    b.blob([x + dx, y + dy, z + h], size, size * 0.62, color, 0.16);
  }
  if (far) {
    return;
  }
  for (let k = 0; k < 46; k++) {
    // (des pétales tombés)
    const a = k * 2.4;
    const d = 12 + 40 * Math.sqrt(k / 46);
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8];
    b.tri(
      [px, py, z + 0.3],
      [px + 1.9, py + 0.5, z + 0.3],
      [px + 0.6, py + 1.8, z + 0.3],
      k % 2 ? "#ffc3d8" : "#f7a8c6",
      true
    );
  }
  // La mare, ses galets, ses nénuphars, le filet d'eau qui descend des rochers
  const sides = 14;
  for (let k = 0; k < sides; k++) {
    const rim = (i: number, size: number): Vec => {
      const a = (i / sides) * Math.PI * 2;
      const wave = 1 + 0.12 * Math.sin(a * 3 + 1);
      return [
        POND.x + Math.cos(a) * size * wave,
        POND.y + Math.sin(a) * size * wave * 0.82,
        z + 0.4,
      ];
    };
    b.tri(
      rim(k, POND.r),
      rim(k + 1, POND.r),
      [POND.x, POND.y, z + 0.4],
      k % 2 ? "#4fb3d4" : "#5fc0de"
    );
    const at = rim(k + 0.5, POND.r + 1.6);
    b.blob([at[0], at[1], z + 0.7], 2.7, 1.6, k % 3 ? STONE : STONE_DARK);
  }
  for (const [dx, dy, s] of [
    [-9, 4, 4],
    [7, -7, 3.2],
    [11, 6, 4.4],
  ]) {
    b.prism(
      [POND.x + dx, POND.y + dy, z + 0.5],
      [POND.x + dx, POND.y + dy, z + 0.9],
      s,
      s,
      8,
      "#4d9145"
    );
    b.blob([POND.x + dx + 1, POND.y + dy, z + 1.8], 1.4, 1.2, "#ffb3cd");
  }
  for (let k = 0; k < 7; k++) {
    // (la cascade, puis son ruisseau)
    const [x0, x1] = [52 + 3 * Math.sin(k), 52 + 3 * Math.sin(k + 1)];
    const color = k % 2 ? "#9fe0f2" : "#6fc6e2";
    if (k < 3) {
      const [z0, z1] = [z + 46 - k * 15.2, z + 46 - (k + 1) * 15.2];
      quad(
        b,
        [
          [47, 198.6, z0],
          [58, 198.6, z0],
          [59, 197.6, z1],
          [46, 197.6, z1],
        ],
        color
      );
    } else {
      const [y0, y1] = [198 - (k - 3) * 16, 198 - (k - 2) * 16];
      quad(
        b,
        [
          [x0 - 5, y0, z + 0.35],
          [x0 + 5, y0, z + 0.35],
          [x1 + 5, y1, z + 0.35],
          [x1 - 5, y1, z + 0.35],
        ],
        color
      );
    }
  }
  // Des massifs de fleurs contre les rochers, des buissons ronds
  for (let k = 0; k < 26; k++) {
    const side = k % 2 ? 1 : -1;
    const at = 72 + (k >> 1) * 9;
    const px = side * (at < 160 ? 99 : 99 - (at - 160) * 0.8);
    if (k % 6 < 2) {
      b.blob([px, at, z + 4], 7, 6, k % 4 ? "#4d9145" : "#5aa04e", 0.16);
      continue;
    }
    for (const [dx, dy] of [
      [0, 0],
      [-4, 3],
      [3, 4],
    ]) {
      const color = pick(
        ["#ffd23f", "#ffffff", "#e85b9c", "#8a6be0", "#ff8a3a"],
        k + dx
      );
      b.prism(
        [px + dx, at + dy, z],
        [px + dx, at + dy, z + 3.4],
        0.3,
        0.3,
        3,
        "#3f7d3a"
      );
      b.blob([px + dx, at + dy, z + 4.1], 1.7, 1.1, color, 0.1);
    }
  }
  lantern(b, 88, 62, z);
  lantern(b, -88, 62, z);
  // Le banc de Mamie, son arrosoir, ses deux escargots
  b.box([-90, 134, z], 7, 22, 5.4, 0, WOOD);
  b.prism([-66, 108, z], [-66, 108, z + 5], 2.6, 2.4, 8, "#5fa8c9");
  b.prism([-63.6, 108, z + 2], [-58.6, 108, z + 6], 0.7, 1.2, 5, "#5fa8c9");
  for (const [sx, sy] of [
    [-60, 92],
    [-52, 97],
  ]) {
    b.prism(
      [sx - 4, sy, z + 0.9],
      [sx + 4, sy, z + 0.9],
      1.1,
      0.8,
      5,
      "#e2c48f"
    );
    b.blob([sx, sy, z + 3.4], 2.9, 2.9, "#b5673a", 0.05);
    for (const dy of [-0.6, 0.6]) {
      b.prism(
        [sx + 4, sy + dy, z + 1],
        [sx + 5, sy + dy, z + 3.6],
        0.25,
        0.25,
        3,
        "#e2c48f"
      );
    }
  }
  folk(b, site, z, "mamie-liseron");
}

// ---- La Grotte Bleue ----

function grotte(b: LowPolyBuilder, site: ClimbSite, far: boolean) {
  const z = site.walls[0].height;
  // La voûte, posée sur ses murs
  const rim: Spot[] = [
    [-94, 86],
    [-27, 78],
    [27, 78],
    [94, 86],
    [92, 174],
    [70, 206],
    [-70, 206],
    [-92, 174],
  ];
  const middle: Spot = [0, 142];
  const ice = ["#a9dff1", "#c3ecf9", "#93d2ea", "#dff5fc"];
  const at = (k: number, share: number, up: number): Vec => {
    const [x, y] = rim[k % rim.length];
    return [
      middle[0] + (x - middle[0]) * share,
      middle[1] + (y - middle[1]) * share,
      z + up,
    ];
  };
  for (let k = 0; k < rim.length; k++) {
    const [low, mid, high] = [CAVE_WALL - 0.5, CAVE_WALL + 15, CAVE_VAULT];
    quad(
      b,
      [
        at(k, 1.03, low),
        at(k + 1, 1.03, low),
        at(k + 1, 0.72, mid),
        at(k, 0.72, mid),
      ],
      pick(ice, k),
      pick(ice, k + 1)
    );
    quad(
      b,
      [
        at(k, 0.72, mid),
        at(k + 1, 0.72, mid),
        at(k + 1, 0.34, high),
        at(k, 0.34, high),
      ],
      pick(ice, k + 2),
      pick(ice, k + 3)
    );
    b.tri(
      at(k, 0.34, high),
      at(k + 1, 0.34, high),
      [0, 142, z + CAVE_VAULT + 4],
      SNOW
    );
  }
  // Le linteau de l'entrée, ses stalactites
  b.box([0, 85, z + 25], 58, 13, CAVE_WALL - 25, 0, "#93d2ea");
  for (let k = 0; k < 9; k++) {
    const x = -24 + k * 6;
    const long = 5 + 4 * Math.abs(jitter(k, 2, 8));
    b.prism(
      [x, 79.5, z + 26],
      [x, 79.5, z + 26 - long],
      1.6,
      0.1,
      5,
      "#dff5fc"
    );
  }
  for (const [k, one] of CAVE_CRYSTALS.entries()) {
    crystal(b, one.x, one.y, z, one.size, k);
  }
  // Des aiguilles de glace sur le toit : on la reconnaît de loin
  for (const [x, y, tall] of [
    [-64, 150, 34],
    [58, 168, 40],
    [-26, 188, 46],
    [78, 122, 26],
  ]) {
    b.prism(
      [x, y, z + CAVE_WALL],
      [x * 1.04, y, z + CAVE_WALL + tall],
      8,
      0.3,
      6,
      "#b7e6f6"
    );
  }
  if (far) {
    return;
  }
  // Un sol de glace, une lueur au fond
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const c = ((k + 1) / 6) * Math.PI * 2;
    b.tri(
      [0, 130, z + 0.35],
      [Math.cos(a) * 46, 130 + Math.sin(a) * 32, z + 0.35],
      [Math.cos(c) * 46, 130 + Math.sin(c) * 32, z + 0.35],
      pick(ice, k)
    );
  }
  for (const [x, tall] of [
    [-30, 13],
    [-16, 20],
    [16, 17],
    [30, 11],
  ]) {
    // (des éclats clairs pris dans le mur du fond)
    b.tri(
      [x - 3, 169.4, z + 3],
      [x + 3, 169.4, z + 3],
      [x, 169.4, z + 3 + tall],
      "#7fe3ff",
      true,
      true
    );
  }
  for (let k = 0; k < 12; k++) {
    const a = k * 2.1;
    const [x, y] = [Math.cos(a) * 34, 130 + Math.sin(a) * 24];
    const long = 7 + 6 * Math.abs(jitter(k, 7, 3));
    b.prism(
      [x, y, z + CAVE_WALL + 12],
      [x, y, z + CAVE_WALL + 12 - long],
      1.8,
      0.1,
      5,
      "#dff5fc"
    );
  }
  // La charrette du glacier, son parasol, ses trois parfums (tous à l'eau)
  const { x, y } = ICE_CART;
  b.box([x, y, z + 3], 13, 8, 7, 0, "#f4f1e8");
  b.box([x, y, z + 6], 13.4, 8.4, 1.4, 0, "#e8503a");
  for (const dy of [-4.4, 4.4]) {
    b.prism(
      [x, y + dy - 0.5, z + 3.2],
      [x, y + dy + 0.5, z + 3.2],
      3.2,
      3.2,
      9,
      WOOD_DARK
    );
  }
  b.prism([x, y, z + 10], [x, y, z + 21], 0.5, 0.5, 5, WOOD);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const c = ((k + 1) / 8) * Math.PI * 2;
    b.tri(
      [x + Math.cos(a) * 11, y + Math.sin(a) * 11, z + 18.6],
      [x + Math.cos(c) * 11, y + Math.sin(c) * 11, z + 18.6],
      [x, y, z + 23],
      k % 2 ? "#e8503a" : "#f4f1e8",
      true
    );
  }
  for (const [k, color] of ["#dff5fc", "#c9eefb", "#b2e4f5"].entries()) {
    b.blob([x - 4 + k * 4, y, z + 10.6], 1.8, 1.7, color, 0.05);
  }
  // Un bonhomme de neige, devant : le seul client
  b.blob([-52, 56, z + 5], 6, 5.6, SNOW, 0.05);
  b.blob([-52, 56, z + 12.6], 4.2, 4, SNOW_SHADE, 0.05);
  b.prism([-52, 52, z + 13], [-52, 47.6, z + 12.6], 0.8, 0.1, 5, "#f08a2c");
  for (const dx of [-1.4, 1.4]) {
    b.blob([-52 + dx, 52.2, z + 14.4], 0.5, 0.5, "#22222a", 0);
  }
  b.prism([-52, 56, z + 16], [-52, 56, z + 19.6], 2.6, 2.4, 8, "#e8503a");
  folk(b, site, z, "glagla");
}

// ---- La Corniche des Premiers Pilotes ----

const BLACK = "#4a2018";
const RED = "#8e2a1c";
const WHITE = "#f3dcb8";

/** La chasse au bison ; le bison prend le volant ; la course ; la carotte ; le soleil */
const PAINTINGS: readonly {
  art: readonly string[];
  x: number;
  size: number;
}[] = [
  {
    x: -156,
    size: 2.3,
    art: [
      "          ##      ",
      "  #  #   #####    ",
      "  ## ## ########  ",
      " ################ ",
      "#################o",
      "##o############  #",
      " ##############   ",
      "  ## ##   ## ##   ",
      "  #   #   #   #   ",
    ],
  },
  {
    x: -106,
    size: 2.3,
    art: [
      "   ##        ",
      "   ##    r   ",
      "  ####  r    ",
      " # ## #r     ",
      "   ## r      ",
      "  #  #       ",
      "  #  #       ",
      " #    #      ",
    ],
  },
  {
    x: -66,
    size: 2.6,
    art: [
      "    # ##          ",
      "    #####         ",
      "    ##o##  r      ",
      "     #### r       ",
      "rr   ####rr   rrr ",
      "rrrrrrrrrrrrrrrrrr",
      " www rrrrrrr www  ",
      "wwoww       wwoww ",
      " www         www  ",
    ],
  },
  {
    x: -6,
    size: 2.3,
    art: [
      "    ooooo    ",
      "  o  rrr  o  ",
      "    rrrrr    ",
      " o rrrrrrr o ",
      "    rrrrr    ",
      "  o  rrr  o  ",
      "    ooooo    ",
    ],
  },
  {
    x: 100,
    size: 2.3,
    art: [
      "  ##               ",
      " #oo#    rrrr  oo  ",
      " ####   rrrrrrooo  ",
      "  ##     rrrr  oo  ",
      "rrrrrr             ",
      "wrrrrw     ooo     ",
      "w    w             ",
    ],
  },
];

function fresques(b: LowPolyBuilder, site: ClimbSite, far: boolean) {
  const z = site.walls[0].height;
  const wall = FRESCO.y - 0.7;
  // Un enduit pâle sous les peintures, un auvent de roche au-dessus
  for (let k = 0; k < 14; k++) {
    const [x0, x1] = [-164 + k * 23.4, -164 + (k + 1) * 23.4];
    const low = z + 9 + 3 * jitter(k, 1, 4);
    const high = z + 46 + 4 * jitter(k, 2, 4);
    quad(
      b,
      [
        [x0, wall + 0.2, low],
        [x1, wall + 0.2, low + 1],
        [x1, wall + 0.2, high],
        [x0, wall + 0.2, high - 1],
      ],
      k % 2 ? "#e6b98a" : "#dfae7c"
    );
  }
  for (let k = 0; k < 9; k++) {
    const x = -160 + k * 40;
    const out = 13 + 6 * jitter(k, 3, 2);
    const top = z + FRESCO.tall;
    const p = (dx: number, y: number, up: number): Vec => [x + dx, y, top + up];
    const [y0, y1] = [FRESCO.y + 4, FRESCO.y - out];
    quad(
      b,
      [p(-21, y0, 1), p(21, y0, 1), p(19, y1, 0), p(-19, y1, 0)],
      "#d89a6c"
    );
    quad(
      b,
      [p(-19, y1, 0), p(19, y1, 0), p(16, y1 + 2, -6), p(-16, y1 + 2, -6)],
      "#b5674a"
    );
    quad(
      b,
      [p(-16, y1 + 2, -6), p(16, y1 + 2, -6), p(20, y0, -13), p(-20, y0, -13)],
      "#934a35"
    );
  }
  for (const { art, x, size } of PAINTINGS) {
    drawing(b, art, x, wall - 0.25, z + 17, size, {
      "#": BLACK,
      r: RED,
      w: BLACK,
      o: WHITE,
    });
  }
  if (far) {
    return;
  }
  // Des mains peintes, basses, une par visiteur
  for (let k = 0; k < 7; k++) {
    const x = -150 + k * 24 + 5 * jitter(k, 6, 2);
    const up = z + 10.5 + jitter(k, 7, 2);
    b.prism(
      [x, wall - 0.2, up],
      [x, wall - 0.4, up],
      1.5,
      1.5,
      7,
      k % 2 ? RED : WHITE
    );
    for (let f = -2; f <= 2; f++) {
      const a = f * 0.42;
      b.tri(
        [x + Math.sin(a) * 1.2 - 0.4, wall - 0.4, up + 1],
        [x + Math.sin(a) * 1.2 + 0.4, wall - 0.4, up + 1],
        [x + Math.sin(a) * 3.6, wall - 0.4, up + Math.cos(a) * 3.6],
        k % 2 ? RED : WHITE,
        true
      );
    }
  }
  // L'échafaudage du professeur, son échelle, ses pots de couleur
  for (const x of [58, 92]) {
    for (const y of [72, 82]) {
      b.prism([x, y, z - 1], [x, y, z + 40], 1, 0.9, 5, WOOD_DARK);
    }
  }
  for (const up of [14, 27]) {
    b.box([75, 77, z + up], 38, 14, 1.4, 0, WOOD);
  }
  b.prism([58, 71.4, z + 2], [92, 71.4, z + 26], 0.7, 0.7, 4, WOOD_PALE);
  for (const dx of [-2.4, 2.4]) {
    b.prism([64 + dx, 62, z], [64 + dx, 70, z + 29], 0.6, 0.6, 4, WOOD_PALE);
  }
  for (let k = 1; k < 7; k++) {
    const t = k / 7;
    b.box([64, 62 + 8 * t, z + 29 * t], 5.4, 0.8, 0.8, 0, WOOD_PALE);
  }
  for (const [k, color] of [RED, WHITE, GOLD].entries()) {
    b.prism(
      [84 + k * 4, 68 - k, z],
      [84 + k * 4, 68 - k, z + 3.4],
      1.5,
      1.8,
      7,
      STONE,
      color
    );
  }
  b.prism([18, 66, z], [18, 66, z + 7], 1.2, 1, 5, WOOD);
  b.box([18, 66, z + 7], 9, 6, 0.8, 0, WOOD_PALE);
  b.box([18, 66, z + 7.8], 6.4, 4.4, 0.5, 0.2, "#f4ead2");
  // Un cactus sur le bord, des pierres
  b.prism([-176, 52, z], [-176, 52, z + 17], 2.6, 2.3, 7, "#5c8f4a");
  b.prism([-176, 52, z + 7], [-170.6, 52, z + 9], 1.5, 1.4, 6, "#5c8f4a");
  b.prism([-170.6, 52, z + 8.4], [-170.6, 52, z + 14], 1.4, 1.2, 6, "#5c8f4a");
  for (const [x, y, r] of [
    [176, 90, 5],
    [-30, 78, 3],
    [128, 77, 3.4],
  ]) {
    b.blob([x, y, z + r * 0.4], r, r * 0.8, "#c47a55");
  }
  folk(b, site, z, "professeur-ocre");
  chevrons(
    b,
    [
      [-84, 38],
      [60, 38],
      [140, 48],
    ],
    z
  );
}

const DECORS: Record<
  ClimbSiteId,
  (b: LowPolyBuilder, site: ClimbSite, far: boolean) => void
> = { ermitage, jardin, grotte, fresques };

/** Un lieu entier : ses rochers, ses décors (`far` : ce qui se voit de loin) */
export function siteGeometry(id: ClimbSiteId, far = false): BufferGeometry {
  const site = climbSite(id);
  return lowPoly((b) => {
    for (const [k, massif] of site.massifs.entries()) {
      massifRock(b, massif, 11 + k * 5, far);
    }
    DECORS[id](b, site, far);
  }, 31);
}

/** La flamme du camp (son pied à l'origine) */
export function campFlame(): BufferGeometry {
  return lowPoly((b) => {
    for (const [r, tall, color] of [
      [3.2, 9, "#ff7a1f"],
      [2, 6.4, "#ffc23a"],
    ] as const) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const c = ((k + 1) / 6) * Math.PI * 2;
        const side = (t: number): Vec => [
          Math.cos(t) * r,
          Math.sin(t) * r,
          1.4,
        ];
        b.tri(side(a), side(c), [0, 0, tall], color, true, true);
      }
    }
  }, 3);
}

/** Où brûle le feu du camp : un point du lieu, sa hauteur */
export const FLAME_AT = { ...CAMPFIRE, z: TERRACES[1] + 1 } as const;
