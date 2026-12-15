import {
  GridSlot,
  KartLook,
  RaceAnswer,
  RaceOffer,
  RaceSettings,
} from "./multi-protocol";

/**
 * The races of the island together, their rules without the network nor the island
 * (MultiService runs them, the tests too): the host's invitation and its answers
 * (RaceLobby: 20 s, the start as soon as everybody answered), the grid (the
 * players first, the host's AIs after them to fill it, or none), the start's gate
 * (StartGate: everyone's karts loaded, or a while waited), the start's time sent to
 * each guest (its round trip's half taken off: the same moment for all), a guest
 * back in a race waiting for its kart from the host's AI (RESUME_WAIT).
 */

/** An invitation is answered within this (ms), then those silent stay on the island */
export const INVITE_WINDOW = 20_000;
/** A guest's proposal waits this long for the host's answer (ms) */
export const PROPOSAL_WINDOW = 20_000;
/** The host waits this long at most for the karts of everybody loaded (ms) */
export const READY_WAIT = 10_000;
/** The start: this long after the host's « go » (ms: the countdown's 3, 2, 1) */
export const START_LEAD = 3000;
/** The race's states (the AIs', the karts') sent this often (Hz) */
export const RACE_RATE = 15;
/**
 * A guest back in a race waits this long at most for its kart as the host's AI
 * left it (`resume`) before sending its states again (ms: the host never saw it
 * lost, its kart still its own)
 */
export const RESUME_WAIT = 2000;

/** A player as the grid needs it */
export interface GridPlayer {
  id: string;
  name: string;
  look: KartLook;
}

/** The invitation as the host sees it: who answered what */
export class RaceLobby {
  private readonly answers = new Map<string, RaceAnswer>();
  /** The start's time (the host's clock, ms) */
  readonly deadline: number;

  constructor(
    readonly course: string,
    readonly name: string,
    public settings: RaceSettings,
    /** The guests invited (on the island, not in a race elsewhere) */
    private invited: string[],
    now: number,
    window = INVITE_WINDOW
  ) {
    this.deadline = now + window;
  }

  get guests(): readonly string[] {
    return this.invited;
  }

  /** A guest's answer: false when it was not invited (or already answered the same) */
  answer(id: string, yes: boolean): boolean {
    const answer: RaceAnswer = yes ? "yes" : "no";
    if (!this.invited.includes(id) || this.answers.get(id) === answer) {
      return false;
    }
    this.answers.set(id, answer);
    return true;
  }

  answerOf(id: string): RaceAnswer | null {
    return this.answers.get(id) ?? null;
  }

  /** A guest gone (left the party, lost): not waited for */
  drop(id: string) {
    this.invited = this.invited.filter((guest) => guest !== id);
    this.answers.delete(id);
  }

  /** Everybody answered */
  get settled(): boolean {
    return this.invited.every((id) => this.answers.has(id));
  }

  /** Time to start: everybody answered, or the time is up */
  due(now: number): boolean {
    return this.settled || now >= this.deadline;
  }

  /** The guests coming (in the order they were invited) */
  coming(): string[] {
    return this.invited.filter((id) => this.answers.get(id) === "yes");
  }

  /** The invitation as sent */
  offer(now: number): RaceOffer {
    return {
      course: this.course,
      name: this.name,
      settings: { ...this.settings },
      left: Math.max(0, Math.round(this.deadline - now)),
      answers: Object.fromEntries(this.answers),
    };
  }
}

/**
 * The grid, in its order: the players (the host first), then the AIs to fill its
 * places when the settings have them
 */
export function buildGrid(
  players: readonly GridPlayer[],
  settings: RaceSettings,
  places: number,
  ais: readonly { name: string; look: KartLook }[]
): GridSlot[] {
  const grid: GridSlot[] = players.slice(0, places).map((player) => ({
    id: player.id,
    name: player.name,
    look: player.look,
    ai: false,
  }));
  if (settings.ai) {
    const free = Math.max(0, places - grid.length);
    ais.slice(0, free).forEach((ai, i) => {
      grid.push({ id: `a${i + 1}`, name: ai.name, look: ai.look, ai: true });
    });
  }
  return grid;
}

/** The host's start: everyone's karts loaded (each says « ready »), or waited enough */
export class StartGate {
  private readonly waiting: Set<string>;
  private readonly since: number;
  private hostReady = false;

  constructor(guests: readonly string[], now: number) {
    this.waiting = new Set(guests);
    this.since = now;
  }

  /** A guest's karts loaded */
  ready(id: string) {
    this.waiting.delete(id);
  }

  /** The host's own race ready */
  readyHost() {
    this.hostReady = true;
  }

  /** A guest gone: not waited for */
  drop(id: string) {
    this.waiting.delete(id);
  }

  /** The start can be given */
  open(now: number): boolean {
    return (
      this.hostReady &&
      (this.waiting.size === 0 || now - this.since >= READY_WAIT)
    );
  }
}

/**
 * The start for a guest, in ms from when it receives the « go »: the host's lead,
 * less the message's way (half the round trip; unknown: a usual one)
 */
export function startIn(lead: number, ping: number | null): number {
  return Math.max(0, Math.round(lead - (ping ?? 80) / 2));
}
