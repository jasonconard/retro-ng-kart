import {
  INVITE_WINDOW,
  READY_WAIT,
  RaceLobby,
  StartGate,
  buildGrid,
  startIn,
} from "./multi-race";
import { KartLook, RaceSettings } from "./multi-protocol";

const LOOK: KartLook = {
  driver: "loki",
  livery: "original",
  gadget: "none",
  tyres: "standard",
};
const SETTINGS: RaceSettings = { cc: 130, laps: 3, items: false, ai: true };

describe("races together", () => {
  it("waits for the answers, starts once everybody answered", () => {
    const lobby = new RaceLobby(
      "soup-forest",
      "Forêt Potage",
      SETTINGS,
      ["p1", "p2"],
      0
    );
    expect(lobby.due(1000)).toBe(false);
    expect(lobby.answer("p1", true)).toBe(true);
    // (the same answer again, a guest not invited: nothing)
    expect(lobby.answer("p1", true)).toBe(false);
    expect(lobby.answer("p9", true)).toBe(false);
    expect(lobby.offer(5000)).toEqual({
      course: "soup-forest",
      name: "Forêt Potage",
      settings: SETTINGS,
      left: INVITE_WINDOW - 5000,
      answers: { p1: "yes" },
    });
    lobby.answer("p2", false);
    expect(lobby.due(6000)).toBe(true);
    expect(lobby.coming()).toEqual(["p1"]);
  });

  it("starts without the silent ones when the time is up, nor waits for those gone", () => {
    const lobby = new RaceLobby(
      "valhalla",
      "Valhalla",
      SETTINGS,
      ["p1", "p2", "p3"],
      0
    );
    lobby.answer("p3", true);
    lobby.drop("p2");
    expect(lobby.due(INVITE_WINDOW - 1)).toBe(false);
    expect(lobby.due(INVITE_WINDOW)).toBe(true);
    expect(lobby.coming()).toEqual(["p3"]);
    lobby.answer("p1", false);
    expect(lobby.settled).toBe(true);
  });

  it("puts the players first on the grid, the AIs after them (or none)", () => {
    const players = [
      { id: "h", name: "Test1", look: LOOK },
      { id: "p2", name: "Test3", look: LOOK },
    ];
    const ais = Array.from({ length: 8 }, (_, i) => ({
      name: `IA${i}`,
      look: LOOK,
    }));
    const grid = buildGrid(players, SETTINGS, 8, ais);
    expect(grid.map((slot) => [slot.id, slot.ai])).toEqual([
      ["h", false],
      ["p2", false],
      ["a1", true],
      ["a2", true],
      ["a3", true],
      ["a4", true],
      ["a5", true],
      ["a6", true],
    ]);
    expect(buildGrid(players, { ...SETTINGS, ai: false }, 8, ais).length).toBe(
      2
    );
  });

  it("gives the start once every kart is loaded, or after a while", () => {
    const gate = new StartGate(["p1", "p2"], 0);
    gate.ready("p1");
    gate.drop("p2");
    expect(gate.open(10)).toBe(false);
    gate.readyHost();
    expect(gate.open(10)).toBe(true);
    const slow = new StartGate(["p1"], 0);
    slow.readyHost();
    expect(slow.open(READY_WAIT - 1)).toBe(false);
    expect(slow.open(READY_WAIT)).toBe(true);
  });

  it("takes the message's way off a guest's start", () => {
    expect(startIn(3000, 100)).toBe(2950);
    expect(startIn(3000, null)).toBe(2960);
    expect(startIn(10, 400)).toBe(0);
  });
});
