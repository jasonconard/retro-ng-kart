import { SHADOW_AMBIENT, SHADOW_DIRECT } from "./hub-shadow-map";
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Group,
  Object3D,
  Scene,
  Vector3,
} from "three";
import { CRATER_SUN, craterAt, craterTint } from "./hub-crater";
import { HUB_LIGHT } from "./hub-light";
import { Kart3d, Kart3dLook } from "../kart3d/kart3d";
import { DriftFx } from "../kart3d/drift-fx";
import { Racer } from "../models/racer";

/** The karts' lights: factors of the island's light (three's light units) */
const AMBIENT_GAIN = 2.2;
const SUN_GAIN = 3.4;
const MOON_GAIN = 3;
/** How far the lights sit from the kart along their direction */
const LIGHT_REACH = 50;

/**
 * A place lit by its paper lanterns at night (Wukong's bamboo grove,
 * tools/hub/bamboo_grove.py): its middle (map px), its reach (px: whole within
 * LANTERN_WHOLE of it). The island's facets get their light from the glow map; the
 * toon materials (the 3D karts, the bosses) a warm ambient here, so that they read
 * against the lit ground: no light of three's more
 */
export interface LanternGlow {
  x: number;
  y: number;
  reach: number;
}
/** The lanterns' warm light added to the ambient at night (linear rgb) */
const LANTERN_WARM = [0.34, 0.22, 0.12] as const;
const LANTERN_WHOLE = 0.75;
let lanternGlows: readonly LanternGlow[] = [];

/** The island's places lit by lanterns (island.json's; none: off) */
export function setLanternGlows(glows: readonly LanternGlow[]) {
  lanternGlows = glows;
}

/** 0..1: the lanterns' light at world (x, y) now (the night's share) */
export function lanternGlowAt(x: number, y: number): number {
  const night = HUB_LIGHT.uNight.value;
  if (night <= 0) {
    return 0;
  }
  let most = 0;
  for (const glow of lanternGlows) {
    const d = Math.hypot(x - glow.x, -y - glow.y) / glow.reach;
    const t = Math.min(1, Math.max(0, (1 - d) / (1 - LANTERN_WHOLE)));
    most = Math.max(most, t * t * (3 - 2 * t));
  }
  return most * night;
}

/**
 * The sprite's wheels are drawn this far (× the driver's width) above the ground
 * height (its centre at zBeforeJump = width × 0.75): the 3D wheels put there, on the
 * road as drawn
 */
const WHEEL_LINE = 0.3;
/** A touch larger than the hitbox: as big on screen as the sprite was */
const SIZE = 1.1;

/** The kart's sprite is drawn this far behind its foot (map px, as the hub draws it) */
export const SPRITE_BACK = 2;

/** Game ticks per second: the racer's speed is per tick */
const TICKS_PER_SECOND = 60;

/**
 * A kart on the island in 3D (the garage's look: the player's, or another
 * player's online) in place of its sprite.
 * A child of the sprite's object (design.obj), so that everything that moves it
 * (jumps, falls, the anti-gravity walls) moves it too; the sprite's plane is
 * hidden. Sized from the kart's hitbox (what the collisions use), its wheels on the
 * ground under the sprite's centre.
 */
export class HubKart3d {
  private kart: Kart3d | null = null;
  /** Heading and offset (scene z up), holding the model turned y-up → z-up */
  private readonly root = new Group();
  private readonly upright = new Group();
  private host: Object3D | null = null;
  private building = 0;
  private scale = 1;
  /** The model's top over its wheels' line (px, scene; 0: no model) */
  private top = 0;

  constructor() {
    this.upright.rotation.x = Math.PI / 2;
    this.root.add(this.upright);
  }

  /** Builds the look for this racer (a newer call wins); false: kept the sprite */
  async show(racer: Racer, look: Kart3dLook): Promise<boolean> {
    const id = ++this.building;
    const kart = await Kart3d.create(look);
    if (id !== this.building || !kart || !racer.design) {
      kart?.dispose();
      return false;
    }
    this.clear();
    this.kart = kart;
    racer.vehicle = look.vehicle;
    // as long as the hitbox (the collisions' kart), whatever its gabarit
    const metres = kart.footprint.l;
    this.scale = (SIZE * racer.hitHalfLength * 2) / Math.max(0.5, metres);
    kart.group.scale.multiplyScalar(this.scale);
    this.upright.add(kart.group);
    // (its height, measured once: the root alone, unturned, out of the scene)
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    this.top = Math.max(0, new Box3().setFromObject(this.upright).max.z);
    this.attach(racer);
    return true;
  }

  /** On the racer's current sprite object (a new driver: a new one) */
  attach(racer: Racer) {
    const design = racer.design;
    if (!this.kart || !design) {
      return;
    }
    if (this.host !== design.obj) {
      this.root.removeFromParent();
      design.obj.add(this.root);
      this.host = design.obj;
    }
    design.plane.visible = false;
  }

  /**
   * One frame: `angle` the heading (rad, scene), `back` how far the sprite is drawn
   * behind the kart's foot, `turn` the extra turn shown (deg, + left: drifting,
   * spinning, a trick), `lean` -1…1 (+ left); `more`: a boost shown (trails), the
   * drift (-1 left, 1 right) and its fire (0…2), the scene's drift effects
   */
  update(
    racer: Racer,
    dt: number,
    angle: number,
    back: number,
    turn: number,
    lean: number,
    more: {
      boost?: boolean;
      drift?: number;
      fire?: number;
      fx?: DriftFx;
      /** Seen from afar: its effects left out, its pilot posed less often */
      far?: boolean;
      /** A heavy hit's somersault (rad, nose down first: models/flip.ts) */
      flip?: number;
      /** The scores' hop (px over the ground) and raised arm (0…1) */
      lift?: number;
      arm?: number;
    } = {}
  ) {
    if (!this.kart) {
      return;
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.root.position.set(
      back * cos,
      back * sin,
      racer.driver.stats.width * WHEEL_LINE -
        racer.zBeforeJump +
        (more.lift ?? 0)
    );
    this.root.rotation.set(0, 0, angle + Math.PI / 2 + (turn * Math.PI) / 180);
    // (round its axle: the model's width is its x)
    this.upright.rotation.x = Math.PI / 2 + (more.flip ?? 0);
    this.kart.update(
      dt,
      {
        speed: (Math.abs(racer.speed) * TICKS_PER_SECOND) / this.scale,
        steer: -lean,
        boost: (more.boost ?? racer.bonus > 1) ? 1 : 0,
        drift: more.drift ?? 0,
        fire: more.fire ?? 0,
        arm: more.arm ?? 0,
      },
      more.fx,
      more.far
    );
  }

  /** Hidden (the pilot's view: the camera in its helmet), or shown again */
  set hidden(hidden: boolean) {
    this.root.visible = !hidden;
  }

  /**
   * The height (px) over the kart's object (design.obj) of a point `share` of the way
   * up its model (the pilot's eyes); NaN: no model (the sprite)
   */
  heightOver(racer: Racer, share: number): number {
    if (!this.kart || this.top <= 0) {
      return Number.NaN;
    }
    return (
      racer.driver.stats.width * WHEEL_LINE -
      racer.zBeforeJump +
      this.top * share
    );
  }

  /** Back to the sprite */
  clear() {
    this.upright.remove(...this.upright.children);
    this.root.removeFromParent();
    this.host = null;
    this.kart?.dispose();
    this.kart = null;
    this.top = 0;
  }

  dispose() {
    this.building++;
    this.clear();
  }
}

/**
 * The island lights its own materials in their shaders (hub-light.ts), with no
 * three.js light: the 3D karts' toon materials get these, shared by all of them,
 * following the hour's sun, moon and ambient (and the lanterns' warm light where
 * they light a place at night: setLanternGlows). Kept over the player's kart (the
 * directional lights aim at it; the others near it get the same directions).
 */
export class HubKartLights {
  private readonly group = new Group();
  private readonly ambient = new AmbientLight("#ffffff", 0);
  private readonly sun = new DirectionalLight("#ffffff", 0);
  private readonly moon = new DirectionalLight("#ffffff", 0);

  constructor(scene: Scene) {
    this.group.add(this.ambient, this.sun, this.moon);
    this.group.add(this.sun.target, this.moon.target);
    scene.add(this.group);
  }

  /**
   * The hour's light (the island's, hub-light.ts), around `at` (scene) ; `shade` :
   * l'ombre au sol sur le kart du joueur (0..1, hub-shadows.ts shadeAt : la lumière
   * directe ôtée, un peu d'ambiante — les karts proches de lui aussi, ces lumières
   * sont communes)
   */
  update(at: Vector3, shade = 0) {
    const L = HUB_LIGHT;
    this.group.position.copy(at);
    // (in Lava Works' crater: the smoke's cast, the lava's light from below)
    craterTint(this.ambient.color.copy(L.uAmbient.value), at.x, at.y, at.z);
    // (in a place lit by its lanterns at night: their warm light)
    const warm = lanternGlowAt(at.x, at.y);
    if (warm > 0) {
      this.ambient.color.r += LANTERN_WARM[0] * warm;
      this.ambient.color.g += LANTERN_WARM[1] * warm;
      this.ambient.color.b += LANTERN_WARM[2] * warm;
    }
    this.ambient.intensity = AMBIENT_GAIN * (1 - shade * SHADOW_AMBIENT);
    this.sun.color
      .copy(L.uSunColor.value)
      .multiplyScalar(1 - craterAt(at.x, at.y, at.z) * (1 - CRATER_SUN));
    this.sun.intensity = SUN_GAIN * (1 - shade * SHADOW_DIRECT);
    this.sun.position.copy(L.uSunDir.value).multiplyScalar(LIGHT_REACH);
    this.moon.color.copy(L.uMoonColor.value);
    this.moon.intensity = MOON_GAIN * (1 - shade * SHADOW_DIRECT);
    this.moon.position.copy(L.uMoonDir.value).multiplyScalar(LIGHT_REACH);
  }

  dispose() {
    this.group.removeFromParent();
  }
}
