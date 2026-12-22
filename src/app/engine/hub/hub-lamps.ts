import { BufferGeometry, Color, Mesh } from "three";
import {
  DAYLIGHT_COLOR,
  HUB_LIGHT,
  HUB_LOCAL_LIGHTS,
  LOCAL_LIGHT_COLOR,
  LOCAL_DAY,
  LOCAL_LIGHT_FALL,
  UNDER_AMBIENT,
} from "./hub-light";
import { mineLanterns } from "./hub-decks";
import { GORGE_MINE, MINE } from "./hub-props";
import { HubUniformsMaterial, ShaftRayUniforms } from "./hub-node-materials";
import { shaftRay } from "./hub-shaft-ray";
import { IslandTunnel, propGround } from "./hub-tunnels";
import type { Island } from "./island";

/** The lanterns' type (Gorge rouage's mine, tools/hub/gorge_mine.py) */
const LAMP_TYPE = "gorgemine";
/**
 * La Mine de cristaux (tools/hub/crystal_mine.py, island.json `caves`) : le type de
 * ses pièces, celles qui portent une lanterne (MINE : la lanterne sur son poteau, le
 * portique, l'arche, le cadre de la bouche) et la place de leur verre (unités de
 * modèle, +y devant) ; le style de ses tabliers (leurs lanternes : mineLanterns) ;
 * la lueur de la carte des lueurs sous la roche (uUnderZ.w : ses cristaux luisent de
 * jour comme de nuit)
 */
const CAVE_TYPE = "mineprop";
const CAVE_LANTERNS: readonly [number, number, number, number][] = [
  [MINE.bits.lantern, 0, 3.5, MINE.lantern.height - 2.8],
  [MINE.bits.portal, -MINE.portal.half + 2, 5.6, MINE.portal.top - 9.7],
  [MINE.bits.portal, MINE.portal.half - 2, 5.6, MINE.portal.top - 9.7],
  [MINE.bits.arch, -MINE.arch.half + 3, 0, MINE.arch.top - 7.6],
  [MINE.bits.arch, MINE.arch.half - 3, 0, MINE.arch.top - 7.6],
  [MINE.bits.mouth, 0, 4, MINE.mouth.top - 3.5],
];
const CAVE_DECK = "mine";
const CAVE_GLOW = 1;
/** A light's reach (px): nothing lit beyond */
export const LAMP_REACH = 140;
/** A light's strength (its color times this at the lantern) */
export const LAMP_STRENGTH = 1.7;
/** px: a light hangs this far in front of its lantern (off the wall it hangs on) */
const LAMP_OUT = 6;
/** The lanterns looked up within this distance of the kart (map px) */
const LOOK_REACH = 420;
/** ... again when the kart moved this far, or after this long (s: the regions load) */
const LOOK_STEP = 24;
const LOOK_EVERY = 0.5;
/** A light fades in or out in this long (s): no jump as they pass from one to another */
const FADE = 0.45;
/** The lights and the shade come on this close to the underground (map px) */
const NEAR = 180;
/** ... and fade in or out in this long (s) */
const ON_FADE = 0.6;
/** The underground's box: past its galleries' walls (px), its soft edge inward */
const UNDER_PAST = 24;
const UNDER_SOFT = 24;
/** Its floor's and top's heights over the galleries' floor (px: under the rock) */
const UNDER_LOW = -6;
const UNDER_HIGH = 20;
/** The kart (a sprite facing the camera): the share of a light's incidence it gets */
const KART_INCIDENCE = 0.75;
/**
 * The daylight down the air shaft: its strength at noon (its light the sky's,
 * DAYLIGHT_COLOR), the sun's light (luminance) that is a full day, the moonlight's
 * share at night (a faint glow)
 */
export const SHAFT_STRENGTH = 1.8;
const FULL_SUN = 0.55;
export const SHAFT_MOON = 0.06;

/**
 * An underground (the gorge's mine's galleries, a cave): its box (map px), its floor
 * and the height over which the rock is, the glow map's light under it (0..1, by
 * day), a cave's lanterns on its decks (world)
 */
interface Underground {
  box: [number, number, number, number];
  floor: number;
  top: number;
  glow: number;
  cave: boolean;
  decks: [number, number, number][];
}

interface LampSlot {
  /** The lantern's key (its world place, rounded), "" free */
  key: string;
  x: number;
  y: number;
  z: number;
  /** 0..1: its fade */
  w: number;
  /** The daylight down the shaft (not a lantern) */
  day: boolean;
}

/**
 * The mine's lanterns lighting it for real: a small pool of lights (the profile's
 * `localLights`, at most HUB_LOCAL_LIGHTS: the shaders' fixed count, no recompiling)
 * hung on the lanterns nearest the kart, passed from one to the next as it drives
 * (each fading out, the next fading in), on only while the kart is in the mine or at
 * its mouth (hub-light.ts HUB_LIGHT, its local lights: their light on every lit facet, the walls,
 * the floor, its rails, the wagons; the kart's sprite tinted here). Under the rock
 * the sun and the moon are kept out (the galleries' box, uUnderBox): the lanterns
 * make the light there. Elsewhere on the island nothing is computed.
 */
export class HubLamps {
  private readonly slots: LampSlot[];
  private readonly type: number;
  private readonly caveType: number;
  /** The undergrounds: the gorge's mine's galleries, the caves */
  private readonly unders: Underground[] = [];
  /** The one the kart is by (its uniforms set), null: none yet */
  private under: Underground | null = null;
  /** Its box (map px), its floor, its top; null: no underground */
  private box: [number, number, number, number] | null = null;
  private floor = 0;
  private top = 0;
  private lamps: Lamp[] = [];
  /** The daylight's ray down the shaft (hub.service adds it to the scene) */
  readonly ray: Mesh<BufferGeometry, HubUniformsMaterial<ShaftRayUniforms>> =
    shaftRay();
  /** 0..1: the daylight now (the sun's, a little moonlight) */
  private daylight = 0;
  private lookAt: [number, number, number] = [Infinity, Infinity, -Infinity];
  private time = 0;
  private on = 0;
  /** A shaft among the pieces near the kart (its ray placed on it) */
  private shaft = false;

  constructor(
    private readonly island: Island,
    count: number
  ) {
    this.type = island.info.propTypes.indexOf(LAMP_TYPE);
    this.caveType = island.info.propTypes.indexOf(CAVE_TYPE);
    this.slots = Array.from(
      { length: Math.max(0, Math.min(HUB_LOCAL_LIGHTS, count)) },
      () => ({ key: "", x: 0, y: 0, z: 0, w: 0, day: false })
    );
    // (each group of galleries joined end to end its own underground: Gorge rouage's
    // mine, the prelude's tunnel under the sea — 2026-12-22 : the largest group alone
    // was the prelude's, the mine had lost its lanterns ; a lone roofed tunnel far
    // away, the pirates' cave, left out: one box over both would shade the island)
    const groups = galleryGroups(
      (island.info.tunnels ?? []).filter((t) => t.roof !== undefined)
    ).filter((group, k) => k === 0 || group.length >= GROUP_MIN);
    for (const galleries of this.type >= 0 ? groups : []) {
      this.unders.push({
        box: underBox(galleries),
        floor: Math.min(...galleries.map((t) => Math.min(t.a[2], t.b[2]))),
        top:
          Math.max(
            ...galleries.map((t) => Math.max(t.a[2], t.b[2]) + (t.roof ?? 0))
          ) + UNDER_HIGH,
        glow: 0,
        cave: false,
        decks: [],
      });
    }
    // (les cavernes : leur boîte, sous leur plafond ; les lanternes de leurs tabliers)
    for (const [x0, y0, x1, y1, floor, top] of island.info.caves ?? []) {
      const decks = (island.info.decks ?? [])
        .filter(
          (deck) =>
            deck.style === CAVE_DECK &&
            deck.line.some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)
        )
        .flatMap((deck) => mineLanterns(deck));
      this.unders.push({
        box: [x0, y0, x1, y1],
        floor,
        top,
        glow: CAVE_GLOW,
        cave: true,
        decks,
      });
    }
    this.use(this.unders[0] ?? null);
    HUB_LIGHT.uLocalOn.value.set(0, LAMP_REACH, this.top, 0);
  }

  /** The underground the kart is by: its uniforms (world: y = -map y) */
  private use(under: Underground | null) {
    if (under === this.under || !under) {
      return;
    }
    this.under = under;
    this.box = under.box;
    this.floor = under.floor;
    this.top = under.top;
    const [x0, y0, x1, y1] = under.box;
    HUB_LIGHT.uUnderBox.value.set(x0, -y1, x1, -y0);
    HUB_LIGHT.uUnderZ.value.set(
      this.floor + UNDER_LOW,
      this.top,
      UNDER_SOFT,
      under.glow
    );
  }

  /** The lights in use (the profile's count) */
  get count(): number {
    return this.slots.length;
  }

  /** 0..1: how much the lights and the shade are on */
  get level(): number {
    return this.on;
  }

  /** The lights in use now: their world place and strength (a daylight's: `day`) */
  lights(): { x: number; y: number; z: number; w: number; day: boolean }[] {
    return this.slots
      .filter((s) => s.key !== "" && s.w > 0)
      .map((s) => ({
        x: s.x,
        y: s.y,
        z: s.z,
        w: s.w * this.on * (s.day ? this.daylight : 1),
        day: s.day,
      }));
  }

  /** Each frame: the kart at map (x, y), its ground `h`; dt in s */
  update(dt: number, x: number, y: number, h: number) {
    // (the underground the kart is by, while the lights are out: another's far away)
    if (this.on <= 0 && this.unders.length > 1) {
      const by = this.unders.find(
        (u) =>
          x >= u.box[0] - NEAR &&
          x <= u.box[2] + NEAR &&
          y >= u.box[1] - NEAR &&
          y <= u.box[3] + NEAR
      );
      if (by) {
        this.use(by);
      }
    }
    const box = this.box;
    const uniforms = HUB_LIGHT;
    if (!box || this.slots.length === 0) {
      uniforms.uLocalOn.value.x = 0;
      uniforms.uLocalOn.value.w = 0;
      this.ray.visible = false;
      return;
    }
    this.time += dt;
    this.daylight = daylight();
    const [x0, y0, x1, y1] = box;
    const near =
      x >= x0 - NEAR &&
      x <= x1 + NEAR &&
      y >= y0 - NEAR &&
      y <= y1 + NEAR &&
      h <= this.top;
    this.on = step(this.on, near ? 1 : 0, dt / ON_FADE);
    if (this.on <= 0) {
      for (const slot of this.slots) {
        slot.key = "";
        slot.w = 0;
      }
      uniforms.uLocalOn.value.x = 0;
      uniforms.uLocalOn.value.w = 0;
      this.ray.visible = false;
      return;
    }
    const [lx, ly, lt] = this.lookAt;
    if (
      Math.hypot(x - lx, y - ly) >= LOOK_STEP ||
      this.time - lt >= LOOK_EVERY
    ) {
      this.lookAt = [x, y, this.time];
      this.lamps = this.lanterns(x, y);
    }
    // (the nearest lanterns wanted, the others let go)
    const wx = x;
    const wy = -y;
    const wanted = this.lamps
      .map((lamp) => ({ lamp, d: Math.hypot(lamp.x - wx, lamp.y - wy) }))
      .filter((e) => e.d < LAMP_REACH + LOOK_STEP * 2)
      .sort((a, b) => a.d - b.d)
      .slice(0, this.slots.length)
      .map((e) => e.lamp);
    const keys = new Set(wanted.map((lamp) => lamp.key));
    const rate = dt / FADE;
    for (const slot of this.slots) {
      if (slot.key === "") {
        continue;
      }
      slot.w = step(slot.w, keys.has(slot.key) ? 1 : 0, rate);
      if (slot.w <= 0 && !keys.has(slot.key)) {
        slot.key = "";
      }
    }
    for (const lamp of wanted) {
      if (this.slots.some((s) => s.key === lamp.key)) {
        continue;
      }
      const free = this.slots.find((s) => s.key === "");
      if (!free) {
        break;
      }
      Object.assign(free, lamp, { w: 0 });
    }
    const values = uniforms.uLocalLights.value;
    this.slots.forEach((slot, i) => {
      // (the daylight: negative, the sky's color, by the hour)
      const strength = slot.day
        ? -this.daylight * SHAFT_STRENGTH
        : LAMP_STRENGTH;
      values[i].set(
        slot.x,
        slot.y,
        slot.z,
        slot.key === "" ? 0 : slot.w * this.on * strength
      );
    });
    const ray = this.ray;
    ray.material.uniforms["uStrength"].value = this.on * this.daylight;
    ray.material.uniforms["uTime"].value = this.time % 3600;
    ray.visible = this.on > 0 && this.daylight > 0.005 && this.shaft;
    uniforms.uLocalOn.value.set(
      this.slots.length,
      LAMP_REACH,
      this.top,
      this.on
    );
  }

  /**
   * The kart's sprite's color (its light as a facet facing the sky's, `out`) in the
   * mine: out of the sun, lit by the lanterns near it (world x, y, z of its middle)
   */
  tint(out: Color, x: number, y: number, z: number): Color {
    if (this.on <= 0 || !this.box) {
      return out;
    }
    const [x0, y0, x1, y1] = this.box;
    const my = -y;
    const inside =
      soft(x - x0) *
      soft(x1 - x) *
      soft(my - y0) *
      soft(y1 - my) *
      (z >= this.floor + UNDER_LOW && z <= this.top ? 1 : 0);
    out.multiplyScalar(1 - this.on * inside * (1 - UNDER_AMBIENT));
    let sum = 0;
    let day = 0;
    for (const slot of this.slots) {
      if (slot.key === "" || slot.w <= 0) {
        continue;
      }
      const d = Math.hypot(slot.x - x, slot.y - y, slot.z - z);
      const k = Math.max(1 - d / LAMP_REACH, 0);
      const light =
        ((slot.w *
          this.on *
          (slot.day ? this.daylight * SHAFT_STRENGTH : LAMP_STRENGTH) *
          k *
          k) /
          (1 + d * d * LOCAL_LIGHT_FALL)) *
        KART_INCIDENCE;
      if (slot.day) {
        day += light;
      } else {
        sum += light;
      }
    }
    // (out of the rock, in the sun, the lanterns hardly show: as in the shader)
    const under = this.on * inside;
    const share =
      under +
      (1 - under) * (LOCAL_DAY + (1 - LOCAL_DAY) * HUB_LIGHT.uNight.value);
    sum *= share;
    day *= share;
    return out.setRGB(
      out.r + LOCAL_LIGHT_COLOR[0] * sum + DAYLIGHT_COLOR[0] * day,
      out.g + LOCAL_LIGHT_COLOR[1] * sum + DAYLIGHT_COLOR[1] * day,
      out.b + LOCAL_LIGHT_COLOR[2] * sum + DAYLIGHT_COLOR[2] * day
    );
  }

  /** Off (the hub left) */
  dispose() {
    HUB_LIGHT.uLocalOn.value.set(0, 1, 0, 0);
    HUB_LIGHT.uUnderZ.value.set(0, 0, 0, 0);
    for (const value of HUB_LIGHT.uLocalLights.value) {
      value.set(0, 0, 0, 0);
    }
    this.ray.removeFromParent();
    this.ray.geometry.dispose();
    this.ray.material.dispose();
  }

  /** The lanterns of the regions loaded near map (x, y): their lights' world places */
  private lanterns(x: number, y: number) {
    if (this.under?.cave) {
      return this.caveLanterns(x, y, this.under);
    }
    const island = this.island;
    const shaftBit = GORGE_MINE.bits.shaft;
    const bits = GORGE_MINE.lanterns.reduce(
      (all, [bit]) => all | bit,
      shaftBit
    );
    const out: Lamp[] = [];
    this.shaft = false;
    for (const prop of island.propsNear(this.type, bits, x, y, LOOK_REACH)) {
      const variant = prop.hue ?? 0;
      const cos = Math.cos(prop.rotation);
      const sin = Math.sin(prop.rotation);
      const ground = propGround(island, prop) - 0.5;
      if ((variant & shaftBit) !== 0) {
        // (the air shaft: its daylight under the hole, its ray placed on it)
        const [mx, my, mz] = GORGE_MINE.shaft.light;
        const s = prop.scale;
        const wx = prop.x + s * (mx * cos - my * sin);
        const wy = -prop.y + s * (mx * sin + my * cos);
        const wz = ground + s * mz;
        out.push({
          key: `day ${Math.round(wx)},${Math.round(wy)}`,
          x: wx,
          y: wy,
          z: wz,
          day: true,
        });
        this.ray.position.set(prop.x, -prop.y, ground);
        this.ray.rotation.set(0, 0, prop.rotation);
        this.ray.scale.setScalar(s);
        this.ray.updateMatrix();
        this.shaft = true;
      }
      for (const [bit, mx, my, mz] of GORGE_MINE.lanterns) {
        if ((variant & bit) === 0) {
          continue;
        }
        // (hung LAMP_OUT px off its wall, toward the gallery's middle: x to 0; the
        // mouth's out in front of its face, +y)
        const off = LAMP_OUT / prop.scale;
        const lx =
          bit === GORGE_MINE.bits.mouth ? mx : mx - Math.sign(mx) * off;
        const ly = bit === GORGE_MINE.bits.mouth ? my + off : my;
        const s = prop.scale;
        const wx = prop.x + s * (lx * cos - ly * sin);
        const wy = -prop.y + s * (lx * sin + ly * cos);
        const wz = ground + s * mz;
        out.push({
          key: `${Math.round(wx)},${Math.round(wy)},${Math.round(wz)}`,
          x: wx,
          y: wy,
          z: wz,
          day: false,
        });
      }
    }
    return out;
  }

  /**
   * A cave's lanterns near map (x, y): those of its pieces (CAVE_LANTERNS) in the
   * regions loaded, those of its decks
   */
  private caveLanterns(x: number, y: number, under: Underground): Lamp[] {
    const out: Lamp[] = [];
    this.shaft = false;
    if (this.caveType >= 0) {
      const bits = CAVE_LANTERNS.reduce((all, [bit]) => all | bit, 0);
      for (const prop of this.island.propsNear(
        this.caveType,
        bits,
        x,
        y,
        LOOK_REACH
      )) {
        const variant = prop.hue ?? 0;
        const cos = Math.cos(prop.rotation);
        const sin = Math.sin(prop.rotation);
        const ground = propGround(this.island, prop) - 0.5;
        const s = prop.scale;
        for (const [bit, mx, my, mz] of CAVE_LANTERNS) {
          if ((variant & bit) === 0) {
            continue;
          }
          const wx = prop.x + s * (mx * cos - my * sin);
          const wy = -prop.y + s * (mx * sin + my * cos);
          const wz = ground + s * mz;
          out.push({
            key: `${Math.round(wx)},${Math.round(wy)},${Math.round(wz)}`,
            x: wx,
            y: wy,
            z: wz,
            day: false,
          });
        }
      }
    }
    for (const [wx, wy, wz] of under.decks) {
      if (Math.hypot(wx - x, -wy - y) < LOOK_REACH) {
        out.push({
          key: `${Math.round(wx)},${Math.round(wy)},${Math.round(wz)}`,
          x: wx,
          y: wy,
          z: wz,
          day: false,
        });
      }
    }
    return out;
  }
}

/** A light hung in the mine: its key (its place), world place, a daylight? */
interface Lamp {
  key: string;
  x: number;
  y: number;
  z: number;
  day: boolean;
}

/**
 * 0..1: the daylight down the shaft now: the sun's light (its luminance: low at the
 * twilights, in a storm), a faint glow of the moon at night
 */
export function daylight(): number {
  const sun = HUB_LIGHT.uSunColor.value;
  const lum = 0.299 * sun.r + 0.587 * sun.g + 0.114 * sun.b;
  return Math.min(
    1,
    Math.max(lum / FULL_SUN, SHAFT_MOON * HUB_LIGHT.uNight.value)
  );
}

/** A value stepped toward its target by at most `rate` */
function step(value: number, target: number, rate: number): number {
  return value < target
    ? Math.min(target, value + rate)
    : Math.max(target, value - rate);
}

/** The soft edge's ramp (px inside the box's edge) */
function soft(inside: number): number {
  const t = Math.min(1, Math.max(0, inside / UNDER_SOFT));
  return t * t * (3 - 2 * t);
}

/**
 * The galleries' box (map px: x0, y0, x1, y1): their bands, past their shut ends and
 * their sides by UNDER_PAST (the walls), not past an open end (the mouth: the bank
 * in front of it in the sun)
 */
/** Two galleries this close (map px, end to end) are one mine's */
const GALLERY_LINK = 400;
/** A group of galleries an underground of its own from this many, but the largest (HubLamps) */
const GROUP_MIN = 2;

/**
 * The roofed tunnels in groups of galleries joined end to end (GALLERY_LINK), the
 * largest first
 */
export function galleryGroups(tunnels: IslandTunnel[]): IslandTunnel[][] {
  const out: IslandTunnel[][] = [];
  let left = tunnels;
  while (left.length > 0) {
    const group = mineGalleries(left);
    out.push(group);
    left = left.filter((t) => !group.includes(t));
  }
  return out;
}

/**
 * The mine's galleries among the roofed tunnels: the largest group of galleries
 * joined end to end (GALLERY_LINK); the others, far away, left out
 */
export function mineGalleries(tunnels: IslandTunnel[]): IslandTunnel[] {
  const group = tunnels.map((_, i) => i);
  const root = (i: number): number =>
    group[i] === i ? i : (group[i] = root(group[i]));
  const near = (a: IslandTunnel, b: IslandTunnel) =>
    [a.a, a.b].some((p) =>
      [b.a, b.b].some(
        (q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < GALLERY_LINK
      )
    );
  for (let i = 0; i < tunnels.length; i++) {
    for (let j = i + 1; j < tunnels.length; j++) {
      if (near(tunnels[i], tunnels[j])) {
        group[root(i)] = root(j);
      }
    }
  }
  const sizes = new Map<number, number>();
  for (let i = 0; i < tunnels.length; i++) {
    sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1);
  }
  let best = -1;
  for (const [key, size] of sizes) {
    if (best < 0 || size > (sizes.get(best) ?? 0)) {
      best = key;
    }
  }
  return tunnels.filter((_, i) => root(i) === best);
}

export function underBox(
  galleries: IslandTunnel[]
): [number, number, number, number] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const t of galleries) {
    const dx = t.b[0] - t.a[0];
    const dy = t.b[1] - t.a[1];
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const across = t.width + UNDER_PAST;
    const [shutA, shutB] = t.shut ?? [true, true];
    const ends: [number, number, number][] = [
      [t.a[0], t.a[1], shutA ? -UNDER_PAST : 0],
      [t.b[0], t.b[1], shutB ? UNDER_PAST : 0],
    ];
    for (const [ex, ey, past] of ends) {
      for (const side of [-1, 1]) {
        const px = ex + ux * past - uy * across * side;
        const py = ey + uy * past + ux * across * side;
        x0 = Math.min(x0, px);
        y0 = Math.min(y0, py);
        x1 = Math.max(x1, px);
        y1 = Math.max(y1, py);
      }
    }
  }
  return [x0, y0, x1, y1];
}
