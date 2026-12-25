import { beside } from "./canopy/canopy-layout";
import { PlatformSet } from "./hub-platforms";

/**
 * Là où deux tabliers se rejoignent (le château de sable, Brumevase…). Le garde-corps d'une
 * voie ne s'ouvre que si l'autre porte les roues tout contre elle : tant que leurs deux bords
 * s'écartent, même de trois pixels, il ferme l'angle. Ouvert dès que son muret touchait
 * l'autre voie (ou le rond d'air au-delà de son bout), il laissait un coin de vide, et l'on
 * tombait sous le lieu. Vérifié sur la vraie île : testing/leak-sweep.spec.ts.
 */
interface Way {
  id: string;
  half: number;
  line: [number, number, number][];
}

const ALONG = [0, 0.33, 0.67, 1];
/** Deux voies à cette hauteur l'une de l'autre n'en font qu'une (px) */
const SAME = 5;

/** Une autre voie du lieu que `own` porte-t-elle un kart en (x, y), à la hauteur z ? */
export type OnOther = (own: string, x: number, y: number, z: number) => boolean;

export function onOtherOf(ways: readonly Way[]): OnOther {
  const others = new Map(
    ways.map(({ id }) => [
      id,
      new PlatformSet(
        [],
        ways
          .filter((one) => one.id !== id)
          .map(({ id, half, line }) => ({
            id,
            half,
            line,
            style: "stone",
            rim: 0,
            rails: [],
            piers: [],
          }))
      ),
    ])
  );
  return (own, x, y, z) => {
    const floor = others.get(own)?.floor(x, y, z);
    return !!floor && Math.abs(floor.h - z) < SAME;
  };
}

/** Le bord `s` du pas `k` tout entier, de la voie au bout du muret, sur une autre voie ? */
export function joined(
  { id, line, half }: Way,
  k: number,
  s: number,
  rim: number,
  on: OnOther
): boolean {
  return [half, half + rim / 2, half + rim].every((off) => {
    const p = beside(line, k, s, off);
    const q = beside(line, k + 1, s, off);
    return ALONG.every((t) =>
      on(id, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, line[k][2])
    );
  });
}
