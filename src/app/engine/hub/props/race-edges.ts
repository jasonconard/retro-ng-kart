import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * Les bords de piste lisibles de nuit (`raceedge`, tools/hub/night_marks.py), en unités
 * de modèle (1,5 px de carte chacune), une variante un maillage (hub-props.ts
 * SPLIT_VARIANTS). Rien n'arrête un kart : pas de solide (island.ts).
 *
 * - `cyan`, `pink` : un liseré de néon au sol, le long de x (Neon Harbour) ;
 * - `left`, `right` : un panneau de flèches de néon, face à +y, vers la gauche ou la
 *   droite de qui le regarde ;
 * - `stake` : un piquet à neige orange, son réflecteur (Frost Peak) ;
 * - `stud` : un plot bas à deux feux ambrés (ses galeries).
 * - `rune` : une bordure basse à trait de lumière, le long de x, et sa borne gravée d'une rune
 *   (Valhalla) ;
 * - `fire` : un brasero de fer sur son socle de pierre (ses virages).
 */
export const RACE_EDGE = {
  bits: {
    cyan: 1,
    pink: 2,
    left: 4,
    right: 8,
    stake: 16,
    stud: 32,
    rune: 64,
    fire: 128,
  },
} as const;

type Vec = [number, number, number];
type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;

const CYAN = "#38e0f4";
const PINK = "#ff4fb4";
const DARK = "#23263a";
const ORANGE = "#ff6a1e";
const BLACK = "#2a2d38";
const AMBER = "#ffb83c";
const RUNE = "#8ad0ff";
const STONE = "#2b3440";
const IRON = "#3a3734";
const FLAME = "#ff8a2a";
const FLAME_CORE = "#ffd860";

/** Une boîte allumée la nuit (sans son dessous) */
function lamp(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  sx: number,
  sy: number,
  sz: number,
  color: string
) {
  const [w, d] = [sx / 2, sy / 2];
  const feet: [number, number][] = [
    [x - w, y - d],
    [x + w, y - d],
    [x + w, y + d],
    [x - w, y + d],
  ];
  const at = (k: number, up: number): Vec => [...feet[k % 4], z + up];
  for (let k = 0; k < 4; k++) {
    b.tri(at(k, 0), at(k + 1, 0), at(k + 1, sz), color, true, true);
    b.tri(at(k, 0), at(k + 1, sz), at(k, sz), color, true, true);
  }
  b.tri(at(0, sz), at(1, sz), at(2, sz), color, true, true);
  b.tri(at(0, sz), at(2, sz), at(3, sz), color, true, true);
}

/** Un liseré : son socle sombre, son tube */
function strip(b: LowPolyBuilder, color: string) {
  b.box([0, 0, -0.6], 18, 1.7, 1.3, 0, DARK);
  lamp(b, [0, 0, 0.7], 17.4, 1.1, 0.9, color);
}

/** Un panneau : deux pieds, sa plaque, trois chevrons ; `dir` : vers +x ou -x */
function board(b: LowPolyBuilder, dir: number) {
  for (const x of [-6, 6]) {
    b.box([x, -0.5, -2], 0.7, 0.7, 6, 0, DARK);
  }
  b.box([0, 0, 3], 18, 0.8, 6.4, 0, DARK);
  const y = 0.55;
  for (const [k, x] of [-5.4, 0, 5.4].entries()) {
    const color = k === 1 ? CYAN : PINK;
    for (const s of [-1, 1]) {
      const at = (along: number, up: number): [number, number, number] => [
        x + dir * along,
        y,
        6.2 + s * up,
      ];
      const [p, q, r, t] = [at(-1.9, 2.5), at(0.1, 2.5), at(2, 0), at(0, 0)];
      b.tri(p, q, r, color, true, true);
      b.tri(p, r, t, color, true, true);
    }
  }
}

export function raceEdgeParts(b: LowPolyBuilder, part: PropPart) {
  const { bits } = RACE_EDGE;
  part(bits.cyan, 1, 0, () => strip(b, CYAN));
  part(bits.pink, 1, 0, () => strip(b, PINK));
  // (qui le regarde a +x à sa gauche)
  part(bits.left, 1, 0, () => board(b, 1));
  part(bits.right, 1, 0, () => board(b, -1));
  part(bits.stake, 1, 0, () => {
    b.box([0, 0, -3], 0.95, 0.95, 7, 0, ORANGE);
    b.box([0, 0, 4], 1, 1, 1.6, 0, BLACK);
    b.box([0, 0, 5.6], 0.95, 0.95, 3, 0, ORANGE);
    lamp(b, [0, 0, 8.6], 1.15, 1.15, 1.3, AMBER);
  });
  part(bits.stud, 1, 0, () => {
    b.box([0, 0, -1], 2.4, 1.8, 2, 0, BLACK);
    lamp(b, [0, 0, 1], 1.8, 1.3, 0.9, AMBER);
  });
  part(bits.rune, 1, 0, () => rune(b));
  part(bits.fire, 1, 0, () => fire(b));
}

/** Une rune : une bordure basse et son trait de lumière, sa borne gravée (vers +y) */
function rune(b: LowPolyBuilder) {
  b.box([0, 0, -1], 16, 1.7, 1.9, 0, STONE);
  for (const x of [-5, 5]) {
    lamp(b, [x, 0, 0.9], 5.6, 1, 0.7, RUNE);
  }
  b.box([0, 0, -1], 3.6, 1.5, 6.6, 0, STONE);
  const y = 0.8;
  const stroke = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const [nx, nz] = [(-(z1 - z0) / long) * 0.27, ((x1 - x0) / long) * 0.27];
    const [p, q, r, s]: Vec[] = [
      [x0 - nx, y, z0 - nz],
      [x1 - nx, y, z1 - nz],
      [x1 + nx, y, z1 + nz],
      [x0 + nx, y, z0 + nz],
    ];
    b.tri(p, q, r, RUNE, true, true);
    b.tri(p, r, s, RUNE, true, true);
  };
  stroke(-0.5, 1, -0.5, 5);
  stroke(-0.5, 4.8, 1.1, 3.7);
  stroke(-0.5, 3.4, 1.1, 2.3);
}

/** Un brasero : son socle, sa vasque, ses flammes */
function fire(b: LowPolyBuilder) {
  b.box([0, 0, -3], 3, 3, 4.6, 0, STONE);
  b.prism([0, 0, 1.6], [0, 0, 3.4], 1, 2.1, 6, IRON);
  const tongue = (x: number, y: number, r: number, top: number, c: string) => {
    for (let k = 0; k < 4; k++) {
      const at = (n: number): Vec => [
        x + Math.cos((n * Math.PI) / 2) * r,
        y + Math.sin((n * Math.PI) / 2) * r,
        3.2,
      ];
      b.tri(at(k), at(k + 1), [x * 0.7, y * 0.7, top], c, true, true);
    }
  };
  tongue(0.8, 0.2, 0.9, 6.4, FLAME);
  tongue(-0.6, 0.7, 0.8, 7, FLAME);
  tongue(-0.3, -0.9, 0.8, 6, FLAME);
  tongue(0, 0, 0.9, 7.8, FLAME_CORE);
}

/**
 * Un faisceau de lumière : un cône à six pans depuis `z`, évasé jusqu'à `reach` px de
 * modèle, incliné de `tilt` (radians) ; sa transparence est au matériau (hub-props.ts
 * BEAM_REACH)
 */
export function lightCone(
  b: LowPolyBuilder,
  z: number,
  side: number,
  reach: number,
  radius: number,
  tilt: number,
  color: string
) {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const ring = (k: number): [number, number, number] => {
    const a = (k / 6) * Math.PI * 2;
    const up = Math.sin(a) * radius;
    return [
      side * (c * reach - s * up),
      Math.cos(a) * radius,
      z + s * reach + c * up,
    ];
  };
  for (let k = 0; k < 6; k++) {
    b.tri([0, 0, z], ring(k), ring(k + 1), color, true, true);
  }
}
