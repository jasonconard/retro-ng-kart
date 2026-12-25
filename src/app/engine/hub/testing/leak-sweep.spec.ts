import { Object3D, type Scene } from "three";
import { MoveAction, type Racer } from "../../models/racer";
import { ROAM_CLASS } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { BEACH, beachBlocks, beachDecks } from "../beach/beach-layout";
import { brumevaseDecks } from "../brumevase/brumevase-layout";
import { CANOPY, canopyBlocks, canopyDecks } from "../canopy/canopy-layout";
import { DAM, damBlocks, damDecks } from "../dam/dam-layout";
import type { IslandDeck } from "../hub-platforms";
import { HubProps } from "../hub-props";
import { TunnelTerrain } from "../hub-tunnels";
import { DROP, type Leak, type Solid, gathered, leaks } from "./leak-sweep";
import { SUN, orreryBlocks, orreryDecks } from "../orrery/orrery-layout";
import { KartClimb } from "../progression/kart-climb";
import { driving, readIsland } from "../tiny/island-bench";

/**
 * Les lieux à étages, sans trou : tout ce que les roues touchent, parcouru au pixel depuis
 * chaque voie. On n'en tombe que par une lèvre de saut, ou un bord ouvert à dessein.
 */
interface Floors {
  center: { x: number; y: number };
  decks: readonly IslandDeck[];
  solid?: Solid;
  /** Les bords ouverts à dessein  */
  open?: (from: Leak) => boolean;
  pace?: number;
}
const PLACES: Record<string, Floors> = {
  "Le château de sable": {
    center: BEACH,
    decks: beachDecks(),
    solid: beachBlocks,
  },
  "Le Grand Barrage": {
    center: DAM,
    decks: damDecks(),
    solid: damBlocks,
    pace: 1.5,
  },
  Hautebranche: {
    center: CANOPY,
    decks: canopyDecks(),
    solid: canopyBlocks,
    pace: 1.5,
  },
  Brumevase: {
    center: { x: 8500, y: 18_640 },
    decks: brumevaseDecks(),
    pace: 1.5,
  },
  "Le planétaire": {
    center: SUN,
    decks: orreryDecks(),
    solid: (racer, x, y) => orreryBlocks(racer, x, y, 0),
    // (l'anneau n'a de rambarde qu'au-dehors ; la piste d'envol n'en a pas)
    open: ({ x, y, fall }) => {
      const r = Math.hypot(x - SUN.x, y - SUN.y);
      return r < 140 || r > 170 || fall < 9;
    },
  },
};

/** Les bouts des garde-corps d'une voie : là où une autre s'y branche, où l'on tomberait */
const joints = ({ line, rails }: IslandDeck): [number, number, number][] =>
  [...new Set(rails.flatMap(([a, b]) => [a - 2, a, b, b + 2]))]
    .filter((k) => k >= 0 && k < line.length)
    .map((k) => line[k]);

/** Au bout d'une voie qui se saute (sa lèvre, ou celle où l'on arrive) */
const atLip = (decks: readonly IslandDeck[], x: number, y: number, more = 4) =>
  decks.some(({ line, half, lip, catch: from }) =>
    [lip, from].some((end) => {
      if (!end) {
        return false;
      }
      const [px, py] = end === "end" ? line.at(-1)! : line[0];
      const [qx, qy] = end === "end" ? line.at(-2)! : line[1];
      const long = Math.hypot(px - qx, py - qy);
      const [ux, uy] = [(px - qx) / long, (py - qy) / long];
      const along = (x - px) * ux + (y - py) * uy;
      const off = Math.abs((x - px) * uy - (y - py) * ux);
      return Math.abs(along) < more && off < half + 1;
    })
  );

describe("Les lieux à étages : aucun trou entre deux tabliers", () => {
  vi.setConfig({ testTimeout: 180_000 });

  for (const [name, place] of Object.entries(PLACES)) {
    it(name, async () => {
      const { center, decks, solid, open, pace = 1 } = place;
      const { island, read } = await readIsland([{ ...center, r: 1200 }]);
      new HubProps(island, new Object3D() as Scene, 2600);
      const terrain = new TunnelTerrain(island);
      const kart = new KartClimb();
      terrain.crags = kart.crags;
      const seen = new Set<string>();
      const out: string[] = [];
      let cells = 0;
      for (const { line } of decks) {
        const [x, y, z] = line[Math.floor(line.length / 2)];
        const swept = leaks(terrain, [x, y, z], {
          pace,
          seen,
          solid: (racer, tx, ty) =>
            kart.into(racer as Racer, tx, ty) || !!solid?.(racer, tx, ty),
        });
        cells += swept.cells;
        out.push(
          ...gathered(
            swept.leaks.filter(
              (one) => !atLip(decks, one.x, one.y) && !open?.(one)
            ),
            center
          )
        );
      }
      expect(cells).toBeGreaterThan(3000);
      expect(out).toEqual([]);

      // Puis au volant : de chaque angle, tout droit dans tous les sens, à trois allures
      const { service, drivers } = driving(read);
      service.terrain = terrain;
      service.obstacle = (one, x, y) =>
        kart.into(one, x, y) || !!solid?.(one, x, y);
      const fell: Leak[] = [];
      let runs = 0;
      for (const [x, y, h] of decks.flatMap(joints)) {
        for (let way = 0; way < 360; way += 30) {
          for (const pace of [1, 0.5, 0.15]) {
            const at = { x, y };
            const racer = gridRacer([], ROAM_CLASS, drivers[0], at, way, {});
            const top = 2.6 * racer.difficulty * pace;
            racer.accelerationLevel = top;
            terrain.place(x, y);
            terrain.attend(h);
            service.resetHeight(racer);
            let from = { x, y, h: racer.h };
            for (let tick = 0; tick < 45; tick++) {
              terrain.attend(racer.h);
              racer.accelerationLevel = Math.min(racer.accelerationLevel, top);
              service.move(racer, MoveAction.go_forward);
              terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
              service.updateHeight(racer);
              // (en l'air au-dessus d'une voie, à la descente : il s'y repose)
              terrain.attend(racer.h);
              if (terrain.perchedAt(racer.x, racer.y)) {
                from = { x: racer.x, y: racer.y, h: racer.h };
              } else if (from.h - racer.h > DROP) {
                fell.push({
                  ...from,
                  fall: from.h - terrain.rideAt(racer.x, racer.y),
                  toX: racer.x,
                  toY: racer.y,
                });
                break;
              }
            }
            runs++;
          }
        }
      }
      expect(runs).toBeGreaterThan(80);
      expect(
        gathered(
          // (l'élan le porte un peu au-delà d'une lèvre ; au pied d'une rampe, un bond)
          fell.filter(
            (one) =>
              one.fall > 10 && !atLip(decks, one.x, one.y, 9) && !open?.(one)
          ),
          center
        )
      ).toEqual([]);
    });
  }
});
