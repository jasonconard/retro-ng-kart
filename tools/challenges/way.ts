/**
 * Une ligne dessinée par quelques points (une courbe qui y passe), et ce qu'on pose
 * dessus : un mini-tremplin, une bosse, des pièces. Pour draw-trial.ts et plan-treats.ts.
 */
import type { IslandStrip } from "../../src/app/engine/hub/hub-platforms";

export type HeightAt = (x: number, y: number) => number;
export type Coin = [number, number, number];
type Spot = { x: number; y: number; rotation: number; ux: number; uy: number };

export interface Way {
  length: number;
  at(s: number, off?: number): Spot;
  points(step: number): [number, number][];
  /** La distance le long de la ligne du point le plus proche */
  near(x: number, y: number): number;
  /** Le plus petit rayon de ses virages (px) */
  tightest(): number;
  /** De combien il tourne de `s` à `t` (degrés) */
  turn(s: number, t: number): number;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Des bouts droits joints par des arcs : par ces coins, chacun arrondi à ce rayon (un
 * dérapage tient dans l'arc, son turbo se donne dans le bout droit)
 */
export function wayRounded(
  corners: readonly (readonly [number, number, number?])[],
  radius: number
): Way {
  const fine: [number, number][] = [[corners[0][0], corners[0][1]]];
  for (let i = 1; i < corners.length - 1; i++) {
    const [p, c, n] = [corners[i - 1], corners[i], corners[i + 1]];
    const unit = (q: readonly (number | undefined)[]) => {
      const [dx, dy] = [q[0]! - c[0], q[1]! - c[1]];
      const l = Math.hypot(dx, dy);
      return [dx / l, dy / l, l] as const;
    };
    const [u, w] = [unit(p), unit(n)];
    const half = Math.acos(u[0] * w[0] + u[1] * w[1]) / 2;
    const wanted = (c[2] ?? radius) / Math.tan(half);
    // (deux coins trop proches : l'arc se serre)
    const cut = Math.min(wanted, u[2] * 0.5, w[2] * 0.5);
    const r = cut * Math.tan(half);
    const [ax, ay] = [c[0] + u[0] * cut, c[1] + u[1] * cut];
    const [mx, my] = [u[0] + w[0], u[1] + w[1]];
    const m = Math.hypot(mx, my);
    const far = r / Math.sin(half);
    const [ox, oy] = [c[0] + (mx / m) * far, c[1] + (my / m) * far];
    const from = Math.atan2(ay - oy, ax - ox);
    const sweep = Math.PI - 2 * half;
    const side = u[0] * w[1] - u[1] * w[0] > 0 ? -1 : 1;
    const steps = Math.max(6, Math.round((r * sweep) / 8));
    for (let k = 0; k <= steps; k++) {
      const t = from + (side * sweep * k) / steps;
      fine.push([ox + r * Math.cos(t), oy + r * Math.sin(t)]);
    }
  }
  fine.push([corners.at(-1)![0], corners.at(-1)![1]]);
  return wayAlong(fine);
}

/** Une ligne déjà faite (une route) */
export function wayAlong(fine: readonly (readonly [number, number])[]): Way {
  const run = [0];
  for (let i = 1; i < fine.length; i++) {
    run.push(
      run[i - 1] +
        Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1])
    );
  }
  const length = run.at(-1)!;
  const point = (s: number): [number, number] => {
    const at = Math.max(0, Math.min(length, s));
    let i = 1;
    while (i < fine.length - 1 && run[i] < at) i++;
    const k = (at - run[i - 1]) / (run[i] - run[i - 1] || 1);
    return [
      fine[i - 1][0] + (fine[i][0] - fine[i - 1][0]) * k,
      fine[i - 1][1] + (fine[i][1] - fine[i - 1][1]) * k,
    ];
  };
  const at = (s: number, off = 0): Spot => {
    const [a, b] = [point(s - 8), point(s + 8)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [x, y] = point(s);
    // (à droite du sens de la marche : la carte a son y vers le bas)
    return {
      x: x - uy * off,
      y: y + ux * off,
      rotation: ((Math.atan2(ux, uy) * 180) / Math.PI + 360) % 360,
      ux,
      uy,
    };
  };
  const turn = (s: number, t: number) => {
    const d = at(t).rotation - at(s).rotation;
    return ((d + 540) % 360) - 180;
  };
  return {
    length,
    at,
    turn,
    near: (x, y) => {
      let best = 0;
      let least = Infinity;
      for (let s = 0; s <= length; s += 4) {
        const p = point(s);
        const d = Math.hypot(p[0] - x, p[1] - y);
        if (d < least) [least, best] = [d, s];
      }
      return best;
    },
    points: (step) => {
      const n = Math.round(length / step);
      return Array.from({ length: n + 1 }, (_, k) => point((length * k) / n));
    },
    tightest: () => {
      let least = Infinity;
      for (let s = 60; s < length - 60; s += 20) {
        const bend = Math.abs(turn(s - 50, s + 50));
        least = Math.min(least, 100 / ((bend * Math.PI) / 180 || 1e-9));
      }
      return least;
    },
  };
}

const HOP = { long: 24, half: 11, rise: 4 };
/** Une bosse de terre : chaque versant, sa demi-largeur, sa hauteur */
export const BUMP = { long: 34, half: 26, rise: 5 };

/** Un mini-tremplin : ce que la pente du sol donne, plus son bord */
export function hopAt(way: Way, h: HeightAt, s: number, off = 0): IslandStrip {
  const p = way.at(s, off);
  const q = { x: p.x + p.ux * HOP.long, y: p.y + p.uy * HOP.long };
  const [a, b] = [h(p.x, p.y), h(q.x, q.y)];
  // (son bord au-dessus du plus haut sol qu'il couvre)
  return {
    a: [round(p.x), round(p.y), round(a)],
    b: [round(q.x), round(q.y), round(Math.max(a, b) + HOP.rise)],
    half: HOP.half,
  };
}

/** Une bosse : ses deux versants, dos à dos */
export function bumpPair(
  way: Way,
  h: HeightAt,
  s: number,
  off = 0
): IslandStrip[] {
  const p = way.at(s, off);
  const top: [number, number, number] = [
    round(p.x),
    round(p.y),
    round(h(p.x, p.y) + BUMP.rise),
  ];
  return [-1, 1].map((side) => {
    const x = p.x + p.ux * BUMP.long * side;
    const y = p.y + p.uy * BUMP.long * side;
    return {
      a: [round(x), round(y), round(h(x, y))],
      b: [...top] as [number, number, number],
      half: BUMP.half,
    };
  });
}

/** Des pièces en file au-dessus du sol */
export function coinsAlong(
  way: Way,
  h: HeightAt,
  s: number,
  off = 0,
  n = 5,
  gap = 20
): Coin[] {
  return Array.from({ length: n }, (_, k) => {
    const p = way.at(s + k * gap, off);
    return [round(p.x), round(p.y), round(h(p.x, p.y) + 4)] as Coin;
  });
}

/** Cinq pièces sur la courbe du saut d'un tremplin, pour un kart lancé */
export function coinsOver(hop: IslandStrip, h: HeightAt, n = 5): Coin[] {
  const { a, b } = hop;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const pace = 2.5;
  const rise = (b[2] - a[2]) / l;
  return Array.from({ length: n }, (_, k) => {
    const d = 18 + k * 17;
    const t = d / pace;
    const [x, y] = [b[0] + ux * d, b[1] + uy * d];
    const arc = b[2] + 3 + rise * pace * t - 0.011 * t * t;
    return [round(x), round(y), round(Math.max(h(x, y) + 4, arc))] as Coin;
  });
}
