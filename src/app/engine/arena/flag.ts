import { ArenaMarker, FlagHud, OVER_KART, metres } from "./arena-hud";
import {
  AdditiveBlending,
  CircleGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
} from "three";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "../world/lowpoly";
import { aboveObject } from "../world/antigravity-place";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  ArenaSyncLink,
  KartRings,
  MinimapMarker,
  TEAM_COLORS,
  ahead,
  hex,
  nearestOf,
  startOf,
} from "./arena-mode";
import {
  isNumber,
  readCounts,
  readKart,
  readTime,
  sentCounts,
  sentKart,
  sentTime,
  stateOf,
  tenth,
} from "./arena-sync";
import { Puffs } from "./fx";
import { ArenaTeams, TEAM_NAMES } from "./teams";

/** Captures to win */
export const FLAG_CAPTURES = 3;
/** A base's radius, how close a kart takes a flag (map pixels) */
const BASE_RADIUS = 18;
const PICK = 9;
/** A dropped flag goes back to its base after this (ms); its dropper can't take it
 * again before this */
const RETURN_TIME = 8000;
const DROP_COOLDOWN = 1200;
/** Defenders chase the enemies closer than this to their base (map pixels) */
const GUARD_RANGE = 170;
/** Enemies this close to the player carrying the flag: chasing it (the HUD's alert) */
const CHASE_RANGE = 90;
/**
 * A carrier whose own flag is away can't score: it circles its base this far out
 * (map px), a lap in this long (ms), until its flag is back; it goes for its own
 * flag lying this close to it (its team's touch sends it home)
 */
const WAIT_RADIUS = 36;
const WAIT_LAP = 9000;
const FETCH_RANGE = 160;

interface Flag {
  team: number;
  home: Point;
  x: number;
  y: number;
  carrier: Racer | null;
  /** -1: at its base */
  droppedAt: number;
  droppedBy: Racer | null;
  mesh: Mesh;
}

/**
 * Capture the flag: two teams (blue: the player's), a base and a flag each. Take the
 * enemies' flag and bring it to your base, your own flag there (the classic rule: while
 * the enemies hold yours, you can't score; the carrier waits by its base); hit by an
 * object or bumped by an enemy, the carrier drops it (back to its base after a while,
 * or at once when one of its team touches it: the way out when each team holds the
 * other's flag). The first team to 3 captures wins (or the most at the time limit).
 * Online, the host moves the flags and counts the captures; the guests follow.
 */
export class FlagMode implements ArenaMode {
  /** Blues (the player's) and reds, 4 against 4 (teams.ts: shared with Peinture) */
  private readonly teams: ArenaTeams;
  private readonly flags: Flag[];
  private readonly scores = [0, 0];
  private readonly captures = new Map<Racer, number>();
  /** Its own flag brought back home by the player (counted only) */
  private returned = 0;
  private readonly pads: Mesh[] = [];
  private readonly rings: KartRings;
  private readonly puffs: Puffs;

  constructor(private readonly host: ArenaHost) {
    // The teams alternate in the karts' order (the player first: blue; online: the
    // grid's, the players spread over both)
    this.teams = new ArenaTeams(host.racers, host.order);
    this.rings = new KartRings(
      host.scene,
      host.heightAt,
      host.surface,
      host.player
    );
    this.teams.paint(this.rings);
    this.puffs = new Puffs(host.scene);
    this.flags = host.bases.map((home, team) => {
      const b = new LowPolyBuilder(() => 0, 31 + team);
      b.add({
        type: "banner",
        x: 0,
        y: 0,
        color: TEAM_COLORS[team],
        scale: 0.75,
      });
      const mesh = b.mesh() ?? new Mesh();
      host.scene.add(mesh);
      // Its base: a pad of its color
      const ground = host.heightAt(home.x, home.y) + 0.25;
      const pad = new Mesh(
        new CircleGeometry(BASE_RADIUS, 24),
        new MeshBasicMaterial({
          color: hex(TEAM_COLORS[team]),
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        })
      );
      pad.position.set(home.x, -home.y, ground);
      const ring = new Mesh(
        new RingGeometry(BASE_RADIUS - 2, BASE_RADIUS, 32),
        new MeshBasicMaterial({
          color: hex(TEAM_COLORS[team]),
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          side: DoubleSide,
          blending: AdditiveBlending,
        })
      );
      ring.position.set(home.x, -home.y, ground + 0.1);
      host.scene.add(pad, ring);
      this.pads.push(pad, ring);
      return {
        team,
        home,
        x: home.x,
        y: home.y,
        carrier: null,
        droppedAt: -1,
        droppedBy: null,
        mesh,
      };
    });
  }

  private teamOf(racer: Racer): number {
    return this.teams.teamOf(racer);
  }

  tick(now: number) {
    // (a guest: the host's flags, its captures)
    if (this.host.follower) {
      return;
    }
    for (const flag of this.flags) {
      const carrier = flag.carrier;
      if (carrier) {
        if (carrier.outAt >= 0) {
          this.drop(flag, now);
          continue;
        }
        flag.x = carrier.x;
        flag.y = carrier.y;
        const team = this.teamOf(carrier);
        const base = this.host.bases[team];
        if (
          this.atHome(this.flags[team]) &&
          Math.hypot(carrier.x - base.x, carrier.y - base.y) < BASE_RADIUS
        ) {
          // Captured (its own flag at home): a point, the flag back to its base
          this.scores[team]++;
          this.captures.set(carrier, (this.captures.get(carrier) ?? 0) + 1);
          this.home(flag);
          this.captured(team, now);
        }
        continue;
      }
      if (flag.droppedAt >= 0 && now - flag.droppedAt > RETURN_TIME) {
        this.home(flag);
      }
      for (const racer of this.host.active()) {
        if (Math.hypot(racer.x - flag.x, racer.y - flag.y) > PICK) {
          continue;
        }
        if (this.teamOf(racer) === flag.team) {
          // Its own team touches it where it was dropped: back home
          if (flag.droppedAt >= 0) {
            if (racer === this.host.player) {
              this.returned++;
            }
            this.home(flag);
          }
          continue;
        }
        const cooling =
          racer === flag.droppedBy && now - flag.droppedAt < DROP_COOLDOWN;
        if (!cooling && racer.spinUntil < now && !this.carrying(racer)) {
          flag.carrier = racer;
          if (racer === this.host.player) {
            this.host.sound("good");
          }
          break;
        }
      }
    }
  }

  /** A capture: its burst on the base, a sound */
  private captured(team: number, now: number) {
    const base = this.host.bases[team];
    this.puffs.blast(
      now,
      base.x,
      base.y,
      this.host.heightAt(base.x, base.y),
      "fire",
      1.4
    );
    this.host.sound(team === this.teamOf(this.host.player) ? "good" : "bad");
  }

  /** At its base: neither carried nor lying where it was dropped */
  private atHome(flag: Flag): boolean {
    return !flag.carrier && flag.droppedAt < 0;
  }

  private carrying(racer: Racer): boolean {
    return this.flags.some((flag) => flag.carrier === racer);
  }

  /** The pilots' tags: ⚑ over a carrier (no allocation: each frame) */
  carries(racer: Racer): boolean {
    for (const flag of this.flags) {
      if (flag.carrier === racer) {
        return true;
      }
    }
    return false;
  }

  /** The pilots' tags: its team's colour */
  teamColor(racer: Racer): string {
    return TEAM_COLORS[this.teamOf(racer)];
  }

  private home(flag: Flag) {
    flag.carrier = null;
    flag.x = flag.home.x;
    flag.y = flag.home.y;
    flag.droppedAt = -1;
    flag.droppedBy = null;
  }

  private drop(flag: Flag, now: number) {
    const carrier = flag.carrier;
    flag.carrier = null;
    flag.droppedAt = now;
    flag.droppedBy = carrier;
    if (carrier === this.host.player) {
      this.host.sound("bad");
    }
  }

  /** Bumped by an enemy: the carrier drops the flag */
  contact(a: Racer, b: Racer, now: number) {
    if (this.host.follower || this.teamOf(a) === this.teamOf(b)) {
      return;
    }
    for (const flag of this.flags) {
      if (flag.carrier === a || flag.carrier === b) {
        this.drop(flag, now);
      }
    }
  }

  /** Hit by an object: drops it too */
  hit(racer: Racer, _by: Racer | null, now: number) {
    if (this.host.follower) {
      return;
    }
    for (const flag of this.flags) {
      if (flag.carrier === racer) {
        this.drop(flag, now);
      }
    }
  }

  render(now: number) {
    for (const flag of this.flags) {
      const obj = flag.carrier?.design?.obj;
      if (obj) {
        aboveObject(obj, 1, flag.mesh.position);
        flag.mesh.quaternion.copy(obj.quaternion);
      } else {
        const ground = this.host.heightAt(flag.x, flag.y);
        if (
          !this.host.surface?.place(flag.mesh, flag.x, flag.y, ground, 0, true)
        ) {
          flag.mesh.position.set(flag.x, -flag.y, ground);
          flag.mesh.quaternion.identity();
        }
      }
      flag.mesh.rotateZ(now / 900);
    }
    this.rings.render(now);
    this.puffs.render(now);
  }

  /**
   * The carrier goes home (its own flag away: it fetches it lying near, else circles
   * its base, ready to score); the others: chase the enemy carrying their flag, bring
   * theirs back, then half of each team attacks (the enemy flag), half defends
   */
  aiTarget(racer: Racer, now: number): Point {
    const team = this.teamOf(racer);
    const own = this.flags[team];
    const enemy = this.flags[1 - team];
    const base = this.host.bases[team];
    if (enemy.carrier === racer) {
      if (this.atHome(own)) {
        return base;
      }
      if (
        !own.carrier &&
        Math.hypot(own.x - racer.x, own.y - racer.y) < FETCH_RANGE
      ) {
        return own;
      }
      return this.waitSpot(team, racer, now);
    }
    if (own.carrier) {
      return ahead(own.carrier);
    }
    if (own.droppedAt >= 0) {
      return own;
    }
    const mates = this.teams.members(team);
    const attacker = mates.indexOf(racer) % 2 === 0;
    const enemies = this.host
      .active()
      .filter((other) => this.teamOf(other) !== team);
    if (attacker) {
      if (enemy.carrier) {
        // Escort: after the enemy closest to the carrier
        const threat = nearestOf(enemy.carrier, enemies);
        return threat ? ahead(threat) : base;
      }
      return enemy;
    }
    const intruder = nearestOf(base, enemies);
    if (
      intruder &&
      Math.hypot(intruder.x - base.x, intruder.y - base.y) < GUARD_RANGE
    ) {
      return ahead(intruder);
    }
    const { arena } = this.host;
    return {
      x: base.x + (arena.x - base.x) * 0.25,
      y: base.y + (arena.y - base.y) * 0.25,
    };
  }

  /**
   * Round its base (WAIT_RADIUS), a little ahead of the carrier on its circle (it
   * keeps rolling: never parked), each team its own way round
   */
  private waitSpot(team: number, racer: Racer, now: number): Point {
    const base = this.host.bases[team];
    const turn = team === 0 ? 1 : -1;
    const at = Math.atan2(racer.y - base.y, racer.x - base.x);
    const lap = (now / WAIT_LAP) * Math.PI * 2;
    const angle = at + turn * (0.9 + 0.1 * Math.sin(lap));
    return {
      x: base.x + Math.cos(angle) * WAIT_RADIUS,
      y: base.y + Math.sin(angle) * WAIT_RADIUS,
    };
  }

  minimapColor(racer: Racer): string | null {
    return TEAM_COLORS[this.teamOf(racer)];
  }

  /** The bases, the flags (with their carriers) */
  minimapMarkers(): MinimapMarker[] {
    return [
      ...this.host.bases.map((base, team) => ({
        x: base.x,
        y: base.y,
        kind: "base" as const,
        color: TEAM_COLORS[team],
      })),
      ...this.flags.map((flag) => ({
        x: flag.x,
        y: flag.y,
        kind: "flag" as const,
        color: TEAM_COLORS[flag.team],
      })),
    ];
  }

  status(): string | null {
    const score = `Bleus ${this.scores[0]} – ${this.scores[1]} Rouges`;
    if (!this.carrying(this.host.player)) {
      return score;
    }
    return this.atHome(this.flags[this.teamOf(this.host.player)])
      ? `${score} · ramène le drapeau !`
      : `${score} · récupère ton drapeau d'abord !`;
  }

  hud(): FlagHud {
    const player = this.host.player;
    const team = this.teamOf(player);
    const base = this.host.bases[team];
    const own = this.flags.find((flag) => flag.team === team);
    const carrying = this.carrying(player);
    const chasers = carrying
      ? this.host
          .active()
          .filter(
            (racer) =>
              this.teamOf(racer) !== team &&
              Math.hypot(racer.x - player.x, racer.y - player.y) < CHASE_RANGE
          ).length
      : 0;
    return {
      game: "flag",
      scores: [this.scores[team], this.scores[1 - team]],
      target: FLAG_CAPTURES,
      carrying,
      stolen: !!own?.carrier,
      dropped: !!own && !own.carrier && own.droppedAt >= 0,
      blocked: carrying && !!own && !this.atHome(own),
      baseDistance: Math.hypot(base.x - player.x, base.y - player.y),
      chasers,
    };
  }

  /** The player's base (its distance, kept on the edge), the enemies' flag */
  markers(): ArenaMarker[] {
    const player = this.host.player;
    const team = this.teamOf(player);
    const base = this.host.bases[team];
    const marks: ArenaMarker[] = [
      {
        kind: "base",
        x: base.x,
        y: base.y,
        z: 10,
        label: `Ta base · ${metres(Math.hypot(base.x - player.x, base.y - player.y))}`,
        edge: true,
      },
    ];
    const enemy = this.flags.find((flag) => flag.team !== team);
    if (enemy && enemy.carrier !== player) {
      marks.push({
        kind: "flag",
        x: enemy.x,
        y: enemy.y,
        z: enemy.carrier ? OVER_KART + 4 : 14,
        label: "",
      });
    }
    return marks;
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: this.carrying(racer)
        ? "drapeau"
        : `${this.captures.get(racer) ?? 0} prise`,
      color: TEAM_COLORS[this.teamOf(racer)],
    }));
  }

  over(): boolean {
    return this.scores.some((score) => score >= FLAG_CAPTURES);
  }

  /** The winning team first, each by its captures */
  private ranking(): Racer[] {
    const winner = this.scores[0] >= this.scores[1] ? 0 : 1;
    return [...this.host.racers].sort(
      (a, b) =>
        Number(this.teamOf(b) === winner) - Number(this.teamOf(a) === winner) ||
        (this.captures.get(b) ?? 0) - (this.captures.get(a) ?? 0)
    );
  }

  outcome(): ArenaOutcome {
    const mine = this.teamOf(this.host.player);
    let title = "Égalité";
    if (this.scores[0] !== this.scores[1]) {
      const winner = this.scores[0] > this.scores[1] ? 0 : 1;
      title =
        winner === mine
          ? `Victoire des ${TEAM_NAMES[winner]} !`
          : `Les ${TEAM_NAMES[winner]} gagnent`;
    }
    const scores = new Map(
      this.host.racers.map((racer) => [
        racer,
        `${TEAM_NAMES[this.teamOf(racer)]} · ${this.captures.get(racer) ?? 0}`,
      ])
    );
    const facts = new Map(
      this.host.racers.map((racer) => [
        racer,
        { team: this.teamOf(racer), captures: this.captures.get(racer) ?? 0 },
      ])
    );
    return {
      title,
      ranking: this.ranking(),
      scores,
      facts,
      stat: this.returned,
      teams: [this.scores[0], this.scores[1]],
    };
  }

  /** Each flag (its carrier, where it is, dropped when, by whom), the scores */
  snapshot(link: ArenaSyncLink, now: number): unknown {
    const start = startOf(this.host, now);
    return {
      f: this.flags.map((flag) => [
        sentKart(link, flag.carrier),
        tenth(flag.x),
        tenth(flag.y),
        flag.droppedAt >= 0 ? sentTime(flag.droppedAt, start) : -1,
        sentKart(link, flag.droppedBy),
      ]),
      s: [...this.scores],
      c: sentCounts(link, this.captures),
    };
  }

  follow(value: unknown, link: ArenaSyncLink, now: number) {
    const state = stateOf(value);
    const captures = readCounts(link, state?.["c"]);
    const flags = state?.["f"];
    const scores = state?.["s"];
    if (
      !state ||
      !captures ||
      !Array.isArray(flags) ||
      flags.length !== this.flags.length ||
      !Array.isArray(scores) ||
      scores.length !== 2 ||
      !scores.every(isNumber)
    ) {
      return;
    }
    const start = startOf(this.host, now);
    const player = this.host.player;
    for (const [i, flag] of this.flags.entries()) {
      const entry = flags[i] as unknown[];
      if (!Array.isArray(entry) || entry.length !== 5) {
        continue;
      }
      const [, x, y, dropped] = entry;
      const carrier = readKart(link, entry[0]);
      const wasDropped = !flag.carrier && flag.droppedAt >= 0;
      const was = { x: flag.x, y: flag.y };
      if (carrier === player && flag.carrier !== player) {
        this.host.sound("good");
      } else if (flag.carrier === player && carrier !== player) {
        this.host.sound("bad");
      }
      flag.carrier = carrier;
      flag.x = isNumber(x) ? x : flag.x;
      flag.y = isNumber(y) ? y : flag.y;
      flag.droppedAt =
        isNumber(dropped) && dropped >= 0 ? readTime(dropped, start) : -1;
      flag.droppedBy = readKart(link, entry[4]);
      // (its own flag brought home by the player: counted, as the host would)
      if (
        wasDropped &&
        !carrier &&
        flag.droppedAt < 0 &&
        flag.team === this.teamOf(player) &&
        Math.hypot(player.x - was.x, player.y - was.y) < PICK * 3
      ) {
        this.returned++;
      }
    }
    for (const team of [0, 1]) {
      if (scores[team] > this.scores[team]) {
        this.captured(team, now);
      }
      this.scores[team] = scores[team];
    }
    this.captures.clear();
    for (const [racer, count] of captures) {
      this.captures.set(racer, count);
    }
  }

  shift(_pausedAt: number, waited: number) {
    for (const flag of this.flags) {
      if (flag.droppedAt >= 0) {
        flag.droppedAt += waited;
      }
    }
    this.puffs.shift(waited);
  }

  /** The bursts of a capture (the flags, the bases, the rings are in the scene) */
  samples(): Object3D[] {
    return this.puffs.samples();
  }

  dispose() {
    for (const flag of this.flags) {
      this.host.scene.remove(flag.mesh);
      flag.mesh.geometry.dispose();
    }
    for (const pad of this.pads) {
      this.host.scene.remove(pad);
      pad.geometry.dispose();
      (pad.material as MeshBasicMaterial).dispose();
    }
    this.rings.dispose();
    this.puffs.dispose();
  }
}
