import { SITE_RANGE, launchSpots } from "../challenges/challenge-starts";
import { CARNET_REGIONS } from "../carnet/carnet-catalog";
import { decodeBossArenas } from "../boss/boss-catalog";
import { CHALLENGES } from "../challenges/challenge-catalog";
import {
  CourseGround,
  closedRaceBoxes,
  featureBoxes,
} from "../challenges/course-ground";
import { gradeAt } from "../challenges/course-planner";
import { drivenPoints } from "../challenges/testing/driven-points";
import { allThemes } from "../challenges/theme-courses";
import { zoneBiomes } from "../challenges/zone-biomes";
import { Island } from "../island";
import { QUEST_SPOTS } from "../quests/quest-spots.data";
import { CUP_HOSTS, CUP_HOST_REACH } from "../cup/cup-hosts";
import { CITY_RACE, CITY_SHORE } from "../deep/city/city-course";
import { ISLAND_FOLK } from "./hub-village";
import {
  SHOP_KEEPERS,
  ZONE_MERCHANTS,
  merchantName,
  shopZone,
} from "./zone-merchants";

const DIR = "src/assets/hub/island1/";
/**
 * (en attente : le quai du Grand Prix Riviera et son site ne sont pas encore dans les
 * données de l'île ; sa commissaire est relue dès que le site `riviera` y est)
 */
const AWAITED = "riviera";
/** Ceux que l'on place par les mêmes règles : les marchands, les commissaires de coupe */
const PLACED = [
  ...ZONE_MERCHANTS,
  // (au bord de la grille de leur circuit : dans sa boîte, dans le cercle de son entrée)
  // (ceux du vaisseau et de la station, au-dessus de l'île : à part, plus bas)
  ...CUP_HOSTS.filter((host) => host.h === undefined),
];
type Point = readonly [number, number];

describe("les marchands de zone", () => {
  it("un par zone, tous sur l'île : ceux d'avant et les dix nouveaux", () => {
    // (et un aux Jardins suspendus, parmi les Légers : sky-garden/)
    const isGround = (id: string) => shopZone(id) !== "ciel";
    const keepers = [...SHOP_KEEPERS.keys()].filter(isGround);
    const zones = keepers.map((id) => shopZone(id)!);
    expect(zones.sort()).toEqual(CARNET_REGIONS.map((r) => r.id).sort());
    for (const id of keepers) {
      expect(ISLAND_FOLK.filter((folk) => folk.id === id).length, id).toBe(1);
    }
    expect(SHOP_KEEPERS.size).toBe(keepers.length + 1);
    expect(merchantName("ciel")).toBe("Oscar Contrepoids");
    expect(ZONE_MERCHANTS).toHaveLength(10);
    expect(shopZone("village-mechanic")).toBe("campagne");
    expect(shopZone("marchand-cote")).toBe("cote");
    expect(shopZone("indice-ville")).toBeNull();
    expect(shopZone(undefined)).toBeNull();
  });

  it("des répliques courtes, dans les deux langues", () => {
    for (const { id, lines, linesEn } of ZONE_MERCHANTS) {
      expect(lines.length, id).toBeGreaterThanOrEqual(2);
      expect(linesEn?.length, id).toBe(lines.length);
      for (const line of [...lines, ...linesEn!]) {
        expect(line.length, line).toBeLessThanOrEqual(125);
      }
    }
  });

  it("au bon endroit : son biome, au sec, à plat, loin des routes, des défis et des voisins", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding?: string): string | Uint8Array;
    };
    const json = <T>(name: string) =>
      JSON.parse(fs.readFileSync(`${DIR}${name}`, "utf8") as string) as T;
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
    const island = await Island.load(DIR);
    for (const folk of PLACED) {
      await island.ensureAround(folk.x, folk.y, 300);
    }
    globalThis.fetch = original;
    const ground = new CourseGround(island, {
      circuits: [
        ...featureBoxes(json("features.json")),
        ...closedRaceBoxes(json("races.json")),
      ],
      bosses: decodeBossArenas(island.info.bosses),
      spots: ((island.info.hintSteles ?? []) as { x: number; y: number }[]).map(
        (s) => [s.x, s.y, 90] as const
      ),
    });
    const at = (p: { x: number; y: number }): Point => [p.x, p.y];
    const entrances = island.info.sites
      .filter((site) => site.kind !== "place")
      .map(at);
    const apart = (who: string, points: readonly Point[], [x, y]: Point) => ({
      who,
      d: Math.min(...points.map(([a, b]) => Math.hypot(a - x, b - y))),
    });
    const built = island.info.sites.some((site) => site.id === AWAITED);
    for (const folk of PLACED) {
      if (!built && "cup" in folk && folk.circuit === AWAITED) {
        continue;
      }
      const { id, x, y } = folk;
      const host = "cup" in folk ? folk : null;
      if ("zone" in folk) {
        expect(zoneBiomes(folk.zone), id).toContain(island.biomeAt(x, y)?.id);
      }
      expect(ground.inside(x, y), id).toBe(true);
      expect(ground.reserved(x, y), id).toBe(
        !!host && host.circuit !== CITY_RACE
      );
      expect(gradeAt(ground, x, y), id).toBeLessThan(0.35);
      for (const r of host ? [0, 6, 11] : [0, 8, 14]) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
          expect(
            [
              ground.wet(px, py),
              ground.blocked(px, py),
              ground.covered(px, py),
              ground.road(px, py),
            ],
            `${id} (${Math.round(px)}, ${Math.round(py)})`
          ).toEqual([false, false, false, false]);
        }
      }
      const spot: Point = [x, y];
      // (hors de portée de voix des autres : TALK_NEAR ; la touche d'un départ ou d'une
      // course est à eux)
      const others = [
        ...ISLAND_FOLK.filter((f) => f.id !== folk.id),
        ...allThemes().map((t) => t.npc),
        ...(island.info.npcs ?? []),
      ].map(at);
      const starts = launchSpots(CHALLENGES, island.info.sites).map(at);
      if (host) {
        // (à côté du départ, sans que la ligne elle-même soit à portée de sa touche)
        const site =
          host.circuit === CITY_RACE
            ? CITY_SHORE
            : island.info.sites.find((one) => one.id === host.circuit)!;
        const d = Math.hypot(site.x - x, site.y - y);
        expect(d, id).toBeGreaterThan(CUP_HOST_REACH + 20);
        expect(d, id).toBeLessThan(200);
        expect(apart("", drivenPoints(), spot).d, id).toBeGreaterThan(30);
        expect(apart("", starts, spot).d, id).toBeGreaterThan(200);
        expect(apart("", others, spot).d, id).toBeGreaterThan(220);
        continue;
      }
      const checks = [
        [apart("un parcours", drivenPoints(), spot), 50],
        [apart("un départ", starts, spot), 200],
        [apart("un lieu", island.info.sites.map(at), spot), 300],
        // (dans son cercle, l'entrée passe devant la boutique)
        [apart("une entrée", entrances, spot), SITE_RANGE + 80],
        [apart("une quête", Object.values(QUEST_SPOTS), spot), 150],
        [apart("un voisin", others, spot), 220],
      ] as const;
      for (const [{ who, d }, least] of checks) {
        expect(d, `${id} : ${who}`).toBeGreaterThan(least);
      }
    }
    for (const host of CUP_HOSTS.filter((one) => one.h !== undefined)) {
      const site = island.info.sites.find((one) => one.id === host.circuit)!;
      expect(host.h, host.id).toBe(site.h);
      const d = Math.hypot(site.x - host.x, site.y - host.y);
      expect(d, host.id).toBeGreaterThan(CUP_HOST_REACH + 10);
      expect(d, host.id).toBeLessThan(200);
    }
  }, 60_000);
});
