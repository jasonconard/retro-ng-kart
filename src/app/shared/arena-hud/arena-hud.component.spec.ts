import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AudioService } from "../../engine/services/audio.service";
import { SettingsService } from "../services/settings.service";
import { ArenaHudComponent } from "./arena-hud.component";
import {
  BattleHud,
  BombHud,
  DestructionHud,
  VirusHud,
} from "../../engine/arena/arena-hud";

const battle = (over: Partial<BattleHud> = {}): BattleHud => ({
  game: "battle",
  hearts: 3,
  maxHearts: 3,
  left: 3,
  rivals: [
    { name: "Rex", driverId: "rex-rumble", isPlayer: false, out: false },
    { name: "Luna", driverId: "luna-star", isPlayer: false, out: true },
  ],
  lastOut: "Luna",
  hitsGiven: 0,
  ...over,
});

describe("ArenaHudComponent", () => {
  let fixture: ComponentFixture<ArenaHudComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [ArenaHudComponent],
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    }).compileComponents();
    TestBed.inject(SettingsService).update({ language: "fr" });
    fixture = TestBed.createComponent(ArenaHudComponent);
    element = fixture.nativeElement;
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  async function show(state: unknown, timeLeft: number | null = 134) {
    fixture.componentRef.setInput("state", state);
    fixture.componentRef.setInput("timeLeft", timeLeft);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it("shows a battle's timer, karts in play and rivals (its hearts: only in their arc)", async () => {
    await show(battle({ hearts: 2 }));
    expect(element.querySelector(".pill-time")?.textContent).toBe("2:14");
    expect(element.querySelector(".band")?.textContent).toContain("3 en lice");
    expect(element.querySelector(".box.hearts")).toBeNull();
    expect(element.querySelectorAll(".head").length).toBe(2);
    expect(element.querySelectorAll(".head.out").length).toBe(1);
  });

  it("draws the player's hearts in an arc in a battle, its host for the game", async () => {
    await show(battle({ hearts: 2, maxHearts: 4 }));
    const arc = fixture.componentInstance.heartsArc()
      ?.nativeElement as HTMLElement;
    expect(arc?.tagName).toBe("APP-HEARTS-ARC");
    const states = [...arc.querySelectorAll(".heart")].map((heart) =>
      heart.className.replace("heart ", "")
    );
    expect(states).toEqual(["full", "full", "empty", "empty"]);
    await show(battle({ hearts: 1, maxHearts: 4 }));
    expect(arc.querySelectorAll(".heart.burst").length).toBe(1);
  });

  it("has no hearts' arc in another game, nor once the battle is gone", async () => {
    await show(battle());
    expect(fixture.componentInstance.heartsArc()).toBeDefined();
    const virus: VirusHud = {
      game: "virus",
      infected: false,
      healthy: 4,
      total: 5,
    };
    await show(virus);
    expect(fixture.componentInstance.heartsArc()).toBeUndefined();
    await show(null);
    expect(element.querySelector("app-hearts-arc")).toBeNull();
  });

  it("announces a hit for 3 s, one at a time", async () => {
    await show(battle());
    expect(element.querySelector(".news")).toBeNull();
    await show(battle({ hearts: 2 }));
    expect(element.querySelector(".news")?.textContent).toContain("Touché");
    expect(element.querySelectorAll(".news").length).toBe(1);
    vi.advanceTimersByTime(3100);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector(".news.red")).toBeNull();
  });

  it("lights the edges and the countdown when the player holds the bomb", async () => {
    const bomb: BombHud = {
      game: "bomb",
      holder: { name: "Toi", driverId: "loki", isPlayer: true },
      fuseLeft: 3400,
      fuse: 10_000,
      exploded: null,
      times: [],
    };
    await show(bomb);
    expect(element.querySelector(".edges.red")).not.toBeNull();
    expect(element.querySelector(".countdown .count")?.textContent).toContain(
      "3,4"
    );
    expect(fixture.nativeElement.classList).toContain("target");
  });

  it("draws one bar a kart in the epidemic, the infected green", async () => {
    const virus: VirusHud = {
      game: "virus",
      infected: false,
      healthy: 3,
      total: 8,
    };
    await show(virus);
    expect(element.querySelectorAll(".bars i").length).toBe(8);
    expect(element.querySelectorAll(".bars i.sick").length).toBe(5);
    expect(element.querySelector(".edges")).toBeNull();
  });

  it("shows the item box's place only for games with items", async () => {
    await show(battle());
    expect(fixture.nativeElement.classList).not.toContain("items");
    fixture.componentRef.setInput("items", true);
    fixture.detectChanges();
    expect(fixture.nativeElement.classList).toContain("items");
  });

  it("shows the Peinture's shares round the timer, its gauge, the floor under you, your part", async () => {
    await show(
      { game: "paint", shares: [54, 46], ground: "own", mine: 21 },
      72
    );
    const teams = element.querySelector(".teams")?.textContent ?? "";
    expect(teams).toContain("54 %");
    expect(teams).toContain("1:12");
    expect(teams).toContain("46 %");
    const bars = element.querySelectorAll<HTMLElement>(".gauge i");
    expect([...bars].map((bar) => bar.style.width)).toEqual(["54%", "46%"]);
    expect(element.querySelector(".news.paint")?.textContent).toContain(
      "Sur ta peinture · vitesse +"
    );
    expect(element.querySelector(".paint-share")?.textContent).toContain(
      "Tu as peint 21 % de l'arène"
    );
    expect(fixture.nativeElement.classList).toContain("game-paint");
    await show(
      { game: "paint", shares: [54, 46], ground: "rival", mine: 21 },
      72
    );
    expect(element.querySelector(".news.red")?.textContent).toContain(
      "vitesse −"
    );
    // The reds taking the lead: announced
    await show({ game: "paint", shares: [48, 52], ground: null, mine: 21 }, 71);
    expect(element.querySelector(".news.red")?.textContent).toContain(
      "Les rouges passent devant"
    );
  });

  it("hors course : le kart suivi, le précédent, le suivant ; la manche terminée s'il le peut", async () => {
    const wreck: DestructionHud = {
      game: "destruction",
      round: 1,
      rounds: 3,
      phase: "fight",
      countdown: null,
      timeLeft: 20,
      outside: false,
      left: 3,
      points: 12,
      wear: { front: 1, back: 0, left: 0, right: 0 },
      heat: 1,
      wrecked: true,
      lastWreck: null,
      gain: null,
      winner: null,
      watched: null,
      others: false,
      skip: false,
      scores: [],
    };
    const steps: number[] = [];
    fixture.componentInstance.watchOther.subscribe((step) => steps.push(step));
    await show(wreck);
    expect(element.querySelector(".spectate")).toBeNull();
    await show({ ...wreck, watched: "Rex", others: true });
    expect(element.querySelector(".watching")?.textContent).toContain(
      "Tu suis Rex"
    );
    expect(element.querySelector(".end-round")).toBeNull();
    const others = element.querySelectorAll<HTMLElement>(".other");
    expect([...others].map((one) => one.textContent?.trim())).toEqual([
      "←",
      "→",
    ]);
    for (const one of others) {
      one.click();
    }
    expect(steps).toEqual([-1, 1]);
    // (sur un téléphone : des flèches, pas de touches)
    fixture.componentRef.setInput("touch", true);
    await show({ ...wreck, watched: "Rex", others: true, skip: true });
    expect(element.querySelector("kbd")).toBeNull();
    expect(element.querySelector(".end-round")).not.toBeNull();
    // (un seul roule encore : personne d'autre à suivre)
    await show({ ...wreck, watched: "Rex" });
    expect(element.querySelector(".other")).toBeNull();
  });
});
