import { CUP_SETTINGS, CUP_TRACKS } from "../hub/cup/custom-cup";
import {
  BOARD_WAIT,
  HostCup,
  STRAGGLERS_WAIT,
  cupOrder,
  isOnlineTrack,
  readCup,
} from "./multi-cup";

const look = (driver: string) => ({
  driver,
  vehicle: "kart",
  gadget: "",
  tyres: "",
});
const JAY = { id: "h", name: "Jay", look: look("loki") };
const LOU = { id: "p1", name: "Lou", look: look("tina") };
const MAX = { id: "p2", name: "Max", look: look("fox") };
const ais = (count: number) =>
  Array.from({ length: count }, (_, k) => ({
    name: `Ordi ${k + 1}`,
    look: look("bolt"),
  }));

function cup(races = ["city", "gala", "riviera"], count = 5) {
  const one = new HostCup("h", {
    name: "Coupe du Radis",
    races,
    settings: { ...CUP_SETTINGS },
    ais: count,
  });
  one.join("p1");
  one.join("p2");
  return one;
}
const ids = (grid?: { id: string }[]) => grid?.map(({ id }) => id);

describe("la coupe en ligne", () => {
  it("la Cité engloutie reste hors ligne, les autres circuits y sont", () => {
    expect(CUP_TRACKS.filter(({ id }) => !isOnlineTrack(id))).toHaveLength(1);
    expect(cup(["city", "sunken-city", "gala"]).view([], 0).races).toEqual([
      "city",
      "gala",
    ]);
  });

  it("un ami propose un circuit à la fois, avant le départ", () => {
    const one = cup();
    expect(one.ask("p1", "valhalla")).toBe(true);
    expect(one.ask("p1", "gala")).toBe(true);
    expect(one.ask("p1", "sunken-city")).toBe(false);
    expect(one.ask("p9", "gala")).toBe(false);
    expect(one.view(["p1", "p2"], 0).asks).toEqual({ p1: "gala" });
    expect(one.ask("p1", null)).toBe(true);
    expect(one.view(["p1", "p2"], 0).asks).toEqual({});
  });

  it("part à deux joueurs et deux courses au moins", () => {
    const one = cup();
    expect(one.canLaunch([])).toBe(false);
    expect(one.canLaunch(["p1"])).toBe(true);
    expect(cup(["city"]).canLaunch(["p1"])).toBe(false);
  });

  it("remplit la grille sans dépasser huit karts", () => {
    const race = cup(undefined, 7).next([JAY, LOU, MAX], ais)!;
    expect(race.grid).toHaveLength(8);
    expect(ids(race.grid.filter((slot) => !slot.ai))).toEqual([
      "h",
      "p1",
      "p2",
    ]);
    expect(race.settings).toMatchObject({ cup: true, ai: true, laps: 3 });
    expect(cup(undefined, 0).next([JAY, LOU], ais)!.settings.ai).toBe(false);
  });

  it("compte les points, attend les prêts ou vingt secondes", () => {
    const one = cup();
    const here = ["p1", "p2"];
    one.next([JAY, LOU, MAX], ais);
    one.score(["p1", "h", "a4", "p2"], 1000);
    const { rows, phase, done, left } = one.view(here, 6000);
    expect([phase, done, left]).toEqual(["board", 1, BOARD_WAIT - 5000]);
    expect(rows.slice(0, 4).map((row) => [row.id, row.points])).toEqual([
      ["p1", 15],
      ["h", 12],
      ["a4", 10],
      ["p2", 8],
    ]);
    expect(one.due(here, 2000)).toBe(false);
    for (const id of ["h", "p1"]) {
      one.isReady(id);
    }
    expect(one.due(here, 2000)).toBe(false);
    expect(one.due(["p1"], 2000)).toBe(true);
    one.isReady("p2");
    expect(one.due(here, 2000)).toBe(true);
    expect(one.due([], 1000 + BOARD_WAIT)).toBe(true);
  });

  it("un joueur parti garde ses points, l'ordinateur roule, il reprend sa place", () => {
    const one = cup();
    one.next([JAY, LOU, MAX], ais);
    one.score(["p2", "p1", "h"], 0);
    one.leave("p2");
    expect(one.view(["p1", "p2"], 0).rows[0]).toMatchObject({
      name: "Max",
      points: 15,
      status: "away",
    });
    const second = one.next([JAY, LOU, MAX], ais)!;
    const max = second.grid.find((slot) => slot.name === "Max")!;
    expect(max.ai).toBe(true);
    expect(max.id).not.toBe("p2");
    one.score([max.id, "h", "p1"], 0);
    // (revenu sous une autre connexion, avec le même nom)
    one.join("p7");
    const third = one.next([JAY, LOU, { ...MAX, id: "p7" }], ais)!;
    expect(third.grid).toHaveLength(8);
    expect(third.grid.find((slot) => slot.id === "p7")?.ai).toBe(false);
    one.score(["h", "p1", "p7"], 0);
    const last = one.view(["p1", "p7"], 0);
    expect(last.phase).toBe("final");
    expect(last.rows.find((row) => row.id === "p7")?.points).toBe(40);
  });

  it("un nouveau en route prend la place du dernier ordinateur, à zéro", () => {
    const one = cup(undefined, 7);
    one.leave("p2");
    one.next([JAY, LOU], ais);
    one.score(["h", "p1", "a3", "a4", "a5", "a6", "a7", "a8"], 0);
    one.join("p2");
    const { grid } = one.next([JAY, LOU, MAX], ais)!;
    expect(grid).toHaveLength(8);
    expect(ids(grid)).not.toContain("a8");
    expect(ids(grid)?.slice(0, 3)).toEqual(["p2", "p1", "h"]);
  });

  it("une nouvelle coupe ramène tout le monde au salon", () => {
    const one = cup(["city", "gala"]);
    for (let k = 0; k < 2; k++) {
      one.next([JAY, LOU], ais);
      one.score(["h", "p1"], 0);
    }
    expect(one.next([JAY, LOU], ais)).toBeNull();
    one.again();
    expect(one.view(["p1"], 0)).toMatchObject({
      phase: "compose",
      done: 0,
      rows: [],
    });
    expect(one.next([JAY, LOU], ais)?.course).toBe("city");
  });

  it("l'arrivée : tous les joueurs, ou les retardataires assez attendus", () => {
    const karts = [
      { id: "a1", human: false, finish: null, progress: 30 },
      { id: "h", human: true, finish: 60_000, progress: 36 },
      { id: "p1", human: true, finish: null, progress: 20 },
      { id: "a2", human: false, finish: 58_000, progress: 36 },
    ];
    expect(cupOrder(karts, 70_000)).toBeNull();
    expect(cupOrder(karts, 60_000 + STRAGGLERS_WAIT)).toEqual([
      "a2",
      "h",
      "a1",
      "p1",
    ]);
    karts[2].finish = 71_000;
    expect(cupOrder(karts, 71_000)).toEqual(["a2", "h", "p1", "a1"]);
  });

  it("se relit telle qu'envoyée, et refuse ce qui n'en est pas une", () => {
    const one = cup();
    one.next([JAY, LOU, MAX], ais);
    one.score(["p1", "h"], 0);
    const view = one.view(["p1", "p2"], 0);
    expect(readCup(JSON.parse(JSON.stringify(view)))).toEqual(view);
    for (const bad of [
      null,
      { ...view, phase: "x" },
      { ...view, races: ["sunken-city"] },
      { ...view, rows: [{ id: "h" }] },
      { ...view, asks: { p1: "nulle-part" } },
      { ...view, left: -1 },
    ]) {
      expect(readCup(bad)).toBeNull();
    }
  });
});
