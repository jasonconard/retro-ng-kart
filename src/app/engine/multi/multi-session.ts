import { peerIdOf, randomCode } from "./multi-code";
import {
  CONNECT_TIMEOUT,
  FROZEN_GAP,
  HOST_SILENT,
  LOST_AFTER,
  MAX_PLAYERS,
  PING_EVERY,
  RECONNECT_EVERY,
  RECONNECT_TRY,
  RECONNECT_WINDOW,
  RETURN_WINDOW,
  WORLD_EVERY,
} from "./multi-config";
import { EMOTE_COOLDOWN_HOST } from "./emotes";
import { HostClock } from "./multi-race";
import {
  IsleMessage,
  KartLook,
  KartState,
  LeaveReason,
  MultiMessage,
  PROTOCOL,
  PlayerInfo,
  Presence,
  RaceMessage,
  RaceProgress,
  RejectReason,
  WorldSync,
  decode,
  encode,
  inGame,
} from "./multi-protocol";
import {
  MultiEndpoint,
  MultiLink,
  MultiTransport,
  TransportError,
} from "./multi-transport";

/**
 * A party's logic, without the screens nor the island: the host (HostSession) keeps
 * the list of players (their colours), welcomes or refuses the guests, relays every
 * kart's state and emote to the others, gives its clock and weather, pings its
 * guests, keeps a lost guest's place a while for its return; a guest (GuestSession)
 * says hello, follows the list, sends its kart and answers the pings, and when its
 * host goes silent tries to reach it again (the same code) before giving up. Both
 * are driven by `tick()` (the timers: pings, lost players, the tries) and tested on
 * a fake network (testing/memory-transport.ts).
 */

/** The host's id among the players */
export const HOST_ID = "h";
/** A code's host id already taken: another code drawn, this many times */
const CODE_TRIES = 5;
/** Closing: the last messages given this long to go before the link is cut (ms) */
const CLOSE_GRACE = 400;

/** This player as the others see it */
export interface LocalPlayer {
  name: string;
  look: KartLook;
  /** The game's version (package.json) */
  version: string;
  /** A guest's key (drawn once per party): its place found again when it comes back */
  key?: string;
}

/** Something to tell the player in a short message */
export type MultiNotice =
  | { kind: "joined"; name: string }
  | { kind: "back"; name: string }
  | { kind: "left"; name: string; reason: LeaveReason };

/** Why a party ended for this player */
export type SessionEnd =
  "closed" | "left" | "host-closed" | "host-lost" | "kicked" | "network";

/** Why joining failed */
export type JoinFailure =
  | "unavailable"
  | "full"
  | "version"
  | "network"
  | "failed"
  | "closed"
  | "kicked";

export class JoinError extends Error {
  constructor(
    readonly reason: JoinFailure,
    /** The host's version and name, when it answered */
    readonly hostVersion = "",
    readonly hostName = ""
  ) {
    super(reason);
  }
}

/** What a party tells the game */
export interface SessionListener {
  /** The players changed (arrived, left, their presence, their look, their ping) */
  players(players: readonly RemotePlayer[]): void;
  /** A kart's state (in a race: its progress too) */
  kart(id: string, state: KartState, race?: RaceProgress): void;
  /** A race's message (from: the sender's id: the host's, or a guest's) */
  race?(from: string, message: RaceMessage): void;
  /** A player's emote (another one's: never this player's own) */
  emote?(id: string, emote: string): void;
  /** The host's clock and weather (a guest) */
  world?(world: WorldSync): void;
  /** A guest welcomed, or back on a new link: what it misses to send again (the host) */
  welcomed?(id: string): void;
  /** A piece of one of the host's islands (a guest) */
  isle?(message: IsleMessage): void;
  notice(notice: MultiNotice): void;
  /** The host lost: tried again until `until` (session's clock, ms); null: back */
  reconnecting?(until: number | null): void;
  ended(end: SessionEnd): void;
}

/** A player of the party as this one knows it */
export interface RemotePlayer extends PlayerInfo {
  /** The round trip to the host (ms, the host's view; null: not measured yet) */
  ping: number | null;
  /** This player itself */
  me: boolean;
  /** Not heard of a while (the host, while a guest tries to reach it again) */
  offline?: boolean;
}

export interface SessionOptions {
  /** Runs something later (the last messages before a link is cut) */
  schedule?: (run: () => void, ms: number) => void;
  /** The host's clock and weather, now (the host) */
  world?: () => WorldSync;
  /** The time (ms): performance.now by default */
  now?: () => number;
}

/** A guest's tries given up after a while: a timer, and how to cancel it */
export type Timeout = (run: () => void, ms: number) => () => void;

const defaultSchedule = (run: () => void, ms: number) => {
  setTimeout(run, ms);
};

const defaultTimeout: Timeout = (run, ms) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

/** A player's public part (as sent) */
function infoOf(player: PlayerInfo): PlayerInfo {
  const { id, name, look, host, presence, color } = player;
  return { id, name, look, host, presence, color };
}

/** A guest as the host sees it */
interface Guest {
  info: PlayerInfo;
  link: MultiLink;
  key: string;
  heard: number;
  ping: number | null;
  /** Its last emote (the host's anti-spam) */
  emoteAt: number;
}

/** A lost guest's place, kept for its return */
interface Kept {
  info: PlayerInfo;
  key: string;
  until: number;
}

type Hello = Extract<MultiMessage, { t: "hello" }>;
type Welcome = Extract<MultiMessage, { t: "welcome" }>;

export class HostSession {
  private readonly guests = new Map<string, Guest>();
  /** The lost guests' places (their id), until they come back or RETURN_WINDOW */
  private readonly kept = new Map<string, Kept>();
  /** The keys of the guests sent away: refused if they try again */
  private readonly kicked = new Set<string>();
  private readonly me: PlayerInfo;
  private next = 1;
  private pingAt = 0;
  private worldAt = 0;
  private tickAt: number;
  private ended = false;
  private readonly schedule: (run: () => void, ms: number) => void;
  private readonly clock: () => number;

  private constructor(
    private readonly endpoint: MultiEndpoint,
    readonly code: string,
    private readonly local: LocalPlayer,
    private readonly listener: SessionListener,
    private readonly options: SessionOptions
  ) {
    this.schedule = options.schedule ?? defaultSchedule;
    this.clock = options.now ?? (() => performance.now());
    this.tickAt = this.clock();
    this.me = {
      id: HOST_ID,
      name: local.name,
      look: local.look,
      host: true,
      presence: "island",
      color: 0,
    };
    endpoint.onLink((link) => this.welcome(link));
    endpoint.onError((error) => {
      // (the server lost: the guests there stay; a new one can't come meanwhile)
      if (error === "taken") {
        this.end("network");
      }
    });
  }

  /**
   * A party opened on the network: its code drawn (another one when its id is
   * taken), the host's endpoint open
   */
  static async create(
    transport: MultiTransport,
    local: LocalPlayer,
    listener: SessionListener,
    options: SessionOptions = {},
    draw: () => string = randomCode
  ): Promise<HostSession> {
    for (let attempt = 0; ; attempt++) {
      const code = draw();
      try {
        const endpoint = await transport.open(peerIdOf(code));
        const session = new HostSession(
          endpoint,
          code,
          local,
          listener,
          options
        );
        session.changed();
        return session;
      } catch (error) {
        if (
          !(error instanceof TransportError) ||
          error.kind !== "taken" ||
          attempt >= CODE_TRIES - 1
        ) {
          throw error;
        }
      }
    }
  }

  get count(): number {
    return this.guests.size + 1;
  }

  /** Everybody, the host first */
  players(): RemotePlayer[] {
    return [
      { ...this.me, ping: null, me: true },
      ...[...this.guests.values()].map((guest) => ({
        ...guest.info,
        ping: guest.ping,
        me: false,
      })),
    ];
  }

  /** The host's kart: to every guest (in a race: its progress too) */
  sendKart(state: KartState, race?: RaceProgress) {
    this.broadcast(
      race
        ? { t: "kart", id: HOST_ID, s: state, r: race }
        : { t: "kart", id: HOST_ID, s: state }
    );
  }

  /** A race's message: to these guests (all of them by default) */
  sendRace(message: RaceMessage, to?: readonly string[]) {
    const text = encode(message);
    for (const [id, guest] of this.guests) {
      if (!to || to.includes(id)) {
        guest.link.send(text);
      }
    }
  }

  /** Pieces of the host's islands, to this guest */
  sendIsles(messages: readonly IsleMessage[], to: string) {
    const guest = this.guests.get(to);
    if (guest) {
      for (const message of messages) {
        this.send(guest.link, message);
      }
    }
  }

  /** A guest's round trip (ms; null: not measured yet, or no such guest) */
  pingOf(id: string): number | null {
    return this.guests.get(id)?.ping ?? null;
  }

  /** The host's emote: to every guest */
  sendEmote(emote: string) {
    this.broadcast({ t: "emote", id: HOST_ID, e: emote });
  }

  setPresence(presence: Presence) {
    if (this.me.presence === presence) {
      return;
    }
    this.me.presence = presence;
    this.broadcast({ t: "presence", id: HOST_ID, presence });
    this.changed();
  }

  setLook(look: KartLook) {
    this.me.look = look;
    this.broadcast({ t: "look", id: HOST_ID, look });
    this.changed();
  }

  /** The clock or the weather changed: told at once */
  sendWorld() {
    const world = this.options.world?.();
    if (world) {
      this.worldAt = this.clock();
      this.broadcast({ t: "world", world });
    }
  }

  /** A guest sent away (refused if it tries again) */
  kick(id: string) {
    const guest = this.guests.get(id);
    if (!guest) {
      return;
    }
    this.kicked.add(guest.key);
    this.send(guest.link, { t: "leave", id, reason: "kicked" });
    this.drop(id, "kicked");
    const link = guest.link;
    this.schedule(() => link.close(), CLOSE_GRACE);
  }

  /** The party closed: every guest told, the endpoint gone */
  close() {
    if (this.ended) {
      return;
    }
    this.broadcast({ t: "close" });
    this.end("closed");
  }

  /** The app shown again: the server found again, everyone given its chance */
  wake() {
    this.endpoint.wake?.();
    this.tick();
  }

  /** The timers: pings, the world, the guests lost, their places kept */
  tick() {
    const now = this.clock();
    const frozen = now - this.tickAt > FROZEN_GAP;
    this.tickAt = now;
    if (this.ended) {
      return;
    }
    for (const [id, guest] of this.guests) {
      // (the timers stopped a while — the app hidden —: nobody lost for that)
      if (frozen) {
        guest.heard = now;
      } else if (now - guest.heard > LOST_AFTER) {
        this.drop(id, "lost");
        guest.link.close();
      }
    }
    for (const [id, kept] of this.kept) {
      if (now > kept.until) {
        this.kept.delete(id);
      }
    }
    if (now - this.pingAt >= PING_EVERY) {
      this.pingAt = now;
      this.broadcast({ t: "ping", at: now });
    }
    if (now - this.worldAt >= WORLD_EVERY) {
      this.sendWorld();
    }
  }

  private end(end: SessionEnd) {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.guests.clear();
    this.kept.clear();
    const endpoint = this.endpoint;
    this.schedule(() => endpoint.destroy(), CLOSE_GRACE);
    this.listener.ended(end);
  }

  /** A link coming in: its hello awaited, then welcomed or refused */
  private welcome(link: MultiLink) {
    let id: string | null = null;
    link.listen({
      message: (text) => {
        const message = decode(text);
        if (!message || this.ended) {
          return;
        }
        if (id === null) {
          if (message.t === "hello") {
            id = this.hello(link, message);
          }
          return;
        }
        this.receive(id, link, message);
      },
      close: () => {
        // (a guest back on a new link: the old one's end is nothing)
        if (id !== null && this.guests.get(id)?.link === link) {
          this.drop(id, "lost");
        }
      },
    });
  }

  private refuse(link: MultiLink, reason: RejectReason): null {
    this.send(link, {
      t: "reject",
      reason,
      version: this.local.version,
      host: this.me.name,
    });
    this.schedule(() => link.close(), CLOSE_GRACE);
    return null;
  }

  /** A guest's hello: its id (a new one, or its own back), or null when refused */
  private hello(link: MultiLink, hello: Hello): string | null {
    if (hello.protocol !== PROTOCOL || hello.version !== this.local.version) {
      return this.refuse(link, "version");
    }
    if (this.kicked.has(hello.key)) {
      return this.refuse(link, "kicked");
    }
    const now = this.clock();
    // Back before the host saw it lost: the same player, on a new link
    const live = hello.rejoin ? this.guests.get(hello.rejoin) : undefined;
    if (live && live.key === hello.key) {
      const old = live.link;
      live.link = link;
      live.heard = now;
      live.info = { ...live.info, name: hello.name, look: hello.look };
      old.close();
      this.sendWelcome(link, live.info.id);
      this.broadcast(
        { t: "look", id: live.info.id, look: hello.look },
        live.info.id
      );
      this.changed();
      return live.info.id;
    }
    // Back after: its place kept (its key, else its pseudo: the page reloaded)
    const kept = this.keptFor(hello, now);
    if (!kept && this.count + this.kept.size >= MAX_PLAYERS) {
      return this.refuse(link, "full");
    }
    const id = kept?.info.id ?? `p${this.next++}`;
    if (kept) {
      this.kept.delete(id);
    }
    const info: PlayerInfo = {
      id,
      name: hello.name,
      look: hello.look,
      host: false,
      // (back in the middle of a race: still in it until it says otherwise)
      presence:
        kept && inGame(kept.info.presence) ? kept.info.presence : "island",
      color: kept?.info.color ?? this.freeColor(),
    };
    this.broadcast(
      kept
        ? { t: "join", player: info, back: true }
        : { t: "join", player: info }
    );
    this.guests.set(id, {
      info,
      link,
      key: hello.key,
      heard: now,
      ping: null,
      emoteAt: -Infinity,
    });
    this.sendWelcome(link, id);
    this.listener.notice({ kind: kept ? "back" : "joined", name: info.name });
    this.changed();
    return id;
  }

  /** A lost guest's place for this hello (its key, else its pseudo), if still kept */
  private keptFor(hello: Hello, now: number): Kept | null {
    const places = [...this.kept.values()].filter((k) => k.until >= now);
    const name = hello.name.toLocaleLowerCase();
    return (
      places.find((k) => k.key === hello.key) ??
      places.find((k) => k.info.name.toLocaleLowerCase() === name) ??
      null
    );
  }

  /** The first colour nobody has (nor a lost guest whose place is kept) */
  private freeColor(): number {
    const taken = new Set([
      this.me.color,
      ...[...this.guests.values()].map((g) => g.info.color),
      ...[...this.kept.values()].map((k) => k.info.color),
    ]);
    for (let color = 0; color < MAX_PLAYERS; color++) {
      if (!taken.has(color)) {
        return color;
      }
    }
    return 0;
  }

  private sendWelcome(link: MultiLink, id: string) {
    this.send(link, {
      t: "welcome",
      you: id,
      players: this.players().map(infoOf),
      world: this.options.world?.() ?? { hours: 0, weather: null },
    });
    this.listener.welcomed?.(id);
  }

  private receive(id: string, link: MultiLink, message: MultiMessage) {
    const guest = this.guests.get(id);
    // (its old link, replaced: nothing more from it)
    if (!guest || guest.link !== link) {
      return;
    }
    const now = this.clock();
    guest.heard = now;
    switch (message.t) {
      case "kart": {
        // (its own id, whatever it says)
        this.listener.kart(id, message.s, message.r);
        this.broadcast(
          message.r
            ? { t: "kart", id, s: message.s, r: message.r }
            : { t: "kart", id, s: message.s },
          id
        );
        break;
      }
      case "answer":
      case "propose":
      case "ready":
      case "cup-do":
      case "use":
      case "hold": {
        this.listener.race?.(id, message);
        break;
      }
      case "emote": {
        if (now - guest.emoteAt < EMOTE_COOLDOWN_HOST) {
          break;
        }
        guest.emoteAt = now;
        this.listener.emote?.(id, message.e);
        this.broadcast({ t: "emote", id, e: message.e }, id);
        break;
      }
      case "presence": {
        guest.info.presence = message.presence;
        this.broadcast({ t: "presence", id, presence: message.presence }, id);
        this.changed();
        break;
      }
      case "look": {
        guest.info.look = message.look;
        this.broadcast({ t: "look", id, look: message.look }, id);
        this.changed();
        break;
      }
      case "pong": {
        guest.ping = Math.max(0, Math.round(now - message.at));
        this.changed();
        break;
      }
      case "time": {
        // (its clock read: ours given back at once)
        this.send(link, { t: "time", at: message.at, h: now });
        break;
      }
      case "bye": {
        this.drop(id, "left");
        const link = guest.link;
        this.schedule(() => link.close(), CLOSE_GRACE);
        break;
      }
      default: {
        break;
      }
    }
  }

  /** A guest gone: the others told; lost, its place kept a while */
  private drop(id: string, reason: LeaveReason) {
    const guest = this.guests.get(id);
    if (!guest) {
      return;
    }
    this.guests.delete(id);
    if (reason === "lost") {
      this.kept.set(id, {
        info: guest.info,
        key: guest.key,
        until: this.clock() + RETURN_WINDOW,
      });
    }
    this.broadcast({ t: "leave", id, reason });
    this.listener.notice({ kind: "left", name: guest.info.name, reason });
    this.changed();
  }

  private broadcast(message: MultiMessage, except?: string) {
    const text = encode(message);
    for (const [id, guest] of this.guests) {
      if (id !== except) {
        guest.link.send(text);
      }
    }
  }

  private send(link: MultiLink, message: MultiMessage) {
    link.send(encode(message));
  }

  private changed() {
    this.listener.players(this.players());
  }
}

/** Where a guest's joining is */
export type JoinStep = "server" | "host" | "welcome";

/**
 * A link's messages once the host welcomed: kept until the session takes them
 * (it is made just after)
 */
class Route {
  private pending: MultiMessage[] = [];
  private closed = false;
  private onMessage: ((message: MultiMessage) => void) | null = null;
  private onClose: (() => void) | null = null;

  message(message: MultiMessage) {
    if (this.onMessage) {
      this.onMessage(message);
    } else {
      this.pending.push(message);
    }
  }

  close() {
    if (this.onClose) {
      this.onClose();
    } else {
      this.closed = true;
    }
  }

  attach(onMessage: (message: MultiMessage) => void, onClose: () => void) {
    this.onMessage = onMessage;
    this.onClose = onClose;
    const pending = this.pending;
    this.pending = [];
    for (const message of pending) {
      onMessage(message);
    }
    if (this.closed) {
      onClose();
    }
  }

  detach() {
    this.onMessage = () => undefined;
    this.onClose = () => undefined;
    this.pending = [];
  }
}

interface Handshake {
  endpoint: MultiEndpoint;
  link: MultiLink;
  welcome: Welcome;
  route: Route;
}

/**
 * The way to a host: the server, the host's link, the hello, its welcome (or its
 * refusal: a JoinError)
 */
async function handshake(
  transport: MultiTransport,
  code: string,
  hello: Hello,
  step: (step: JoinStep) => void,
  timeout: Timeout,
  limit: number
): Promise<Handshake> {
  step("server");
  let endpoint: MultiEndpoint;
  try {
    endpoint = await transport.open(null);
  } catch {
    throw new JoinError("network");
  }
  step("host");
  const link = endpoint.connect(peerIdOf(code));
  const route = new Route();
  return new Promise((resolve, reject) => {
    let done = false;
    const fail = (error: JoinError) => {
      if (done) {
        return;
      }
      done = true;
      cancel();
      link.close();
      endpoint.destroy();
      reject(error);
    };
    const cancel = timeout(() => fail(new JoinError("failed")), limit);
    link.listen({
      open: () => {
        step("welcome");
        link.send(encode(hello));
      },
      message: (text) => {
        const message = decode(text);
        if (!message) {
          return;
        }
        if (done) {
          route.message(message);
          return;
        }
        if (message.t === "reject") {
          const reason: JoinFailure =
            message.reason === "full" ||
            message.reason === "version" ||
            message.reason === "kicked"
              ? message.reason
              : "closed";
          fail(new JoinError(reason, message.version, message.host));
        } else if (
          message.t === "welcome" &&
          message.players.some((player) => player.id === message.you)
        ) {
          done = true;
          cancel();
          resolve({ endpoint, link, welcome: message, route });
        }
      },
      close: (end) => {
        if (done) {
          route.close();
        } else {
          fail(new JoinError(end === "unavailable" ? "unavailable" : "failed"));
        }
      },
    });
  });
}

/** The host lost: tried again until `until`, the next try at `next` */
interface Reconnect {
  until: number;
  next: number;
  trying: boolean;
}

export class GuestSession {
  private readonly others = new Map<string, PlayerInfo>();
  /**
   * Everybody's ids in the host's order (the host first, then the guests by their
   * arrival, this player where it arrived): the same list on every screen
   */
  private order: string[] = [];
  private endpoint!: MultiEndpoint;
  private link!: MultiLink;
  private route: Route | null = null;
  private heard: number;
  private tickAt: number;
  private ended = false;
  private reconnect: Reconnect | null = null;
  private readonly schedule: (run: () => void, ms: number) => void;
  private readonly clock: () => number;
  /** The host's name (the messages: « Max a fermé la partie ») */
  hostName = "";
  /** The host's clock as read (the races' start together) */
  readonly hostClock = new HostClock();

  private constructor(
    private readonly transport: MultiTransport,
    readonly code: string,
    /** This player's id (given again when it comes back late) */
    public id: string,
    private me: PlayerInfo,
    private readonly key: string,
    private readonly version: string,
    private readonly listener: SessionListener,
    options: SessionOptions,
    private readonly timeout: Timeout
  ) {
    this.schedule = options.schedule ?? defaultSchedule;
    this.clock = options.now ?? (() => performance.now());
    this.heard = this.tickAt = this.clock();
  }

  /**
   * Joins the party of a code: the server, the host's link, its welcome (the
   * players, its clock and weather). Rejected with a JoinError.
   */
  static async join(
    transport: MultiTransport,
    code: string,
    local: LocalPlayer,
    listener: SessionListener,
    options: SessionOptions = {},
    step: (step: JoinStep) => void = () => undefined,
    timeout: Timeout = defaultTimeout
  ): Promise<{ session: GuestSession; world: WorldSync }> {
    const key = local.key || Math.random().toString(36).slice(2, 12) || "k";
    const done = await handshake(
      transport,
      code,
      {
        t: "hello",
        protocol: PROTOCOL,
        version: local.version,
        name: local.name,
        look: local.look,
        key,
      },
      step,
      timeout,
      CONNECT_TIMEOUT
    );
    const { welcome } = done;
    const me = welcome.players.find((player) => player.id === welcome.you);
    const session = new GuestSession(
      transport,
      code,
      welcome.you,
      { ...(me as PlayerInfo), name: local.name, look: local.look },
      key,
      local.version,
      listener,
      options,
      timeout
    );
    session.start(done);
    return { session, world: welcome.world };
  }

  /** The host lost, being tried again */
  get reconnecting(): boolean {
    return this.reconnect !== null;
  }

  players(): RemotePlayer[] {
    const list = [...this.others.values()].map((player) => ({
      ...player,
      ping: null,
      me: false,
    }));
    const me: RemotePlayer = { ...this.me, ping: null, me: true };
    // (the host's order: the host first, then the players by their arrival, this
    // one among them where it came; one not in it yet, after)
    const rank = (player: RemotePlayer) => {
      const index = this.order.indexOf(player.id);
      if (player.host) {
        return -1;
      }
      return index < 0 ? this.order.length : index;
    };
    return [...list, me]
      .map((player, i) => ({ player, i }))
      .sort((a, b) => rank(a.player) - rank(b.player) || a.i - b.i)
      .map(({ player }) => player);
  }

  sendKart(state: KartState, race?: RaceProgress) {
    this.send(
      race
        ? { t: "kart", id: this.id, s: state, r: race }
        : { t: "kart", id: this.id, s: state }
    );
  }

  /** A race's message to the host (an answer, a proposal, ready) */
  sendRace(message: RaceMessage) {
    this.send(message);
  }

  sendEmote(emote: string) {
    this.send({ t: "emote", id: this.id, e: emote });
  }

  setPresence(presence: Presence) {
    if (this.me.presence === presence) {
      return;
    }
    this.me = { ...this.me, presence };
    this.send({ t: "presence", id: this.id, presence });
    this.changed();
  }

  setLook(look: KartLook) {
    this.me = { ...this.me, look };
    this.send({ t: "look", id: this.id, look });
    this.changed();
  }

  /** Leaves the party (the host told) */
  leave() {
    if (this.ended) {
      return;
    }
    this.send({ t: "bye" });
    this.end("left");
  }

  /** The app shown again: its link gone, the host tried again at once */
  wake() {
    if (!this.ended && !this.reconnect && !this.link.open) {
      this.lost();
      return;
    }
    this.tick();
  }

  tick() {
    const now = this.clock();
    const frozen = now - this.tickAt > FROZEN_GAP;
    this.tickAt = now;
    if (this.ended) {
      return;
    }
    const reconnect = this.reconnect;
    if (reconnect) {
      if (now >= reconnect.until) {
        this.end("host-lost");
      } else if (!reconnect.trying && now >= reconnect.next) {
        this.retry();
      }
      return;
    }
    if (frozen) {
      // (the timers stopped — the app hidden —: the host given its chance, unless
      // its link is gone)
      this.heard = now;
      if (!this.link.open) {
        this.lost();
      }
    } else if (now - this.heard > HOST_SILENT) {
      this.lost();
    }
  }

  /** The host silent, or its link cut without a « close »: tried again a while */
  private lost() {
    if (this.ended || this.reconnect) {
      return;
    }
    const now = this.clock();
    this.reconnect = {
      until: now + RECONNECT_WINDOW,
      next: now,
      trying: false,
    };
    this.route?.detach();
    this.route = null;
    this.link.close();
    this.endpoint.destroy();
    this.listener.reconnecting?.(this.reconnect.until);
    this.retry();
  }

  /** A try to reach the host again (the same code, this player's key and id) */
  private retry() {
    const reconnect = this.reconnect;
    if (!reconnect || this.ended) {
      return;
    }
    reconnect.trying = true;
    handshake(
      this.transport,
      this.code,
      {
        t: "hello",
        protocol: PROTOCOL,
        version: this.version,
        name: this.me.name,
        look: this.me.look,
        key: this.key,
        rejoin: this.id,
      },
      () => undefined,
      this.timeout,
      RECONNECT_TRY
    ).then(
      (done) => {
        if (this.ended || this.reconnect !== reconnect) {
          done.link.close();
          done.endpoint.destroy();
          return;
        }
        this.reconnect = null;
        this.start(done);
        // (where it is, what it looks like: the host may have it wrong)
        this.send({ t: "presence", id: this.id, presence: this.me.presence });
        this.send({ t: "look", id: this.id, look: this.me.look });
        this.listener.world?.(done.welcome.world);
        this.listener.reconnecting?.(null);
      },
      (error: unknown) => {
        if (this.ended || this.reconnect !== reconnect) {
          return;
        }
        reconnect.trying = false;
        const reason = error instanceof JoinError ? error.reason : "failed";
        switch (reason) {
          case "kicked": {
            this.end("kicked");

            break;
          }
          case "version":
          case "full": {
            this.end("host-lost");

            break;
          }
          case "closed": {
            this.end("host-closed");

            break;
          }
          default: {
            reconnect.next = this.clock() + RECONNECT_EVERY;
          }
        }
      }
    );
  }

  /** On the host's link: its welcome's players taken, its messages followed */
  private start(done: Handshake) {
    this.endpoint = done.endpoint;
    this.link = done.link;
    this.route = done.route;
    this.heard = this.clock();
    const { welcome } = done;
    this.id = welcome.you;
    const me = welcome.players.find((player) => player.id === welcome.you);
    if (me) {
      this.me = { ...this.me, color: me.color, host: false };
    }
    this.others.clear();
    this.order = welcome.players.map((player) => player.id);
    for (const player of welcome.players) {
      if (player.id !== this.id) {
        this.others.set(player.id, player);
      }
      if (player.host) {
        this.hostName = player.name;
      }
    }
    const link = done.link;
    done.route.attach(
      (message) => this.receive(message),
      () => {
        if (this.link === link) {
          this.lost();
        }
      }
    );
    // (the host's clock read at once: a race may start before the next ping)
    this.send({ t: "time", at: this.clock() });
    this.changed();
  }

  private receive(message: MultiMessage) {
    if (this.ended) {
      return;
    }
    this.heard = this.clock();
    switch (message.t) {
      case "kart": {
        if (this.others.has(message.id)) {
          this.listener.kart(message.id, message.s, message.r);
        }
        break;
      }
      case "invite":
      case "uninvite":
      case "declined":
      case "race":
      case "go":
      case "ais":
      case "race-end":
      case "cup":
      case "used":
      case "fx":
      case "carry":
      case "erupt":
      case "resume":
      case "readies":
      case "arena":
      case "paint":
      case "arena-end": {
        this.listener.race?.(HOST_ID, message);
        break;
      }
      case "emote": {
        if (this.others.has(message.id)) {
          this.listener.emote?.(message.id, message.e);
        }
        break;
      }
      case "join": {
        if (message.player.id !== this.id) {
          // (back: at the end, as the host has it again)
          this.order = [
            ...this.order.filter((id) => id !== message.player.id),
            message.player.id,
          ];
          this.others.set(message.player.id, message.player);
          this.listener.notice({
            kind: message.back ? "back" : "joined",
            name: message.player.name,
          });
          this.changed();
        }
        break;
      }
      case "leave": {
        if (message.id === this.id) {
          this.end("kicked");
          break;
        }
        const player = this.others.get(message.id);
        if (player) {
          this.others.delete(message.id);
          this.order = this.order.filter((id) => id !== message.id);
          this.listener.notice({
            kind: "left",
            name: player.name,
            reason: message.reason,
          });
          this.changed();
        }
        break;
      }
      case "presence":
      case "look": {
        const player = this.others.get(message.id);
        if (player) {
          this.others.set(
            message.id,
            message.t === "look"
              ? { ...player, look: message.look }
              : { ...player, presence: message.presence }
          );
          this.changed();
        }
        break;
      }
      case "world": {
        this.listener.world?.(message.world);
        break;
      }
      case "isle": {
        this.listener.isle?.(message);
        break;
      }
      case "ping": {
        this.send({ t: "pong", at: message.at });
        // (the host's clock read again: the start together falls on it)
        this.send({ t: "time", at: this.clock() });
        break;
      }
      case "time": {
        if (message.h !== undefined) {
          this.hostClock.sample(message.at, message.h, this.clock());
        }
        break;
      }
      case "close": {
        this.end("host-closed");
        break;
      }
      default: {
        break;
      }
    }
  }

  private end(end: SessionEnd) {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.reconnect = null;
    const { link, endpoint } = this;
    this.schedule(() => {
      link.close();
      endpoint.destroy();
    }, CLOSE_GRACE);
    this.listener.ended(end);
  }

  private send(message: MultiMessage) {
    if (!this.ended && !this.reconnect) {
      this.link.send(encode(message));
    }
  }

  private changed() {
    this.listener.players(this.players());
  }
}
