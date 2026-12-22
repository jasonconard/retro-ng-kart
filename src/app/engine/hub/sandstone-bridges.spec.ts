import { beforeAll, describe, expect, it, vi } from "vitest";
import { GRAVITY, MAX_RISE, TAKE_OFF_GAP } from "../models/racer";
import { TunnelTerrain } from "./hub-tunnels";
import { Island } from "./island";

interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding?: string): string | Uint8Array;
}

const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const BASE = "src/assets/hub/island1/";

/** fetch, as the game's, on the files on the disk */
function diskFetch(fs: NodeFs) {
  return async (url: string) => {
    const ok = fs.existsSync(url);
    return {
      ok,
      json: async () =>
        ok ? JSON.parse(fs.readFileSync(url, "utf8") as string) : [],
      arrayBuffer: async () => {
        const bytes = fs.readFileSync(url) as Uint8Array;
        return bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        );
      },
    };
  };
}

/**
 * A kart driven along a path (a point a tick), from a height: where it took off,
 * its biggest step, where a wall stopped it (the ground's grip 0: a rail, a post)
 */
function drive(terrain: TunnelTerrain, path: [number, number][], from: number) {
  let h = from;
  let vz = 0;
  let airborne = false;
  const offs: [number, number][] = [];
  const walls: [number, number][] = [];
  let step = 0;
  /** The deepest a jump fell from its take-off (px), its lowest height */
  let drop = 0;
  let takeOff = 0;
  let lowest = from;
  for (const [x, y] of path) {
    terrain.follow(x, y, h, airborne);
    const floor = terrain.heightAt(x, y);
    if (terrain.ground(x, y) === 0) {
      walls.push([Math.round(x), Math.round(y)]);
    }
    if (airborne) {
      vz -= GRAVITY;
      h = Math.max(floor, h + vz);
      airborne = h > floor;
      if (!airborne) {
        drop = Math.max(drop, takeOff - h);
      }
    } else {
      const follow = floor - h;
      const fall = Math.min(vz, MAX_RISE) - GRAVITY;
      step = Math.max(step, Math.abs(follow));
      if (follow < fall - TAKE_OFF_GAP && follow < -TAKE_OFF_GAP) {
        airborne = true;
        offs.push([Math.round(x), Math.round(y)]);
        takeOff = h;
        vz = fall;
        h += vz;
      } else {
        vz = Math.min(follow, MAX_RISE);
        h = floor;
      }
    }
    lowest = Math.min(lowest, h);
  }
  return { offs, walls, step, h, drop, lowest };
}

/**
 * Les ponts de corde des piliers de grès (tools/hub/sandstone_biome.py DECKS) roulés
 * d'un bout à l'autre sur l'île exportée, dans les deux sens, au centre et à un tiers
 * de leur demi-largeur : jamais un mur, jamais en l'air, pas de marche
 */
describe("Piliers de grès : les ponts de corde se traversent", () => {
  let island: Island | null = null;
  let decks: { id: string; line: [number, number, number][]; half: number }[] =
    [];

  beforeAll(async () => {
    const fs = await nodeFs();
    if (!fs.existsSync(`${BASE}island.json`)) {
      return;
    }
    vi.stubGlobal("fetch", diskFetch(fs));
    island = await Island.load(BASE);
    decks = (
      (island.info as unknown as { decks?: typeof decks }).decks ?? []
    ).filter((deck) => deck.id.startsWith("gres-pont"));
    for (const deck of decks) {
      const [x, y] = deck.line[0];
      await island.ensureAround(x, y, 900);
    }
    vi.unstubAllGlobals();
  }, 60_000);

  it("chacun, dans les deux sens, du palier au palier", () => {
    if (!island) {
      return;
    }
    expect(decks.length).toBeGreaterThanOrEqual(5);
    const terrain = new TunnelTerrain(island);
    const failures: string[] = [];
    for (const deck of decks) {
      const ends = [deck.line[0], deck.line.at(-1)!];
      for (const [a, b] of [ends, [ends[1], ends[0]]]) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const length = Math.hypot(dx, dy);
        const ux = dx / length;
        const uy = dy / length;
        for (const side of [0, -deck.half / 3, deck.half / 3]) {
          const path: [number, number][] = [];
          // (de 40 px avant le bout sur le palier à 40 px après l'autre, 2,4 px un pas)
          for (let d = -40; d <= length + 40; d += 2.4) {
            path.push([a[0] + ux * d - uy * side, a[1] + uy * d + ux * side]);
          }
          const [sx, sy] = path[0];
          const { walls, step, drop, lowest } = drive(
            terrain,
            path,
            island.heightAt(sx, sy)
          );
          // (un petit saut au bout du tablier, le palier un peu plus bas : admis ;
          // jamais au fond de la gorge, jamais un mur)
          const bottom = Math.min(a[2], b[2]) - deck.half;
          if (walls.length > 0 || step > 4 || drop > 8 || lowest < bottom) {
            failures.push(
              `${deck.id} ${a[0]},${a[1]} → ${b[0]},${b[1]} (côté ${side.toFixed(1)}): ` +
                `murs ${JSON.stringify(walls.slice(0, 2))}, marche ${step.toFixed(1)}, ` +
                `chute ${drop.toFixed(1)}, plus bas ${lowest.toFixed(0)} (bouts ${a[2]}, ${b[2]})`
            );
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
