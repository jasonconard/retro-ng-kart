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
 * each guest on the host's clock (HostClock: each guest reads it; else its round
 * trip's half taken off: the same moment for all), a guest
 * back in a race waiting for its kart from the host's AI (RESUME_WAIT).
 */

/** An invitation is answered within this (ms), then those silent stay on the island */
export const INVITE_WINDOW = 20_000;
/** A guest's proposal waits this long for the host's answer (ms) */
export const PROPOSAL_WINDOW = 20_000;
/**
 * The host waits this long at most for the karts of everybody loaded (ms); a guest
 * later than that starts late (the time left given when it is ready)
 */
export const READY_WAIT = 8000;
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
  /** The players racing (the host with them) */
  private total: number;

  constructor(guests: readonly string[], now: number) {
    this.waiting = new Set(guests);
    this.since = now;
    this.total = this.waiting.size + 1;
  }

  /** A guest's karts loaded */
  ready(id: string) {
    this.waiting.delete(id);
  }

  /** The host's own race ready */
  readyHost() {
    this.hostReady = true;
  }

  /** Still waited for */
  waits(id: string): boolean {
    return this.waiting.has(id);
  }

  /** A guest gone: not waited for (no more one of those racing) */
  drop(id: string) {
    if (this.waiting.delete(id)) {
      this.total = Math.max(1, this.total - 1);
    }
  }

  /** The players loaded so far (the host's own race one of them), of all racing */
  readies(): { n: number; of: number } {
    const loaded =
      this.total - 1 - this.waiting.size + (this.hostReady ? 1 : 0);
    return { n: loaded, of: this.total };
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

/** The host's clock read this many times at most (their best kept) */
const CLOCK_SAMPLES = 8;

/**
 * The host's clock as a guest reads it (the `time` messages): its own time sent,
 * the host's given back, the round trip's half taken as the way back. The reading
 * with the shortest round trip of the last ones kept (the least delayed: the most
 * exact), so the start falls at the same moment on every screen.
 */
export class HostClock {
  private readonly samples: { trip: number; offset: number }[] = [];

  /** A reading: sent at `sent` (our clock), the host's `host`, back at `now` */
  sample(sent: number, host: number, now: number) {
    const trip = now - sent;
    // (a reply to a reading lost long ago, or the clock gone back: ignored)
    if (trip < 0 || trip > 10_000) {
      return;
    }
    this.samples.push({ trip, offset: host + trip / 2 - now });
    if (this.samples.length > CLOCK_SAMPLES) {
      this.samples.shift();
    }
  }

  /** The host's clock minus ours (ms), or null before any reading */
  get offset(): number | null {
    let best: { trip: number; offset: number } | null = null;
    for (const sample of this.samples) {
      if (!best || sample.trip < best.trip) {
        best = sample;
      }
    }
    return best ? best.offset : null;
  }

  /** A time of the host's clock on ours, or null before any reading */
  toLocal(host: number): number | null {
    const offset = this.offset;
    return offset === null ? null : host - offset;
  }
}

/**
 * When a guest starts (our clock): at the host's time read on our clock, or else
 * `lead` ms from the « go »'s arrival (the host's estimate of the way)
 */
export function guestStart(
  go: { in: number; at: number },
  now: number,
  clock: HostClock
): number {
  return clock.toLocal(go.at) ?? now + go.in;
}
