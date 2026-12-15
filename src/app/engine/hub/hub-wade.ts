import { MeshBasicMaterial, Scene, Vector2 } from "three";
import { Splashes } from "../world/splash";
import { hubNodes } from "./hub-node-materials";
import { WakeRibbon } from "./hub-wake";

/**
 * Wading through the hub's shallows (island.ts wadeAt), seen: the kart's sprite cut
 * at the waterline (its wheels under a turquoise veil, a line of foam on it), a spray
 * thrown up beside it, along with it, and a wake behind it (hub-wake.ts).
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
 * toward the camera), a wobbling foam line at the surface. Its TSL twin set on the
 * same material too on a node renderer (its node slots: tsl/hub-materials.tsl.ts
 * wadeSprite), which ignores onBeforeCompile
 */
export function wadeSprite(material: MeshBasicMaterial): WadeLine {
  const uniforms: WadeLine = {
    line: { value: NO_LINE },
    proj: { value: new Vector2() },
    time: { value: 0 },
  };
  hubNodes()?.wadeSprite(material, uniforms);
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
 * white, carried along) and the wake behind it. `share`: the profile's particles
 * (fewer droplets on a phone), `wakePoints` its wake's (fewer on a phone, 0: none).
 */
export class WadeWake {
  private readonly splashes: Splashes;
  private readonly wake: WakeRibbon;
  private readonly scale: number;
  /** Droplets owed (fractions carried tick to tick), the side the next leaves by */
  private owed = 0;
  private side = 1;
  /** 0..1: the wake's strength (the speed and depth at the last tick) */
  private strength = 0;

  constructor(scene: Scene, share: number, wakePoints: number) {
    this.scale = 0.5 + 0.5 * Math.min(1, share);
    this.splashes = new Splashes(scene, SPRAY_POOL, {
      color: 0xf4_fb_ff,
      size: 0.32,
      opacity: 1,
      life: 0.85,
      gravity: 46,
      drag: 1.3,
    });
    this.wake = new WakeRibbon(scene, wakePoints);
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
    if (depth === 0) {
      this.owed = 0;
      this.strength = 0;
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
    // (the wake: none at rest, full fast and deep)
    const going = (Math.abs(speed) - SPRAY_SPEED * 0.5) / FULL_SPEED;
    this.strength = Math.min(1, Math.max(0, going)) * (0.55 + 0.45 * deep);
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
   * A frame: the droplets move; the wake laid behind the kart (its world position on
   * the water's surface z), as strong as it goes fast and deep (none out of the water)
   */
  update(dt: number, x: number, y: number, z: number, depth: number) {
    this.splashes.update(dt);
    this.wake.update(dt, x, y, z, depth > 0 ? this.strength : 0, depth > 0);
  }

  dispose() {
    this.splashes.dispose();
    this.wake.dispose();
  }
}
