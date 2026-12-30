import { Injectable, computed, inject, signal } from "@angular/core";
import { version } from "../../../../package.json";
import { HubClockService } from "../hub/hub-clock.service";
import { ArenaGame } from "../models/rules";
import { MenuStateService, encodeEffects } from "../../menu/menu-state.service";
import { deepSeenFromIsland } from "../hub/deep/deep-layout";
import { KartBuffer } from "./kart-buffer";
import {
  EMOTE_COOLDOWN,
  EMOTE_IDS,
  EMOTE_TIME,
  Emote,
  emoteOf,
} from "./emotes";
import { joinLink } from "./multi-code";
import { CupParty } from "./multi-cup-party";
import { IsleInbox, IsleOutbox, IsleText } from "./multi-isles";
import { KART_KEEP_ALIVE, KART_RATE, NAME_KEY, NAME_MAX } from "./multi-config";
import {
  AiKart,
  ArenaMessage,
  EruptMessage,
  ItemMessage,
  KartLook,
  KartState,
  Presence,
  RaceAnswer,
  RaceMessage,
  RaceOffer,
  RaceProgress,
  RaceSettings,
  RaceSetup,
  ResumeMessage,
  WorldSync,
  cleanName,
  inGame,
  packKart,
} from "./multi-protocol";
import {
  GridPlayer,
  PROPOSAL_WINDOW,
  RACE_RATE,
  RESUME_WAIT,
  RaceLobby,
  START_LEAD,
  StartGate,
  buildGrid,
  guestStart,
  startIn,
} from "./multi-race";
import {
  GuestSession,
  HOST_ID,
  HostSession,
  JoinError,
  JoinFailure,
  JoinStep,
  MultiNotice,
  RemotePlayer,
  SessionEnd,
  SessionListener,
  SessionOptions,
} from "./multi-session";
import { MultiTransport } from "./multi-transport";
import { I18nService } from "../../shared/i18n/i18n.service";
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
/** An invitation to a race, as a guest sees it (MP05) */
export interface Invitation {
  offer: RaceOffer;
  /** The start, on this player's clock (performance.now, ms) */
  deadline: number;
  /** Its answer (null: none yet) */
  mine: RaceAnswer | null;
}

/** A player on the host's lobby (MP06): its answer */
export interface LobbyRow {
  id: string;
  name: string;
  driver: string;
  color: string;
  /** host: the host itself; yes / no: its answer; wait: none yet */
  status: "host" | "yes" | "no" | "wait";
}

/** The host's lobby (MP06): the race, its settings, its players' answers */
export interface LobbyView {
  course: string;
  name: string;
  settings: RaceSettings;
  /** The start (performance.now, ms) */
  deadline: number;
  rows: LobbyRow[];
  /** The grid's places */
  places: number;
}

/** A guest's proposal, as the host sees it (MP07) */
export interface Proposal {
  from: string;
  name: string;
  driver: string;
  course: string;
  /** An arena's game proposed (its arena: `course`); none: a race */
  game?: ArenaGame;
  /** Its answer awaited until then (performance.now, ms) */
  until: number;
}

/** The AIs for a race's grid: drawn by the island (its drivers), the players' drivers left out */
export type AiPicker = (
  count: number,
  players: readonly string[]
) => { name: string; look: KartLook }[];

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
  /** The messages' texts, in the game's language */
  private readonly i18n = inject(I18nService);
  /** The network (PeerJS; the tests put a fake one) */
  transport: MultiTransport = new PeerTransport();
  /** The sessions' clock and timers (the tests put theirs) */
  sessionOptions: SessionOptions = {};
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

  // ---- The races together ----

  /** A guest's invitation to a race (MP05), null: none */
  readonly invitation = signal<Invitation | null>(null);
  /** The host's lobby (MP06), null: none */
  readonly lobby = signal<LobbyView | null>(null);
  /** A guest's proposal to the host (MP07), null: none */
  readonly proposal = signal<Proposal | null>(null);
  /**
   * The race run together now (from its grid to its end): the hub's page starts it,
   * ends it when it goes back to null (the party still on: back to the island; the
   * party over: the player finishes it alone)
   */
  readonly raceSetup = signal<RaceSetup | null>(null);
  /** Its start, on this player's clock (performance.now, ms), once given */
  readonly raceGoAt = signal<number | null>(null);
  /**
   * The players whose karts are loaded, of those racing, while the start is awaited
   * (« En attente des joueurs… (2/3) »); null: none awaited
   */
  readonly raceReadies = signal<{ n: number; of: number } | null>(null);
  /** The game run together now is an arena's (« la partie d'arène », not « la course ») */
  readonly arenaTogether = computed(() => !!this.raceSetup()?.settings.arena);

  /** La coupe en ligne (multi-cup-party.ts) */
  readonly cup = new CupParty({
    role: () => this.role(),
    myId: () => this.myId(),
    players: () => [
      { id: HOST_ID, name: this.name() || "Hôte", look: this.look() },
      ...this.others().map(({ id, name, look }) => ({ id, name, look })),
    ],
    send: (message, to) =>
      this.host
        ? this.host.sendRace(message, to)
        : this.guest?.sendRace(message),
    launch: (setup, coming) => this.startSetup(setup, coming),
    stopRace: () => {
      if (this.raceSetup()?.settings.cup) {
        this.clearRace();
      }
    },
    toast: (key, params, bad = false) =>
      this.toast(this.i18n.t(key, params), bad ? BAD : PLAYER_COLORS[0]),
    hostName: () => this.hostName(),
  });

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
  /** The host's invitation running, its start's gate, its AIs' choice */
  private raceLobby: RaceLobby | null = null;
  private gate: StartGate | null = null;
  /** The host: the guests whose karts still load (what they send is the race before's) */
  private readonly loading = new Set<string>();
  private pickAis: AiPicker | null = null;
  private places = 8;
  /** The host's start given (performance.now, ms) */
  private goAt: number | null = null;
  /** The karts' progress in the race (their id) */
  private readonly progress = new Map<string, RaceProgress>();
  private aisAt = -Infinity;
  /** The objects' messages come, for the race's next step (their sender's id) */
  private items: [string, ItemMessage][] = [];
  /** The host's eruptions come (a guest), for the race's next step */
  private eruptions: EruptMessage[] = [];
  /** The host's arena game's news come (a guest), for the game's next step */
  private arenaNews: ArenaMessage[] = [];
  private lastRace: RaceProgress | null = null;
  /**
   * A guest back in a race: its kart as the host's AI left it (for the race's next
   * step), and until when it waits for it before sending its states again
   */
  private resume: ResumeMessage | null = null;
  private resumeWait = -Infinity;
  /** The host's built islands: to its guests (the host), from it (a guest) */
  private readonly isles = new IsleOutbox();
  private isleInbox = new IsleInbox();
  /** One of the host's islands come whole (a guest): hub/archipel/archipel-party.ts */
  onIsle: ((isle: IsleText) => void) | null = null;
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
      // (au grand fond, hors de la carte : à la mer de son passage)
      const sea = deepSeenFromIsland(at.x, at.y);
      spots.push({
        id: player.id,
        name: player.name,
        host: player.host,
        color: this.colorOf(player.id),
        driver: player.look.driver,
        x: sea?.x ?? at.x,
        y: sea?.y ?? at.y,
        rotation: at.rotation,
      });
    }
    return spots;
  }

  /** A remote kart's states, as they came */
  buffer(id: string): KartBuffer | undefined {
    return this.buffers.get(id);
  }

  /** This player's id in its party ("h": the host) */
  myId(): string {
    return this.guest?.id ?? HOST_ID;
  }

  /** A kart's progress in the race run together (its id), null: not heard */
  progressOf(id: string): RaceProgress | null {
    return this.progress.get(id) ?? null;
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
    const { sticker, legend, runes, noLantern } = this.menu.loadout();
    const outfit = this.menu.outfit();
    const paint = this.menu.paint();
    return {
      driver: this.menu.driver().id,
      vehicle: this.menu.vehicle().id,
      gadget: this.menu.gadget().id,
      tyres: this.menu.tyres().id,
      effects: encodeEffects(this.menu.effects()),
      ...(sticker ? { sticker } : {}),
      ...(legend ? { legend } : {}),
      ...(runes ? { runes } : {}),
      ...(noLantern ? { noLantern } : {}),
      ...(outfit ? { outfit: outfit.id } : {}),
      ...(paint ? { paint: paint.id } : {}),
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
          ...this.sessionOptions,
          world: () => ({
            hours: this.clock.total(),
            weather: this.clock.steady(),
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
        { ...this.sessionOptions },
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
   * The host's built islands as they are now (their texts): its guests get those that
   * changed, a few pieces at a time
   */
  shareIsles(texts: readonly string[]) {
    this.isles.lay(texts);
  }

  /** The islands' next pieces to each guest; `whole`: all that these guests miss */
  private tickIsles(whole?: readonly string[]) {
    const host = this.host;
    if (!host) {
      return;
    }
    for (const player of this.players()) {
      if (player.me) {
        continue;
      }
      const all = whole?.includes(player.id);
      const pieces = all
        ? this.isles.flush(player.id)
        : this.isles.take(player.id);
      host.sendIsles(pieces, player.id);
    }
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
    flags: number,
    race?: RaceProgress
  ) {
    const session = this.host ?? this.guest;
    // (a guest back in a race: nothing sent until its kart is where the host's AI
    // left it, or waited enough)
    if (
      !session ||
      now - this.sentAt < 1000 / KART_RATE - 4 ||
      now < this.resumeWait
    ) {
      return;
    }
    const state = packKart(now, x, y, z, rotation, speed, turn, flags);
    const last = this.lastSent;
    const progress: RaceProgress | undefined = race
      ? [Math.round(race[0] * 1000) / 1000, Math.round(race[1])]
      : undefined;
    const lastRace = this.lastRace;
    if (
      last &&
      now - this.sentAt < KART_KEEP_ALIVE &&
      state.every((value, index) => index === 0 || value === last[index]) &&
      progress?.[0] === lastRace?.[0] &&
      progress?.[1] === lastRace?.[1]
    ) {
      return;
    }
    this.sentAt = now;
    this.lastSent = state;
    this.lastRace = progress ?? null;
    session.sendKart(state, progress);
  }

  // ---- The races together: the host ----

  /**
   * The host enters a circuit raced on the island: the others on the island invited
   * (MP05), its lobby open (MP06). False when nobody can come (the race alone).
   */
  openLobby(
    course: string,
    name: string,
    settings: RaceSettings,
    places: number,
    pickAis: AiPicker
  ): boolean {
    if (!this.host || this.raceLobby || this.raceSetup() || this.cup.view()) {
      return false;
    }
    const invited = this.others()
      .filter((player) => !inGame(player.presence))
      .map((player) => player.id);
    if (invited.length === 0) {
      return false;
    }
    this.proposal.set(null);
    this.pickAis = pickAis;
    this.places = places;
    this.raceLobby = new RaceLobby(
      course,
      name,
      settings,
      invited,
      performance.now()
    );
    this.lobbyChanged();
    return true;
  }

  /** The host's settings for the race (its lobby) */
  setLobbySettings(settings: RaceSettings) {
    if (this.raceLobby) {
      this.raceLobby.settings = settings;
      this.lobbyChanged();
    }
  }

  /** « Partir maintenant »: the race starts with those who said yes */
  startNow() {
    if (this.raceLobby) {
      this.launchRace();
    }
  }

  /** « Annuler la course »: the invitation called off */
  cancelLobby() {
    if (!this.raceLobby) {
      return;
    }
    this.raceLobby = null;
    this.lobby.set(null);
    this.host?.sendRace({ t: "uninvite" });
  }

  /** « Pas maintenant »: a guest's proposal declined */
  declineProposal(proposal = this.proposal()) {
    if (proposal) {
      this.proposal.set(null);
      this.host?.sendRace({ t: "declined" }, [proposal.from]);
    }
  }

  /** « On y va tous »: the proposal taken (the host's page opens its lobby) */
  takeProposal(): Proposal | null {
    const proposal = this.proposal();
    this.proposal.set(null);
    return proposal;
  }

  /** This player's race loaded (its karts on the grid): ready to start */
  raceReady() {
    if (this.host) {
      this.gate?.readyHost();
      this.readiesChanged();
      this.tickRace(performance.now());
    } else {
      this.guest?.sendRace({ t: "ready" });
    }
  }

  /** The host's AIs (and the karts of the guests lost it drives): to the others racing */
  publishAis(now: number, karts: AiKart[]) {
    const host = this.host;
    const setup = this.raceSetup();
    if (!host || !setup || now - this.aisAt < 1000 / RACE_RATE - 4) {
      return;
    }
    this.aisAt = now;
    host.sendRace({ t: "ais", k: karts }, this.racingGuests(setup));
  }

  /**
   * The host: a guest's kart given back by its AI, where it left it, to the guests
   * racing (the guest takes it there, the others wait there for its states); its
   * progress the host's until the guest's own come
   */
  sendResume(message: ResumeMessage) {
    const host = this.host;
    const setup = this.raceSetup();
    if (!host || !setup) {
      return;
    }
    this.progress.set(message.id, message.r);
    host.sendRace(message, this.racingGuests(setup));
  }

  /**
   * A guest back in a race: its kart as the host's AI left it, once (null: none
   * came); its states sent again from then on
   */
  takeResume(): ResumeMessage | null {
    const resume = this.resume;
    if (resume) {
      this.resume = null;
      this.resumeWait = -Infinity;
    }
    return resume;
  }

  /**
   * An object's message in the race together: a guest's to its host; the host's
   * to the guests racing (but `except`, the one it comes from)
   */
  sendItem(message: ItemMessage, except?: string) {
    const setup = this.raceSetup();
    if (!setup) {
      return;
    }
    if (this.host) {
      const to = this.racingGuests(setup).filter((id) => id !== except);
      if (to.length > 0) {
        this.host.sendRace(message, to);
      }
    } else {
      this.guest?.sendRace(message);
    }
  }

  /** The host: its volcano's eruption, to the guests racing */
  sendEruption(message: EruptMessage) {
    const setup = this.raceSetup();
    const to = setup ? this.racingGuests(setup) : [];
    if (this.host && to.length > 0) {
      this.host.sendRace(message, to);
    }
  }

  /**
   * The host: its arena game's news (its state, the paint, its end) to the guests
   * playing (or to `to` only: a guest back, the whole floor)
   */
  sendArena(messages: readonly ArenaMessage[], to?: readonly string[]) {
    const setup = this.raceSetup();
    const host = this.host;
    const guests = setup ? this.racingGuests(setup) : [];
    const targets = to ? guests.filter((id) => to.includes(id)) : guests;
    if (!host || targets.length === 0) {
      return;
    }
    for (const message of messages) {
      host.sendRace(message, targets);
    }
  }

  /** A guest: the host's arena game's news come since the last call, in order */
  takeArena(): ArenaMessage[] {
    const news = this.arenaNews;
    this.arenaNews = [];
    return news;
  }

  /** A guest: the host's eruptions come since the last call, in order */
  takeEruptions(): EruptMessage[] {
    const eruptions = this.eruptions;
    this.eruptions = [];
    return eruptions;
  }

  /** The objects' messages come since the last call (their sender's id), in order */
  takeItems(): [string, ItemMessage][] {
    const items = this.items;
    this.items = [];
    return items;
  }

  /**
   * This player leaves the race run together (its results read, the pause's
   * « Retour à l'île »): the host's leaving ends it for everybody
   */
  leaveRace() {
    const setup = this.raceSetup();
    if (!setup) {
      return;
    }
    if (setup.settings.cup) {
      this.cup.leave();
      return;
    }
    this.host?.sendRace({ t: "race-end" }, this.racingGuests(setup));
    this.clearRace();
  }

  /** The race run together: its guests (the host's view), for « X roule encore » */
  racingGuests(setup = this.raceSetup()): string[] {
    return (setup?.grid ?? [])
      .filter((slot) => !slot.ai && slot.id !== HOST_ID)
      .map((slot) => slot.id);
  }

  // ---- The races together: a guest ----

  /** « Je viens » / « Rester sur l'île » */
  answer(yes: boolean) {
    const invitation = this.invitation();
    if (!invitation || !this.guest) {
      return;
    }
    this.guest.sendRace({ t: "answer", yes });
    this.invitation.set(yes ? { ...invitation, mine: "yes" } : null);
  }

  /**
   * A guest at a circuit's entrance proposes it to the host (MP07); at an arena's,
   * one of its games (chosen in its menu)
   */
  propose(course: string, name: string, game?: ArenaGame) {
    if (!this.guest || this.reconnectUntil() !== null) {
      return;
    }
    this.guest.sendRace(
      game ? { t: "propose", course, game } : { t: "propose", course }
    );
    this.toast(
      this.i18n.t("online.toast.proposed", { host: this.hostName(), name }),
      PLAYER_COLORS[0]
    );
  }

  // ---- The races together: their messages ----

  private raced(from: string, message: RaceMessage) {
    const now = performance.now();
    switch (message.t) {
      case "invite": {
        // (the race already on for this player: nothing to answer)
        if (this.raceSetup()) {
          break;
        }
        const was = this.invitation();
        this.invitation.set({
          offer: message.offer,
          deadline: now + message.offer.left,
          mine: was?.offer.course === message.offer.course ? was.mine : null,
        });
        break;
      }
      case "uninvite": {
        const was = this.invitation();
        this.invitation.set(null);
        if (was?.mine === "yes" && !this.raceSetup()) {
          this.toast(
            this.i18n.t(
              was.offer.settings.arena
                ? "online.toast.cancelledArena"
                : "online.toast.cancelledRace",
              { host: this.hostName() }
            ),
            BAD
          );
        }
        break;
      }
      case "declined": {
        this.toast(
          this.i18n.t("online.toast.declined", { host: this.hostName() }),
          BAD
        );
        break;
      }
      case "race": {
        this.invitation.set(null);
        this.forgetKarts(message.setup);
        this.raceGoAt.set(null);
        this.raceReadies.set(null);
        this.raceSetup.set(message.setup);
        break;
      }
      case "cup":
      case "cup-do": {
        this.cup.received(from, message);
        break;
      }
      case "go": {
        const guest = this.guest;
        if (this.raceSetup() && guest) {
          // (on the host's clock as read: the same moment on every screen)
          this.raceGoAt.set(guestStart(message, now, guest.hostClock));
          this.raceReadies.set(null);
        }
        break;
      }
      case "readies": {
        if (this.raceSetup() && this.raceGoAt() === null) {
          this.raceReadies.set({ n: message.n, of: message.of });
        }
        break;
      }
      case "ais": {
        for (const kart of message.k) {
          this.pushKart(kart.id, kart.s, now);
          this.progress.set(kart.id, kart.r);
        }
        break;
      }
      case "race-end": {
        if (this.raceSetup()) {
          this.toast(
            this.i18n.t(
              this.arenaTogether()
                ? "online.toast.endedArena"
                : "online.toast.endedRace",
              { host: this.hostName() }
            ),
            PLAYER_COLORS[0]
          );
          this.clearRace();
        }
        break;
      }
      case "answer": {
        this.answered(from, message.yes);
        break;
      }
      case "use":
      case "used":
      case "fx":
      case "hold":
      case "carry": {
        // (kept for the race's next step; a race never read: not piled up)
        if (this.raceSetup() && this.items.length < 256) {
          this.items.push([from, message]);
        }
        break;
      }
      case "resume": {
        // (the host's only: this player's kart for its race's next step; another's:
        // drawn where the AI left it until its own states come)
        if (this.host || !this.raceSetup()) {
          break;
        }
        if (message.id === this.myId()) {
          // (still nothing sent until the race's step took it)
          this.resume = message;
          this.resumeWait = Math.max(this.resumeWait, now + 500);
        } else {
          this.buffers.get(message.id)?.clear();
          this.progress.set(message.id, message.r);
        }
        break;
      }
      case "arena":
      case "paint":
      case "arena-end": {
        // (the host's only; a game never read: not piled up, its end kept)
        if (
          !this.host &&
          this.raceSetup() &&
          (this.arenaNews.length < 512 || message.t === "arena-end")
        ) {
          this.arenaNews.push(message);
        }
        break;
      }
      case "erupt": {
        // (the host's only; a race never read: not piled up)
        if (!this.host && this.raceSetup() && this.eruptions.length < 32) {
          this.eruptions.push(message);
        }
        break;
      }
      case "propose": {
        this.proposed(from, message.course, message.game);
        break;
      }
      case "ready": {
        this.readied(from, now);
        break;
      }
    }
  }

  private answered(from: string, yes: boolean) {
    const lobby = this.raceLobby;
    if (!lobby?.answer(from, yes)) {
      return;
    }
    if (!yes) {
      const player = this.players().find((p) => p.id === from);
      if (player) {
        this.toast(
          this.i18n.t("online.toast.stays", { name: player.name }),
          "#8a8696"
        );
      }
    }
    this.lobbyChanged();
  }

  private proposed(from: string, course: string, game?: ArenaGame) {
    const player = this.players().find((p) => p.id === from);
    if (!player || !this.host) {
      return;
    }
    // (busy: a race already offered or run, a proposal already shown)
    if (
      this.raceLobby ||
      this.raceSetup() ||
      this.proposal() ||
      this.cup.view()
    ) {
      this.host.sendRace({ t: "declined" }, [from]);
      return;
    }
    this.proposal.set({
      from,
      name: player.name,
      driver: player.look.driver,
      course,
      ...(game ? { game } : {}),
      until: performance.now() + PROPOSAL_WINDOW,
    });
  }

  private readied(from: string, now: number) {
    this.loading.delete(from);
    if (this.gate) {
      this.gate.ready(from);
      this.readiesChanged();
      this.tickRace(now);
      return;
    }
    // (loaded after the start was given: the time left)
    const host = this.host;
    if (host && this.goAt !== null && this.raceSetup()) {
      host.sendRace(
        {
          t: "go",
          in: startIn(Math.max(0, this.goAt - now), host.pingOf(from)),
          at: this.goAt,
        },
        [from]
      );
    }
  }

  /** The invitation's time up, or everybody answered: off with those coming */
  private launchRace() {
    const lobby = this.raceLobby;
    const host = this.host;
    if (!lobby || !host) {
      return;
    }
    this.raceLobby = null;
    this.lobby.set(null);
    const others = this.others();
    const coming = lobby
      .coming()
      .filter((id) => others.some((p) => p.id === id));
    const players: GridPlayer[] = [
      { id: HOST_ID, name: this.name() || "Hôte", look: this.look() },
      ...coming.map((id) => {
        const player = others.find((p) => p.id === id);
        return {
          id,
          name: player?.name ?? "?",
          look: player?.look ?? this.look(),
        };
      }),
    ];
    const free = Math.max(0, this.places - players.length);
    const ais =
      lobby.settings.ai && free > 0
        ? (this.pickAis?.(
            free,
            players.map((p) => p.look.driver)
          ) ?? [])
        : [];
    const setup: RaceSetup = {
      course: lobby.course,
      settings: { ...lobby.settings },
      grid: buildGrid(players, lobby.settings, this.places, ais),
    };
    // (the others: their invitation closed, they stay on the island)
    const left = lobby.guests.filter((id) => !coming.includes(id));
    if (left.length > 0) {
      host.sendRace({ t: "uninvite" }, left);
    }
    this.startSetup(setup, coming);
  }

  /** The host: a race given to those coming, its start awaited */
  private startSetup(setup: RaceSetup, coming: readonly string[]) {
    // (a race on one of the host's islands: as it is now, before its start)
    this.tickIsles(coming);
    this.host?.sendRace({ t: "race", setup }, coming);
    this.forgetKarts(setup);
    this.loading.clear();
    for (const id of coming) {
      this.loading.add(id);
    }
    this.gate = new StartGate(coming, performance.now());
    this.goAt = null;
    this.raceGoAt.set(null);
    this.raceSetup.set(setup);
    this.readiesChanged();
  }

  /** A race starts, maybe right after another: nothing left of that one's karts */
  private forgetKarts(setup: RaceSetup) {
    this.progress.clear();
    this.items = [];
    this.eruptions = [];
    for (const { id } of setup.grid) {
      this.buffers.get(id)?.clear();
    }
  }

  /** The host: the players loaded so far shown, and told to the guests racing */
  private readiesChanged() {
    const gate = this.gate;
    const setup = this.raceSetup();
    if (!gate || !setup) {
      return;
    }
    const readies = gate.readies();
    this.raceReadies.set(readies);
    this.host?.sendRace({ t: "readies", ...readies }, this.racingGuests(setup));
  }

  /** The host's lobby and start, a guest's invitation's time, each tick of the party */
  private tickRace(now: number) {
    this.cup.tick(now);
    const others = this.others();
    const lobby = this.raceLobby;
    if (lobby) {
      // (the guests gone meanwhile: not waited for)
      for (const id of lobby.guests) {
        if (!others.some((p) => p.id === id)) {
          lobby.drop(id);
          this.lobbyChanged();
        }
      }
      if (lobby.due(now)) {
        this.launchRace();
      }
    }
    const proposal = this.proposal();
    if (proposal && now > proposal.until) {
      this.declineProposal();
    }
    const invitation = this.invitation();
    if (invitation?.mine === null && now > invitation.deadline + 1000) {
      this.invitation.set(null);
    }
    const gate = this.gate;
    const setup = this.raceSetup();
    const host = this.host;
    if (!gate || !setup || !host) {
      return;
    }
    for (const id of this.racingGuests(setup)) {
      if (gate.waits(id) && !others.some((p) => p.id === id)) {
        gate.drop(id);
        this.readiesChanged();
      }
    }
    if (gate.open(now)) {
      // (the same time of the host's clock for all: each guest reads it on its own)
      this.gate = null;
      const goAt = now + START_LEAD;
      this.goAt = goAt;
      for (const id of this.racingGuests(setup)) {
        host.sendRace(
          { t: "go", in: startIn(START_LEAD, host.pingOf(id)), at: goAt },
          [id]
        );
      }
      this.raceGoAt.set(goAt);
      this.raceReadies.set(null);
    }
  }

  /** The lobby's view (MP06) told, the invitation sent again */
  private lobbyChanged() {
    const lobby = this.raceLobby;
    if (!lobby) {
      this.lobby.set(null);
      return;
    }
    const others = this.others();
    const rows: LobbyRow[] = [
      {
        id: HOST_ID,
        name: this.name() || "Hôte",
        driver: this.look().driver,
        color: this.colorOf(HOST_ID),
        status: "host",
      },
      ...lobby.guests.map((id): LobbyRow => {
        const player = others.find((p) => p.id === id);
        return {
          id,
          name: player?.name ?? "?",
          driver: player?.look.driver ?? "",
          color: this.colorOf(id),
          status: lobby.answerOf(id) ?? "wait",
        };
      }),
    ];
    this.lobby.set({
      course: lobby.course,
      name: lobby.name,
      settings: { ...lobby.settings },
      deadline: lobby.deadline,
      rows,
      places: this.places,
    });
    this.host?.sendRace(
      { t: "invite", offer: lobby.offer(performance.now()) },
      lobby.guests
    );
  }

  /** The race run together over (or never begun) */
  private clearRace() {
    this.raceLobby = null;
    this.gate = null;
    this.goAt = null;
    this.loading.clear();
    this.lobby.set(null);
    this.progress.clear();
    this.items = [];
    this.eruptions = [];
    this.arenaNews = [];
    this.resume = null;
    this.resumeWait = -Infinity;
    this.raceGoAt.set(null);
    this.raceReadies.set(null);
    this.raceSetup.set(null);
  }

  private pushKart(id: string, state: KartState, now: number) {
    let buffer = this.buffers.get(id);
    if (!buffer) {
      buffer = new KartBuffer();
      this.buffers.set(id, buffer);
    }
    buffer.push(state, now);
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
    this.tickIsles();
    this.tickRace(now);
  }

  private listener(): SessionListener {
    return {
      players: (players) => {
        this.players.set(players);
        // (the karts gone: their states with them; not those of the race run
        // together: its AIs, its players lost an AI drives)
        const grid = this.raceSetup()?.grid ?? [];
        for (const id of this.buffers.keys()) {
          if (
            !players.some((player) => player.id === id) &&
            !grid.some((slot) => slot.id === id)
          ) {
            this.buffers.delete(id);
          }
        }
        if (this.raceLobby) {
          this.lobbyChanged();
        }
        this.isles.keep(players.map((player) => player.id));
        this.cup.changed();
      },
      welcomed: (id) => {
        this.isles.welcome(id);
        this.cup.welcomed();
      },
      isle: (message) => {
        const isle = this.isleInbox.take(message);
        if (isle) {
          this.onIsle?.(isle);
        }
      },
      kart: (id, state, race) => {
        // (a player of the race back on the island, or not on the grid yet: its
        // kart of the race is not where it rides)
        const racing = this.raceSetup()?.grid.some(
          (slot) => slot.id === id && !slot.ai
        );
        if (racing && (!race || this.loading.has(id))) {
          return;
        }
        this.pushKart(id, state, performance.now());
        if (race) {
          this.progress.set(id, race);
        }
      },
      race: (from, message) => this.raced(from, message),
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
      this.i18n.t("online.toast.emote", {
        name: player.name,
        icon: emote.icon,
        label: this.i18n.t(emote.text),
      }),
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
      // (in a race: the host's AI may have driven this kart meanwhile, its place
      // awaited before sending any state)
      if (this.raceSetup()) {
        this.resume = null;
        this.resumeWait = performance.now() + RESUME_WAIT;
      }
      this.toast(
        this.i18n.t("online.toast.hostBack", { host: this.hostName() }),
        GOOD
      );
    }
  }

  private noticed(notice: MultiNotice) {
    const player = this.players().find((p) => p.name === notice.name);
    const color = player ? this.colorOf(player.id) : PLAYER_COLORS[2];
    // (a player of the race run together: an AI drives its kart meanwhile)
    const racing = this.raceSetup()?.grid.some(
      (slot) => !slot.ai && slot.name === notice.name
    );
    const name = { name: notice.name };
    if (notice.kind === "joined") {
      this.toast(this.i18n.t("online.toast.joined", name), color);
      return;
    }
    if (notice.kind === "back") {
      this.toast(
        this.i18n.t(
          racing ? "online.toast.backKart" : "online.toast.backPlace",
          name
        ),
        racing ? GOOD : color
      );
      return;
    }
    if (notice.reason === "lost" && racing) {
      this.toast(this.i18n.t("online.toast.lostAi", name), BAD);
      return;
    }
    const key = (
      {
        left: "online.toast.left",
        kicked: "online.toast.kicked",
        lost: "online.toast.lost",
      } as const
    )[notice.reason];
    this.toast(this.i18n.t(key, name), color);
  }

  private ended(end: SessionEnd) {
    const host = this.hostName();
    const waited = this.reconnectUntil() !== null;
    // (a guest's arena game can't go on without its host: over, back to the island;
    // a race: finished alone)
    // (a cup stops too, its standings of the moment shown)
    const cup = !!this.raceSetup()?.settings.cup;
    const arena = cup || (this.role() === "guest" && this.arenaTogether());
    const then = this.i18n.t(
      cup
        ? "online.toast.thenCup"
        : arena
          ? "online.toast.thenArena"
          : "online.toast.thenSolo"
    );
    const said = { host, then };
    clearInterval(this.timer);
    this.timer = 0;
    document.removeEventListener("visibilitychange", this.onVisible);
    this.reconnectUntil.set(null);
    this.emotes.clear();
    this.myEmote.set(null);
    this.host = null;
    this.guest = null;
    this.isles.keep([]);
    this.isles.lay([]);
    this.isleInbox = new IsleInbox();
    this.buffers.clear();
    this.players.set([]);
    this.role.set("none");
    this.code.set("");
    this.lastSent = null;
    this.lastRace = null;
    this.sentAt = -Infinity;
    this.joining.set(null);
    // (a race together: the player finishes it alone; an invitation: gone)
    this.invitation.set(null);
    this.proposal.set(null);
    this.cup.ended();
    this.clearRace();
    this.clock.release();
    this.lastEnd.set(end);
    const bad = BAD;
    switch (end) {
      case "host-closed": {
        this.toast(this.i18n.t("online.toast.hostClosed", said), bad);
        break;
      }
      case "host-lost": {
        this.toast(
          this.i18n.t(
            waited ? "online.toast.hostGone" : "online.toast.hostSilent",
            said
          ),
          bad
        );
        break;
      }
      case "kicked": {
        this.toast(this.i18n.t("online.toast.kickedMe", said), bad);
        break;
      }
      case "network": {
        this.toast(
          this.i18n.t(
            arena ? "online.toast.networkThen" : "online.toast.network",
            said
          ),
          bad
        );
        break;
      }
      case "closed": {
        this.toast(this.i18n.t("online.toast.closed", said), PLAYER_COLORS[0]);
        break;
      }
      default: {
        this.toast(this.i18n.t("online.toast.leftMe", said), bad);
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
