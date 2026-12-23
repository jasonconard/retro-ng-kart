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
import type { FaunaTrack } from "./hub-fauna-track";
import { litByHub } from "./hub-light";
import { fox } from "./hub-wildlife";
import type { Island } from "./island";
import { RareAnimal, RareSpot } from "./rare/rare-animal";
import { RareKind, inHours, spotOfDay } from "./rare/rare-table";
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

export type { RareFauna, RareSpot } from "./rare/rare-animal";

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

/** Is it its hour (the island's clock, 0..24) */
export function rareFoxHour(hour: number): boolean {
  return inHours(RARE_FOX_HOURS, hour);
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
  return spotOfDay(RARE_FOX_HOURS, count, totalHours);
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

/** Its life in the rare animals' common terms (rare/rare-animal.ts) */
const RARE_FOX: RareKind = {
  species: RARE_FOX_SPECIES,
  prop: RARE_FOX_PROP,
  hours: RARE_FOX_HOURS,
  weathers: [...RARE_FOX_MISTS],
  biome: RARE_FOX_BIOME,
  seen: RARE_FOX_SEEN_REACH,
  flee: RARE_FOX_FLEE_REACH,
  leaving: FLASH,
  away: RARE_FOX_AWAY - FLASH,
  middle: BODY_Z * RARE_FOX_SCALE,
  radius: BODY_RADIUS,
  show: { hour: 23, weather: "fog", from: 90 },
};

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
 * The white fox on the island: its objects (in the near scene, hidden); its life, its
 * sighting for the notebook: RareAnimal's
 */
export class HubRareFox extends RareAnimal {
  private readonly body = new Group();
  private readonly model: Mesh;
  private readonly disc: Mesh;
  private readonly halo: Mesh;
  private readonly glow: MeshBasicMaterial;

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

  constructor(island: Island, spots: readonly RareSpot[]) {
    super(RARE_FOX, island, spots);
    this.appear = APPEAR;
    this.fade = FADE;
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
  }

  protected override get footprint(): number {
    return DISC_RADIUS;
  }

  protected override get sightScale(): number {
    return RARE_FOX_SCALE;
  }

  /** Its disc laid on the relief round it: each vertex a little over the ground */
  protected override settle() {
    const [x, y, turn] = this.spot!;
    const ground = this.ground!;
    this.body.rotation.z = (turn * Math.PI) / 180;
    const disc = this.disc.geometry.getAttribute("position");
    for (let k = 0; k < disc.count; k++) {
      const height = this.heightAt(x + disc.getX(k), y - disc.getY(k));
      disc.setZ(k, height - ground + 0.8);
    }
    disc.needsUpdate = true;
    this.disc.geometry.computeBoundingSphere();
  }

  /** Its objects as its state wants them */
  protected live(_dt: number, camera: Camera) {
    const t = this.since;
    // (its presence: in, full, out; the flash's light)
    let body = 1;
    let light = 1;
    let halo = 1;
    switch (this.state) {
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
