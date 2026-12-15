import { Scene } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Driver } from "../../models/driver";
import { Racer } from "../../models/racer";
import { EruptMessage, decode, encode } from "../../multi/multi-protocol";
import { CircuitVolcano, Volcano } from "../../world/volcano";
import {
  ERUPTION_LEAD,
  eruptMessage,
  eruptionAim,
  eruptionOf,
} from "./hub-online-volcano";

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3 } } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.h = 0;
  racer.fallStart = -1;
  return racer;
}

/** A volcano at (500, 500), its targets on the track round (800, 500) */
const CONFIG: CircuitVolcano = {
  x: 500,
  y: 500,
  craterRadius: 100,
  lavaHeight: 90,
  rimHeight: 120,
  every: [4000, 4000],
  bombs: 2,
  targets: [
    [800, 500],
    [840, 520],
    [300, 900],
  ],
};

/** The bombs' flight (volcano.ts BOMB_FLIGHT), the time between two (BOMB_STAGGER) */
const FLIGHT = 2600;
const STAGGER = 260;

/**
 * A race together on a fake channel: the host's volcano and a guest's, their clocks
 * apart (each its own performance.now), the same start (the host's « go »); what the
 * host sends goes through the protocol as on the network
 */
function party() {
  const hostStart = 10_000;
  const guestStart = 73_000;
  const channel: string[] = [];
  const hostHits: [Racer, number][] = [];
  const guestHits: [Racer, number][] = [];
  const sent: EruptMessage[] = [];
  const host = new Volcano(
    new Scene(),
    CONFIG,
    {
      heightAt: () => 0,
      hit: (racer, now) => hostHits.push([racer, now - hostStart]),
      erupted: (eruption) => {
        const message = eruptMessage(eruption, hostStart);
        sent.push(message);
        channel.push(encode(message));
      },
    },
    { lake: false, lead: ERUPTION_LEAD }
  );
  const guest = new Volcano(
    new Scene(),
    CONFIG,
    {
      heightAt: () => 0,
      hit: (racer, now) => guestHits.push([racer, now - guestStart]),
    },
    { lake: false, remote: true }
  );
  /** The guest's step: the host's eruptions heard (HubService.raceTick), then its own */
  const guestTick = (race: number, racers: Racer[], me: Racer) => {
    for (const text of channel.splice(0)) {
      const message = decode(text);
      if (message?.t === "erupt") {
        guest.play(eruptionOf(message, guestStart));
      }
    }
    guest.tick(guestStart + race, racers, me);
  };
  const hostTick = (race: number, racers: Racer[], me: Racer) =>
    host.tick(hostStart + race, racers, me);
  return { host, guest, hostTick, guestTick, sent, hostHits, guestHits };
}

describe("the volcano of a race together", () => {
  afterEach(() => vi.restoreAllMocks());

  it("the host sends its eruptions on the race's clock, a little ahead", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { host, guest, hostTick, sent } = party();
    const me = kart(100, 100);
    for (let race = 0; race <= 9000; race += 100) {
      hostTick(race, [me], me);
    }
    // (every 4 s: drawn at 4000 and 8000, starting ERUPTION_LEAD later)
    expect(sent.map((m) => m.at)).toEqual([
      4000 + ERUPTION_LEAD,
      8000 + ERUPTION_LEAD,
    ]);
    expect(sent[0].b.length).toBe(2);
    for (const [x, y] of sent[0].b) {
      expect(CONFIG.targets).toContainEqual([x, y]);
    }
    host.dispose();
    guest.dispose();
  });

  it("the guest plays them at the same moment: the same bombs land on both sides", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { host, guest, hostTick, guestTick, sent, hostHits, guestHits } =
      party();
    // (the same karts on both sides, the host's on a target)
    const a = kart(800, 500);
    const b = kart(840, 520);
    for (let race = 0; race <= 4000 + ERUPTION_LEAD + FLIGHT + 2 * STAGGER;) {
      hostTick(race, [a, b], a);
      guestTick(race, [a, b], b);
      race += 50;
    }
    expect(sent.length).toBe(1);
    expect(hostHits.length).toBeGreaterThan(0);
    expect(guestHits).toEqual(hostHits);
    // (none before the eruption's bombs had time to land)
    for (const [, at] of guestHits) {
      expect(at).toBeGreaterThanOrEqual(sent[0].at + FLIGHT);
    }
    host.dispose();
    guest.dispose();
  });

  it("the guest draws none of its own, even with nothing heard", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { host, guest, guestTick, guestHits } = party();
    const me = kart(800, 500);
    for (let race = 0; race <= 30_000; race += 100) {
      guestTick(race, [me], me);
    }
    expect(guestHits).toEqual([]);
    host.dispose();
    guest.dispose();
  });

  it("packs an eruption whole, on the race's clock; reads it on the guest's", () => {
    const message = eruptMessage(
      {
        at: 15_432.6,
        targets: [
          [800.4, 499.6],
          [12, 34],
        ],
      },
      10_000
    );
    expect(message).toEqual({
      t: "erupt",
      at: 5433,
      b: [
        [800, 500],
        [12, 34],
      ],
    });
    expect(decode(encode(message))).toEqual(message);
    expect(eruptionOf(message, 70_000)).toEqual({
      at: 75_433,
      targets: [
        [800, 500],
        [12, 34],
      ],
    });
  });

  it("the host aims at each player in turn, at itself alone", () => {
    const me = kart(0, 0);
    const other = kart(10, 10);
    expect(eruptionAim([], me, 1000)).toBe(me);
    expect(eruptionAim([me, other], me, 1000)).toBe(me);
    expect(eruptionAim([me, other], me, 8000)).toBe(other);
    expect(eruptionAim([me, other], me, 15_000)).toBe(me);
  });
});
