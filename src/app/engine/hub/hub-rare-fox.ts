import {
  AdditiveBlending,
  BufferGeometry,
  Camera,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import type { FaunaSighting, FaunaSpot } from "./carnet/carnet-detect";
import type { FaunaTrack } from "./hub-fauna-track";
import { litByHub } from "./hub-light";
import { fox } from "./hub-wildlife";
import type { Island } from "./island";
import { LowPolyBuilder } from "../world/lowpoly";

/**
 * The island's first rare animal: the white fox of the « Sanctuaire du Renard blanc »
 * (design/roam-riders.pen, « 11 · Faune rare »). Out only at night (RARE_FOX_HOURS,
 * the island's clock) when the mist is on the sakura hills (RARE_FOX_MISTS, the
 * shrine's biome's weather), at one of its few places by the shrine (laid off line,
 * tools/hub/rare_fauna.py: island.json `rareFauna`; the island's night picks which,
 * rareFoxSpot), never drawn at random here. It sits there glowing azure: the lit
 * model of the woods' fox in white (hub-wildlife.ts fox, its faces glowing at night),
 * a soft disc of light on the ground round it and a halo (one additive material,
 * no light: a light more would build every material again). Found as the other
 * animals (the notebook, 4 times a second: on screen and within RARE_FOX_SEEN_REACH);
 * the kart nearer than RARE_FOX_FLEE_REACH, it fades out in a flash of light and comes
 * back RARE_FOX_AWAY later if it is still night and misty.
 *
 * Mobile first: 3 draws at most (none while it is away), about 330 triangles; its
 * objects in the scene from the island's load, hidden: their pipelines compiled with
 * the rest (hub-compile.ts: `everywhere` shows them for it), no hitch when it shows.
 */

/** Its notebook's page (carnet-catalog.ts) and its one key */
export const RARE_FOX_SPECIES = "renard-blanc";
/** Its sighting's prop's name: its track in the discovery's mirror (hub-fauna-track.ts) */
export const RARE_FOX_PROP = "rarefox";
/** Its hours: from 21 h to 5 h (the island's clock) */
export const RARE_FOX_HOURS: readonly [from: number, to: number] = [21, 5];
/** The misty weathers it comes out in (hub-weather-catalog.ts) */
export const RARE_FOX_MISTS: ReadonlySet<string> = new Set([
  "fog",
  "sea-mist",
  "morning-mist",
  "fairy-mist",
  "crystal-mist",
]);
/** The biome whose weather counts (its shrine's: the sakura hills) */
export const RARE_FOX_BIOME = "sakura";
/** Found within this distance of the kart (map px), on screen */
export const RARE_FOX_SEEN_REACH = 250;
/** The kart nearer than this (map px): it fades out in a flash */
export const RARE_FOX_FLEE_REACH = 60;
/** ... and is back this long later (s), if still night and misty */
export const RARE_FOX_AWAY = 120;
/**
 * Its scale (model units to px): ~9 px long, its ears ~4.5 px up, half again the
 * forest fox (a spirit), no more: its halo and its disc of light (px) show it afar
 */
export const RARE_FOX_SCALE = 1;
/** On screen: its centre within this share of the screen's half (NDC) */
const SEEN_FRAME = 0.92;
/** Its body's centre over its foot (model units), its size round it */
const BODY_Z = 2.4;
const BODY_RADIUS = 6;
/** The disc of light on the ground: its radius (px), its rings, its sides, its strength */
const DISC_RADIUS = 50;
const DISC_RINGS = 4;
const DISC_SIDES = 24;
const DISC_STRENGTH = 0.55;
/** The halo round it: its radius (px), its sides, its strength */
const HALO_RADIUS = 22;
const HALO_SIDES = 16;
const HALO_STRENGTH = 0.85;
/** Coming out, fading away, the flash (s) */
const APPEAR = 1.2;
const FADE = 1.5;
const FLASH = 0.9;
/** Its azure (linear: the colors as they are) */
const AZURE = [0.5, 0.89, 1] as const;
/** The white fox's colors (its faces glowing: litByHub's bright) */
const WHITE_COAT = {
  coat: "#f4fcff",
  pale: "#ffffff",
  dark: "#9fdcf2",
  brush: "#e6f8ff",
};

/** One of its places (island.json `rareFauna`: map px, a prop's turn in degrees) */
export type RareSpot = readonly [x: number, y: number, turn: number];

/** A rare animal's places on the island (tools/hub/rare_fauna.py) */
export interface RareFauna {
  species: string;
  spots: RareSpot[];
}

/** Is it its hour (the island's clock, 0..24) */
export function rareFoxHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  const [from, to] = RARE_FOX_HOURS;
  return h >= from || h < to;
}

/** Is it its weather (its biome's, HUB_WEATHERS' id) */
export function rareFoxWeather(weather: string | null | undefined): boolean {
  return !!weather && RARE_FOX_MISTS.has(weather);
}

/** Can it be out: its hour and its weather */
export function rareFoxOut(
  hour: number,
  weather: string | null | undefined
): boolean {
  return rareFoxHour(hour) && rareFoxWeather(weather);
}

/**
 * Which of its places tonight: the island's night (its hours gone by, the clock's
 * total: a night from 21 h to 5 h is one), the same all night long
 */
export function rareFoxSpot(count: number, totalHours: number): number {
  if (count <= 0) {
    return -1;
  }
  const night = Math.floor((totalHours + 24 - RARE_FOX_HOURS[0]) / 24);
  return ((night % count) + count) % count;
}

/** Is a sighting's prop the white fox */
export function isRareFox(prop: string): boolean {
  return prop === RARE_FOX_PROP;
}

/** The mirror's track: it sits still, its body's centre over its foot */
export const RARE_FOX_TRACK: FaunaTrack = {
  members: 1,
  radius: BODY_RADIUS,
  at: (_k, _seed, _t, _night, out) => {
    out.set(0, 0, BODY_Z);
    return true;
  },
};

/** Where it is in its life */
export type RareFoxState = "hidden" | "appearing" | "out" | "fading" | "flash";

/** A disc's (or a halo's) fan: its rings' vertices, bright in the middle */
function fan(
  radius: number,
  rings: number,
  sides: number,
  strength: number
): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const vertex = (ring: number, side: number) => {
    const r = (ring / rings) * radius;
    const a = (side / sides) * Math.PI * 2;
    // (bright at its middle, nothing at its rim: additive)
    const k = (1 - ring / rings) ** 1.6 * strength;
    positions.push(Math.cos(a) * r, Math.sin(a) * r, 0);
    colors.push(AZURE[0] * k, AZURE[1] * k, AZURE[2] * k);
  };
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      // (the middle: a fan; further out: a quad between two rings)
      vertex(ring, side);
      vertex(ring + 1, side);
      vertex(ring + 1, side + 1);
      if (ring > 0) {
        vertex(ring, side);
        vertex(ring + 1, side + 1);
        vertex(ring, side + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** The white fox's model: the woods' fox in white, its faces glowing (litByHub) */
function whiteFox(): BufferGeometry {
  const builder = new LowPolyBuilder(() => 0, 7);
  builder.albedo = true;
  fox(builder, (_m, _k, draw) => draw(), WHITE_COAT);
  const mesh = builder.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  const geometry = mesh.geometry;
  // (its faces glowing at night, toon shaded: two tones by their turn to the moon)
  const position = geometry.getAttribute("position");
  const color = geometry.getAttribute("color");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const light = new Vector3(-0.3, -0.5, 0.8).normalize();
  for (let k = 0; k < position.count; k += 3) {
    a.fromBufferAttribute(position, k);
    b.fromBufferAttribute(position, k + 1).sub(a);
    c.fromBufferAttribute(position, k + 2).sub(a);
    const lit = Math.abs(b.cross(c).normalize().dot(light)) > 0.45;
    const shade = lit ? 1 : 0.8;
    for (let v = k; v < k + 3; v++) {
      color.setXYZ(
        v,
        // (the glow's flag: red + 2, hub-functions.tsl.ts hubGlowDecode)
        Math.min(1, color.getX(v) * shade) + 2,
        color.getY(v) * shade,
        Math.min(1, color.getZ(v) * (shade + 0.08))
      );
    }
  }
  return geometry;
}

/**
 * The white fox on the island: its objects (in the near scene, hidden), its state each
 * frame, its sighting for the notebook
 */
export class HubRareFox {
  /** Its objects (hub.service adds it to the scene: compiled with it) */
  readonly group = new Group();
  private readonly body = new Group();
  private readonly model: Mesh;
  private readonly disc: Mesh;
  private readonly halo: Mesh;
  private readonly glow: MeshBasicMaterial;
  private readonly spots: readonly RareSpot[];
  /** Its place now (-1: none yet), its foot's ground (null: not known yet) */
  private index = -1;
  private ground: number | null = null;
  private stateNow: RareFoxState = "hidden";
  /** Time in its state (s), its own clock (s), when it may come back (its clock) */
  private since = 0;
  private time = 0;
  private backAt = 0;
  private readonly point = new Vector3();
  private readonly ndc = new Vector3();

  /** The white fox of the island's rare animals, null: none laid there */
  static create(island: Island): HubRareFox | null {
    const fauna = island.info.rareFauna?.find(
      (r) => r.species === RARE_FOX_SPECIES
    );
    if (!fauna || fauna.spots.length === 0) {
      return null;
    }
    return new HubRareFox(island, fauna.spots);
  }

  constructor(
    private readonly island: Island,
    spots: readonly RareSpot[]
  ) {
    this.spots = spots;
    const model = new Mesh(
      whiteFox(),
      litByHub(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))
    );
    // (its model faces +x, a prop's front +y)
    model.rotation.z = Math.PI / 2;
    model.scale.setScalar(RARE_FOX_SCALE);
    this.model = model;
    this.glow = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      // (additive: one pass for both faces, as the markers' beams)
      forceSinglePass: true,
      fog: false,
    });
    this.disc = new Mesh(
      fan(DISC_RADIUS, DISC_RINGS, DISC_SIDES, DISC_STRENGTH),
      this.glow
    );
    this.halo = new Mesh(
      fan(HALO_RADIUS, 2, HALO_SIDES, HALO_STRENGTH),
      this.glow
    );
    this.disc.renderOrder = 6;
    this.halo.renderOrder = 7;
    this.body.add(model);
    this.group.add(this.body, this.disc, this.halo);
    this.group.name = "rare-fox";
    this.group.visible = false;
  }

  /** Where it is in its life */
  get state(): RareFoxState {
    return this.stateNow;
  }

  /** Its place now (map px), null: none */
  get spot(): RareSpot | null {
    return this.spots[this.index] ?? null;
  }

  /** Its place tonight (map px) whatever its state (the console's teleport) */
  spotAt(totalHours: number): RareSpot | null {
    return this.spots[rareFoxSpot(this.spots.length, totalHours)] ?? null;
  }

  /** Back at once if it is out of its time away (the console's) */
  callBack() {
    this.backAt = this.time;
    if (this.stateNow === "flash" || this.stateNow === "fading") {
      this.set("hidden");
    }
  }

  /**
   * Each frame: dt (s), the kart at map (x, y), the island's hour and hours gone by,
   * its biome's weather (HUB_WEATHERS' id), the camera (its halo facing it)
   */
  update(
    dt: number,
    kartX: number,
    kartY: number,
    hour: number,
    totalHours: number,
    weather: string | null,
    camera: Camera
  ) {
    this.time += dt;
    this.since += dt;
    const out = rareFoxOut(hour, weather);
    const index = rareFoxSpot(this.spots.length, totalHours);
    const state = this.stateNow;
    if (state === "hidden") {
      if (out && this.time >= this.backAt && this.place(index)) {
        this.set("appearing");
      }
    } else if (!out && (state === "appearing" || state === "out")) {
      this.set("fading");
    } else if (state === "appearing" && this.since >= APPEAR) {
      this.set("out");
    } else if (
      (state === "fading" && this.since >= FADE) ||
      (state === "flash" && this.since >= FLASH)
    ) {
      this.set("hidden");
    }
    const spot = this.spot;
    if (
      spot &&
      (this.stateNow === "out" || this.stateNow === "appearing") &&
      Math.hypot(kartX - spot[0], kartY - spot[1]) < RARE_FOX_FLEE_REACH
    ) {
      // (too near: gone in a flash, back later)
      this.set("flash");
      this.backAt = this.time + RARE_FOX_AWAY;
    }
    this.draw(camera);
  }

  /**
   * Is it found now by `camera` (the chase camera, its matrices up to date): out,
   * within RARE_FOX_SEEN_REACH of the kart (map px), in the camera's view: its
   * sighting, else null
   */
  sighting(camera: Camera, kartX: number, kartY: number): FaunaSighting | null {
    const spot = this.spot;
    if (
      !spot ||
      this.ground === null ||
      (this.stateNow !== "out" && this.stateNow !== "appearing") ||
      Math.hypot(kartX - spot[0], kartY - spot[1]) > RARE_FOX_SEEN_REACH
    ) {
      return null;
    }
    const ndc = this.ndc
      .set(spot[0], -spot[1], this.ground + BODY_Z * RARE_FOX_SCALE)
      .project(camera);
    if (
      ndc.z > 1 ||
      Math.abs(ndc.x) > SEEN_FRAME ||
      Math.abs(ndc.y) > SEEN_FRAME
    ) {
      return null;
    }
    return {
      species: RARE_FOX_SPECIES,
      variant: 0,
      key: RARE_FOX_SPECIES,
      at: this.spotOf(spot),
    };
  }

  /** Its sighting's place (the discovery's mirror and pointer aim at it) */
  private spotOf(spot: RareSpot): FaunaSpot {
    return {
      x: spot[0],
      y: spot[1],
      prop: RARE_FOX_PROP,
      scale: RARE_FOX_SCALE,
      rotation: (spot[2] * Math.PI) / 180,
    };
  }

  dispose() {
    this.group.removeFromParent();
    this.model.geometry.dispose();
    (this.model.material as MeshBasicMaterial).dispose();
    this.disc.geometry.dispose();
    this.halo.geometry.dispose();
    this.glow.dispose();
  }

  private set(state: RareFoxState) {
    this.stateNow = state;
    this.since = 0;
  }

  /**
   * Put at its place `index`: its ground known (its region loaded), its disc laid on
   * the relief round it. False: not yet (its region not loaded)
   */
  private place(index: number): boolean {
    const spot = this.spots[index];
    const island = this.island;
    if (!spot) {
      return false;
    }
    if (index === this.index && this.ground !== null) {
      return true;
    }
    const size = island.info.region * island.info.cell;
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const x = spot[0] + dx * DISC_RADIUS;
      const y = spot[1] + dy * DISC_RADIUS;
      if (!island.region(Math.floor(x / size), Math.floor(y / size))) {
        return false;
      }
    }
    this.index = index;
    const ground = island.heightAt(spot[0], spot[1]);
    this.ground = ground;
    this.group.position.set(spot[0], -spot[1], ground);
    this.body.rotation.z = (spot[2] * Math.PI) / 180;
    // (the disc on the relief: each vertex a little over the ground under it)
    const disc = this.disc.geometry.getAttribute("position");
    for (let k = 0; k < disc.count; k++) {
      const vx = disc.getX(k);
      const vy = disc.getY(k);
      disc.setZ(k, island.heightAt(spot[0] + vx, spot[1] - vy) - ground + 0.8);
    }
    disc.needsUpdate = true;
    this.disc.geometry.computeBoundingSphere();
    return true;
  }

  /** Its objects as its state wants them */
  private draw(camera: Camera) {
    const state = this.stateNow;
    const group = this.group;
    group.visible = state !== "hidden";
    if (!group.visible) {
      return;
    }
    const t = this.since;
    // (its presence: in, full, out; the flash's light)
    let body = 1;
    let light = 1;
    let halo = 1;
    switch (state) {
      case "appearing": {
        const k = Math.min(1, t / APPEAR);
        body = k * k * (3 - 2 * k);
        light = body;
        halo = 1 + (1 - body) * 0.8;

        break;
      }
      case "fading": {
        body = Math.max(0, 1 - t / FADE);
        light = body;

        break;
      }
      case "flash": {
        const k = Math.min(1, t / FLASH);
        body = Math.max(0, 1 - k * 4);
        light = k < 0.2 ? 1 + k * 10 : Math.max(0, 3 * (1 - k) * 1.25);
        halo = 1 + k * 3;

        break;
      }
      // No default
    }
    // (breathing, its head turned a little now and then)
    const breath = Math.sin(this.time * 2.1) * 0.25;
    this.model.position.z = breath * 0.4;
    this.model.rotation.z =
      Math.PI / 2 + Math.sin(this.time * 0.37) * 0.12 * body;
    this.model.scale.setScalar(RARE_FOX_SCALE * Math.max(0.001, body));
    this.model.visible = body > 0.01;
    const pulse = 0.85 + Math.sin(this.time * 2.6) * 0.15;
    this.glow.opacity = Math.min(1, light * pulse);
    this.disc.scale.setScalar(0.6 + 0.4 * Math.min(1, light));
    this.halo.position.set(0, 0, BODY_Z * RARE_FOX_SCALE + 1);
    this.halo.scale.setScalar(halo * (0.95 + breath * 0.1));
    // (the halo facing the camera)
    this.halo.quaternion.copy(camera.quaternion);
  }
}
