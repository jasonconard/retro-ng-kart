import type { IUniform, Material, MeshBasicMaterial, Vector2 } from "three";
import {
  Discard,
  Fn,
  If,
  abs,
  attribute,
  cameraFar,
  cameraNear,
  cameraProjectionMatrix,
  clamp,
  cos,
  distance,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  materialColor,
  max,
  min,
  mix,
  mod,
  modelViewMatrix,
  modelWorldMatrix,
  normalView,
  output,
  positionGeometry,
  positionView,
  positionWorld,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  viewZToPerspectiveDepth,
} from "three/tsl";
// (three's values from three/webgpu, not "three": this chunk keeps to the node
// build, the initial bundle's three untouched)
import {
  AdditiveBlending,
  DoubleSide,
  InterpolationSamplingType,
  MeshBasicNodeMaterial,
  NodeMaterial,
} from "three/webgpu";
import type { Node } from "three/webgpu";
import type { HorizonUniforms } from "../hub-horizon";
import type {
  DomeUniforms,
  FarHoleUniforms,
  HubLitExtra,
  HubNodeMaterials,
  HubUniformsMaterial,
  MirrorUniforms,
  PadColumnLook,
  SafeDomeUniforms,
  ShaftRayShape,
  ShaftRayUniforms,
  WadeUniforms,
} from "../hub-node-materials";
import { faunaLit } from "./hub-fauna.tsl";
import { shadedLightColor } from "./hub-kart-lights.tsl";
import { hubMisted } from "./hub-mist.tsl";
import { hubWindHash } from "./hub-functions.tsl";
import { cropsMaterial, grassMaterial } from "./hub-grass.tsl";
import { deckLit } from "./hub-deck.tsl";
import { farWaterLit, grainLit, groundLit } from "./hub-ground.tsl";
import { chainHubLit, hubLitMaterial } from "./hub-lit.tsl";
// (a cycle, harmless: functions only, hoisted, called once both are loaded)
import { wakeMaterial, waterNodes } from "./hub-water.tsl";
import { HUB_PROP_NODES } from "./hub-props.tsl";
// (a cycle too: the paint's builder reads uniformOf, called once both are loaded)
import { paintMaterial } from "./hub-paint.tsl";
import { lavaMaterial } from "./hub-lava.tsl";
// (un cycle aussi : bareMaterial et uniformOf lus à la construction)
import { shadowsMaterial } from "./hub-shadows.tsl";
// (un cycle aussi : le grand fond, ses matières lues à la construction)
import * as deep from "./hub-deep.tsl";

/*
 * The island's isolated materials in TSL: the race's dome (race/hub-dome.ts), the
 * mine's ray of light (hub-shaft-ray.ts), the mirror's quad (hub-mirror.ts), the
 * wading sprite (hub-wade.ts), the markers' columns (hub-markers.ts), the coarse
 * island's hole (hub-far.ts: litByHub's extension, as the pad's waves) and the
 * creatures' seed pixel (hub-fauna-track.ts). Each reads the uniform objects its
 * module holds (`{ value }`: a number followed each draw, an object shared as it is),
 * so the island's code drives them as it always did.
 *
 * The bare ones are NodeMaterials (vertexNode / fragmentNode: no light, no fog, no
 * color space: they write their color themselves); the basic materials keep three's
 * basic pipeline, their look in its node slots.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/**
 * A material's own uniform reading a module's `{ value }`: a number followed each
 * draw (the code replaces it), an object (Color, Vector2...) shared as it is (mutated
 * in place)
 */
export function uniformOf<T extends Node = Node>(
  name: string,
  source: IUniform
): T {
  if (typeof source.value === "number") {
    return uniform(source.value)
      .setName(name)
      .onObjectUpdate(() => source.value as number) as unknown as T;
  }
  const node = uniform(source.value as never).setName(name);
  // (the object replaced one day: followed too)
  node.onObjectUpdate(() => source.value as never);
  return node as unknown as T;
}

/** A bare node material (its own vertex and fragment), its uniforms kept on it */
export function bareMaterial<U extends Record<string, IUniform>>(
  uniforms: U,
  vertex: Node | null,
  fragment: Node,
  name: string
): HubUniformsMaterial<U> {
  const material = new NodeMaterial();
  material.name = name;
  material.vertexNode = vertex as never;
  material.fragmentNode = fragment as never;
  material.fog = false;
  material.lights = false;
  // (its two sides in one draw)
  material.forceSinglePass = true;
  return Object.assign(material, {
    uniforms,
  }) as unknown as HubUniformsMaterial<U>;
}

// ---- race/hub-dome.ts ----

/** Its bricks (px high, twice as long), drifting up (bricks a second) */
const BRICK = 30;
const DRIFT = 0.3;
/** The wall before the camera: clear up to here, whole from there (px) */
const DOME_CLEAR = 50;
const DOME_FULL = 130;

export function domeMaterial(
  uniforms: DomeUniforms
): HubUniformsMaterial<DomeUniforms> {
  const uShow = uniformOf<F>("uShow", uniforms.uShow);
  const aGround = attribute("aGround", "float") as unknown as F;
  // (rising out of the ground, sinking back into it)
  const position = vec3(
    positionGeometry.x,
    positionGeometry.y,
    aGround.add(positionGeometry.z.sub(aGround).mul(uShow))
  );
  const vertex = cameraProjectionMatrix.mul(
    modelViewMatrix.mul(vec4(position, 1))
  );
  return domeLook(uniforms, uShow, vertex, null, "hub-dome");
}

/**
 * The Survie's safe zone (engine/arena/safe-dome.ts): the dome's look on a ring of
 * radius 1 (its vertices' x, y: their direction from its middle; z: their height),
 * set at `uRadius` (map px) less its lean in the vertex stage, on the floor under
 * each column (`aFloor`: over or under the floor's middle, safe-dome.ts sets it as
 * the radius goes), its bricks as long at any radius (`aWall`'s x: the angle round
 * it, times the radius)
 */
export function safeDomeMaterial(
  uniforms: SafeDomeUniforms
): HubUniformsMaterial<SafeDomeUniforms> {
  const uShow = uniformOf<F>("uShow", uniforms.uShow);
  const uRadius = uniformOf<F>("uRadius", uniforms.uRadius);
  const aLean = attribute("aLean", "float") as unknown as F;
  const aFloor = attribute("aFloor", "float") as unknown as F;
  const reach = max(uRadius.sub(aLean), 1);
  // (standing on the floor under its column, rising out of it)
  const position = vec3(
    positionGeometry.x.mul(reach),
    positionGeometry.y.mul(reach),
    aFloor.add(positionGeometry.z.mul(uShow))
  );
  const vertex = cameraProjectionMatrix.mul(
    modelViewMatrix.mul(vec4(position, 1))
  );
  return domeLook(uniforms, uShow, vertex, uRadius, "hub-safe-dome");
}

/**
 * The domes' wall: a lattice of bricks drifting up, a glow at its foot, a slow wave
 * going up (`span`: its `aWall` x times this, the safe zone's radius). Almost clear
 * right before the camera: a kart by the wall, the camera behind it, still well seen
 */
function domeLook<U extends DomeUniforms>(
  uniforms: U,
  uShow: F,
  vertex: Node,
  span: F | null,
  name: string
): HubUniformsMaterial<U> {
  const uTime = uniformOf<F>("uTime", uniforms.uTime);
  const uColor = uniformOf<V3>("uColor", uniforms.uColor);
  const uGlow = uniformOf<V3>("uGlow", uniforms.uGlow);
  // (how deep before the camera, px)
  const away = varying((vertex as unknown as V4).w, "vAway") as unknown as F;
  const fragment = Fn(() => {
    const read = varying(attribute("aWall", "vec2"), "vWall") as unknown as V2;
    const wall = span ? vec2(read.x.mul(span), read.y) : read;
    const fade = varying(attribute("aFade", "float"), "vFade") as unknown as F;
    // (rows of bricks, every other one shifted by half, drifting up)
    const g = wall.div(vec2(BRICK * 2, BRICK)).toVar();
    g.y.subAssign(uTime.mul(DRIFT));
    g.x.addAssign(mod(floor(g.y), 2).mul(0.5));
    const f = abs(fract(g).sub(0.5));
    const line = smoothstep(0.44, 0.49, max(f.x, f.y));
    // (a glow at its foot, a slow wave going up)
    const foot = exp(max(wall.y, 0).negate().div(26));
    const wave = sin(
      wall.y.mul(0.035).sub(uTime.mul(2.2)).add(wall.x.mul(0.006))
    )
      .mul(0.5)
      .add(0.5);
    const alpha = float(0.16)
      .add(line.mul(0.55))
      .add(foot.mul(0.3))
      .add(wave.mul(0.08))
      .mul(fade)
      .mul(uShow)
      .mul(mix(0.12, 1, smoothstep(DOME_CLEAR, DOME_FULL, away)));
    const color = mix(
      uColor,
      uGlow,
      clamp(line.mul(0.9).add(foot.mul(0.6)), 0, 1)
    );
    return vec4(color, min(alpha, 0.92));
  })();
  const material = bareMaterial(uniforms, vertex, fragment, name);
  material.transparent = true;
  material.depthWrite = false;
  material.side = DoubleSide;
  return material;
}

// ---- hub-shaft-ray.ts ----

export function shaftRayMaterial(
  uniforms: ShaftRayUniforms,
  shape: ShaftRayShape
): HubUniformsMaterial<ShaftRayUniforms> {
  const { foot, roof, ray } = shape;
  const uStrength = uniformOf<F>("uStrength", uniforms.uStrength);
  const uTime = uniformOf<F>("uTime", uniforms.uTime);
  const uSky = uniformOf<V3>("uSky", uniforms.uSky);
  const rayAlpha = attribute("rayAlpha", "float") as unknown as F;
  const raySoft = attribute("raySoft", "float") as unknown as F;
  const rayDust = attribute("rayDust", "vec4") as unknown as V4;
  const isMote = rayDust.w.greaterThan(0);

  // (a mote: down the ray from under the roof to the floor, again and again,
  // swaying; brighter in the middle of its fall, twinkling)
  const t = fract(rayDust.z.add(uTime.mul(0.018)));
  const z = mix(float(roof - 1), float(0.8), t);
  const k = float(1).sub(z.div(roof));
  const c = vec3(
    float(foot[0])
      .mul(k)
      .add(rayDust.x.mul(k.mul(4).add(1)))
      .add(sin(uTime.mul(0.31).add(rayDust.w)).mul(0.6)),
    float(foot[1])
      .mul(k)
      .add(rayDust.y.mul(k.mul(4).add(1)))
      .add(cos(uTime.mul(0.23).add(rayDust.w.mul(1.3))).mul(0.6)),
    z
  );
  // (length(modelMatrix[0].xyz): its first column)
  const scale = length(
    (modelWorldMatrix.mul(vec4(1, 0, 0, 0)) as unknown as V4).xyz
  );
  const moteView = modelViewMatrix.mul(vec4(c, 1)) as unknown as V4;
  const moteMv = vec4(
    moteView.xy.add(positionGeometry.xy.mul(scale)),
    moteView.z,
    moteView.w
  );
  const moteAlpha = sin(t.mul(3.1416)).mul(
    sin(uTime.mul(1.7).add(rayDust.w.mul(3)))
      .mul(0.45)
      .add(0.55)
  );

  // (seen edge on, the cone's side fades: no hard outline)
  const coneMv = modelViewMatrix.mul(
    vec4(positionGeometry, 1)
  ) as unknown as V4;
  const facing = abs(dot(normalView, coneMv.xyz.negate().normalize()));
  const coneAlpha = mix(float(1), facing.mul(facing), raySoft);

  const mv = select(isMote, moteMv, coneMv) as unknown as V4;
  const base = max(rayAlpha, 0);
  const alpha = varying(
    base.mul(select(isMote, moteAlpha, coneAlpha)),
    "vAlpha"
  ) as unknown as F;
  const sky = varying(step(rayAlpha, -0.5), "vSky") as unknown as F;
  const vertex = cameraProjectionMatrix.mul(mv);
  const fragment = vec4(
    mix(
      vec3(...ray)
        .mul(alpha)
        .mul(0.5),
      uSky,
      sky
    ).mul(uStrength),
    1
  );
  const material = bareMaterial(uniforms, vertex, fragment, "hub-shaft-ray");
  material.transparent = true;
  material.depthWrite = false;
  material.blending = AdditiveBlending;
  material.side = DoubleSide;
  material.forceSinglePass = true;
  return material;
}

// ---- hub-mirror.ts ----

export function mirrorQuadMaterial(
  uniforms: MirrorUniforms
): HubUniformsMaterial<MirrorUniforms> {
  const uSize = uniformOf<V2>("uSize", uniforms.uSize);
  const uRadius = uniformOf<F>("uRadius", uniforms.uRadius);
  const uAlpha = uniformOf<F>("uAlpha", uniforms.uAlpha);
  const vertex = vec4(positionGeometry.xy, 0, 1);
  const fragment = Fn(() => {
    const p = abs(uv().sub(0.5).mul(uSize)).sub(uSize.mul(0.5).sub(uRadius));
    If(length(max(p, 0)).greaterThan(uRadius), () => {
      Discard();
    });
    // (WebGPURenderer's target read upside down on both its backends, seen in
    // the browser: its v flipped back)
    const image = texture(uniforms.tMap.value, uv().flipY());
    image.onObjectUpdate(() => uniforms.tMap.value);
    return vec4((image as unknown as V4).rgb, uAlpha);
  })();
  const material = bareMaterial(uniforms, vertex, fragment, "hub-mirror");
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;
  return material;
}

// ---- hub-antigravity.ts ----

/** The island's mist over a basic material's output (WebGPURenderer copies the slot) */
export function mistedMaterial(material: MeshBasicMaterial) {
  const shown = output as unknown as Node<"vec4">;
  Object.assign(material, {
    outputNode: vec4(
      hubMisted(shown.xyz as unknown as V3, positionWorld as unknown as V3),
      shown.w
    ),
  });
  material.needsUpdate = true;
}

// ---- hub-markers.ts ----

export function padColumnMaterial(
  look: PadColumnLook,
  time: IUniform<number>
): Material {
  const uPadTime = uniformOf<F>("uPadTime", time);
  const material = new MeshBasicNodeMaterial({
    color: look.color,
    vertexColors: true,
    transparent: true,
    opacity: look.opacity,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    fog: false,
  });
  material.name = "hub-pad-column";
  // (the bands rising: on the basic color, its vertex colors and opacity after)
  const pulse = sin(positionGeometry.z.mul(0.12).sub(uPadTime.mul(5)))
    .mul(0.5)
    .add(0.5)
    .mul(0.6)
    .add(0.4);
  const color = materialColor as unknown as V4;
  material.colorNode = vec4(color.rgb.mul(pulse), color.a) as never;
  return material;
}

// ---- hub-wade.ts ----

/** The veil over the sprite under the water, its share; the foam line */
const VEIL = [0.12, 0.58, 0.62] as const;
const VEIL_SHARE = 0.55;
const VEIL_DEEP_SHARE = 0.8;
const FOAM_LINE = 0.35;
const FOAM_WOBBLE = 0.2;

/** The wading sprite's color (its basic color: map, tint) and depth nodes */
export function wadeNodes(uniforms: WadeUniforms): {
  color: Node;
  depth: Node;
} {
  const uWadeLine = uniformOf<F>("uWadeLine", uniforms.line);
  const uWadeTime = uniformOf<F>("uWadeTime", uniforms.time);
  const world = positionWorld;
  const line = uWadeLine.add(
    sin(world.x.mul(1.7).add(world.y.mul(1.3)).add(uWadeTime.mul(7))).mul(
      FOAM_WOBBLE
    )
  );
  const under = line.sub(world.z);
  const base = materialColor as unknown as V4;
  const veiled = mix(
    base.rgb,
    vec3(...VEIL),
    mix(float(VEIL_SHARE), float(VEIL_DEEP_SHARE), smoothstep(0, 3, under))
  );
  const foamed = mix(base.rgb, vec3(0.95, 0.98, 1), 0.85);
  const rgb = select(
    under.greaterThan(0),
    veiled,
    select(under.greaterThan(-FOAM_LINE), foamed, base.rgb)
  );
  // (over the water facet in front of it: its depth a little nearer)
  const viewZ = positionView.z;
  const pulled = viewZ.add(1).add(under.mul(2.5));
  const depth = select(
    under.greaterThan(0),
    viewZToPerspectiveDepth(pulled, cameraNear, cameraFar),
    viewZToPerspectiveDepth(viewZ, cameraNear, cameraFar)
  );
  return { color: vec4(rgb, base.a), depth };
}

/**
 * The wading put on the sprite's own basic material: its node slots, copied onto the
 * node material WebGPURenderer makes of it (NodeLibrary.fromMaterial)
 */
export function wadeSprite(
  material: MeshBasicMaterial,
  uniforms: WadeUniforms
) {
  const nodes = wadeNodes(uniforms);
  Object.assign(material, { colorNode: nodes.color, depthNode: nodes.depth });
  material.needsUpdate = true;
}

// ---- hub-far.ts ----

/**
 * litByHub's extension for the coarse island: nothing drawn within uHole of the
 * camera (the near chunks there). A facet wholly in it drawn in to a line, no pixel
 * left (`hubCentre`: its middle), rather than its pixels dropped one by one: a shader
 * that drops some keeps an Apple GPU from leaving out what is hidden, every mountain
 * behind another lit in full (iPad: the heaviest layer of all)
 */
export function farHoleLit(uniforms: FarHoleUniforms): HubLitExtra {
  const uCamera = uniformOf<V2>("uCamera", uniforms.uCamera);
  const uHole = uniformOf<F>("uHole", uniforms.uHole);
  return {
    vertex: ({ world }) => {
      const centre = attribute("hubCentre", "vec2") as unknown as V2;
      const inside = step(distance(centre, uCamera), uHole.sub(FACET_REACH));
      return {
        offset: vec3(centre.sub(world.xy).mul(inside), 0) as unknown as V3,
      };
    },
  };
}

/** A coarse facet's corners, from its middle, at most (px: cells of 128) */
const FACET_REACH = 96;

// ---- hub-horizon.ts ----

/** Sous le sol (px) : ce qui n'est pas sorti */
const HORIZON_UNDER = 60;

/**
 * L'horizon : chaque élément sort du sol où les décors s'arrêtent, y rentre au bout de sa
 * portée, et n'est que dans une des deux passes (la proche en deçà du bord des morceaux,
 * la lointaine au-delà, sur le relief grossier). `hubRise` : la hauteur du sommet
 * au-dessus de son pied, l'écart entre les deux sols
 */
export function horizonLit(
  uniforms: HorizonUniforms,
  far: boolean
): HubLitExtra {
  const kart = uniformOf<V2>("uHorizonKart", uniforms.uHorizonKart);
  const eye = uniformOf<V2>("uHorizonEye", uniforms.uHorizonEye);
  const reach = uniformOf<V4>("uHorizonReach", uniforms.uHorizonReach);
  const edge = uniformOf<F>("uHorizonEdge", uniforms.uHorizonEdge);
  return {
    // (au-delà de la portée des ombres au sol)
    shadow: "none",
    vertex: ({ world }) => {
      const rise = attribute("hubRise", "vec2") as unknown as V2;
      const away = distance(world.xy, kart);
      const beyond = step(edge, distance(world.xy, eye));
      const out = smoothstep(reach.x, reach.y, away)
        .mul(float(1).sub(smoothstep(reach.z, reach.w, away)))
        .mul(far ? beyond : float(1).sub(beyond));
      const sunk = float(1).sub(out);
      const drop = rise.x.add(HORIZON_UNDER).mul(sunk).negate();
      return {
        offset: vec3(0, 0, far ? drop.add(rise.y) : drop) as unknown as V3,
      };
    },
  };
}

// ---- hub-markers.ts (the pad) ----

/** litByHub's extension for a pad: its glowing ring's waves, out from its middle */
export function padLit(time: IUniform<number>): HubLitExtra {
  const uPadTime = uniformOf<F>("uPadTime", time);
  return {
    albedo: ({ albedo, glow }) => {
      const local = positionGeometry.xy;
      const wave = sin(length(local).mul(0.2).sub(uPadTime.mul(4)))
        .mul(0.5)
        .add(0.5);
      return {
        albedo: albedo.mul(mix(float(1), wave.mul(0.8).add(0.5), glow)),
      };
    },
  };
}

// ---- hub-fauna-track.ts ----

/**
 * The creatures' hash of their foot (hubWindHash: the one their motion uses), in
 * the vertex stage, flat; its 24 bits into the red, green and blue
 */
export function faunaSeedMaterial(foot: IUniform<Vector2>): Material {
  const uFoot = uniformOf<V2>("uFoot", foot);
  const seed = varying(
    hubWindHash(floor(uFoot)) as never,
    "vSeed"
  ) as unknown as F;
  (
    seed as unknown as {
      setInterpolation(type: string): void;
    }
  ).setInterpolation(InterpolationSamplingType.FLAT);
  const vertex = vec4(positionGeometry.xy, 0, 1);
  const fragment = Fn(() => {
    const v = clamp(seed, 0, 0.999_999_94).mul(256).toVar();
    const r = floor(v);
    v.assign(v.sub(r).mul(256));
    const g = floor(v);
    const b = floor(v.sub(g).mul(256));
    return vec4(vec3(r, g, b).div(255), 1);
  })();
  const material = bareMaterial(
    { uFoot: foot },
    vertex,
    fragment,
    "hub-fauna-seed"
  );
  material.depthTest = false;
  material.depthWrite = false;
  return material;
}

/** The TSL materials, as the island's modules ask for them (hub-node-materials.ts) */
export const HUB_NODE_MATERIALS: HubNodeMaterials = {
  dome: domeMaterial,
  safeDome: safeDomeMaterial,
  shaftRay: shaftRayMaterial,
  mirrorQuad: mirrorQuadMaterial,
  padColumn: padColumnMaterial,
  misted: mistedMaterial,
  wadeSprite,
  lit: hubLitMaterial,
  farHole: farHoleLit,
  horizon: horizonLit,
  padLit,
  faunaSeed: faunaSeedMaterial,
  grass: grassMaterial,
  crops: cropsMaterial,
  ground: groundLit,
  deck: deckLit,
  farWater: farWaterLit,
  grain: grainLit,
  props: HUB_PROP_NODES,
  fauna: faunaLit,
  chain: chainHubLit,
  water: waterNodes,
  wake: wakeMaterial,
  paint: paintMaterial,
  lava: lavaMaterial,
  shadows: shadowsMaterial,
  shadedLight: shadedLightColor,
  deep: {
    ground: (uniforms) => deep.deepGround(uniforms),
    sea: (uniforms) => deep.deepSea(uniforms),
    swim: (uniforms) => deep.deepSwim(uniforms),
    light: (uniforms) => deep.deepLight(uniforms),
  },
};
