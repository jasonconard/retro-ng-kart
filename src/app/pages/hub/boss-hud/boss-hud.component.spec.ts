import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AudioService } from "../../../engine/services/audio.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { BossHudComponent, HEART_BURST_TIME } from "./boss-hud.component";
import { FairService } from "../../../engine/hub/prelude/fair.service";
import { HubService } from "../../../engine/hub/hub.service";
import { HubRaceHud } from "../../../engine/hub/race/hub-race";
import { HubBossHud } from "../../../engine/hub/boss/hub-boss";

/** A boss fight's HUD as the race tells it */
function fightHud(
  boss: Partial<HubBossHud> = {},
  countdown: number | null = null
) {
  return {
    countdown,
    notice: null,
    boss: {
      id: "wukong",
      name: "Wukong",
      hp: 100,
      maxHp: 100,
      phase: 0,
      phases: 4,
      notches: [0.75, 0.5, 0.25],
      weak: false,
      bubble: null,
      jump: false,
      playerHp: 5,
      playerMaxHp: 5,
      outcome: null,
      hits: 0,
      time: 0,
      radar: {
        player: { x: 0, y: 0, direction: 0 },
        serpent: null,
        warning: null,
        others: [],
      },
      ...boss,
    },
  } as unknown as HubRaceHud;
}

describe("BossHudComponent: the hearts' arc", () => {
  let fixture: ComponentFixture<BossHudComponent>;
  let hub: {
    bossHeartsSlot: HTMLElement | null;
    bossHeartsFloor: HTMLElement | null;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    hub = { bossHeartsSlot: null, bossHeartsFloor: null };
    TestBed.configureTestingModule({
      imports: [BossHudComponent],
      providers: [
        { provide: HubService, useValue: hub },
        { provide: FairService, useValue: { fresh: () => null } },
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
      ],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
    fixture = TestBed.createComponent(BossHudComponent);
  });

  afterEach(() => vi.useRealTimers());

  function show(hud: HubRaceHud, intro = false) {
    fixture.componentRef.setInput("hud", hud);
    fixture.componentRef.setInput("intro", intro);
    fixture.detectChanges();
  }

  function hearts(): string[] {
    return [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll(".heart"),
    ].map((heart) => heart.className.replace("heart ", ""));
  }

  it("draws the hearts in an arc and gives its slot to the hub", () => {
    show(fightHud({ playerHp: 4 }));
    expect(hearts()).toEqual(["full", "full", "full", "full", "empty"]);
    expect(hub.bossHeartsSlot?.classList.contains("hearts-slot")).toBe(true);
    expect(hub.bossHeartsFloor?.classList.contains("gauge-slot")).toBe(true);
    const middle = (
      fixture.nativeElement as HTMLElement
    ).querySelectorAll<HTMLElement>(".heart")[2];
    expect(middle.style.transform).toContain("rotate(0deg)");
  });

  it("bursts a lost heart a moment, then empties it", () => {
    show(fightHud({ playerHp: 3 }));
    show(fightHud({ playerHp: 2 }));
    expect(hearts()).toEqual(["full", "full", "burst", "empty", "empty"]);
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll(".heart-flash")
        .length
    ).toBe(1);
    vi.advanceTimersByTime(HEART_BURST_TIME + 10);
    fixture.detectChanges();
    expect(hearts()).toEqual(["full", "full", "empty", "empty", "empty"]);
  });

  it("beats the last heart", () => {
    show(fightHud({ playerHp: 1, playerMaxHp: 3 }));
    expect(hearts()).toEqual(["beat", "empty", "empty"]);
  });

  it("on rails: the gong in the radar's place, only in hand", () => {
    const root = fixture.nativeElement as HTMLElement;
    show(fightHud({ id: "dragon-azur", gong: { ready: false, charge: 0 } }));
    expect(root.querySelector(".radar")).toBeNull();
    expect(root.querySelector(".gong")).toBeNull();
    show(fightHud({ id: "dragon-azur", gong: { ready: true, charge: 1 } }));
    expect(root.querySelector(".gong")?.textContent).toContain("Lâche !");
    show(fightHud());
    expect(root.querySelector(".radar")).not.toBeNull();
  });

  it("each boss's ability with its own icon on the victory", () => {
    const icons = ["dragon-azur", "aigle"].map((id) => {
      fixture.componentRef.setInput("reward", {
        first: true,
        coins: 0,
        accessory: null,
        success: "",
        ability: "Planeur",
        record: false,
      });
      show(fightHud({ id, outcome: "won", won: true }));
      return (fixture.nativeElement as HTMLElement).querySelector(
        ".reward.success svg"
      )?.outerHTML;
    });
    expect(icons[0]).toContain("plane");
    expect(icons[1]).toContain("mountain");
  });

  it("le pilote gagné, avec sa tête", () => {
    fixture.componentRef.setInput("reward", {
      first: true,
      coins: 600,
      accessory: null,
      success: "Loup de mer",
      ability: "Lanterne spectrale",
      pilot: { id: "capitaine-fantome", name: "Capitaine" },
      record: false,
    });
    show(fightHud({ id: "capitaine", outcome: "won", won: true }));
    const line = (fixture.nativeElement as HTMLElement).querySelector(
      ".reward.accessory"
    );
    expect(line?.textContent).toContain("Capitaine");
    expect(line?.querySelector("img")?.getAttribute("src")).toContain(
      "capitaine-fantome/head.png"
    );
  });

  it("la moto gagnée avec DJ Néon ; aucun véhicule avec un autre", () => {
    fixture.componentRef.setInput("reward", {
      first: true,
      coins: 600,
      accessory: null,
      success: "Coupure de son",
      record: false,
    });
    const text = () =>
      (fixture.nativeElement as HTMLElement).querySelector(".rewards")
        ?.textContent;
    show(fightHud({ id: "dj-neon", outcome: "won", won: true }));
    expect(text()).toContain("Moto néon");
    show(fightHud({ id: "moissonneuse", outcome: "won", won: true }));
    expect(text()).toContain("Tracteur");
    show(fightHud({ id: "capitaine", outcome: "won", won: true }));
    expect(text()).not.toContain("NOUVEAU VÉHICULE");
  });

  it("le portrait du boss : une adresse relative, le jeu publié n'est pas à la racine", () => {
    show(fightHud({}, 3), true);
    const picture = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLElement>(".intro-picture");
    expect(picture?.style.backgroundImage).toMatch(
      /^url\("assets\/img\/boss\//
    );
  });

  it("hides the hearts on the card, the victory and the defeat", () => {
    show(fightHud({}, 3), true);
    expect(hearts()).toEqual([]);
    expect(hub.bossHeartsSlot).toBeNull();
    show(fightHud({}, null), false);
    expect(hearts().length).toBe(5);
    show(fightHud({ outcome: "won" }));
    expect(hearts()).toEqual([]);
    show(fightHud({ outcome: "lost", playerHp: 0 }));
    expect(hearts()).toEqual([]);
    expect(hub.bossHeartsSlot).toBeNull();
  });

  it("fin du combat : les flèches choisissent, Entrée prend, pas tout de suite", () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    const quit = vi.fn();
    const retry = vi.fn();
    fixture.componentInstance.quit.subscribe(quit);
    fixture.componentInstance.retry.subscribe(retry);
    const press = (key: string) => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key }));
      fixture.detectChanges();
    };
    const held = () =>
      (fixture.nativeElement as HTMLElement).querySelector(".actions .held")
        ?.className;
    show(fightHud({ outcome: "won" }));
    press("Enter");
    expect(quit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(held()).toContain("primary");
    press("Enter");
    expect(quit).toHaveBeenCalledTimes(1);
    press("ArrowRight");
    expect(held()).toContain("secondary");
    press("Enter");
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
