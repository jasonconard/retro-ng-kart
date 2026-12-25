import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IsleText } from "../../multi/multi-isles";
import { MultiService } from "../../multi/multi.service";
import { AudioService } from "../../services/audio.service";
import { ChallengeService } from "../challenges/challenge.service";
import { HubService } from "../hub.service";
import { loadRecords, recordRace } from "../race/race-rewards";
import { ArchipelPartyService } from "./archipel-party.service";
import {
  ARCHIPEL_STORAGE_KEY,
  PlotSave,
  newPlot,
  writeArchipel,
  writePlot,
} from "./archipel-save";
import { ArchipelService } from "./archipel.service";
import { PLOTS } from "./plot";
import { purse } from "./testing/purse";
import { eight, ring } from "./testing/tracks";

/** Les îles du joueur ; celles de l'ami */
const MINE = ["Chez moi", "Mon deux", "Mon trois"].map((name) => newPlot(name));
const theirs = (name: string, change: Partial<PlotSave> = {}): PlotSave => ({
  ...newPlot(name),
  pieces: ring(),
  circuit: `Tour de ${name}`,
  ...change,
});

/** Une partie, sans réseau ni three.js : ce que la page et le moteur en voient */
function open() {
  localStorage.setItem(ARCHIPEL_STORAGE_KEY, writeArchipel(MINE));
  const multi = {
    role: signal<"none" | "host" | "guest">("none"),
    hostName: signal(""),
    onIsle: null as ((isle: IsleText) => void) | null,
    shareIsles: vi.fn<(texts: readonly string[]) => void>(),
  };
  const nothing = () => vi.fn();
  const courses = new Set<string>();
  const hub = {
    archipel: {
      select: nothing(),
      setTrack: nothing(),
      prepareRace: vi.fn((_: string, loop: unknown, at = 0) => {
        courses[loop ? "add" : "delete"](PLOTS[at].id);
        return !!loop;
      }),
      courseOf: (id: string) => (courses.has(id) ? {} : null),
      ends: nothing(),
      hold: nothing(),
      choose: nothing(),
      holdShape: nothing(),
      chooseShape: nothing(),
      brushAt: nothing(),
      showLevels: nothing(),
      holdDecor: nothing(),
      chooseDecor: nothing(),
    },
    raceHud: signal<object | null>(null),
    raceComing: signal(false),
    onArchipel: null,
    startBuilding: vi.fn(async () => true),
    stopBuilding: nothing(),
    ownPlots: nothing(),
    risePlot: nothing(),
    setPlotLand: nothing(),
    setPlotDecor: nothing(),
  };
  const wallet = purse(90_000);
  TestBed.configureTestingModule({
    providers: [
      { provide: HubService, useValue: hub },
      { provide: MultiService, useValue: multi },
      { provide: ChallengeService, useValue: wallet },
      {
        provide: AudioService,
        useValue: { setSound: () => undefined, setVolumes: () => undefined },
      },
    ],
  });
  const archipel = TestBed.inject(ArchipelService);
  archipel.attach();
  const party = TestBed.inject(ArchipelPartyService);
  TestBed.tick();
  const names = () => archipel.plots().map(({ name }) => name);
  /** Ces îles arrivent de l'hôte, une à une */
  const receive = (plots: readonly PlotSave[], of = plots.length) =>
    plots.forEach((plot, at) =>
      multi.onIsle!({ at, of, text: writePlot(plot) })
    );
  const join = (host: string) => {
    multi.hostName.set(host);
    multi.role.set("guest");
    TestBed.tick();
  };
  const quit = () => {
    multi.role.set("none");
    TestBed.tick();
  };
  return { multi, hub, wallet, archipel, party, names, receive, join, quit };
}

describe("les îles d'une partie en ligne", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("l'hôte envoie les siennes, puis celle qu'il change", async () => {
    const { multi, archipel } = open();
    expect(multi.shareIsles).not.toHaveBeenCalled();
    multi.role.set("host");
    TestBed.tick();
    const [first] = multi.shareIsles.mock.lastCall!;
    expect(first).toEqual(MINE.map((plot) => writePlot(plot)));
    archipel.rename("Île neuve");
    TestBed.tick();
    const [next] = multi.shareIsles.mock.lastCall!;
    expect(JSON.parse(next[0])).toMatchObject({ name: "Île neuve" });
    expect(next.slice(1)).toEqual(first.slice(1));
  });

  it("un invité voit celles de l'hôte, puis retrouve les siennes", () => {
    const { archipel, hub, names, receive, join, quit } = open();
    const kept = localStorage.getItem(ARCHIPEL_STORAGE_KEY);
    archipel.select(2);
    join("Max");
    // (rien reçu encore : les siennes)
    expect(names()).toEqual(["Chez moi", "Mon deux", "Mon trois"]);
    receive([theirs("Volcan"), theirs("Plage")]);
    expect(names()).toEqual(["Volcan", "Plage"]);
    expect(archipel.host()).toBe("Max");
    expect(hub.ownPlots).toHaveBeenLastCalledWith(2);
    expect(archipel.raceable(1)).toBe(true);
    quit();
    expect(names()).toEqual(["Chez moi", "Mon deux", "Mon trois"]);
    expect([archipel.host(), archipel.at()]).toEqual([null, 2]);
    expect(hub.ownPlots).toHaveBeenLastCalledWith(3);
    expect(archipel.raceable(1)).toBe(false);
    expect(localStorage.getItem(ARCHIPEL_STORAGE_KEY)).toBe(kept);
  });

  it("chez un ami : ni construire, ni acheter, ni enregistrer", async () => {
    const { archipel, hub, wallet, receive, join } = open();
    recordRace(PLOTS[0].id, 90_000, 24_000);
    const kept = localStorage.getItem(ARCHIPEL_STORAGE_KEY);
    join("Max");
    receive([theirs("Volcan")]);
    expect(await archipel.open()).toBe(false);
    expect(await archipel.open("race")).toBe(false);
    expect(hub.startBuilding).not.toHaveBeenCalled();
    expect([archipel.next(), archipel.buy()]).toEqual([null, false]);
    expect(wallet.coins()).toBe(90_000);
    archipel.rename("À moi");
    expect(localStorage.getItem(ARCHIPEL_STORAGE_KEY)).toBe(kept);
    // (son propre record, rangé sous le même identifiant)
    expect(loadRecords()[PLOTS[0].id].lap).toBe(24_000);
  });

  it("l'hôte change une île : elle seule est refaite", () => {
    const { archipel, hub, names, receive, join } = open();
    const [volcano, beach] = [theirs("Volcan"), theirs("Plage")];
    join("Max");
    receive([volcano, beach]);
    hub.setPlotLand.mockClear();
    receive([volcano, { ...beach, name: "Plage 2", pieces: eight() }]);
    vi.advanceTimersByTime(1500);
    expect(names()).toEqual(["Volcan", "Plage 2"]);
    expect(hub.setPlotLand.mock.calls.map(([k]) => k)).toEqual([1]);
    expect(archipel.plots()[1].pieces).toHaveLength(eight().length);
    // (revenu après une coupure : les mêmes, rien à refaire)
    hub.setPlotLand.mockClear();
    receive([volcano, { ...beach, name: "Plage 2", pieces: eight() }]);
    vi.advanceTimersByTime(1500);
    expect(hub.setPlotLand).not.toHaveBeenCalled();
  });

  it("l'hôte construit sans s'arrêter : montré quand il souffle, sans trop tarder", () => {
    const { hub, names, party, receive, join } = open();
    join("Max");
    receive([theirs("Volcan")]);
    hub.setPlotLand.mockClear();
    for (const n of [1, 2, 3]) {
      receive([theirs(`Volcan ${n}`)]);
      vi.advanceTimersByTime(400);
    }
    expect(names()).toEqual(["Volcan"]);
    vi.advanceTimersByTime(1200);
    expect(names()).toEqual(["Volcan 3"]);
    expect(hub.setPlotLand).toHaveBeenCalledTimes(1);
    // (toujours en train : au plus tard au bout de quatre secondes)
    for (let n = 0; n < 11; n++) {
      receive([theirs(`Geyser ${n}`)]);
      vi.advanceTimersByTime(400);
    }
    expect(names()[0]).toContain("Geyser");
    // (une course part : tout de suite)
    receive([theirs("Départ")]);
    party.settle();
    expect(names()).toEqual(["Départ"]);
  });

  it("l'hôte change son île pendant une course : elle attend l'arrivée", () => {
    const { hub, names, receive, join } = open();
    join("Max");
    receive([theirs("Volcan")]);
    hub.raceHud.set({});
    TestBed.tick();
    receive([theirs("Volcan 2")]);
    vi.advanceTimersByTime(10_000);
    expect(names()).toEqual(["Volcan"]);
    hub.raceHud.set(null);
    TestBed.tick();
    expect(names()).toEqual(["Volcan 2"]);
  });

  it("l'hôte change son île puis part, pendant une course : ses îles à soi, d'un coup", () => {
    const { archipel, hub, names, receive, join, quit } = open();
    const visit = vi.spyOn(archipel, "visit");
    join("Max");
    receive([theirs("Volcan")]);
    hub.raceHud.set({});
    TestBed.tick();
    receive([theirs("Volcan 2")]);
    quit();
    expect(names()).toEqual(["Volcan"]);
    hub.raceHud.set(null);
    TestBed.tick();
    expect(names()).toEqual(["Chez moi", "Mon deux", "Mon trois"]);
    expect(visit).toHaveBeenCalledTimes(1);
  });

  it("l'hôte parti, « Rejouer » : l'île reste le temps que la course revienne", () => {
    const { hub, names, receive, join, quit } = open();
    join("Max");
    receive([theirs("Volcan")]);
    hub.raceHud.set({});
    quit();
    hub.raceComing.set(true);
    hub.raceHud.set(null);
    TestBed.tick();
    expect(names()).toEqual(["Volcan"]);
    hub.raceHud.set({});
    hub.raceComing.set(false);
    TestBed.tick();
    expect(names()).toEqual(["Volcan"]);
    hub.raceHud.set(null);
    TestBed.tick();
    expect(names()).toEqual(["Chez moi", "Mon deux", "Mon trois"]);
  });

  it("l'hôte parti en pleine course : son île reste jusqu'à l'arrivée", () => {
    const { hub, names, receive, join, quit } = open();
    join("Max");
    receive([theirs("Volcan")]);
    hub.raceHud.set({});
    quit();
    expect(names()).toEqual(["Volcan"]);
    hub.raceHud.set(null);
    TestBed.tick();
    expect(names()).toEqual(["Chez moi", "Mon deux", "Mon trois"]);
  });

  it("d'une partie à l'autre : les îles du nouvel hôte, puis les siennes", () => {
    const { names, receive, join, quit, archipel } = open();
    join("Max");
    receive([theirs("Volcan"), theirs("Plage")]);
    quit();
    join("Lou");
    receive([theirs("Forêt")]);
    expect([archipel.host(), ...names()]).toEqual(["Lou", "Forêt"]);
    quit();
    expect(names()).toEqual(["Chez moi", "Mon deux", "Mon trois"]);
  });

  it("un texte abîmé : une île nue, jamais une erreur", () => {
    const { multi, names, archipel, join } = open();
    join("Max");
    for (const text of ["", "{", "null", "[1]", '{"pieces":7,"soft":"?"}']) {
      expect(() => multi.onIsle!({ at: 0, of: 1, text })).not.toThrow();
      expect(names()).toHaveLength(1);
      expect(archipel.pieces()).toEqual([]);
    }
    // (une île sans celles d'avant : ignorée)
    multi.onIsle!({ at: 3, of: 5, text: writePlot(theirs("Loin")) });
    expect(names()).toHaveLength(1);
  });
});
