import { DIFFICULTIES } from "../../menu/catalog";
import { cupPoints } from "../hub/cup/cup-run";
import {
  CUP_NAME_LENGTH,
  CupSettings,
  MAX_RACES,
  MIN_RACES,
  cleanSettings,
  cupLaps,
  cupSky,
  isCupTrack,
} from "../hub/cup/custom-cup";
import type { GridPlayer } from "./multi-race";
import type { GridSlot, KartLook, RaceSettings } from "./multi-protocol";

/**
 * La COUPE EN LIGNE, sans le réseau ni l'île (MultiService la fait vivre, les essais
 * aussi). L'hôte la tient (HostCup) : il la compose pendant que ses amis regardent et
 * proposent, puis les courses s'enchaînent, un classement entre deux. Les autres en
 * reçoivent une image entière à chaque changement (CupView). Un joueur parti : son kart
 * reste à l'ordinateur, avec ses points ; revenu, il le reprend à la course suivante.
 * Rien à y gagner.
 */

/** Entre deux courses : tous prêts, ou ce temps passé (ms) */
export const BOARD_WAIT = 20_000;
/** Les retardataires sont attendus tant de temps après le premier joueur arrivé (ms) */
export const STRAGGLERS_WAIT = 90_000;
/** Les karts d'une course au plus, joueurs compris */
export const CUP_KARTS = 8;

/** Chacun court la Cité engloutie seul, au fond de sa mer : jamais en ligne */
const OFFLINE_TRACKS = new Set<string>(["sunken-city"]);
export const isOnlineTrack = (id: unknown): id is string =>
  isCupTrack(id) && !OFFLINE_TRACKS.has(id);

/**
 * compose : l'hôte choisit ; race : une course ; board : le classement entre deux ;
 * final : le podium ; stopped : l'hôte est parti, le classement du moment
 */
export type CupPhase = "compose" | "race" | "board" | "final" | "stopped";
const PHASES = new Set<CupPhase | undefined>([
  "compose",
  "race",
  "board",
  "final",
  "stopped",
]);

/** ai : l'ordinateur ; wait, ready : un joueur là ; away : l'ordinateur le remplace */
export type CupStatus = "ai" | "wait" | "ready" | "away";
const STATUSES = new Set<CupStatus | undefined>([
  "ai",
  "wait",
  "ready",
  "away",
]);

/** Une ligne du classement, la première d'abord */
export interface CupLine {
  /** L'id du joueur (celui d'un kart de l'ordinateur : le sien sur la grille) */
  id: string;
  name: string;
  driver: string;
  points: number;
  /** Les points de la dernière course */
  gained: number;
  status: CupStatus;
}

/** Ce que l'hôte compose */
export interface CupPlan {
  name: string;
  races: string[];
  settings: CupSettings;
  /** Les karts de l'ordinateur voulus (moins s'il n'y a plus de place) */
  ais: number;
}

/** La coupe telle que tous la voient */
export interface CupView extends CupPlan {
  phase: CupPhase;
  /** Ceux qui y sont (leur id), l'hôte d'abord */
  members: string[];
  /** Le circuit que chacun propose */
  asks: Record<string, string>;
  /** Les courses finies */
  done: number;
  rows: CupLine[];
  /** Entre deux courses : avant la suivante (ms) */
  left: number;
}

interface Entry {
  /** Son id sur la grille quand l'ordinateur conduit */
  slot: string;
  /** Le joueur (vide : un kart de l'ordinateur) */
  player: string;
  name: string;
  look: KartLook;
  points: number;
  gained: number;
  place: number;
}

export class HostCup {
  phase: CupPhase = "compose";
  private readonly guests = new Set<string>();
  private readonly asks = new Map<string, string>();
  private entries: Entry[] = [];
  /** La grille de la course courue : quel kart est à qui */
  private readonly grid = new Map<string, Entry>();
  private readonly ready = new Set<string>();
  private done = 0;
  private until = 0;
  private slots = 0;

  constructor(
    readonly host: string,
    private plan: CupPlan
  ) {
    this.compose(plan);
  }

  /** L'hôte change sa coupe (avant le départ seulement) */
  compose(plan: CupPlan) {
    if (this.phase === "compose") {
      this.plan = { ...plan, races: plan.races.filter(isOnlineTrack) };
    }
  }

  has(id: string): boolean {
    return id === this.host || this.guests.has(id);
  }

  /** Un ami entre : tout de suite avant le départ, à la prochaine course après */
  join(id: string): boolean {
    if (this.has(id) || this.phase === "final" || this.phase === "stopped") {
      return false;
    }
    this.guests.add(id);
    return true;
  }

  /** Il quitte la coupe : l'ordinateur prend son kart */
  leave(id: string): boolean {
    this.asks.delete(id);
    this.ready.delete(id);
    return this.guests.delete(id);
  }

  /** Un ami propose un circuit (null : il le retire) ; une proposition à la fois */
  ask(id: string, course: string | null): boolean {
    if (this.phase !== "compose" || !this.guests.has(id)) {
      return false;
    }
    if (course === null) {
      return this.asks.delete(id);
    }
    if (!isOnlineTrack(course)) {
      return false;
    }
    this.asks.set(id, course);
    return true;
  }

  /** Les joueurs de la coupe encore là (`present` : ceux de la partie) */
  private here(present: readonly string[]): string[] {
    return [this.host, ...present.filter((id) => this.guests.has(id))];
  }

  /** Partir : deux courses, et un ami au moins */
  canLaunch(present: readonly string[]): boolean {
    return (
      this.phase === "compose" &&
      this.plan.races.length >= MIN_RACES &&
      this.here(present).length > 1
    );
  }

  private get over(): boolean {
    return this.done >= this.plan.races.length;
  }

  /**
   * La prochaine course : son circuit, ses réglages, sa grille. Les joueurs devant, le
   * dernier du classement d'abord ; un nouveau prend une place libre, ou celle du
   * dernier kart de l'ordinateur
   */
  next(
    players: readonly GridPlayer[],
    pickAis: (
      count: number,
      drivers: readonly string[]
    ) => readonly { name: string; look: KartLook }[]
  ): { course: string; settings: RaceSettings; grid: GridSlot[] } | null {
    const fresh = this.phase === "compose";
    if ((!fresh && this.phase !== "board") || this.over) {
      return null;
    }
    const here = players.filter((player) => this.has(player.id));
    if (fresh) {
      this.entries = [];
      this.slots = 0;
    }
    const ids = here.map((player) => player.id);
    for (const player of here) {
      this.seat(player, ids);
    }
    if (fresh) {
      const count = Math.min(this.plan.ais, CUP_KARTS - this.entries.length);
      const drivers = here.map((player) => player.look.driver);
      const ais = count > 0 ? pickAis(count, drivers) : [];
      for (const ai of ais.slice(0, count)) {
        this.add("", ai.name, ai.look);
      }
    }
    const order = fresh ? [...this.entries] : this.ranked().reverse();
    const driven = (entry: Entry) => ids.includes(entry.player);
    this.grid.clear();
    const grid = [
      ...order.filter(driven),
      ...order.filter((entry) => !driven(entry)),
    ].map((entry): GridSlot => {
      const ai = !driven(entry);
      const id = ai ? entry.slot : entry.player;
      this.grid.set(id, entry);
      return { id, name: entry.name, look: entry.look, ai };
    });
    this.phase = "race";
    this.asks.clear();
    this.ready.clear();
    const { races, settings } = this.plan;
    const course = races[this.done];
    return {
      course,
      settings: {
        cc: DIFFICULTIES.find((one) => one.id === settings.cc)?.value ?? 150,
        laps: cupLaps(course, settings.length),
        items: settings.items,
        ai: grid.some((slot) => slot.ai),
        cup: true,
        sky: cupSky(course, settings),
      },
      grid,
    };
  }

  /** La place d'un joueur : la sienne (la même connexion, sinon le même nom), ou une neuve */
  private seat({ id, name, look }: GridPlayer, here: readonly string[]) {
    const own =
      this.entries.find((entry) => entry.player === id) ??
      this.entries.find(
        (entry) =>
          entry.player !== "" &&
          entry.name === name &&
          !here.includes(entry.player)
      );
    if (own) {
      Object.assign(own, { player: id, name, look });
      return;
    }
    if (this.entries.length >= CUP_KARTS) {
      const last = this.ranked()
        .reverse()
        .find((entry) => entry.player === "");
      this.entries = this.entries.filter((entry) => entry !== last);
    }
    this.add(id, name, look);
  }

  private add(player: string, name: string, look: KartLook) {
    const slot = `a${++this.slots}`;
    const entry = { slot, player, name, look, points: 0, gained: 0, place: 99 };
    this.entries.push(entry);
  }

  /** L'arrivée d'une course : `order`, les ids de la grille, le premier d'abord */
  score(order: readonly string[], now: number): boolean {
    if (this.phase !== "race") {
      return false;
    }
    const came = order.map((id) => this.grid.get(id)).filter((one) => !!one);
    const all = [...new Set([...came, ...this.entries])];
    for (const [k, entry] of all.entries()) {
      entry.place = k + 1;
      entry.gained = cupPoints(k + 1);
      entry.points += entry.gained;
    }
    this.done++;
    this.ready.clear();
    this.until = now + BOARD_WAIT;
    this.phase = this.over ? "final" : "board";
    return true;
  }

  /** « Je suis prêt » */
  isReady(id: string): boolean {
    if (this.phase !== "board" || !this.has(id) || this.ready.has(id)) {
      return false;
    }
    this.ready.add(id);
    return true;
  }

  /** La course suivante peut partir */
  due(present: readonly string[], now: number): boolean {
    return (
      this.phase === "board" &&
      (now >= this.until ||
        this.here(present).every((id) => this.ready.has(id)))
    );
  }

  /** « Nouvelle coupe » : tous de retour au salon, les mêmes circuits pour commencer */
  again() {
    this.phase = "compose";
    this.entries = [];
    this.grid.clear();
    this.ready.clear();
    this.asks.clear();
    this.done = 0;
  }

  /** L'hôte s'en va */
  stop() {
    this.phase = "stopped";
  }

  /** À égalité de points : la meilleure place à la dernière course */
  private ranked(): Entry[] {
    return [...this.entries].sort(
      (a, b) => b.points - a.points || a.place - b.place
    );
  }

  view(present: readonly string[], now: number): CupView {
    const here = this.here(present);
    const status = ({ player }: Entry): CupStatus => {
      if (player === "") {
        return "ai";
      }
      if (!here.includes(player)) {
        return "away";
      }
      return this.ready.has(player) ? "ready" : "wait";
    };
    return {
      phase: this.phase,
      name: this.plan.name,
      races: [...this.plan.races],
      settings: { ...this.plan.settings },
      ais: Math.min(this.plan.ais, CUP_KARTS - here.length),
      members: here,
      asks: Object.fromEntries(
        [...this.asks].filter(([id]) => here.includes(id))
      ),
      done: this.done,
      rows:
        this.done > 0
          ? this.ranked().map((entry) => ({
              id: entry.player || entry.slot,
              name: entry.name,
              driver: entry.look.driver,
              points: entry.points,
              gained: entry.gained,
              status: status(entry),
            }))
          : [],
      left:
        this.phase === "board" ? Math.max(0, Math.round(this.until - now)) : 0,
    };
  }
}

/**
 * L'ordre d'arrivée d'une course de coupe chez l'hôte (les ids de la grille), quand il
 * est connu : tous les joueurs arrivés, ou les retardataires assez attendus. Ceux qui
 * roulent encore : par leur avance. null : pas encore
 */
export function cupOrder(
  karts: readonly {
    id: string;
    /** Un joueur conduit ce kart maintenant */
    human: boolean;
    finish: number | null;
    progress: number;
  }[],
  time: number
): string[] | null {
  const humans = karts.filter((kart) => kart.human);
  const first = Math.min(
    ...humans.map(({ finish }) => finish ?? Number.POSITIVE_INFINITY)
  );
  const waited = time - first >= STRAGGLERS_WAIT;
  if (!waited && humans.some(({ finish }) => finish === null)) {
    return null;
  }
  return [...karts]
    .sort((a, b) =>
      a.finish !== null && b.finish !== null
        ? a.finish - b.finish
        : a.finish === null && b.finish === null
          ? b.progress - a.progress
          : a.finish === null
            ? 1
            : -1
    )
    .map(({ id }) => id);
}

// ---- La relecture du message ----

const count = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max;
const isId = (value: unknown): value is string =>
  text(value, 16) && value !== "";

function readLine(value: unknown): CupLine | null {
  const row = value as Partial<CupLine> | null;
  return row &&
    typeof row === "object" &&
    isId(row.id) &&
    text(row.name, 32) &&
    text(row.driver, 32) &&
    count(row.points, 999) &&
    count(row.gained, 99) &&
    STATUSES.has(row.status)
    ? {
        id: row.id,
        name: row.name,
        driver: row.driver,
        points: row.points,
        gained: row.gained,
        status: row.status!,
      }
    : null;
}

export function readCup(value: unknown): CupView | null {
  const c = value as Partial<CupView> | null;
  if (
    !c ||
    typeof c !== "object" ||
    !PHASES.has(c.phase) ||
    !text(c.name, CUP_NAME_LENGTH) ||
    !Array.isArray(c.races) ||
    c.races.length > MAX_RACES ||
    !c.races.every(isOnlineTrack) ||
    !count(c.ais, CUP_KARTS) ||
    !Array.isArray(c.members) ||
    c.members.length > CUP_KARTS ||
    !c.members.every(isId) ||
    !c.asks ||
    typeof c.asks !== "object" ||
    !count(c.done, MAX_RACES) ||
    !Array.isArray(c.rows) ||
    c.rows.length > CUP_KARTS ||
    !count(c.left, BOARD_WAIT)
  ) {
    return null;
  }
  const rows = c.rows.map(readLine);
  const asks = Object.entries(c.asks);
  if (
    rows.includes(null) ||
    !asks.every(([id, course]) => isId(id) && isOnlineTrack(course))
  ) {
    return null;
  }
  return {
    phase: c.phase!,
    name: c.name,
    races: [...c.races],
    settings: cleanSettings(c.settings),
    ais: c.ais,
    members: [...c.members],
    asks: Object.fromEntries(asks),
    done: c.done,
    rows: rows as CupLine[],
    left: c.left,
  };
}
