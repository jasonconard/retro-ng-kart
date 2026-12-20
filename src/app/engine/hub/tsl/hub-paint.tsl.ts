import {
  Fn,
  cameraPosition,
  dot,
  float,
  floor,
  fract,
  max,
  mix,
  normalize,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { DoubleSide, MeshBasicNodeMaterial } from "three/webgpu";
import type { Node } from "three/webgpu";
import type { HubUniformsMaterial, PaintUniforms } from "../hub-node-materials";
import { uniformOf } from "./hub-materials.tsl";
import { hubTsl } from "./hub-functions.tsl";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/*
 * The Peinture's paint on an arena's floor (engine/arena/paint-layer.ts): its grid's
 * low texture (a texel a cell: red the blues', green the reds'), filtered, then cut at
 * a threshold wobbling with a value noise of the ground: round blobs with ragged,
 * drop-like edges out of square cells, for one texture read. A darker rim, a wet gloss
 * (a highlight toward a fixed light, glints), darker at night (the island's uNight).
 * Built once when the arena game starts (its material compiled with the race's).
 */

/** The noise's scale (map px a cell), the threshold's wobble, the edge's softness */
const NOISE_SCALE = 7;
const WOBBLE = 0.32;
const SOFT = 0.05;
/** A highlight's direction (z up), its sharpness and strength; the rim's darkening */
const GLOSS_DIR: [number, number, number] = [0.35, -0.5, 0.79];
const GLOSS_POWER = 36;
const GLOSS = 0.38;
const RIM = 0.28;
/** Its colour at night (share of the day's) */
const NIGHT = 0.5;

function hash(cell: V2): F {
  return fract(
    sin(cell.x.mul(127.1).add(cell.y.mul(311.7))).mul(43_758.5453)
  ) as unknown as F;
}

function valueNoise(p: V2): F {
  const i = floor(p) as unknown as V2;
  const f = fract(p) as unknown as V2;
  const u = f.mul(f).mul(f.mul(-2).add(3)) as unknown as V2;
  const a = hash(i);
  const b = hash(i.add(vec2(1, 0)) as unknown as V2);
  const c = hash(i.add(vec2(0, 1)) as unknown as V2);
  const d = hash(i.add(vec2(1, 1)) as unknown as V2);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) as unknown as F;
}

export function paintMaterial(
  uniforms: PaintUniforms
): HubUniformsMaterial<PaintUniforms> {
  const uBlue = uniformOf<V3>("uBlue", uniforms.uBlue);
  const uRed = uniformOf<V3>("uRed", uniforms.uRed);
  const look = Fn(() => {
    const cover = texture(uniforms.tPaint.value, uv()) as unknown as V4;
    const world = positionWorld as unknown as V3;
    const xy = world.xy as unknown as V2;
    const noise = valueNoise(xy.div(NOISE_SCALE) as unknown as V2);
    const edge = float(0.5).add(noise.sub(0.5).mul(WOBBLE));
    const blue = smoothstep(edge.sub(SOFT), edge.add(SOFT), cover.x);
    const red = smoothstep(edge.sub(SOFT), edge.add(SOFT), cover.y);
    const alpha = max(blue, red);
    const thick = max(cover.x, cover.y);
    const base = mix(uRed, uBlue, blue.div(blue.add(red).add(0.0001)));
    // (a darker rim just inside the edge, the paint's thickness)
    const rim = float(1).sub(smoothstep(edge, edge.add(0.22), thick));
    // (a wet gloss: a highlight toward a fixed light, glints in the thick of it)
    const view = normalize(cameraPosition.sub(world)) as unknown as V3;
    const half = normalize(view.add(vec3(...GLOSS_DIR))) as unknown as V3;
    const spec = pow(max(dot(half, vec3(0, 0, 1)), 0), GLOSS_POWER).mul(GLOSS);
    const glint = smoothstep(
      0.72,
      0.9,
      valueNoise(xy.div(3.1).add(17.3) as unknown as V2)
    ).mul(0.18);
    const inner = smoothstep(edge.add(0.1), edge.add(0.35), thick);
    const night = hubTsl().uniforms.light.uNight as unknown as F;
    const color = base
      .mul(float(1).sub(rim.mul(RIM)))
      .add(spec.add(glint).mul(inner))
      .mul(mix(float(1), float(NIGHT), night));
    return vec4(color, alpha);
  })() as unknown as V4;
  const material = new MeshBasicNodeMaterial();
  material.name = "arena-paint";
  material.colorNode = look.xyz as never;
  material.opacityNode = look.w as never;
  material.transparent = true;
  material.depthWrite = false;
  material.fog = false;
  material.side = DoubleSide;
  // (over the floor, never through it: pulled toward the camera a little)
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;
  return Object.assign(material, {
    uniforms,
  }) as unknown as HubUniformsMaterial<PaintUniforms>;
}
