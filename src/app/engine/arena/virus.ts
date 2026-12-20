import { ArenaMarker, OVER_KART, VirusHud } from "./arena-hud";
import { Color, Object3D } from "three";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  ArenaSyncLink,
  KartRings,
  VIRUS_COLOR,
  ahead,
  fleePoint,
  nearestOf,
  randomPoint,
  shiftWander,
} from "./arena-mode";
import {
  isNumber,
  readCounts,
  readKart,
  sentCounts,
  sentKart,
  stateOf,
} from "./arena-sync";
import { Puffs } from "./fx";
import { formatTime } from "./format";

/** The infected AIs go a bit faster (they would never catch anyone) */
const INFECTED_PACE = 1.06;
/** The healthy AIs flee an infected kart closer than this (map pixels) */
const FLEE_RANGE = 220;
const WANDER_TIME = 2500;
/** Slime drips off the infected karts this often (ms) */
const DRIP_EVERY = 260;
/**
 * A contact dodged (the scores' stat, read only): a contaminated kart came this close
 * to the healthy player (map px), then went this far without touching it
 */
const BRUSH = 12;
const CLEAR = 30;

/**
 * Virus: one kart is infected at the start; it infects the karts it touches, who play
 * with it. Everyone infected: the infected win; the time up with karts still healthy:
 * the survivors win. Online, the host contaminates; the guests follow.
 */
export class VirusMode implements ArenaMode {
  /** When each kart was infected (ms of the game) */
  private readonly infected = new Map<Racer, number>();
  private readonly rings: KartRings;
  private readonly puffs: Puffs;
  private readonly wander = new Map<Racer, { point: Point; until: number }>();
  private readonly green = new Color(0.55, 1, 0.5);
  private dripAt = 0;
  /** Patient zero, the karts each one contaminated (the scores, read only) */
  private first: Racer | null = null;
  private readonly spread = new Map<Racer, number>();
  /** The contaminated karts brushing past the player, the contacts it dodged */
  private readonly brushing = new Set<Racer>();
  private dodged = 0;

  constructor(private readonly host: ArenaHost) {
    this.rings = new KartRings(
      host.scene,
      host.heightAt,
      host.surface,
      host.player
    );
    this.puffs = new Puffs(host.scene);
  }

  private healthy(): Racer[] {
    return this.host.active().filter((racer) => !this.infected.has(racer));
  }

  tick(now: number) {
    if (this.infected.size === 0 && !this.host.follower) {
      // Patient zero: one of the AIs (the player starts healthy)
      const ais = this.host.racers.filter((racer) => racer.ai);
      const first = ais[Math.floor(Math.random() * ais.length)];
      if (first) {
        this.first = first;
        this.infect(first, now);
      }
    }
    this.watchContacts();
  }

  /** The contacts the healthy player dodged (counted only: no rule) */
  private watchContacts() {
    const player = this.host.player;
    if (this.infected.has(player) || player.outAt >= 0) {
      this.brushing.clear();
      return;
    }
    for (const racer of this.infected.keys()) {
      const d = Math.hypot(racer.x - player.x, racer.y - player.y);
      if (d < BRUSH) {
        this.brushing.add(racer);
      } else if (d > CLEAR && this.brushing.delete(racer)) {
        this.dodged++;
      }
    }
  }

  /** The nearest contaminated kart in play (map px), the player healthy; else null */
  danger(): number | null {
    const player = this.host.player;
    if (this.infected.size === 0 || this.infected.has(player)) {
      return null;
    }
    let best = Infinity;
    for (const racer of this.host.active()) {
      if (racer !== player && this.infected.has(racer)) {
        best = Math.min(
          best,
          Math.hypot(racer.x - player.x, racer.y - player.y)
        );
      }
    }
    return best === Infinity ? null : best;
  }

  private infect(racer: Racer, now: number, by: Racer | null = null) {
    if (by) {
      this.spread.set(by, (this.spread.get(by) ?? 0) + 1);
    }
    this.infected.set(racer, this.host.elapsed(now));
    this.shown(racer, now);
  }

  /** Contaminated: its ring, its slime, its pace, a sound */
  private shown(racer: Racer, now: number) {
    this.rings.set(racer, VIRUS_COLOR);
    if (racer.ai) {
      racer.ai.pace = INFECTED_PACE;
    }
    this.puffs.blast(
      now,
      racer.x,
      racer.y,
      this.host.heightAt(racer.x, racer.y),
      "slime",
      0.6
    );
    if (racer === this.host.player) {
      this.host.sound("bad");
    }
  }

  contact(a: Racer, b: Racer, now: number) {
    if (this.host.follower) {
      return;
    }
    const ia = this.infected.has(a);
    const ib = this.infected.has(b);
    if (ia !== ib) {
      this.infect(ia ? b : a, now, ia ? a : b);
    }
  }

  render(now: number) {
    // The infected karts are green, slime drips off them
    for (const racer of this.infected.keys()) {
      racer.design?.material.color.copy(this.green);
    }
    if (now - this.dripAt > DRIP_EVERY) {
      this.dripAt = now;
      for (const racer of this.infected.keys()) {
        const obj = racer.design?.obj;
        if (obj?.visible) {
          this.puffs.puff(
            now,
            "slime",
            [
              obj.position.x + (Math.random() - 0.5) * 3,
              obj.position.y + (Math.random() - 0.5) * 3,
              obj.position.z + 3,
            ],
            [0, 0, 0.004],
            0.8,
            0.001,
            700
          );
        }
      }
    }
    this.rings.render(now);
    this.puffs.render(now);
  }

  /** The infected hunt the nearest healthy kart, the healthy flee the infected */
  aiTarget(racer: Racer, now: number): Point {
    const healthy = this.healthy();
    if (this.infected.has(racer)) {
      const prey = nearestOf(racer, healthy);
      return prey ? ahead(prey, 14) : this.roam(racer, now);
    }
    const threat = nearestOf(
      racer,
      this.host.active().filter((other) => this.infected.has(other))
    );
    if (
      threat &&
      Math.hypot(threat.x - racer.x, threat.y - racer.y) < FLEE_RANGE
    ) {
      return fleePoint(racer, threat, this.host.arena);
    }
    return this.roam(racer, now);
  }

  private roam(racer: Racer, now: number): Point {
    let wander = this.wander.get(racer);
    if (
      !wander ||
      now > wander.until ||
      Math.hypot(wander.point.x - racer.x, wander.point.y - racer.y) < 12
    ) {
      wander = {
        point: randomPoint(this.host.arena, 0.75),
        until: now + WANDER_TIME,
      };
      this.wander.set(racer, wander);
    }
    return wander.point;
  }

  minimapColor(racer: Racer): string | null {
    return this.infected.has(racer) ? VIRUS_COLOR : null;
  }

  status(): string | null {
    const left = this.healthy().length;
    if (this.infected.has(this.host.player)) {
      return `Contaminé ! Plus que ${left} survivant${left > 1 ? "s" : ""}`;
    }
    return `${left} survivant${left > 1 ? "s" : ""} · évite le vert !`;
  }

  hud(): VirusHud {
    return {
      game: "virus",
      infected: this.infected.has(this.host.player),
      healthy: this.healthy().length,
      total: this.host.racers.length,
    };
  }

  /** A bubble over the infected karts in play (not the player's) */
  markers(): ArenaMarker[] {
    return this.host
      .active()
      .filter(
        (racer) => racer !== this.host.player && this.infected.has(racer)
      )
      .map((racer) => ({
        kind: "virus" as const,
        x: racer.x,
        y: racer.y,
        z: OVER_KART,
        label: "",
      }));
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: this.infected.has(racer) ? "contaminé" : "sain",
      color: this.infected.has(racer) ? VIRUS_COLOR : undefined,
    }));
  }

  /** Everyone infected */
  over(): boolean {
    return this.infected.size > 0 && this.healthy().length === 0;
  }

  /** The healthy first, then the last infected first */
  private ranking(): Racer[] {
    return [...this.host.racers].sort(
      (a, b) =>
        (this.infected.get(b) ?? Infinity) - (this.infected.get(a) ?? Infinity)
    );
  }

  outcome(timeUp: boolean): ArenaOutcome {
    const playerInfected = this.infected.has(this.host.player);
    let title = "Contaminé…";
    if (!timeUp || this.healthy().length === 0) {
      title = "Victoire des contaminés !";
    } else if (playerInfected) {
      title = "Les survivants l'emportent";
    } else {
      title = "Tu as survécu !";
    }
    const scores = new Map(
      this.host.racers.map((racer) => {
        const at = this.infected.get(racer);
        return [racer, at === undefined ? "Sain" : formatTime(at)];
      })
    );
    const facts = new Map(
      this.host.racers.map((racer) => [
        racer,
        {
          infectedAt: this.infected.get(racer),
          patientZero: racer === this.first,
          infections: this.spread.get(racer) ?? 0,
        },
      ])
    );
    return {
      title,
      ranking: this.ranking(),
      scores,
      facts,
      stat: this.dodged,
    };
  }

  /** The contaminated (when: ms of the game), patient zero, each one's contaminations */
  snapshot(link: ArenaSyncLink): unknown {
    return {
      i: sentCounts(link, this.infected),
      z: sentKart(link, this.first),
      s: sentCounts(link, this.spread),
    };
  }

  follow(value: unknown, link: ArenaSyncLink, now: number) {
    const state = stateOf(value);
    const infected = readCounts(link, state?.["i"]);
    const spread = readCounts(link, state?.["s"]);
    if (!state || !infected || !spread) {
      return;
    }
    for (const [racer, at] of infected) {
      if (isNumber(at) && !this.infected.has(racer)) {
        this.infected.set(racer, at);
        this.shown(racer, now);
      }
    }
    this.first = readKart(link, state["z"]);
    this.spread.clear();
    for (const [racer, count] of spread) {
      this.spread.set(racer, count);
    }
  }

  shift(_pausedAt: number, waited: number) {
    this.dripAt += waited;
    shiftWander(this.wander, waited);
    this.puffs.shift(waited);
  }

  /** The green ring under the contaminated, their slime */
  samples(): Object3D[] {
    return [this.rings.sample(), ...this.puffs.samples()];
  }

  dispose() {
    this.rings.dispose();
    this.puffs.dispose();
  }
}
