import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { skyGardenNpcs } from "../sky-garden/sky-folk";
import { forgeNpcs } from "../forges/forge-folk";
import type { FaunaSighting } from "../carnet/carnet-detect";
import { ChallengeService } from "../challenges/challenge.service";
import type { HubTalkShown } from "../hub-talk";
import { HubService } from "../hub.service";
import type { IslandNpc } from "../island";
import { NoticeService } from "../notices/notice.service";
import { villageNpcs } from "../village/hub-village";
import { themeNpcs } from "../challenges/hub-theme-courses";
import { CASE_HOME, airportNpcs } from "../airport/airport-folk";
import { Suitcase } from "../airport/suitcase";
import { balloonNpcs } from "../balloons/balloon-folk";
import { Sulker } from "../balloons/sulker";
import { bayouNpcs } from "../bayou/bayou-folk";
import { Denture } from "../bayou/denture";
import { meteoriteNpcs } from "../meteorite/meteorite-folk";
import { Soup } from "../meteorite/soup";
import { STAR_CHALLENGES } from "../meteorite/star-catalog";
import type { QuestMarks } from "./hub-quests";
import { QUEST_FLIGHTS, QUEST_SPOTS } from "./quest-spots.data";
import {
  ALL_QUESTS_PAINT,
  CRATER_PAINT,
  CRATER_QUEST,
  QUESTS,
  Quest,
  SUITCASE_QUEST,
  DENTURE_QUEST,
  SULKER_QUEST,
} from "./quest-table";
import { QUESTS_STORAGE_KEY, QuestService, REMARK_TIME } from "./quest.service";

const questOf = (id: string) => QUESTS.find((q) => q.id === id)!;
const npcOf = (id: string): IslandNpc =>
  [
    ...villageNpcs(),
    ...themeNpcs(),
    ...forgeNpcs(),
    ...skyGardenNpcs(),
    ...meteoriteNpcs(),
    ...airportNpcs(),
    ...balloonNpcs(),
    ...bayouNpcs(),
  ].find((npc) => npc.id === id)!;

describe("les petites quêtes : leur déroulé", () => {
  const kart = { x: 0, y: 0, h: 0, rotation: 0, airborne: false };
  let racing = false;
  const talk = signal<HubTalkShown | null>(null);
  const hub = {
    kart: () => kart,
    loading: signal(false),
    error: signal<string | null>(null),
    racing: () => racing,
    inDeep: signal(false),
    talk,
    bearingTo: () => 0.5,
    teleport: vi.fn(async (x: number, y: number) => ({ x, y })),
    questLines: null as ((id: string) => readonly string[] | null) | null,
    onAnimals: null as ((animals: readonly FaunaSighting[]) => void) | null,
    questMarks: null as QuestMarks | null,
    refreshTalk: vi.fn(),
    playQuest: vi.fn(),
    soup: new Soup({ x: 23_439, y: 2690, h: 34, turn: 0 }),
    suitcase: new Suitcase(CASE_HOME),
    sulker: new Sulker(),
    denture: new Denture({ x: 0, y: 0, h: 0, turn: 0 }),
  };
  const medals = signal<Record<string, number>>({});
  const challenges = { run: signal<unknown>(null), award: vi.fn(), medals };
  const notices = { push: vi.fn() };
  let quests: QuestService;

  const make = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: HubService, useValue: hub },
        { provide: ChallengeService, useValue: challenges },
        { provide: NoticeService, useValue: notices },
        {
          provide: SettingsService,
          useValue: {
            settings: signal({ language: "fr" }),
            value: { language: "fr" },
          },
        },
      ],
    });
    quests = TestBed.inject(QuestService);
    TestBed.tick();
  };

  /** Le kart près de l'habitant, sa bulle affichée (ses répliques du moment) */
  const near = (id: string) => {
    const npc = npcOf(id);
    kart.x = npc.x + 60;
    kart.y = npc.y;
    quests.tick();
    const line = hub.questLines!(id)?.[0] ?? npc.lines[0];
    talk.set({ npc, line, lineEn: line, on: true });
    quests.tick();
    return line;
  };
  const away = (x = 100, y = 100) => {
    kart.x = x;
    kart.y = y;
    talk.set(null);
    quests.tick();
  };
  /** Jusqu'à l'objet, et derrière lui s'il se sauve */
  const chase = (quest: Quest) => {
    for (const [x, y] of [
      QUEST_SPOTS[quest.id],
      ...(QUEST_FLIGHTS[quest.id] ?? []),
    ]) {
      expect(quests.got()).toBe(false);
      away(x, y);
    }
  };
  const see = (species: string) =>
    hub.onAnimals!([{ species, variant: 0, key: "a" }]);
  const play = (quest: Quest) => {
    near(quest.giver);
    expect(quests.offer()?.quest, quest.id).toBe(quest);
    expect(quests.accept()).toBe(true);
    switch (quest.kind) {
      case "find": {
        chase(quest);

        break;
      }
      case "catch": {
        for (const said of [...quest.catches!, null]) {
          const runner = {
            [SUITCASE_QUEST]: hub.suitcase,
            [DENTURE_QUEST]: hub.denture,
          }[quest.id];
          if (runner) {
            // (le temps de s'échapper : on ne le reprend pas aussitôt)
            for (let n = 0; n < 120; n++) {
              runner.move(1 / 60, 0, 0, 0, 0);
            }
          }
          const { x, y, h } = (
            quest.id === SULKER_QUEST
              ? hub.sulker.nearest()
              : (runner?.at ?? hub.soup.nearest(kart.x, kart.y))
          )!;
          // (dessous, sans sauter : rien)
          kart.h = h - 40;
          away(x, y);
          expect(quests.got()).toBe(false);
          kart.h = h - 6;
          away(x, y);
          if (said) {
            expect(quests.remark()).toBe(said[0]);
          }
        }
        kart.h = 0;

        break;
      }
      case "spot": {
        away();
        see(quest.species!);

        break;
      }
      case "visit": {
        const place = CARNET_PLACES.find((p) => p.id === quest.place)!;
        const point = place.points[0];
        kart.h = point.min ?? 0;
        for (let k = 0; k < 10; k++) {
          away(point.x, point.y);
        }
        kart.h = 0;

        break;
      }
      // No default
    }
    expect(quests.got(), quest.id).toBe(true);
    expect(near(quest.to ?? quest.giver)).toBe(quest.thanks[0]);
    away();
  };

  beforeEach(() => {
    localStorage.clear();
    racing = false;
    kart.airborne = false;
    talk.set(null);
    challenges.run.set(null);
    vi.clearAllMocks();
    make();
  });

  it("propose, prend, retrouve l'objet, rend : le merci et les pièces", () => {
    play(questOf("balai-fugueur"));
    play(questOf("sandwich-gigi"));
    vi.clearAllMocks();
    const quest = questOf("gerard-le-mouton");
    expect(near(quest.giver)).toBe(quest.ask[0]);
    expect(quests.offer()).toEqual({ quest, mode: "ask" });
    expect(quests.accept()).toBe(true);
    expect(hub.refreshTalk).toHaveBeenCalled();
    // (sa bulle donne l'indice)
    expect(near(quest.giver)).toBe(quest.wait[0]);
    expect(quests.aim()).toMatchObject({ bearing: 0.5, search: false });
    const [x, y] = QUEST_SPOTS[quest.id];
    expect(quests.target()).toEqual({ x, y });
    away(x + 150, y);
    expect(quests.aim()).toMatchObject({ bearing: null, search: true });
    // (en l'air, au-dessus : pas ramassé)
    kart.airborne = true;
    away(x, y);
    expect(quests.got()).toBe(false);
    kart.airborne = false;
    away(x + 10, y);
    expect(quests.got()).toBe(true);
    expect(notices.push).toHaveBeenCalledTimes(1);
    expect(near(quest.giver)).toBe(quest.thanks[0]);
    expect(challenges.award).toHaveBeenCalledWith(
      quest.name[0],
      quest.reward,
      "Quête réussie"
    );
    expect(challenges.award).toHaveBeenCalledTimes(1);
    expect(quests.done()).toContain(quest.id);
    expect(quests.active()).toBeNull();
    // (son merci reste tant qu'on ne le quitte pas, sans rien proposer)
    quests.tick();
    expect(quests.offer()).toBeNull();
    away();
    near(quest.giver);
    expect(quests.offer()?.quest.id).toBe("fromage-de-colin");
    // (retrouvé : il gonfle ; rendu : il se dégonfle)
    const heard = hub.playQuest.mock.calls.map(([sound]) => sound.url);
    expect(heard).toEqual([
      expect.stringContaining("bouee-gonfle"),
      expect.stringContaining("bouee-degonfle"),
    ]);
  });

  it("un farceur se sauve deux fois, se moque, puis se laisse prendre", () => {
    const quest = questOf("balai-fugueur");
    near(quest.giver);
    quests.accept();
    const [x, y] = QUEST_SPOTS[quest.id];
    const [first, second] = QUEST_FLIGHTS[quest.id];
    away(x + 50, y);
    expect(quests.remark()).toBe(quest.flees![0][0]);
    expect(quests.target()).toEqual({ x: first[0], y: first[1] });
    expect(hub.playQuest).toHaveBeenCalledTimes(1);
    // (en l'air : il attend)
    kart.airborne = true;
    away(...(first as [number, number]));
    kart.airborne = false;
    expect(quests.target()).toEqual({ x: first[0], y: first[1] });
    away(...(first as [number, number]));
    expect(quests.remark()).toBe(quest.flees![1][0]);
    expect(quests.got()).toBe(false);
    away(...(second as [number, number]));
    expect(quests.got()).toBe(true);
    expect(quests.remark()).toBeNull();
    // (laissée puis reprise : tout recommence)
    near(quest.giver);
  });

  it("en route, une réplique à mi-chemin, une fois, quelques secondes", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    const quest = questOf("fromage-de-colin");
    play(questOf("gerard-le-mouton"));
    near(quest.giver);
    quests.accept();
    const giver = npcOf(quest.giver);
    const to = npcOf(quest.to!);
    const along = (t: number) =>
      away(giver.x + (to.x - giver.x) * t, giver.y + (to.y - giver.y) * t);
    along(0.1);
    along(0.3);
    expect(quests.remark()).toBeNull();
    along(0.6);
    expect(quests.remark()).toBe(quest.aside[0]);
    clock.mockReturnValue(1000 + REMARK_TIME + 10);
    along(0.62);
    expect(quests.remark()).toBeNull();
    along(0.2);
    along(0.7);
    expect(quests.remark()).toBeNull();
    clock.mockRestore();
  });

  it("Gérard bêle en route de temps en temps, et boude quand on le cherche", () => {
    const clock = vi.spyOn(performance, "now");
    const [x, y] = QUEST_SPOTS["gerard-le-mouton"];
    const bleats = (seconds: number, at: [number, number]) => {
      hub.playQuest.mockClear();
      for (let t = 0; t < seconds; t++) {
        clock.mockReturnValue((clockNow += 1000));
        away(...at);
      }
      return hub.playQuest.mock.calls.map(([sound]) => sound);
    };
    let clockNow = 1000;
    near("indice-campagne");
    quests.accept();
    expect(bleats(60, [x + 2000, y])).toEqual([]);
    const sulks = bleats(60, [x + 150, y]);
    expect(sulks.length).toBeGreaterThanOrEqual(6);
    expect(sulks.every((s) => s.url.includes("sheep") && s.rate < 1)).toBe(
      true
    );
    away(x, y);
    const rides = bleats(60, [x + 900, y]);
    expect(rides.length).toBeGreaterThanOrEqual(4);
    expect(rides.length).toBeLessThanOrEqual(11);
    expect(rides.every((s) => s.url.includes("sheep") && s.rate > 1.3)).toBe(
      true
    );
    clock.mockRestore();
  });

  it("le dentier claque de près, Boudu soupire, la valise claque ses fermoirs", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    let now = 1000;
    const listen = (seconds: number, at: [number, number]) => {
      hub.playQuest.mockClear();
      for (let t = 0; t < seconds; t++) {
        clock.mockReturnValue((now += 1000));
        away(...at);
      }
      return hub.playQuest.mock.calls.map(([sound]) => sound);
    };
    const start = (id: string) => {
      kart.h = -500;
      near(questOf(id).giver);
      quests.accept();
      away();
    };
    start(DENTURE_QUEST);
    const { x, y } = hub.denture.at;
    const close = listen(30, [x + 40, y]);
    expect(close.length).toBeGreaterThan(7);
    expect(close.every((s) => s.url.includes("bayou-dentier"))).toBe(true);
    const farther = listen(30, [x + 160, y]);
    expect(farther[0].volume).toBeLessThan(close[0].volume / 2);
    expect(listen(30, [x + 900, y])).toEqual([]);
    start(SULKER_QUEST);
    const boudu = hub.sulker.at;
    const sighs = listen(60, [boudu.x + 40, boudu.y]);
    expect(sighs.length).toBeGreaterThanOrEqual(2);
    expect(sighs.length).toBeLessThanOrEqual(6);
    expect(sighs.every((s) => s.url.includes("ballon-boude"))).toBe(true);
    start(SUITCASE_QUEST);
    hub.playQuest.mockClear();
    for (let k = 0; k < 3; k++) {
      for (let n = 0; n < 120; n++) {
        hub.suitcase.move(1 / 60, 0, 0, 0, 0);
      }
      kart.h = hub.suitcase.at.h;
      away(hub.suitcase.at.x, hub.suitcase.at.y);
    }
    const urls = hub.playQuest.mock.calls.map(([sound]) => sound.url);
    expect(urls.map((url) => url.includes("air-attrape"))).toEqual([
      false,
      false,
      true,
    ]);
    kart.h = 0;
    clock.mockRestore();
  });

  it("plus tard : plus rien tant qu'on reste ; laisser tomber : elle se reprend", () => {
    const giver = "indice-campagne";
    near(giver);
    expect(quests.other()).toBe(true);
    near(giver);
    expect(quests.offer()).toBeNull();
    expect(hub.questLines!(giver)).toBeNull();
    away();
    near(giver);
    expect(quests.accept()).toBe(true);
    near(giver);
    expect(quests.offer()?.mode).toBe("drop");
    expect(quests.accept()).toBe(false);
    expect(quests.other()).toBe(true);
    expect(quests.active()).toBeNull();
    away();
    near(giver);
    expect(quests.offer()?.quest.id).toBe("gerard-le-mouton");
  });

  it("une seule en cours : une autre la remplace, sans rien perdre des faites", () => {
    play(questOf("balai-fugueur"));
    near("indice-campagne");
    quests.accept();
    away();
    near("indice-nord");
    expect(quests.offer()?.mode).toBe("switch");
    quests.accept();
    expect(quests.active()?.id).toBe("bonnet-de-dede");
    expect(quests.done()).toEqual(["balai-fugueur"]);
  });

  it("un colis se voit tout de suite, et le mouton suit jusqu'au retour", () => {
    play(questOf("balai-fugueur"));
    near("indice-ville");
    quests.accept();
    expect(quests.got()).toBe(true);
    away();
    quests.attach();
    quests.tick();
    // (il se voit à côté du kart)
    expect(hub.questMarks).toMatchObject({ thing: "sandwich", follows: true });
    const gigi = npcOf("garage-neon-harbour");
    expect(quests.target()).toEqual({ x: gigi.x, y: gigi.y });
    near(gigi.id);
    expect(quests.done()).toContain("sandwich-gigi");
    away();

    near("indice-campagne");
    quests.accept();
    quests.tick();
    expect(hub.questMarks).toMatchObject({ thing: "sheep", follows: false });
    away(...(QUEST_SPOTS["gerard-le-mouton"] as [number, number]));
    expect(hub.questMarks).toMatchObject({ thing: "sheep", follows: true });
    quests.detach();
    expect(hub.questMarks).toBeNull();
  });

  it("une course ou un défi : rien ne se ramasse, rien n'est proposé", () => {
    near("indice-ville");
    quests.accept();
    racing = true;
    away(...(QUEST_SPOTS["balai-fugueur"] as [number, number]));
    expect(quests.got()).toBe(false);
    expect(quests.aim()).toBeNull();
    near("indice-nord");
    expect(quests.offer()).toBeNull();
    racing = false;
    challenges.run.set({});
    near("indice-nord");
    expect(quests.offer()).toBeNull();
  });

  it("toutes se jouent jusqu'au bout, et donnent la peinture une fois", () => {
    for (const quest of QUESTS) {
      play(quest);
    }
    expect(quests.done().length).toBe(QUESTS.length);
    expect(TestBed.inject(StyleRewardsService).has(ALL_QUESTS_PAINT)).toBe(
      true
    );
    expect(challenges.award).toHaveBeenCalledTimes(QUESTS.length);
    expect(near("indice-ville")).toBe(npcOf("indice-ville").lines[0]);
  });

  it("le cratère fini, dans n'importe quel ordre : sa peinture, une fois", () => {
    const won = () => TestBed.inject(StyleRewardsService).has(CRATER_PAINT);
    const [first, second] = STAR_CHALLENGES;
    medals.set({ [first.id]: 3 });
    play(questOf(CRATER_QUEST));
    TestBed.tick();
    expect(won()).toBe(false);
    medals.set({ [first.id]: 3, [second.id]: 1 });
    TestBed.tick();
    expect(won()).toBe(true);
    medals.set({ [first.id]: 3, [second.id]: 2 });
    TestBed.tick();
    const cards = notices.push.mock.calls.filter(
      ([card]) => card.name === "Une peinture gagnée : Météorite"
    );
    expect(cards).toHaveLength(1);
    medals.set({});
  });

  it("se garde dans le navigateur et dans le fichier, l'inconnu écarté", () => {
    play(questOf("balai-fugueur"));
    near("indice-campagne");
    quests.accept();
    TestBed.tick();
    const saved = JSON.parse(localStorage.getItem(QUESTS_STORAGE_KEY)!);
    expect(saved).toEqual({
      active: { id: "gerard-le-mouton", got: false },
      done: ["balai-fugueur"],
    });
    make();
    expect(quests.active()?.id).toBe("gerard-le-mouton");
    quests.import({ active: { id: "?" }, done: ["?", "hulotte", 3] });
    expect(quests.snapshot()).toEqual({ active: null, done: ["hulotte"] });
    quests.import(undefined);
    expect(quests.snapshot()).toEqual({ active: null, done: [] });
  });
});
