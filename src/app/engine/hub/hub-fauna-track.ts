import {
  Material,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RenderTarget,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
// (types only: three/webgpu is loaded on demand, out of the initial bundle)
import type { WebGPURenderer } from "three/webgpu";
import type { FaunaSpot } from "./carnet/carnet-detect";
import { AIRSHIP_TRACK, isAirship } from "./hub-airship";
import { HubRenderer, hubNodes, isNodeRenderer } from "./hub-node-materials";
import { WILD_TRACKS, caveBatTrack, isCaveBat } from "./hub-wildlife";

/**
 * Where an animal really is, now. The creatures are moved by their vertex shaders
 * (hub-props.ts FAUNA: a flock circling 40 to 90 round its prop's foot, a swarm, two
 * fish leaping in turn...), so a prop's foot is not where one looks: the same motions
 * are worked out here for one member's body (KEEP IN STEP with FAUNA's `motion`), the
 * discovery's mirror framing it and the triangle by the kart pointing at it.
 */

/** What to look at: a point (world: x, -y, z up) and the radius to fit round it */
export interface FaunaFocus {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** Where the mirror's camera may stand (the mine's bats: their gallery), else anywhere */
  hall?: FaunaHall | null;
  /** Its camera's height over it (radians up from the level), else an animal's */
  rise?: number;
  /**
   * Its camera kept in sight of it: lifted over the relief between them, never in a
   * building's footprint (a place found: a wide view over the land, hub-place-view.ts)
   */
  sight?: boolean;
  /** Its camera's side first (world angle round it), else the kart's */
  side?: number;
  /**
   * Its camera standing there, not turning round it (world: a tunnel's inside, a
   * place found at its mouth), moving slowly towards it
   */
  eye?: { x: number; y: number; z: number } | null;
}

/**
 * A box the mirror's camera stays in (world): round a foot (x, y), turned (cos, sin:
 * its `along` axis), from along[0] to along[1] along it, `across` either side, its
 * height from z[0] to z[1]
 */
export interface FaunaHall {
  x: number;
  y: number;
  cos: number;
  sin: number;
  along: readonly [number, number];
  across: number;
  z: readonly [number, number];
}

const TAU = 6.2831;
const fract = (v: number) => v - Math.floor(v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * A creature type's members: where member `k`'s body is at the wind's phase `t`
 * (model units from the prop's foot, into `out`), false when it is not out (the
 * night, a flock of three...)
 */
export interface FaunaTrack {
  members: number;
  /** A member's size: the radius round its body's centre holding it (model units) */
  radius: number;
  /**
   * Its members come and go (the fish: under the water but for their leap): the one
   * to watch chosen again each time by `rank` (the lowest), else the nearest one to
   * the kart kept as long as it is out
   */
  rank?: (k: number, seed: number, t: number) => number;
  /**
   * A cloud (the mine's bats): its middle watched, not one member; the radius framed
   * round it at most (px)
   */
  cloud?: number;
  /** Where the mirror's camera may stand (px from the prop's foot, turned with it) */
  hall?: {
    along: readonly [number, number];
    across: number;
    z: readonly [number, number];
  };
  at: (
    k: number,
    seed: number,
    t: number,
    night: number,
    out: Vector3
  ) => boolean;
}

/** A fish's leap: its share of its cycle (FAUNA.fish) */
const LEAP = 0.09;
const fishCycle = (k: number, seed: number, t: number) =>
  fract(t * 0.11 + seed + k * 0.47);

export const FAUNA_TRACKS: Record<string, FaunaTrack> = {
  // (the animals in their biomes: beside their motions, hub-wildlife.ts)
  ...WILD_TRACKS,
  /** One farm animal standing still (PROPS.livestock: ~5 × 13, 8.6 high) */
  livestock: {
    members: 1,
    radius: 7.4,
    at: (_k, _seed, _t, _night, out) => {
      out.set(0, 0.6, 4.3);
      return true;
    },
  },
  /** A bird of the flock (a wingspan of 10.4) */
  birds: {
    members: 5,
    radius: 4.9,
    at: (k, seed, t, night, out) => {
      const count = 3 + Math.floor(fract(seed * 5.31) * 2.99);
      const dir = seed > 0.5 ? 1 : -1;
      const r = 40 + 36 * fract(seed * 7.31) + k * 4;
      const a = dir * ((t * 24) / r - k * 0.32) + seed * TAU;
      out.set(
        Math.cos(a) * r,
        Math.sin(a) * r,
        62 + 26 * fract(seed * 13.7) + k * 2.5 + Math.sin(t * 0.6 + k) * 3 + 0.4
      );
      return k < count - 0.5 && night < 0.7;
    },
  },
  /** A butterfly of the swarm (a wingspan of ~3) */
  butterflies: {
    members: 4,
    radius: 1.6,
    at: (k, seed, t, night, out) => {
      const u = t * 0.9 + k * 2.1 + seed * TAU;
      const v = t * 0.7 + k * 1.3 + seed * 3.7;
      const w = t * 2.3 + k * 4.1;
      out.set(
        Math.sin(u) * 9 + Math.sin(w) * 1.5,
        Math.cos(v) * 9 + Math.cos(w * 1.3) * 1.5,
        3.5 +
          1.6 * Math.sin(t * 1.7 + k * 0.9) +
          0.8 * Math.abs(Math.sin(t * 5 + k))
      );
      return night < 0.55;
    },
  },
  /**
   * A fish's leap (an arc 12 long, 4.5 high, over its own spot): the one leaping, else
   * the next to leap (its water watched until it does)
   */
  fish: {
    members: 2,
    radius: 6.2,
    rank: (k, seed, t) => {
      const cycle = fishCycle(k, seed, t);
      return cycle <= LEAP ? -1 : 1 - cycle;
    },
    at: (k, seed, t, _night, out) => {
      out.set(k * 14 - 7, Math.sin(seed * 40 + k) * 8, 1.6);
      // (leaping: its body followed half way along its arc)
      const cycle = fishCycle(k, seed, t);
      if (cycle <= LEAP) {
        const s = cycle / LEAP;
        const head =
          (seed + k * 0.37) * TAU +
          Math.floor(t * 0.11 + seed + k * 0.47) * 2.4;
        const along = (s - 0.5) * 12 * 0.5;
        out.x += Math.cos(head) * along;
        out.y += Math.sin(head) * along;
        out.z += (24 * s * (1 - s) - 3.1) * 0.5;
      }
      return true;
    },
  },
  /** The crab stepping sideways (its claws ~6 across) */
  crabs: {
    members: 1,
    radius: 3.3,
    at: (_k, seed, t, _night, out) => {
      const step = Math.sin(t * 0.35 + seed * TAU);
      out.set(smoothstep(-0.6, 0.6, step) * 4 - 2, 0.4, 0.9);
      return true;
    },
  },
  /** A wisp (a ball of 1.8, its sparks trailing 5 behind) */
  wisps: {
    members: 5,
    radius: 3.6,
    at: (k, seed, t, night, out) => {
      const count = 3 + Math.floor(fract(seed * 3.71) * 2.99);
      const u = t * 0.21 + k * 1.9 + seed * TAU;
      const v = t * 0.16 + k * 2.7 + seed * 4.1;
      out.set(
        Math.sin(u) * 20 + Math.sin(v * 2.3) * 5,
        Math.cos(v) * 20 + Math.cos(u * 1.7) * 5,
        4 + 1.6 * Math.sin(t * 0.9 + k * 1.3) + k * 0.5
      );
      return k < count - 0.5 && night > 0.6;
    },
  },
};
/** Any other prop: its foot, a few px round it */
const DEFAULT_TRACK: FaunaTrack = {
  members: 1,
  radius: 8,
  at: (_k, _seed, _t, _night, out) => {
    out.set(0, 0, 4);
    return true;
  },
};

/**
 * The shaders' seed of a prop's foot, worked out here (hubWindHash, hub-wind.ts, in
 * 32-bit floats). Only a fallback: the sine of such big numbers differs from a GPU to
 * another, the true one is read from the GPU itself (FaunaSeedReader).
 */
export function faunaSeedGuess(x: number, y: number): number {
  const f = Math.fround;
  const dot = f(
    f(Math.floor(f(x)) * f(127.1)) + f(Math.floor(f(y)) * f(311.7))
  );
  return fract(f(f(Math.sin(dot)) * f(43_758.5453)));
}

/** The seed from its pixel's red, green and blue bytes (24 bits, 0..1) */
export function faunaSeedOfPixel(r: number, g: number, b: number): number {
  return (r + (g + b / 256) / 256) / 256;
}

/** A foot's key: the hash reads its integer part only (floor) */
const footKey = (x: number, y: number) => `${Math.floor(x)},${Math.floor(y)}`;

/**
 * A prop's seed asked to the GPU: the creatures' own hash of their foot, drawn into
 * one pixel (its 24 bits in the red, green and blue) and read back. Once per animal
 * found, never while driving on.
 *
 * Why the GPU and not the CPU: the hash is a sine of numbers in the tens of thousands
 * (fract(sin(dot) * 43758.5453)), and GLSL leaves sin()'s precision to the driver: each
 * GPU rounds it its own way, amplified 43 758 times. The seed must be the one the
 * creatures' vertex shader gets on this very GPU (where they are drawn), so it is asked
 * to it, by the same function: no CPU sine can promise it (faunaSeedGuess: a fallback).
 *
 * - WebGLRenderer (the default): unchanged, the GLSL quad, read at once
 *   (readRenderTargetPixels, synchronous).
 * - A node renderer (the island's debug mode): no synchronous read there (WebGPU reads
 *   back only asynchronously). The same pixel drawn by the TSL twin (the TSL hubWindHash
 *   the creatures' motion will use: the same function, the same backend, the same
 *   GPU), read back asynchronously (readRenderTargetPixelsAsync); meanwhile the CPU's
 *   guess, the true seed handed to `later` a frame or two on, and kept (a foot's seed
 *   never changes) for the next time.
 */
export class FaunaSeedReader {
  private readonly target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly pixel = new Uint8Array(4);
  /** The node renderer's pass (built on its first read) */
  private nodes: {
    target: RenderTarget;
    scene: Scene;
    foot: { value: Vector2 };
    material: Material;
  } | null = null;
  /** The seeds read back on a node renderer, by foot */
  private readonly known = new Map<string, number>();

  constructor() {
    this.quad = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { uFoot: { value: new Vector2() } },
        vertexShader: /* glsl */ `
          uniform vec2 uFoot;
          flat varying float vSeed;
          float hubWindHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          void main() {
            vSeed = hubWindHash(floor(uFoot));
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          flat varying float vSeed;
          void main() {
            float v = clamp(vSeed, 0.0, 0.99999994) * 256.0;
            float r = floor(v);
            v = (v - r) * 256.0;
            float g = floor(v);
            float b = floor((v - g) * 256.0);
            gl_FragColor = vec4(vec3(r, g, b) / 255.0, 1.0);
          }`,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /**
   * The seed of the prop whose foot is at (x, y) (world). A node renderer: the seed
   * known, else the guess now and the GPU's handed to `later` once read back
   */
  read(
    renderer: HubRenderer,
    x: number,
    y: number,
    later?: (seed: number) => void
  ): number {
    if (isNodeRenderer(renderer)) {
      return this.readLater(renderer, x, y, later);
    }
    try {
      this.quad.material.uniforms["uFoot"].value.set(x, y);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, this.camera);
      renderer.readRenderTargetPixels(this.target, 0, 0, 1, 1, this.pixel);
      renderer.setRenderTarget(before);
      const [r, g, b] = this.pixel;
      return faunaSeedOfPixel(r, g, b);
    } catch {
      return faunaSeedGuess(x, y);
    }
  }

  /** The GPU's seed, whatever the renderer (read back on a node renderer) */
  seedOf(renderer: HubRenderer, x: number, y: number): Promise<number> {
    const known = isNodeRenderer(renderer)
      ? this.known.get(footKey(x, y))
      : this.read(renderer, x, y);
    if (known !== undefined) {
      return Promise.resolve(known);
    }
    return new Promise((resolve) => {
      this.readLater(renderer as WebGPURenderer, x, y, resolve);
    });
  }

  /** On a node renderer: drawn now, read back asynchronously */
  private readLater(
    renderer: WebGPURenderer,
    x: number,
    y: number,
    later?: (seed: number) => void
  ): number {
    const key = footKey(x, y);
    const known = this.known.get(key);
    if (known !== undefined) {
      return known;
    }
    const guess = faunaSeedGuess(x, y);
    const twin = hubNodes();
    if (!twin) {
      later?.(guess);
      return guess;
    }
    if (!this.nodes) {
      const foot = { value: new Vector2() };
      const material = twin.faunaSeed(foot);
      const quad = new Mesh(new PlaneGeometry(2, 2), material);
      quad.frustumCulled = false;
      const scene = new Scene();
      scene.add(quad);
      const target = new RenderTarget(1, 1, { depthBuffer: false });
      this.nodes = { target, scene, foot, material };
    }
    const pass = this.nodes;
    try {
      pass.foot.value.set(x, y);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(pass.target);
      renderer.render(pass.scene, this.camera);
      renderer.setRenderTarget(before);
      renderer
        .readRenderTargetPixelsAsync(pass.target, 0, 0, 1, 1)
        .then((pixel) => {
          const [r, g, b] = pixel as Uint8Array;
          const seed = faunaSeedOfPixel(r, g, b);
          this.known.set(key, seed);
          later?.(seed);
        })
        .catch(() => later?.(guess));
    } catch {
      // (the guess kept)
      later?.(guess);
    }
    return guess;
  }

  dispose() {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
    if (this.nodes) {
      this.nodes.target.dispose();
      this.nodes.material.dispose();
      for (const child of this.nodes.scene.children) {
        (child as Mesh).geometry.dispose();
      }
      this.nodes = null;
    }
  }
}

/**
 * The animal watched: one member of its prop (the nearest to the kart when found, kept
 * while it is out; the fish: the one leaping), followed as it moves
 */
export class FaunaTracker {
  /** Where it is now (after `update`) */
  readonly focus: FaunaFocus = { x: 0, y: 0, z: 0, radius: 1 };
  private spot: FaunaSpot | null = null;
  private track = DEFAULT_TRACK;
  private seed = 0;
  private footZ = 0;
  private member = -1;
  private readonly point = new Vector3();
  private readonly middle = new Vector3();

  get active(): boolean {
    return this.spot !== null;
  }

  /**
   * Follows the animal of `spot`, its prop's foot at the height `footZ`, its seed (the
   * mine's bats: their `flight`, the hub's clock and how long they have been flying)
   */
  watch(
    spot: FaunaSpot,
    footZ: number,
    seed: number,
    flight?: () => readonly [now: number, since: number] | null
  ) {
    this.spot = spot;
    // (the mine's bats: their cloud, out at any hour; Gorge rouage's airship round
    // its loop on the hub's clock, hub-airship.ts)
    if (isCaveBat(spot.prop, spot.hue)) {
      this.track = caveBatTrack(spot.hue ?? 0, spot.scale, flight);
    } else if (isAirship(spot.prop, spot.hue)) {
      this.track = AIRSHIP_TRACK;
    } else {
      this.track = FAUNA_TRACKS[spot.prop] ?? DEFAULT_TRACK;
    }
    this.seed = seed;
    this.footZ = footZ;
    this.member = -1;
  }

  /**
   * The true seed of the animal watched, read back later (a node renderer): its
   * member picked again with it (nothing if another one is watched by then)
   */
  reseed(spot: FaunaSpot, seed: number) {
    if (this.spot === spot && this.seed !== seed) {
      this.seed = seed;
      this.member = -1;
    }
  }

  stop() {
    this.spot = null;
  }

  /** A member's body in the world (false: not out) */
  private place(k: number, t: number, night: number, out: Vector3): boolean {
    const spot = this.spot!;
    const shown = this.track.at(k, this.seed, t, night, out);
    const scale = spot.scale || 1;
    const cos = Math.cos(spot.rotation ?? 0) * scale;
    const sin = Math.sin(spot.rotation ?? 0) * scale;
    out.set(
      spot.x + out.x * cos - out.y * sin,
      -spot.y + out.x * sin + out.y * cos,
      this.footZ + out.z * scale
    );
    return shown;
  }

  /**
   * The animal now: the wind's phase `t`, the night (0..1), the kart at (kartX, kartY,
   * kartZ) (world)
   */
  update(
    t: number,
    night: number,
    kartX: number,
    kartY: number,
    kartZ: number
  ) {
    const spot = this.spot;
    if (!spot) {
      return;
    }
    const track = this.track;
    const point = this.point;
    const focus = this.focus;
    if (track.cloud) {
      this.watchCloud(spot, track, t, night);
      return;
    }
    focus.hall = null;
    let shown = this.member >= 0 && this.place(this.member, t, night, point);
    if (!shown || track.rank) {
      let best = -1;
      let bestRank = Infinity;
      for (let k = 0; k < track.members; k++) {
        if (!this.place(k, t, night, point)) {
          continue;
        }
        const rank = track.rank
          ? track.rank(k, this.seed, t)
          : (point.x - kartX) ** 2 +
            (point.y - kartY) ** 2 +
            (point.z - kartZ) ** 2;
        if (rank < bestRank) {
          bestRank = rank;
          best = k;
        }
      }
      // (none out: the first one's place all the same)
      this.member = Math.max(0, best);
      shown = this.place(this.member, t, night, point);
    }
    focus.x = point.x;
    focus.y = point.y;
    focus.z = point.z;
    focus.radius = track.radius * (spot.scale || 1);
  }

  /**
   * A cloud: its members' middle, the radius holding them (CAVE_CLOUD at most: a
   * short view), the box its camera stays in (its gallery)
   */
  private watchCloud(
    spot: FaunaSpot,
    track: FaunaTrack,
    t: number,
    night: number
  ) {
    const focus = this.focus;
    const point = this.point;
    const middle = this.middle.set(0, 0, 0);
    for (let k = 0; k < track.members; k++) {
      this.place(k, t, night, point);
      middle.add(point);
    }
    middle.divideScalar(track.members);
    let spread = 0;
    for (let k = 0; k < track.members; k++) {
      this.place(k, t, night, point);
      spread = Math.max(spread, point.distanceTo(middle));
    }
    const scale = spot.scale || 1;
    focus.x = middle.x;
    focus.y = middle.y;
    focus.z = middle.z;
    focus.radius = Math.min(
      track.cloud ?? Infinity,
      spread + track.radius * scale
    );
    const hall = track.hall;
    focus.hall = hall
      ? {
          x: spot.x,
          y: -spot.y,
          cos: Math.cos(spot.rotation ?? 0),
          sin: Math.sin(spot.rotation ?? 0),
          along: hall.along,
          across: hall.across,
          z: [this.footZ + hall.z[0], this.footZ + hall.z[1]],
        }
      : null;
  }
}

/**
 * Where the triangle by the kart points: the animal's bearing on the screen (radians,
 * clockwise from the top), from the kart to it over the ground as the camera sees it
 * (`right` and `forward`: the camera's own axes, world)
 */
export function faunaBearing(
  dx: number,
  dy: number,
  right: Vector3,
  forward: Vector3
): number {
  // (the camera looking straight down or up: nothing of `forward` on the ground)
  let fx = forward.x;
  let fy = forward.y;
  if (fx * fx + fy * fy < 1e-6) {
    fx = -right.y;
    fy = right.x;
  }
  return Math.atan2(dx * right.x + dy * right.y, dx * fx + dy * fy);
}
