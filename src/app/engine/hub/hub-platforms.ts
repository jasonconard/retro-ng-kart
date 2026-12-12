import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { Belts, PERIOD } from "../world/belts";

/**
 * The props the kart drives onto (tools/hub/platforms.py, island.json's `platforms`): the
 * relief is a height field, one height per point, so a prop's top is a ground of its
 * own over the island's (as a tunnel's floor is one under it, hub-tunnels.ts). A platform
 * is a straight strip from `a` to `b`, its height at both ends, a rim along each side
 * or none.
 *
 * A prop's platforms are described with its model (PLATFORM_PROPS, model units, as
 * SOLID_PROPS: the model draws them); the tool turns them into the island's strips
 * (map px, absolute heights) once every prop is where it stays, and adds the ramps up
 * to them (`draw`: drawn here, from the same numbers the kart feels).
 *
 * The kart's ground is chosen by its height (TunnelTerrain.attend): of the island's
 * ground and the platforms at (x, y), the highest it can step onto (at most PLATFORM_STEP over
 * it). On a platform, nothing under it counts (the prop's solid, the water); under one,
 * the island as it is, but a platform too low over it to pass (PLATFORM_HEADROOM) is a wall.
 * A platform's rims stop the kart; an open side or end lets it fall (it takes off).
 */
export interface IslandPlatform {
  /** Its ends: x, y (map px), its height there (px) */
  a: [number, number, number];
  b: [number, number, number];
  /** Half its driven width (px) */
  half: number;
  /**
   * Its rims' widths beyond that, left and right of a → b (px, seen from above; none
   * or 0: an open side)
   */
  rims?: [number, number];
  /** Drawn here (a PLATFORM_STYLES' index): a ramp no model draws */
  draw?: number;
  /** A drawn platform's sides' depth under it at a and b (px: down to the ground) */
  skirt?: [number, number];
  /** Chevrons running a → b; driving onto it boosts: the speed factor, its time (ms) */
  boost?: [number, number];
  /** Left by its end b: the kart takes off with this vertical speed (px per tick) */
  launch?: number;
}

/** A prop's platform in its model (model units: a map px at scale 100 / 1.5) */
export interface PlatformStrip {
  a: [number, number, number];
  b: [number, number, number];
  half: number;
  rims?: [number, number];
  boost?: [number, number];
  launch?: number;
}

/**
 * The props driven onto: by type and variant (its hue; 0: every variant), their platforms
 * in the model's frame (tools/hub/platforms.py PLATFORM_PROPS holds the same numbers:
 * hub-platforms.spec.ts). The models draw them (hub-props.ts).
 *
 * - `alienship`: the gangway laid over the crashed ship's hull, from the sand beside
 *   its nose up to its raised back and on to its lip: a super jump (boost, launch);
 * - `cliffgallery` 1, 9: the ledge cut on a half tunnel's vault, between its parapet
 *   over the arcade and the rock going on up;
 * - `ruinsteps`: the desert temple's stepped platform, each tier a step the kart
 *   climbs (under PLATFORM_STEP px at its scale, 130), up to its bare top.
 */
export const PLATFORM_PROPS: Record<string, Record<number, PlatformStrip[]>> = {
  alienship: {
    0: [
      {
        a: [56, 74, -4],
        b: [56, -36, 32],
        half: 13,
        rims: [2.5, 2.5],
        boost: [1.5, 2500],
      },
      {
        a: [56, -36, 32],
        b: [56, -92, 58],
        half: 13,
        rims: [2.5, 2.5],
        boost: [1.5, 4000],
        launch: 1,
      },
    ],
  },
  ruinsteps: {
    0: [
      { a: [-18, 0, 3], b: [18, 0, 3], half: 14 },
      { a: [-15, 0, 5.9], b: [15, 0, 5.9], half: 11 },
      { a: [-12, 0, 8.8], b: [12, 0, 8.8], half: 8 },
      { a: [-9, 0, 11.7], b: [9, 0, 11.7], half: 5 },
    ],
  },
  cliffgallery: {
    1: [{ a: [3, -12, 30], b: [3, 12, 30], half: 16, rims: [2.5, 2.5] }],
    9: [{ a: [3, -12, 30], b: [3, 12, 30], half: 16, rims: [2.5, 2.5] }],
  },
};

/** px: the kart steps onto a platform this much over it at most (a ramp's rise a tick) */
export const PLATFORM_STEP = 6;
/** px: a platform lower than this over the ground is a wall for a kart under it */
export const PLATFORM_HEADROOM = 14;
/** px: a rim counts where no platform's lane is this close under it or over it */
const RIM_SAME = 4;

/** What a kart finds of the platforms at a point: its floor's height, a rim or its lane */
export interface PlatformFloor {
  /** The platform (its index) */
  platform: number;
  h: number;
  /** On its rim: a wall */
  rim: boolean;
}

/** A platform readied: its axis, its box */
interface Strip {
  platform: IslandPlatform;
  ux: number;
  uy: number;
  length: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The island's platforms, asked by place and height */
export class PlatformSet {
  private readonly strips: Strip[];
  /** Their box (none: nothing to ask) */
  private readonly box = [Infinity, Infinity, -Infinity, -Infinity];
  private readonly found: PlatformFloor = { platform: -1, h: 0, rim: false };

  constructor(readonly platforms: readonly IslandPlatform[]) {
    this.strips = platforms.map((platform) => {
      const dx = platform.b[0] - platform.a[0];
      const dy = platform.b[1] - platform.a[1];
      const length = Math.hypot(dx, dy) || 1;
      const reach = platform.half + Math.max(0, ...(platform.rims ?? [0, 0]));
      const strip = {
        platform,
        ux: dx / length,
        uy: dy / length,
        length,
        x0: Math.min(platform.a[0], platform.b[0]) - reach,
        y0: Math.min(platform.a[1], platform.b[1]) - reach,
        x1: Math.max(platform.a[0], platform.b[0]) + reach,
        y1: Math.max(platform.a[1], platform.b[1]) + reach,
      };
      this.box[0] = Math.min(this.box[0], strip.x0);
      this.box[1] = Math.min(this.box[1], strip.y0);
      this.box[2] = Math.max(this.box[2], strip.x1);
      this.box[3] = Math.max(this.box[3], strip.y1);
      return strip;
    });
  }

  private outside(x: number, y: number): boolean {
    const box = this.box;
    return x < box[0] || y < box[1] || x > box[2] || y > box[3];
  }

  /**
   * The platform a kart at the height `level` stands on at (x, y): the highest one at
   * most PLATFORM_STEP over it, its lane before its rim (the same object each call);
   * null: none (the island)
   */
  floor(x: number, y: number, level: number): PlatformFloor | null {
    if (Number.isNaN(level) || this.outside(x, y)) {
      return null;
    }
    let lane = -1;
    let laneH = -Infinity;
    let rim = -1;
    let rimH = -Infinity;
    for (let k = 0; k < this.strips.length; k++) {
      const strip = this.strips[k];
      if (x < strip.x0 || y < strip.y0 || x > strip.x1 || y > strip.y1) {
        continue;
      }
      const { platform } = strip;
      const ox = x - platform.a[0];
      const oy = y - platform.a[1];
      const t = ox * strip.ux + oy * strip.uy;
      if (t < 0 || t > strip.length) {
        continue;
      }
      const s = oy * strip.ux - ox * strip.uy;
      const off = Math.abs(s);
      const edge = platform.rims?.[s < 0 ? 0 : 1] ?? 0;
      if (off > platform.half + edge) {
        continue;
      }
      const h =
        platform.a[2] + ((platform.b[2] - platform.a[2]) * t) / strip.length;
      if (h > level + PLATFORM_STEP) {
        continue;
      }
      if (off <= platform.half) {
        if (h > laneH) {
          lane = k;
          laneH = h;
        }
      } else if (h > rimH) {
        rim = k;
        rimH = h;
      }
    }
    if (lane < 0 && rim < 0) {
      return null;
    }
    const found = this.found;
    // (a rim under another platform's lane, where two meet: the lane)
    found.rim = lane < 0 || rimH > laneH + RIM_SAME;
    found.platform = found.rim ? rim : lane;
    found.h = found.rim ? rimH : laneH;
    return found;
  }

  /** The lowest platform over the height `level` at (x, y): its height, else Infinity */
  over(x: number, y: number, level: number): number {
    let lowest = Infinity;
    if (Number.isNaN(level) || this.outside(x, y)) {
      return lowest;
    }
    for (const strip of this.strips) {
      if (x < strip.x0 || y < strip.y0 || x > strip.x1 || y > strip.y1) {
        continue;
      }
      const { platform } = strip;
      const ox = x - platform.a[0];
      const oy = y - platform.a[1];
      const t = ox * strip.ux + oy * strip.uy;
      const s = oy * strip.ux - ox * strip.uy;
      const edge = platform.rims?.[s < 0 ? 0 : 1] ?? 0;
      if (t < 0 || t > strip.length || Math.abs(s) > platform.half + edge) {
        continue;
      }
      const h =
        platform.a[2] + ((platform.b[2] - platform.a[2]) * t) / strip.length;
      if (h > level + PLATFORM_STEP && h < lowest) {
        lowest = h;
      }
    }
    return lowest;
  }

  /** Has the kart at (x, y) left the platform by its end b (beyond it, along its axis) */
  leftByEnd(platform: number, x: number, y: number): boolean {
    const strip = this.strips[platform];
    if (!strip) {
      return false;
    }
    const t =
      (x - strip.platform.a[0]) * strip.ux +
      (y - strip.platform.a[1]) * strip.uy;
    return t > strip.length;
  }
}

/**
 * The platforms drawn here, by `draw`: their planks (light and dark by turns), their
 * sides, their edges' beams (sRGB); 1: a ramp of planks on its timber frame
 */
const PLATFORM_STYLES: Record<
  number,
  { top: [string, string]; side: string; line: string }
> = {
  1: { top: ["#d2ae7a", "#b07a44"], side: "#5e3a1c", line: "#8a5a2b" },
};
/** A drawn platform's planks' length along it (px) */
const PLANK = 8;
/** A drawn platform's edge lines' width (px), their height over its top */
const LINE = 3;
const LINE_LIFT = 0.3;
/** A drawn platform's slab where it stands clear of the ground: its thickness (px) */
const SLAB = 5;
/** The chevrons over a platform (world units), their speed (map px per second) */
const CHEVRON_LIFT = 0.6;
const CHEVRON_SPEED = 150;
/** Their strip's share of the platform's width */
const CHEVRON_SHARE = 0.8;
/** Their paint under the arrows */
const CHEVRON_BACKGROUND = "#1c2a4a";
/** Their glow at night: never darker than this share */
const MIN_LIGHT = 0.85;

/** A drawn platform's faces: positions and colors (three's frame: x, -y, height) */
export function platformFaces(platform: IslandPlatform): {
  position: number[];
  color: number[];
} {
  const position: number[] = [];
  const color: number[] = [];
  const style = PLATFORM_STYLES[platform.draw ?? 0];
  if (!style) {
    return { position, color };
  }
  const dx = platform.b[0] - platform.a[0];
  const dy = platform.b[1] - platform.a[1];
  const length = Math.hypot(dx, dy) || 1;
  // (across it, to its right: the map's y down)
  const nx = -dy / length;
  const ny = dx / length;
  const at = (end: readonly number[], side: number, drop: number): number[] => [
    end[0] + nx * side,
    -(end[1] + ny * side),
    end[2] - drop,
  ];
  const paint = new Color();
  const face = (corners: number[][], hex: string, shade = 1) => {
    paint.set(hex).multiplyScalar(shade);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[k]);
      color.push(paint.r, paint.g, paint.b);
    }
  };
  const { half } = platform;
  const [da, db] = platform.skirt ?? [SLAB, SLAB];
  // Its top: planks across it, light and dark by turns; its two edge beams
  const planks = Math.max(1, Math.round(length / PLANK));
  const along = (k: number): number[] => [
    platform.a[0] + (dx * k) / planks,
    platform.a[1] + (dy * k) / planks,
    platform.a[2] + ((platform.b[2] - platform.a[2]) * k) / planks,
  ];
  for (let k = 0; k < planks; k++) {
    const [from, to] = [along(k), along(k + 1)];
    face(
      [
        at(from, half, 0),
        at(to, half, 0),
        at(to, -half, 0),
        at(from, -half, 0),
      ],
      style.top[k % 2]
    );
  }
  for (const side of [-1, 1]) {
    const [out, inn] = [side * half, side * (half - LINE)];
    const edge = [
      at(platform.a, out, -LINE_LIFT),
      at(platform.b, out, -LINE_LIFT),
      at(platform.b, inn, -LINE_LIFT),
      at(platform.a, inn, -LINE_LIFT),
    ];
    face(side > 0 ? edge : edge.reverse(), style.line);
    // Its side, down to its skirt
    const wall = [
      at(platform.a, out, da),
      at(platform.b, out, db),
      at(platform.b, out, 0),
      at(platform.a, out, 0),
    ];
    face(side > 0 ? wall : wall.reverse(), style.side, side > 0 ? 1 : 0.85);
  }
  // Its ends, its underside
  face(
    [
      at(platform.a, -half, da),
      at(platform.a, half, da),
      at(platform.a, half, 0),
      at(platform.a, -half, 0),
    ],
    style.side,
    0.9
  );
  face(
    [
      at(platform.b, half, db),
      at(platform.b, -half, db),
      at(platform.b, -half, 0),
      at(platform.b, half, 0),
    ],
    style.side,
    0.9
  );
  face(
    [
      at(platform.a, -half, da),
      at(platform.b, -half, db),
      at(platform.b, half, db),
      at(platform.a, half, da),
    ],
    style.side,
    0.7
  );
  return { position, color };
}

/**
 * The platforms' own drawing: the ramps no model draws (one mesh for all), the chevrons
 * running up the boosting ones (the races' belt, as the boost pads': one mesh too)
 */
export class HubPlatforms {
  private readonly texture: CanvasTexture;
  private readonly chevronMaterial: MeshBasicMaterial;
  private readonly material: MeshBasicMaterial;
  private readonly meshes: Mesh[] = [];

  constructor(
    private readonly scene: Scene,
    platforms: readonly IslandPlatform[]
  ) {
    this.texture = Belts.arrowTexture(CHEVRON_BACKGROUND);
    this.chevronMaterial = new MeshBasicMaterial({
      map: this.texture,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.material = new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
    });
    const position: number[] = [];
    const color: number[] = [];
    const chevrons: number[] = [];
    const uv: number[] = [];
    for (const platform of platforms) {
      const faces = platformFaces(platform);
      position.push(...faces.position);
      color.push(...faces.color);
      if (platform.boost) {
        HubPlatforms.chevrons(platform, chevrons, uv);
      }
    }
    if (position.length > 0) {
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        "position",
        new Float32BufferAttribute(position, 3)
      );
      geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
      this.add(new Mesh(geometry, this.material));
    }
    if (chevrons.length > 0) {
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        "position",
        new Float32BufferAttribute(chevrons, 3)
      );
      geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
      this.add(new Mesh(geometry, this.chevronMaterial));
    }
  }

  private add(mesh: Mesh) {
    mesh.geometry.computeBoundingSphere();
    this.meshes.push(mesh);
    this.scene.add(mesh);
  }

  /** A boosting platform's chevrons: a band along its middle, an arrow each PERIOD px */
  private static chevrons(
    platform: IslandPlatform,
    position: number[],
    uv: number[]
  ) {
    const dx = platform.b[0] - platform.a[0];
    const dy = platform.b[1] - platform.a[1];
    const flat = Math.hypot(dx, dy) || 1;
    const length = Math.hypot(flat, platform.b[2] - platform.a[2]);
    const nx = (-dy / flat) * platform.half * CHEVRON_SHARE;
    const ny = (dx / flat) * platform.half * CHEVRON_SHARE;
    const corner = (end: readonly number[], side: number) => [
      end[0] + nx * side,
      -(end[1] + ny * side),
      end[2] + CHEVRON_LIFT,
    ];
    const corners = [
      corner(platform.a, 1),
      corner(platform.b, 1),
      corner(platform.b, -1),
      corner(platform.a, -1),
    ];
    const uvs = [
      [1, 0],
      [1, length / PERIOD],
      [0, length / PERIOD],
      [0, 0],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[k]);
      uv.push(...uvs[k]);
    }
  }

  /**
   * Every frame: the chevrons run (never darker than MIN_LIGHT: seen at night), the
   * ramps lit by the hour (`light`: the karts' light)
   */
  render(now: number, share: number, light: Color) {
    this.texture.offset.y = -((((now / 1000) * CHEVRON_SPEED) / PERIOD) % 1);
    this.chevronMaterial.color.setScalar(Math.max(MIN_LIGHT, share));
    this.material.color.copy(light);
  }

  dispose() {
    for (const mesh of this.meshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    this.material.dispose();
    this.chevronMaterial.dispose();
    this.texture.dispose();
  }
}
