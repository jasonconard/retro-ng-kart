import { BufferGeometry, MeshBasicMaterial } from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { ClimbLook, ClimbStone, ClimbWall } from "./climber";

/**
 * Le rocher d'une paroi marquée (climber.ts), dans son repère : x vers la droite de qui
 * la regarde, y vers l'intérieur, z au-dessus de `base`. Sa bande est plate et peinte
 * (glace cannelée, roche striée, lierre) ; de grandes griffures orange, deux bornes et
 * leurs fanions en haut disent de loin qu'on y grimpe. Low-poly, une couleur par facette.
 */

/** Le rocher s'enfonce d'autant sous son pied (le relief n'est jamais plat) */
const ROOT = 70;
/** Le pas de ses facettes (px) */
const STEP = 12;
export const CLAW_MARK = "#ff9a2e";
const MARK_EDGE = "#5b2a12";
const POST = "#6b4a30";

interface Palette {
  rock: readonly string[];
  top: readonly string[];
  band: readonly string[];
}

const PALETTES: Readonly<Record<ClimbLook, Palette>> = {
  glace: {
    rock: ["#8792a6", "#7b8699", "#939eb0", "#707b8f"],
    top: ["#c3d0de", "#b4c3d4", "#d0dbe7"],
    band: ["#9fdcf2", "#c3ecf9", "#86cce8", "#b2e4f5"],
  },
  roche: {
    rock: ["#77716e", "#6a6563", "#837c78", "#5f5b5a"],
    top: ["#a9a49b", "#9b968d", "#b5b0a6"],
    band: ["#4d4a50", "#5c5860", "#433f46", "#68636b"],
  },
  lierre: {
    rock: ["#8b8371", "#7d7666", "#978f7c", "#736c5d"],
    top: ["#7fae58", "#74a24f", "#8dbb62"],
    band: ["#3f7d3a", "#4d9145", "#35692f", "#5aa04e"],
  },
};

/** Une pierre à part : celle des hautes cimes enneigées, celle des canyons */
export const STONES: Readonly<
  Record<ClimbStone, Pick<Palette, "rock" | "top">>
> = {
  neige: {
    rock: ["#7d7f8c", "#70727f", "#8a8c99", "#656775"],
    top: ["#c0cddc", "#b1c0d2", "#cdd8e5"],
  },
  ocre: {
    rock: ["#b5674a", "#a4573d", "#c47a55", "#934a35"],
    top: ["#d89a6c", "#cc8b5e", "#e2a97b"],
  },
};

/** La pierre d'une paroi et de son rocher */
export const stoneOf = (look: ClimbLook, stone?: ClimbStone) =>
  stone ? STONES[stone] : PALETTES[look];

/** Un hasard toujours le même : -1..1 */
export function jitter(a: number, b: number, seed: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43_758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

export const pick = (list: readonly string[], k: number) =>
  list[Math.abs(Math.floor(k)) % list.length];

export function lowPoly(
  draw: (b: LowPolyBuilder) => void,
  seed = 5
): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  draw(b);
  const mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

export const quad = (
  b: LowPolyBuilder,
  p: readonly [Vec, Vec, Vec, Vec],
  color: string,
  other = color
) => {
  b.tri(p[0], p[1], p[2], color);
  b.tri(p[0], p[2], p[3], other);
};

/** Trois griffures en travers, au milieu de (x, z), devant la paroi */
export function slashes(b: LowPolyBuilder, x: number, z: number, size: number) {
  for (const k of [-1, 0, 1]) {
    const long = size * (k === 0 ? 1 : 0.8);
    for (const [wide, y, color] of [
      [2.7, -0.5, MARK_EDGE],
      [1.7, -0.8, CLAW_MARK],
    ] as const) {
      const cx = x + k * size * 0.36;
      const tip = (t: number): Vec => [
        cx + t * long * 0.34,
        y,
        z + t * long * 0.6,
      ];
      const side = (t: number, s: number): Vec => {
        const [px, py, pz] = tip(t);
        return [px + s * wide * 0.5, py, pz - s * wide * 0.28];
      };
      b.tri(tip(1), side(0.1, -1), side(0.1, 1), color);
      b.tri(tip(-1), side(0.1, 1), side(0.1, -1), color);
    }
  }
}

/** Une borne et son fanion, sur la corniche */
function post(b: LowPolyBuilder, x: number, z: number, side: number) {
  b.prism([x, 3, z - 3], [x, 3, z + 15], 1.1, 0.8, 5, POST);
  b.prism([x, 3, z + 15], [x, 3, z + 16.6], 1.5, 0.4, 5, CLAW_MARK);
  b.tri(
    [x, 3, z + 14],
    [x, 3, z + 7.5],
    [x + side * 9, 3.6, z + 10.4],
    CLAW_MARK,
    true
  );
}

/** De combien le dessus d'un rocher adossé passe sous le sol (ClimbWall.ledge) */
const DIVE = 1.5;

export function wallRock(wall: ClimbWall, seed: number): BufferGeometry {
  const { rock, depth, height, width, look } = wall;
  const colors = { ...PALETTES[look], ...stoneOf(look, wall.stone) };
  const half = rock / 2;
  const band = width / 2;
  // (le tour du rocher, vu de dessus : la face d'abord, puis les flancs et le dos)
  const ring: [number, number][] = [];
  const cols = Math.max(2, Math.round((half - band) / STEP));
  for (let k = 0; k < cols; k++) {
    ring.push([-half + ((half - band) * k) / cols, 0]);
  }
  ring.push([-band, 0], [band, 0]);
  for (let k = 1; k <= cols; k++) {
    ring.push([band + ((half - band) * k) / cols, 0]);
  }
  const deep = Math.max(2, Math.round(depth / 20));
  const { ledge = Infinity } = wall;
  const backs = Array.from(
    { length: deep },
    (_, k) => (depth * (k + 1)) / deep
  );
  if (ledge < depth) {
    backs.push(ledge, ledge + DIVE);
    backs.sort((a, c) => a - c);
  }
  for (const y of backs) {
    ring.push([half, y]);
  }
  const wide = Math.max(2, Math.round(rock / 20));
  for (let k = 1; k <= wide; k++) {
    ring.push([half - (rock * k) / wide, depth]);
  }
  for (const y of backs.slice(0, -1).reverse()) {
    ring.push([-half, y]);
  }
  const rows = Math.max(3, Math.round(height / 20));
  const rowAt = (j: number) =>
    j === 0 ? -ROOT : (height * (j - 1)) / (rows - 1);
  const count = ring.length;
  const spot = (i: number, j: number): Vec => {
    const k = ((i % count) + count) % count;
    const [x, y] = ring[k];
    const z = rowAt(j) - (j === rows && y > ledge + 0.1 ? DIVE : 0);
    const front = y === 0;
    // (les coins et la bande restent droits : on roule contre ; le reste gonfle vers
    // le bas et se bosselle, jamais au-dessus du bord)
    const edge = j === rows ? 0 : 1;
    const out = edge * (2 + 3 * (1 - Math.max(0, z) / height));
    const bump = edge * (1.6 + 1.8 * jitter(k, j, seed));
    if (front && Math.abs(x) <= band) {
      return [x, 0, z];
    }
    const dx = Math.abs(x) === half ? Math.sign(x) * (out + bump) : 0;
    let dy = 0;
    if (front) {
      dy = -Math.max(0, bump) * 0.7;
    } else if (y === depth) {
      dy = out + bump;
    }
    return [x + dx, y + dy, z];
  };
  return lowPoly((b) => {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < count; i++) {
        if (i === cols) {
          continue;
        }
        quad(
          b,
          [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
          pick(colors.rock, i * 3 + j * 5 + jitter(i, j, seed) * 2),
          pick(colors.rock, i + j * 7 + 1)
        );
      }
    }
    // Le dessus, à plat
    if (ledge < depth) {
      const steps: [number, number][] = [
        [0, height],
        [ledge, height],
        [ledge + DIVE, height - DIVE],
        [depth, height - DIVE],
      ];
      const cuts = 4;
      for (let k = 0; k + 1 < steps.length; k++) {
        const [[y0, z0], [y1, z1]] = [steps[k], steps[k + 1]];
        for (let i = 0; i < cuts; i++) {
          const [x0, x1] = [i, i + 1].map((n) => -half + (rock * n) / cuts);
          quad(
            b,
            [
              [x0, y0, z0],
              [x1, y0, z0],
              [x1, y1, z1],
              [x0, y1, z1],
            ],
            pick(colors.top, i + k * 3),
            pick(colors.top, i + k * 3 + 1)
          );
        }
      }
      marked(b, wall, colors.band, seed);
      return;
    }
    const middle: Vec = [0, depth / 2, height];
    for (let i = 0; i < count; i++) {
      const [a, c] = [spot(i, rows), spot(i + 1, rows)];
      const inner = (v: Vec): Vec => [
        v[0] * 0.55,
        depth / 2 + (v[1] - depth / 2) * 0.55,
        height,
      ];
      quad(
        b,
        [a, c, inner(c), inner(a)],
        pick(colors.top, i),
        pick(colors.top, i + 1)
      );
      b.tri(inner(a), inner(c), middle, pick(colors.top, i + 2));
    }
    marked(b, wall, colors.band, seed);
  }, seed + 3);
}

/** La bande : ses stries, ses griffures, ses bornes */
function marked(
  b: LowPolyBuilder,
  wall: ClimbWall,
  colors: readonly string[],
  seed: number
) {
  const { width, height, look } = wall;
  const band = width / 2;
  const upright = look === "glace";
  const strips = upright ? 8 : Math.round(height / 6);
  const low = -ROOT;
  for (let k = 0; k < strips; k++) {
    if (upright) {
      // (des cannelures de glace)
      const x0 = -band + (width * k) / strips;
      const x1 = x0 + width / strips;
      quad(
        b,
        [
          [x0, 0, low],
          [x1, 0, low],
          [x1, 0, height],
          [x0, 0, height],
        ],
        pick(colors, k)
      );
    } else {
      // (des strates, ou des étages de feuilles)
      const z0 = k === 0 ? low : (height * k) / strips;
      const z1 = (height * (k + 1)) / strips;
      quad(
        b,
        [
          [-band, 0, z0],
          [band, 0, z0],
          [band, 0, z1],
          [-band, 0, z1],
        ],
        pick(colors, k * 3 + jitter(k, 1, seed))
      );
    }
  }
  if (look === "lierre") {
    const leaves = Math.round((width * height) / 60);
    for (let k = 0; k < leaves; k++) {
      const x = jitter(k, 2, seed) * 0.96 * band;
      const z = (0.5 + jitter(k, 3, seed) * 0.49) * height;
      const s = 2.2 + jitter(k, 4, seed);
      b.tri(
        [x - s, -0.2, z + s * 0.6],
        [x, -0.9, z - s],
        [x + s, -0.2, z + s * 0.6],
        pick(colors, k),
        true
      );
    }
  }
  const marks = Math.max(1, Math.floor(height / 44));
  for (let k = 0; k < marks; k++) {
    slashes(b, k % 2 ? 6 : -6, (height * (k + 0.55)) / marks, 22);
    if (width > 70) {
      // (une bande large : des griffures jusqu'à ses bords)
      for (const s of [-1, 1]) {
        const z = (height * (k + (s > 0 ? 0.3 : 0.8))) / marks;
        slashes(b, s * band * 0.66, z, 18);
      }
    }
  }
  // Ses bords, clairs, de bas en haut
  for (const side of [-1, 1]) {
    for (let k = 0; k * 12 < height - 6; k++) {
      const z = 4 + k * 12;
      const x = side * band;
      quad(
        b,
        [
          [x - 0.9, -0.5, z],
          [x + 0.9, -0.5, z],
          [x + 0.9, -0.5, z + 6.5],
          [x - 0.9, -0.5, z + 6.5],
        ],
        CLAW_MARK
      );
    }
    post(b, side * Math.min(band + 5, wall.rock / 2 - 1.6), height, side);
  }
}

/** Un rocher rond (un abri, un perchoir), son pied à z = 0 : large de `r`, haut de `tall` */
export function roundRock(
  r: number,
  tall: number,
  seed: number,
  look: ClimbLook = "roche",
  cap = true
): BufferGeometry {
  const colors = PALETTES[look];
  const sides = 9;
  const rows = Math.max(2, Math.round(tall / 13));
  const spot = (i: number, j: number): Vec => {
    const k = i % sides;
    const t = j / rows;
    const a = ((k + jitter(k, 9, seed) * 0.22) / sides) * Math.PI * 2;
    const far =
      r *
      (1.12 - 0.16 * t + 0.07 * jitter(k, j, seed) * (j === rows ? 0.4 : 1));
    return [Math.cos(a) * far, Math.sin(a) * far, j === 0 ? -14 : tall * t];
  };
  return lowPoly((b) => {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        quad(
          b,
          [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
          pick(colors.rock, i * 3 + j * 5 + jitter(i, j, seed) * 2),
          pick(colors.rock, i + j * 7 + 1)
        );
      }
    }
    const top = cap ? PALETTES.glace.top : colors.top;
    for (let i = 0; i < sides; i++) {
      b.tri(
        spot(i, rows),
        spot(i + 1, rows),
        [0, 0, tall + r * 0.08],
        pick(top, i)
      );
    }
  }, seed + 3);
}
