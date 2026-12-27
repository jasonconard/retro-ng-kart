import type { Spot } from "./gala-layout";

/**
 * La boucle de la Soirée de Gala (tools/hub/gala_palace.py TRACK), dans le repère du
 * domaine : ses coins et leur arrondi, d'où viennent l'axe, les bords et les haies. Pur.
 */

/** La ligne de départ (u), plein est sur le tapis rouge */
export const START = { u: 650, v: 1200 } as const;
/** Chaque coin (u, v), le rayon de son arrondi ; le départ entre le dernier et le premier */
const CORNERS: readonly (readonly [number, number, number])[] = [
  [1110, 1200, 100],
  [1110, 1000, 100],
  [840, 1000, 70],
  [840, 170, 100],
  [680, 170, 70],
  [610, 280, 70],
  [470, 280, 70],
  [400, 170, 70],
  [240, 170, 100],
  [240, 990, 65],
  [100, 990, 70],
  [100, 1200, 80],
];
/** Un pas dans un virage (rad) */
const TURN = 0.14;

function rounded(): Spot[] {
  const out: Spot[] = [[600, 1200]];
  const count = CORNERS.length;
  CORNERS.forEach(([u, v, r], k) => {
    const from = CORNERS[(k + count - 1) % count];
    const to = CORNERS[(k + 1) % count];
    const way = (p: readonly number[]): Spot => {
      const long = Math.hypot(p[0] - u, p[1] - v);
      return [(p[0] - u) / long, (p[1] - v) / long];
    };
    const [a, b] = [way(from), way(to)];
    // (l'angle entre les deux droites : l'arrondi les touche à `back` px du coin)
    const open = Math.acos(a[0] * b[0] + a[1] * b[1]);
    const back = r / Math.tan(open / 2);
    const mid = r / Math.sin(open / 2);
    const half = way([u + a[0] + b[0], v + a[1] + b[1]]);
    const heart: Spot = [u + half[0] * mid, v + half[1] * mid];
    const a0 = Math.atan2(
      v + a[1] * back - heart[1],
      u + a[0] * back - heart[0]
    );
    let turn =
      Math.atan2(v + b[1] * back - heart[1], u + b[0] * back - heart[0]) - a0;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const parts = Math.ceil(Math.abs(turn) / TURN);
    for (let n = 0; n <= parts; n++) {
      const at = a0 + (turn * n) / parts;
      out.push([heart[0] + Math.cos(at) * r, heart[1] + Math.sin(at) * r]);
    }
  });
  out.push([600, 1200]);
  return out;
}
/** L'axe, un tour, dans le sens de la course */
export const LOOP: readonly Spot[] = rounded();

function offLine(line: readonly Spot[], u: number, v: number): number {
  let best = Infinity;
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    const [du, dv] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(
      1,
      Math.max(
        0,
        ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1)
      )
    );
    const [x, y] = [u - a[0] - du * t, v - a[1] - dv * t];
    best = Math.min(best, x * x + y * y);
  }
  return Math.sqrt(best);
}
/** La distance à l'axe de la boucle (px) */
export const offLoop = (u: number, v: number): number => offLine(LOOP, u, v);

export interface Station {
  p: Spot;
  /** Vers la gauche du sens de la course : l'intérieur de la boucle */
  left: Spot;
}
/** Des points le long de l'axe, tous les `step` px au plus, leur travers */
export function stations(step: number): Station[] {
  const count = LOOP.length;
  const out: Station[] = [];
  for (let k = 0; k < count; k++) {
    const b = LOOP[k];
    // (aux deux bouts, le même point : la boucle se referme)
    const a = LOOP[k === 0 ? count - 2 : k - 1];
    const c = LOOP[k === count - 1 ? 1 : k + 1];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const left: Spot = [(c[1] - a[1]) / long, -(c[0] - a[0]) / long];
    const last = out.at(-1);
    if (last) {
      const [dx, dy] = [b[0] - last.p[0], b[1] - last.p[1]];
      const gap = Math.hypot(dx, dy);
      const parts = Math.ceil(gap / step);
      for (let n = 1; n < parts; n++) {
        const t = n / parts;
        out.push({
          p: [last.p[0] + dx * t, last.p[1] + dy * t],
          left: [dy / gap, -dx / gap],
        });
      }
    }
    out.push({ p: b, left });
  }
  return out;
}

const beside = ({ p, left }: Station, off: number): Spot => [
  p[0] + left[0] * off,
  p[1] + left[1] * off,
];
/** Le bord de la piste à `off` px de l'axe, là où `keep` le garde */
export const edge = (
  off: number,
  keep: (p: Spot) => boolean,
  step = 24
): Spot[] =>
  stations(step)
    .map((one) => beside(one, off))
    .filter((p) => keep(p));

/** Une bande de la piste entre deux distances à l'axe : ses carreaux, là où `keep` */
export function ribbon(
  from: number,
  to: number,
  keep: (p: Spot) => boolean,
  step = 24
): (readonly [Spot, Spot, Spot, Spot])[] {
  const all = stations(step);
  return all.slice(1).flatMap((b, k) => {
    const a = all[k];
    return keep(a.p) && keep(b.p)
      ? [
          [
            beside(a, from),
            beside(b, from),
            beside(b, to),
            beside(a, to),
          ] as const,
        ]
      : [];
  });
}
