import { AmbientLight, DirectionalLight, Group, Object3D } from "three";
import { HUB_LIGHT } from "./hub-light";
import { Kart3d, Kart3dLook } from "../kart3d/kart3d";
import { Racer } from "../models/racer";

/**
 * The island lights its own materials in their shaders (hub-light.ts), with no
 * three.js light: the kart's toon materials get lights of their own, following the
 * hour's sun, moon and ambient (these factors: three's light units)
 */
const AMBIENT_GAIN = 2.2;
const SUN_GAIN = 3.4;
const MOON_GAIN = 3;
/** How far the lights sit from the kart along their direction */
const LIGHT_REACH = 50;

/**
 * The sprite's wheels are drawn this far (× the driver's width) above the ground
 * height (its centre at zBeforeJump = width × 0.75): the 3D wheels put there, on the
 * road as drawn
 */
const WHEEL_LINE = 0.3;
/** A touch larger than the hitbox: as big on screen as the sprite was */
const SIZE = 1.1;

/** Game ticks per second: the racer's speed is per tick */
const TICKS_PER_SECOND = 60;

/**
 * The player's kart on the island in 3D (the garage's look) in place of its sprite.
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

  private readonly ambient = new AmbientLight("#ffffff", 0);
  private readonly sun = new DirectionalLight("#ffffff", 0);
  private readonly moon = new DirectionalLight("#ffffff", 0);
  private readonly lights = new Group();

  constructor() {
    this.upright.rotation.x = Math.PI / 2;
    this.root.add(this.upright);
    // the lights with the kart (their targets at its foot), turned back from its
    // heading each frame so that they keep the world's directions
    this.lights.add(this.ambient, this.sun, this.moon);
    this.lights.add(this.sun.target, this.moon.target);
    this.root.add(this.lights);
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
    // as long as the hitbox (the collisions' kart), whatever its gabarit
    const metres = kart.footprint.l;
    this.scale = (SIZE * racer.hitHalfLength * 2) / Math.max(0.5, metres);
    kart.group.scale.multiplyScalar(this.scale);
    this.upright.add(kart.group);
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
   * spinning, a trick), `lean` -1…1 (+ left)
   */
  update(
    racer: Racer,
    dt: number,
    angle: number,
    back: number,
    turn: number,
    lean: number
  ) {
    if (!this.kart) {
      return;
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.root.position.set(
      back * cos,
      back * sin,
      racer.driver.stats.width * WHEEL_LINE - racer.zBeforeJump
    );
    this.root.rotation.set(0, 0, angle + Math.PI / 2 + (turn * Math.PI) / 180);
    this.light();
    this.kart.update(dt, {
      speed: (Math.abs(racer.speed) * TICKS_PER_SECOND) / this.scale,
      steer: -lean,
      // (the bonus: a speed factor, 1 when none)
      boost: racer.bonus > 1 ? 1 : 0,
    });
  }

  /** The hour's light on the kart (the island's, hub-light.ts) */
  private light() {
    const L = HUB_LIGHT;
    // (the lights' group undoes the root's heading: world directions)
    this.lights.rotation.z = -this.root.rotation.z;
    this.ambient.color.copy(L.uAmbient.value);
    this.ambient.intensity = AMBIENT_GAIN;
    this.sun.color.copy(L.uSunColor.value);
    this.sun.intensity = SUN_GAIN;
    this.sun.position.copy(L.uSunDir.value).multiplyScalar(LIGHT_REACH);
    this.moon.color.copy(L.uMoonColor.value);
    this.moon.intensity = MOON_GAIN;
    this.moon.position.copy(L.uMoonDir.value).multiplyScalar(LIGHT_REACH);
  }

  /** Back to the sprite */
  clear() {
    this.upright.remove(...this.upright.children);
    this.root.removeFromParent();
    this.host = null;
    this.kart?.dispose();
    this.kart = null;
  }

  dispose() {
    this.building++;
    this.clear();
  }
}
