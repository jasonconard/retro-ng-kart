import {
  KRAKEN_ARENA,
  KRAKEN_DOOR,
  arenaEntry,
  islandBossArenas,
  krakenPier,
  withKrakenArena,
} from "./kraken-cove";

interface NodeFs {
  readFileSync(path: string, encoding: string): string;
}

describe("l'anse du Kraken", () => {
  it("ajoutée à une île exportée sans elle, jamais en double, avec son ponton", () => {
    const alone = withKrakenArena([]);
    expect(alone).toHaveLength(1);
    expect(alone[0].door).toEqual(KRAKEN_DOOR);
    const twice = withKrakenArena([{ ...KRAKEN_ARENA }]);
    expect(twice).toHaveLength(1);
    expect(twice[0].door).toEqual(KRAKEN_DOOR);
  });

  it("la carte et la pastille mènent au ponton", () => {
    const [arena] = islandBossArenas({ id: "island1" });
    expect(arenaEntry(arena)).toEqual({ x: KRAKEN_DOOR.x, y: KRAKEN_DOOR.y });
    expect(islandBossArenas({ id: "prelude" })).toEqual([]);
    expect(islandBossArenas(null)).toEqual([]);
  });

  it("l'appel se fait sur le ponton, hors de l'arène, avant son bout", () => {
    const { line, half } = krakenPier();
    const [x, y, h] = line.at(-1);
    expect(KRAKEN_DOOR.y).toBe(y);
    expect(KRAKEN_DOOR.h).toBe(h);
    expect(KRAKEN_DOOR.x + KRAKEN_DOOR.r).toBeLessThan(x);
    expect(KRAKEN_DOOR.r).toBeLessThanOrEqual(half);
    expect(Math.hypot(x - KRAKEN_ARENA.x, y - KRAKEN_ARENA.y)).toBeGreaterThan(
      KRAKEN_ARENA.radius + 60
    );
  });

  it("les mêmes nombres dans le générateur (tools/hub/kraken_cove.py)", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
    const text = fs.readFileSync("tools/hub/kraken_cove.py", "utf8");
    const { x, y, radius, direction, zone } = KRAKEN_ARENA;
    expect(text).toContain(
      `"x": ${x}, "y": ${y}, "radius": ${radius}, "direction": ${direction}`
    );
    expect(text).toContain(`"zone": "${zone}"`);
    expect(text).toContain(`DOOR = (${KRAKEN_DOOR.x}, ${KRAKEN_DOOR.y})`);
  });
});
