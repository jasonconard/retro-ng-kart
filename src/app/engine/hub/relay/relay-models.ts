import { type BufferGeometry, Color } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { jitter, lowPoly, pick, quad } from "../progression/climb-models";
import { write } from "./pixel-letters";
import { GASTON, ROSALIE, TRAVELLERS } from "./relay-folk";
import {
  ARROW,
  ARROWS,
  type Arrow,
  BLOWER,
  CANOPY,
  CANOPY_LEGS,
  COURT_R,
  GARAGE,
  GARAGE_WALL,
  GARDEN,
  INN,
  INN_WING,
  KITES,
  LETTERBOX,
  MILLS,
  MILL_TALL,
  PIXEL,
  POST,
  PUMPS,
  SOCK,
  TABLES,
  TOTEM,
  WINDS,
  arrowLong,
  arrowTurn,
  sockAt,
} from "./relay-layout";

/**
 * Le Relais des Quatre Vents, modelé (relay-layout.ts), dans son repère : u vers l'est de la
 * route, v vers le nord, z au-dessus du sol plat. `far` : la silhouette de loin.
 */

const WOOD = ["#8a5a34", "#7b4f2d", "#97663c"];
const DARK_WOOD = "#4f3423";
const STONE = ["#a49d90", "#958e82", "#b2ab9d"];
const CREAM = ["#f4e6c4", "#eddcb6", "#f8edd2"];
const ROOF = ["#b9473c", "#a83d34", "#c55446"];
const TEAL = ["#3f9c9b", "#368b8a", "#49abaa"];
const STEEL = "#c9d0d3";
const GREY = "#6d7478";
const ASPHALT = ["#6e6c70", "#67656a", "#747277"];
const PAVING = ["#cdb68c", "#c3ab80", "#d6c199"];
const GOLD = "#f2bb35";
const RED = "#d9453d";
const LIT = "#ffd98a";
const PINK = "#ff7fa6";
const SKY = "#8ff2ee";
const WHITE = "#fbf6ea";
const RUBBER = "#2f2f35";

/** Les teintes des quatre jardins : la dalle, son bord, sa flèche au sol */
export const GARDEN_LOOKS = [
  { floor: ["#b3aea2", "#a49f93"], rim: "#6f7a5c", mark: "#a5e08a" },
  { floor: ["#a48bbd", "#977db1"], rim: "#d8473f", mark: "#f0e2ff" },
  { floor: ["#b9d667", "#adcb5c"], rim: "#d9b44a", mark: "#ffe08a" },
  { floor: ["#e6c98c", "#dcbd7e"], rim: "#b5673f", mark: "#ffc07a" },
] as const;

export const HALO_TINTS = {
  warm: new Color("#ffb95c"),
  pink: new Color("#ff7da8"),
  teal: new Color("#6ff0e6"),
  leaf: new Color("#a9f08c"),
  violet: new Color("#c39bff"),
} as const;
/** Les filets d'air des souffleries */
export const AIR_TINTS = ["#d6f7c9", "#e6d5ff", "#fff0c4", "#ffe2bd"].map(
  (one) => new Color(one)
);

const { cos, sin, PI } = Math;

/** Ce que `draw` pose à l'origine, tourné puis posé là */
function set(
  b: LowPolyBuilder,
  draw: () => void,
  u: number,
  v: number,
  turn = 0,
  size = 1,
  z = 0
) {
  const from = b.vertexCount;
  draw();
  if (size !== 1) {
    b.resize(from, size);
  }
  b.turn(from, [0, 0, 0], turn);
  b.shift(from, u, v);
  b.lift(from, z);
}

/** Un rond à plat, par parts de deux teintes ; `from` : un anneau */
function round(
  b: LowPolyBuilder,
  [u, v]: readonly [number, number],
  [from, to]: readonly [number, number],
  z: number,
  sides: number,
  colors: readonly string[]
) {
  const at = (k: number, r: number): Vec => {
    const a = (k / sides) * PI * 2;
    return [u + cos(a) * r, v + sin(a) * r, z];
  };
  for (let k = 0; k < sides; k++) {
    const color = pick(colors, k);
    if (from > 0) {
      quad(b, [at(k, from), at(k, to), at(k + 1, to), at(k + 1, from)], color);
    } else {
      b.tri([u, v, z], at(k, to), at(k + 1, to), color);
    }
  }
}

const plate = (
  b: LowPolyBuilder,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  z: number,
  color: string
) =>
  quad(
    b,
    [
      [u0, v0, z],
      [u1, v0, z],
      [u1, v1, z],
      [u0, v1, z],
    ],
    color
  );

// ---- Le poteau et ses flèches ----

/** Une flèche, sa queue contre le mât, vers +x : son nom des deux côtés */
function arrow(b: LowPolyBuilder, one: Arrow, far: boolean) {
  const long = arrowLong(one);
  const [h, t] = [ARROW.tall / 2, ARROW.thick / 2];
  const shape: (readonly [number, number])[] = [
    [4, h],
    [long - 13, h],
    [long - 13, h + 5],
    [long + 4, 0],
    [long - 13, -h - 5],
    [long - 13, -h],
    [4, -h],
    [11, 0],
  ];
  const dark = `#${new Color(one.color).multiplyScalar(0.72).getHexString()}`;
  for (const s of [-1, 1]) {
    const at = ([x, z]: readonly [number, number]): Vec => [x, s * t, z];
    const mid: Vec = [long * 0.5, s * t, 0];
    for (const k of shape.keys()) {
      b.tri(mid, at(shape[k]), at(shape[(k + 1) % 8]), one.color, true);
    }
  }
  for (const k of shape.keys()) {
    const [[x0, z0], [x1, z1]] = [shape[k], shape[(k + 1) % 8]];
    quad(
      b,
      [
        [x0, -t, z0],
        [x1, -t, z1],
        [x1, t, z1],
        [x0, t, z0],
      ],
      dark
    );
  }
  if (far) {
    return;
  }
  // (un filet clair en haut et en bas, le nom)
  const mid = long / 2 - 1;
  for (const s of [-1, 1]) {
    const face = s * (t + 0.25);
    write(b, one.text, PIXEL, one.ink, (x, z) => [
      mid - s * x,
      face,
      z - (one.text.match(/[ÉÔ]/) ? 1.4 : 0),
    ]);
    for (const z of [-h + 1, h - 1.8]) {
      quad(
        b,
        [
          [14, face, z],
          [long - 14, face, z],
          [long - 14, face, z + 0.8],
          [14, face, z + 0.8],
        ],
        one.ink
      );
    }
  }
  // (l'ampoule de sa pointe)
  b.blob([long + 4, 0, 0], 2.2, 2.2, LIT, 0, true);
}

function post(b: LowPolyBuilder, far: boolean) {
  const { r, base, tall } = POST;
  const sides = far ? 5 : 8;
  if (!far) {
    // Son socle de pierres, un banc de bois autour
    b.prism([0, 0, -6], [0, 0, 7], base, base - 1.5, 10, STONE[1], STONE[0]);
    b.prism([0, 0, 7], [0, 0, 16], base - 5, r + 2, 10, STONE[2], STONE[0]);
    // (les haubans)
    for (let k = 0; k < 4; k++) {
      const a = PI / 4 + (k * PI) / 2;
      b.prism(
        [cos(a) * r, sin(a) * r, 60],
        [cos(a) * (base - 2), sin(a) * (base - 2), 8],
        0.5,
        0.5,
        4,
        GREY
      );
    }
  }
  // Le mât : des tronçons peints, blanc et rouge, plus fins vers le haut
  const cuts = far ? 5 : 11;
  for (let k = 0; k < cuts; k++) {
    const at = (n: number) => 10 + ((tall - 10) * n) / cuts;
    const wide = (n: number) => r - (n / cuts) * 3.4;
    b.prism(
      [0, 0, at(k)],
      [0, 0, at(k + 1)],
      wide(k),
      wide(k + 1),
      sides,
      k % 2 ? RED : WHITE
    );
    if (!far) {
      b.prism(
        [0, 0, at(k + 1) - 0.8],
        [0, 0, at(k + 1) + 0.8],
        wide(k + 1) + 0.9,
        wide(k + 1) + 0.9,
        sides,
        GOLD
      );
    }
  }
  for (const one of ARROWS) {
    set(b, () => arrow(b, one, far), 0, 0, arrowTurn(one), 1, one.z);
  }
  // La hune de la girouette : ses quatre bras, une boule de verre
  const top = tall - 26;
  b.prism([0, 0, top], [0, 0, top + 4], 11, 14, sides, DARK_WOOD, WOOD[2]);
  if (!far) {
    for (let k = 0; k < 4; k++) {
      const a = -TURN_ARMS + (k * PI) / 2;
      b.prism(
        [0, 0, top + 12],
        [cos(a) * 24, sin(a) * 24, top + 12],
        0.9,
        0.7,
        4,
        GOLD
      );
      b.blob([cos(a) * 25, sin(a) * 25, top + 12], 2.4, 2.4, GOLD, 0);
    }
  }
}
/** (les bras de la girouette montrent le vrai nord : le relais est tourné) */
const TURN_ARMS = 0.2339;

/** La girouette : un coq au volant de son kart, le nez vers +x ; elle tourne au sommet */
export const vaneModel = () =>
  lowPoly((b) => {
    b.prism([0, 0, -2], [0, 0, 12], 1.3, 1, 6, GREY);
    // La flèche dessous
    b.box([-4, 0, 11], 62, 1.6, 2.2, 0, GOLD);
    b.prism([27, 0, 12.1], [42, 0, 12.1], 5.5, 0.2, 4, GOLD);
    for (const z of [-1, 1]) {
      b.tri([-34, 0, 12.1], [-46, 0, 12.1 + z * 9], [-26, 0, 12.1], GOLD, true);
    }
    // Le kart
    b.box([0, 0, 17], 34, 11, 5.5, 0, RED);
    b.box([15, 0, 17], 9, 8, 3.5, 0, "#ef6a5c");
    b.box([-13, 0, 22], 5, 10, 8, 0, "#a8322c");
    for (const x of [-11, 11]) {
      for (const y of [-1, 1]) {
        b.prism([x, y * 5.5, 17], [x, y * 9, 17], 4.6, 4.6, 9, RUBBER, STEEL);
      }
    }
    // Le coq
    b.blob([-3, 0, 27], 6.5, 6.8, WHITE, 0.08);
    b.prism([0, 0, 29], [4, 0, 38], 4, 2.6, 7, WHITE);
    b.blob([5, 0, 40], 3.7, 3.7, WHITE, 0.05);
    b.prism([8, 0, 39.6], [12.5, 0, 38.8], 1.5, 0.1, 4, GOLD);
    for (const [x, z, h] of [
      [2.2, 42.5, 4],
      [4.8, 43.2, 5],
      [7, 42.4, 3.6],
    ]) {
      b.prism([x, 0, z], [x - 0.6, 0, z + h], 1.6, 0.4, 4, RED);
    }
    b.prism([7.4, 0, 37.6], [7.6, 0, 34.4], 1.2, 0.5, 4, RED);
    for (const s of [-1, 1]) {
      b.box([7.4, s * 2.2, 40.4], 1.3, 0.6, 1.3, 0, RUBBER);
    }
    for (const [k, color] of [TEAL[0], GOLD, RED].entries()) {
      const a = 0.5 + k * 0.42;
      quad(
        b,
        [
          [-6, 0, 27 + k],
          [-8 - cos(a) * 14, 0, 29 + sin(a) * 15],
          [-13 - cos(a) * 11, 0, 25 + sin(a) * 17],
          [-9, 0, 25 + k],
        ],
        color
      );
    }
  }, 41);

// ---- La cour et les jardins ----

function court(b: LowPolyBuilder) {
  // Une rose des vents : la dalle, un anneau, une étoile à huit branches
  round(b, [0, 0], [POST.base - 2, COURT_R], 0.18, 32, PAVING);
  round(b, [0, 0], [COURT_R - 6, COURT_R - 2], 0.3, 32, [TEAL[1]]);
  round(b, [0, 0], [40, 42.5], 0.3, 32, [TEAL[1]]);
  for (let k = 0; k < 8; k++) {
    const a = (k * PI) / 4;
    const [far, wide] = k % 2 ? [72, 0.2] : [50, 0.34];
    const at = (r: number, t: number): Vec => [cos(t) * r, sin(t) * r, 0.42];
    b.tri(at(16, a), at(29, a - wide), at(far, a), k % 2 ? TEAL[0] : RED);
    b.tri(at(16, a), at(far, a), at(29, a + wide), k % 2 ? TEAL[2] : "#ef7a62");
  }
  for (const [k, { way }] of WINDS.entries()) {
    const look = GARDEN_LOOKS[k];
    const mid = [way[0] * GARDEN.at, way[1] * GARDEN.at] as const;
    round(b, mid, [0, GARDEN.r], 0.22, 24, look.floor);
    round(b, mid, [GARDEN.r - 3.5, GARDEN.r], 0.36, 24, [look.rim, WHITE]);
    round(b, mid, [15, 18], 0.36, 20, [look.mark]);
    // (des chevrons, de la soufflerie au jardin)
    const from = b.vertexCount;
    for (let n = 0; n < 3; n++) {
      const x = BLOWER.at + BLOWER.r + 8 + n * 11;
      for (const s of [1, -1]) {
        quad(
          b,
          [
            [x + 6, 0, 0.46],
            [x + 1, 0, 0.46],
            [x - 5, s * 8, 0.46],
            [x, s * 8, 0.46],
          ],
          look.mark
        );
      }
    }
    b.turn(from, [0, 0, 0], Math.atan2(way[1], way[0]));
    // Son anneau d'acier, sa grille, au ras du sol
    const at = [way[0] * BLOWER.at, way[1] * BLOWER.at] as const;
    round(b, at, [0, BLOWER.r - 1], 0.34, 16, ["#2c3338", "#252b30"]);
    round(b, at, [BLOWER.r - 2, BLOWER.r + 1.5], 0.62, 16, [STEEL, look.rim]);
    // (sa manche à air, au bord du jardin)
    const [u, v] = sockAt(WINDS[k]);
    b.prism([u, v, -3], [u, v, SOCK.tall], 0.9, 0.6, 6, WHITE);
    b.blob([u, v, SOCK.tall + 0.8], 1.4, 1.4, GOLD, 0);
    greenery(b, k, mid, way);
  }
}

/** Ce qui pousse autour de chaque jardin, du côté du dehors */
function greenery(
  b: LowPolyBuilder,
  k: number,
  [u, v]: readonly [number, number],
  way: readonly [number, number]
) {
  const out = Math.atan2(way[1], way[0]);
  for (let n = 0; n < 15; n++) {
    const a = out + ((n - 7) / 7) * 1.75 + jitter(n, k, 3) * 0.08;
    const r = GARDEN.r + 5 + 5 * Math.abs(jitter(n, k, 7));
    const size = 0.75 + 0.5 * Math.abs(jitter(n, k, 11));
    set(b, () => plant(b, k, n), u + cos(a) * r, v + sin(a) * r, a * 3, size);
  }
}

function plant(b: LowPolyBuilder, k: number, n: number) {
  switch (k) {
    case 0: {
      // L'est : rochers moussus, fougères
      if (n % 2) {
        b.blob([0, 0, 1], 4.4, 4, pick(STONE, n), 0.3);
      } else {
        for (let f = 0; f < 6; f++) {
          const a = (f * PI) / 3;
          b.tri(
            [cos(a + 0.4), sin(a + 0.4), 0],
            [cos(a - 0.4), sin(a - 0.4), 0],
            [cos(a) * 5, sin(a) * 5, 4],
            f % 2 ? "#4f9a4a" : "#3f8440",
            true
          );
        }
      }

      break;
    }
    case 1: {
      // Le nord : des champignons
      const cap = ["#d8473f", "#8f62c4", "#e58b3a"][n % 3];
      b.prism([0, 0, -1], [0, 0, 6], 1.5, 1.1, 6, WHITE);
      b.prism([0, 0, 5.4], [0, 0, 8], 4.6, 3, 8, cap);
      b.prism([0, 0, 8], [0, 0, 9.6], 3, 0.6, 8, cap);
      for (const a of [0.4, 2.3, 4.4]) {
        b.box([cos(a) * 3, sin(a) * 3, 7.1], 1.2, 1.2, 0.9, a, WHITE);
      }

      break;
    }
    case 2: {
      // L'ouest : des fleurs des prés, en touffes
      for (let f = 0; f < 5; f++) {
        const [x, y] = [jitter(n, f, 21) * 4, jitter(f, n, 22) * 4];
        const tall = 3.4 + jitter(f, n, 23);
        b.prism([x, y, 0], [x, y, tall], 0.25, 0.2, 3, "#5d9a3f");
        b.prism(
          [x, y, tall - 0.3],
          [x, y, tall + 0.7],
          0.5,
          1.4,
          6,
          ["#f5d04a", "#e8607a", "#fbf6ea", "#6d8fe0"][(n + f) % 4]
        );
      }

      break;
    }
    default:
      if (n % 3 === 0) {
        // Le sud : cactus et cailloux
        b.prism([0, 0, -1], [0, 0, 11], 1.9, 1.5, 7, "#5f9a55");
        b.blob([0, 0, 11], 1.6, 1.4, "#6daa60", 0.05);
        b.prism([0, 0, 5], [4, 0, 5.4], 1, 1, 5, "#5f9a55");
        b.prism([4, 0, 5], [4, 0, 9], 1.05, 0.7, 5, "#6daa60");
      } else {
        b.blob([0, 0, 0.6], 3, 2.6, n % 2 ? "#c98a58" : "#b87748", 0.32);
      }
  }
}

/** Les pales d'une soufflerie, à plat ; elles tournent sous la grille */
export const bladesModel = () =>
  lowPoly((b) => {
    for (let k = 0; k < 5; k++) {
      const a = (k * PI * 2) / 5;
      quad(
        b,
        [
          [cos(a) * 2, sin(a) * 2, 0],
          [cos(a) * 11.5, sin(a) * 11.5, 0],
          [cos(a + 0.62) * 11.5, sin(a + 0.62) * 11.5, 0],
          [cos(a + 0.8) * 2, sin(a + 0.8) * 2, 0],
        ],
        k % 2 ? "#8fa3aa" : "#a7bac0"
      );
    }
    round(b, [0, 0], [0, 3], 0.06, 8, [GOLD]);
  }, 43);

/** Une manche à air rayée, vers +x, depuis son mât */
export const sockModel = () =>
  lowPoly((b) => {
    for (let k = 0; k < 5; k++) {
      const [x0, x1] = [k * 4.4, (k + 1) * 4.4];
      const wide = (x: number) => 3.3 - x * 0.085;
      b.prism(
        [x0 + 0.8, 0, -x0 * 0.09],
        [x1 + 0.8, 0, -x1 * 0.09],
        wide(x0),
        wide(x1),
        8,
        k % 2 ? WHITE : RED
      );
    }
  }, 44);
/** La lanterne d'un jardin gagné, sous la boule de son mât */
export const lanternModel = () =>
  lowPoly((b) => {
    b.blob([0, 0, 0], 2.6, 3, LIT, 0, true);
    b.prism([0, 0, 2.6], [0, 0, 4], 1.8, 0.8, 6, GREY);
  }, 45);

// ---- L'auberge ----

/** Un toit à deux pans (faîte le long de x), débordant */
function gable(
  b: LowPolyBuilder,
  [w, d]: readonly [number, number],
  z: number,
  rise: number,
  colors: readonly string[],
  wall: string
) {
  const over = 3;
  const eave = z - (rise * over) / d;
  const strips = 4;
  for (const s of [-1, 1]) {
    for (let k = 0; k < strips; k++) {
      const at = (t: number): [number, number] => [
        s * (d + over) * (1 - t),
        eave + (rise + z - eave) * t,
      ];
      const [[y0, z0], [y1, z1]] = [at(k / strips), at((k + 1) / strips)];
      quad(
        b,
        [
          [-w - over, y0, z0 + 0.7],
          [w + over, y0, z0 + 0.7],
          [w + over, y1, z1],
          [-w - over, y1, z1],
        ],
        pick(colors, k)
      );
      // (la tranche du rang suivant)
      quad(
        b,
        [
          [-w - over, y1, z1],
          [w + over, y1, z1],
          [w + over, y1, z1 + 0.7],
          [-w - over, y1, z1 + 0.7],
        ],
        colors[1]
      );
    }
    b.tri([s * w, -d, z], [s * w, d, z], [s * w, 0, z + rise], wall, true);
  }
}

/** Une fenêtre allumée sur une façade (`s` : du côté +v ou -v) */
function pane(
  b: LowPolyBuilder,
  x: number,
  face: number,
  s: number,
  z: number,
  [w, h]: readonly [number, number] = [5.4, 6]
) {
  const y = face + s * 0.35;
  b.box([x, face, z - 0.7], w + 1.6, 0.9, h + 1.4, 0, DARK_WOOD);
  quad(
    b,
    [
      [x - w / 2, y + s * 0.15, z],
      [x + w / 2, y + s * 0.15, z],
      [x + w / 2, y + s * 0.15, z + h],
      [x - w / 2, y + s * 0.15, z + h],
    ],
    LIT
  );
  // (éclairée : un ton de lampe, puis la croisée)
  for (const [x0, x1, z0, z1] of [
    [x - w / 2 + 0.3, x - 0.3, z + 0.3, z + h - 0.3],
    [x + 0.3, x + w / 2 - 0.3, z + 0.3, z + h - 0.3],
  ]) {
    const at = (px: number, pz: number): Vec => [px, y + s * 0.3, pz];
    b.tri(at(x0, z0), at(x1, z0), at(x1, z1), LIT, true, true);
    b.tri(at(x0, z0), at(x1, z1), at(x0, z1), LIT, true, true);
  }
}

function inn(b: LowPolyBuilder, far: boolean) {
  const {
    half: [w, d],
  } = INN;
  const [low, high] = [17, 34];
  b.box([0, 0, -8], w * 2, d * 2, 8 + low, 0, STONE[0]);
  b.box([0, 0, low], w * 2 + 4, d * 2 + 3, high - low, 0, CREAM[0]);
  gable(b, [w + 2, d + 1.5], high, 21, ROOF, CREAM[1]);
  // Les cheminées
  for (const [x, y, h] of [
    [-27, 6, 62],
    [30, -5, 58],
  ]) {
    b.box([x, y, high], 6, 6, h - high, 0, STONE[1]);
    b.box([x, y, h], 7.4, 7.4, 2, 0, STONE[2]);
  }
  // L'enseigne sur le toit, lue de la cour et de la route
  const sign = high + 24;
  b.box([0, 0, sign], 72, 2.4, 16, 0, "#3a2640");
  for (const x of [-26, 26]) {
    b.box([x, 0, high + 14], 1.6, 1.6, 12, 0, GREY);
  }
  if (far) {
    return;
  }
  for (const s of [-1, 1]) {
    const at = (x: number, z: number): Vec => [-s * x, s * 1.5, sign + 8 + z];
    write(b, "AUBERGE", 1.55, PINK, at, true);
    for (const z of [-7.2, 6.8]) {
      const p = [at(-34, z), at(34, z), at(34, z + 0.7), at(-34, z + 0.7)];
      b.tri(p[0], p[1], p[2], LIT, true, true);
      b.tri(p[0], p[2], p[3], LIT, true, true);
    }
  }
  // Les colombages de l'étage
  for (const s of [-1, 1]) {
    const face = s * (d + 1.7);
    for (const z of [low, high - 1.6]) {
      b.box([0, face, z], w * 2 + 5, 0.9, 1.6, 0, DARK_WOOD);
    }
    for (let k = 0; k <= 8; k++) {
      const x = -w - 1.4 + (k * (2 * w + 2.8)) / 8;
      b.box([x, face, low], 1.5, 0.9, high - low, 0, DARK_WOOD);
    }
    for (const k of [0, 2, 5, 7]) {
      const x = -w - 1.4 + ((k + 0.5) * (2 * w + 2.8)) / 8;
      pane(b, x, face, s, low + 5);
      // (sa jardinière)
      b.box([x, face + s * 1.6, low + 2.7], 7.4, 2, 1.5, 0, WOOD[0]);
      for (let f = -2; f <= 2; f++) {
        b.blob(
          [x + f * 1.5, face + s * 1.7, low + 4.6],
          0.95,
          0.9,
          f % 2 ? "#e8607a" : "#5d9a3f",
          0.1
        );
      }
    }
    for (const x of [-30, -18, 18, 30]) {
      pane(b, x, s * d, s, 5, [6.4, 7]);
    }
    // La porte, son perron, sa marquise
    b.box([0, s * d, 0], 11, 1, 11, 0, DARK_WOOD);
    b.box([0, s * (d + 0.3), 0], 8.4, 1, 9.4, 0, TEAL[0]);
    b.box([0, s * (d + 3), -0.5], 13, 6, 1, 0, STONE[2]);
    quad(
      b,
      [
        [-9, s * d, 14.2],
        [9, s * d, 14.2],
        [9, s * (d + 7), 11.8],
        [-9, s * (d + 7), 11.8],
      ],
      RED
    );
    for (const x of [-8, 8]) {
      b.prism(
        [x, s * (d + 6.6), 0],
        [x, s * (d + 6.6), 11.8],
        0.5,
        0.5,
        5,
        WOOD[1]
      );
      b.blob([x, s * (d + 2), 9.4], 1, 1.3, LIT, 0, true);
    }
  }
  // Les pignons : une fenêtre ronde chacun
  for (const s of [-1, 1]) {
    b.prism(
      [s * (w + 2), 0, high + 8],
      [s * (w + 2.8), 0, high + 8],
      3.6,
      3.6,
      10,
      DARK_WOOD,
      LIT
    );
  }
}

function wing(b: LowPolyBuilder, far: boolean) {
  const {
    half: [w, d],
    tall,
  } = INN_WING;
  b.box([0, 0, -8], w * 2, d * 2, 8 + tall - 5, 0, CREAM[2]);
  quad(
    b,
    [
      [-w - 2, -d - 2, tall - 7],
      [w, -d - 2, tall + 3],
      [w, d + 2, tall + 3],
      [-w - 2, d + 2, tall - 7],
    ],
    ROOF[1]
  );
  if (!far) {
    // (des tonneaux et le bois de la cuisine)
    for (const [x, y] of [
      [-4, d + 3],
      [2, d + 3.4],
    ]) {
      b.prism([x, y, 0], [x, y, 5.4], 2, 2, 8, WOOD[0], WOOD[2]);
      b.prism([x, y, 2], [x, y, 3], 2.25, 2.25, 8, GREY);
    }
    for (let k = 0; k < 9; k++) {
      const [row, n] = k < 5 ? [0, k] : [1, k - 4.5];
      b.prism(
        [-w - 1.4, -9 + n * 2.3, 1.1 + row * 2],
        [-w - 6, -9 + n * 2.3, 1.1 + row * 2],
        1.1,
        1.1,
        6,
        pick(WOOD, k),
        "#d9b98a"
      );
    }
  }
}

// ---- La station et le garage ----

function canopy(b: LowPolyBuilder, far: boolean) {
  const {
    half: [w, d],
    tall,
  } = CANOPY;
  // Un toit en ailes, relevé aux bords, sa tranche lumineuse
  for (const s of [-1, 1]) {
    const lift = 5.5;
    quad(
      b,
      [
        [-w, 0, tall],
        [w, 0, tall],
        [w, s * d, tall + lift],
        [-w, s * d, tall + lift],
      ],
      TEAL[0]
    );
    quad(
      b,
      [
        [-w, 0, tall - 2],
        [w, 0, tall - 2],
        [w, s * d, tall + lift - 1.4],
        [-w, s * d, tall + lift - 1.4],
      ],
      WHITE
    );
    b.box([0, s * d, tall + lift - 2.4], w * 2, 1.4, 4.4, 0, WHITE);
    for (const x of [-w, w]) {
      quad(
        b,
        [
          [x, 0, tall - 2],
          [x, s * d, tall + lift - 1.6],
          [x, s * d, tall + lift + 1],
          [x, 0, tall],
        ],
        RED
      );
    }
    if (far) {
      continue;
    }
    const face = s * (d + 0.95);
    const p: Vec[] = [
      [-w, face, tall + lift - 1],
      [w, face, tall + lift - 1],
      [w, face, tall + lift + 0.6],
      [-w, face, tall + lift + 0.6],
    ];
    b.tri(p[0], p[1], p[2], SKY, true, true);
    b.tri(p[0], p[2], p[3], SKY, true, true);
    // (deux rampes de néon dessous)
    const [y, z] = [s * 11, tall + 0.3];
    b.tri(
      [-w + 6, y, z],
      [w - 6, y, z],
      [w - 6, y + s * 1.6, z],
      WHITE,
      true,
      true
    );
    b.tri(
      [-w + 6, y, z],
      [w - 6, y + s * 1.6, z],
      [-w + 6, y + s * 1.6, z],
      WHITE,
      true,
      true
    );
  }
  // « PLEIN GAZ », un panneau debout sur le faîte, lu des deux côtés
  b.box([0, 0, tall + 5], 76, 2.4, 14, 0, WHITE);
  for (const x of [-28, 28]) {
    b.box([x, 0, tall - 1], 1.6, 1.6, 6, 0, GREY);
  }
  if (!far) {
    b.box([0, 0, tall + 19], 78, 3.4, 1.4, 0, RED);
    b.box([0, 0, tall + 4], 78, 3.4, 1.4, 0, RED);
    for (const s of [-1, 1]) {
      write(
        b,
        "PLEIN GAZ",
        1.3,
        RED,
        (x, z) => [-s * x, s * 1.5, tall + 12.2 + z],
        true
      );
    }
  }
}

function station(b: LowPolyBuilder, far: boolean) {
  set(b, () => canopy(b, far), CANOPY.u, CANOPY.v);
  for (const [u, v] of CANOPY_LEGS) {
    b.prism([u, v, -4], [u, v, CANOPY.tall], 1.8, 1.8, far ? 4 : 8, WHITE);
  }
  if (far) {
    return;
  }
  // La dalle, son îlot, ses trois pompes
  const { u, v, half } = CANOPY;
  for (let k = 0; k < 5; k++) {
    const [a, c] = [k, k + 1].map((n) => u - half[0] - 14 + (n * 116) / 5);
    plate(b, a, v - 27, c, v + 27, 0.2, pick(ASPHALT, k));
  }
  plate(b, u - 32, v - 3.4, u + 32, v + 3.4, 0.5, "#d9d4c6");
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const x = u - 36 + k * 12;
      plate(b, x, v + s * 21 - 0.6, x + 7, v + s * 21 + 0.6, 0.4, WHITE);
    }
  }
  for (const [k, [pu, pv]] of PUMPS.entries()) {
    set(b, () => pump(b, k), pu, pv);
  }
  // (un râtelier de pneus, un seau, des bidons, au bout de l'îlot)
  for (let k = 0; k < 4; k++) {
    b.prism(
      [-187, -190, k * 1.9],
      [-187, -190, k * 1.9 + 1.8],
      3.2,
      3.2,
      10,
      RUBBER,
      GREY
    );
  }
}

function pump(b: LowPolyBuilder, k: number) {
  const color = [RED, GOLD, TEAL[0]][k];
  b.box([0, 0, 0], 5.6, 4.4, 9, 0, color);
  b.box([0, 0, 9], 4.6, 3.6, 1, 0, WHITE);
  b.blob([0, 0, 12.4], 2.6, 2.6, LIT, 0, true);
  for (const s of [-1, 1]) {
    b.box([0, s * 2.2, 5], 3.8, 0.4, 2.8, 0, WHITE);
    b.box([0, s * 2.45, 6.4], 2.6, 0.2, 0.8, 0, RUBBER);
    b.box([0, s * 2.3, 1.4], 3.6, 0.4, 2, 0, "#fff1d6");
    // (le tuyau, son pistolet)
    b.prism([2.9, s, 7.4], [4.4, s * 1.4, 3.4], 0.35, 0.35, 4, RUBBER);
    b.prism([4.4, s * 1.4, 3.4], [3.2, s * 2, 5.8], 0.35, 0.35, 4, RUBBER);
  }
}

function garage(b: LowPolyBuilder, far: boolean) {
  const {
    half: [w, d],
    tall,
  } = GARAGE;
  for (const s of [-1, 1]) {
    b.box(
      [s * (w - GARAGE_WALL / 2), 0, -8],
      GARAGE_WALL,
      d * 2,
      8 + tall - 3,
      0,
      CREAM[1]
    );
    // (une bande peinte)
    b.box([s * w, 0, 3], 0.6, d * 2 + 0.2, 3.4, 0, TEAL[1]);
  }
  // Un toit rond de tôle
  const cuts = far ? 4 : 8;
  for (let k = 0; k < cuts; k++) {
    const at = (n: number): [number, number] => {
      const a = (n / cuts) * PI;
      return [-cos(a) * (w + 1.5), tall - 4 + sin(a) * 11];
    };
    const [[x0, z0], [x1, z1]] = [at(k), at(k + 1)];
    quad(
      b,
      [
        [x0, -d - 2, z0],
        [x0, d + 2, z0],
        [x1, d + 2, z1],
        [x1, -d - 2, z1],
      ],
      k % 2 ? "#a9b4b8" : "#98a4a9"
    );
    for (const s of [-1, 1]) {
      // (le tympan, au-dessus de la porte)
      quad(
        b,
        [
          [x0, s * d, tall - 6],
          [x1, s * d, tall - 6],
          [x1, s * d, z1],
          [x0, s * d, z0],
        ],
        CREAM[k % 2]
      );
    }
  }
  if (far) {
    return;
  }
  plate(
    b,
    -w + GARAGE_WALL,
    -d - 14,
    w - GARAGE_WALL,
    d + 14,
    0.24,
    ASPHALT[1]
  );
  for (const s of [-1, 1]) {
    // L'enseigne, le volet roulé dessous
    write(b, "GARAGE", 0.98, RED, (x, z) => [
      -s * x,
      s * (d + 0.6),
      tall + 1.4 + z,
    ]);
    b.prism(
      [-w + 4, s * d, tall - 6],
      [w - 4, s * d, tall - 6],
      1.7,
      1.7,
      8,
      STEEL
    );
    b.box([0, s * (d - 3), tall - 7.4], 12, 1, 1, 0, GREY);
    b.tri(
      [-6, s * (d - 3) - 0.8, tall - 7.6],
      [6, s * (d - 3) - 0.8, tall - 7.6],
      [6, s * (d - 3) + 0.8, tall - 7.6],
      WHITE,
      true,
      true
    );
    // Contre les murs : l'établi, les pneus, les affiches
    const x = s * (w - GARAGE_WALL - 1.4);
    b.box([x, -6, 0], 2.8, 14, 4.6, 0, WOOD[0]);
    b.box([x, -6, 4.6], 3.2, 15, 0.7, 0, STEEL);
    b.box([x + s, -6, 7], 0.6, 11, 5, 0, WOOD[2]);
    for (const y of [-10, -7.5, -5, -2.5]) {
      b.box([x + s * 0.6, y, 8], 0.5, 0.7, 3, 0, y % 5 ? RED : STEEL);
    }
    for (let k = 0; k < 3; k++) {
      b.prism(
        [x + s * 0.6, 8, k * 1.6],
        [x + s * 0.6, 8, k * 1.6 + 1.5],
        2,
        2,
        9,
        RUBBER,
        GREY
      );
    }
    for (const [y, color] of [
      [-18, GOLD],
      [16, TEAL[2]],
    ] as const) {
      b.box([x + s * 1.2, y, 6], 0.4, 6, 8, 0, color);
    }
  }
}

/** Le parking : ses places peintes */
function bays(b: LowPolyBuilder) {
  for (let k = 0; k < 6; k++) {
    plate(b, -302, -86 + k * 28, -234, -58 + k * 28, 0.2, pick(ASPHALT, k));
  }
  for (const [u0, u1] of [
    [-300, -276],
    [-263, -239],
  ]) {
    for (let k = 0; k <= 6; k++) {
      const v = -84 + k * 20;
      if (v < 40) {
        plate(b, u0, v - 0.5, u1, v + 0.5, 0.38, WHITE);
      }
    }
  }
}

function totem(b: LowPolyBuilder, far: boolean) {
  const { half: w, tall } = TOTEM;
  for (const x of [-w + 6, w - 6]) {
    b.prism([x, 0, -5], [x, 0, tall + 6], 1.6, 1.3, far ? 4 : 7, WHITE);
  }
  b.box([0, 0, 34], w * 2, 3.4, 28, 0, "#3a2640");
  // Une grande flèche courbée vers la cour (+v : lue des deux côtés)
  if (far) {
    return;
  }
  b.box([0, 0, 62], w * 2 + 2, 4.4, 2, 0, GOLD);
  b.box([0, 0, 32], w * 2 + 2, 4.4, 2, 0, GOLD);
  for (const s of [-1, 1]) {
    const y = s * 2;
    write(b, "RELAIS", 1.5, PINK, (x, z) => [-s * x, y, 53.5 + z], true);
    write(b, "DES 4 VENTS", 0.82, SKY, (x, z) => [-s * x, y, 41 + z], true);
    // (des ampoules tout autour)
    for (let k = 0; k < 10; k++) {
      const x = -w + 3 + (k * (2 * w - 6)) / 9;
      for (const z of [63, 33]) {
        b.box([x, s * 2.5, z - 0.6], 1.3, 0.7, 1.3, 0, LIT);
        b.tri(
          [x - 0.8, s * 2.95, z - 0.8],
          [x + 0.8, s * 2.95, z - 0.8],
          [x, s * 2.95, z + 0.8],
          LIT,
          true,
          true
        );
      }
    }
  }
  // Un massif de fleurs à son pied
  for (let k = 0; k < 13; k++) {
    const [x, y] = [-w + 2 + k * 4.7, jitter(k, 2, 5) * 2.5];
    b.blob([x, y, 1.2], 2.2, 2, k % 3 ? "#5d9a3f" : "#e8607a", 0.2);
  }
}

function terrace(b: LowPolyBuilder) {
  for (let k = 0; k < 7; k++) {
    plate(b, 64 + k * 12, -152, 76 + k * 12, -128, 0.24, pick(WOOD, k));
  }
  for (const [k, [u, v]] of TABLES.entries()) {
    const color = [RED, GOLD, TEAL[0], "#e8607a"][k];
    b.prism([u, v, 0], [u, v, 13], 0.35, 0.35, 5, WHITE);
    b.prism([u, v, 3.3], [u, v, 3.9], 2.7, 2.7, 9, WOOD[2]);
    for (let n = 0; n < 8; n++) {
      const at = (i: number): Vec => {
        const a = (i * PI) / 4;
        return [u + cos(a) * 6.6, v + sin(a) * 6.6, 10.6];
      };
      b.tri(at(n), at(n + 1), [u, v, 13.4], n % 2 ? WHITE : color, true);
    }
    for (const a of [0.5, 3.6]) {
      b.prism(
        [u + cos(a) * 4.3, v + sin(a) * 4.3, 0],
        [u + cos(a) * 4.3, v + sin(a) * 4.3, 2],
        1,
        1,
        6,
        color
      );
    }
  }
}

/** Une éolienne de ferme : ses quatre pieds, ses croisillons, son abreuvoir */
function millTower(b: LowPolyBuilder, far: boolean) {
  const foot = 3.2;
  const top = MILL_TALL;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    b.prism(
      [sx * foot, sy * foot, -5],
      [sx * 0.8, sy * 0.8, top],
      0.6,
      0.45,
      4,
      WOOD[1]
    );
  }
  if (far) {
    return;
  }
  for (const z of [8, 19, 30]) {
    const [r, q] = [z, z + 9].map((h) => foot - ((foot - 0.8) * h) / top);
    for (const [ax, ay, bx, by] of [
      [-1, -1, 1, -1],
      [1, -1, 1, 1],
      [1, 1, -1, 1],
      [-1, 1, -1, -1],
    ]) {
      b.prism(
        [ax * r, ay * r, z],
        [bx * q, by * q, z + 9],
        0.28,
        0.28,
        3,
        WOOD[2]
      );
    }
  }
  b.prism([6.5, 0, 0], [6.5, 0, 2.6], 3.2, 3.4, 9, STEEL, "#5fa9c4");
}

/** Sa tête, vers +x : le carter, la queue ; ses ailes, à part : elles tournent autour de x */
export const millHeadModel = () =>
  lowPoly((b) => {
    b.box([0, 0, -1], 5, 2.4, 2.6, 0, GREY);
    b.box([-7, 0, 0], 11, 0.6, 0.6, 0, GREY);
    quad(
      b,
      [
        [-11, 0, -3],
        [-19, 0, -4.4],
        [-19, 0, 5],
        [-11, 0, 3.6],
      ],
      RED
    );
  }, 46);
export const millWheelModel = () =>
  lowPoly((b) => {
    for (let k = 0; k < 12; k++) {
      const a = (k * PI) / 6;
      const at = (r: number, t: number, x: number): Vec => [
        x,
        cos(t) * r,
        sin(t) * r,
      ];
      quad(
        b,
        [
          at(3.4, a, 0),
          at(12.5, a - 0.03, 0),
          at(12.5, a + 0.34, 1.6),
          at(3.4, a + 0.3, 1),
        ],
        k % 3 ? WHITE : RED
      );
    }
    b.prism([-0.6, 0, 0], [1.6, 0, 0], 1.6, 1.1, 8, GOLD);
  }, 47);

/** Un cerf-volant au bout de son fil : le pied du fil à l'origine, le fil vers +z */
export function kiteModel(look: number, long: number): BufferGeometry {
  const [one, two] = [
    [RED, GOLD],
    [TEAL[0], WHITE],
    ["#7d5bc0", "#ff9fbd"],
  ][look];
  return lowPoly((b) => {
    b.prism([0, 0, 0], [0, 0, long], 0.22, 0.22, 3, WHITE);
    const at = (x: number, y: number): Vec => [y * 0.35, x, long + y];
    const [top, left, right, low]: Vec[] = [
      at(0, 19),
      at(-13, 6),
      at(13, 6),
      at(0, -17),
    ];
    const mid = at(0, 6);
    for (const [p, q, color] of [
      [top, left, one],
      [top, right, two],
      [low, left, two],
      [low, right, one],
    ] as const) {
      b.tri(mid, p, q, color, true);
    }
    // Sa queue et ses nœuds
    let last = low;
    for (let k = 1; k < 8; k++) {
      const next: Vec = [
        low[0] - k * 5,
        low[1] + 4 * sin(k * 1.4),
        low[2] - k * 4.2,
      ];
      b.prism(last, next, 0.25, 0.25, 3, WHITE);
      for (const s of [-1, 1]) {
        b.tri(
          next,
          [next[0], next[1] + s * 3, next[2] + 1.6],
          [next[0], next[1] + s * 3, next[2] - 1.6],
          k % 2 ? one : two,
          true
        );
      }
      last = next;
    }
  }, 48 + look);
}

/** La boîte aux lettres, plantée au-dessus du terrier du facteur */
export function letterbox(b: LowPolyBuilder) {
  // (fermée de partout : rapetissé, on passe dessous)
  b.prism([-4.5, 9, -2], [-4.5, 9, 10], 0.7, 0.7, 5, WOOD[1]);
  b.box([-4.5, 9, 10], 5, 8, 4, 0, RED, true);
  b.prism([-4.5, 5, 14], [-4.5, 13, 14], 2.5, 2.5, 9, RED, RED, true);
  b.box([-4.5, 4.9, 11.6], 3, 0.3, 0.7, 0, RUBBER, true);
  b.box([-1.7, 11, 12.5], 0.4, 0.8, 5, 0, GOLD, true);
  b.box([-1.7, 10, 16], 0.4, 2.8, 1.8, 0, GOLD, true);
}
// ---- Tout ensemble ----

/** Le poteau, sa cour, les jardins */
export const crossModel = (far = false) =>
  lowPoly((b) => {
    post(b, far);
    if (!far) {
      court(b);
    }
  }, 51);

/** L'auberge, la station, le garage, les éoliennes */
export const housesModel = (far = false) =>
  lowPoly((b) => {
    set(b, () => inn(b, far), INN.u, INN.v);
    set(b, () => wing(b, far), INN_WING.u, INN_WING.v);
    station(b, far);
    set(b, () => garage(b, far), GARAGE.u, GARAGE.v);
    set(b, () => totem(b, far), TOTEM.u, TOTEM.v);
    for (const [k, [u, v]] of MILLS.entries()) {
      set(b, () => millTower(b, far), u, v, k * 0.4);
    }
  }, 52);

/** Ce qu'on ne voit que de près : la terrasse, le parking, les gens */
export const lifeModel = () =>
  lowPoly((b) => {
    terrace(b);
    bays(b);
    set(b, () => letterbox(b), ...LETTERBOX);
    for (const { u, v, turn, size, look } of [ROSALIE, GASTON, ...TRAVELLERS]) {
      set(b, () => villagerModel(b, look), u, v, turn, size);
    }
    for (const { at } of KITES) {
      b.prism([...at, -2], [...at, 2.4], 0.8, 0.6, 5, WOOD[0]);
    }
  }, 53);
