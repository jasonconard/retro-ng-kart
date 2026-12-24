import { CARNET_PLACES, CARNET_REGIONS } from "../carnet/carnet-catalog";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { COURSES } from "../challenges/challenge-courses";
import {
  CourseGround,
  closedRaceBoxes,
  featureBoxes,
} from "../challenges/course-ground";
import { gradeAt } from "../challenges/course-planner";
import { ROUTE_COURSES } from "../challenges/route-courses";
import {
  THEME_COURSES,
  ThemeCourse,
  allThemes,
} from "../challenges/theme-courses";
import { zoneBiomes } from "../challenges/zone-biomes";
import { decodeBossArenas } from "../boss/boss-catalog";
import { Island } from "../island";
import { RARE_KINDS, RareId } from "../rare/rare-table";
import { GARAGE_KEEPER, VILLAGE_FOLK } from "./village-folk";
import { ISLAND_FOLK } from "./hub-village";
import { Compass, FIELD_GARAGES, ZONE_FOLK } from "./zone-folk";

const DIR = "src/assets/hub/island1/";
let fs: { readFileSync(path: string, encoding?: string): string | Uint8Array };
const json = <T>(name: string) =>
  JSON.parse(fs.readFileSync(`${DIR}${name}`, "utf8") as string) as T;

type Point = readonly [number, number];

/** L'angle (degrés, 0 au nord, 90 à l'est) de chaque côté */
const SIDES: Record<Compass, number> = {
  nord: 0,
  "nord-est": 45,
  est: 90,
  "sud-est": 135,
  sud: 180,
  "sud-ouest": 225,
  ouest: 270,
  "nord-ouest": 315,
};
/** Les mots d'une météo, d'une heure, dans une réplique */
const WEATHER_WORDS: Record<string, RegExp> = {
  cloudy: /gris/,
  snow: /neige/,
  "sea-spray": /embruns/,
  "starry-night": /étoilées/,
  rainy: /pluie|pleut/,
  spores: /spores/,
  "morning-mist": /brume/,
  blizzard: /blizzard/,
  ash: /cendres/,
  sunny: /soleil/,
};

/** Les points de chaque parcours de défi (là où l'on roule) */
function coursePoints(): Point[] {
  const themes = (theme: ThemeCourse): Point[] => [
    ...(theme.route?.path ?? []),
    ...(theme.route?.gates ?? []).map((g): Point => [g.x, g.y]),
    ...(theme.pads ?? []).map((p): Point => [p.x, p.y]),
    ...(theme.items ?? []).map((p): Point => [p.x, p.y]),
    ...(theme.ramps ?? []).flatMap((r): Point[] => [
      [r.a[0], r.a[1]],
      [r.b[0], r.b[1]],
    ]),
  ];
  return [
    ...allThemes().flatMap(themes),
    ...ROUTE_COURSES.flatMap((route) => route.path as readonly Point[]),
    ...Object.values(COURSES).flatMap((zone): Point[] => [
      ...(zone?.trial?.path ?? []),
      ...(zone?.drift?.gates ?? []).map((g): Point => [g.x, g.y]),
      ...(zone?.jump?.targets ?? []).map((t): Point => [t.x, t.y]),
    ]),
  ];
}

describe("les habitants des zones", () => {
  beforeAll(async () => {
    fs = (await import(/* @vite-ignore */ "node:fs" as string)) as typeof fs;
  });

  it("a un habitant utile par zone : un donneur de défi partout, un indice où il manquait", () => {
    for (const region of CARNET_REGIONS) {
      expect(THEME_COURSES[region.id]?.themes.length, region.id).toBeTruthy();
      const hints = ZONE_FOLK.filter(
        (f) => f.zone === region.id && f.role === "indice"
      );
      // (Vieux Brumaire aux collines sakura, Père Marée dans le sud)
      const elsewhere = ["sakura", "sud"].includes(region.id);
      expect(hints.length, region.id).toBe(elsewhere ? 0 : 1);
    }
  });

  it("a des identifiants uniques et des répliques courtes", () => {
    const ids = [
      ...ISLAND_FOLK.map((f) => f.id),
      ...allThemes().map((t) => t.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const folk of ZONE_FOLK) {
      expect(ISLAND_FOLK).toContain(folk);
      expect(folk.lines.length, folk.id).toBeGreaterThanOrEqual(2);
      for (const line of folk.lines) {
        expect(line.length, line).toBeLessThanOrEqual(125);
      }
    }
  });

  it("ne vend rien de nouveau : les garages ouvrent la boutique de Clémence", () => {
    const shops = ZONE_FOLK.filter((f) => f.role === "commerce");
    expect(shops.map((f) => f.id)).toEqual([...FIELD_GARAGES]);
    expect(VILLAGE_FOLK.some((f) => f.id === GARAGE_KEEPER)).toBe(true);
  });

  it("donne des indices vrais : l'animal, le défi, le lieu, et leur côté", () => {
    const spots = json<{
      rareFauna: { species: string; spots: number[][] }[];
    }>("island.json").rareFauna;
    for (const folk of ZONE_FOLK) {
      for (const { text, about, toward } of folk.says) {
        expect(folk.role === "commerce" || !!about, text).toBe(true);
        let targets: Point[] = [];
        if (about && "species" in about) {
          const kind = RARE_KINDS[about.species as RareId];
          expect(kind, text).toBeDefined();
          expect(zoneBiomes(folk.zone), text).toContain(kind.biome);
          targets = (
            spots.find((s) => s.species === about.species)?.spots ?? []
          ).map(([x, y]): Point => [x, y]);
          expect(targets.length, text).toBeGreaterThan(0);
          // (sa météo, son heure : dites dans la réplique)
          const weathers: readonly string[] = kind.weathers;
          if (weathers.length > 0) {
            expect(
              weathers.some((id) => WEATHER_WORDS[id]?.test(text)),
              text
            ).toBe(true);
          }
          const [from, to] = kind.hours;
          if (from > to) {
            expect(text).toMatch(/nuit/i);
          } else if (from >= 16) {
            expect(text).toMatch(/soir|fin de journée/i);
          } else if (to <= 12) {
            expect(text).toMatch(/matin/i);
          } else if (to - from < 24) {
            expect(text).toMatch(/jour/i);
          }
        } else if (about && "challenge" in about) {
          const challenge = CHALLENGES.find((c) => c.id === about.challenge);
          expect(challenge?.region, text).toBe(folk.zone);
          targets = [[challenge!.start!.x, challenge!.start!.y]];
          // (celui qui le propose est nommé : son prénom)
          const giver = challenge!.theme!.entry.giver.name.split(/[ ,]/);
          expect(
            giver.some((word) => word.length > 2 && text.includes(word)),
            text
          ).toBe(true);
        } else if (about && "place" in about) {
          const place = CARNET_PLACES.find((p) => p.id === about.place);
          expect(place, text).toBeDefined();
          targets = [[place!.points[0].x, place!.points[0].y]];
        }
        // (un côté annoncé : écrit dans la réplique, et le bon, à un demi-quart près)
        const said = /(?:^|\s)(?:au |à l')(?:nord|sud|est|ouest)/i.test(text);
        expect(said, text).toBe(!!toward);
        if (toward) {
          expect(text.toLowerCase()).toContain(toward);
          for (const [x, y] of targets) {
            const angle = (Math.atan2(x - folk.x, folk.y - y) * 180) / Math.PI;
            const gap = Math.abs(
              ((((angle - SIDES[toward]) % 360) + 540) % 360) - 180
            );
            expect(gap, `${text} (${Math.round(angle)}°)`).toBeLessThan(50);
          }
        }
      }
    }
  });

  it("se tient au bon endroit : son biome, au sec, hors des routes, des circuits, des arènes et des défis", async () => {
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
    for (const folk of ZONE_FOLK) {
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
    const driven = coursePoints();
    const starts = CHALLENGES.flatMap((c) => (c.start ? [c.start] : []));
    for (const folk of ZONE_FOLK) {
      const { x, y } = folk;
      expect(zoneBiomes(folk.zone), folk.id).toContain(
        island.biomeAt(x, y)?.id
      );
      expect(ground.inside(x, y), folk.id).toBe(true);
      expect(ground.reserved(x, y), folk.id).toBe(false);
      expect(gradeAt(ground, x, y), folk.id).toBeLessThan(0.35);
      for (const r of [0, 8, 14]) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r;
          expect(
            [
              ground.wet(px, py),
              ground.blocked(px, py),
              ground.covered(px, py),
              ground.road(px, py),
            ],
            `${folk.id} (${Math.round(px)}, ${Math.round(py)})`
          ).toEqual([false, false, false, false]);
        }
      }
      const near = (points: readonly Point[]) =>
        Math.min(...points.map(([a, b]) => Math.hypot(a - x, b - y)));
      expect(near(driven), `${folk.id} : sur un parcours`).toBeGreaterThan(50);
      // (pas dans le cercle d'un départ : sa touche est celle du défi)
      expect(
        near(starts.map((s): Point => [s.x, s.y])),
        `${folk.id} : près d'un départ`
      ).toBeGreaterThan(200);
      const others: Point[] = [
        ...ISLAND_FOLK.filter((f) => f !== folk),
        ...allThemes().map((t) => t.npc),
        ...(island.info.npcs ?? []),
      ].map((p): Point => [p.x, p.y]);
      expect(near(others), `${folk.id} : voisin`).toBeGreaterThan(220);
    }
  }, 60_000);
});
