import { Camera, Color, Object3D, Texture, Vector3 } from "three";
import { AntiGravity, AntiGravitySection } from "../world/antigravity";
import { AntiGravityRig } from "../world/antigravity-rig";
import { AntiGravityView, SurfaceUv } from "../world/antigravity-view";
import { Racer } from "../models/racer";
import { ClimbJump, HubClimbs } from "./hub-climb";
import { IslandDecal, IslandDecalPage } from "./island";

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
  }

  /**
   * The kart's object (its flat place set over (x, y), the ground's height `ground`)
   * laid on the surface, the camera (looking at `target`) rolled with it, the glow
   * under it (`heading`: world radians, 0 along +x). True when the kart has just gone
   * onto a section (its hum).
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
    this.rig.placeCamera(camera, target, x, y, ground, pose, delta);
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
      this.climbs.blocks(racer.x, racer.y, x, y)
    );
  }

  /**
   * The ground's height in a climbing lane's corridor, NaN elsewhere (null without
   * lanes: the island's ground everywhere)
   */
  get overlay(): ((x: number, y: number) => number) | null {
    return this.climbs.any ? this.climbHeight : null;
  }

  private readonly climbHeight = (x: number, y: number) =>
    this.climbs.heightAt(x, y);

  /**
   * The kart at (x, y) going (vx, vy) has just crossed a climbing lane's seam: its
   * move, if so
   */
  seam(x: number, y: number, vx: number, vy: number): ClimbJump | null {
    return this.climbs.any ? this.climbs.seam(x, y, vx, vy) : null;
  }

  /**
   * Where a map point in a climbing lane's corridor is drawn on the island (on the
   * ground at the tower's foot, up its façade, on its deck): the maps show the kart
   * there. Null elsewhere (drawn where it is).
   */
  drawnAt(x: number, y: number): [number, number] | null {
    if (
      !this.climbs.any ||
      Number.isNaN(this.climbs.heightAt(x, y)) ||
      !this.rig.track.pose(x, y, this.probe)
    ) {
      return null;
    }
    return [x + this.probe.shiftX, y + this.probe.shiftY];
  }

  /** The kart moved across a seam (map px, its ground's height): the camera kept */
  rebase(dx: number, dy: number, dz: number) {
    this.rig.rebase(dx, dy, dz);
  }

  private overTop(x: number, y: number): boolean {
    return (
      this.rig.track.pose(x, y, this.probe) &&
      this.probe.over > 0 &&
      this.probe.strength > WALL_FROM
    );
  }

  /** Every frame: its texture once loaded, lit by the hour, the neon pulsing */
  render(now: number, light: Color | null) {
    this.view.setMap(this.surface?.map() ?? null);
    if (light) {
      this.view.setLight(light);
    }
    this.view.render(now);
  }

  dispose() {
    this.view.dispose();
  }
}
