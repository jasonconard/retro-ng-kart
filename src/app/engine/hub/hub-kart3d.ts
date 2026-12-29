import { SHADOW_AMBIENT, SHADOW_DIRECT } from "./hub-shadow-map";
import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  Matrix4,
  Object3D,
  Scene,
  Vector3,
} from "three";
import { CRATER_SUN, craterAt, craterTint } from "./hub-crater";
import { HUB_LIGHT } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { Kart3d, Kart3dLook, PilotDetail } from "../kart3d/kart3d";
import { DriftFx } from "../kart3d/drift-fx";
import { Racer } from "../models/racer";
import { shrunkHeight } from "./progression/kart-shrink";
import { ISLAND_KART_SIZE } from "../race/kart-bumps";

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

/**
 * Une salle éclairée par ses lustres (gala/gala-light.ts) : 0..1, la part de leur lumière
 * en un point (carte : x, y ; z : sa hauteur). Le soleil et la nuit du dehors n'y entrent
 * pas ; null : aucune
 */
export type RoomSource = (x: number, y: number, z: number) => number;
const lampRooms = new Set<RoomSource>();
export function addLampRoom(source: RoomSource) {
  lampRooms.add(source);
}
export function removeLampRoom(source: RoomSource) {
  lampRooms.delete(source);
}
function roomLight(x: number, y: number, z: number): number {
  let most = 0;
  for (const source of lampRooms) {
    most = Math.max(most, source(x, y, z));
  }
  return most;
}
/** Sa lumière sur un kart : l'ambiante chaude, la directe (d'en haut) */
const ROOM_AMBIENT = [1.75, 1.6, 1.36] as const;
const ROOM_DIRECT = [1.5, 1.35, 1.05] as const;

/** Le modèle des pilotes des karts à venir (le profil : hub-profile.ts) */
let pilotDetail: PilotDetail = "full";
export function setPilotDetail(detail: PilotDetail) {
  pilotDetail = detail;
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
/** A touch larger than the hitbox, at the island's scale (kart-bumps.ts) */
const SIZE = 1.1 * ISLAND_KART_SIZE;

/** The kart's sprite is drawn this far behind its foot (map px, as the hub draws it) */
export const SPRITE_BACK = 2;

/** Le milieu du kart au-dessus de sa racine (px) : là où son ombre au sol est lue */
const KART_MIDDLE = 3.5;
/** L'ombre d'un kart adoucie d'une image à l'autre (la part de l'écart rattrapée) */
const KART_SHADE_EASE = 0.2;
/** La marque d'un kart en 3D (sa racine) : son ombre au sol, adoucie */
const KART_SHADE = "hubKartShade";
interface KartShade {
  frame: number;
  value: number;
  /** La part de la lumière d'une salle (lampRooms) */
  room: number;
}

/**
 * La force des ombres au sol en un point (carte : x, y ; z : sa hauteur), 0..1
 * (hub-shadows.ts HubShadows.shadeAt)
 */
export type KartShadeSource = (x: number, y: number, z: number) => number;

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
  private squashed = false;
  /** The model's top over its wheels' line (px, scene; 0: no model) */
  private top = 0;
  /** Its size as drawn (progression/shrink.ts) */
  private size = 1;
  private standing: number | undefined;

  constructor() {
    this.upright.rotation.x = Math.PI / 2;
    this.root.add(this.upright);
    // (son ombre au sol à lui : HubKartLights.shadeOf)
    this.root.userData[KART_SHADE] = {
      frame: -1,
      value: 0,
      room: 0,
    } satisfies KartShade;
  }

  /**
   * Builds the look for this racer (a newer call wins); false: kept the sprite. `own`:
   * the player's, always near: never in the far model
   */
  async show(racer: Racer, look: Kart3dLook, own = false): Promise<boolean> {
    const id = ++this.building;
    const kart = await Kart3d.create(
      look,
      own && pilotDetail === "mini" ? "eco" : pilotDetail
    );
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
      /** The amphibious kart's floats (0 folded … 1 inflated) */
      float?: number;
      /** The glider's sail (0 folded … 1 open) */
      sail?: number;
      /** The climber's claws on its wheels (0 drawn in … 1 out) */
      claws?: number;
      /** The ice studs on its wheels (0 drawn in … 1 out) */
      studs?: number;
      /** Its wheels of obsidian (progression/obsidian.ts: 0 … 1) */
      obsidian?: number;
      /** Its spectral lantern (progression/spectral.ts: 0 put away … 1 lit) */
      lantern?: number;
      /** Its wheels as rotors (progression/flight.ts: 0 stowed … 1 turning) */
      rotors?: number;
      /** Tassé par la charge du super saut (progression/super-jump.ts, 0 … 1) */
      squash?: number;
      /** Un tonneau (race/figure.ts, rad), autour de son milieu */
      barrel?: number;
      /** Tilted on a wave (rad): nose up, its left side up */
      pitch?: number;
      roll?: number;
      /** Its size (progression/shrink.ts: 1, less once shrunk) */
      size?: number;
      /** Ce qu'il a sous les roues, une fois petit (kart-shrink.ts) */
      top?: number;
    } = {}
  ) {
    if (!this.kart) {
      return;
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const size = more.size ?? 1;
    this.size = size;
    this.standing = more.top;
    this.root.position.set(
      back * cos,
      back * sin,
      shrunkHeight(racer.driver.stats.width * WHEEL_LINE, size, more.top) -
        racer.zBeforeJump +
        (more.lift ?? 0)
    );
    this.root.scale.setScalar(size);
    this.root.rotation.set(0, 0, angle + Math.PI / 2 + (turn * Math.PI) / 180);
    // (round its axle: the model's width is its x)
    this.upright.rotation.x =
      Math.PI / 2 + (more.flip ?? 0) - (more.pitch ?? 0);
    const barrel = more.barrel ?? 0;
    this.upright.rotation.z = (more.roll ?? 0) + barrel;
    if (barrel) {
      this.root.position.z += (this.top / 2) * size * (1 - Math.cos(barrel));
    }
    const squash = more.squash ?? 0;
    if (squash > 0 || this.squashed) {
      // (chargé à fond, il tremble)
      const shake = squash > 0.97 ? Math.sin(performance.now() * 0.09) : 0;
      const flat = 1 - 0.24 * squash + 0.02 * shake;
      const wide = 1 + 0.09 * squash;
      this.upright.scale.set(wide, flat, wide);
      this.squashed = squash > 0;
    }
    this.kart.update(
      dt,
      {
        speed: (Math.abs(racer.speed) * TICKS_PER_SECOND) / this.scale / size,
        steer: -lean,
        boost: (more.boost ?? racer.bonus > 1) ? 1 : 0,
        drift: more.drift ?? 0,
        fire: more.fire ?? 0,
        arm: more.arm ?? 0,
        float: more.float ?? 0,
        sail: more.sail ?? 0,
        claws: more.claws ?? 0,
        studs: more.studs ?? 0,
        obsidian: more.obsidian ?? 0,
        lantern: more.lantern ?? 0,
        rotors: more.rotors ?? 0,
        airborne: racer.airborne,
      },
      more.fx,
      more.far
    );
  }

  /**
   * Its pose as drawn, in the world: the slope, a drift, a jump, its size. Its left on x,
   * up on y, its front on z, from the middle of its wheels' line; false: no model
   */
  frame(out: Matrix4): boolean {
    if (!this.kart || !this.host) {
      return false;
    }
    this.upright.updateWorldMatrix(true, false);
    out.copy(this.upright.matrixWorld);
    return true;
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
      shrunkHeight(
        racer.driver.stats.width * WHEEL_LINE,
        this.size,
        this.standing
      ) -
      racer.zBeforeJump +
      this.top * share * this.size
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
 *
 * L'ombre au sol (retouches des ombres v2) : chaque kart la sienne. La couleur des
 * lumières est lue par objet (hub/tsl/hub-kart-lights.tsl.ts) : un objet sous la
 * racine d'un kart (HubKart3d, marquée) a la lumière directe ôtée et un peu
 * d'ambiante selon l'ombre à SA place (lue une fois par image et par kart, adoucie) ;
 * les autres (les boss) la lumière entière. Aucune lumière ni variante de plus.
 */
export class HubKartLights {
  readonly group = new Group();
  private readonly ambient = new AmbientLight("#ffffff", 0);
  private readonly sun = new DirectionalLight("#ffffff", 0);
  private readonly moon = new DirectionalLight("#ffffff", 0);
  /** L'image (update) : l'ombre de chaque kart lue une fois par image */
  private frame = 0;
  private shadeSource: KartShadeSource | null = null;
  /** Les karts dessinés (leur ombre : hubDebug.shadows) */
  private readonly seen = new Set<KartShade>();
  /** La lumière d'une salle, par lumière de three */
  private readonly roomAmbient = new Color().setRGB(...ROOM_AMBIENT);
  private readonly roomSun = new Color();
  private readonly roomMoon = new Color();

  constructor(scene: Scene) {
    const nodes = hubNodes();
    if (nodes) {
      const shade = (object: Object3D) => this.shadeOf(object);
      const lit = this.ambient as unknown as { colorNode: unknown };
      const share = (object: Object3D) => this.stateOf(object)?.room ?? 0;
      lit.colorNode = nodes.shadedLight(this.ambient, shade, SHADOW_AMBIENT, {
        color: this.roomAmbient,
        share,
      });
      for (const [light, color] of [
        [this.sun, this.roomSun],
        [this.moon, this.roomMoon],
      ] as const) {
        (light as unknown as { colorNode: unknown }).colorNode =
          nodes.shadedLight(light, shade, SHADOW_DIRECT, { color, share });
      }
    }
    this.group.add(this.ambient, this.sun, this.moon);
    this.group.add(this.sun.target, this.moon.target);
    scene.add(this.group);
  }

  /** L'ombre de chaque kart dessiné à l'image d'avant (hubDebug.shadows) */
  describe(): string {
    const shades: string[] = [];
    for (const state of this.seen) {
      if (state.frame < this.frame - 1) {
        this.seen.delete(state);
      } else {
        shades.push(state.value.toFixed(2));
      }
    }
    return `karts : ${shades.join(", ") || "aucun"}`;
  }

  /** D'où lire les ombres au sol (null : aucune) */
  setShadeSource(source: KartShadeSource | null) {
    this.shadeSource = source;
  }

  /**
   * L'ombre au sol sur l'objet dessiné (0..1) : celle du kart dont il fait partie (sa
   * racine marquée, HubKart3d), lue à sa place une fois par image et adoucie ; 0 hors
   * d'un kart
   */
  shadeOf(object: Object3D): number {
    return this.stateOf(object)?.value ?? 0;
  }

  /** La lumière à la place du kart dont `object` fait partie, lue une fois par image */
  private stateOf(object: Object3D): KartShade | null {
    let root: Object3D | null = object;
    while (root && !root.userData[KART_SHADE]) {
      root = root.parent;
    }
    if (!root) {
      return null;
    }
    const state = root.userData[KART_SHADE] as KartShade;
    if (state.frame !== this.frame) {
      state.frame = this.frame;
      this.seen.add(state);
      const m = root.matrixWorld.elements;
      const target = this.shadeSource
        ? this.shadeSource(m[12], -m[13], m[14] + KART_MIDDLE)
        : 0;
      state.value += (target - state.value) * KART_SHADE_EASE;
      state.room = roomLight(m[12], -m[13], m[14] + KART_MIDDLE);
    }
    return state;
  }

  /**
   * The hour's light (the island's, hub-light.ts), around `at` (scene) ; l'ombre au
   * sol de chaque kart vient ensuite, objet par objet (shadeOf)
   */
  update(at: Vector3) {
    const L = HUB_LIGHT;
    this.frame++;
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
    this.ambient.intensity = AMBIENT_GAIN;
    this.sun.color
      .copy(L.uSunColor.value)
      .multiplyScalar(1 - craterAt(at.x, at.y, at.z) * (1 - CRATER_SUN));
    this.sun.intensity = SUN_GAIN;
    this.sun.position.copy(L.uSunDir.value).multiplyScalar(LIGHT_REACH);
    this.moon.color.copy(L.uMoonColor.value);
    this.moon.intensity = MOON_GAIN;
    this.moon.position.copy(L.uMoonDir.value).multiplyScalar(LIGHT_REACH);
    // (dans une salle : celle des deux qui vient d'en haut tient lieu de lustre)
    const day = Math.min(1, Math.max(0, L.uSunDir.value.z * 4));
    this.roomSun.setRGB(...ROOM_DIRECT).multiplyScalar(day);
    this.roomMoon.setRGB(...ROOM_DIRECT).multiplyScalar(1 - day);
  }

  dispose() {
    this.group.removeFromParent();
  }
}
