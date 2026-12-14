import { Injectable, computed, inject, signal } from "@angular/core";
import { version } from "../../../../package.json";
import { HubClockService } from "../hub/hub-clock.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { KartBuffer } from "./kart-buffer";
import {
  EMOTE_COOLDOWN,
  EMOTE_IDS,
  EMOTE_TIME,
  Emote,
  emoteOf,
} from "./emotes";
import { joinLink } from "./multi-code";
import { KART_KEEP_ALIVE, KART_RATE, NAME_KEY, NAME_MAX } from "./multi-config";
import {
  KartLook,
  KartState,
  Presence,
  WorldSync,
  cleanName,
  packKart,
} from "./multi-protocol";
import {
  GuestSession,
  HostSession,
  JoinError,
  JoinFailure,
  JoinStep,
  MultiNotice,
  RemotePlayer,
  SessionEnd,
  SessionListener,
} from "./multi-session";
import { MultiTransport } from "./multi-transport";
import { PeerTransport } from "./peer-transport";

/** A short message of the party (under the minimap, 4 s) */
export interface MultiToast {
  id: number;
  text: string;
  /** Its dot's colour */
  color: string;
}

/** Where joining a party is: its steps, or why it failed */
export interface JoinState {
  code: string;
  step: JoinStep | "done" | null;
  error: JoinFailure | null;
  /** The host's version and name (a refusal) */
  hostVersion: string;
  hostName: string;
}

/** The players' colours, by their colour's place (the host's first: kept while playing) */
export const PLAYER_COLORS = ["#ffc83d", "#ff4fa0", "#6fa8ff", "#4be38b"];
/** The messages' colours: bad news, good news */
const BAD = "#ff6b6b";
const GOOD = "#4be38b";

/** An emote shown: which, since when (performance.now, ms) */
export interface EmoteShown {
  emote: Emote;
  at: number;
}

/** Another player where it is on the island (the maps' dots) */
export interface PlayerSpot {
  id: string;
  name: string;
  host: boolean;
  color: string;
  /** Its driver's id (its head on the map) */
  driver: string;
  x: number;
  y: number;
  rotation: number;
}
/** A toast's time on screen (ms), the toasts shown at most */
const TOAST_TIME = 4000;
const TOASTS_MAX = 3;
/** The party's timers: this often (ms) */
const TICK_EVERY = 250;
/** A guest's clock this far from its host's (hours): set to it, else eased */
const CLOCK_SNAP = 0.02;

/**
 * The online party, for the whole app: create one (the host) or join one (a guest),
 * the players, their karts' states (KartBuffer, drawn by the hub), the short
 * messages, the pseudo kept on the device. The host's clock and weather are the
 * guests' (HubClockService.follow), theirs found again when the party ends. The
 * quick emotes (sent, shown over the karts), the host lost and tried again (its
 * banner's countdown), the app back from the background (the party found again at
 * once). Nothing of this runs, nor PeerJS is loaded, until a party is created or
 * joined.
 */
@Injectable({ providedIn: "root" })
export class MultiService {
  private readonly clock = inject(HubClockService);
  private readonly menu = inject(MenuStateService);
  /** The network (PeerJS; the tests put a fake one) */
  transport: MultiTransport = new PeerTransport();
  readonly version = version;

  /** The pseudo, kept on the device */
  readonly name = signal(MultiService.loadName());
  readonly role = signal<"none" | "host" | "guest">("none");
  readonly active = computed(() => this.role() !== "none");
  readonly code = signal("");
  /** Everybody, the host first */
  readonly players = signal<readonly RemotePlayer[]>([]);
  /**
   * The other players, the hub's karts follow it (the host shown offline while it
   * is tried again)
   */
  readonly others = computed(() => {
    const offline = this.reconnectUntil() !== null;
    return this.players()
      .filter((p) => !p.me)
      .map((p) => (offline && p.host ? { ...p, offline: true } : p));
  });
  /**
   * The host lost (a guest): tried again until then (performance.now, ms), the
   * party ended after; null: all well
   */
  readonly reconnectUntil = signal<number | null>(null);
  /** This player's last emote (its reminder over its kart, the button's wait) */
  readonly myEmote = signal<EmoteShown | null>(null);
  /** The host's name (a guest's party) */
  readonly hostName = signal("");
  /** A party being created */
  readonly creating = signal(false);
  readonly createError = signal(false);
  readonly joining = signal<JoinState | null>(null);
  readonly toasts = signal<readonly MultiToast[]>([]);
  /** The last party's end (the hub's message) */
  readonly lastEnd = signal<SessionEnd | null>(null);
  /** A code to join, from a link (…/#/rejoindre/CODE): the hub opens it */
  readonly pendingCode = signal<string | null>(null);

  private host: HostSession | null = null;
  private guest: GuestSession | null = null;
  private readonly buffers = new Map<string, KartBuffer>();
  private timer = 0;
  private toastId = 0;
  private sentAt = -Infinity;
  private lastSent: KartState | null = null;
  private presence: Presence = "island";
  /** The others' emotes shown (their id) */
  private readonly emotes = new Map<string, EmoteShown>();
  /** This player's key in a party it joined (its place found again if lost) */
  private key = "";
  private readonly onVisible = () => {
    if (document.visibilityState === "visible") {
      this.host?.wake();
      this.guest?.wake();
    }
  };

  /** The party's link */
  readonly link = computed(() =>
    this.code() ? joinLink(this.code(), location.href) : ""
  );

  /** A player's colour (its dot, its label): kept while it plays */
  colorOf(id: string): string {
    const player = this.players().find((p) => p.id === id);
    return PLAYER_COLORS[(player?.color ?? 0) % PLAYER_COLORS.length];
  }

  /** Another player's emote over its kart now, if any */
  emoteOf(id: string, now = performance.now()): EmoteShown | null {
    const shown = this.emotes.get(id);
    if (shown && now - shown.at > EMOTE_TIME) {
      this.emotes.delete(id);
      return null;
    }
    return shown ?? null;
  }

  /** An emote can be sent now (none sent a moment ago, the island in a party) */
  canEmote(now = performance.now()): boolean {
    const mine = this.myEmote();
    return (
      this.active() &&
      this.reconnectUntil() === null &&
      (!mine || now - mine.at >= EMOTE_COOLDOWN)
    );
  }

  /** An emote to everybody (not too often): true when sent */
  sendEmote(id: string): boolean {
    const emote = emoteOf(id);
    const now = performance.now();
    if (!emote || !EMOTE_IDS.has(id) || !this.canEmote(now)) {
      return false;
    }
    this.host?.sendEmote(id);
    this.guest?.sendEmote(id);
    this.myEmote.set({ emote, at: now });
    return true;
  }

  /**
   * The other players on the island where they are drawn now (the minimap's and
   * the map's dots): not in a race, not away
   */
  spots(now = performance.now()): PlayerSpot[] {
    const spots: PlayerSpot[] = [];
    const at = { x: 0, y: 0, z: 0, rotation: 0, speed: 0, turn: 0, flags: 0 };
    for (const player of this.others()) {
      const buffer = this.buffers.get(player.id);
      if (player.presence !== "island" || !buffer?.sample(now, at)) {
        continue;
      }
      spots.push({
        id: player.id,
        name: player.name,
        host: player.host,
        color: this.colorOf(player.id),
        driver: player.look.driver,
        x: at.x,
        y: at.y,
        rotation: at.rotation,
      });
    }
    return spots;
  }

  /** A remote kart's states, as they came */
  buffer(id: string): KartBuffer | undefined {
    return this.buffers.get(id);
  }

  setName(name: string) {
    const clean = cleanName(name).slice(0, NAME_MAX);
    this.name.set(clean);
    try {
      localStorage.setItem(NAME_KEY, clean);
    } catch {
      // (private browsing: for this time only)
    }
  }

  /** What this player looks like (the pause menu's driver and parts) */
  look(): KartLook {
    return {
      driver: this.menu.driver().id,
      livery: this.menu.livery().id,
      gadget: this.menu.gadget().id,
      tyres: this.menu.tyres().id,
    };
  }

  /** Opens a party (this player the host) */
  async create(): Promise<boolean> {
    if (this.active() || this.creating()) {
      return this.active();
    }
    this.creating.set(true);
    this.createError.set(false);
    try {
      const session = await HostSession.create(
        this.transport,
        { name: this.name(), look: this.look(), version },
        this.listener(),
        {
          world: () => ({
            hours: this.clock.total(),
            weather: this.clock.weather(),
          }),
        }
      );
      this.host = session;
      this.code.set(session.code);
      this.hostName.set(this.name());
      this.role.set("host");
      this.lastEnd.set(null);
      this.start();
      return true;
    } catch {
      this.createError.set(true);
      return false;
    } finally {
      this.creating.set(false);
    }
  }

  /** Joins the party of a code (this player a guest) */
  async join(code: string): Promise<boolean> {
    if (this.active() || this.joining()?.step) {
      return this.active();
    }
    const state: JoinState = {
      code,
      step: "server",
      error: null,
      hostVersion: "",
      hostName: "",
    };
    this.joining.set(state);
    this.key = MultiService.drawKey();
    try {
      const { session, world } = await GuestSession.join(
        this.transport,
        code,
        { name: this.name(), look: this.look(), version, key: this.key },
        this.listener(),
        {},
        (step) => this.joining.set({ ...state, step })
      );
      this.guest = session;
      this.code.set(code);
      this.hostName.set(session.hostName);
      this.role.set("guest");
      this.lastEnd.set(null);
      this.clock.follow(world.hours, world.weather);
      this.joining.set({ ...state, step: "done" });
      this.start();
      return true;
    } catch (error) {
      const failure = error instanceof JoinError ? error : null;
      this.joining.set({
        ...state,
        step: null,
        error: failure?.reason ?? "failed",
        hostVersion: failure?.hostVersion ?? "",
        hostName: failure?.hostName ?? "",
      });
      return false;
    }
  }

  /** The joining screen left (its error read) */
  clearJoin() {
    if (!this.joining()?.step || this.joining()?.step === "done") {
      this.joining.set(null);
    }
  }

  /** The host closes its party, a guest leaves it (even while its host is lost) */
  quit() {
    if (this.host) {
      this.host.close();
    } else {
      this.guest?.leave();
    }
  }

  /** A guest sent away (the host) */
  kick(id: string) {
    this.host?.kick(id);
  }

  setPresence(presence: Presence) {
    this.presence = presence;
    this.host?.setPresence(presence);
    this.guest?.setPresence(presence);
  }

  /** The driver or its parts changed */
  lookChanged() {
    const look = this.look();
    this.host?.setLook(look);
    this.guest?.setLook(look);
  }

  /** The host's clock moved, or its weather (told at once) */
  worldChanged() {
    this.host?.sendWorld();
  }

  /**
   * This player's kart, each frame of the island: sent KART_RATE times a second
   * (once a second standing still)
   */
  publish(
    now: number,
    x: number,
    y: number,
    z: number,
    rotation: number,
    speed: number,
    turn: number,
    flags: number
  ) {
    const session = this.host ?? this.guest;
    if (!session || now - this.sentAt < 1000 / KART_RATE - 4) {
      return;
    }
    const state = packKart(now, x, y, z, rotation, speed, turn, flags);
    const last = this.lastSent;
    if (
      last &&
      now - this.sentAt < KART_KEEP_ALIVE &&
      state.every((value, index) => index === 0 || value === last[index])
    ) {
      return;
    }
    this.sentAt = now;
    this.lastSent = state;
    session.sendKart(state);
  }

  // ---- The party running ----

  private start() {
    // (where this player is now: the island's page told it before the party)
    this.host?.setPresence(this.presence);
    this.guest?.setPresence(this.presence);
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.tick(), TICK_EVERY);
    document.addEventListener("visibilitychange", this.onVisible);
  }

  private tick() {
    // (the island's clock goes on for everybody, even with no island drawn: a race,
    // the app hidden)
    const now = performance.now();
    const gap = now - this.clock.advancedAt;
    if (gap > TICK_EVERY * 1.5 && gap < 60_000) {
      this.clock.advance(gap);
    } else if (gap >= 60_000) {
      this.clock.advancedAt = now;
    }
    this.host?.tick();
    this.guest?.tick();
  }

  private listener(): SessionListener {
    return {
      players: (players) => {
        this.players.set(players);
        // (the karts gone: their states with them)
        for (const id of this.buffers.keys()) {
          if (!players.some((player) => player.id === id)) {
            this.buffers.delete(id);
          }
        }
      },
      kart: (id, state) => {
        let buffer = this.buffers.get(id);
        if (!buffer) {
          buffer = new KartBuffer();
          this.buffers.set(id, buffer);
        }
        buffer.push(state, performance.now());
      },
      emote: (id, emote) => this.emoted(id, emote),
      world: (world) => this.followWorld(world),
      notice: (notice) => this.noticed(notice),
      reconnecting: (until) => this.reconnecting(until),
      ended: (end) => this.ended(end),
    };
  }

  /** The host's clock and weather (a guest) */
  private followWorld(world: WorldSync) {
    const gap = world.hours - this.clock.total();
    const hours =
      Math.abs(gap) > CLOCK_SNAP ? world.hours : this.clock.total() + gap / 2;
    this.clock.follow(hours, world.weather);
  }

  /** Another player's emote: over its kart a moment, and in a message */
  private emoted(id: string, key: string) {
    const emote = emoteOf(key);
    const player = this.players().find((p) => p.id === id);
    if (!emote || !player) {
      return;
    }
    this.emotes.set(id, { emote, at: performance.now() });
    this.toast(
      `${player.name} : ${emote.icon} ${emote.label}`,
      this.colorOf(id)
    );
  }

  /** The host lost (a guest): its banner's countdown; back: the party goes on */
  private reconnecting(until: number | null) {
    const was = this.reconnectUntil();
    this.reconnectUntil.set(until);
    if (until === null && was !== null) {
      // (the karts' states start again: the old ones dropped)
      for (const buffer of this.buffers.values()) {
        buffer.clear();
      }
      this.toast(`${this.hostName()} est de retour · la partie reprend`, GOOD);
    }
  }

  private noticed(notice: MultiNotice) {
    const player = this.players().find((p) => p.name === notice.name);
    const color = player ? this.colorOf(player.id) : PLAYER_COLORS[2];
    if (notice.kind === "joined") {
      this.toast(`${notice.name} a rejoint la partie`, color);
      return;
    }
    if (notice.kind === "back") {
      this.toast(`${notice.name} est revenu : il reprend sa place`, color);
      return;
    }
    const text = {
      left: `${notice.name} a quitté la partie`,
      kicked: `${notice.name} a été retiré de la partie`,
      lost: `${notice.name} a perdu la connexion`,
    }[notice.reason];
    this.toast(text, color);
  }

  private ended(end: SessionEnd) {
    const host = this.hostName();
    const waited = this.reconnectUntil() !== null;
    clearInterval(this.timer);
    this.timer = 0;
    document.removeEventListener("visibilitychange", this.onVisible);
    this.reconnectUntil.set(null);
    this.emotes.clear();
    this.myEmote.set(null);
    this.host = null;
    this.guest = null;
    this.buffers.clear();
    this.players.set([]);
    this.role.set("none");
    this.code.set("");
    this.lastSent = null;
    this.sentAt = -Infinity;
    this.joining.set(null);
    this.clock.release();
    this.lastEnd.set(end);
    const bad = BAD;
    switch (end) {
      case "host-closed": {
        this.toast(`${host} a fermé la partie · tu continues en solo`, bad);
        break;
      }
      case "host-lost": {
        this.toast(
          waited
            ? `Partie terminée : ${host} n'est pas revenu · tu continues en solo`
            : `Partie terminée : ${host} ne répond plus · tu continues en solo`,
          bad
        );
        break;
      }
      case "kicked": {
        this.toast(
          `${host} t'a retiré de la partie · tu continues en solo`,
          bad
        );
        break;
      }
      case "network": {
        this.toast("La partie s'est fermée : réseau perdu", bad);
        break;
      }
      case "closed": {
        this.toast("Partie fermée · tu continues en solo", PLAYER_COLORS[0]);
        break;
      }
      default: {
        this.toast("Tu as quitté la partie · tu continues en solo", bad);
      }
    }
  }

  toast(text: string, color: string) {
    const id = ++this.toastId;
    this.toasts.update((list) =>
      [...list, { id, text, color }].slice(-TOASTS_MAX)
    );
    setTimeout(
      () => this.toasts.update((list) => list.filter((t) => t.id !== id)),
      TOAST_TIME
    );
  }

  /** A guest's key: drawn once per party joined */
  private static drawKey(): string {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return [...bytes].map((b) => (b % 36).toString(36)).join("");
  }

  private static loadName(): string {
    try {
      return cleanName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {
      return "";
    }
  }
}
