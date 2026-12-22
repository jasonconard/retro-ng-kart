import { describe, expect, it } from "vitest";
import { closedRaceBoxes } from "./challenges/course-ground";
import { hullUnder, mothershipFarMesh, mothershipMesh } from "./hub-mothership";
import { PAD_WIDTH } from "./hub-boost";
import { IslandMothership } from "./island";
import { ARC_WARN, ArcTrap, firingState } from "../traps/trap";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string | Uint8Array;
  existsSync(path: string): boolean;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const ISLAND = "src/assets/hub/island1/island.json";

describe("le vaisseau mère du Vaisseau alien", () => {
  it("son modèle proche, son modèle de loin : dans leur budget de triangles", async () => {
    const fs = await nodeFs();
    const ship = (
      JSON.parse(fs.readFileSync(ISLAND, "utf8") as string) as {
        mothership?: IslandMothership;
      }
    ).mothership;
    if (!ship) {
      return;
    }
    const near = mothershipMesh(ship).position.length / 9;
    const far = mothershipFarMesh(ship).position.length / 9;
    expect(near).toBeGreaterThan(far);
    expect(near).toBeLessThan(40_000);
    expect(far).toBeLessThan(1500);
    // (le rayon touche la coque sous l'iris, à la hauteur exportée)
    const [ix, iy] = ship.iris;
    const under =
      ship.z + hullUnder(ship, Math.hypot(ix - ship.x, iy - ship.y));
    expect(under).toBeCloseTo(ship.beam[3], 0);
  });

  it("ses plaques électriques laissent toujours la moitié de la route libre", async () => {
    const fs = await nodeFs();
    const { circuits } = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/features.json", "utf8") as string
    ) as { circuits: { id: string; traps: ArcTrap[] }[] };
    const arcs = circuits.find((c) => c.id === "alien-ship-dangers")!.traps;
    const { decks } = JSON.parse(fs.readFileSync(ISLAND, "utf8") as string) as {
      decks: {
        id: string;
        half: number;
        line: [number, number, number][];
      }[];
    };
    const deck = decks.find((d) => d.id === "vaisseau-circuit")!;
    expect(arcs.length).toBeGreaterThan(0);
    for (let k = 0; k < arcs.length; k += 2) {
      const pair = [arcs[k], arcs[k + 1]];
      // (jamais les deux à la fois, l'avertissement compris)
      for (let t = 0; t < pair[0].period; t += 50) {
        const lit = pair.filter((arc) => {
          const s = firingState(
            t,
            arc.period,
            arc.on,
            arc.phase ?? 0,
            ARC_WARN
          );
          return s.firing || s.warning > 0;
        });
        expect(lit.length).toBeLessThanOrEqual(1);
      }
      for (const arc of pair) {
        // (posée sur le tablier, à sa hauteur, d'un seul côté de son axe)
        const near = deck.line.reduce((a, b) =>
          Math.hypot(a[0] - arc.x, a[1] - arc.y) <
          Math.hypot(b[0] - arc.x, b[1] - arc.y)
            ? a
            : b
        );
        const aside = Math.hypot(near[0] - arc.x, near[1] - arc.y);
        expect(aside - arc.radius).toBeGreaterThan(0);
        expect(aside + arc.radius).toBeLessThanOrEqual(deck.half);
        expect(Math.abs(near[2] - arc.level!)).toBeLessThan(2);
      }
    }
  });

  it("ses planches de vitesse : au plus la moitié de la route, à plat", async () => {
    const fs = await nodeFs();
    const { mothership } = JSON.parse(
      fs.readFileSync(ISLAND, "utf8") as string
    ) as { mothership: IslandMothership };
    expect(PAD_WIDTH).toBeLessThanOrEqual(40);
    expect(mothership.boosts?.length).toBe(3);
    for (const pad of mothership.boosts ?? []) {
      expect(pad[3]).toBe(pad[4]);
    }
  });

  it("au sol, un circuit en l'air ne ferme que sa boîte au sol", () => {
    expect(
      closedRaceBoxes({
        circuits: [
          {
            id: "alien-ship",
            box: [0, 0, 1000, 1000],
            groundBox: [10, 10, 50, 50],
          },
          { id: "crystal-mine", box: [2000, 0, 2500, 500] },
          { id: "tina", box: [5000, 0, 6000, 1000] },
        ],
      })
    ).toEqual([
      [10, 10, 50, 50],
      [2000, 0, 2500, 500],
    ]);
  });
});
