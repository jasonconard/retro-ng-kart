import { Frustum, Matrix4, Sphere, Vector3 } from "three";
import type { Camera } from "three";
import type { FaunaSighting, FaunaSpot } from "./carnet/carnet-detect";
import type { FaunaTrack } from "./hub-fauna-track";
import type { Landmark } from "./hub-landmarks";
import { GORGE_WORKS } from "./hub-props";
import { HUB_TIME } from "./hub-wind";

/**
 * Gorge rouage's airship in the notebook (a curiosity of the gorge, « Dirigeable »):
 * it goes round its loop high over the canyon (tools/hub/gorge_sky.py, moved
 * by worksMaterial's vertex shader on the hub's clock), so where it is now is worked out
 * here (KEEP IN STEP with worksMaterial: the same ellipse, the same lap). Found when the
 * kart sees it: near enough (from the gorge's floor or its plateaus), in the chase
 * camera's view, no relief between them, a moment long; the discovery's mirror then
 * follows it round its loop.
 */

/** Its prop: `gorgeworks`, this bit of its hue (gorge_sky.py AIRSHIP) */
export const AIRSHIP_TYPE = "gorgeworks";
export const AIRSHIP_BIT = GORGE_WORKS.bits.airship;
/** Its notebook's page (carnet-catalog.ts) and its one key */
export const AIRSHIP_SPECIES = "dirigeable";
const AIRSHIP_KEY = "dirigeable";

/** Seen within this distance of the kart's camera, over the ground (px) */
export const AIRSHIP_SEEN_REACH = 1200;
/** In the camera's view: its centre within this share of the screen's half (NDC) */
const AIRSHIP_SEEN_FRAME = 0.8;
/** Seen this many checks in a row (the notebook's: 4 a second) */
const AIRSHIP_SEEN_TICKS = 2;
/** The relief between: the line from the camera to it sampled this many times */
const SIGHT_SAMPLES = 16;
/**
 * Its size round its envelope's centre (model units: its envelope, a little short of
 * its nose and fins, it fills the mirror)
 */
const AIRSHIP_RADIUS = 26;

/** Is a prop (its type's name, its hue) the airship */
export function isAirship(prop: string, hue?: number): boolean {
  return prop === AIRSHIP_TYPE && ((hue ?? 0) & AIRSHIP_BIT) !== 0;
}

/**
 * Its envelope's centre at the hub's clock `time` (s), model units from its foot (x
 * east, y north, z up: worksMaterial's `hubAt`, its envelope's axis at GORGE_WORKS
 * airship's z), into `out`
 */
export function airshipAt(time: number, out: Vector3): Vector3 {
  const ship = GORGE_WORKS.airship;
  const lap = time * ((Math.PI * 2) / ship.period);
  return out.set(ship.a * Math.cos(lap), ship.b * Math.sin(lap), ship.z);
}

/** The mirror's track: the airship itself, on the hub's clock (not the wind's) */
export const AIRSHIP_TRACK: FaunaTrack = {
  members: 1,
  radius: AIRSHIP_RADIUS,
  at: (_k, _seed, _t, _night, out) => {
    airshipAt(HUB_TIME.uHubTime.value, out);
    return true;
  },
};

/**
 * The island's airship (its landmark, landmarks.json): where it is now, and is it seen
 * from the kart's camera (asked 4 times a second, with the notebook)
 */
export class HubAirship {
  /** Its prop's foot (the loop's centre), as the notebook's animals' */
  readonly spot: FaunaSpot;
  private readonly foot: Landmark;
  private ticks = 0;
  private readonly point = new Vector3();
  private readonly frustum = new Frustum();
  private readonly view = new Matrix4();
  private readonly sphere = new Sphere();
  private readonly ndc = new Vector3();
  private readonly eye = new Vector3();

  /** The airship of the island's landmarks, null: none */
  static find(
    landmarks: readonly Landmark[],
    types: readonly string[]
  ): HubAirship | null {
    const type = types.indexOf(AIRSHIP_TYPE);
    const foot = landmarks.find(
      (l) => l.type === type && isAirship(AIRSHIP_TYPE, l.hue)
    );
    return foot ? new HubAirship(foot) : null;
  }

  constructor(foot: Landmark) {
    this.foot = foot;
    this.spot = {
      x: foot.x,
      y: foot.y,
      prop: AIRSHIP_TYPE,
      scale: foot.scale,
      rotation: foot.rotation,
      hue: foot.hue,
    };
  }

  /**
   * Its envelope's centre now (world: x, -y, z up), its foot's ground at `ground` (map
   * px: as the props', PropPlacer: 0.5 under it)
   */
  where(ground: number, out: Vector3): Vector3 {
    const foot = this.foot;
    airshipAt(HUB_TIME.uHubTime.value, out);
    const scale = foot.scale;
    const cos = Math.cos(foot.rotation) * scale;
    const sin = Math.sin(foot.rotation) * scale;
    return out.set(
      foot.x + out.x * cos - out.y * sin,
      -foot.y + out.x * sin + out.y * cos,
      ground - 0.5 + out.z * scale
    );
  }

  /** Its radius in the world (px) */
  get radius(): number {
    return AIRSHIP_RADIUS * this.foot.scale;
  }

  /**
   * Is it seen now by `camera` (the chase camera, its matrices up to date): near enough
   * (AIRSHIP_SEEN_REACH over the ground), well in its view, the ground (`heightAt`, map
   * px) never over the line between them; `hidden`: the kart can't see the sky (in a
   * tunnel, the mine). Seen AIRSHIP_SEEN_TICKS times in a row: its sighting, else null
   */
  sighting(
    camera: Camera,
    heightAt: (x: number, y: number) => number,
    hidden: boolean
  ): FaunaSighting | null {
    const seen = !hidden && this.seen(camera, heightAt);
    this.ticks = seen ? this.ticks + 1 : 0;
    if (this.ticks < AIRSHIP_SEEN_TICKS) {
      return null;
    }
    return {
      species: AIRSHIP_SPECIES,
      variant: 0,
      key: AIRSHIP_KEY,
      at: this.spot,
    };
  }

  private seen(
    camera: Camera,
    heightAt: (x: number, y: number) => number
  ): boolean {
    const eye = this.eye.setFromMatrixPosition(camera.matrixWorld);
    const at = this.where(heightAt(this.foot.x, this.foot.y), this.point);
    if (
      Math.hypot(at.x - eye.x, at.y - eye.y) > AIRSHIP_SEEN_REACH ||
      at.distanceTo(eye) > AIRSHIP_SEEN_REACH * 1.25
    ) {
      return false;
    }
    // (in its view: its sphere in the frustum, its centre well inside the frame)
    this.view.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    );
    this.frustum.setFromProjectionMatrix(this.view);
    this.sphere.center.copy(at);
    this.sphere.radius = this.radius;
    if (!this.frustum.intersectsSphere(this.sphere)) {
      return false;
    }
    const ndc = this.ndc.copy(at).applyMatrix4(this.view);
    if (
      Math.abs(ndc.x) > AIRSHIP_SEEN_FRAME ||
      Math.abs(ndc.y) > AIRSHIP_SEEN_FRAME ||
      ndc.z > 1
    ) {
      return false;
    }
    // (no cliff nor hill between: the ground under the line, world y = -map y)
    for (let k = 1; k < SIGHT_SAMPLES; k++) {
      const s = k / SIGHT_SAMPLES;
      const x = eye.x + (at.x - eye.x) * s;
      const y = eye.y + (at.y - eye.y) * s;
      const z = eye.z + (at.z - eye.z) * s;
      if (heightAt(x, -y) > z) {
        return false;
      }
    }
    return true;
  }
}
