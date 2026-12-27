import type { IslandStrip } from "../hub-platforms";
import { type Frame, INK, type Kit } from "../riviera/riviera-shapes";
import { DOMAIN, type Spot } from "./gala-layout";

/**
 * Les mini-tremplins des deux lignes droites du jardin : juste assez hauts pour que le
 * kart décolle et fasse sa figure (racer.ts TRICK_WINDOW, l'accélération à la réception).
 * Un côté de la piste seulement : on les prend ou on les évite.
 */

/** Leur longueur, la moitié de leur largeur, la hauteur de leur bord (px) */
export const HOP = { long: 24, half: 11, rise: 4 } as const;

export interface Hop {
  /** Son milieu, dans le repère du domaine */
  u: number;
  v: number;
  /** Le sens de la course : 1 vers le sud (la ligne ouest), -1 vers le nord (l'est) */
  way: 1 | -1;
}
export const HOPS: readonly Hop[] = [
  { u: 216, v: 497, way: 1 },
  { u: 260, v: 718, way: 1 },
  { u: 865, v: 801, way: -1 },
  { u: 826, v: 502, way: -1 },
];

/** Leur pente, pour le sol du kart (hub-platforms.ts) : elle finit net, il décolle */
export const hopStrips = (): IslandStrip[] =>
  HOPS.map(({ u, v, way }) => {
    const [x, y] = [DOMAIN.x + u, DOMAIN.y + v];
    const back = (HOP.long / 2) * way;
    return {
      a: [x, y - back, DOMAIN.floor],
      b: [x, y + back, DOMAIN.floor + HOP.rise],
      half: HOP.half,
    };
  });

/** Est-on sur l'un d'eux ? */
export const onHop = (u: number, v: number, more = 0): boolean =>
  HOPS.some(
    (hop) =>
      Math.abs(u - hop.u) <= HOP.half + more &&
      Math.abs(v - hop.v) <= HOP.long / 2 + more
  );

/** Un coin de velours rouge bordé d'or, trois chevrons qui brillent la nuit */
export function drawHop(kit: Kit, f: Frame, { u, v, way }: Hop) {
  const { long, half, rise } = HOP;
  // (s : le long du tremplin, 0 au pied ; o : en travers)
  const at = (o: number, s: number, lift = 0) =>
    f(u + o, v + (s - long / 2) * way, (rise * s) / long + lift);
  const foot = (o: number, s: number) => f(u + o, v + (s - long / 2) * way, 0);
  const strip = (o0: number, o1: number, color: string, lift: number) =>
    kit.quad(
      at(o0, 0, lift),
      at(o1, 0, lift),
      at(o1, long, lift),
      at(o0, long, lift),
      color
    );
  strip(-half + 1.4, half - 1.4, "#a8283a", 0.5);
  for (const side of [-1, 1]) {
    strip(side * half, side * (half - 1.4), INK.gold, 0.7);
    kit.quad(
      foot(side * half, 0),
      foot(side * half, long),
      at(side * half, long, 0.7),
      at(side * half, 0, 0.7),
      INK.ivory
    );
  }
  kit.quad(
    foot(-half, long),
    foot(half, long),
    at(half, long, 0.7),
    at(-half, long, 0.7),
    INK.gold
  );
  for (const s of [3, 9.5, 16]) {
    for (const side of [-1, 1]) {
      const [tip, tail]: Spot = [s + 5, s];
      kit.quad(
        at(0, tip, 0.8),
        at(side * 7, tail, 0.8),
        at(side * 7, tail + 2.6, 0.8),
        at(0, tip + 2.6, 0.8),
        INK.warm,
        true
      );
    }
  }
}
