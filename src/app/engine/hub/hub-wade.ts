import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  Scene,
  Vector2,
} from "three";
import { Splashes } from "../world/splash";

/**
 * Wading through the hub's shallows (island.ts wadeAt), seen: the kart's sprite cut
 * at the waterline (its wheels under a turquoise veil, a line of foam on it), a ring
 * of foam on the water around it (its bow wave and a ripple going out), and a spray
 * thrown up beside it, along with it.
 */

/**
 * How deep the sprite is drawn (share of its height): at the shallows' edge, at their
 * limit (a 7.5 px sprite: 1.5 to 2.7 px, its wheels under)
 */
export const WADE_VIEW_SINK: readonly [number, number] = [0.2, 0.36];

/** The veil over the sprite's pixels under the water (linear), its share there */
const VEIL = "vec3(0.12, 0.58, 0.62)";
const VEIL_SHARE = 0.55;
const VEIL_DEEP_SHARE = 0.8;
/** The foam line on the sprite at the waterline: its thickness (px), its wobble */
const FOAM_LINE = 0.35;
const FOAM_WOBBLE = 0.2;
/** A waterline that cuts nothing */
const NO_LINE = -1e5;

/** The sprite's uniforms (hub.service sets them every frame) */
export interface WadeLine {
  /** The water's surface (world z; NO_LINE: out of the water) */
  line: { value: number };
  /** The camera's projection: its [10] and [14] (the depth of a fragment) */
  proj: { value: Vector2 };
  time: { value: number };
}

/**
 * The hub kart's sprite material (its own, not the races'): under `line`, its pixels
 * veiled in turquoise and drawn over the water in front of them (their depth pulled
 * toward the camera), a wobbling foam line at the surface
 */
export function wadeSprite(material: MeshBasicMaterial): WadeLine {
  const uniforms: WadeLine = {
    line: { value: NO_LINE },
    proj: { value: new Vector2() },
    time: { value: 0 },
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms["uWadeLine"] = uniforms.line;
    shader.uniforms["uWadeProj"] = uniforms.proj;
    shader.uniforms["uWadeTime"] = uniforms.time;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWadeWorld;\nvarying float vWadeViewZ;"
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
  vWadeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vWadeViewZ = mvPosition.z;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uWadeLine;
uniform vec2 uWadeProj;
uniform float uWadeTime;
varying vec3 vWadeWorld;
varying float vWadeViewZ;`
      )
      .replace(
        "#include <opaque_fragment>",
        `float wadeLine = uWadeLine + ${FOAM_WOBBLE.toFixed(2)} * sin(vWadeWorld.x * 1.7 + vWadeWorld.y * 1.3 + uWadeTime * 7.0);
  float wadeUnder = wadeLine - vWadeWorld.z;
  float wadeDepth = gl_FragCoord.z;
  if (wadeUnder > 0.0) {
    outgoingLight = mix(outgoingLight, ${VEIL}, mix(${VEIL_SHARE.toFixed(2)}, ${VEIL_DEEP_SHARE.toFixed(2)}, smoothstep(0.0, 3.0, wadeUnder)));
    // (over the water facet in front of it: its depth a little nearer)
    float wadeZ = vWadeViewZ + 1.0 + wadeUnder * 2.5;
    wadeDepth = (uWadeProj.x * wadeZ + uWadeProj.y) / -wadeZ * 0.5 + 0.5;
  } else if (wadeUnder > -${FOAM_LINE.toFixed(2)}) {
    outgoingLight = mix(outgoingLight, vec3(0.95, 0.98, 1.0), 0.85);
  }
  gl_FragDepth = wadeDepth;
  #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => "hub-wade-sprite";
  material.needsUpdate = true;
  return uniforms;
}

/** Out of the water: the sprite whole */
export function dryLine(line: WadeLine) {
  line.line.value = NO_LINE;
}

/** The ring of foam: its size (px across, along), the ripple's period (s) and growth */
const RING_SIZE: readonly [number, number] = [12, 10];
const RIPPLE_PERIOD = 0.9;
const RIPPLE_GROWTH = 0.55;
/** Over the water (px), its center ahead of the kart (px: under its sprite) */
const RING_LIFT = 0.12;
const RING_AHEAD = -1;

/**
 * The foam ring texture (pixel art, the bow at its top): an ellipse of foam, thicker
 * at the front, a light veil inside
 */
function ringTexture(): CanvasTexture {
  const w = 40;
  const h = 34;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const image = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5 - w / 2) / (w / 2);
        const v = (j + 0.5 - h / 2) / (h / 2);
        const d = Math.hypot(u, v);
        // (the front: v < 0, the canvas' top)
        const thick = 0.1 + 0.12 * Math.max(0, -v);
        let alpha = 0;
        if (Math.abs(d - 0.82) < thick) {
          alpha =
            (i + j) % 3 === 0 && Math.abs(d - 0.82) > thick * 0.6 ? 0 : 230;
        } else if (d < 0.7 && (i + j * 2) % 7 === 0) {
          alpha = 60;
        }
        const k = (j * w + i) * 4;
        image.data[k] = 240;
        image.data[k + 1] = 250;
        image.data[k + 2] = 255;
        image.data[k + 3] = alpha;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  return texture;
}

/** The spray: droplets per second at full speed and depth, the entry's splash */
const SPRAY_RATE = 90;
const SPLASH_DROPLETS = 34;
/** Under this speed (px per tick) no spray; the speed share's full speed */
const SPRAY_SPEED = 0.3;
const FULL_SPEED = 1.4;
/** Where the spray leaves the kart: px to a side, px ahead */
const SPRAY_SIDE = 4.5;
const SPRAY_AHEAD = 2;
/** Share of the kart's speed the droplets are thrown along with */
const SPRAY_CARRY = 0.72;
const TICKS_PER_SECOND = 60;
/** The droplets' pool (splashes of 28) */
const SPRAY_POOL = 8;

/**
 * What the kart throws up and stirs wading: the spray (the races' splashes, larger,
 * white, carried along), the foam ring and its ripple. `share`: the profile's
 * particles (fewer droplets on a phone).
 */
export class WadeWake {
  private readonly splashes: Splashes;
  private readonly ring: Mesh;
  private readonly ripple: Mesh;
  private readonly texture: CanvasTexture;
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly scale: number;
  /** Droplets owed (fractions carried tick to tick), the side the next leaves by */
  private owed = 0;
  private side = 1;
  private time = 0;
  /** 0..1: how much of the ring shows (fading in and out) */
  private shown = 0;
  private target = 0;

  constructor(scene: Scene, share: number) {
    this.scale = 0.5 + 0.5 * Math.min(1, share);
    this.splashes = new Splashes(scene, SPRAY_POOL, {
      color: 0xf4_fb_ff,
      size: 0.32,
      opacity: 1,
      life: 0.85,
      gravity: 46,
      drag: 1.3,
    });
    this.texture = ringTexture();
    const material = () =>
      new MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
        fog: false,
      });
    this.ring = new Mesh(this.geometry, material());
    this.ripple = new Mesh(this.geometry, material());
    for (const mesh of [this.ring, this.ripple]) {
      mesh.visible = false;
      mesh.renderOrder = 9;
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
  }

  /**
   * A physics tick: the kart at a map position on the water's surface z, its heading
   * (rad), signed speed (px per tick), the depth share under it (0: out of the water),
   * `entered`: it just went in
   */
  tick(
    x: number,
    y: number,
    z: number,
    angle: number,
    speed: number,
    depth: number,
    entered: boolean
  ) {
    this.target = depth > 0 ? 1 : 0;
    if (depth === 0) {
      this.owed = 0;
      return;
    }
    const fx = Math.sin(angle);
    const fy = -Math.cos(angle);
    // (its right, z up)
    const rx = fy;
    const ry = -fx;
    const wx = x;
    const wy = -y;
    const v = speed * TICKS_PER_SECOND;
    const pace = Math.min(1, Math.abs(speed) / FULL_SPEED);
    const deep = Math.min(1, depth);
    if (entered && Math.abs(speed) > SPRAY_SPEED * 0.5) {
      // The plouf: all around, mostly to the sides and ahead, high
      const count = Math.round(
        SPLASH_DROPLETS * (0.6 + 0.4 * pace) * this.scale
      );
      for (let k = 0; k < count; k++) {
        const a = Math.random() * Math.PI * 2;
        const along = Math.abs(Math.sin(a)) * 0.6 + 0.2;
        const ox = Math.cos(a) * rx + along * fx;
        const oy = Math.cos(a) * ry + along * fy;
        const out = (7 + Math.random() * 14) * (0.7 + 0.5 * pace);
        this.splashes.throw(
          wx + ox * 3,
          wy + oy * 3,
          z,
          fx * v * SPRAY_CARRY * 0.85 + ox * out,
          fy * v * SPRAY_CARRY * 0.85 + oy * out,
          (16 + Math.random() * 16) * (0.8 + 0.4 * deep)
        );
      }
    }
    if (Math.abs(speed) < SPRAY_SPEED) {
      this.owed = 0;
      return;
    }
    this.owed +=
      (SPRAY_RATE * pace * (0.4 + 0.6 * deep) * this.scale) / TICKS_PER_SECOND;
    for (; this.owed >= 1; this.owed--) {
      const side = this.side;
      this.side = -side;
      const out = (5 + Math.random() * 9) * (0.6 + 0.6 * pace);
      const carry = v * (SPRAY_CARRY + Math.random() * 0.2);
      this.splashes.throw(
        wx + rx * SPRAY_SIDE * side + fx * SPRAY_AHEAD,
        wy + ry * SPRAY_SIDE * side + fy * SPRAY_AHEAD,
        z,
        fx * carry + rx * side * out,
        fy * carry + ry * side * out,
        (8 + Math.random() * 12) * (0.7 + 0.5 * deep) * (0.6 + 0.5 * pace)
      );
    }
  }

  /**
   * A frame: the droplets move; the ring under the kart (world position, the water's
   * z, its heading), as big as it is deep
   */
  update(
    dt: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    depth: number
  ) {
    this.splashes.update(dt);
    this.time += dt;
    this.shown += (this.target - this.shown) * Math.min(1, dt * 6);
    const visible = this.shown > 0.02;
    this.ring.visible = visible;
    this.ripple.visible = visible;
    if (!visible) {
      return;
    }
    const fx = Math.sin(angle);
    const fy = -Math.cos(angle);
    const size = 0.75 + 0.25 * Math.min(1, depth);
    const pulse = 1 + 0.06 * Math.sin(this.time * 9);
    const phase = (this.time / RIPPLE_PERIOD) % 1;
    for (const [mesh, grow, alpha] of [
      [this.ring, pulse, 0.75],
      [this.ripple, 1 + phase * RIPPLE_GROWTH, 0.45 * (1 - phase)],
    ] as const) {
      mesh.position.set(
        x + fx * RING_AHEAD,
        y + fy * RING_AHEAD,
        z + RING_LIFT
      );
      mesh.rotation.z = Math.PI + angle;
      mesh.scale.set(RING_SIZE[0] * size * grow, RING_SIZE[1] * size * grow, 1);
      (mesh.material as MeshBasicMaterial).opacity = alpha * this.shown;
    }
  }

  dispose() {
    this.splashes.dispose();
    for (const mesh of [this.ring, this.ripple]) {
      mesh.removeFromParent();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    this.geometry.dispose();
    this.texture.dispose();
  }
}
