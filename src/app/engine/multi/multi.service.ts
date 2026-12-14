import { Injectable, computed, inject, signal } from "@angular/core";
import { version } from "../../../../package.json";
import { HubClockService } from "../hub/hub-clock.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { KartBuffer } from "./kart-buffer";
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

/** The players' colours, by their place in the list (the host's first) */
export const PLAYER_COLORS = ["#ffc83d", "#ff4fa0", "#6fa8ff", "#4be38b"];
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
 * guests' (HubClockService.follow), theirs found again when the party ends. Nothing
 * of this runs, nor PeerJS is loaded, until a party is created or joined.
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
  /** The other players, the hub's karts follow it */
  readonly others = computed(() => this.players().filter((p) => !p.me));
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

  /** The party's link */
  readonly link = computed(() =>
    this.code() ? joinLink(this.code(), location.href) : ""
  );

  /** A player's colour (its dot, its label) */
  colorOf(id: string): string {
    const index = this.players().findIndex((player) => player.id === id);
    return PLAYER_COLORS[Math.max(0, index) % PLAYER_COLORS.length];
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
    try {
      const { session, world } = await GuestSession.join(
        this.transport,
        code,
        { name: this.name(), look: this.look(), version },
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

  /** The host closes its party, a guest leaves it */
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
      world: (world) => this.followWorld(world),
      notice: (notice) => this.noticed(notice),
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

  private noticed(notice: MultiNotice) {
    const player = this.players().find((p) => p.name === notice.name);
    const color = player ? this.colorOf(player.id) : PLAYER_COLORS[2];
    if (notice.kind === "joined") {
      this.toast(`${notice.name} a rejoint la partie`, color);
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
    clearInterval(this.timer);
    this.timer = 0;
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
    const bad = "#ff6b6b";
    switch (end) {
      case "host-closed": {
        this.toast(`${host} a fermé la partie · tu continues en solo`, bad);
        break;
      }
      case "host-lost": {
        this.toast(
          `Partie terminée : ${host} ne répond plus · tu continues en solo`,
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

  private static loadName(): string {
    try {
      return cleanName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {
      return "";
    }
  }
}
