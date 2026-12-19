import {
  HostClock,
  INVITE_WINDOW,
  READY_WAIT,
  START_LEAD,
  RaceLobby,
  StartGate,
  buildGrid,
  guestStart,
  startIn,
} from "./multi-race";
import { KartLook, RaceSettings } from "./multi-protocol";

const LOOK: KartLook = {
  driver: "loki",
  vehicle: "kart",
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

  it("waits 8 s at most for the guests, counting those loaded", () => {
    expect(READY_WAIT).toBe(8000);
    const gate = new StartGate(["p1", "p2"], 1000);
    expect(gate.readies()).toEqual({ n: 0, of: 3 });
    gate.readyHost();
    gate.ready("p1");
    expect(gate.readies()).toEqual({ n: 2, of: 3 });
    expect(gate.waits("p2")).toBe(true);
    expect(gate.open(1000 + READY_WAIT - 1)).toBe(false);
    // (the late guest left behind: the start given anyway)
    expect(gate.open(1000 + READY_WAIT)).toBe(true);
    // (a guest gone while awaited: no more one of them)
    gate.drop("p2");
    expect(gate.readies()).toEqual({ n: 2, of: 2 });
    expect(gate.open(1001)).toBe(true);
    // (one already loaded and gone: still counted, the total kept)
    gate.drop("p1");
    expect(gate.readies()).toEqual({ n: 2, of: 2 });
  });

  it("reads the host's clock, keeping its least delayed reading", () => {
    // (the guest's clock 5 s behind the host's)
    const clock = new HostClock();
    expect(clock.offset).toBeNull();
    expect(clock.toLocal(10_000)).toBeNull();
    // (a slow reading: 300 ms there and back, the host's time read at 150 ms)
    clock.sample(1000, 6150, 1300);
    expect(clock.offset).toBe(5000);
    // (a lopsided one, long: less trusted than a short one)
    clock.sample(2000, 7400, 2500);
    clock.sample(3000, 8020, 3040);
    expect(clock.offset).toBe(5000);
    expect(clock.toLocal(15_000)).toBe(10_000);
    // (a reply from long ago, a clock gone back: ignored)
    clock.sample(4000, 0, 3990);
    expect(clock.offset).toBe(5000);
  });

  it("starts every screen at the host's same time", () => {
    // The host gives the start at its 20 000 (its clock); two guests, their clocks
    // and their ways each their own, get the « go » at different moments
    const goAt = 20_000;
    const guests = [
      { behind: 5000, way: 40 },
      { behind: -12_345, way: 180 },
    ];
    const starts = guests.map(({ behind, way }) => {
      const clock = new HostClock();
      // (a reading: host time - behind = local; way there and back the same)
      const sent = 1000;
      clock.sample(sent, sent + behind + way, sent + 2 * way);
      const sentGo = goAt - START_LEAD;
      const arrived = sentGo - behind + way;
      const local = guestStart(
        { in: startIn(START_LEAD, 2 * way), at: goAt },
        arrived,
        clock
      );
      // (back on the host's clock)
      return local + behind;
    });
    expect(starts).toEqual([goAt, goAt]);
  });

  it("falls back on the « go »'s lead before the host's clock is read", () => {
    expect(guestStart({ in: 2950, at: 99_999 }, 500, new HostClock())).toBe(
      3450
    );
  });
});
