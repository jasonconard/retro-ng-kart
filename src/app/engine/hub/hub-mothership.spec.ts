import { describe, expect, it } from "vitest";
import { closedRaceBoxes } from "./challenges/course-ground";
import { hullUnder, mothershipFarMesh, mothershipMesh } from "./hub-mothership";
import { IslandMothership } from "./island";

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
