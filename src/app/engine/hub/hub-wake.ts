import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  Scene,
  ShaderMaterial,
} from "three";
import {
  HubShaderMaterial,
  WakeUniforms,
  glslMaterial,
  hubNodes,
} from "./hub-node-materials";

/**
 * The wake behind the kart in the shallows: the points it went through (a ring buffer,
 * laid on the water where it drove, they never move with it), drawn as one flat ribbon
 * just over the surface whose edges are the two arms of a V opening behind it (white
 * pixel-art lines, wobbling), a lighter water between them with ripples, fading with
 * the points' age and their distance to the kart.
 */

/** A point lives this long (s) */
export const WAKE_LIFE = 1.5;
/** The wake's length (px) at most, whatever its number of points */
const WAKE_LENGTH = 120;
/** A jump longer than this (px: a respawn, a teleport) starts a new wake */
const WAKE_BREAK = 24;

/** The fields of a point (x, y, z, odometer, strength, birth, run) */
const STRIDE = 7;

/** A point of the wake, the newest first */
export interface WakePoint {
  x: number;
  y: number;
  z: number;
  /** The distance driven in the water when it was laid (px) */
  s: number;
  /** 0..1: the speed and depth there */
  strength: number;
  /** When it was laid (s, the trail's clock) */
  born: number;
  /** The wake it belongs to (a new one each time the kart goes in) */
  run: number;
}

/**
 * The points the kart laid in the shallows: one each `spacing` px driven (its
 * `capacity` points spanning WAKE_LENGTH), none out of the water; each dies at
 * WAKE_LIFE, the trail is empty a while after the kart left the water
 */
export class WakeTrail {
  readonly spacing: number;
  private readonly data: Float32Array;
  /** The newest point's slot, the number alive */
  private newest = -1;
  private alive = 0;
  private odometer = 0;
  private run = 0;
  /** In the water at the last frame (its wake open) */
  private open = false;
  private lastX = 0;
  private lastY = 0;

  constructor(readonly capacity: number) {
    this.spacing = WAKE_LENGTH / Math.max(1, capacity);
    this.data = new Float32Array(Math.max(1, capacity) * STRIDE);
  }

  get count(): number {
    return this.alive;
  }

  /** The kart in the water, its wake open (the ribbon starts at it) */
  get inWater(): boolean {
    return this.open;
  }

  /** The distance driven in the water (px) */
  get distance(): number {
    return this.odometer;
  }

  get currentRun(): number {
    return this.run;
  }

  /**
   * A frame: the kart at a world position on the water's surface z, `strength` (0..1)
   * its speed and depth there, `wading`: in the shallows. A point laid each `spacing`
   * px; the old ones die.
   */
  advance(
    now: number,
    x: number,
    y: number,
    z: number,
    strength: number,
    wading: boolean
  ) {
    if (!wading || this.capacity === 0) {
      this.open = false;
    } else {
      const moved = Math.hypot(x - this.lastX, y - this.lastY);
      if (!this.open || moved > WAKE_BREAK) {
        this.open = true;
        this.run++;
        this.lay(now, x, y, z, strength);
      } else if (moved >= this.spacing) {
        this.odometer += moved;
        this.lay(now, x, y, z, strength);
      }
    }
    this.expire(now);
  }

  /** The points older than WAKE_LIFE gone (the oldest first) */
  expire(now: number) {
    while (this.alive > 0) {
      const oldest =
        (this.newest - this.alive + 1 + this.capacity) % this.capacity;
      if (now - this.data[oldest * STRIDE + 5] < WAKE_LIFE) {
        break;
      }
      this.alive--;
    }
  }

  /** The i-th point, the newest first (i < count), into `out` */
  point(i: number, out: WakePoint): WakePoint {
    const k = ((this.newest - i + this.capacity) % this.capacity) * STRIDE;
    const d = this.data;
    out.x = d[k];
    out.y = d[k + 1];
    out.z = d[k + 2];
    out.s = d[k + 3];
    out.strength = d[k + 4];
    out.born = d[k + 5];
    out.run = d[k + 6];
    return out;
  }

  clear() {
    this.alive = 0;
    this.open = false;
  }

  private lay(now: number, x: number, y: number, z: number, strength: number) {
    this.newest = (this.newest + 1) % this.capacity;
    const k = this.newest * STRIDE;
    const d = this.data;
    d[k] = x;
    d[k + 1] = y;
    d[k + 2] = z;
    d[k + 3] = this.odometer;
    d[k + 4] = strength;
    d[k + 5] = now;
    d[k + 6] = this.run;
    this.alive = Math.min(this.capacity, this.alive + 1);
    this.lastX = x;
    this.lastY = y;
  }
}

/** The V: its half width at the kart (px), its opening per px behind it, per second */
const ARM_START = 2.2;
const ARM_OPEN = 0.62;
const ARM_DRIFT = 2.5;
/** Its widest (px) */
const ARM_MAX = 22;
/** Over the water (px) */
const WAKE_LIFT = 0.1;
/** The wake fades out from this distance behind the kart to the next (px) */
const FADE_FROM = 28;
const FADE_TO = 70;
/** The fields of a ribbon's point */
const LINE = 7;
/** The wake's pixel-art cells per px (a world px; its TSL twin's too) */
export const WAKE_PIXELS = 4;

const VERTEX = `
attribute vec4 aWake;
varying vec4 vWake;
varying vec2 vWorld;
void main() {
  vWake = aWake;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xy;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/**
 * vWake: x across the ribbon (-1..1, the arms near its edges), y the distance driven
 * (px, fixed on the water), z the fade (age, distance, strength), w along from the kart
 * (px). Each fragment reads them at the center of its pixel-art cell (the derivatives
 * of the world position): square pixels laid on the water.
 */
const FRAGMENT = `
uniform float uTime;
varying vec4 vWake;
varying vec2 vWorld;
float bayer2(vec2 p) { return mod(2.0 * p.x + 3.0 * p.y, 4.0); }
float bayer4(vec2 p) {
  vec2 q = mod(p, 4.0);
  return (4.0 * bayer2(mod(q, 2.0)) + bayer2(floor(q / 2.0)) + 0.5) / 16.0;
}
void main() {
  vec2 cell = floor(vWorld * ${WAKE_PIXELS.toFixed(1)});
  vec2 off = (cell + 0.5) / ${WAKE_PIXELS.toFixed(1)} - vWorld;
  vec2 dx = dFdx(vWorld);
  vec2 dy = dFdy(vWorld);
  float det = dx.x * dy.y - dy.x * dx.y;
  vec4 w = vWake;
  if (abs(det) > 1e-9) {
    float a = (off.x * dy.y - dy.x * off.y) / det;
    float b = (dx.x * off.y - off.x * dx.y) / det;
    w += a * dFdx(vWake) + b * dFdy(vWake);
  }
  float across = abs(w.x);
  float fade = clamp(w.z, 0.0, 1.0);
  float wobble = 0.07 * sin(w.y * 0.9 + uTime * 6.0 + sign(w.x) * 1.7);
  // The arms: a white line along each edge, thicker near the kart, broken up as it fades
  float thick = mix(0.1, 0.2, fade);
  float edge = 0.84 + wobble;
  float arm = step(abs(across - edge), thick);
  // A thinner inner line, in dashes
  float inner = step(abs(across - (0.6 + wobble * 0.6)), 0.05)
    * step(0.45, fract(w.y * 0.11 - uTime * 0.4 + sign(w.x) * 0.3));
  // Between the arms: the water stirred, lighter, crossed by ripples
  float stirred = step(across, edge - thick);
  float ripple = stirred * step(0.82, sin(w.y * 0.55 - uTime * 7.0 + across * 4.0));
  float dither = bayer4(cell);
  float lines = max(arm, inner * 0.8) * step(dither, fade * 2.6);
  float alpha = max(lines * 0.92, stirred * (0.2 + 0.22 * ripple) * min(1.0, fade * 1.5));
  if (alpha < 0.01) discard;
  vec3 color = mix(vec3(0.62, 0.95, 0.95), vec3(0.96, 1.0, 1.0), max(lines, ripple));
  // (the tip under the kart: faded in over its first px)
  gl_FragColor = vec4(color, alpha * smoothstep(0.5, 3.0, w.w));
}`;

/**
 * The wake drawn: the trail's points (and the kart, its tip) as one ribbon, rewritten
 * each frame (2 vertices a point), one draw. `capacity` 0: nothing.
 */
export class WakeRibbon {
  readonly trail: WakeTrail;
  private readonly mesh: Mesh<
    BufferGeometry,
    HubShaderMaterial<WakeUniforms>
  > | null = null;
  private readonly positions: Float32Array;
  private readonly wake: Float32Array;
  private readonly indices: Uint16Array;
  private readonly point: WakePoint = {
    x: 0,
    y: 0,
    z: 0,
    s: 0,
    strength: 0,
    born: 0,
    run: 0,
  };
  /** The ribbon's points this frame: x, y, z, s, fade, run, age */
  private readonly line: Float32Array;
  private time = 0;

  constructor(scene: Scene, capacity: number) {
    this.trail = new WakeTrail(capacity);
    const points = capacity + 1;
    this.positions = new Float32Array(points * 2 * 3);
    this.wake = new Float32Array(points * 2 * 4);
    this.indices = new Uint16Array(Math.max(0, points - 1) * 6);
    this.line = new Float32Array(points * LINE);
    if (capacity === 0) {
      return;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage)
    );
    geometry.setAttribute(
      "aWake",
      new BufferAttribute(this.wake, 4).setUsage(DynamicDrawUsage)
    );
    geometry.setIndex(
      new BufferAttribute(this.indices, 1).setUsage(DynamicDrawUsage)
    );
    const uniforms: WakeUniforms = { uTime: { value: 0 } };
    // (its TSL twin on a node renderer: tsl/hub-water.tsl.ts wakeMaterial)
    const material =
      hubNodes()?.wake(uniforms) ??
      glslMaterial<WakeUniforms>(
        new ShaderMaterial({
          uniforms,
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -4,
        })
      );
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /**
   * A frame (dt s): the kart at a world position on the water's surface z,
   * `strength` (0..1) its speed and depth, `wading` in the shallows
   */
  update(
    dt: number,
    x: number,
    y: number,
    z: number,
    strength: number,
    wading: boolean
  ) {
    this.time += dt;
    const trail = this.trail;
    trail.advance(this.time, x, y, z, strength, wading);
    const mesh = this.mesh;
    if (!mesh) {
      return;
    }
    // The ribbon's points: the kart (its wake open), then the trail's newest first
    const line = this.line;
    let n = 0;
    const put = (
      px: number,
      py: number,
      pz: number,
      s: number,
      fade: number,
      run: number,
      age: number
    ) => {
      const k = n * LINE;
      line[k] = px;
      line[k + 1] = py;
      line[k + 2] = pz;
      line[k + 3] = s;
      line[k + 4] = fade;
      line[k + 5] = run;
      line[k + 6] = age;
      n++;
    };
    const p = this.point;
    if (trail.inWater && trail.count > 0) {
      trail.point(0, p);
      const ahead = Math.hypot(x - p.x, y - p.y);
      if (ahead > 0.3) {
        put(x, y, z, trail.distance + ahead, strength, trail.currentRun, 0);
      }
    }
    for (let i = 0; i < trail.count; i++) {
      trail.point(i, p);
      const age = this.time - p.born;
      put(p.x, p.y, p.z, p.s, p.strength * (1 - age / WAKE_LIFE), p.run, age);
    }
    mesh.visible = n > 1;
    if (n < 2) {
      return;
    }
    const pos = this.positions;
    const wake = this.wake;
    let along = 0;
    let shown = false;
    for (let i = 0; i < n; i++) {
      const k = i * LINE;
      if (i > 0) {
        along += Math.hypot(
          line[k] - line[k - LINE],
          line[k + 1] - line[k - LINE + 1]
        );
      }
      // (its direction: from the next point to the previous one, of the same wake)
      const run = line[k + 5];
      const a = i > 0 && line[k - LINE + 5] === run ? k - LINE : k;
      const b = i < n - 1 && line[k + LINE + 5] === run ? k + LINE : k;
      let tx = line[a] - line[b];
      let ty = line[a + 1] - line[b + 1];
      const length = Math.hypot(tx, ty);
      if (length > 1e-4) {
        tx /= length;
        ty /= length;
      } else {
        tx = 0;
        ty = 0;
      }
      const age = line[k + 6];
      const half = Math.min(
        ARM_MAX,
        ARM_START + ARM_OPEN * along + ARM_DRIFT * age
      );
      const far = 1 - smoothstep(FADE_FROM, FADE_TO, along);
      const fade = Math.max(0, line[k + 4]) * far;
      shown ||= fade > 0.01;
      for (let side = 0; side < 2; side++) {
        const sign = side === 0 ? -1 : 1;
        const v = i * 2 + side;
        // (its right: the direction turned a quarter, z up)
        pos[v * 3] = line[k] + ty * half * sign;
        pos[v * 3 + 1] = line[k + 1] - tx * half * sign;
        pos[v * 3 + 2] = line[k + 2] + WAKE_LIFT;
        wake[v * 4] = sign;
        wake[v * 4 + 1] = line[k + 3];
        wake[v * 4 + 2] = fade;
        wake[v * 4 + 3] = along;
      }
    }
    // The quads between the points of a same wake
    const index = this.indices;
    let m = 0;
    for (let i = 0; i < n - 1; i++) {
      if (line[i * LINE + 5] !== line[(i + 1) * LINE + 5]) {
        continue;
      }
      const v = i * 2;
      index[m++] = v;
      index[m++] = v + 2;
      index[m++] = v + 1;
      index[m++] = v + 1;
      index[m++] = v + 2;
      index[m++] = v + 3;
    }
    mesh.visible = shown && m > 0;
    if (!mesh.visible) {
      return;
    }
    const geometry = mesh.geometry;
    geometry.setDrawRange(0, m);
    const position = geometry.getAttribute("position") as BufferAttribute;
    position.clearUpdateRanges();
    position.addUpdateRange(0, n * 2 * 3);
    position.needsUpdate = true;
    const attribute = geometry.getAttribute("aWake") as BufferAttribute;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, n * 2 * 4);
    attribute.needsUpdate = true;
    const indexAttribute = geometry.getIndex();
    if (indexAttribute) {
      indexAttribute.clearUpdateRanges();
      indexAttribute.addUpdateRange(0, m);
      indexAttribute.needsUpdate = true;
    }
    mesh.material.uniforms["uTime"].value = this.time;
  }

  dispose() {
    this.trail.clear();
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    }
  }
}

function smoothstep(from: number, to: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
