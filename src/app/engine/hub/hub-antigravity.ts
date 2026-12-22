import {
  Camera,
  Color,
  Matrix4,
  Object3D,
  Quaternion,
  Texture,
  Vector3,
} from "three";
import {
  AntiGravity,
  AntiGravitySection,
  AntiGravityZone,
} from "../world/antigravity";
import { AntiGravityRig } from "../world/antigravity-rig";
import { AntiGravityView, SurfaceUv } from "../world/antigravity-view";
import { Racer } from "../models/racer";
import { normalizeAngle } from "../ai/ai-driver";
import { ClimbJump, HubClimbs } from "./hub-climb";
import { IslandDecal, IslandDecalPage } from "./island";
import { HUB_LIGHT } from "./hub-light";
import { hubNodes } from "./hub-node-materials";

/**
 * A laid circuit's anti-gravity sections on the island (Circuit Tina's: La Paroi, Le
 * Toboggan, L'Épingle Magnétique), drawn as in the race by the race's own code: the
 * road curled up into its wall (AntiGravityView: a mesh of its own over the island's
 * flat ground, the circuit's decal on it), the kart laid on it and the chase camera
 * rolling with it (AntiGravityRig), the bluish glow under the kart, the magnetic hum
 * going on. The physics stays flat, as in the race (the kart drives the island's map).
 *
 * Built by hub-features.ts with its circuit's group (near its square only), its
 * points the island's (tools/hub/circuit_features.py: to_island).
 */

/** The bank's share over which the kart is "on" a section (its hum when it goes on) */
const ON_FROM = 0.5;
/**
 * The bank's share over which its wall's top stops the kart (the race's track has its
 * walls there; the island's open meadow none): no driving through the wall
 */
const WALL_FROM = 0.3;
/**
 * Near its wall's top (map px under it), the kart slides back down toward the road,
 * up to this far each tick (map px) right at the top: it doesn't stay perched on the
 * edge, the camera rolled to the sky
 */
const TOP_BAND = 18;
const TOP_SLIDE = 1.4;
/**
 * Stopped by the top: its nose turned along the wall (degrees a tick at most, toward
 * the road's way nearest to it), it drives on along the edge
 */
const TOP_TURN = 4;
/** Its nose up the wall: the cosine to the wall's up-slope over this */
const CLIMBING = 0.2;
/**
 * A kart (nearly) stopped on the wall steeper than this (radians) slides on down to
 * the road this far each tick (map px): it doesn't rest on the wall's side
 */
const STEEP = 1;
const IDLE_SPEED = 0.3;
const IDLE_SLIDE = 0.8;
/**
 * A bordered lane (the gorge's wall): a kart stopped within LANE_BAND px of its
 * border is turned along the lane (degrees a tick at most) and slid back toward its
 * middle (map px a tick)
 */
const LANE_BAND = 8;
const LANE_TURN = 15;
/**
 * Its engine's level kept after the hit, of what a wall's bounce leaves (less the
 * squarer it hit the border)
 */
const LANE_KEEP = 1.8;
const LANE_SLIDE = 0.8;
/**
 * A race's kart up a bordered lane's wall (the gorge's), seen by a camera that is
 * not on the wall with it: from this angle of the wall on (radians), while the
 * camera's up is this far from the wall's normal (their cosine under this)
 */
const SEEN_FROM = 0.6;
const SEEN_UP = 0.75;
/** ...its sprite turned toward the eye round its way by this much at most (radians) */
const SEEN_LEAN = 1.1;
/** A kart carried off a wall by the race's magnet starts this far out of its face (px) */
const CARRY_OUT = 8;
/** A longer move in a tick (map px): put elsewhere, not driven there */
const CARRY_STEP = 40;
/** Map px past a section's curbs still on it (world/antigravity.ts's MARGIN) */
const WALL_MARGIN = 6;

/**
 * A section on a rock wall (its zone's `wall`: Valhalla's crater's): the island's
 * ground rises under its curled half, so the karts' ground all across it is the
 * ground under its centreline (as its mesh's rows: AntiGravityView's `base`)
 */
interface WallZone {
  xs: Float64Array;
  ys: Float64Array;
  /** The ground's height under each point of the centreline */
  base: Float64Array;
  reach: number;
  box: [number, number, number, number];
}

function wallZone(
  zone: AntiGravityZone,
  heightAt: (x: number, y: number) => number
): WallZone {
  const n = zone.points.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const base = new Float64Array(n);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    [xs[i], ys[i]] = zone.points[i];
    base[i] = heightAt(xs[i], ys[i]);
    minX = Math.min(minX, xs[i]);
    minY = Math.min(minY, ys[i]);
    maxX = Math.max(maxX, xs[i]);
    maxY = Math.max(maxY, ys[i]);
  }
  const reach = zone.half + (zone.curb ?? 0) + WALL_MARGIN;
  return {
    xs,
    ys,
    base,
    reach,
    box: [minX - reach, minY - reach, maxX + reach, maxY + reach],
  };
}

/** The ground of a section on a wall under (x, y): its centreline's, NaN off it */
function wallGround(wall: WallZone, x: number, y: number): number {
  const [x0, y0, x1, y1] = wall.box;
  if (x < x0 || x > x1 || y < y0 || y > y1) {
    return Number.NaN;
  }
  const { xs, ys, base } = wall;
  let best = Infinity;
  let height = Number.NaN;
  for (let i = 0; i < xs.length - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    const dy = ys[i + 1] - ys[i];
    const raw =
      ((x - xs[i]) * dx + (y - ys[i]) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.min(1, Math.max(0, raw));
    const px = xs[i] + dx * t - x;
    const py = ys[i] + dy * t - y;
    const dist = px * px + py * py;
    if (dist < best) {
      best = dist;
      // (past either end: not on the section)
      height =
        (i === 0 && raw < 0) || (i === xs.length - 2 && raw > 1)
          ? Number.NaN
          : base[i] + (base[i + 1] - base[i]) * t;
    }
  }
  return best <= wall.reach * wall.reach ? height : Number.NaN;
}

/** The surface's texture: where it is on the island's decals */
export interface HubSurface {
  /** Its page (loaded in the background: null until then) */
  map: () => Texture | null;
  uv: SurfaceUv;
}

/**
 * The texture of a circuit's square on the decals' atlas (its decal: the one over the
 * square's middle, the closest to its size), null without one
 */
export function decalSurface(
  box: [number, number, number, number],
  decals: IslandDecal[],
  pages: IslandDecalPage[],
  page: (index: number) => Texture | null
): HubSurface | null {
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const side = Math.max(x1 - x0, y1 - y0);
  let best: IslandDecal | null = null;
  for (const decal of decals) {
    if (
      decal.page < 0 ||
      decal.page >= pages.length ||
      cx < decal.x ||
      cy < decal.y ||
      cx > decal.x + decal.size ||
      cy > decal.y + decal.size
    ) {
      continue;
    }
    if (!best || Math.abs(decal.size - side) < Math.abs(best.size - side)) {
      best = decal;
    }
  }
  if (!best) {
    return null;
  }
  const decal = best;
  const { width, height } = pages[decal.page];
  const [rx, ry, rw, rh] = decal.rect;
  return {
    map: () => page(decal.page),
    // (the page read top down: its textures are not flipped)
    uv: (x, y) => [
      (rx + ((x - decal.x) / decal.size) * rw) / width,
      (ry + ((y - decal.y) / decal.size) * rh) / height,
    ],
  };
}

export class HubAntiGravity {
  readonly rig: AntiGravityRig;
  readonly view: AntiGravityView;
  /** The climbing lanes among the sections (Toit Néon's tower's façade) */
  readonly climbs: HubClimbs;
  /** The sections on a rock wall: the karts' ground across them */
  private readonly walls: WallZone[];
  /** On a section now (its bank past ON_FROM) */
  private on = false;
  private readonly probe = AntiGravity.blank();

  constructor(
    parent: Object3D,
    zones: AntiGravitySection[],
    /** The island's ground height (world units) under a map point */
    heightAt: (x: number, y: number) => number,
    private readonly surface: HubSurface | null
  ) {
    const track = new AntiGravity(zones);
    this.walls = track.zones
      .filter((zone) => zone.wall && zone.points.length >= 2)
      .map((zone) => wallZone(zone, heightAt));
    this.climbs = new HubClimbs(zones);
    this.rig = new AntiGravityRig(track);
    this.view = new AntiGravityView(
      parent,
      track,
      surface?.map() ?? null,
      1,
      1,
      {
        uv: surface?.uv ?? (() => [0, 0]),
        base: heightAt,
      }
    );
    // (the island's mist on the wall, as on the ground round it)
    const nodes = hubNodes();
    for (const material of nodes ? this.view.solidMaterials() : []) {
      nodes?.misted(material);
    }
  }

  /**
   * The kart's object (its flat place set over (x, y), the ground's height `ground`)
   * laid on the surface, the camera (looking at `target`) rolled with it, the glow
   * under it (`heading`: world radians, 0 along +x). True when the kart has just gone
   * onto a section (its hum). On a climbing lane, the camera follows the kart up or
   * down the wall at once, turned with it (its shift and its roll: the same distance
   * behind it and the same angle on it as on the ground, its sprite the same size
   * through the quarter pipes), kept out of the tower.
   */
  place(
    obj: Object3D,
    camera: Camera,
    target: Vector3,
    x: number,
    y: number,
    ground: number,
    heading: number,
    delta: number
  ): boolean {
    const height = obj.position.z - ground;
    const pose = this.rig.placeKart(obj, x, y, ground);
    // (on a climbing lane: the camera following the kart up and down the wall at
    // once, kept out of the tower)
    // (`ground`: the gorge's wall's sheet holds only the karts at its height)
    const climbing = this.climbs.any && this.climbs.inLane(x, y, ground);
    this.rig.placeCamera(camera, target, x, y, ground, pose, delta, climbing);
    if (climbing) {
      this.climbs.keepOut(x, y, camera.position, ground);
    }
    if (pose && obj.visible) {
      this.view.glow(
        0,
        obj.position.x - pose.nx * height,
        obj.position.y - pose.ny * height,
        obj.position.z - pose.nz * height,
        pose.nx,
        pose.ny,
        pose.nz,
        heading,
        pose.strength
      );
    } else {
      this.view.glow(0, 0, 0, 0, 0, 0, 1, 0, 0);
    }
    const on = (pose?.strength ?? 0) > ON_FROM;
    const entered = on && !this.on;
    this.on = on;
    return entered;
  }

  /**
   * The kart can't go there: past a wall's top (not when it is already there: it
   * drives away)
   */
  blocks(racer: Racer, x: number, y: number): boolean {
    return (
      (this.overTop(x, y) && !this.overTop(racer.x, racer.y)) ||
      this.climbs.blocks(racer.x, racer.y, x, y, racer.h)
    );
  }

  /**
   * The ground's height in a climbing lane's corridor and across a section on a rock
   * wall, NaN elsewhere (null without any: the island's ground everywhere).
   * `level`: the height the ground is asked at (the gorge's wall's sheet lies under
   * the plateau: the ground of the karts at its own height only)
   */
  get overlay(): ((x: number, y: number, level?: number) => number) | null {
    if (this.walls.length > 0) {
      return this.ownGround;
    }
    return this.climbs.any ? this.climbHeight : null;
  }

  private readonly climbHeight = (x: number, y: number, level?: number) =>
    this.climbs.heightAt(x, y, level);

  private readonly ownGround = (x: number, y: number, level?: number) => {
    if (this.climbs.any) {
      const lane = this.climbs.heightAt(x, y, level);
      if (!Number.isNaN(lane)) {
        return lane;
      }
    }
    for (const wall of this.walls) {
      const ground = wallGround(wall, x, y);
      if (!Number.isNaN(ground)) {
        return ground;
      }
    }
    return Number.NaN;
  };

  /**
   * The kart at (x, y) going (vx, vy) has just crossed a climbing lane's seam: its
   * move, if so (`level`: the height of its ground)
   */
  seam(
    x: number,
    y: number,
    vx: number,
    vy: number,
    level?: number
  ): ClimbJump | null {
    return this.climbs.any ? this.climbs.seam(x, y, vx, vy, level) : null;
  }

  /**
   * (x, y) is on a bordered lane's sheet off its lane, for what is at the height
   * `level` (the gorge's wall's borders: a race's objects stop there)
   */
  offLane(x: number, y: number, level?: number): boolean {
    return (this.climbs.guide(x, y, level)?.margin ?? 0) < 0;
  }

  /**
   * The kart at (x, y), its ground `level` high, is up a climbing lane's wall (past
   * its foot's quarter pipe's start, short of its flat end): its headlights off (the
   * island's ground is lit where the kart is on the map, not where it is drawn)
   */
  onWall(x: number, y: number, level?: number): boolean {
    return (
      this.climbs.any &&
      this.climbs.inLane(x, y, level) &&
      this.rig.track.pose(x, y, this.probe, level) &&
      this.probe.angle > 0.05
    );
  }

  /**
   * Where a map point in a climbing lane's corridor is drawn on the island (on the
   * ground at the tower's foot, up its façade, on its deck): the maps show the kart
   * there. Null elsewhere (drawn where it is). `level`: the height of its ground.
   */
  drawnAt(x: number, y: number, level?: number): [number, number] | null {
    if (
      !this.climbs.any ||
      Number.isNaN(this.climbs.heightAt(x, y, level)) ||
      !this.rig.track.pose(x, y, this.probe, level)
    ) {
      return null;
    }
    return [x + this.probe.shiftX, y + this.probe.shiftY];
  }

  /**
   * Where a kart up a climbing lane's wall is drawn, for what takes it from there
   * through the air (a race's magnet): the map point and the height of its place on
   * the wall's face, a little out of it. Null off a wall (it is where it is drawn)
   */
  drawnPlace(
    x: number,
    y: number,
    level?: number
  ): { x: number; y: number; z: number } | null {
    if (!this.onWall(x, y, level)) {
      return null;
    }
    const pose = this.probe;
    return {
      x: x + pose.shiftX + pose.nx * CARRY_OUT,
      y: y + pose.shiftY - pose.ny * CARRY_OUT,
      z: (level ?? 0) + pose.lift + pose.nz * CARRY_OUT,
    };
  }

  private readonly seenWay = new Vector3();
  private readonly seenEye = new Vector3();
  private readonly seenOut = new Vector3();
  private readonly seenSide = new Vector3();
  private readonly seenTurn = new Quaternion();
  private readonly seenBasis = new Matrix4();

  /**
   * A race's kart up a bordered lane's wall (the gorge's: laid on it by
   * `rig.placeKart`, its object turned to the wall's normal), seen by a camera that
   * is not on the wall with it (from the terrace, from the wall's foot): its sprite
   * stood on the wall as a kart on the ground was seen from over its head, a speck.
   * Its plane is laid against the wall instead, its picture's up the kart's way up
   * the lane, and turned round that way toward the eye (SEEN_LEAN at most): a kart
   * of its true size climbing the wall, nose first, whatever the eye's place. True
   * when it did (the caller shows the kart's back view); false elsewhere: the
   * plane is the caller's, as on the ground (the player on the wall too: the
   * camera's up is the wall's normal, the sprite stands as on any road).
   */
  seenOnWall(
    plane: Object3D,
    obj: Object3D,
    camera: Camera,
    /** The kart's map place, its ground's height, its rotation (degrees) */
    x: number,
    y: number,
    level: number,
    rotation: number
  ): boolean {
    const pose = this.rig.pose;
    if (
      !this.climbs.any ||
      this.climbs.guide(x, y, level) === null ||
      !this.rig.track.pose(x, y, pose, level) ||
      pose.angle < SEEN_FROM ||
      camera.up.x * pose.nx + camera.up.y * pose.ny + camera.up.z * pose.nz >
        SEEN_UP
    ) {
      return false;
    }
    // (in the object's own frame: the flat world's, turned onto the wall. The
    // kart's way: rotation 0 is the map's south, the world's -y)
    const turn = (rotation * Math.PI) / 180;
    const way = this.seenWay.set(Math.sin(turn), -Math.cos(turn), 0);
    const eye = this.seenEye
      .copy(camera.position)
      .sub(obj.position)
      .applyQuaternion(this.seenTurn.copy(obj.quaternion).invert());
    // (the eye's side round the way; the plane's normal from the wall's toward it)
    eye.addScaledVector(way, -eye.dot(way));
    const out = this.seenOut.set(0, 0, 1);
    const flat = eye.z;
    eye.z = 0;
    const aside = eye.length();
    if (aside > 1e-3) {
      const lean = Math.min(SEEN_LEAN, Math.atan2(aside, Math.max(flat, 0)));
      out
        .set(0, 0, Math.cos(lean))
        .addScaledVector(eye, Math.sin(lean) / aside);
    }
    const side = this.seenSide.crossVectors(way, out);
    plane.quaternion.setFromRotationMatrix(
      this.seenBasis.makeBasis(side, way, out)
    );
    return true;
  }

  /** The kart moved across a seam (map px, its ground's height): the camera kept */
  rebase(dx: number, dy: number, dz: number) {
    this.rig.rebase(dx, dy, dz);
  }

  /**
   * After the kart's move (a physics tick): near a wall's top, slid back down toward
   * the road (`free`: the kart can go there), and stopped by the top, its nose turned
   * along the wall; (nearly) stopped on its steep part, slid on down to the road (not
   * the climbing lanes' façade: no top there). True when it moved.
   */
  settle(racer: Racer, free: (x: number, y: number) => boolean): boolean {
    this.carry(racer);
    const pose = this.probe;
    if (this.climbs.any && this.guideAlong(racer, free)) {
      return true;
    }
    if (
      racer.airborne ||
      !this.rig.track.pose(racer.x, racer.y, pose, racer.h) ||
      pose.strength <= WALL_FROM ||
      !Number.isFinite(pose.over)
    ) {
      return false;
    }
    const idle = Math.abs(racer.speed) < IDLE_SPEED && pose.angle > STEEP;
    if (pose.over <= -TOP_BAND && !idle) {
      return false;
    }
    // (down the wall: the normal's lean, on the map; world y is the map's -y)
    const lean = Math.hypot(pose.nx, pose.ny);
    if (lean < 1e-3) {
      return false;
    }
    const downX = pose.nx / lean;
    const downY = -pose.ny / lean;
    // (its nose up the wall, close to the top or stopped by it)
    const heading = (racer.heading * Math.PI) / 180;
    const climbing =
      -(Math.sin(heading) * downX + Math.cos(heading) * downY) > CLIMBING;
    if (
      racer.speed >= 0 &&
      climbing &&
      (racer.againstWall || pose.over > -TOP_BAND / 2)
    ) {
      // (the road's way nearest to its nose)
      let along = (Math.atan2(pose.tx, pose.ty) * 180) / Math.PI;
      if (Math.abs(normalizeAngle(along - racer.rotation)) > 90) {
        along += 180;
      }
      const gap = normalizeAngle(along - racer.rotation);
      const turn = Math.max(-TOP_TURN, Math.min(TOP_TURN, gap));
      racer.rotation = (racer.rotation + turn + 360) % 360;
      racer.heading = (racer.heading + turn + 360) % 360;
    }
    const slide = Math.max(
      idle ? IDLE_SLIDE : 0,
      TOP_SLIDE * Math.max(0, Math.min(1, (pose.over + TOP_BAND) / TOP_BAND))
    );
    const x = racer.x + downX * slide;
    const y = racer.y + downY * slide;
    if (!free(x, y)) {
      return false;
    }
    racer.x = x;
    racer.y = y;
    return true;
  }

  /**
   * On a ribbon (la Station orbitale: the spiral, the loop, the banked turn), the kart
   * turned with its road: the physics is on the flat strip, where a kart going straight
   * on would drift out of the turn that carries it on the screen
   */
  private carry(racer: Racer) {
    if (
      racer.airborne ||
      Math.hypot(racer.x - racer.prevX, racer.y - racer.prevY) > CARRY_STEP
    ) {
      return;
    }
    const turn = this.rig.track.carry(
      racer.prevX,
      racer.prevY,
      racer.x,
      racer.y,
      racer.h
    );
    if (turn !== 0) {
      racer.rotation = (racer.rotation + turn + 360) % 360;
      racer.heading = (racer.heading + turn + 360) % 360;
    }
  }

  /**
   * A kart stopped by a bordered lane's border (the gorge's wall): its nose turned
   * along the lane (LANE_TURN degrees a tick at most, toward the lane's way nearest
   * to it, up or down), and slid back toward the lane's middle (LANE_SLIDE px a
   * tick, if free), going on its way slower instead of bouncing back: it drives on
   * along the border as along a rail, never left facing it. True when
   * it was.
   */
  private guideAlong(
    racer: Racer,
    free: (x: number, y: number) => boolean
  ): boolean {
    if (!racer.againstWall || racer.airborne) {
      return false;
    }
    const guide = this.climbs.guide(racer.x, racer.y, racer.h);
    if (!guide || Math.abs(guide.margin) > LANE_BAND) {
      return false;
    }
    let along = (Math.atan2(guide.wayX, guide.wayY) * 180) / Math.PI;
    if (Math.abs(normalizeAngle(along - racer.rotation)) > 90) {
      along += 180;
    }
    const gap = normalizeAngle(along - racer.rotation);
    const turn = Math.max(-LANE_TURN, Math.min(LANE_TURN, gap));
    racer.rotation = (racer.rotation + turn + 360) % 360;
    racer.heading = (racer.heading + turn + 360) % 360;
    // (no bounce back off it: the border is a rail, the kart goes on its way slower;
    // the hit has just turned its engine's level round, racer.service moveComputing)
    racer.accelerationLevel *=
      -LANE_KEEP * Math.max(0.3, Math.cos((gap * Math.PI) / 180));
    const x = racer.x + guide.inX * LANE_SLIDE;
    const y = racer.y + guide.inY * LANE_SLIDE;
    if (free(x, y)) {
      racer.x = x;
      racer.y = y;
    }
    return true;
  }

  private overTop(x: number, y: number): boolean {
    return (
      this.rig.track.pose(x, y, this.probe) &&
      this.probe.over > 0 &&
      this.probe.strength > WALL_FROM
    );
  }

  /**
   * Every frame: its texture once loaded, lit by the hour, the neon pulsing (brighter
   * and steadier at night)
   */
  render(now: number, light: Color | null) {
    this.view.setMap(this.surface?.map() ?? null);
    if (light) {
      this.view.setLight(light);
    }
    this.view.setNight(HUB_LIGHT.uNight.value);
    this.view.render(now);
  }

  dispose() {
    this.view.dispose();
  }
}
