import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import type { FaunaSighting } from "../carnet/carnet-detect";
import { ChallengeService } from "../challenges/challenge.service";
import type { HubTalkShown } from "../hub-talk";
import { HubService } from "../hub.service";
import type { IslandNpc } from "../island";
import { NoticeService } from "../notices/notice.service";
import { villageNpcs } from "../village/hub-village";
import { themeNpcs } from "../challenges/hub-theme-courses";
import type { QuestMarks } from "./hub-quests";
import { QUEST_SPOTS } from "./quest-spots.data";
import { ALL_QUESTS_PAINT, QUESTS, Quest } from "./quest-table";
import { QUESTS_STORAGE_KEY, QuestService } from "./quest.service";

const questOf = (id: string) => QUESTS.find((q) => q.id === id)!;
const npcOf = (id: string): IslandNpc =>
  [...villageNpcs(), ...themeNpcs()].find((npc) => npc.id === id)!;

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
  };
  const challenges = { run: signal<unknown>(null), award: vi.fn() };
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
  const see = (species: string) =>
    hub.onAnimals!([{ species, variant: 0, key: "a" }]);
  const play = (quest: Quest) => {
    near(quest.giver);
    expect(quests.offer()?.quest, quest.id).toBe(quest);
    expect(quests.accept()).toBe(true);
    switch (quest.kind) {
      case "find": {
        away(...(QUEST_SPOTS[quest.id] as [number, number]));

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
    const quest = questOf("balai-fugueur");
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
    expect(quests.done()).toEqual([quest.id]);
    expect(quests.active()).toBeNull();
    // (son merci reste tant qu'on ne le quitte pas, sans rien proposer)
    quests.tick();
    expect(quests.offer()).toBeNull();
    away();
    near(quest.giver);
    expect(quests.offer()?.quest.id).toBe("sandwich-gigi");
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

  it("un colis est à bord tout de suite, et le mouton suit jusqu'au retour", () => {
    play(questOf("balai-fugueur"));
    near("indice-ville");
    quests.accept();
    expect(quests.got()).toBe(true);
    away();
    const gigi = npcOf("garage-neon-harbour");
    expect(quests.target()).toEqual({ x: gigi.x, y: gigi.y });
    near(gigi.id);
    expect(quests.done()).toContain("sandwich-gigi");
    away();

    quests.attach();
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

  it("les vingt-neuf se jouent jusqu'au bout, et donnent la peinture une fois", () => {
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
