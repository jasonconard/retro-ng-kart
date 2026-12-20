import { ArenaMarker, ZoneHud, hudKart, metres } from "./arena-hud";
import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  Vector3,
} from "three";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  ArenaSyncLink,
  MinimapMarker,
  startOf,
} from "./arena-mode";
import {
  isNumber,
  readCounts,
  readKart,
  sentCounts,
  sentKart,
  sentTime,
  stateOf,
} from "./arena-sync";
import { Puffs } from "./fx";

/** Points to win */
export const ZONE_POINTS = 5;
/** The zone's radius (map pixels); the next one this far at least from the last */
const RADIUS = 20;
const APART = 160;
/** Taken: it shows a moment, then the next one appears (ms) */
const NEXT_DELAY = 900;
/** A column of light, seen from afar (over the mesa) */
const COLUMN_HEIGHT = 150;
/**
 * On an anti-gravity section (the Toit Néon's façade): the column stands out of the
 * wall along its normal, this much shorter (not a beam across the street)
 */
const WALL_COLUMN = 0.35;

/**
 * Zone: a zone appears at a random place of the arena; the first kart in it scores a
 * point, then it moves. The first to 5 points wins (or the most at the time limit).
 * Online, the host places it and gives the points; the guests follow.
 */
export class ZoneMode implements ArenaMode {
  private zone: Point | null = null;
  private takenAt = -1;
  private takenBy: Racer | null = null;
  private readonly points = new Map<Racer, number>();
  private readonly column: Mesh;
  private readonly ring: Mesh;
  private readonly puffs: Puffs;
  private readonly blastAt = new Vector3();

  constructor(private readonly host: ArenaHost) {
    const material = () =>
      new MeshBasicMaterial({
        color: 0xff_d8_3a,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      });
    this.column = new Mesh(
      new CylinderGeometry(RADIUS, RADIUS, COLUMN_HEIGHT, 24, 1, true),
      material()
    );
    // (its axis up the world's z: turned to a wall's normal as the ring)
    this.column.geometry.rotateX(Math.PI / 2);
    this.ring = new Mesh(
      new RingGeometry(RADIUS - 2.5, RADIUS, 32),
      material()
    );
    host.scene.add(this.column, this.ring);
    this.puffs = new Puffs(host.scene);
  }

  private place() {
    const spots = this.host.spots;
    const last = this.zone;
    const far = spots.filter(
      (spot) => !last || Math.hypot(spot.x - last.x, spot.y - last.y) > APART
    );
    const pool = far.length > 0 ? far : spots;
    this.zone = pool[Math.floor(Math.random() * pool.length)] ?? {
      x: this.host.arena.x,
      y: this.host.arena.y,
    };
    this.takenAt = -1;
    this.takenBy = null;
  }

  tick(now: number) {
    // (a guest: the host's zone, its points)
    if (this.host.follower) {
      return;
    }
    if (!this.zone) {
      this.place();
    }
    if (this.takenAt >= 0) {
      if (now - this.takenAt > NEXT_DELAY && !this.over()) {
        this.place();
      }
      return;
    }
    const zone = this.zone;
    if (!zone) {
      return;
    }
    const inside = this.host
      .active()
      .filter(
        (racer) => Math.hypot(racer.x - zone.x, racer.y - zone.y) < RADIUS
      );
    if (inside.length === 0) {
      return;
    }
    const scorer = inside[0];
    this.points.set(scorer, (this.points.get(scorer) ?? 0) + 1);
    this.takenAt = now;
    this.takenBy = scorer;
    this.taken(zone, scorer, now);
  }

  /** Taken: its burst, a sound */
  private taken(zone: Point, scorer: Racer, now: number) {
    const ground = this.host.heightAt(zone.x, zone.y);
    // (on an anti-gravity section: on its surface; world y is the map's -y)
    if (this.host.surface?.at(zone.x, zone.y, ground, 0, this.blastAt)) {
      const p = this.blastAt;
      this.puffs.blast(now, p.x, -p.y, p.z, "fire");
    } else {
      this.puffs.blast(now, zone.x, zone.y, ground, "fire");
    }
    this.host.sound(scorer === this.host.player ? "good" : "bad");
  }

  render(now: number) {
    const zone = this.zone;
    const shown =
      !!zone && (this.takenAt < 0 || Math.floor(now / 90) % 2 === 0);
    this.column.visible = shown;
    this.ring.visible = shown;
    if (zone) {
      const ground = this.host.heightAt(zone.x, zone.y);
      const spin = now / 500;
      // (on an anti-gravity section: on its surface, turned to it)
      const surface = this.host.surface;
      const onWall = !!surface?.place(
        this.column,
        zone.x,
        zone.y,
        ground,
        (COLUMN_HEIGHT * WALL_COLUMN) / 2,
        true
      );
      this.column.scale.z = onWall ? WALL_COLUMN : 1;
      if (!onWall) {
        this.column.quaternion.identity();
        this.column.position.set(zone.x, -zone.y, ground + COLUMN_HEIGHT / 2);
      }
      if (!surface?.place(this.ring, zone.x, zone.y, ground, 0.4, true, spin)) {
        this.ring.position.set(zone.x, -zone.y, ground + 0.4);
        this.ring.rotation.z = spin;
      }
      (this.column.material as MeshBasicMaterial).opacity =
        0.22 + 0.1 * Math.sin(now / 180);
    }
    this.puffs.render(now);
  }

  /** Everyone races to the zone (the objects are used on the way) */
  aiTarget(): Point | null {
    return this.takenAt < 0 ? this.zone : null;
  }

  /** The zone (while it can be taken) */
  minimapMarkers(): MinimapMarker[] {
    const zone = this.zone;
    return zone && this.takenAt < 0
      ? [{ x: zone.x, y: zone.y, kind: "zone", color: "#ffd83a" }]
      : [];
  }

  status(): string | null {
    const mine = this.points.get(this.host.player) ?? 0;
    if (this.takenAt >= 0 && this.takenBy) {
      return this.takenBy === this.host.player
        ? "Point pour toi !"
        : `Point pour ${this.takenBy.name}`;
    }
    return `Zone : ${mine} / ${ZONE_POINTS}`;
  }

  hud(): ZoneHud {
    const zone = this.zone;
    const player = this.host.player;
    const open = !!zone && this.takenAt < 0;
    return {
      game: "zone",
      target: ZONE_POINTS,
      open,
      distance:
        open && zone ? Math.hypot(zone.x - player.x, zone.y - player.y) : null,
      takenBy:
        this.takenAt >= 0 && this.takenBy
          ? hudKart(this.takenBy, player)
          : null,
      scores: this.ranking().map((racer) => ({
        ...hudKart(racer, player),
        points: this.points.get(racer) ?? 0,
      })),
    };
  }

  /** The zone while it can be taken: its distance (kept on the edge, out of view) */
  markers(): ArenaMarker[] {
    const zone = this.zone;
    if (!zone || this.takenAt >= 0) {
      return [];
    }
    const player = this.host.player;
    return [
      {
        kind: "zone",
        x: zone.x,
        y: zone.y,
        z: 16,
        label: metres(Math.hypot(zone.x - player.x, zone.y - player.y)),
        edge: true,
      },
    ];
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: `${this.points.get(racer) ?? 0} pt`,
    }));
  }

  over(): boolean {
    return [...this.points.values()].some((points) => points >= ZONE_POINTS);
  }

  private ranking(): Racer[] {
    return [...this.host.racers].sort(
      (a, b) => (this.points.get(b) ?? 0) - (this.points.get(a) ?? 0)
    );
  }

  outcome(): ArenaOutcome {
    const ranking = this.ranking();
    const title =
      ranking[0] === this.host.player ? "Roi de la zone !" : "Zone perdue";
    const scores = new Map(
      this.host.racers.map((racer) => [
        racer,
        `${this.points.get(racer) ?? 0} pt`,
      ])
    );
    const facts = new Map(
      this.host.racers.map((racer) => [
        racer,
        { points: this.points.get(racer) ?? 0 },
      ])
    );
    return {
      title,
      ranking,
      scores,
      facts,
      stat: this.points.get(this.host.player) ?? 0,
    };
  }

  snapshot(link: ArenaSyncLink, now: number): unknown {
    const zone = this.zone;
    return {
      z: zone ? [Math.round(zone.x), Math.round(zone.y)] : null,
      t:
        this.takenAt >= 0
          ? sentTime(this.takenAt, startOf(this.host, now))
          : -1,
      b: sentKart(link, this.takenBy),
      p: sentCounts(link, this.points),
    };
  }

  follow(value: unknown, link: ArenaSyncLink, now: number) {
    const state = stateOf(value);
    const points = readCounts(link, state?.["p"]);
    const z = state?.["z"];
    if (!state || !points || !isNumber(state["t"])) {
      return;
    }
    this.zone =
      Array.isArray(z) && z.length === 2 && z.every(isNumber)
        ? { x: z[0], y: z[1] }
        : null;
    const taken = state["t"] >= 0;
    const by = readKart(link, state["b"]);
    if (taken && this.takenAt < 0 && this.zone && by) {
      this.taken(this.zone, by, now);
    }
    this.takenAt = taken ? startOf(this.host, now) + state["t"] : -1;
    this.takenBy = taken ? by : null;
    this.points.clear();
    for (const [racer, count] of points) {
      this.points.set(racer, count);
    }
  }

  shift(_pausedAt: number, waited: number) {
    if (this.takenAt >= 0) {
      this.takenAt += waited;
    }
    this.puffs.shift(waited);
  }

  /** The bursts of a zone taken (the column and the ring are in the scene) */
  samples(): Object3D[] {
    return this.puffs.samples();
  }

  dispose() {
    this.host.scene.remove(this.column, this.ring);
    for (const mesh of [this.column, this.ring]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    this.puffs.dispose();
  }
}
