import { Racer } from "../../models/racer";
import { ArenaFacts } from "../../models/raceResult";
import { ArenaSyncLink } from "../../arena/arena-mode";
import { PaintMode } from "../../arena/paint";
import { PaintGrid } from "../../arena/paint-grid";
import {
  ArenaEndRow,
  ArenaKart,
  ArenaMessage,
  PAINT_CELLS_MAX,
} from "../../multi/multi-protocol";
import { BattleEnd, HubBattle } from "./hub-battle";

/**
 * An arena's game run together (an online party), the network's side of it: the
 * HOST runs the game as alone (its AIs, the objects, the rules: hub-battle.ts and
 * its ArenaMode), and tells the guests ~10 times a second what it is (`arena`:
 * each kart's hearts and knock-out, the game's own state: who has the bomb, the
 * contaminated, the zone and its points, the flags and the scores...). The
 * Peinture's floor goes apart (`paint`): the cells changed since the last time, and
 * now and then a band of the grid (a message lost, a guest back: all of it found
 * again in a few seconds). Its end, its scores: the host's (`arena-end`), the same
 * for all.
 *
 * A GUEST follows: its game decides nothing (its ArenaMode `follower`), its karts'
 * hearts and knock-outs, the game's state, its end come from the host.
 */

/** The game's state told this often (ms) */
export const ARENA_EVERY = 100;
/** The Peinture: the cells changed told this often (ms), a band of rows this often */
const PAINT_EVERY = 100;
const BAND_EVERY = 500;
/** The rows of a band (a character a cell: 1 KB for a grid of 128) */
export const BAND_ROWS = 8;

/** The characters of the cells as sent (6 bits each) */
const CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const VALUE = new Map([...CHARS].map((char, i) => [char, i]));

/** The kart ids of the race together */
export interface ArenaIds {
  idOf(racer: Racer): string | undefined;
  racerOf(id: string): Racer | undefined;
}

/** The cells changed as sent: 4 characters each (its index's three, its value) */
export function encodeCells(grid: PaintGrid, cells: readonly number[]): string {
  let text = "";
  for (const i of cells) {
    text +=
      CHARS[(i >> 12) & 63] +
      CHARS[(i >> 6) & 63] +
      CHARS[i & 63] +
      CHARS[grid.valueAt(i) & 63];
  }
  return text;
}

/** A band of rows as sent: a character a cell */
export function encodeBand(grid: PaintGrid, row: number): string {
  const from = row * grid.size;
  const to = Math.min(grid.owner.length, (row + BAND_ROWS) * grid.size);
  let text = "";
  for (let i = from; i < to; i++) {
    text += CHARS[grid.valueAt(i) & 63];
  }
  return text;
}

/** The cells received put on the grid; false: broken */
export function applyPaint(
  grid: PaintGrid,
  message: Extract<ArenaMessage, { t: "paint" }>
): boolean {
  const { c } = message;
  if (message.r === undefined) {
    for (let k = 0; k + 3 < c.length; k += 4) {
      const a = VALUE.get(c[k]);
      const b = VALUE.get(c[k + 1]);
      const d = VALUE.get(c[k + 2]);
      const v = VALUE.get(c[k + 3]);
      if (
        a === undefined ||
        b === undefined ||
        d === undefined ||
        v === undefined
      ) {
        return false;
      }
      grid.put((a << 12) | (b << 6) | d, v);
    }
    return true;
  }
  const from = message.r * grid.size;
  for (let k = 0; k < c.length && from + k < grid.owner.length; k++) {
    const v = VALUE.get(c[k]);
    if (v === undefined) {
      return false;
    }
    grid.put(from + k, v);
  }
  return true;
}

/**
 * The online party over in the middle of a game together (its host gone, closed,
 * this player left): a race is finished alone; a guest's arena game stops, back to
 * the island — its game was the host's (the knock-outs, the bomb, the scores), alone
 * it would end at once, its rivals gone. Over already (its scores shown): kept.
 */
export function afterPartyEnd(game: {
  arena: boolean;
  /** Une course de coupe : elle s'arrête avec la partie */
  cup?: boolean;
  host: boolean;
  over: boolean;
}): "solo" | "island" {
  if (game.cup) {
    return "island";
  }
  return game.arena && !game.host && !game.over ? "island" : "solo";
}

export class HubOnlineArena {
  readonly link: ArenaSyncLink;
  private stateAt = -Infinity;
  private paintAt = -Infinity;
  private bandAt = -Infinity;
  private band = 0;
  private ended = false;

  constructor(
    readonly battle: HubBattle,
    private readonly ids: ArenaIds,
    /** This side hosts the party: it decides */
    readonly host: boolean
  ) {
    this.link = {
      id: (racer) => ids.idOf(racer),
      racer: (id) => ids.racerOf(id),
    };
    battle.follower = !host;
    if (host) {
      this.grid?.track();
    }
  }

  /** The Peinture's floor (none: another game) */
  get grid(): PaintGrid | null {
    const game = this.battle.game;
    return game instanceof PaintMode ? game.grid : null;
  }

  /**
   * The host, each step: what to tell the guests now (the game's state, the paint),
   * its end once (`arena-end`, after its last state)
   */
  step(now: number): ArenaMessage[] {
    if (!this.host || this.ended) {
      return [];
    }
    const messages: ArenaMessage[] = [];
    const battle = this.battle;
    const started = battle.started(now);
    // (Destruction: a kart sent spinning: told at once, it spins on its own side)
    const news = battle.game?.news?.() ?? false;
    if (started && (news || now - this.stateAt >= ARENA_EVERY - 1)) {
      this.stateAt = now;
      messages.push(this.state(now));
    }
    const grid = this.grid;
    if (grid && started) {
      if (now - this.paintAt >= PAINT_EVERY - 1) {
        this.paintAt = now;
        messages.push(...this.changes(grid));
      }
      if (now - this.bandAt >= BAND_EVERY - 1) {
        this.bandAt = now;
        messages.push({
          t: "paint",
          r: this.band,
          c: encodeBand(grid, this.band),
        });
        this.band = (this.band + BAND_ROWS) % grid.size;
      }
    }
    const end = battle.result ? this.end() : null;
    if (end) {
      // (its last state first: the knock-outs, the scores as they end)
      messages.push(this.state(now), ...(grid ? this.changes(grid) : []), end);
      this.ended = true;
    }
    return messages;
  }

  /** The game now: each kart's hearts and knock-out, the game's own state */
  state(now: number): ArenaMessage {
    const karts: ArenaKart[] = [];
    for (const racer of this.battle.racers) {
      const id = this.ids.idOf(racer);
      if (id) {
        karts.push([
          id,
          racer.hearts,
          Math.round(racer.outAt),
          racer.hitsGiven,
          racer.knockOutsGiven,
        ]);
      }
    }
    const g = this.battle.game?.snapshot?.(this.link, now);
    return g === undefined || g === null
      ? { t: "arena", k: karts }
      : { t: "arena", k: karts, g };
  }

  /** The Peinture's cells changed since the last time, in messages short enough */
  private changes(grid: PaintGrid): ArenaMessage[] {
    const cells = grid.changes();
    const messages: ArenaMessage[] = [];
    for (let k = 0; k < cells.length; k += PAINT_CELLS_MAX) {
      messages.push({
        t: "paint",
        c: encodeCells(grid, cells.slice(k, k + PAINT_CELLS_MAX)),
      });
    }
    return messages;
  }

  /** The whole floor, band by band (a guest back) */
  fullPaint(): ArenaMessage[] {
    const grid = this.grid;
    if (!grid) {
      return [];
    }
    const messages: ArenaMessage[] = [];
    for (let row = 0; row < grid.size; row += BAND_ROWS) {
      messages.push({ t: "paint", r: row, c: encodeBand(grid, row) });
    }
    return messages;
  }

  /** The end as the host decided it, as sent (null: not over) */
  private end(): ArenaMessage | null {
    const ending = this.battle.ending;
    if (!ending) {
      return null;
    }
    const rows: ArenaEndRow[] = [];
    for (const racer of ending.ranking) {
      const id = this.ids.idOf(racer);
      if (!id) {
        continue;
      }
      const score = ending.scores?.get(racer);
      const facts = ending.facts.get(racer) ?? {};
      rows.push(
        score === undefined
          ? { id, h: racer.hearts, f: facts }
          : { id, s: score, h: racer.hearts, f: facts }
      );
    }
    return {
      t: "arena-end",
      e: {
        rows,
        timeUp: ending.timeUp,
        ...(ending.teams ? { teams: ending.teams } : {}),
      },
    };
  }

  /** A guest: the host's message, at this step */
  receive(message: ArenaMessage, now: number) {
    if (this.host) {
      return;
    }
    const battle = this.battle;
    switch (message.t) {
      case "arena": {
        if (battle.result) {
          return;
        }
        for (const [id, hearts, outAt, hits, kos] of message.k) {
          const racer = this.ids.racerOf(id);
          if (racer) {
            battle.followKart(racer, hearts, outAt, hits, kos, now);
          }
        }
        if (message.g !== undefined) {
          battle.game?.follow?.(message.g, this.link, now);
        }
        break;
      }
      case "paint": {
        const grid = this.grid;
        if (grid) {
          applyPaint(grid, message);
        }
        break;
      }
      case "arena-end": {
        const ranking: Racer[] = [];
        const scores = new Map<Racer, string>();
        const facts = new Map<Racer, ArenaFacts>();
        for (const row of message.e.rows) {
          const racer = this.ids.racerOf(row.id);
          if (!racer || ranking.includes(racer)) {
            continue;
          }
          ranking.push(racer);
          racer.hearts = row.h;
          facts.set(racer, row.f);
          if (row.s !== undefined) {
            scores.set(racer, row.s);
          }
        }
        const end: BattleEnd = {
          ranking,
          scores: scores.size > 0 ? scores : null,
          facts,
          timeUp: message.e.timeUp,
          ...(message.e.teams ? { teams: message.e.teams } : {}),
        };
        battle.finishFrom(end, now);
        break;
      }
    }
  }
}
