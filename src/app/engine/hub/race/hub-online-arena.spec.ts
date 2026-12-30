import { TestBed } from "@angular/core/testing";
import { Scene } from "three";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { ArenaGame, Difficulty, GameMode, Rules } from "../../models/rules";
import { createAi, gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import {
  BombHud,
  DestructionHud,
  PaintHud,
  ZoneHud,
} from "../../arena/arena-hud";
import { TEAM_COLORS } from "../../arena/arena-mode";
import { PaintMode } from "../../arena/paint";
import { KartBuffer } from "../../multi/kart-buffer";
import { LOST_AFTER } from "../../multi/multi-config";
import {
  ArenaMessage,
  GridSlot,
  KartLook,
  RaceMessage,
  RaceSettings,
  RaceSetup,
  decode,
  encode,
  packKart,
} from "../../multi/multi-protocol";
import { buildGrid } from "../../multi/multi-race";
import {
  GuestSession,
  HostSession,
  RemotePlayer,
  SessionListener,
} from "../../multi/multi-session";
import { MemoryNetwork } from "../../multi/testing/memory-transport";
import type { MemoryEndpoint } from "../../multi/testing/memory-transport";
import { HubArena, decodeArena } from "./hub-arena-data";
import { islandArenaHost, playIslandGame } from "./hub-arena-game";
import { BATTLE_END_DELAY, HubBattle, HubBattleHost } from "./hub-battle";
import { HubOnlineArena, applyPaint, encodeBand } from "./hub-online-arena";
import { HubOnlineRace } from "./hub-online-race";
import { COUNTDOWN_DURATION } from "./hub-race";
import { RING_CENTRE, RING_GROUND, ringArenaEntry } from "./testing/ring-arena";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

const STEP = 1000 / 60;
const LOOK: KartLook = {
  driver: "loki",
  vehicle: "kart",
  gadget: "none",
  tyres: "standard",
};

/** The time of the tests: the sessions' and the games' (ms) */
let time = 0;
const now = () => time;
const schedule = (run: () => void) => run();

/** One side of the party: its session, its game, what it heard */
interface Side {
  id: string;
  host: boolean;
  session: HostSession | GuestSession;
  battle: HubBattle;
  online: HubOnlineRace;
  arena: HubOnlineArena;
  scene: Scene;
  buffers: Map<string, KartBuffer>;
  players: readonly RemotePlayer[];
  /** The host's arena news heard (a guest), for its next step */
  inbox: ArenaMessage[];
  /** Every arena message heard, as received (a guest) */
  heard: ArenaMessage[];
  sounds: string[];
  /** The kart of an id on this side */
  kart(id: string): Racer;
}

/**
 * The arenas' games together (hub-online-arena.ts): a host and its guests on the
 * fake network (their sessions, the protocol's messages encoded and decoded), each
 * with its own game on the ring arena, as the island runs them: the host decides,
 * the guests follow; the states agree, the teams, the AIs filling, a guest lost
 * driven by the host's AI, the same scores for all.
 */
describe("Arena games together (online)", () => {
  let racerService: RacerService;
  let drivers: Driver[];
  let network: MemoryNetwork;
  let sides: Side[];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    racerService = TestBed.inject(RacerService);
    const fs = await nodeFs();
    const data = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    drivers = data.drivers.map((driver) => Driver.fromJson(driver));
    time = 10_000;
    network = new MemoryNetwork();
    sides = [];
    let seed = 11;
    vi.spyOn(Math, "random").mockImplementation(() => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const side of sides) {
      side.battle.play(null);
    }
    racerService.terrain = null;
    racerService.obstacle = null;
    racerService.course = null;
  });

  const rulesOf = (game: ArenaGame, duration: number): Rules => ({
    mode: GameMode.arena,
    laps: null,
    items: false,
    difficulty: Difficulty.cc100,
    opponents: 7,
    countdown: true,
    aiSkill: 0.92,
    battle: { game, hearts: 3, duration, crazy: false },
  });

  /** A listener filling a side as messages come */
  function listener(side: () => Side | undefined): SessionListener {
    const buffer = (id: string) => {
      const buffers = side()?.buffers;
      let found = buffers?.get(id);
      if (!found && buffers) {
        found = new KartBuffer();
        buffers.set(id, found);
      }
      return found;
    };
    return {
      players: (players) => {
        const s = side();
        if (s) {
          s.players = players;
        }
      },
      kart: (id, state) => buffer(id)?.push(state, time),
      race: (_from, message: RaceMessage) => {
        const s = side();
        if (!s) {
          return;
        }
        if (message.t === "ais") {
          for (const kart of message.k) {
            buffer(kart.id)?.push(kart.s, time);
          }
        } else if (
          message.t === "arena" ||
          message.t === "paint" ||
          message.t === "arena-end"
        ) {
          s.inbox.push(message);
          s.heard.push(message);
        }
      },
      notice: () => undefined,
      ended: () => undefined,
    };
  }

  function raceHost(side: () => Side | undefined): HubBattleHost {
    return {
      applyActions: (racer, actions) => {
        for (const action of [
          MoveAction.go_backward,
          MoveAction.go_forward,
          MoveAction.no_move,
        ]) {
          if (actions[action]) {
            racerService.move(racer, action);
          }
        }
        if (actions[MoveAction.turn_left]) {
          racerService.rotate(racer, RotateDirection.left);
        } else if (actions[MoveAction.turn_right]) {
          racerService.rotate(racer, RotateDirection.right);
        } else if (actions[MoveAction.no_turn]) {
          racerService.rotate(racer, RotateDirection.front);
        }
      },
      updateHeight: (racer) => racerService.updateHeight(racer),
      resetHeight: (racer) => racerService.resetHeight(racer),
      cancelDrift: (racer) => racerService.cancelDrift(racer),
      push: (racer, dx, dy) => racerService.push(racer, dx, dy),
      setBonus: (racer, amount, duration) =>
        racerService.setBonus(racer, amount, duration),
      playerActions: () => ({}),
      heightAt: () => 0,
      ground: (x, y) => RING_GROUND.ground(x, y),
      isWater: () => false,
      isRoad: () => false,
      heartLost: (racer) => side()?.sounds.push(`heart:${racer.name}`),
      knockedOut: (racer) => side()?.sounds.push(`out:${racer.name}`),
    };
  }

  /**
   * A party of a host and `guests` guests, its game started on every side: the
   * grid as the host's lobby makes it (the players first, the AIs filling to 8)
   */
  async function party(
    game: ArenaGame,
    guests = 2,
    duration = 30_000
  ): Promise<{ setup: RaceSetup; host: Side; guests: Side[] }> {
    const rules = rulesOf(game, duration);
    const hostRef: { side?: Side } = {};
    const hostSession = await HostSession.create(
      network.transport(),
      { name: "Hôte", look: LOOK, version: "1.0.0" },
      listener(() => hostRef.side),
      { now, schedule, world: () => ({ hours: 12, weather: null }) },
      () => "AAAAAA"
    );
    const guestSessions: GuestSession[] = [];
    const guestSides: (Side | undefined)[] = [];
    for (let k = 0; k < guests; k++) {
      const index = k;
      const joining = GuestSession.join(
        network.transport(),
        "AAAAAA",
        { name: `Invité${k + 1}`, look: LOOK, version: "1.0.0", key: `k${k}` },
        listener(() => guestSides[index]),
        { now, schedule },
        () => undefined,
        () => () => undefined
      );
      await Promise.resolve();
      await Promise.resolve();
      network.flush();
      guestSessions.push((await joining).session);
    }
    for (const session of guestSessions) {
      session.setPresence("race");
    }
    network.flush();
    const settings: RaceSettings = {
      cc: Difficulty.cc100,
      laps: 1,
      items: false,
      ai: true,
      arena: rules.battle,
    };
    const players = [
      { id: "h", name: "Hôte", look: LOOK },
      ...guestSessions.map((session, k) => ({
        id: session.id,
        name: `Invité${k + 1}`,
        look: LOOK,
      })),
    ];
    const ais = Array.from({ length: 8 }, (_, i) => ({
      name: drivers[i + 1].name,
      look: { ...LOOK, driver: drivers[i + 1].id },
    }));
    const setup: RaceSetup = {
      course: "ring-arena",
      settings,
      grid: buildGrid(players, settings, 8, ais),
    };
    // (the setup as the guests receive it)
    const received = (
      decode(encode({ t: "race", setup })) as {
        setup: RaceSetup;
      }
    ).setup;
    const arena = decodeArena(ringArenaEntry()) as HubArena;
    racerService.terrain = RING_GROUND;
    racerService.course = {
      checkpoints: arena.course.checkpoints,
      racingLine: arena.course.racingLine,
    };
    const hostSide = side(
      hostSession,
      "h",
      true,
      received,
      arena,
      rules,
      () => hostRef.side
    );
    hostRef.side = hostSide;
    sides.push(hostSide);
    guestSessions.forEach((session, k) => {
      const made = side(
        session,
        session.id,
        false,
        received,
        arena,
        rules,
        () => guestSides[k]
      );
      guestSides[k] = made;
      sides.push(made);
    });
    racerService.obstacle = (racer, x, y) =>
      hostSide.battle.blocks(racer, x, y);
    // (the host's « go »: the same moment on every side)
    for (const s of sides) {
      s.battle.go(time + COUNTDOWN_DURATION);
    }
    return {
      setup: received,
      host: hostSide,
      guests: guestSides as Side[],
    };
  }

  /** A side's game as HubService.startBattle makes one together */
  function side(
    session: HostSession | GuestSession,
    me: string,
    host: boolean,
    setup: RaceSetup,
    arena: HubArena,
    rules: Rules,
    self: () => Side | undefined
  ): Side {
    const course = arena.course;
    const order: Racer[] = [];
    let player: Racer | null = null;
    const ids = new Map<Racer, string>();
    setup.grid.forEach((slot: GridSlot, i) => {
      const driver =
        drivers.find((d) => d.id === slot.look.driver) ?? drivers[0];
      const racer = gridRacer(
        course.checkpoints,
        rules.difficulty,
        driver,
        course.grid[i],
        arena.spawns[i].direction,
        {
          name: slot.name,
          ai: host && slot.ai ? createAi(i, 8, rules.aiSkill) : null,
        }
      );
      ids.set(racer, slot.id);
      order.push(racer);
      if (slot.id === me) {
        player = racer;
      }
    });
    const own = player as unknown as Racer;
    const racers = [own, ...order.filter((racer) => racer !== own)];
    const scene = new Scene();
    const buffers = new Map<string, KartBuffer>();
    const holder: { side?: Side } = {};
    const online = new HubOnlineRace(setup, me, host, {
      buffer: (id) => buffers.get(id),
      progressOf: () => null,
      players: () => holder.side?.players ?? [],
    });
    for (const [racer, id] of ids) {
      online.ids.set(racer, id);
    }
    const battle = new HubBattle(arena, rules, racers, raceHost(self), time);
    for (const racer of racers) {
      racerService.resetHeight(racer);
      if (racer !== own && !racer.ai) {
        battle.remotes.set(racer, { progress: -1, finish: null });
      }
    }
    battle.waitStart();
    battle.order = order;
    battle.humans = new Set(
      racers.filter((racer) => racer === own || online.human(racer))
    );
    battle.follower = !host;
    const sounds: string[] = [];
    playIslandGame(battle, {
      scene,
      heightAt: () => 0,
      open: (x, y) => !battle.outside(x, y) && RING_GROUND.ground(x, y) > 0,
      sound: (kind) => sounds.push(kind),
      boost: (racer, amount, ms) => racerService.setBonus(racer, amount, ms),
    });
    const arenaSync = new HubOnlineArena(
      battle,
      {
        idOf: (racer) => online.ids.get(racer),
        racerOf: (id) => online.racerOf(id),
      },
      host
    );
    const made: Side = {
      id: me,
      host,
      session,
      battle,
      online,
      arena: arenaSync,
      scene,
      buffers,
      players: session.players(),
      inbox: [],
      heard: [],
      sounds,
      kart: (id) => online.racerOf(id) as Racer,
    };
    holder.side = made;
    return made;
  }

  let ticks = 0;
  let sessionAt = 0;

  /** One step of every side, the network between (its messages delivered) */
  function step(cut: Set<string> = new Set()) {
    time += STEP;
    ticks++;
    const host = sides[0];
    const guestIds = sides.filter((s) => !s.host).map((s) => s.id);
    for (const s of sides) {
      if (cut.has(s.id)) {
        continue;
      }
      if (!s.host) {
        for (const message of s.inbox.splice(0)) {
          s.arena.receive(message, time);
        }
      }
      s.battle.tick(time);
      s.online.follow(s.battle, time);
      s.online.watch(s.battle, undefined, time);
      if (ticks % 4 === 0) {
        const own = s.battle.player;
        s.session.sendKart(
          packKart(time, own.x, own.y, own.h, own.rotation, own.speed, 0, 0)
        );
      }
    }
    if (ticks % 4 === 0) {
      const karts = host.online.aiKarts(host.battle, (racer) =>
        packKart(
          time,
          racer.x,
          racer.y,
          racer.h,
          racer.rotation,
          racer.speed,
          0,
          0
        )
      );
      (host.session as HostSession).sendRace({ t: "ais", k: karts }, guestIds);
    }
    for (const message of host.arena.step(time)) {
      (host.session as HostSession).sendRace(message, guestIds);
    }
    if (time - sessionAt >= 250) {
      sessionAt = time;
      for (const s of sides) {
        s.session.tick();
      }
    }
    network.flush();
  }

  const run = (count: number, until?: () => boolean, cut?: Set<string>) => {
    for (let i = 0; i < count && !until?.(); i++) {
      step(cut);
    }
  };
  /** To the start, and a little after */
  const start = () => run(Math.ceil(COUNTDOWN_DURATION / STEP) + 5);
  /** Until every side has its results */
  const finish = (max = 60 * 60) =>
    run(max, () => sides.every((s) => s.battle.result !== null));

  /** A kart put somewhere on its own side (its player's), still */
  const place = (racer: Racer, x: number, y: number) => {
    racer.x = racer.prevX = x;
    racer.y = racer.prevY = y;
    racer.speed = 0;
    racer.accelerationLevel = 0;
  };

  /** The same results everywhere: the ranking, the scores, the hearts; each its own place */
  function sameResults() {
    const host = sides[0];
    const standings = (s: Side) =>
      s.battle.result!.standings.map((row) => [
        row.name,
        row.score,
        row.hearts,
      ]);
    for (const s of sides) {
      expect(s.battle.result, s.id).not.toBeNull();
      expect(standings(s), s.id).toEqual(standings(host));
      expect(s.battle.result!.battle?.teams).toEqual(
        host.battle.result!.battle?.teams
      );
      const mine = s.battle.result!.standings.find((row) => row.isPlayer);
      expect(mine?.name).toBe(s.battle.player.name);
      expect(s.battle.result!.position).toBe(
        host.battle.result!.standings.findIndex(
          (row) => row.name === mine?.name
        ) + 1
      );
    }
  }

  beforeEach(() => {
    ticks = 0;
    sessionAt = time;
  });

  it("fills the grid to 8 with AIs after the players, every side with the same karts", async () => {
    const { setup, host, guests } = await party("battle");
    expect(setup.grid.map((slot) => slot.ai)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
    for (const s of [host, ...guests]) {
      expect(s.battle.racers).toHaveLength(8);
      // (its own kart first, the others driven elsewhere but the host's AIs)
      expect(s.battle.player.name).toBe(
        setup.grid.find((slot) => slot.id === s.id)?.name
      );
      expect(s.battle.remotes.size).toBe(s.host ? 2 : 7);
      expect(s.battle.follower).toBe(!s.host);
      expect(s.battle.humans?.size).toBe(3);
    }
    // (the host's AIs only; on a guest's side nobody is driven but its own kart)
    expect(host.battle.racers.filter((racer) => racer.ai)).toHaveLength(5);
    expect(guests[0].battle.racers.filter((racer) => racer.ai)).toHaveLength(0);
    // Waiting for the start, then the countdown: the same on all
    expect(host.battle.hud(time).waiting).toBe(false);
    start();
    // The AIs driven by the host are seen moving on the guests' sides
    run(60);
    const ai = setup.grid[5].id;
    for (const guest of guests) {
      const theirs = guest.kart(ai);
      const real = host.kart(ai);
      expect(Math.hypot(theirs.x - real.x, theirs.y - real.y)).toBeLessThan(25);
    }
  });

  it("Bataille: the host's hits take hearts, its knock-outs, its end, the same scores for all", async () => {
    const { host, guests } = await party("battle", 2, 20_000);
    start();
    const guestKart = host.kart(guests[0].id);
    const ai = host.battle.racers.find((racer) => racer.ai) as Racer;
    // The host judges an object hitting the guest's kart (its OnlinePowers)
    host.battle.hit(guestKart, ai, time);
    run(10);
    expect(guests[0].battle.player.hearts).toBe(2);
    expect(guests[1].kart(guests[0].id).hearts).toBe(2);
    expect(guests[0].sounds).toContain(`heart:${guests[0].battle.player.name}`);
    // A guest's own hit does nothing on its side: the host decides
    guests[1].battle.hit(guests[1].kart("h"), null, time);
    expect(guests[1].kart("h").hearts).toBe(3);
    // Out: on every side
    host.battle.hit(guestKart, ai, time);
    host.battle.hit(guestKart, ai, time);
    run(10);
    for (const s of sides) {
      const kart = s.kart(guests[0].id);
      expect(kart.hearts, s.id).toBe(0);
      expect(kart.outAt, s.id).toBeGreaterThanOrEqual(0);
      expect(s.battle.active.includes(kart), s.id).toBe(false);
    }
    expect(ai.knockOutsGiven).toBe(1);
    // (one player out: the game goes on for the others)
    run(30);
    expect(host.battle.over).toBe(false);
    finish();
    sameResults();
    const outRow = host.battle.result!.standings.find(
      (row) => row.name === guestKart.name
    );
    expect(outRow?.facts?.outAt).toBeGreaterThanOrEqual(0);
    expect(guests[0].battle.result!.battle?.knockedOut).toBe(true);
    expect(guests[1].battle.result!.battle?.knockedOut).toBe(false);
  });

  it("Bataille: every player out, it is over for all (the AIs left)", async () => {
    const { host, guests } = await party("battle", 1, 60_000);
    start();
    for (const kart of [host.battle.player, host.kart(guests[0].id)]) {
      host.battle.knockOut(kart, time);
    }
    run(5);
    expect(host.battle.over).toBe(true);
    finish();
    sameResults();
  });

  it("Survie: the host's meteors fall on every side, its knock-outs, the survivors' scores", async () => {
    const { host, guests } = await party("survival", 2, 15_000);
    start();
    run(60 * 4);
    // (the meteors' meshes on each side: the host's, told)
    const meteors = (s: Side) =>
      (s.battle.game as unknown as { meteors: { launch: number }[] }).meteors
        .length;
    expect(meteors(host)).toBeGreaterThan(0);
    for (const guest of guests) {
      expect(Math.abs(meteors(guest) - meteors(host))).toBeLessThanOrEqual(2);
    }
    // (the safe zone's red dome, shrinking: the same on every side)
    const domeOf = (s: Side) => {
      const game = s.battle.game as unknown as {
        render(now: number): void;
        dome: { radius: number };
      };
      game.render(time);
      return game.dome.radius;
    };
    const radius = domeOf(host);
    expect(radius).toBeLessThan(host.battle.arena.arena.radius - 1);
    for (const guest of guests) {
      expect(domeOf(guest)).toBeCloseTo(radius, 0);
    }
    // A guest crushed (the host's word): out on every side
    host.battle.knockOut(host.kart(guests[1].id), time);
    run(10);
    expect(guests[1].battle.player.outAt).toBeGreaterThanOrEqual(0);
    expect(
      Math.abs(
        guests[0].kart(guests[1].id).outAt - host.kart(guests[1].id).outAt
      )
    ).toBeLessThan(1);
    finish();
    sameResults();
    expect(guests[1].battle.result!.battle?.title).toBe("Écrasé !");
  });

  it("Bombe: one holder for all, passed by the host, gone off: the same scores", async () => {
    const { host, guests } = await party("bomb");
    start();
    run(30);
    const holderOf = (s: Side) =>
      (s.battle.hud(time).battle?.game as BombHud).holder?.name;
    const first = holderOf(host);
    expect(first).toBeTruthy();
    for (const guest of guests) {
      expect(holderOf(guest)).toBe(first);
    }
    // The bomb on a guest's kart: its HUD says so, its fuse as the host's
    const bomb = host.battle.game as unknown as {
      holder: Racer | null;
      holdStart: number;
      passAt: number;
    };
    bomb.holder = host.kart(guests[0].id);
    bomb.holdStart = time;
    bomb.passAt = time;
    run(10);
    const mine = guests[0].battle.hud(time).battle?.game as BombHud;
    expect(mine.holder?.isPlayer).toBe(true);
    expect(
      Math.abs(
        mine.fuseLeft - (host.battle.hud(time).battle?.game as BombHud).fuseLeft
      )
    ).toBeLessThan(300);
    expect(guests[0].sounds).toContain("bad");
    // It goes off on it: out, and over
    finish();
    sameResults();
    for (const s of sides) {
      const exploded = s.battle.result!.standings.at(-1);
      expect(exploded?.facts?.exploded, s.id).toBe(true);
      expect(exploded?.name).toBe("Invité1");
    }
    expect(guests[0].battle.result!.battle?.title).toBe("Boum !");
  });

  it("Épidémie: the same contaminated on every side, a guest contaminated by the host's word", async () => {
    const { host, guests } = await party("virus", 2, 20_000);
    start();
    run(20);
    const infected = (s: Side) =>
      [
        ...(
          s.battle.game as unknown as { infected: Map<Racer, number> }
        ).infected.keys(),
      ]
        .map((racer) => s.online.ids.get(racer))
        .sort();
    expect(infected(host)).toHaveLength(1);
    for (const guest of guests) {
      expect(infected(guest)).toEqual(infected(host));
    }
    // A contaminated AI against the guest's kart on the host's side: contaminated
    const virus = host.battle.game as unknown as {
      contact(a: Racer, b: Racer, now: number): void;
    };
    const zero = host.battle.racers.find((racer) =>
      infected(host).includes(host.online.ids.get(racer) ?? "")
    ) as Racer;
    virus.contact(zero, host.kart(guests[1].id), time);
    run(10);
    for (const guest of guests) {
      expect(infected(guest)).toEqual(infected(host));
    }
    expect(guests[1].battle.hud(time).battle?.game).toMatchObject({
      infected: true,
    });
    expect(guests[1].sounds).toContain("bad");
    // (a guest's own contacts change nothing: the host decides)
    const guestVirus = guests[0].battle.game as unknown as {
      contact(a: Racer, b: Racer, now: number): void;
    };
    guestVirus.contact(
      guests[0].kart(guests[1].id),
      guests[0].battle.player,
      time
    );
    expect(infected(guests[0])).toEqual(infected(host));
    finish();
    sameResults();
  });

  it("Zone: the host's zone on every side; a guest driving into it scores", async () => {
    const { host, guests } = await party("zone", 2, 60_000);
    start();
    run(5);
    const zoneOf = (s: Side) =>
      (s.battle.game as unknown as { zone: { x: number; y: number } | null })
        .zone;
    const zone = zoneOf(host);
    expect(zone).not.toBeNull();
    for (const guest of guests) {
      expect(zoneOf(guest)).toEqual({
        x: Math.round(zone!.x),
        y: Math.round(zone!.y),
      });
    }
    // The AIs far away (the host's), the guest's kart put in the zone on its own side
    // A fresh zone, free (the first one may lie on a start: taken at once)
    const mode = host.battle.game as unknown as {
      zone: { x: number; y: number };
      takenAt: number;
      takenBy: Racer | null;
      points: Map<Racer, number>;
    };
    mode.zone = { x: RING_CENTRE, y: RING_CENTRE - 150 };
    mode.takenAt = -1;
    mode.takenBy = null;
    mode.points.clear();
    zone!.x = RING_CENTRE;
    zone!.y = RING_CENTRE - 150;
    // (the others across the arena from it: the host's AIs and karts, the other guest)
    const away = () => {
      for (const racer of host.battle.racers.filter((r) => r.ai)) {
        place(racer, 2 * RING_CENTRE - zone!.x, 2 * RING_CENTRE - zone!.y);
      }
      place(
        host.battle.player,
        2 * RING_CENTRE - zone!.x,
        2 * RING_CENTRE - zone!.y
      );
      place(
        guests[1].battle.player,
        2 * RING_CENTRE - zone!.x,
        2 * RING_CENTRE - zone!.y
      );
    };
    away();
    const guest = guests[0];
    place(guest.battle.player, zone!.x, zone!.y);
    const taken = () =>
      (host.battle.game as unknown as { takenAt: number }).takenAt >= 0;
    for (let i = 0; i < 60 && !taken(); i++) {
      guest.battle.player.speed = 0;
      away();
      step();
    }
    expect(taken()).toBe(true);
    run(10);
    const points = (s: Side) =>
      (s.battle.hud(time).battle?.game as ZoneHud).scores.find(
        (row) => row.name === "Invité1"
      )?.points;
    expect(points(host)).toBe(1);
    expect(points(guest)).toBe(1);
    expect(points(guests[1])).toBe(1);
    expect(
      (guest.battle.hud(time).battle?.game as ZoneHud).takenBy?.isPlayer
    ).toBe(true);
    expect(guest.sounds).toContain("good");
    // Five points: over for all
    const zoneMode = host.battle.game as unknown as {
      points: Map<Racer, number>;
    };
    zoneMode.points.set(host.kart(guest.id), 5);
    finish();
    sameResults();
    expect(guest.battle.result!.battle?.title).toBe("Roi de la zone !");
    expect(guests[1].battle.result!.battle?.title).toBe("Zone perdue");
  });

  it("Drapeau: the players spread over both teams, the AIs filling 4 against 4, the flags and the scores the host's", async () => {
    const { setup, host, guests } = await party("flag", 2, 60_000);
    start();
    const teamOf = (s: Side, id: string) =>
      s.battle.game?.teamColor?.(s.kart(id));
    // The grid's order: the host blue, the first guest red, the second blue...
    const expected = setup.grid.map((_, i) => TEAM_COLORS[i % 2]);
    for (const s of sides) {
      expect(
        setup.grid.map((slot) => teamOf(s, slot.id)),
        s.id
      ).toEqual(expected);
    }
    expect(teamOf(guests[0], guests[0].id)).toBe(TEAM_COLORS[1]);
    const blues = setup.grid.filter((_, i) => i % 2 === 0);
    expect(blues).toHaveLength(4);
    expect(blues.filter((slot) => !slot.ai).map((slot) => slot.id)).toEqual([
      "h",
      guests[1].id,
    ]);
    // The red guest's HUD: its own team's score first
    const flag = host.battle.game as unknown as {
      flags: { carrier: Racer | null; x: number; y: number }[];
      scores: number[];
    };
    flag.scores[1] = 2;
    flag.flags[0].carrier = host.kart(guests[0].id);
    run(10);
    expect(guests[0].battle.hud(time).battle?.game).toMatchObject({
      scores: [2, 0],
      carrying: true,
    });
    expect(guests[1].battle.hud(time).battle?.game).toMatchObject({
      scores: [0, 2],
      stolen: true,
    });
    expect(guests[1].battle.game?.carries?.(guests[1].kart(guests[0].id))).toBe(
      true
    );
    // Each team holding the other's flag: neither can score, every HUD says so
    flag.flags[1].carrier = host.battle.player;
    run(10);
    expect(guests[0].battle.hud(time).battle?.game).toMatchObject({
      carrying: true,
      stolen: true,
      blocked: true,
    });
    expect(guests[1].battle.hud(time).battle?.game).toMatchObject({
      carrying: false,
      blocked: false,
    });
    expect(host.battle.hud(time).battle?.game).toMatchObject({
      blocked: true,
    });
    flag.flags[1].carrier = null;
    // A capture by the reds: their third, over
    flag.flags[0].carrier = null;
    flag.scores[1] = 3;
    run(10);
    expect(guests[0].sounds).toContain("good");
    finish();
    sameResults();
    expect(host.battle.result!.battle?.teams).toEqual([0, 3]);
    expect(guests[0].battle.result!.battle?.title).toBe(
      "Victoire des Rouges !"
    );
    expect(guests[1].battle.result!.battle?.title).toBe("Les Rouges gagnent");
  });

  it("Peinture: the teams in the grid's order, the host's floor on every side, a band now and then making it whole", async () => {
    const { setup, host, guests } = await party("paint", 2, 12_000);
    start();
    run(60 * 4);
    const gridOf = (s: Side) => (s.battle.game as PaintMode).grid;
    const hostGrid = gridOf(host);
    /** Until the host's last cells changed are told, the guests reading them at once */
    const caughtUp = () => {
      for (let i = 0; i < 20; i++) {
        step();
        if (guests[0].inbox.some((m) => m.t === "paint" && m.r === undefined)) {
          break;
        }
      }
      for (const guest of guests) {
        for (const message of guest.inbox.splice(0)) {
          guest.arena.receive(message, time);
        }
      }
    };
    caughtUp();
    expect(hostGrid.painted).toBeGreaterThan(50);
    for (const guest of guests) {
      const grid = gridOf(guest);
      expect([...grid.owner]).toEqual([...hostGrid.owner]);
      expect([...grid.painter]).toEqual([...hostGrid.painter]);
      expect([...grid.teamCells]).toEqual([...hostGrid.teamCells]);
      expect([...grid.held]).toEqual([...hostGrid.held]);
    }
    // (the guests painted nothing of their own: the cells changed came in bits)
    const paints = guests[0].heard.filter((m) => m.t === "paint");
    expect(paints.length).toBeGreaterThan(10);
    expect(Math.max(...paints.map((m) => m.c.length))).toBeLessThan(8192);
    // Teams: the red guest's HUD its own share first
    const hud = (s: Side) => s.battle.hud(time).battle?.game as PaintHud;
    const shares = hostGrid.shares();
    expect(hud(host).shares).toEqual(shares);
    expect(hud(guests[0]).shares).toEqual([shares[1], shares[0]]);
    expect(guests[0].battle.game?.teamColor?.(guests[0].battle.player)).toBe(
      TEAM_COLORS[1]
    );
    expect(setup.grid[1].id).toBe(guests[0].id);
    // A guest's floor gone wrong (messages lost): the bands mend it in a few seconds
    const broken = gridOf(guests[1]);
    for (let i = 0; i < broken.owner.length; i += 7) {
      broken.put(i, 0);
    }
    run(60 * 9);
    caughtUp();
    expect([...gridOf(guests[1]).owner]).toEqual([...gridOf(host).owner]);
    finish();
    sameResults();
    // (the paint laid, the host's count, in every side's scores)
    const laid = host.battle.result!.standings.map((row) => row.facts?.painted);
    for (const guest of guests) {
      expect(
        guest.battle.result!.standings.map((row) => row.facts?.painted)
      ).toEqual(laid);
    }
  });

  it("Destruction: the host's hits, a spin and a wreck on a guest's own kart, a round's start on every side, the same scores", async () => {
    const { host, guests } = await party("destruction", 2, 0);
    start();
    const guest = guests[0];
    const hud = (s: Side) =>
      s.battle.hud(time).battle?.game as unknown as DestructionHud;
    const cars = (s: Side) =>
      (
        s.battle.game as unknown as {
          cars: {
            racer: Racer;
            start: { x: number; y: number };
            wear: { heat: number; front: number };
          }[];
        }
      ).cars;
    const carOf = (s: Side, id: string) =>
      cars(s).find((car) => car.racer === s.kart(id))!;
    expect(cars(host)).toHaveLength(8);
    // The guest's kart sent spinning by the host: it turns on its own side
    const mode = host.battle.game as unknown as {
      strike(...args: unknown[]): void;
    };
    const ai = host.battle.racers.find((racer) => racer.ai) as Racer;
    const theirs = carOf(host, guest.id);
    const by = cars(host).find((car) => car.racer === ai);
    const { rotation } = guest.battle.player;
    mode.strike(
      theirs,
      by,
      { zone: "left", wear: 0.3, yaw: 14, share: 0 },
      1,
      true,
      time
    );
    run(3);
    expect(Math.abs(guest.battle.player.rotation - rotation)).toBeGreaterThan(
      10
    );
    run(60);
    expect(hud(guest).wear.left).toBeGreaterThanOrEqual(0.3);
    // ... seen turned by the others too
    expect(
      Math.cos(
        ((guests[1].kart(guest.id).rotation - guest.battle.player.rotation) *
          Math.PI) /
          180
      )
    ).toBeGreaterThan(0.9);
    // Everyone wrecked but one AI: the round over, the wrecks still there
    for (const car of cars(host)) {
      if (car.racer !== ai) {
        car.wear.heat = 1;
      }
    }
    run(10);
    for (const s of sides) {
      expect(hud(s), s.id).toMatchObject({
        wrecked: true,
        phase: "end",
        left: 1,
        skip: false,
      });
      expect(s.battle.active).toHaveLength(8);
    }
    place(guest.battle.player, RING_CENTRE, RING_CENTRE - 150);
    run(Math.ceil(5000 / STEP));
    // The next round: every kart at its start, on every side, as new
    for (const s of sides) {
      expect(hud(s), s.id).toMatchObject({ round: 2, phase: "ready", left: 8 });
      for (const car of cars(s)) {
        expect(
          Math.hypot(car.racer.x - car.start.x, car.racer.y - car.start.y),
          `${s.id} ${car.racer.name}`
        ).toBeLessThan(2);
      }
    }
    // To the end: the guests' phones never decide it, the same scores for all
    for (let round = 2; round <= 3; round++) {
      run(60 * 20, () => sides.every((s) => hud(s).phase === "fight"));
      for (const car of cars(host)) {
        if (car.racer !== ai) {
          car.wear.heat = 1;
        }
      }
      run(60 * 20, () => sides.every((s) => hud(s).phase === "end"));
    }
    finish();
    sameResults();
    const winner = host.battle.result!.standings.find(
      (row) => row.name === ai.name
    );
    for (const s of sides) {
      expect(
        s.battle.result!.standings.find((row) => row.name === ai.name)?.facts
      ).toEqual(winner?.facts);
    }
    expect(winner?.facts?.rounds).toBe(3);
  });

  it("Destruction: a guest gone in the middle: its kart the host's AI's, no round without end", async () => {
    // (a clock old enough to be put back 75 s, below)
    time = 100_000;
    const { host, guests } = await party("destruction", 1, 0);
    start();
    (guests[0].session as GuestSession).setPresence("island");
    network.flush();
    run(30);
    const kart = host.kart(guests[0].id);
    expect(kart.ai).not.toBeNull();
    const round = () =>
      (host.battle.hud(time).battle?.game as unknown as DestructionHud).round;
    // (75 s later: the zone closed, every engine left heats up)
    (host.battle.game as unknown as { since: number }).since -= 75_000;
    run(60 * 32, () => round() === 2);
    expect(round()).toBe(2);
    expect(host.battle.racers).toContain(kart);
  });

  it("a guest lost: the host's AI drives its kart, the game goes on, the others see it move", async () => {
    const { host, guests } = await party("zone", 2, 60_000);
    start();
    run(30);
    const lost = guests[1];
    const kart = host.kart(lost.id);
    expect(host.battle.remotes.has(kart)).toBe(true);
    (lost.session as unknown as { endpoint: MemoryEndpoint }).endpoint.cutAll();
    const cut = new Set([lost.id]);
    run(Math.ceil((LOST_AFTER + 1500) / STEP), () => kart.ai !== null, cut);
    run(20, undefined, cut);
    expect(kart.ai).not.toBeNull();
    expect(host.battle.remotes.has(kart)).toBe(false);
    expect(host.battle.active).toContain(kart);
    // (its kart driven by the host's AI: its states told to the other guest)
    const before = { x: kart.x, y: kart.y };
    run(60 * 2, undefined, cut);
    expect(Math.hypot(kart.x - before.x, kart.y - before.y)).toBeGreaterThan(5);
    const seen = guests[0].kart(lost.id);
    expect(Math.hypot(seen.x - kart.x, seen.y - kart.y)).toBeLessThan(25);
    expect(host.battle.over).toBe(false);
    // The game ends as ever, the same scores for those still there
    const remaining = sides.filter((s) => s !== lost);
    sides.splice(sides.indexOf(lost), 1);
    const zone = host.battle.game as unknown as { points: Map<Racer, number> };
    zone.points.set(kart, 5);
    finish();
    for (const s of remaining) {
      expect(s.battle.result).not.toBeNull();
    }
    sameResults();
    sides.push(lost);
  });

  it("a guest gone back to the island: its kart left to the host's AI (an arena's game)", async () => {
    const { host, guests } = await party("zone", 1, 60_000);
    // (not taken before the start: it may not be there yet)
    (guests[0].session as GuestSession).setPresence("island");
    network.flush();
    run(30);
    const kart = host.kart(guests[0].id);
    expect(kart.ai).toBeNull();
    start();
    run(20);
    expect(kart.ai).not.toBeNull();
    run(20);
    expect(kart.ai).not.toBeNull();
    expect(host.battle.racers).toContain(kart);
    // Back in the game: given back to its player
    (guests[0].session as GuestSession).setPresence("race");
    network.flush();
    run(20);
    expect(kart.ai).toBeNull();
    expect(host.battle.remotes.has(kart)).toBe(true);
  });

  it("encodes the Peinture's bands and cells within the protocol's limits", async () => {
    const { host } = await party("paint", 1, 12_000);
    start();
    run(60 * 2);
    const grid = (host.battle.game as PaintMode).grid;
    const band = encodeBand(grid, 0);
    expect(band).toHaveLength(8 * grid.size);
    const message = decode(encode({ t: "paint", r: 0, c: band }));
    expect(message).toEqual({ t: "paint", r: 0, c: band });
    // (a whole floor: in bands of 1 KB)
    const full = host.arena.fullPaint();
    expect(full).toHaveLength(grid.size / 8);
    for (const part of full) {
      expect(encode(part).length).toBeLessThan(8192);
    }
    // (a band of another grid applied: the same cells)
    const copy = new PaintMode(
      islandArenaHost(host.battle, {
        scene: new Scene(),
        heightAt: () => 0,
        open: (x, y) =>
          !host.battle.outside(x, y) && RING_GROUND.ground(x, y) > 0,
        sound: () => undefined,
        boost: () => undefined,
      })
    );
    for (const part of full) {
      expect(
        applyPaint(copy.grid, part as Extract<ArenaMessage, { t: "paint" }>)
      ).toBe(true);
    }
    expect([...copy.grid.owner]).toEqual([...grid.owner]);
    copy.dispose();
    expect(BATTLE_END_DELAY).toBeGreaterThan(0);
  });
});
