import type { MeshBasicMaterial } from "three";
import {
  Fn,
  If,
  attribute,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  float,
  fract,
  int,
  length,
  materialColor,
  max,
  min,
  mix,
  normalize,
  output,
  positionGeometry,
  pow,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  uniform,
  varyingProperty,
  vec2,
  vec3,
  vec4,
  positionWorld,
} from "three/tsl";
import type { Node, UniformArrayNode } from "three/webgpu";
import type { CropShader, GrassShader } from "../hub-node-materials";
import { hubBuildFunctions, hubShadowAt, hubTsl } from "./hub-functions.tsl";
import { hubMisted } from "./hub-mist.tsl";
import {
  styleAmbient,
  styleBands,
  stylePaletteAmount,
  styleSunColor,
} from "./hub-style.tsl";
import { gatheredArray } from "./tsl-bind";
import { keyByNodes } from "./node-key";
import { OUTLINE_SKIP_ALPHA } from "../../render/outline";

/*
 * The island's grass and the farms' crops in TSL (hub-grass.ts, hub-crops.ts: placed
 * and lit in the vertex stage; translated line for line from the old GLSL), in a
 * basic material's node slots, an instanced interleaved buffer read (iPos, iShape,
 * iNormal: plain attributes, the buffer's instancing followed by both backends),
 * their uniforms (the per-crop arrays gathered in one: a uniform buffer each, 12 at most a stage):
 *
 * - positionNode: the clump (the tuft) placed in the world, thinned with the
 *   distance, bent by the wind (hubWindOffset) and by the kart (hubTrample: the
 *   shared HUB_TRAMPLE), its length kept; the sunflowers' heads turned to the sun
 *   (uCropSun), the cobs out of the stems;
 * - colorNode: its color lit in the vertex stage (a varying: the ambient, the sun
 *   and the moon on the ground's normal, the glow, the sun through the blades, the
 *   headlights on the grass), the fragment's color times it.
 *
 * The branches written as selects (pure expressions).
 */

type F = Node<"float">;
type I = Node<"int">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;
type B = Node<"bool">;

/** A value rounded as the old GLSL wrote it (`toFixed(3)`) */
const fixed = (value: number) => float(Number(value.toFixed(3)));

/** A uniform array's element (its typed node) */
function at<T extends Node>(array: UniformArrayNode<"vec4">, index: Node): T {
  return array.element(index as never) as unknown as T;
}

/** An instanced (or geometry) attribute, typed */
function attr<T extends Node>(name: string, type: "vec2" | "vec3" | "vec4"): T {
  return attribute(name, type) as unknown as T;
}

/** The thinning and the shrinking with the distance to the center (grass, crops) */
function thinned(
  center: V3,
  foot: V4,
  rank: F,
  shape: { farKeep: number; inner: number; thinBand: number }
): { t: F; scale: F } {
  const t = length(foot.xy.sub(center.xy)).div(max(center.z, 1)) as F;
  const keep = mix(
    float(1),
    fixed(shape.farKeep),
    clamp(t.sub(fixed(shape.inner)).div(fixed(1 - shape.inner)), 0, 1)
  ) as F;
  const limit = keep.mul(fixed(1 + shape.thinBand)) as F;
  const scale = float(1)
    .sub(smoothstep(limit.sub(fixed(shape.thinBand)), limit, rank))
    .mul(float(1).sub(smoothstep(0.8, 1, t))) as F;
  return { t, scale };
}

/**
 * The bend (the wind and the kart's push) kept to the blade's length: its tip comes
 * down, never lies flat (grass, crops). Returns the xy offset and the height
 */
function bent(bend: V2, up: F): { xy: V2; z: F } {
  const len = length(bend) as F;
  const most = up.mul(0.9).add(0.001) as F;
  const xy = bend.mul(min(1, most.div(max(len, 0.001)))) as V2;
  const kept = min(len, most) as F;
  return { xy, z: sqrt(max(up.mul(up).sub(kept.mul(kept)), 0)) as F };
}

/** La part de la palette du style dessiné (hubLit : la même) */
function paletteAmount(): F {
  const { style, light } = hubTsl().uniforms;
  return stylePaletteAmount(style.uStyle as V4, light.uNight as F);
}

/** The light on the ground's normal (packed xy), the glow (grass, crops) */
function groundLight(
  normalXY: V2,
  world: V3,
  fn: ReturnType<typeof hubBuildFunctions>,
  shade: F
) {
  const L = hubTsl().uniforms.light;
  const sunDir = L.uSunDir as V3;
  const sunColor = L.uSunColor as V3;
  const normal = vec3(
    normalXY,
    sqrt(max(float(1).sub(dot(normalXY, normalXY)), 0))
  ) as V3;
  // (le style dessiné, comme hubLit : les ombres teintées, la lumière en paliers)
  const style = hubTsl().uniforms.style.uStyle as V4;
  // (les ombres au sol, comme hubLit : la lumière directe ôtée, un peu d'ambiante)
  const shadowLight = hubTsl().uniforms.shadow.uShadowMapLight as V4;
  const direct = float(1).sub(shade.mul(shadowLight.x)) as F;
  const sunBand = styleBands(max(dot(normal, sunDir), 0) as F, style).mul(
    direct
  ) as F;
  const light = styleAmbient(L.uAmbient as V3, style, sunBand)
    .mul(float(1).sub(shade.mul(shadowLight.y)))
    .add(styleSunColor(sunColor, style).mul(sunBand))
    .add(
      (L.uMoonColor as V3).mul(
        styleBands(max(dot(normal, L.uMoonDir as V3), 0) as F, style).mul(
          direct
        )
      )
    )
    .add(fn.hubGlowAt(world, L.uNight)) as V3;
  const view = normalize(world.sub(cameraPosition as unknown as V3)) as V3;
  // (le soleil à travers les brins : pas dans l'ombre)
  const through = pow(max(dot(view, sunDir), 0), 3)
    .mul(step(0, sunDir.z))
    .mul(direct) as F;
  return { normal, light, through, sunColor };
}

/** Au-dessus du pied d'une touffe, la lecture des ombres (px) */
const GRASS_SHADE_UP = 2;

/**
 * Les ombres au sol au pied d'une touffe (monde) ; `near` > 0 : lues seulement dans
 * cette distance de la caméra (px : le profil Tablette, si l'herbe coûtait trop)
 */
function grassShade(iPos: V4, near: number): F {
  const at = vec3(iPos.xy, iPos.z.add(GRASS_SHADE_UP)) as V3;
  if (near <= 0) {
    return hubShadowAt(at);
  }
  const shade = float(0).toVar();
  If(
    length(iPos.xy.sub((cameraPosition as unknown as V3).xy)).lessThan(near),
    () => {
      shade.assign(hubShadowAt(at));
    }
  );
  return shade as unknown as F;
}

interface Graph {
  position: V3;
  color: V3;
}

/**
 * The graph's position and color in a basic material's node slots: both computed in
 * the position's flow (the vertex stage), the color handed on by a varying assigned
 * there (a `varying(node)` built from the fragment would leave the uniforms and the
 * textures read only by its functions undeclared in the vertex shader). A graph per
 * build: its functions its own (hubBuildFunctions)
 */
function setSlots(
  material: MeshBasicMaterial,
  make: () => Graph,
  varyingName: string
) {
  const slots = material as unknown as {
    colorNode: Node | null;
    positionNode: Node | null;
    outputNode: Node | null;
  };
  slots.positionNode = Fn(() => {
    const graph = make();
    varyingProperty("vec3", varyingName).assign(graph.color as never);
    return graph.position;
  }, "vec3")() as unknown as Node;
  // (the material's color, white, times the lit color)
  // (the island's mist over it: hub-mist.tsl.ts)
  slots.colorNode = vec4(
    hubMisted(
      (materialColor as unknown as V3).mul(
        varyingProperty("vec3", varyingName) as unknown as V3
      ),
      positionWorld as unknown as V3
    ),
    1
  ) as unknown as Node;
  // (son alpha : pas de contours sur l'herbe ni les cultures, render/outline.ts ;
  // l'écran est opaque, l'alpha n'y paraît pas)
  slots.outputNode = vec4(
    (output as unknown as V4).xyz,
    OUTLINE_SKIP_ALPHA
  ) as unknown as Node;
  material.vertexColors = false;
  keyByNodes(material);
  material.needsUpdate = true;
}

// ---- hub-grass.ts ----

/** The grass's vectors per biome slot, in this order, gathered in one array */
const GRASS_FIELDS = [
  "uGrassFoot",
  "uGrassTip",
  "uGrassGround",
  "uGrassSpeck",
] as const;

function grassGraph(shader: GrassShader): Graph {
  const U = shader.uniforms;
  const fn = hubBuildFunctions();
  const L = hubTsl().uniforms.light;
  const MH = float(Number(shader.modelHeight.toFixed(1)));
  const stride = GRASS_FIELDS.length;
  const slots = U.uGrassFoot.value.length;
  const gathered = gatheredArray("uGrass", () =>
    Array.from(
      { length: slots * stride },
      (_, k) => U[GRASS_FIELDS[k % stride]].value[Math.floor(k / stride)]
    )
  );
  const field = <T extends Node>(
    name: (typeof GRASS_FIELDS)[number],
    slot: I
  ): T =>
    at<T>(gathered, slot.mul(stride).add(GRASS_FIELDS.indexOf(name)) as I);
  const center = uniform(U.uGrassCenter.value).setName(
    "uGrassCenter"
  ) as unknown as V3;

  const iPos = attr<V4>("iPos", "vec4");
  const iShape = attr<V4>("iShape", "vec4");
  const iNormal = attr<V2>("iNormal", "vec2");
  const aBlade = attr<V2>("aBlade", "vec2");
  const position = positionGeometry as unknown as V3;

  // The distance to the grass's center: thinned (by rank), shrunk at the radius
  const { t, scale } = thinned(center, iPos, iShape.y, shader);
  const b = int(iShape.w.add(0.5)) as unknown as I;
  const cover = at<V4>(L.uHubCover, b);
  // (snow on it: shorter)
  const height = iShape.x.mul(scale).mul(float(1).sub(cover.w.mul(0.5))) as F;
  // (the far clumps, fewer, a little wider)
  const wide = iShape.x
    .div(MH)
    .mul(scale)
    .mul(float(1).add(smoothstep(0.3, 1, t).mul(0.6))) as F;
  const local = vec3(
    position.xy.mul(wide),
    position.z.div(MH).mul(height)
  ) as V3;
  const c = cos(iPos.w) as F;
  const s = sin(iPos.w) as F;
  // The wind (the clump's foot for its gusts), the kart's push and trail
  const flex = aBlade.x;
  const bend = fn
    .hubWindOffset(iPos.xyz, flex, height.mul(0.8))
    .add(fn.hubTrample(iPos.xy).mul(flex.mul(flex).mul(height).mul(0.9))) as V2;
  const kept = bent(bend, local.z);
  const world = vec3(
    iPos.x.add(c.mul(local.x)).sub(s.mul(local.y)).add(kept.xy.x),
    iPos.y.add(s.mul(local.x)).add(c.mul(local.y)).add(kept.xy.y),
    iPos.z.add(kept.z)
  ) as V3;

  // The color: darker at the foot, lighter at the tip, a tint per clump and per blade
  let albedo = mix(
    field<V4>("uGrassFoot", b).xyz,
    field<V4>("uGrassTip", b).xyz,
    flex
  )
    .mul(iShape.z.mul(0.28).add(0.86))
    .mul(aBlade.y.mul(0.08).add(1)) as V3;
  // (the biome's lighter clumps: the last of the tints, their tips most)
  const speck = field<V4>("uGrassSpeck", b);
  albedo = mix(
    albedo,
    speck.xyz,
    step(float(1).sub(speck.w), iShape.z)
      .mul(step(0.001, speck.w))
      .mul(flex.mul(0.65).add(0.35))
  ) as V3;
  // (le style dessiné : la palette du biome, celle du sol dessous)
  const palette = paletteAmount();
  albedo = fn.hubPalette(albedo, b, palette);
  const wet = fn.hubWetAt(b);
  albedo = albedo.mul(float(1).sub(wet.mul(0.3))) as V3;
  // (the cover on the tips first)
  albedo = mix(
    albedo,
    cover.xyz,
    clamp(cover.w.mul(flex.mul(0.9).add(0.3)), 0, 1)
  ) as V3;
  // (far away, the ground's color: they melt into it)
  const ground = mix(
    fn
      .hubPalette(field<V4>("uGrassGround", b).xyz, b, palette)
      .mul(float(1).sub(wet.mul(0.32))),
    cover.xyz,
    cover.w.mul(0.6)
  ) as V3;
  albedo = mix(albedo, ground, smoothstep(0.5, 1, t).mul(0.55)) as V3;
  // Lit like the ground below, the sun shining through when facing it, the headlights
  // (les ombres au sol lues au pied de la touffe, juste au-dessus du sol)
  const lit = groundLight(iNormal, world, fn, grassShade(iPos, 0));
  const color = albedo
    .mul(lit.light.add(lit.sunColor.mul(lit.through.mul(flex)).mul(0.45)))
    .add(fn.hubHeadlit(albedo, world, lit.normal))
    .mul(flex.mul(0.18).add(0.82)) as V3;
  return { position: world, color };
}

/** hub-grass.ts: the grass's clumps placed, bent and lit */
export function grassMaterial(
  material: MeshBasicMaterial,
  shader: GrassShader
) {
  setSlots(material, () => grassGraph(shader), "vGrassColor");
}

// ---- hub-crops.ts ----

/** The crops' vectors per kind, in this order, gathered in one array */
const CROP_FIELDS = [
  "uCropShape",
  "uCropFoot",
  "uCropTop",
  "uCropEar",
  "uCropGround",
  "uCropHeart",
  "uCropTall",
  "uCropCob",
] as const;

function cropsGraph(shader: CropShader): Graph {
  const U = shader.uniforms;
  const fn = hubBuildFunctions();
  const L = hubTsl().uniforms.light;
  const stride = CROP_FIELDS.length;
  const kinds = U.uCropShape.value.length;
  const gathered = gatheredArray("uCrops", () =>
    Array.from(
      { length: kinds * stride },
      (_, k) =>
        (U[CROP_FIELDS[k % stride]].value as object[])[Math.floor(k / stride)]
    )
  );
  const field = <T extends Node>(
    name: (typeof CROP_FIELDS)[number],
    kind: I
  ): T => at<T>(gathered, kind.mul(stride).add(CROP_FIELDS.indexOf(name)) as I);
  const center = uniform(U.uCropCenter.value).setName(
    "uCropCenter"
  ) as unknown as V3;
  const sun = uniform(U.uCropSun.value).setName("uCropSun") as unknown as V4;
  const husk = vec3(...shader.cobHusk.map((c) => Number(c.toFixed(3)))) as V3;
  const kernel = vec3(
    ...shader.cobKernel.map((c) => Number(c.toFixed(3)))
  ) as V3;

  const iPos = attr<V4>("iPos", "vec4");
  const iShape = attr<V4>("iShape", "vec4");
  const iNormal = attr<V4>("iNormal", "vec4");
  const aFoot = attr<V4>("aFoot", "vec4");
  const aSide = attr<V3>("aSide", "vec3");
  const aPart = attr<V3>("aPart", "vec3");

  // The distance to the crops' center: thinned (by rank), shrunk at the radius
  const { t, scale } = thinned(center, iPos, iShape.y, shader);
  const k = int(iShape.w.add(0.5)) as unknown as I;
  const b = int(iNormal.z.add(0.5)) as unknown as I;
  const shape = field<V4>("uCropShape", k);
  const cover = at<V4>(L.uHubCover, b);
  const height = iShape.x.mul(scale).mul(float(1).sub(cover.w.mul(0.4))) as F;
  const tall = field<V4>("uCropTall", k);
  const cob = field<V4>("uCropCob", k);
  // (the share of the stalk's height: its stem up to the head, the head above; a
  // leaf's its own, a cob's where it grows)
  const isHead = aPart.x.greaterThan(0.5).and(aPart.x.lessThan(1.5)) as B;
  const isLeaf = aPart.x.greaterThan(1.5).and(aPart.x.lessThan(2.5)) as B;
  const isCob = aPart.x.greaterThan(2.5) as B;
  const isHusk = aPart.x.greaterThan(3.95) as B;
  const isDisc = aPart.x.greaterThan(1.1) as B;
  const head = float(1).sub(shape.z) as F;
  const stalkUp = select(
    isLeaf,
    aPart.y,
    select(
      isCob,
      fract(aPart.x),
      select(isHead, head.add(aPart.y.mul(shape.z)), aPart.y.mul(head))
    )
  ) as F;
  const width = select(
    isHead,
    shape.y.mul(select(isDisc, tall.z, float(1))),
    select(isLeaf, tall.x, shape.w.mul(float(1).sub(aPart.y.mul(0.7))))
  )
    .mul(scale)
    .mul(float(1).add(smoothstep(0.3, 1, t).mul(0.5))) as F;
  // (the heads following the sun, all the same side whatever the tuft's turn: a little
  // apart from each other; hinged at the stem's top, lowered as they bow)
  const isSun = isHead.and(tall.y.greaterThan(0.5)) as B;
  const j = iShape.z.sub(0.5).mul(0.5) as F;
  const sunFace = vec3(
    cos(j).mul(sun.x).sub(sin(j).mul(sun.y)),
    sin(j).mul(sun.x).add(cos(j).mul(sun.y)),
    sun.z
  ) as V3;
  const face = select(isSun, sunFace, vec3(1, 0, 0)) as V3;
  const across = normalize(vec3(sunFace.y.negate(), sunFace.x, 0)) as V3;
  const along = cross(sunFace, across) as V3;
  const worldOffset = select(
    isSun,
    across
      .mul(aSide.z.mul(width))
      .add(along.mul(aPart.y.mul(shape.z).mul(height))),
    vec3(0)
  ) as V3;
  const up = select(isSun, head.sub(sun.w.mul(0.08)), stalkUp) as F;
  // (a cob out of the stem, leaning out: its kernels across the lean, the husk along)
  const axis = normalize(vec3(aSide.xy.mul(0.55), 0.85)) as V3;
  const side0 = vec3(aSide.y.negate(), aSide.x, 0) as V3;
  const side = select(isHusk, normalize(cross(axis, side0)), side0) as V3;
  const offset = select(
    isCob,
    axis
      .mul(aPart.y.mul(cob.x))
      .add(side.mul(aSide.z.mul(select(isHusk, cob.z, cob.y))))
      .mul(scale),
    vec3(0)
  ) as V3;
  const cLocal = aFoot.xy
    .mul(shape.x.mul(scale))
    .add(aFoot.zw.mul(height.mul(up).mul(up)))
    .add(offset.xy)
    .add(
      select(isSun.or(isCob), vec2(0), aSide.xy.mul(aSide.z.mul(width)))
    ) as V2;
  const z = up.mul(height) as F;
  const c = cos(iPos.w) as F;
  const s = sin(iPos.w) as F;
  // The wind (the tuft's foot for its gusts), the kart pushing the stalks aside
  const bend = fn
    .hubWindOffset(iPos.xyz, up, height.mul(0.55))
    .add(fn.hubTrample(iPos.xy).mul(up.mul(up).mul(height).mul(0.6))) as V2;
  const kept = bent(bend, z);
  const world = vec3(
    iPos.x
      .add(c.mul(cLocal.x))
      .sub(s.mul(cLocal.y))
      .add(worldOffset.x)
      .add(kept.xy.x),
    iPos.y
      .add(s.mul(cLocal.x))
      .add(c.mul(cLocal.y))
      .add(worldOffset.y)
      .add(kept.xy.y),
    iPos.z.add(kept.z).add(offset.z).add(worldOffset.z)
  ) as V3;

  // The color: the stem darker at the foot, the head its own; a tint per tuft, a
  // shade per stalk (a head's disc its heart, its back green when turned away from
  // the camera; a cob's kernels yellow in its green husk)
  const foot = field<V4>("uCropFoot", k).xyz;
  let albedo = select(
    isHead,
    select(
      isDisc,
      field<V4>("uCropHeart", k).xyz,
      field<V4>("uCropEar", k).xyz.mul(aPart.y.mul(0.2).add(0.9))
    ),
    select(
      isCob,
      select(isHusk, husk, kernel).mul(aPart.y.mul(0.25).add(0.85)),
      mix(foot, field<V4>("uCropTop", k).xyz, select(isLeaf, up, aPart.y)).mul(
        select(isLeaf, float(1.08), float(1))
      )
    )
  ) as V3;
  albedo = select(
    isSun.and(
      dot((cameraPosition as unknown as V3).sub(world), face).lessThan(0)
    ),
    foot.mul(1.1),
    albedo
  ) as V3;
  albedo = albedo
    .mul(iShape.z.mul(0.24).add(0.88))
    .mul(aPart.z.mul(0.07).add(1)) as V3;
  // (le style dessiné : la palette du biome, celle du sol dessous)
  const palette = paletteAmount();
  albedo = fn.hubPalette(albedo, b, palette);
  const wet = fn.hubWetAt(b);
  albedo = albedo.mul(float(1).sub(wet.mul(0.3))) as V3;
  albedo = mix(
    albedo,
    cover.xyz,
    clamp(cover.w.mul(up.mul(0.9).add(0.2)), 0, 1)
  ) as V3;
  // (far away, the field's rows: they melt into them)
  const ground = mix(
    fn
      .hubPalette(field<V4>("uCropGround", k).xyz, b, palette)
      .mul(float(1).sub(wet.mul(0.3))),
    cover.xyz,
    cover.w.mul(0.6)
  ) as V3;
  albedo = mix(albedo, ground, smoothstep(0.55, 1, t).mul(0.5)) as V3;
  const lit = groundLight(iNormal.xy, world, fn, grassShade(iPos, 0));
  const color = albedo
    .mul(lit.light.add(lit.sunColor.mul(lit.through.mul(up)).mul(0.4)))
    .mul(up.mul(0.2).add(0.8)) as V3;
  return { position: world, color };
}

/** hub-crops.ts: the crops' tufts placed, bent and lit */
export function cropsMaterial(material: MeshBasicMaterial, shader: CropShader) {
  setSlots(material, () => cropsGraph(shader), "vCropColor");
}
