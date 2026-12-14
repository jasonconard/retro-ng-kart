import { peerIdOf, randomCode } from "./multi-code";
import {
  CONNECT_TIMEOUT,
  LOST_AFTER,
  MAX_PLAYERS,
  PING_EVERY,
  WORLD_EVERY,
} from "./multi-config";
import {
  KartLook,
  KartState,
  LeaveReason,
  MultiMessage,
  PROTOCOL,
  PlayerInfo,
  Presence,
  RejectReason,
  WorldSync,
  decode,
  encode,
} from "./multi-protocol";
import {
  MultiEndpoint,
  MultiLink,
  MultiTransport,
  TransportError,
} from "./multi-transport";

/**
 * A party's logic, without the screens nor the island: the host (HostSession) keeps
 * the list of players, welcomes or refuses the guests, relays every kart's state to
 * the others, gives its clock and weather, pings its guests; a guest (GuestSession)
 * says hello, follows the list, sends its kart and answers the pings. Both are
 * driven by `tick(now)` (the timers: pings, lost players) and tested on a fake
 * network (testing/memory-transport.ts).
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
}

/** Something to tell the player in a short message */
export type MultiNotice =
  | { kind: "joined"; name: string }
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
  kart(id: string, state: KartState): void;
  /** The host's clock and weather (a guest) */
  world?(world: WorldSync): void;
  notice(notice: MultiNotice): void;
  ended(end: SessionEnd): void;
}

/** A player of the party as this one knows it */
export interface RemotePlayer extends PlayerInfo {
  /** The round trip to the host (ms, the host's view; null: not measured yet) */
  ping: number | null;
  /** This player itself */
  me: boolean;
}

export interface SessionOptions {
  /** Runs something later (the last messages before a link is cut) */
  schedule?: (run: () => void, ms: number) => void;
  /** The host's clock and weather, now (the host) */
  world?: () => WorldSync;
  /** The time (ms): performance.now by default */
  now?: () => number;
}

const defaultSchedule = (run: () => void, ms: number) => {
  setTimeout(run, ms);
};

/** A guest as the host sees it */
interface Guest {
  info: PlayerInfo;
  link: MultiLink;
  heard: number;
  ping: number | null;
}

export class HostSession {
  private readonly guests = new Map<string, Guest>();
  private readonly me: PlayerInfo;
  private next = 1;
  private pingAt = 0;
  private worldAt = 0;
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
    this.me = {
      id: HOST_ID,
      name: local.name,
      look: local.look,
      host: true,
      presence: "island",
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

  /** The host's kart: to every guest */
  sendKart(state: KartState) {
    this.broadcast({ t: "kart", id: HOST_ID, s: state });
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

  /** A guest sent away */
  kick(id: string) {
    const guest = this.guests.get(id);
    if (!guest) {
      return;
    }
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

  /** The timers: pings, the world, the guests lost */
  tick() {
    const now = this.clock();
    if (this.ended) {
      return;
    }
    for (const [id, guest] of this.guests) {
      if (now - guest.heard > LOST_AFTER) {
        this.drop(id, "lost");
        guest.link.close();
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
        this.receive(id, message);
      },
      close: () => {
        if (id !== null && this.guests.get(id)?.link === link) {
          this.drop(id, "lost");
        }
      },
    });
  }

  /** A guest's hello: its id, or null when refused */
  private hello(
    link: MultiLink,
    hello: Extract<MultiMessage, { t: "hello" }>
  ): string | null {
    let refused: RejectReason | null = null;
    if (hello.protocol !== PROTOCOL || hello.version !== this.local.version) {
      refused = "version";
    } else if (this.count >= MAX_PLAYERS) {
      refused = "full";
    }
    if (refused) {
      this.send(link, {
        t: "reject",
        reason: refused,
        version: this.local.version,
        host: this.me.name,
      });
      this.schedule(() => link.close(), CLOSE_GRACE);
      return null;
    }
    const id = `p${this.next++}`;
    const info: PlayerInfo = {
      id,
      name: hello.name,
      look: hello.look,
      host: false,
      presence: "island",
    };
    this.broadcast({ t: "join", player: info });
    this.guests.set(id, { info, link, heard: this.clock(), ping: null });
    this.send(link, {
      t: "welcome",
      you: id,
      players: this.players().map(({ id, name, look, host, presence }) => ({
        id,
        name,
        look,
        host,
        presence,
      })),
      world: this.options.world?.() ?? { hours: 0, weather: null },
    });
    this.listener.notice({ kind: "joined", name: info.name });
    this.changed();
    return id;
  }

  private receive(id: string, message: MultiMessage) {
    const guest = this.guests.get(id);
    if (!guest) {
      return;
    }
    const now = this.clock();
    guest.heard = now;
    switch (message.t) {
      case "kart": {
        // (its own id, whatever it says)
        this.listener.kart(id, message.s);
        this.broadcast({ t: "kart", id, s: message.s }, id);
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

  /** A guest gone: the others told */
  private drop(id: string, reason: LeaveReason) {
    const guest = this.guests.get(id);
    if (!guest) {
      return;
    }
    this.guests.delete(id);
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

export class GuestSession {
  private readonly others = new Map<string, PlayerInfo>();
  private heard: number;
  private ended = false;
  private readonly schedule: (run: () => void, ms: number) => void;
  private readonly clock: () => number;
  /** The host's name (the messages: « Max a fermé la partie ») */
  hostName = "";

  private constructor(
    private readonly endpoint: MultiEndpoint,
    private readonly link: MultiLink,
    readonly code: string,
    readonly id: string,
    private me: PlayerInfo,
    private readonly listener: SessionListener,
    options: SessionOptions
  ) {
    this.schedule = options.schedule ?? defaultSchedule;
    this.clock = options.now ?? (() => performance.now());
    this.heard = this.clock();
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
    timeout: (run: () => void, ms: number) => () => void = (run, ms) => {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    }
  ): Promise<{ session: GuestSession; world: WorldSync }> {
    step("server");
    let endpoint: MultiEndpoint;
    try {
      endpoint = await transport.open(null);
    } catch {
      throw new JoinError("network");
    }
    step("host");
    const link = endpoint.connect(peerIdOf(code));
    return new Promise((resolve, reject) => {
      let done = false;
      let session: GuestSession | null = null;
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
      const cancel = timeout(
        () => fail(new JoinError("failed")),
        CONNECT_TIMEOUT
      );
      link.listen({
        open: () => {
          step("welcome");
          link.send(
            encode({
              t: "hello",
              protocol: PROTOCOL,
              version: local.version,
              name: local.name,
              look: local.look,
            })
          );
        },
        message: (text) => {
          const message = decode(text);
          if (!message) {
            return;
          }
          if (session) {
            session.receive(message);
            return;
          }
          if (message.t === "reject") {
            const reason: JoinFailure =
              message.reason === "full" || message.reason === "version"
                ? message.reason
                : "closed";
            fail(new JoinError(reason, message.version, message.host));
          } else if (message.t === "welcome") {
            const me = message.players.find(
              (player) => player.id === message.you
            );
            if (!me || done) {
              return;
            }
            done = true;
            cancel();
            session = new GuestSession(
              endpoint,
              link,
              code,
              message.you,
              { ...me, name: local.name, look: local.look },
              listener,
              options
            );
            session.start(message.players);
            resolve({ session, world: message.world });
          }
        },
        close: (end) => {
          if (session) {
            session.lost();
          } else {
            fail(
              new JoinError(end === "unavailable" ? "unavailable" : "failed")
            );
          }
        },
      });
    });
  }

  players(): RemotePlayer[] {
    const list = [...this.others.values()].map((player) => ({
      ...player,
      ping: null,
      me: false,
    }));
    const me = { ...this.me, ping: null, me: true };
    // (the host first, then the players by their arrival)
    return [
      ...list.filter((player) => player.host),
      me,
      ...list.filter((player) => !player.host),
    ];
  }

  sendKart(state: KartState) {
    this.send({ t: "kart", id: this.id, s: state });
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

  tick() {
    if (!this.ended && this.clock() - this.heard > LOST_AFTER) {
      this.end("host-lost");
    }
  }

  /** @internal The link to the host closed */
  lost() {
    this.end("host-lost");
  }

  private start(players: PlayerInfo[]) {
    for (const player of players) {
      if (player.id !== this.id) {
        this.others.set(player.id, player);
      }
      if (player.host) {
        this.hostName = player.name;
      }
    }
    this.changed();
  }

  /** @internal */
  receive(message: MultiMessage) {
    if (this.ended) {
      return;
    }
    this.heard = this.clock();
    switch (message.t) {
      case "kart": {
        if (this.others.has(message.id)) {
          this.listener.kart(message.id, message.s);
        }
        break;
      }
      case "join": {
        if (message.player.id !== this.id) {
          this.others.set(message.player.id, message.player);
          this.listener.notice({ kind: "joined", name: message.player.name });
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
      case "ping": {
        this.send({ t: "pong", at: message.at });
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
    const { link, endpoint } = this;
    this.schedule(() => {
      link.close();
      endpoint.destroy();
    }, CLOSE_GRACE);
    this.listener.ended(end);
  }

  private send(message: MultiMessage) {
    if (!this.ended) {
      this.link.send(encode(message));
    }
  }

  private changed() {
    this.listener.players(this.players());
  }
}
