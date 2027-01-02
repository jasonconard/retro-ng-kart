import { CHALLENGE_MUSIC, DUEL_MUSIC } from "../../music/library/music-catalog";
import { FORMER_MEDALS } from "./challenge-former-medals.data";
import { rematchIn } from "./rematch";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { TestBed } from "@angular/core/testing";
import { signal } from "@angular/core";
import { EXAM_CHALLENGES } from "../school/exam-specs";
import {
  CHALLENGES_STORAGE_KEY,
  ChallengeMarks,
  ChallengeService,
  START_RADIUS,
} from "./challenge.service";
import {
  BASE_KINDS,
  CHALLENGES,
  COSMETICS,
  formatTime,
  formatValue,
  legacyMedalOf,
  medalOf,
  ofPlace,
} from "./challenge-catalog";
import { DRIFT_POINTS } from "./challenge-rules";
import { RoutePath } from "./theme-rules";
import { CourseGate, forwardOf } from "./challenge-courses";
import { HubService } from "../hub.service";
import { CarnetService } from "../carnet/carnet.service";
import { HubClockService } from "../hub-clock.service";
import { AudioService } from "../../services/audio.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { RacerStatus } from "../../models/racer";

/** A point's x, y (the name aside) */
const jasmineLike = (x: number, y: number) =>
  expect.objectContaining({ x, y }) as unknown;

describe("challenge catalog", () => {
  it("has a time trial, a drift, a jump and a notebook challenge per region", () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    for (const kind of ["trial", "drift", "jump", "carnet"]) {
      expect(CHALLENGES.some((c) => c.kind === kind)).toBe(true);
    }
    for (const challenge of CHALLENGES) {
      const [bronze, silver, gold] = challenge.medals;
      if (challenge.lower) {
        expect(bronze).toBeGreaterThan(silver);
        expect(silver).toBeGreaterThan(gold);
      } else {
        expect(bronze).toBeLessThanOrEqual(silver);
        expect(silver).toBeLessThanOrEqual(gold);
      }
    }
  });

  it("names the sakura hills' and the bamboo grove's challenges after their places", () => {
    const of = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    // (the clearing, now the bamboo grove's, still the sakura time trial's start)
    expect(of("trial-sakura").start?.name).toBe("Clairière des bambous");
    expect(of("drift-sakura").start?.name).toBe("Dojo Sakura");
    expect(of("jump-sakura").start?.name).toBe("Dojo Sakura");
    // (the bamboo grove's: from its alley to its oratory, its drift and
    // its jump at the fountain; never from Wukong's arena)
    expect(of("trial-bambou").name).toBe(
      "Allée des Lanternes → Oratoire du Roi singe"
    );
    expect(of("drift-bambou").start?.name).toBe("Oratoire du Roi singe");
    expect(of("jump-bambou").start?.name).toBe("Fontaine des Moines");
    expect(of("carnet-bambou").medals).toEqual([1, 3, 4]);
  });

  it("lays each base challenge on its course: gates, a ramp and targets", () => {
    for (const challenge of CHALLENGES) {
      switch (challenge.kind) {
        case "drift": {
          expect(challenge.drift!.gates.length).toBeGreaterThanOrEqual(6);
          // (un tracé dessiné : une porte par longue courbe, qui vaut plus)
          expect(challenge.medals[0]).toBe(
            (challenge.drift!.path ? 70 : 60) * challenge.drift!.gates.length
          );

          break;
        }
        case "jump": {
          expect(challenge.jump!.targets.length).toBe(3);
          expect(challenge.tries).toBe(5);

          break;
        }
        case "trial": {
          expect(challenge.trial!.gates.length).toBeGreaterThanOrEqual(4);
          expect(challenge.finish).toEqual(
            jasmineLike(challenge.trial!.finish.x, challenge.trial!.finish.y)
          );

          break;
        }
        // No default
      }
      // (le littoral n'avait pas de contre-la-montre avant l'étape 2)
      if (
        BASE_KINDS.includes(challenge.kind) &&
        challenge.id !== "trial-cote"
      ) {
        expect(challenge.legacy).not.toBeNull();
      }
    }
  });

  it("says « de » and a place's name as one says it (elided, contracted)", () => {
    expect(ofPlace("Oratoire du Roi singe")).toBe("de l'Oratoire du Roi singe");
    expect(ofPlace("Fontaine des Moines")).toBe("de la Fontaine des Moines");
    expect(ofPlace("Temple sakura")).toBe("du Temple sakura");
    expect(ofPlace("Sources chaudes des Macaques")).toBe(
      "des Sources chaudes des Macaques"
    );
    expect(ofPlace("Ermitage des Nuées")).toBe("de l'Ermitage des Nuées");
    expect(ofPlace("Le marais lumineux")).toBe("du marais lumineux");
    expect(ofPlace("La cage du dragon")).toBe("de la cage du dragon");
    expect(ofPlace("Les moulins à vent")).toBe("des moulins à vent");
    expect(ofPlace("L'œuf du dinosaure")).toBe("de l'œuf du dinosaure");
    expect(ofPlace("Retro City")).toBe("de Retro City");
    expect(ofPlace("Frost Peak")).toBe("de Frost Peak");
    expect(ofPlace("Atlas")).toBe("d'Atlas");
    expect(ofPlace("Lac gelé")).toBe("du Lac gelé");
  });

  it("names the challenges with their places elided (no « Saut de Oratoire »)", () => {
    const of = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    expect(of("jump-bambou").name).toBe("Saut de la Fontaine des Moines");
    expect(of("drift-bambou").name).toBe("Drift de l'Oratoire du Roi singe");
    for (const challenge of CHALLENGES) {
      expect(challenge.name).not.toMatch(/ de [AEIOUYaeiouyÂÈÉÊÎÔâèéêîô]/);
      expect(challenge.name).not.toMatch(/ de (Le|La|Les) /);
    }
  });

  it("gives the tundra its three challenges from its own places", () => {
    const of = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    // (étape 2 : un contre-la-montre plus court, drift et saut plus près des lieux)
    expect(of("trial-toundra").name).toBe(
      "Camp du Gardien → Cercle des Aurores"
    );
    expect(of("drift-toundra").name).toBe("Drift du Camp du Gardien");
    expect(of("jump-toundra").name).toBe("Saut de la Combe des Bois de renne");
    expect(of("carnet-toundra").medals).toEqual([1, 2, 3]);
  });

  it("gives the basalt coast its three challenges, the jump on the moor", () => {
    const of = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    expect(of("trial-basalte").name).toBe(
      "Cabane du Guetteur → Marches du Géant"
    );
    expect(of("drift-basalte").name).toBe("Drift de la Lande des Macareux");
    expect(of("jump-basalte").name).toBe("Saut de la Lande des Macareux");
    expect(of("carnet-basalte").medals).toEqual([1, 2, 3]);
  });

  it("gives the sandstone pillars their three challenges", () => {
    const of = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    expect(of("trial-gres").name).toBe(
      "Corniche des Singes d'or → Faille du Tigre"
    );
    expect(of("drift-gres").name).toBe("Drift de la Cascade du Dragon");
    expect(of("jump-gres").name).toBe("Saut de la Corniche des Singes d'or");
    expect(of("carnet-gres").medals).toEqual([1, 3, 4]);
  });

  it("gives the medal of a value", () => {
    const trial = CHALLENGES.find((c) => c.kind === "trial")!;
    const drift = CHALLENGES.find((c) => c.kind === "drift")!;
    expect(medalOf(trial, null)).toBe(0);
    expect(medalOf(trial, trial.medals[0] + 1)).toBe(0);
    expect(medalOf(trial, trial.medals[1])).toBe(2);
    expect(medalOf(trial, 1)).toBe(3);
    expect(medalOf(drift, 0)).toBe(0);
    expect(medalOf(drift, drift.medals[2])).toBe(3);
  });

  it("writes times and points", () => {
    expect(formatTime(48.24)).toBe("0:48.2");
    expect(formatTime(65)).toBe("1:05.0");
    const drift = CHALLENGES.find((c) => c.kind === "drift")!;
    expect(formatValue(drift, 1250)).toMatch(/^1\s250 pts$/u);
    expect(formatValue(drift, 1250, "en")).toBe("1,250 pts");
    expect(formatValue(drift, 90)).toBe("90 pts");
  });

  it("keeps the former rules' medals: 13 s drifted was silver, 21 m jumped gold", () => {
    const drift = CHALLENGES.find((c) => c.kind === "drift")!;
    const jump = CHALLENGES.find((c) => c.kind === "jump")!;
    expect(legacyMedalOf(drift, 13)).toBe(2);
    expect(legacyMedalOf(jump, 21)).toBe(3);
    expect(legacyMedalOf(jump, 3)).toBe(0);
  });
});

describe("ChallengeService", () => {
  const kart = {
    x: 0,
    y: 0,
    h: 0,
    rotation: 0,
    status: RacerStatus.normal,
    airborne: false,
    trick: false,
    miniTurbos: 0,
    bonus: 1,
  };
  const sites: { kind: string; x: number; y: number }[] = [];
  const hub = {
    kart: () => kart,
    loading: signal(false),
    error: signal<string | null>(null),
    racing: () => false,
    inDeep: signal(false),
    hasPower: vi.fn<(id: string) => boolean>(() => false),
    islandInfo: () => ({ sites }),
    setPaused: vi.fn(),
    teleport: vi.fn(async (x: number, y: number) => ({ x, y })),
    moveWithin: vi.fn(async (x: number, y: number) => ({ x, y })),
    onTravel: null as (() => void) | null,
    giverLines: null as ((id: string) => readonly string[] | null) | null,
    bearingTo: () => 0,
    showChallenge: vi.fn(),
    challengeWon: vi.fn(),
    setPermits: vi.fn(),
    setChallengeStarts: vi.fn(),
    objectKey: () => ({ fire: false, back: false, aim: null }),
    spinPlayer: vi.fn(),
    challengeMusic: vi.fn(),
  };
  let service: ChallengeService;
  const clock = { hour: () => 12, weather: signal<string | null>(null) };

  beforeEach(() => {
    localStorage.clear();
    kart.status = RacerStatus.normal;
    kart.airborne = false;
    kart.miniTurbos = 0;
    TestBed.configureTestingModule({
      providers: [
        { provide: HubService, useValue: hub },
        // (the island's clock: noon, no weather forced — a night course closed)
        { provide: HubClockService, useValue: clock },
        // (the texts' language read from the settings: no sound needed)
        { provide: AudioService, useValue: { setVolumes: () => undefined } },
        CarnetService,
      ],
    });
    service = TestBed.inject(ChallengeService);
    TestBed.tick();
  });

  const trial = CHALLENGES.find((c) => c.kind === "trial")!;
  const drift = CHALLENGES.find((c) => c.kind === "drift")!;
  const jump = CHALLENGES.find((c) => c.kind === "jump")!;

  /** The countdown over */
  function go(challenge: (typeof CHALLENGES)[number]) {
    service.begin(challenge);
    for (let i = 0; i < 31; i++) {
      service.tick(0.1);
    }
  }

  /** The kart through a gate, in its way: 3 ticks */
  function through(gate: CourseGate, dt = 0.1) {
    const [fx, fy] = forwardOf(gate.rotation);
    for (const d of [-12, -4, 6]) {
      kart.x = gate.x + fx * d;
      kart.y = gate.y + fy * d;
      service.tick(dt);
    }
  }

  it("au grand fond : pas de flèche vers un défi de l'île, elle revient ensuite", () => {
    service.track(trial);
    service.tick(0.1);
    expect(service.trackedAim()).not.toBeNull();
    hub.inDeep.set(true);
    service.tick(0.1);
    expect(service.trackedAim()).toBeNull();
    expect(service.bossAim()).toBeNull();
    hub.inDeep.set(false);
    service.tick(0.1);
    expect(service.trackedAim()).not.toBeNull();
  });

  it("finds the start the kart is on", () => {
    kart.x = trial.start!.x;
    kart.y = trial.start!.y;
    for (let i = 0; i < 6; i++) {
      service.tick(0.016);
    }
    expect(service.nearby()?.id).toBe(
      CHALLENGES.find(
        (c) =>
          c.start && Math.hypot(c.start.x - kart.x, c.start.y - kart.y) < 130
      )?.id
    );
  });

  it("runs a time trial through its gates only: a finish reached early doesn't count", () => {
    kart.x = trial.start!.x;
    kart.y = trial.start!.y;
    service.begin(trial);
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
    for (let i = 0; i < 31; i++) {
      service.tick(0.1);
    }
    expect(service.run()?.countdown).toBe(0);
    expect(hub.setPaused).toHaveBeenLastCalledWith(false);
    // (straight to the finish: the gates skipped, nothing)
    kart.x = trial.finish!.x;
    kart.y = trial.finish!.y;
    service.tick(0.1);
    expect(service.result()).toBeNull();
    for (const gate of trial.trial!.gates) {
      through(gate, 1);
    }
    expect(service.run()?.gate).toBe(trial.trial!.gates.length);
    through(trial.trial!.finish, 0.1);
    const result = service.result()!;
    expect(result.value).toBeGreaterThan(0);
    expect(result.medal).toBe(3);
    expect(result.coins).toBe(80);
    expect(service.medals()[trial.id]).toBe(3);
    TestBed.tick();
    expect(
      JSON.parse(localStorage.getItem(CHALLENGES_STORAGE_KEY)!).best[trial.id]
    ).toBeCloseTo(result.value!, 1);
    // (its ghost kept, raced next time)
    expect(service.hasGhost(trial.id)).toBe(true);
    go(trial);
    kart.x = trial.start!.x;
    kart.y = trial.start!.y;
    service.tick(0.5);
    expect(hub.showChallenge).toHaveBeenLastCalledWith(
      expect.objectContaining({ ghost: expect.anything() })
    );
  });

  it("runs an itinerary as a time trial, its arrows switched by the setting at once", () => {
    const route = CHALLENGES.find((c) => c.kind === "route")!;
    const settings = TestBed.inject(SettingsService);
    kart.x = route.start!.x;
    kart.y = route.start!.y;
    go(route);
    expect(service.run()?.gates).toBe(route.trial!.gates.length);
    expect(hub.showChallenge).toHaveBeenLastCalledWith(
      expect.objectContaining({ challenge: route, arrows: true })
    );
    // (under the pause: nothing ticks, the arrows gone all the same)
    service.frozen.set(true);
    settings.update({ routeArrows: false });
    TestBed.tick();
    expect(hub.showChallenge).toHaveBeenLastCalledWith(
      expect.objectContaining({ challenge: route, arrows: false })
    );
    settings.update({ routeArrows: true });
    TestBed.tick();
    service.frozen.set(false);
    for (const gate of route.trial!.gates) {
      through(gate, 1);
    }
    through(route.trial!.finish, 0.1);
    expect(service.result()!.medal).toBe(3);
    expect(service.medals()[route.id]).toBe(3);
    expect(service.hasGhost(route.id)).toBe(true);
  });

  it("runs a theme's collect: items taken as the kart drives over them, its medal", () => {
    const collect = CHALLENGES.find((c) => c.kind === "collect")!;
    const items = collect.theme!.course.items!;
    kart.x = collect.start!.x;
    kart.y = collect.start!.y;
    service.begin(collect);
    expect(hub.challengeMusic).toHaveBeenLastCalledWith(CHALLENGE_MUSIC);
    for (let i = 0; i < 31; i++) {
      service.tick(0.1);
    }
    expect(service.run()?.countdown).toBe(0);
    for (const item of items) {
      kart.x = item.x;
      kart.y = item.y;
      kart.h = item.z;
      service.tick(0.1);
    }
    const result = service.result()!;
    expect(result.value).toBeGreaterThanOrEqual(items.length * 100);
    expect(result.medal).toBe(3);
    expect(service.medals()[collect.id]).toBe(3);
  });

  it("keeps a night course closed by day, and the bosses asleep for the themes", () => {
    const night = CHALLENGES.find((c) => c.theme?.entry.mood === "night")!;
    service.begin(night);
    expect(service.run()).toBeNull();
    expect(BASE_KINDS).not.toContain(night.kind);
  });

  it("un duel : perdu puis gagné, ses pièces une seule fois, le champion s'incline", () => {
    hub.challengeMusic.mockClear();
    const duel = CHALLENGES.find((c) => c.id === "duel-desert")!;
    const route = duel.theme!.course.route!;
    /** Le kart le long du tracé à `speed` px/s, jusqu'à la fin */
    const race = (speed: number) => {
      const path = new RoutePath(route.path);
      kart.x = duel.start!.x;
      kart.y = duel.start!.y;
      go(duel);
      // (le champion attend sur la ligne pendant le décompte)
      const marks = hub.showChallenge.mock.lastCall?.[0] as ChallengeMarks;
      expect(marks.theme?.rival).not.toBeNull();
      for (let s = 0; service.run() && s < path.length + 400; s += speed / 20) {
        const at = path.at(s);
        kart.x = at.x;
        kart.y = at.y;
        service.tick(0.05);
      }
      return service.result()!;
    };
    const lost = race(50);
    expect(hub.challengeMusic.mock.calls).toEqual([[DUEL_MUSIC], [null]]);
    expect(lost.medal).toBe(0);
    expect(lost.coins).toBe(0);
    expect(hub.challengeWon).not.toHaveBeenCalled();
    expect(hub.giverLines?.(duel.id)).toBeNull();
    const won = race(170);
    expect(won.value).toBeLessThan(-2);
    expect(won.medal).toBe(3);
    expect(won.coins).toBeGreaterThan(0);
    expect(service.coins()).toBe(won.coins);
    const { giver } = duel.theme!.entry;
    const said = hub.giverLines!(duel.id)!;
    // (dans la langue du jeu : l'anglais ici ; sa revanche proposée, puis les siennes)
    expect(said).toHaveLength(giver.beatenEn!.length + 1);
    expect(said.slice(1)).toEqual(giver.beatenEn);
    // (rejoué : pas de pièces en plus)
    expect(race(170).coins).toBe(0);
    expect(service.coins()).toBe(won.coins);
    // (le leitmotiv : une fois, pour la médaille nouvelle)
    expect(hub.challengeWon).toHaveBeenCalledTimes(1);
    // (les autres donneurs gardent leurs répliques)
    expect(hub.giverLines?.("chase-desert")).toBeNull();
  });

  it("un duel près d'une entrée de circuit : à côté de son donneur, couru depuis sa ligne", () => {
    const duel = CHALLENGES.find((c) => c.id === "duel-ville")!;
    const { x, y } = duel.start!;
    // (l'entrée de Retro City)
    sites.push({ kind: "race", x: 3230, y: 12_440 });
    service.tick(0.05);
    const circle = service.startOf(duel)!;
    const { npc } = duel.theme!.course;
    expect(Math.hypot(circle.x - npc.x, circle.y - npc.y)).toBeLessThan(
      START_RADIUS
    );
    service.begin(duel);
    expect(hub.moveWithin).toHaveBeenLastCalledWith(x, y, duel.rotation);
    // (sa musique avec lui, arrêtée avec lui)
    expect(hub.challengeMusic).toHaveBeenLastCalledWith(DUEL_MUSIC);
    service.cancel();
    expect(hub.challengeMusic).toHaveBeenLastCalledWith(null);
    sites.length = 0;
  });

  it("calls the fog for a fog course, gives the weather back after it", () => {
    const fog = CHALLENGES.find((c) => c.theme?.entry.mood === "fog")!;
    kart.x = fog.start!.x;
    kart.y = fog.start!.y;
    service.begin(fog);
    expect(clock.weather()).toBe("fog");
    service.cancel();
    expect(clock.weather()).toBeNull();
  });

  it("un voyage pendant un défi (relais, carte, console) l'abandonne comme « Abandonner »", () => {
    const fog = CHALLENGES.find((c) => c.theme?.entry.mood === "fog")!;
    kart.x = fog.start!.x;
    kart.y = fog.start!.y;
    service.begin(fog);
    // (son départ : un pas du défi, pas un voyage)
    expect(hub.moveWithin).toHaveBeenCalled();
    expect(service.run()).not.toBeNull();
    expect(clock.weather()).toBe("fog");
    hub.setPaused.mockClear();
    hub.onTravel?.();
    expect(service.run()).toBeNull();
    expect(hub.showChallenge).toHaveBeenLastCalledWith(null);
    expect(clock.weather()).toBeNull();
    // (le compte à rebours : le hub relâché)
    expect(hub.setPaused).toHaveBeenCalledWith(false);
    // (sans défi : rien)
    hub.showChallenge.mockClear();
    hub.onTravel?.();
    expect(hub.showChallenge).not.toHaveBeenCalled();
  });

  it("scores a drift through its gates only, nothing for circling", () => {
    go(drift);
    kart.status = RacerStatus.drifting;
    const first = drift.drift!.gates[0];
    for (let k = 0; k < 400; k++) {
      const a = k / 10;
      kart.x = first.x - 200 + Math.cos(a) * 50;
      kart.y = first.y - 200 + Math.sin(a) * 50;
      service.tick(0.02);
    }
    expect(service.run()?.value).toBe(0);
    for (const gate of drift.drift!.gates) {
      through(gate, 0.05);
    }
    const result = service.result()!;
    // (all its gates drifted, no mini-turbo: 100 each, the finish and its time)
    const gates = drift.drift!.gates.length;
    expect(result.value).toBeGreaterThan(gates * DRIFT_POINTS.gate);
    expect(result.detail).toEqual({
      drifted: gates,
      gates,
      chain: 0,
      done: true,
    });
  });

  it("freezes the drift under the pause", () => {
    go(drift);
    const before = service.run()!.elapsed;
    service.frozen.set(true);
    service.tick(500);
    expect(service.run()?.elapsed).toBe(before);
  });

  it("gives a jump five tries from the ramp, landing on its targets", () => {
    go(jump);
    const [bx, by] = jump.jump!.ramp.b;
    const far = jump.jump!.targets[2];
    for (let attempt = 0; attempt < 5; attempt++) {
      kart.airborne = false;
      kart.x = bx - 4;
      kart.y = by;
      service.tick(0.1);
      kart.airborne = true;
      kart.x = bx + 2;
      service.tick(0.1);
      kart.airborne = false;
      kart.x = far.x;
      kart.y = far.y;
      service.tick(0.1);
      // (its points shown, then back to the run-up)
      for (let i = 0; i < 14 && service.run(); i++) {
        service.tick(0.1);
      }
    }
    const result = service.result()!;
    expect(result.value).toBe(5 * 200);
    expect(result.medal).toBe(3);
    expect(result.detail).toEqual({ scores: [200, 200, 200, 200, 200] });
  });

  it("keeps the medals of a former save, drops its records (the bosses stay awake)", () => {
    service.import({
      best: { [drift.id]: 13, [jump.id]: 21, [trial.id]: 1 },
      coins: 50,
    });
    expect(service.best()).toEqual({});
    expect(service.kept()).toEqual({
      [drift.id]: 2,
      [jump.id]: 3,
      [trial.id]: 3,
    });
    expect(service.medals()[drift.id]).toBe(2);
    expect(service.medals()[trial.id]).toBe(3);
    expect(service.coins()).toBe(50);
    // (a new record under the new rules: its medal if better, no coins for the kept)
    const save = service.snapshot();
    expect(save.rule).toBe(3);
    service.import(save);
    expect(service.kept()[drift.id]).toBe(2);
    service.import({ ...save, best: { [drift.id]: 99_999 } });
    expect(service.medals()[drift.id]).toBe(3);
    expect(service.best()[drift.id]).toBe(99_999);
  });

  it("la revanche : proposée une fois le duel gagné, ses couleurs données une fois", () => {
    const style = TestBed.inject(StyleRewardsService);
    const duel = CHALLENGES.find((c) => c.id === "duel-desert")!;
    const rematch = rematchIn("desert")!;
    const { giver } = duel.theme!.entry;
    const path = new RoutePath(duel.theme!.course.route!.path);
    const near = () => {
      kart.x = duel.start!.x;
      kart.y = duel.start!.y;
      for (let i = 0; i < 6; i++) service.tick(0.016);
      return service.offer();
    };
    const race = (speed: number) => {
      for (let i = 0; i < 200 && service.run()?.countdown; i++) {
        service.tick(0.05);
      }
      for (let s = 0; service.run() && s < path.length + 400; s += speed / 20) {
        const at = path.at(s);
        kart.x = at.x;
        kart.y = at.y;
        service.tick(0.05);
      }
      const result = service.result()!;
      service.cancel();
      return result;
    };
    // (pas encore battu : le duel, ou plus tard — plus rien tant qu'on reste là)
    expect(near()).toMatchObject({ first: duel, second: null, later: true });
    expect(service.other()).toBe(true);
    expect(near()).toBeNull();
    kart.x += 4000;
    for (let i = 0; i < 6; i++) service.tick(0.016);
    expect(near()?.first).toBe(duel);
    service.accept();
    expect(service.run()?.challenge).toBe(duel);
    expect(race(170).medal).toBe(3);
    // (battu : sa revanche d'abord, le duel d'origine en second)
    expect(near()).toMatchObject({ first: rematch, second: duel });
    const counts = service.medalCounts();
    const done = service.done();
    service.accept();
    expect(service.run()?.challenge).toBe(rematch);
    expect(race(60).medal).toBe(0);
    expect(style.won()).toEqual([]);
    near();
    service.accept();
    const won = race(170);
    expect(won.medal).toBe(3);
    expect(
      won.detail && "lines" in won.detail && won.detail.lines
    ).toHaveLength(2);
    expect(style.won()).toEqual(["champion-desert"]);
    expect(hub.giverLines!(duel.id)![0]).toBe(giver.crownedEn);
    // (à part : ni une médaille ni un défi de plus dans les totaux)
    expect(service.medalCounts()).toEqual(counts);
    expect(service.done()).toBe(done);
    // (relue de la sauvegarde, elle reste gagnée ; le second bouton : le duel)
    service.import(JSON.parse(JSON.stringify(service.snapshot())));
    expect(service.medals()[rematch.id]).toBe(3);
    near();
    expect(service.other()).toBe(true);
    expect(service.run()?.challenge).toBe(duel);
  });

  it("passe les records de 100cc en 200cc : médailles gagnées gardées, records à zéro", () => {
    // (une sauvegarde de la règle 2 : la médaille d'alors, d'après ses propres barèmes)
    const former = (id: string) => FORMER_MEDALS[id];
    const route = CHALLENGES.find((c) => c.kind === "route")!;
    const duel = CHALLENGES.find((c) => c.id === "duel-desert")!;
    const carnet = CHALLENGES.find((c) => c.kind === "carnet")!;
    const exam = EXAM_CHALLENGES[0];
    service.import({
      best: {
        [trial.id]: former(trial.id)[2],
        [drift.id]: former(drift.id)[1],
        [jump.id]: former(jump.id)[0],
        [route.id]: former(route.id)[1],
        [duel.id]: former(duel.id)[2],
        [carnet.id]: carnet.medals[0],
        [exam.id]: exam.medals[1],
      },
      coins: 730,
      rule: 2,
    });
    const medals = {
      [trial.id]: 3,
      [drift.id]: 2,
      [jump.id]: 1,
      [route.id]: 2,
      [duel.id]: 3,
    };
    expect(service.kept()).toEqual(medals);
    expect(service.medals()).toMatchObject(medals);
    expect(service.coins()).toBe(730);
    // (l'école et le carnet ne dépendent pas de la cylindrée : gardés tels quels)
    expect(service.best()).toEqual({
      [carnet.id]: carnet.medals[0],
      [exam.id]: exam.medals[1],
    });
    // (une médaille déjà gardée d'avant ne se perd pas non plus)
    service.import({ kept: { [trial.id]: 3 }, best: {}, rule: 2 });
    expect(service.medals()[trial.id]).toBe(3);
    // (relue, la sauvegarde ne bouge plus)
    const save = service.snapshot();
    service.import(save);
    expect(service.snapshot()).toEqual(save);
  });

  it("un défi refait : le record d'avant s'en va, sa médaille reste, une seule fois", () => {
    const save = service.snapshot();
    // (33 s valait l'or sur l'ancien tracé, deux fois plus court)
    service.import({ ...save, redrawn: {}, best: { "trial-sud": 33 } });
    expect(service.best()["trial-sud"]).toBeUndefined();
    expect(service.kept()["trial-sud"]).toBe(3);
    expect(service.medals()["trial-sud"]).toBe(3);
    // (un record du nouveau tracé : gardé)
    service.import({ ...save, best: { "trial-sud": 39 } });
    expect(service.best()["trial-sud"]).toBe(39);
    expect(service.kept()["trial-sud"]).toBeUndefined();
  });

  it("les pièces ramassées en route : posées au départ, gardées à l'arrivée seulement", () => {
    const layCoins = vi.fn();
    Object.assign(hub, { layCoins, coinsTaken: () => 7 });
    try {
      kart.x = trial.start!.x;
      kart.y = trial.start!.y;
      go(trial);
      expect(layCoins).toHaveBeenLastCalledWith(trial.id);
      const before = service.coins();
      service.cancel();
      expect(layCoins).toHaveBeenLastCalledWith(null);
      expect(service.coins()).toBe(before);
      go(trial);
      for (const gate of trial.trial!.gates) {
        through(gate, 1);
      }
      through(trial.trial!.finish, 0.1);
      const result = service.result()!;
      expect(service.coins()).toBe(before + result.coins);
      expect(result.coins).toBe(87);
    } finally {
      Object.assign(hub, { layCoins: undefined, coinsTaken: undefined });
    }
  });

  it("keeps no record of a run without points, pays no kept medal twice", () => {
    go(jump);
    for (let i = 0; i < 70; i++) {
      service.tick(1);
    }
    expect(service.result()?.value).toBe(0);
    expect(service.result()?.record).toBe(false);
    expect(service.best()[jump.id]).toBeUndefined();
    service.import({ best: { [jump.id]: 21 }, coins: 0 });
    expect(service.kept()[jump.id]).toBe(3);
    service.import({ ...service.snapshot(), best: {} });
    go(jump);
    const [bx, by] = jump.jump!.ramp.b;
    const far = jump.jump!.targets[2];
    kart.airborne = false;
    kart.x = bx - 4;
    kart.y = by;
    service.tick(0.1);
    kart.airborne = true;
    kart.x = bx + 2;
    service.tick(0.1);
    kart.airborne = false;
    kart.x = far.x;
    kart.y = far.y;
    service.tick(0.1);
    for (let i = 0; i < 70 && service.run(); i++) {
      service.tick(1);
    }
    expect(service.result()?.record).toBe(true);
    expect(service.result()?.coins).toBe(0);
  });

  it("buys a cosmetic with the coins, its colour for the garage", () => {
    service.import({ coins: 400 });
    expect(service.buy(COSMETICS[0].id)).toBe(true);
    expect(service.coins()).toBe(100);
    expect(service.extraColors()).toEqual([COSMETICS[0].color]);
    expect(service.buy(COSMETICS[1].id)).toBe(false);
  });

  it("follows a challenge, and counts its medals", () => {
    service.track(trial);
    expect(service.tracked()?.id).toBe(trial.id);
    service.import({ best: { [trial.id]: 1 }, rule: 3 });
    expect(service.medalCounts().gold).toBe(1);
  });

  it("l'ascension ne part qu'avec les pneus à griffes", () => {
    const climb = CHALLENGES.find((c) => c.kind === "climb")!;
    expect(climb.medals[0]).toBeGreaterThan(climb.medals[2]);
    hub.hasPower.mockReturnValue(false);
    expect(service.closedWhy(climb)).toBe("ch.locked.climb");
    service.begin(climb);
    expect(service.run()).toBeNull();
    hub.hasPower.mockReturnValue(true);
    expect(service.closedWhy(climb)).toBeNull();
    service.begin(climb);
    expect(service.run()).not.toBeNull();
    hub.hasPower.mockReturnValue(false);
  });

  it("l'école des armes : le plot propose le prochain permis, le bronze le donne", () => {
    const pad = EXAM_CHALLENGES.find((c) => c.id === "exam-missile-1")!.start!;
    kart.x = pad.x;
    kart.y = pad.y;
    for (let i = 0; i < 6; i++) {
      service.tick(0.016);
    }
    expect(service.nearby()?.id).toBe("exam-missile-1");
    expect(service.permits().missile).toBe(0);
    // (le majeur fermé tant que le débutant manque)
    const major = EXAM_CHALLENGES.find((c) => c.id === "exam-missile-2")!;
    expect(service.closedWhy(major)).toBe("ex.locked");
    service.begin(major);
    expect(service.run()).toBeNull();
    // (le débutant : toutes les cibles au missile)
    const beginner = EXAM_CHALLENGES.find((c) => c.id === "exam-missile-1")!;
    service.begin(beginner);
    for (let i = 0; i < 31; i++) {
      service.tick(0.1);
    }
    const kartAt = kart as typeof kart & { angle: number; speed: number };
    kartAt.angle = 0;
    kartAt.speed = 0;
    let fire = false;
    hub.objectKey = () => ({ fire, back: false, aim: null });
    for (let k = 0; k < 900 && !service.result(); k++) {
      // (un tir toutes les 40 images, le kart tourné vers la cible la plus proche)
      const aim = service.run()?.theme ? (beginnerAim() ?? null) : null;
      if (aim) {
        kartAt.angle = Math.atan2(aim.x - kart.x, aim.y - kart.y);
      }
      fire = k % 40 < 20;
      service.tick(1 / 30);
    }
    const result = service.result()!;
    expect(result.medal).toBeGreaterThanOrEqual(1);
    expect(service.permits().missile).toBe(1);
    expect((result.detail as { lines: string[] }).lines[0]).toMatch(
      /Permis obtenu|Licence earned/
    );
    // (le plot propose maintenant le majeur)
    service.cancel();
    for (let i = 0; i < 6; i++) {
      service.tick(0.016);
    }
    expect(service.nearby()?.id).toBe("exam-missile-2");
    hub.objectKey = () => ({ fire: false, back: false, aim: null });

    function beginnerAim() {
      const marks = hub.showChallenge.mock.calls.at(-1)?.[0] as {
        theme: { aim: { x: number; y: number } | null } | null;
      } | null;
      return marks?.theme?.aim ?? null;
    }
  });
});
