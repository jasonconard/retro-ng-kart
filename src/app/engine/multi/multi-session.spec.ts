import { peerIdOf } from "./multi-code";
import {
  HOST_SILENT,
  LOST_AFTER,
  MAX_PLAYERS,
  RECONNECT_WINDOW,
  RETURN_WINDOW,
} from "./multi-config";
import {
  KartLook,
  KartState,
  RaceMessage,
  RaceProgress,
  WorldSync,
} from "./multi-protocol";
import {
  GuestSession,
  HOST_ID,
  HostSession,
  JoinError,
  JoinStep,
  MultiNotice,
  RemotePlayer,
  SessionEnd,
  SessionListener,
} from "./multi-session";
import { MemoryNetwork } from "./testing/memory-transport";
import type { MemoryEndpoint } from "./testing/memory-transport";

const LOOK: KartLook = {
  driver: "loki",
  vehicle: "kart",
  gadget: "none",
  tyres: "standard",
};

/** A listener noting everything */
class Recorder implements SessionListener {
  list: readonly RemotePlayer[] = [];
  karts: [string, KartState][] = [];
  worlds: WorldSync[] = [];
  notices: MultiNotice[] = [];
  ends: SessionEnd[] = [];
  emotes: [string, string][] = [];
  waits: (number | null)[] = [];
  races: [string, RaceMessage][] = [];
  progress: [string, RaceProgress | undefined][] = [];
  race(from: string, message: RaceMessage) {
    this.races.push([from, message]);
  }
  players(players: readonly RemotePlayer[]) {
    this.list = players;
  }
  kart(id: string, state: KartState, race?: RaceProgress) {
    this.karts.push([id, state]);
    this.progress.push([id, race]);
  }
  world(world: WorldSync) {
    this.worlds.push(world);
  }
  notice(notice: MultiNotice) {
    this.notices.push(notice);
  }
  emote(id: string, emote: string) {
    this.emotes.push([id, emote]);
  }
  reconnecting(until: number | null) {
    this.waits.push(until);
  }
  ended(end: SessionEnd) {
    this.ends.push(end);
  }
}

/** The time of the tests (ms) */
let time = 0;
const now = () => time;
/** Later things run at once (the network's flush delivers what they send) */
const schedule = (run: () => void) => run();

async function host(
  network: MemoryNetwork,
  codes = ["AAAAAA"]
): Promise<{ session: HostSession; events: Recorder }> {
  const events = new Recorder();
  let k = 0;
  const session = await HostSession.create(
    network.transport(),
    { name: "Test1", look: LOOK, version: "1.0.0" },
    events,
    { now, schedule, world: () => ({ hours: 33.5, weather: "rain" }) },
    () => codes[Math.min(k++, codes.length - 1)]
  );
  return { session, events };
}

async function join(
  network: MemoryNetwork,
  code: string,
  name: string,
  version = "1.0.0",
  steps: JoinStep[] = [],
  key = `key-${name}`
): Promise<{ session: GuestSession; events: Recorder; world: WorldSync }> {
  const events = new Recorder();
  const joining = GuestSession.join(
    network.transport(),
    code,
    { name, look: LOOK, version, key },
    events,
    { now, schedule },
    (step) => steps.push(step),
    () => () => undefined
  );
  // (the endpoint opens, then the messages go back and forth)
  await Promise.resolve();
  await Promise.resolve();
  network.flush();
  const { session, world } = await joining;
  return { session, events, world };
}

async function joinError(
  network: MemoryNetwork,
  code: string,
  version = "1.0.0"
): Promise<JoinError> {
  try {
    await join(network, code, "Test9", version);
  } catch (error) {
    return error as JoinError;
  }
  throw new Error("joined");
}

/** Lets the endpoints open and the messages go, a few rounds */
async function settle(network: MemoryNetwork) {
  for (let k = 0; k < 6; k++) {
    await Promise.resolve();
    network.flush();
  }
}

/** Time goes by, the sessions' timers ticking as the app does (every 250 ms) */
async function advance(
  network: MemoryNetwork,
  ms: number,
  sessions: { tick(): void }[]
) {
  for (let gone = 0; gone < ms; gone += 250) {
    time += 250;
    for (const session of sessions) {
      session.tick();
    }
    await settle(network);
  }
}

/** A session's own endpoint, on the fake network (to cut its links) */
function endpointOf(session: GuestSession | HostSession): MemoryEndpoint {
  return (session as unknown as { endpoint: MemoryEndpoint }).endpoint;
}

describe("online sessions (on a fake network)", () => {
  beforeEach(() => {
    time = 1000;
  });

  it("welcomes a guest with the players and the host's clock and weather", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    expect(network.has(peerIdOf("AAAAAA"))).toBe(true);
    const steps: JoinStep[] = [];
    const {
      session: g,
      events: ge,
      world,
    } = await join(network, "AAAAAA", "Test2", "1.0.0", steps);
    expect(steps).toEqual(["server", "host", "welcome"]);
    expect(world).toEqual({ hours: 33.5, weather: "rain" });
    expect(g.hostName).toBe("Test1");
    expect(ge.list.map((p) => [p.name, p.host, p.me])).toEqual([
      ["Test1", true, false],
      ["Test2", false, true],
    ]);
    expect(he.list.map((p) => p.name)).toEqual(["Test1", "Test2"]);
    expect(he.notices).toEqual([{ kind: "joined", name: "Test2" }]);
    expect(h.count).toBe(2);
  });

  it("lists the players in the host's order on every side, this one where it came", async () => {
    const network = new MemoryNetwork();
    const { events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    const c = await join(network, "AAAAAA", "Test4");
    await settle(network);
    const order = ["Test1", "Test2", "Test3", "Test4"];
    expect(he.list.map((p) => p.name)).toEqual(order);
    for (const [guest, name] of [
      [a, "Test2"],
      [b, "Test3"],
      [c, "Test4"],
    ] as const) {
      expect(guest.events.list.map((p) => p.name)).toEqual(order);
      expect(guest.events.list.find((p) => p.me)?.name).toBe(name);
    }
  });

  it("relays the karts through the host, under the sender's id", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    expect(a.events.notices).toEqual([{ kind: "joined", name: "Test3" }]);
    const kart: KartState = [5, 1, 2, 0, 90, 1, 0, 0];
    a.session.sendKart(kart);
    h.sendKart([6, 9, 9, 0, 0, 0, 0, 0]);
    network.flush();
    expect(he.karts).toEqual([[a.session.id, kart]]);
    // (the host's straight away, the other guest's through the host)
    expect(b.events.karts).toEqual([
      [HOST_ID, [6, 9, 9, 0, 0, 0, 0, 0]],
      [a.session.id, kart],
    ]);
    expect(a.events.karts).toEqual([[HOST_ID, [6, 9, 9, 0, 0, 0, 0, 0]]]);
  });

  it("refuses a fifth player, and another version", async () => {
    const network = new MemoryNetwork();
    const { session: h } = await host(network);
    for (let k = 2; k <= MAX_PLAYERS; k++) {
      await join(network, "AAAAAA", `Test${k}`);
    }
    expect(h.count).toBe(MAX_PLAYERS);
    const full = await joinError(network, "AAAAAA");
    expect(full.reason).toBe("full");
    expect(full.hostName).toBe("Test1");
    expect(h.count).toBe(MAX_PLAYERS);

    const other = new MemoryNetwork();
    await host(other);
    const old = await joinError(other, "AAAAAA", "0.9.0");
    expect(old.reason).toBe("version");
    expect(old.hostVersion).toBe("1.0.0");
  });

  it("tells a code that leads nowhere, a server down", async () => {
    const network = new MemoryNetwork();
    expect((await joinError(network, "BBBBBB")).reason).toBe("unavailable");
    network.down = true;
    expect((await joinError(network, "BBBBBB")).reason).toBe("network");
  });

  it("draws another code when its id is taken", async () => {
    const network = new MemoryNetwork();
    await host(network, ["AAAAAA"]);
    const { session } = await host(network, ["AAAAAA", "CCCCCC"]);
    expect(session.code).toBe("CCCCCC");
  });

  it("lets a guest read the host's clock (the start together)", async () => {
    const network = new MemoryNetwork();
    const { session: h } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    // (its reading sent on its arrival, answered once the messages go)
    network.flush();
    network.flush();
    expect(a.session.hostClock.offset).toBe(0);
    // (read again at each ping: still the one clock of these tests)
    time += 2500;
    h.tick();
    network.flush();
    time += 20;
    network.flush();
    expect(a.session.hostClock.offset).toBe(0);
  });

  it("follows presences, looks, the clock; answers the pings", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    a.session.setPresence("race");
    a.session.setLook({ ...LOOK, driver: "tooney" });
    h.setPresence("away");
    time += 2500;
    h.tick();
    time += 38;
    network.flush();
    const guest = he.list.find((p) => p.name === "Test2");
    expect(guest.presence).toBe("race");
    expect(guest.look.driver).toBe("tooney");
    expect(guest.ping).toBe(38);
    expect(a.events.list.find((p) => p.host).presence).toBe("away");
    expect(a.events.worlds.at(-1)).toEqual({ hours: 33.5, weather: "rain" });
  });

  it("tells the others when a guest leaves, is sent away or is lost", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    const c = await join(network, "AAAAAA", "Test4");

    a.session.leave();
    network.flush();
    expect(a.events.ends).toEqual(["left"]);
    expect(b.events.notices.at(-1)).toEqual({
      kind: "left",
      name: "Test2",
      reason: "left",
    });

    h.kick(b.session.id);
    network.flush();
    expect(b.events.ends).toEqual(["kicked"]);
    expect(c.events.notices.at(-1)).toMatchObject({
      name: "Test3",
      reason: "kicked",
    });

    // (Test4 silent: lost after a while; the host gone too for Test4, for good)
    endpointOf(h).cutAll();
    network.down = true;
    await advance(network, LOST_AFTER + 500, [h, c.session]);
    expect(he.notices.at(-1)).toMatchObject({ name: "Test4", reason: "lost" });
    expect(c.events.waits.length).toBe(1);
    await advance(network, RECONNECT_WINDOW, [h, c.session]);
    expect(c.events.ends).toEqual(["host-lost"]);
    expect(h.count).toBe(1);
  });

  it("ends every guest's party when the host closes it", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    h.close();
    network.flush();
    expect(he.ends).toEqual(["closed"]);
    expect(a.events.ends).toEqual(["host-closed"]);
    expect(network.has(peerIdOf("AAAAAA"))).toBe(false);
  });

  it("plays at four: a colour each, kept, the same list everywhere", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const guests = [];
    for (let k = 2; k <= 4; k++) {
      guests.push(await join(network, "AAAAAA", `Test${k}`));
    }
    network.flush();
    const colours = (list: readonly RemotePlayer[]) =>
      Object.fromEntries(list.map((p) => [p.name, p.color]));
    const all = { Test1: 0, Test2: 1, Test3: 2, Test4: 3 };
    expect(colours(he.list)).toEqual(all);
    for (const guest of guests) {
      expect(colours(guest.events.list)).toEqual(all);
      expect(guest.events.list.length).toBe(4);
      expect(guest.events.list.filter((p) => p.me).map((p) => p.name)).toEqual([
        guest.session.players().find((p) => p.me).name,
      ]);
    }
    // Test2 leaves, Test5 comes: Test2's colour, the others' unchanged
    guests[0].session.leave();
    network.flush();
    const late = await join(network, "AAAAAA", "Test5");
    network.flush();
    const now = { Test1: 0, Test3: 2, Test4: 3, Test5: 1 };
    expect(colours(he.list)).toEqual(now);
    expect(colours(guests[2].events.list)).toEqual(now);
    expect(colours(late.events.list)).toEqual(now);
    // The host sends one away: gone everywhere
    h.kick(guests[1].session.id);
    network.flush();
    expect(guests[1].events.ends).toEqual(["kicked"]);
    expect(he.list.map((p) => p.name)).toEqual(["Test1", "Test4", "Test5"]);
    expect(guests[2].events.list.map((p) => p.name)).toEqual([
      "Test1",
      "Test4",
      "Test5",
    ]);
    // ...and refused if it tries again
    const again = await join(
      network,
      "AAAAAA",
      "Test3",
      "1.0.0",
      [],
      "key-Test3"
    ).catch((error: JoinError) => error);
    expect((again as JoinError).reason).toBe("kicked");
  });

  it("relays the emotes to the others, not too often", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    a.session.sendEmote("hi");
    a.session.sendEmote("gg");
    network.flush();
    expect(he.emotes).toEqual([[a.session.id, "hi"]]);
    expect(b.events.emotes).toEqual([[a.session.id, "hi"]]);
    expect(a.events.emotes).toEqual([]);
    time += 1100;
    a.session.sendEmote("gg");
    h.sendEmote("fire");
    network.flush();
    // (the host's straight away, the guest's through the host)
    expect(b.events.emotes).toEqual([
      [a.session.id, "hi"],
      [HOST_ID, "fire"],
      [a.session.id, "gg"],
    ]);
    expect(a.events.emotes).toEqual([[HOST_ID, "fire"]]);
  });

  it("finds its host again after a cut, unnoticed by the others", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    const id = a.session.id;
    endpointOf(a.session).cutAll();
    await advance(network, HOST_SILENT + 1000, [h, a.session, b.session]);
    // (lost, tried again at once: back on a new link, its place its own)
    expect(a.events.waits.length).toBe(2);
    expect(a.events.waits.at(-1)).toBeNull();
    expect(a.session.reconnecting).toBe(false);
    expect(a.session.id).toBe(id);
    expect(a.events.ends).toEqual([]);
    expect(he.notices.filter((n) => n.kind === "left")).toEqual([]);
    expect(h.count).toBe(3);
    a.session.sendKart([9, 1, 1, 0, 0, 0, 0, 0]);
    network.flush();
    expect(b.events.karts.at(-1)).toEqual([id, [9, 1, 1, 0, 0, 0, 0, 0]]);
    expect(a.events.worlds.length).toBeGreaterThan(0);
  });

  it("waits for a lost host, goes on if it comes back, ends if not", async () => {
    const network = new MemoryNetwork();
    const { session: h } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    // The host unreachable a while (its links cut, the server down), then back
    endpointOf(h).cutAll();
    network.down = true;
    await advance(network, HOST_SILENT + 500, [h, a.session]);
    const until = a.events.waits.at(-1);
    expect(until).toBeGreaterThan(time);
    expect(until - time).toBeLessThanOrEqual(RECONNECT_WINDOW);
    await advance(network, 10_000, [h, a.session]);
    expect(a.session.reconnecting).toBe(true);
    network.down = false;
    await advance(network, 3000, [h, a.session]);
    expect(a.session.reconnecting).toBe(false);
    expect(a.events.waits.at(-1)).toBeNull();
    expect(a.events.ends).toEqual([]);
    expect(h.count).toBe(2);

    // Gone for good this time
    endpointOf(h).cutAll();
    network.down = true;
    await advance(network, HOST_SILENT + RECONNECT_WINDOW + 1000, [
      h,
      a.session,
    ]);
    expect(a.events.ends).toEqual(["host-lost"]);
  });

  it("keeps a lost guest's place and colour for its return", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    const c = await join(network, "AAAAAA", "Test4");
    const id = b.session.id;
    // Test3 gone without a word (the page closed): lost for the others
    endpointOf(b.session).cutAll();
    b.session.leave();
    await advance(network, LOST_AFTER + 500, [h, a.session, c.session]);
    expect(he.notices.at(-1)).toMatchObject({ name: "Test3", reason: "lost" });
    expect(a.events.list.map((p) => p.name)).not.toContain("Test3");
    // A newcomer meanwhile: refused, its place is kept
    const full = await join(network, "AAAAAA", "Test9").catch(
      (error: JoinError) => error
    );
    expect((full as JoinError).reason).toBe("full");
    // Back (another key: the page reloaded; the same pseudo): its id, its colour
    const back = await join(network, "AAAAAA", "Test3", "1.0.0", [], "new");
    network.flush();
    expect(back.session.id).toBe(id);
    expect(back.session.players().find((p) => p.me).color).toBe(2);
    expect(a.events.notices.at(-1)).toEqual({ kind: "back", name: "Test3" });
    expect(he.notices.at(-1)).toEqual({ kind: "back", name: "Test3" });
    expect(a.events.list.find((p) => p.name === "Test3").color).toBe(2);

    // Too late: a new place (Test4 lost, back after the window)
    endpointOf(c.session).cutAll();
    c.session.leave();
    await advance(network, LOST_AFTER + RETURN_WINDOW + 1000, [h, a.session]);
    const late = await join(network, "AAAAAA", "Test4");
    expect(late.session.id).not.toBe(c.session.id);
    expect(he.notices.at(-1)).toEqual({ kind: "joined", name: "Test4" });
  });

  it("counts nobody lost while its timers were stopped (the app hidden)", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    time += LOST_AFTER * 3;
    h.tick();
    a.session.tick();
    network.flush();
    expect(he.notices.filter((n) => n.kind === "left")).toEqual([]);
    expect(a.events.waits).toEqual([]);
    expect(h.count).toBe(2);
  });

  it("routes the races' messages: invitations out, answers in, karts with their progress", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const b = await join(network, "AAAAAA", "Test3");
    const offer = {
      course: "soup-forest",
      name: "Forêt Potage",
      settings: { cc: 130, laps: 3, items: false, ai: true },
      left: 20_000,
      answers: {},
    };
    h.sendRace({ t: "invite", offer });
    h.sendRace({ t: "go", in: 3000, at: 9000 }, [b.session.id]);
    network.flush();
    expect(a.events.races).toEqual([[HOST_ID, { t: "invite", offer }]]);
    expect(b.events.races.map(([, m]) => m.t)).toEqual(["invite", "go"]);
    a.session.sendRace({ t: "answer", yes: true });
    b.session.sendRace({ t: "propose", course: "valhalla" });
    network.flush();
    expect(he.races).toEqual([
      [a.session.id, { t: "answer", yes: true }],
      [b.session.id, { t: "propose", course: "valhalla" }],
    ]);
    // (a race's kart: its progress relayed with it)
    a.session.sendKart([5, 1, 2, 0, 90, 1, 0, 0], [4.5, -1]);
    network.flush();
    expect(he.progress).toEqual([[a.session.id, [4.5, -1]]]);
    expect(b.events.progress).toEqual([[a.session.id, [4.5, -1]]]);
  });

  it("brings the host's eruptions to its guests; a guest's own never goes further", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const erupt = {
      t: "erupt" as const,
      at: 12_600,
      b: [[800, 500]] as [number, number][],
    };
    h.sendRace(erupt, [a.session.id]);
    network.flush();
    expect(a.events.races).toEqual([[HOST_ID, erupt]]);
    a.session.sendRace(erupt);
    network.flush();
    expect(he.races).toEqual([]);
  });

  it("brings a guest back its kart as the host's AI left it; a guest's own never goes further", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    const resume = {
      t: "resume" as const,
      id: a.session.id,
      s: [640.5, 312.25, 87.5, 2.5] as [number, number, number, number],
      r: [12.4, -1] as [number, number],
    };
    h.sendRace(resume, [a.session.id]);
    network.flush();
    expect(a.events.races).toEqual([[HOST_ID, resume]]);
    a.session.sendRace(resume);
    network.flush();
    expect(he.races).toEqual([]);
  });

  it("keeps a guest lost in a race in it when it comes back", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    const a = await join(network, "AAAAAA", "Test2");
    a.session.setPresence("race");
    network.flush();
    endpointOf(a.session).cutAll();
    a.session.leave();
    await advance(network, LOST_AFTER + 500, [h]);
    expect(he.list.map((p) => p.name)).not.toContain("Test2");
    await join(network, "AAAAAA", "Test2", "1.0.0", [], "key-Test2");
    expect(he.list.find((p) => p.name === "Test2").presence).toBe("race");
  });
});
