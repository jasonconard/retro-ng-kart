import { KartObsidian, LavaTerrain } from "./kart-obsidian";
import {
  OBSIDIAN_OFF,
  OBSIDIAN_READY,
  OBSIDIAN_REST,
  OBSIDIAN_SOON,
  OBSIDIAN_TIME,
  Obsidian,
  ObsidianEvent,
  obsidianOff,
} from "./obsidian";
import { LAVA_PASSAGES, LAVA_TREASURE } from "./obsidian-places";

const ON = { may: true, lava: true, airborne: false };
const LAND = { may: true, lava: false, airborne: false };

function run(wheels: Obsidian, ticks: number, input = ON): ObsidianEvent[] {
  return Array.from({ length: ticks }, () => wheels.tick(input)).filter(
    (event) => event !== null
  );
}

describe("les roues d'obsidienne", () => {
  it("portent 7 s, préviennent 2 s avant, puis lâchent", () => {
    const wheels = new Obsidian();
    expect(run(wheels, OBSIDIAN_TIME - OBSIDIAN_SOON)).toEqual(["on", "soon"]);
    expect(wheels.on).toBe(true);
    expect(run(wheels, OBSIDIAN_SOON)).toEqual(["out"]);
    expect(wheels.on).toBe(false);
    // (vidées : la lave ne porte plus, même en insistant)
    expect(run(wheels, 300)).toEqual([]);
    expect(wheels.on).toBe(false);
  });

  it("se refont au sol, pas en l'air ; vidées, il en faut la moitié", () => {
    const wheels = new Obsidian();
    run(wheels, OBSIDIAN_TIME);
    run(wheels, 200, { ...LAND, airborne: true });
    expect(wheels.hud().gauge).toBe(0);
    run(wheels, OBSIDIAN_READY * OBSIDIAN_REST - 2, LAND);
    expect(wheels.ready).toBe(false);
    run(wheels, 4, LAND);
    expect(wheels.ready).toBe(true);
    run(wheels, OBSIDIAN_REST, LAND);
    expect(wheels.full).toBe(true);
  });

  it("sauter au-dessus de la lave n'épargne rien", () => {
    const wheels = new Obsidian();
    run(wheels, 60, { ...ON, airborne: true });
    expect(wheels.hud().gauge).toBeLessThan(0.95);
  });

  it("sans effet dans le domaine des courses de lave, les boîtes de races.json", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
    };
    const { circuits } = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/races.json", "utf8")
    ) as { circuits: { id: string; box: number[] }[] };
    for (const { race, box } of OBSIDIAN_OFF) {
      expect(circuits.find((one) => one.id === race)?.box).toEqual([...box]);
    }
    const wheels = new KartObsidian();
    const terrain: LavaTerrain = { onLava: () => true, crust: false };
    // Lava Works, son grand lac : la lave garde sa règle
    wheels.tick({ x: 23_600, y: 5600, airborne: false }, terrain, true);
    expect([terrain.crust, wheels.wheels.on]).toEqual([false, false]);
    // la vallée des forges : elle porte
    wheels.tick({ x: 25_365, y: 7155, airborne: false }, terrain, true);
    expect([terrain.crust, wheels.wheels.on]).toEqual([true, true]);
    // en course, en défi, sans la capacité : rien
    wheels.tick({ x: 25_365, y: 7155, airborne: false }, terrain, false);
    expect([terrain.crust, wheels.wheels.on]).toEqual([false, false]);
    for (const { path } of LAVA_PASSAGES) {
      expect(path.some(([x, y]) => obsidianOff(x, y))).toBe(false);
    }
    expect(obsidianOff(LAVA_TREASURE.x, LAVA_TREASURE.y)).toBe(false);
  });
});
