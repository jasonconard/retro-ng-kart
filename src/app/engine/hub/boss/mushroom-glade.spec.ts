import { CHALLENGES } from "../challenges/challenge-catalog";
import { Island } from "../island";
import { islandBossArenas } from "./kraken-cove";
import {
  islandClearings,
  MUSHROOM_GLADE,
  withMushroomGlade,
} from "./mushroom-glade";

interface NodeFs {
  readFileSync(path: string): Uint8Array;
}

describe("la clairière du Roi champignon", () => {
  it("posée par le jeu sur la première île, jamais en double", () => {
    const ids = islandBossArenas({ id: "island1" }).map((one) => one.id);
    expect(ids.filter((id) => id === "roi-champignon")).toHaveLength(1);
    expect(islandBossArenas({ id: "prelude" })).toEqual([]);
    expect(withMushroomGlade([MUSHROOM_GLADE])).toHaveLength(1);
    expect(islandClearings("prelude")).toEqual([]);
  });

  it("sur la vraie île : plate, au sec, sans route ni décor, loin des défis et des circuits", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      try {
        return new Response(
          fs.readFileSync(String(url)) as unknown as BodyInit
        );
      } catch {
        return new Response(null, { status: 404 });
      }
    }) as typeof fetch;
    const { x, y, radius } = MUSHROOM_GLADE;
    let island: Island;
    try {
      island = await Island.load("src/assets/hub/island1/");
      await island.ensureAround(x, y, radius + 60);
    } finally {
      globalThis.fetch = original;
    }
    let low = Infinity;
    let high = -Infinity;
    for (let a = 0; a < 48; a++) {
      for (let r = 0; r <= radius + 20; r += 10) {
        const way = (a / 48) * Math.PI * 2;
        const px = x + Math.cos(way) * r;
        const py = y + Math.sin(way) * r;
        const h = island.heightAt(px, py);
        low = Math.min(low, h);
        high = Math.max(high, h);
        expect(island.isWater(px, py)).toBe(false);
        expect(island.isRoad(px, py)).toBe(false);
        expect(island.solidAt(px, py)).toBeFalsy();
      }
    }
    expect(high - low).toBeLessThan(7);
    for (const spot of CHALLENGES as unknown as { x?: number; y?: number }[]) {
      if (spot.x !== undefined && spot.y !== undefined) {
        expect(Math.hypot(spot.x - x, spot.y - y)).toBeGreaterThan(radius + 60);
      }
    }
    for (const arena of islandBossArenas(island.info)) {
      if (arena.id !== MUSHROOM_GLADE.id) {
        expect(Math.hypot(arena.x - x, arena.y - y)).toBeGreaterThan(
          arena.radius + radius + 200
        );
      }
    }
  });
});
