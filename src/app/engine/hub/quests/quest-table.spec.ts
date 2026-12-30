import { CELESTINE_ID } from "../balloons/balloon-folk";
import { GEDEON_ID } from "../bayou/bayou-folk";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
  CARNET_SPECIES,
} from "../carnet/carnet-catalog";
import { propSighting } from "../carnet/carnet-detect";
import { decodeBossArenas } from "../boss/boss-catalog";
import {
  CourseGround,
  closedRaceBoxes,
  featureBoxes,
} from "../challenges/course-ground";
import { clearDisk, planWay, trialStarts } from "../challenges/course-planner";
import { themeNpcs } from "../challenges/hub-theme-courses";
import { drivenPoints } from "../challenges/testing/driven-points";
import { forgeNpcs } from "../forges/forge-folk";
import { Island } from "../island";
import { villageNpcs } from "../village/hub-village";
import { skyGardenNpcs } from "../sky-garden/sky-folk";
import { Compass, ZONE_FOLK } from "../village/zone-folk";
import { QUEST_FLIGHTS, QUEST_SPOTS } from "./quest-spots.data";
import { ODETTE_ID, airportNpcs } from "../airport/airport-folk";
import { BINOCLE, meteoriteNpcs } from "../meteorite/meteorite-folk";
import { GROUND_QUESTS, QUESTS, QUEST_GIVERS, Quest } from "./quest-table";
import { QUEST_FLEE } from "./quest.service";

const DIR = "src/assets/hub/island1/";
let fs: { readFileSync(path: string, encoding?: string): string | Uint8Array };
const json = <T>(name: string) =>
  JSON.parse(fs.readFileSync(`${DIR}${name}`, "utf8") as string) as T;

type Point = readonly [number, number];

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

const npcOf = (id: string) =>
  [
    ...villageNpcs(),
    ...themeNpcs(),
    ...forgeNpcs(),
    ...skyGardenNpcs(),
    ...meteoriteNpcs(),
    ...airportNpcs(),
  ].find((npc) => npc.id === id);
const placeOf = (id: string) => CARNET_PLACES.find((place) => place.id === id);

/** Où elle mène d'abord */
function goal(quest: Quest): Point {
  if (quest.kind === "carry") {
    const npc = npcOf(quest.to!)!;
    return [npc.x, npc.y];
  }
  if (quest.kind === "visit") {
    const { x, y } = placeOf(quest.place!)!.points[0];
    return [x, y];
  }
  return QUEST_SPOTS[quest.id];
}

const FORGES = forgeNpcs()[0].id;

describe("les petites quêtes : la table", () => {
  beforeAll(async () => {
    fs = (await import(/* @vite-ignore */ "node:fs" as string)) as typeof fs;
  });

  it("en a deux ou trois par zone, d'un habitant de la zone", () => {
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
    for (const { id } of CARNET_REGIONS) {
      const own = QUESTS.filter((q) => q.zone === id);
      expect(own.length, id).toBeGreaterThanOrEqual(2);
      expect(own.length, id).toBeLessThanOrEqual(3);
      // (au volcan, Marteline des forges en a une aussi)
      const givers = new Set(own.map((q) => q.giver));
      givers.delete(FORGES);
      expect(givers.size, id).toBe(1);
    }
    // (et une au ciel, aux Jardins suspendus ; une au cratère de la météorite ; une à l'aéroport ; une aux montgolfières ; une au bayou)
    expect(QUESTS.length - GROUND_QUESTS.length).toBe(5);
    const sky = new Set(skyGardenNpcs().map(({ id }) => id));
    for (const giver of QUEST_GIVERS.filter(
      (id) =>
        ![FORGES, BINOCLE.id, ODETTE_ID, CELESTINE_ID, GEDEON_ID].includes(
          id
        ) && !sky.has(id)
    )) {
      const zones = QUESTS.filter((q) => q.giver === giver).map((q) => q.zone);
      const folk = ZONE_FOLK.find((f) => f.id === giver);
      expect(folk, giver).toBeDefined();
      expect(zones, giver).toEqual(zones.map(() => folk!.zone));
    }
  });

  it("tient dans la bulle, dans les deux langues, pour 20 à 80 pièces", () => {
    for (const quest of QUESTS) {
      for (const said of [quest.ask, quest.wait, quest.thanks]) {
        for (const text of said) {
          expect(text.length, text).toBeGreaterThan(5);
          expect(text.length, text).toBeLessThanOrEqual(125);
        }
      }
      // (dans la pastille de la quête : deux lignes au plus)
      for (const text of [
        quest.aside,
        ...(quest.flees ?? []),
        ...(quest.catches ?? []),
      ].flat()) {
        expect(text.length, text).toBeGreaterThan(5);
        expect(text.length, text).toBeLessThanOrEqual(62);
      }
      for (const text of quest.name) {
        expect(text.length, text).toBeLessThanOrEqual(30);
      }
      expect(quest.reward).toBeGreaterThanOrEqual(20);
      expect(quest.reward).toBeLessThanOrEqual(80);
    }
  });

  it("cite un habitant, un lieu, une bête qui existent", () => {
    for (const quest of QUESTS) {
      const { id, kind } = quest;
      expect(!!quest.thing, id).toBe(kind === "find" || kind === "carry");
      expect(QUEST_FLIGHTS[id]?.length ?? 0, id).toBe(quest.flees?.length ?? 0);
      expect(!!quest.to, id).toBe(kind === "carry");
      expect(!!quest.species, id).toBe(kind === "spot");
      expect(id in QUEST_SPOTS, id).toBe(kind === "find" || kind === "spot");
      if (quest.to) {
        const npc = npcOf(quest.to);
        expect(npc, id).toBeDefined();
        // (nommé dans la demande : un de ses mots)
        const words = npc!.name.split(/[ ,]/).filter((w) => w.length > 2);
        expect(
          words.some((word) => quest.ask[0].includes(word)),
          `${id} : ${npc!.name}`
        ).toBe(true);
      }
      if (kind === "visit" || kind === "find") {
        expect(placeOf(quest.place!), id).toBeDefined();
      }
      if (quest.species) {
        expect(
          CARNET_SPECIES.some((s) => s.id === quest.species),
          id
        ).toBe(true);
      }
    }
    expect(
      Object.keys(QUEST_SPOTS).every((id) => QUESTS.some((q) => q.id === id))
    ).toBe(true);
  });

  it("annonce le bon côté, et mène assez loin pour une balade", () => {
    // (la soupe : meteorite.spec.ts ; la valise : suitcase.spec.ts)
    for (const quest of QUESTS.filter(({ kind }) => kind !== "catch")) {
      const giver = npcOf(quest.giver)!;
      const [x, y] = goal(quest);
      const texts = `${quest.ask[0]} ${quest.wait[0]}`.toLowerCase();
      const said =
        /(?:^|\s)(?:au |à l'|du )(?:nord|sud|est|ouest)|au (?:nord|sud)-(?:est|ouest)/.test(
          texts
        );
      expect(said, `${quest.id} : ${texts}`).toBe(!!quest.toward);
      if (quest.toward) {
        expect(texts).toContain(quest.toward);
        const angle = (Math.atan2(x - giver.x, giver.y - y) * 180) / Math.PI;
        const gap = Math.abs(
          ((((angle - SIDES[quest.toward]) % 360) + 540) % 360) - 180
        );
        expect(gap, `${quest.id} (${Math.round(angle)}°)`).toBeLessThan(50);
      }
      expect(Math.hypot(x - giver.x, y - giver.y), quest.id).toBeGreaterThan(
        260
      );
    }
  });

  it("pose ses objets là où un kart arrive, et ses bêtes là où elles vivent", async () => {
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
    for (const [x, y] of Object.values(QUEST_SPOTS)) {
      await island.ensureAround(x, y, 1500);
    }
    globalThis.fetch = original;
    const ground = new CourseGround(island, {
      circuits: [
        ...featureBoxes(json("features.json")),
        ...closedRaceBoxes(json("races.json")),
      ],
      bosses: decodeBossArenas(island.info.bosses),
      spots: [],
    });
    const driven = drivenPoints();
    for (const quest of QUESTS) {
      const spot = QUEST_SPOTS[quest.id];
      if (!spot) {
        continue;
      }
      const [x, y] = spot;
      if (quest.kind === "find") {
        expect(clearDisk(ground, x, y, 14, 0.35), quest.id).toBe(true);
        expect(ground.road(x, y), quest.id).toBe(false);
        expect(ground.reserved(x, y), quest.id).toBe(false);
        const near = Math.min(
          ...driven.map(([a, b]) => Math.hypot(a - x, b - y))
        );
        expect(near, quest.id).toBeGreaterThan(40);
        // (un farceur se sauve là où un kart va aussi, assez près pour le suivre)
        let from = spot;
        for (const to of QUEST_FLIGHTS[quest.id] ?? []) {
          expect(clearDisk(ground, to[0], to[1], 14, 0.35), quest.id).toBe(
            true
          );
          expect(ground.road(to[0], to[1]), quest.id).toBe(false);
          expect(ground.reserved(to[0], to[1]), quest.id).toBe(false);
          const jump = Math.hypot(to[0] - from[0], to[1] - from[1]);
          expect(jump, quest.id).toBeGreaterThan(QUEST_FLEE + 40);
          expect(jump, quest.id).toBeLessThan(420);
          expect(
            planWay(ground, [from[0], from[1]], [to[0], to[1]]),
            quest.id
          ).toBeTruthy();
          from = to;
        }
        // (un chemin y mène depuis le lieu cité)
        const at = placeOf(quest.place!)!.points[0];
        expect(Math.hypot(at.x - x, at.y - y), quest.id).toBeLessThan(720);
        expect(
          trialStarts(ground, at.x, at.y, 8).some((from) =>
            planWay(ground, from, [x, y])
          ),
          quest.id
        ).toBe(true);
        continue;
      }
      const rare = island.info.rareFauna?.find(
        (one) => one.species === quest.species
      );
      const size = island.info.region * island.info.cell;
      const props =
        island.region(Math.floor(x / size), Math.floor(y / size))?.props ?? [];
      const there = rare
        ? rare.spots.some(([a, b]) => Math.hypot(a - x, b - y) < 2)
        : props.some(
            (prop) =>
              Math.hypot(prop.x - x, prop.y - y) < 2 &&
              propSighting(island.info.propTypes[prop.type], prop)?.species ===
                quest.species
          );
      expect(there, `${quest.id} : ${quest.species}`).toBe(true);
    }
  }, 60_000);
});
