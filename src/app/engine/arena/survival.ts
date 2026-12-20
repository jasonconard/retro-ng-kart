import { SurvivalHud, hudKart } from "./arena-hud";
import {
  Object3D,
  BufferGeometry,
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Vector3,
} from "three";
import { normalizeAngle } from "../ai/ai-driver";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "../world/lowpoly";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  MinimapMarker,
  shiftWander,
  fleePoint,
  randomPoint,
  startOf,
} from "./arena-mode";
import { isNumber, tenth } from "./arena-sync";
import { Puffs } from "./fx";
import { formatTime } from "./format";
import { SafeDome } from "./safe-dome";

/** A meteor's fall (ms), where it comes from (map pixels aside, world units up) */
const FALL = 1700;
const FROM_SIDE = 90;
const FROM_HIGH = 230;
/** Karts closer than this when it lands are crushed (map pixels), not if this high */
const BLAST = 15;
const REACH_HEIGHT = 6;
const MARKER = 14;
/** Time between two meteors (ms): at the start, at the end */
const EVERY_START = 650;
const EVERY_END = 180;
/**
 * A shot at a kart lands where it will be (map pixels, a physics step's ms): driving
 * on as it does (its speed, its heading, part of its turn: TURN_SHARE, TURN_MOST degrees
 * a step at most), stopped by a wall, over LEAD_LEAST..LEAD_MOST of the fall's time (it
 * may brake, turn), LEAD_SPREAD round it at most: hit if it drives on, dodged if it
 * swerves, brakes, turns back
 */
const STEP_TIME = 1000 / 60;
const LEAD_LEAST = 0.8;
const LEAD_MOST = 1.05;
const TURN_SHARE = 0.5;
const TURN_MOST = 4;
const LEAD_SPREAD = 9;
/** Its way ahead walked in so many stretches (the walls on it) */
const LEAD_STRETCHES = 12;
/** Aimed: near the middle, at a kart, anywhere in the safe zone */
const AIM_MIDDLE = 0.5;
const AIM_KART = 0.25;
/** Aimed at a place on the anti-gravity folds (the Toit Néon's façade), round it */
const AIM_WALL = 0.1;
const WALL_SPREAD = 10;
/** The safe zone shrinks down to this radius at this share of the time */
const MIN_RADIUS = 70;
const SHRINK_SHARE = 0.8;
/**
 * Out of the safe zone it is unlivable (the player asked: crushed in ~5 s, even
 * zigzagging): volleys at the kart, OUT_FIRST ms after it left, then every
 * OUT_EVERY_START ms down to OUT_EVERY_END over OUT_RAMP ms; falling OUT_FALL ms (its
 * circle on the ground all along); a volley of 1 meteor, one more every OUT_GROW ms
 * outside, OUT_MOST at most
 */
const OUT_FIRST = 1500;
const OUT_EVERY_START = 1000;
const OUT_EVERY_END = 300;
const OUT_RAMP = 4000;
const OUT_FALL = 1100;
const OUT_GROW = 2000;
const OUT_MOST = 4;
/**
 * A volley's first meteor where the kart will be if it drives on as it does: its
 * speed, its heading and its whole turn (its turn a step eased over the last steps:
 * TURN_EASE; a kart going round in circles goes on round), OUT_LEAD_LEAST..MOST of
 * the way. The others on its ways out, each in turn, the volleys turning round them:
 * straight on, full lock left, full lock right (OUT_LOCK radians a step), braked
 * (OUT_BRAKE of the way). Each round its point: OUT_SPREAD_START at first, closing in
 * to OUT_SPREAD_END over OUT_AIM_RAMP ms (a warning, then no way out)
 */
const TURN_EASE = 0.2;
const OUT_LEAD_LEAST = 0.95;
const OUT_LEAD_MOST = 1.05;
const OUT_SPREAD_START = 80;
const OUT_SPREAD_END = 5;
const OUT_AIM_RAMP = 6500;
const OUT_LOCK = 0.045;
const OUT_BRAKE = 0.4;
/** Its ways out (see above): straight on, left, right, braked */
const EXITS = 4;
/** A kart's turn this big in a step: a jump (a respawn, a carry), not a turn (radians) */
const TURN_JUMP = 0.5;
/** The AIs flee a meteor landing within this time (ms), this close (map pixels) */
const DODGE_TIME = 1300;
const DODGE_RANGE = 26;
/** Share of the meteors an AI doesn't see coming */
const UNSEEN = 0.3;
const WANDER_TIME = 2500;
/** A meteor dodged (the scores' stat, read only): landed this close to the player, missed */
const DODGED = BLAST * 3;
/** A shot at a kart landed close to it (the bench's figure, read only): this close (map pixels) */
const SHOT_NEAR = BLAST * 2;

interface Meteor {
  x: number;
  y: number;
  launch: number;
  /** Its fall (ms): FALL, OUT_FALL at a kart out of the safe zone */
  fall: number;
  mesh: Mesh;
  marker: Mesh;
  trailAt: number;
  /** 0..1: the AIs below UNSEEN don't see it */
  seen: number;
  /** The kart it was aimed at, if any (counted only: `shots`) */
  target: Racer | null;
}

/** A kart's turn as followed (`trackOf`), its time out of the safe zone, its volleys */
interface Track {
  angle: number;
  /** Its turn a step, eased (radians) */
  turn: number;
  /** Out of the safe zone since (-1: in it) */
  since: number;
  next: number;
  volleys: number;
}

/** The shots at a kart (counted only, for the bench): landed, within BLAST, within SHOT_NEAR */
export interface SurvivalShots {
  fired: number;
  hit: number;
  near: number;
}

/**
 * Survival: meteors fall on the arena, more often on its middle (the karts are pushed
 * to take risks), and the safe zone shrinks (a red dome: safe-dome.ts): outside it, the meteors aim
 * at you. Those aimed at a kart lead it (`ahead`): driving on is no shelter, it has to
 * swerve, brake, turn back. Crushed: out. The last one standing (or all the survivors at the end) wins.
 * Online, the host draws the meteors and crushes the karts; the guests are told the
 * meteors falling (`snapshot`, `follow`), their blasts shown, the knock-outs the host's.
 */
export class SurvivalMode implements ArenaMode {
  private readonly meteors: Meteor[] = [];
  private readonly geometry: BufferGeometry;
  private readonly dome: SafeDome;
  private readonly puffs: Puffs;
  private next = 0;
  /** The meteors that landed near the player and missed it (counted only) */
  private dodged = 0;
  /** The meteors aimed at a kart still in play when they landed (counted only) */
  readonly shots: SurvivalShots = { fired: 0, hit: 0, near: 0 };
  private readonly tracks = new Map<Racer, Track>();
  /** A volley's landing point (reused) */
  private readonly spot = { x: 0, y: 0 };
  /** The meteors landed, their meshes kept for the next ones */
  private readonly spare: Pick<Meteor, "mesh" | "marker">[] = [];
  private readonly wander = new Map<Racer, { point: Point; until: number }>();
  private radius: number;
  private readonly blastAt = new Vector3();

  constructor(
    private readonly host: ArenaHost,
    private readonly duration: number
  ) {
    this.radius = host.arena.radius;
    const b = new LowPolyBuilder(() => 0, 17);
    b.blob([0, 0, 0], 6, 6, "#4a3a36", 0.35);
    b.blob([1, 0.6, 0.5], 5.2, 5.2, "#ff8a2a", 0.4, true);
    this.geometry = b.mesh()?.geometry ?? new BufferGeometry();
    this.puffs = new Puffs(host.scene);
    // The safe zone's edge: a red dome in the arena's, shrinking with it (in the
    // scene from the start: compiled with the race's)
    this.dome = new SafeDome(host.scene, (x, y) => host.heightAt(x, y));
  }

  /** The safe zone's radius at this time */
  private safeRadius(now: number): number {
    const { radius } = this.host.arena;
    if (!this.duration) {
      return radius;
    }
    const t = Math.min(
      1,
      this.host.elapsed(now) / (this.duration * SHRINK_SHARE)
    );
    return radius - (radius - MIN_RADIUS) * t;
  }

  tick(now: number) {
    const { arena } = this.host;
    this.radius = this.safeRadius(now);
    const active = this.host.active();
    if (this.host.follower) {
      // (a guest: the host's meteors, landing here for the eye)
      this.landAll(now);
      return;
    }
    if (this.next === 0) {
      this.next = now + 1500;
    }
    if (now >= this.next) {
      const t = this.duration
        ? Math.min(1, this.host.elapsed(now) / this.duration)
        : 0.5;
      this.next = now + EVERY_START + (EVERY_END - EVERY_START) * t;
      const aim = this.aim(active);
      this.launch(now, aim, Math.random(), aim.target);
    }
    // Out of the safe zone: the meteors come for you, volley after volley
    for (const racer of active) {
      const track = this.trackOf(racer);
      const out =
        Math.hypot(racer.x - arena.x, racer.y - arena.y) > this.radius;
      if (!out) {
        track.since = -1;
        continue;
      }
      if (track.since < 0) {
        track.since = now;
        track.next = now + OUT_FIRST;
        track.volleys = 0;
      }
      if (now >= track.next) {
        const t = now - track.since;
        this.volley(racer, track, now, t);
        track.volleys++;
        track.next =
          now +
          OUT_EVERY_START +
          (OUT_EVERY_END - OUT_EVERY_START) * Math.min(1, t / OUT_RAMP);
      }
    }
    this.landAll(now);
  }

  /** The meteors down by now: landed, gone */
  private landAll(now: number) {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const meteor = this.meteors[i];
      if (now >= meteor.launch + meteor.fall) {
        this.land(meteor, now);
        this.host.scene.remove(meteor.mesh, meteor.marker);
        meteor.mesh.visible = false;
        this.spare.push(meteor);
        this.meteors.splice(i, 1);
      }
    }
  }

  /** Where the next meteor falls: mostly near the middle */
  private aim(active: Racer[]): Point & { target: Racer | null } {
    const { arena } = this.host;
    const roll = Math.random();
    if (roll < AIM_MIDDLE) {
      // (a gaussian round the middle)
      const sigma = this.radius * 0.38;
      const r =
        Math.sqrt(-2 * Math.log(1 - Math.random() * 0.999)) * sigma * 0.7;
      const a = Math.random() * Math.PI * 2;
      return {
        x: arena.x + Math.cos(a) * Math.min(r, this.radius),
        y: arena.y + Math.sin(a) * Math.min(r, this.radius),
        target: null,
      };
    }
    if (roll < AIM_MIDDLE + AIM_KART && active.length > 0) {
      const racer = active[Math.floor(Math.random() * active.length)];
      return { ...this.ahead(racer, FALL), target: racer };
    }
    const walls = this.host.wallSpots ?? [];
    if (roll < AIM_MIDDLE + AIM_KART + AIM_WALL && walls.length > 0) {
      const spot = walls[Math.floor(Math.random() * walls.length)];
      return {
        x: spot.x + (Math.random() * 2 - 1) * WALL_SPREAD,
        y: spot.y + (Math.random() * 2 - 1) * WALL_SPREAD,
        target: null,
      };
    }
    return {
      ...randomPoint({ ...arena, radius: this.radius }, 0.95),
      target: null,
    };
  }

  /**
   * Where a kart will be in `time` ms if it drives on as it does (its speed, its
   * heading, part of its turn), give or take (LEAD_*): stopped by a wall or the
   * floor's edge on its way
   */
  private ahead(racer: Racer, time: number): Point {
    const { arena } = this.host;
    const steps =
      (time / STEP_TIME) *
      (LEAD_LEAST + (LEAD_MOST - LEAD_LEAST) * Math.random());
    const most = TURN_MOST;
    const turn =
      ((Math.max(
        -most,
        Math.min(most, normalizeAngle(racer.rotation - racer.prevRotation))
      ) *
        TURN_SHARE *
        Math.PI) /
        180) *
      (steps / LEAD_STRETCHES);
    const stretch = (racer.speed * steps) / LEAD_STRETCHES;
    let { x, y, angle } = racer;
    for (let i = 0; i < LEAD_STRETCHES; i++) {
      angle += turn;
      const nx = x + Math.sin(angle) * stretch;
      const ny = y + Math.cos(angle) * stretch;
      if (
        Math.hypot(nx - arena.x, ny - arena.y) > arena.radius * 0.95 ||
        !this.host.open(nx, ny)
      ) {
        break;
      }
      x = nx;
      y = ny;
    }
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * LEAD_SPREAD;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  }

  /** A kart's turn followed step by step (its track made once) */
  private trackOf(racer: Racer): Track {
    let track = this.tracks.get(racer);
    if (!track) {
      track = { angle: racer.angle, turn: 0, since: -1, next: 0, volleys: 0 };
      this.tracks.set(racer, track);
    }
    let turn = racer.angle - track.angle;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    track.angle = racer.angle;
    track.turn =
      Math.abs(turn) > TURN_JUMP
        ? 0
        : track.turn + (turn - track.turn) * TURN_EASE;
    return track;
  }

  /**
   * A volley at a kart out of the safe zone, `t` ms out: where it will be if it
   * drives on as it does, then its ways out, in turn (OUT_* above)
   */
  private volley(racer: Racer, track: Track, now: number, t: number) {
    const count = Math.min(OUT_MOST, 1 + Math.floor(t / OUT_GROW));
    const steps = OUT_FALL / STEP_TIME;
    const lead =
      OUT_LEAD_LEAST + (OUT_LEAD_MOST - OUT_LEAD_LEAST) * Math.random();
    const spread =
      OUT_SPREAD_START +
      (OUT_SPREAD_END - OUT_SPREAD_START) * Math.min(1, t / OUT_AIM_RAMP);
    for (let k = 0; k < count; k++) {
      if (k === 0) {
        this.arc(racer, steps * lead, track.turn, 1);
      } else {
        const exit = (track.volleys + k) % EXITS;
        const turn = exit === 1 ? OUT_LOCK : exit === 2 ? -OUT_LOCK : 0;
        this.arc(racer, steps * lead, turn, exit === 3 ? OUT_BRAKE : 1);
      }
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      this.spot.x += Math.cos(a) * r;
      this.spot.y += Math.sin(a) * r;
      this.launch(now, this.spot, Math.random(), racer, OUT_FALL);
    }
  }

  /**
   * Where a kart will be in `steps` physics steps at its speed (times `pace`), from
   * its heading, turning `turn` radians a step: in `spot`, stopped by a wall or the
   * dome on its way
   */
  private arc(racer: Racer, steps: number, turn: number, pace: number) {
    const stretches = LEAD_STRETCHES * 2;
    const each = steps / stretches;
    const stretch = racer.speed * pace * each;
    let { x, y, angle } = racer;
    for (let i = 0; i < stretches; i++) {
      // (the middle of the stretch's turn: its chord)
      angle += (turn * each) / 2;
      const nx = x + Math.sin(angle) * stretch;
      const ny = y + Math.cos(angle) * stretch;
      angle += (turn * each) / 2;
      if (!this.host.open(nx, ny)) {
        break;
      }
      x = nx;
      y = ny;
    }
    this.spot.x = x;
    this.spot.y = y;
  }

  /** A meteor and its shadow on the ground (its own materials) */
  private meteorMeshes(): { mesh: Mesh; marker: Mesh } {
    const mesh = new Mesh(
      this.geometry,
      new MeshBasicMaterial({ vertexColors: true })
    );
    mesh.visible = false;
    const marker = new Mesh(
      new RingGeometry(MARKER * 0.82, MARKER, 20),
      new MeshBasicMaterial({
        color: 0xff_30_10,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    marker.add(
      new Mesh(
        new CircleGeometry(MARKER * 0.8, 14),
        new MeshBasicMaterial({
          color: 0x00_00_00,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      )
    );
    return { mesh, marker };
  }

  private launch(
    now: number,
    target: Point,
    seen = Math.random(),
    aimedAt: Racer | null = null,
    fall = FALL
  ) {
    const ground = this.host.heightAt(target.x, target.y);
    // (a landed meteor's meshes again, else new ones)
    const { mesh, marker } = this.spare.pop() ?? this.meteorMeshes();
    marker.rotation.set(0, 0, 0);
    // (on an anti-gravity section: on its surface, turned to it)
    if (
      !this.host.surface?.place(marker, target.x, target.y, ground, 1.2, true)
    ) {
      marker.position.set(target.x, -target.y, ground + 1.2);
    }
    this.host.scene.add(mesh, marker);
    this.meteors.push({
      x: target.x,
      y: target.y,
      launch: now,
      fall,
      mesh,
      marker,
      trailAt: 0,
      seen,
      target: aimedAt,
    });
  }

  private land(meteor: Meteor, now: number) {
    const ground = this.host.heightAt(meteor.x, meteor.y);
    // (on an anti-gravity section: on its surface; world y is the map's -y)
    if (this.host.surface?.at(meteor.x, meteor.y, ground, 0, this.blastAt)) {
      const p = this.blastAt;
      this.puffs.blast(now, p.x, -p.y, p.z, "fire", 1.2);
    } else {
      this.puffs.blast(now, meteor.x, meteor.y, ground, "fire", 1.2);
    }
    const aimed = meteor.target;
    if (aimed && aimed.outAt < 0) {
      const off = Math.hypot(aimed.x - meteor.x, aimed.y - meteor.y);
      this.shots.fired++;
      this.shots.hit += off < BLAST ? 1 : 0;
      this.shots.near += off < SHOT_NEAR ? 1 : 0;
    }
    // (a guest: the host crushes the karts; the game over, its last kart standing or
    // the time up, its survivors are spared while it ends)
    const active = this.host.active();
    const over =
      (active.length <= 1 && this.host.racers.length > 1) ||
      (this.duration > 0 && this.host.elapsed(now) >= this.duration);
    for (const racer of this.host.follower || over ? [] : active) {
      const close = Math.hypot(racer.x - meteor.x, racer.y - meteor.y) < BLAST;
      const low = racer.h - this.host.heightAt(racer.x, racer.y) < REACH_HEIGHT;
      if (close && low) {
        this.host.knockOut(racer, now);
      }
    }
    const player = this.host.player;
    const near = Math.hypot(player.x - meteor.x, player.y - meteor.y);
    if (player.outAt < 0 && near < DODGED) {
      this.dodged++;
    }
    if (near < 160) {
      this.host.sound("boom");
    }
  }

  render(now: number) {
    const { arena } = this.host;
    // (its foot on the floor's middle: the island's arenas lie high)
    this.dome.render(
      now,
      arena.x,
      arena.y,
      this.host.heightAt(arena.x, arena.y),
      this.radius,
      this.host.elapsed(now) / 1000
    );
    for (const meteor of this.meteors) {
      const t = (now - meteor.launch) / meteor.fall;
      const ground = this.host.heightAt(meteor.x, meteor.y);
      meteor.mesh.visible = true;
      // Down a slanted line, spinning; its shadow grows and blinks faster
      const high = 2 + FROM_HIGH * (1 - t) * (1 - t);
      const surface = this.host.surface;
      if (surface?.at(meteor.x, meteor.y, ground, high, meteor.mesh.position)) {
        // (on an anti-gravity section: down onto its surface, along its normal,
        // slanted along the wall)
        const { nx, ny, nz } = surface.pose;
        const side = FROM_SIDE * (1 - t);
        meteor.mesh.position.x += side * (1 - nx * nx);
        meteor.mesh.position.y -= side * nx * ny;
        meteor.mesh.position.z -= side * nx * nz;
      } else {
        meteor.mesh.position.set(
          meteor.x + FROM_SIDE * (1 - t),
          -(meteor.y - FROM_SIDE * 0.6 * (1 - t)),
          ground + high
        );
      }
      meteor.mesh.rotation.set(now / 140, now / 210, 0);
      const size = 0.25 + 0.75 * t;
      meteor.marker.scale.set(size, size, 1);
      (meteor.marker.material as MeshBasicMaterial).opacity =
        Math.sin(now / (50 + 140 * (1 - t))) > 0 ? 0.8 : 0.35;
      if (now - meteor.trailAt > 40) {
        meteor.trailAt = now;
        const p = meteor.mesh.position;
        this.puffs.puff(
          now,
          "fire",
          [p.x, p.y, p.z],
          [0, 0, 0.003],
          3.6,
          0.003,
          600
        );
      }
    }
    this.puffs.render(now);
  }

  /** The AIs dodge the meteors about to land, stay in the safe zone, roam */
  aiTarget(racer: Racer, now: number): Point {
    const { arena } = this.host;
    for (const meteor of this.meteors) {
      const left = meteor.launch + meteor.fall - now;
      if (
        meteor.seen >= UNSEEN &&
        left < DODGE_TIME &&
        Math.hypot(racer.x - meteor.x, racer.y - meteor.y) < DODGE_RANGE
      ) {
        return fleePoint(racer, meteor, { ...arena, radius: this.radius }, 60);
      }
    }
    if (Math.hypot(racer.x - arena.x, racer.y - arena.y) > this.radius * 0.8) {
      return {
        x: arena.x + (racer.x - arena.x) * 0.3,
        y: arena.y + (racer.y - arena.y) * 0.3,
      };
    }
    let wander = this.wander.get(racer);
    if (
      !wander ||
      now > wander.until ||
      Math.hypot(wander.point.x - racer.x, wander.point.y - racer.y) < 12
    ) {
      wander = {
        point: randomPoint({ ...arena, radius: this.radius }, 0.7),
        until: now + WANDER_TIME,
      };
      this.wander.set(racer, wander);
    }
    return wander.point;
  }

  /** The safe zone's edge */
  minimapMarkers(): MinimapMarker[] {
    const { arena } = this.host;
    return [
      {
        x: arena.x,
        y: arena.y,
        kind: "circle",
        color: "#ff5a3a",
        radius: this.radius,
      },
    ];
  }

  status(): string | null {
    const player = this.host.player;
    const { arena } = this.host;
    if (
      player.outAt < 0 &&
      Math.hypot(player.x - arena.x, player.y - arena.y) > this.radius
    ) {
      return "Hors de la zone : les météorites te visent !";
    }
    return `${this.host.active().length} pilotes en vie`;
  }

  hud(now: number): SurvivalHud {
    const player = this.host.player;
    const { arena } = this.host;
    return {
      game: "survival",
      left: this.host.active().length,
      outside:
        player.outAt < 0 &&
        Math.hypot(player.x - arena.x, player.y - arena.y) > this.radius,
      out: player.outAt >= 0,
      shrinking: this.safeRadius(now) > MIN_RADIUS,
      rivals: this.host.racers
        .filter((racer) => racer !== player)
        .map((racer) => ({
          ...hudKart(racer, player),
          out: racer.outAt >= 0,
        })),
    };
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: racer.outAt < 0 ? "en vie" : "KO",
      out: racer.outAt >= 0,
    }));
  }

  over(): boolean {
    return false;
  }

  private ranking(): Racer[] {
    const racers = this.host.racers;
    return [
      ...racers.filter((racer) => racer.outAt < 0),
      ...racers
        .filter((racer) => racer.outAt >= 0)
        .sort((a, b) => b.outAt - a.outAt),
    ];
  }

  outcome(timeUp: boolean): ArenaOutcome {
    const player = this.host.player;
    let title = "Écrasé !";
    if (player.outAt < 0) {
      title = timeUp ? "Tu as survécu !" : "Dernier survivant !";
    }
    const scores = new Map(
      this.host.racers.map((racer) => [
        racer,
        racer.outAt < 0 ? "Survivant" : formatTime(racer.outAt),
      ])
    );
    const facts = new Map(
      this.host.racers.map((racer) => [
        racer,
        racer.outAt < 0 ? {} : { outAt: racer.outAt },
      ])
    );
    return { title, ranking: this.ranking(), scores, facts, stat: this.dodged };
  }

  /**
   * The meteors falling: where, when they left (ms of the game), seen by the AIs,
   * their fall if not the usual one (ms: those at a kart out of the safe zone)
   */
  snapshot(_link: unknown, now: number): unknown {
    const start = startOf(this.host, now);
    return {
      m: this.meteors.map((meteor) => {
        const entry = [
          tenth(meteor.x),
          tenth(meteor.y),
          Math.round(meteor.launch - start),
          Math.round(meteor.seen * 100) / 100,
        ];
        if (meteor.fall !== FALL) {
          entry.push(meteor.fall);
        }
        return entry;
      }),
    };
  }

  /** The host's meteors: those not falling here yet launched (as they left there) */
  follow(value: unknown, _link: unknown, now: number) {
    const list = (value as { m?: unknown } | null)?.m;
    if (!Array.isArray(list)) {
      return;
    }
    const start = startOf(this.host, now);
    for (const entry of list as unknown[]) {
      if (
        !Array.isArray(entry) ||
        entry.length < 4 ||
        entry.length > 5 ||
        !entry.every(isNumber)
      ) {
        continue;
      }
      const [x, y, at, seen, told] = entry as number[];
      const fall = told !== undefined && told > 0 && told <= FALL ? told : FALL;
      const launch = start + at;
      const known = this.meteors.some(
        (meteor) =>
          Math.abs(meteor.launch - launch) < 1 &&
          Math.abs(meteor.x - x) < 0.5 &&
          Math.abs(meteor.y - y) < 0.5
      );
      if (!known && now < launch + fall) {
        this.launch(now, { x, y }, seen, null, fall);
        const meteor = this.meteors.at(-1);
        if (meteor) {
          meteor.launch = launch;
        }
      }
    }
  }

  shift(_pausedAt: number, waited: number) {
    if (this.next > 0) {
      this.next += waited;
    }
    for (const meteor of this.meteors) {
      meteor.launch += waited;
      meteor.trailAt += waited;
    }
    for (const track of this.tracks.values()) {
      if (track.since >= 0) {
        track.since += waited;
        track.next += waited;
      }
    }
    shiftWander(this.wander, waited);
    this.puffs.shift(waited);
    this.dome.shift(waited);
  }

  /** A meteor, its shadow, the puffs (the dome is in the scene from the start) */
  samples(): Object3D[] {
    const { mesh, marker } = this.meteorMeshes();
    mesh.visible = true;
    return [mesh, marker, ...this.puffs.samples()];
  }

  dispose() {
    for (const meteor of [...this.meteors, ...this.spare]) {
      this.host.scene.remove(meteor.mesh, meteor.marker);
      (meteor.mesh.material as MeshBasicMaterial).dispose();
      const marker = meteor.marker;
      (marker.material as MeshBasicMaterial).dispose();
      marker.geometry.dispose();
      for (const child of marker.children) {
        const shadow = child as Mesh;
        (shadow.material as MeshBasicMaterial).dispose();
        shadow.geometry.dispose();
      }
    }
    this.meteors.length = 0;
    this.spare.length = 0;
    this.dome.dispose();
    this.geometry.dispose();
    this.puffs.dispose();
  }
}
