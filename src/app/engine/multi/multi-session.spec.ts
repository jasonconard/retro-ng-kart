import { peerIdOf } from "./multi-code";
import { LOST_AFTER, MAX_PLAYERS } from "./multi-config";
import { KartLook, KartState, WorldSync } from "./multi-protocol";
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
  livery: "original",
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
  players(players: readonly RemotePlayer[]) {
    this.list = players;
  }
  kart(id: string, state: KartState) {
    this.karts.push([id, state]);
  }
  world(world: WorldSync) {
    this.worlds.push(world);
  }
  notice(notice: MultiNotice) {
    this.notices.push(notice);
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
  steps: JoinStep[] = []
): Promise<{ session: GuestSession; events: Recorder; world: WorldSync }> {
  const events = new Recorder();
  const joining = GuestSession.join(
    network.transport(),
    code,
    { name, look: LOOK, version },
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

describe("online sessions (on a fake network)", () => {
  beforeEach(() => {
    time = 1000;
  });

  it("welcomes a guest with the players and the host's clock and weather", async () => {
    const network = new MemoryNetwork();
    const { session: h, events: he } = await host(network);
    expect(network.has(peerIdOf("AAAAAA"))).toBe(true);
    const steps: JoinStep[] = [];
    const { session: g, events: ge, world } = await join(
      network,
      "AAAAAA",
      "Test2",
      "1.0.0",
      steps
    );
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

    // (Test4 silent: lost after a while)
    (network as unknown as { find(id: string): MemoryEndpoint })
      .find(peerIdOf("AAAAAA"))
      .cutAll();
    time += LOST_AFTER + 1;
    h.tick();
    c.session.tick();
    network.flush();
    expect(he.notices.at(-1)).toMatchObject({ name: "Test4", reason: "lost" });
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
});
