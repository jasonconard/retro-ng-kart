import { Racer } from "../../models/racer";
import { createAi } from "../../race/starting-grid";
import { KartSample } from "../../multi/kart-buffer";
import {
  AiKart,
  KartState,
  RaceProgress,
  RaceSetup,
  ResumeMessage,
  inGame,
} from "../../multi/multi-protocol";
import { cupOrder } from "../../multi/multi-cup";
import { RemotePlayer } from "../../multi/multi-session";
import { HubRace } from "./hub-race";

/**
 * A race of the island run together (an online party), the hub's side of it: which
 * kart is whose (the grid's ids), the karts driven elsewhere placed where their
 * states say (KartBuffer: a little in the past, smooth) with their progress; on the
 * host, its AIs' states for the others, the kart of a guest lost driven by an AI
 * until it is back (then let go where it is: the guest's kart put there, its
 * place, its way, its progress told: `resume`); anyone gone back to the island out
 * of the race. An arena's game (its settings' `arena`): a player gone back to the
 * island leaves its kart to the host's AI too (its team, the bomb it holds, the
 * game go on), on every side. A cup's race too: its kart keeps its points.
 */

/** What the online race needs of the party (MultiService) */
export interface OnlineParty {
  buffer(id: string):
    | {
        sample(now: number, out: KartSample): boolean;
        clear(): void;
        readonly empty: boolean;
      }
    | undefined;
  progressOf(id: string): RaceProgress | null;
  players(): readonly RemotePlayer[];
  /** L'hôte : ce joueur a quitté la coupe (il court peut-être ailleurs) */
  cup?: { quit(id: string): boolean };
}

/** The players are checked this often (physics steps) */
const WATCH_TICKS = 15;
/** A player not there yet once the start is given: waited for as many checks (~20 s) */
const LATE_CHECKS = 80;

export class HubOnlineRace {
  /** Each kart's id on the grid (the player's own too) */
  readonly ids = new Map<Racer, string>();
  /** Where each kart driven elsewhere is drawn now */
  private readonly views = new Map<Racer, KartSample>();
  private ticks = 0;
  /** The players seen in the race; the others' checks without them since its start */
  private readonly seen = new Set<string>();
  private readonly late = new Map<string, number>();
  /** An arena's game, a cup: a player's kart stays when it leaves, an AI drives it */
  readonly keeps: boolean;

  constructor(
    readonly setup: RaceSetup,
    /** This player's id */
    readonly me: string,
    /** This player hosts the party: the AIs are its own */
    readonly host: boolean,
    private readonly party: OnlineParty
  ) {
    const { arena, cup } = setup.settings;
    this.keeps = arena !== undefined || cup === true;
  }

  /** The kart of an id on the grid (none: gone) */
  racerOf(id: string): Racer | undefined {
    for (const [racer, other] of this.ids) {
      if (other === id) {
        return racer;
      }
    }
    return undefined;
  }

  /** Is the kart a player's (not an AI) */
  human(racer: Racer): boolean {
    const id = this.ids.get(racer);
    return !!id && this.setup.grid.some((slot) => slot.id === id && !slot.ai);
  }

  /**
   * Each step, after the race's: the karts driven elsewhere where their states put
   * them (their last place before as the previous one: the drawing goes smoothly
   * from one to the other), their progress
   */
  follow(race: HubRace, now: number) {
    for (const [racer, remote] of race.remotes) {
      const id = this.ids.get(racer);
      if (!id) {
        continue;
      }
      const at = this.sample(racer, now);
      if (at) {
        racer.prevX = racer.x;
        racer.prevY = racer.y;
        racer.prevRotation = racer.rotation;
        racer.prevH = racer.h;
        racer.x = at.x;
        racer.y = at.y;
        racer.h = at.z;
        racer.rotation = at.rotation;
        racer.angle = (at.rotation * Math.PI) / 180;
        racer.speed = at.speed;
      }
      const progress = this.party.progressOf(id);
      if (progress) {
        remote.progress = progress[0];
        remote.finish = progress[1] >= 0 ? progress[1] : null;
      }
    }
  }

  /** A kart driven elsewhere as drawn at `now`, null: nothing heard yet */
  sample(racer: Racer, now: number): KartSample | null {
    const id = this.ids.get(racer);
    const buffer = id ? this.party.buffer(id) : undefined;
    let view = this.views.get(racer);
    if (!view) {
      view = { x: 0, y: 0, z: 0, rotation: 0, speed: 0, turn: 0, flags: 0 };
      this.views.set(racer, view);
    }
    return buffer?.sample(now, view) ? view : null;
  }

  /**
   * A race's player not in it: back on the island (seen there before), or never come.
   * Its island still loads after ours: its kart waits for it on the grid
   */
  private isGone(id: string, race: HubRace): boolean {
    if (this.seen.has(id)) {
      return true;
    }
    if (race.waiting) {
      return false;
    }
    const checks = (this.late.get(id) ?? 0) + 1;
    this.late.set(id, checks);
    return checks > LATE_CHECKS;
  }

  /**
   * The players followed (every few steps): a player back on the island leaves the
   * race (its kart to drop); on the host, a guest lost has its kart driven by an
   * AI; back, the AI lets it go where it is (`back`: told, with where: the guest's
   * kart put there, the others' views of it waiting there), drawn there until the
   * guest's states come
   */
  watch(
    race: HubRace,
    back?: (racer: Racer, resume: ResumeMessage) => void,
    /** The race's clock now (an arena's: a player off the game once it started) */
    now?: number
  ): Racer[] {
    if (++this.ticks % WATCH_TICKS !== 0) {
      return [];
    }
    const players = this.party.players();
    const gone: Racer[] = [];
    for (const racer of race.racers) {
      const id = this.ids.get(racer);
      if (racer === race.player || !id || !this.human(racer)) {
        continue;
      }
      const player = players.find((p) => p.id === id);
      const quit = this.setup.settings.cup && this.party.cup?.quit(id);
      const here = !!player && inGame(player.presence) && !quit;
      if (here) {
        this.seen.add(id);
      } else if (player && !this.keeps) {
        if (this.isGone(id, race)) {
          gone.push(racer);
        }
        continue;
      }
      if (!this.host) {
        continue;
      }
      const buffer = this.party.buffer(id);
      // (an arena's: its player gone back to the island too, once the game is on;
      // before, it may not be there yet)
      const on = now === undefined ? !race.waiting : race.started(now);
      const lost = !player || (this.keeps && !here && on);
      if (lost && race.remotes.has(racer)) {
        // (lost: the host's AI drives its kart, its old states dropped)
        buffer?.clear();
        race.takeOver(racer, createAi(1, 2));
      } else if (here && racer.ai && !race.remotes.has(racer)) {
        const resume = this.resumeOf(race, id, racer);
        // (the states it sent before are not where its kart is now)
        buffer?.clear();
        race.giveBack(racer);
        back?.(racer, resume);
      }
    }
    return gone;
  }

  /** Une coupe, chez l'hôte : l'ordre d'arrivée, dès qu'il est connu */
  cupOrder(race: HubRace, now: number): string[] | null {
    if (!race.started(now)) {
      return null;
    }
    const karts = race.racers.map((racer) => ({
      id: this.ids.get(racer) ?? "",
      human: this.human(racer) && !racer.ai,
      finish: race.remotes.get(racer)?.finish ?? racer.finishTime,
      progress: race.progressOf(racer),
    }));
    return cupOrder(karts, now - race.startTime);
  }

  /** A guest's kart as the host's AI leaves it: its place, its way, its speed, its race */
  resumeOf(race: HubRace, id: string, racer: Racer): ResumeMessage {
    // (as it is: one message, the guest's kart exactly where the host's is)
    return {
      t: "resume",
      id,
      s: [racer.x, racer.y, ((racer.rotation % 360) + 360) % 360, racer.speed],
      r: [
        race.progressOf(racer),
        racer.finishTime === null ? -1 : racer.finishTime,
      ],
    };
  }

  /**
   * A guest: its kart put where the host's AI left it (the host's `resume`), its
   * view's previous place there too (no glide from the old one)
   */
  resume(race: HubRace, resume: ResumeMessage, now: number) {
    if (resume.id === this.me) {
      race.resume(race.player, resume.s, resume.r, now);
    }
  }

  /**
   * The host's AIs (and the karts it drives for the guests lost) as the others get
   * them: `state` packs a kart's state as drawn
   */
  aiKarts(race: HubRace, state: (racer: Racer) => KartState): AiKart[] {
    const karts: AiKart[] = [];
    for (const racer of race.racers) {
      const id = this.ids.get(racer);
      if (!id || !racer.ai || race.remotes.has(racer)) {
        continue;
      }
      karts.push({
        id,
        s: state(racer),
        r: [
          Math.round(race.progressOf(racer) * 1000) / 1000,
          racer.finishTime === null ? -1 : Math.round(racer.finishTime),
        ],
      });
    }
    return karts;
  }

  /** A kart out of the race: forgotten */
  forget(racer: Racer) {
    this.ids.delete(racer);
    this.views.delete(racer);
  }
}
