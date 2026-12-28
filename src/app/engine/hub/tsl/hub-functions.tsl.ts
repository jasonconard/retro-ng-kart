import {
  Break,
  Fn,
  If,
  Loop,
  abs,
  clamp,
  cameraPosition,
  cos,
  cross,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  fract,
  int,
  length,
  max,
  min,
  mix,
  modelWorldMatrix,
  normalize,
  positionLocal,
  select,
  sign,
  sin,
  smoothstep,
  step,
  uint,
  unpackHalf2x16,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Node, NodeBuilder } from "three/webgpu";
import {
  CRATER_AMBIENT,
  CRATER_GLOW,
  CRATER_GLOW_NIGHT,
  CRATER_RIM,
  CRATER_UP,
  DAYLIGHT_COLOR,
  GLOW,
  HEADLIGHT_FALL,
  HEADLIGHT_REACH,
  HEADLIGHT_WASH,
  HUB_LOCAL_LIGHTS,
  LAMP,
  LOCAL_DAY,
  LOCAL_LIGHT_COLOR,
  LOCAL_LIGHT_FALL,
  SOFT_UP,
  UNDER_AMBIENT,
  UNDER_SUN,
} from "../hub-light";
import {
  SHADOW_MAP_SOFT,
  SHADOW_TOP_BIAS,
  SHADOW_TOP_MARGIN,
  SHADOW_TOP_SOFT,
} from "../hub-shadow-map";
import { TRAMPLE_INNER, TRAMPLE_MAX, TRAMPLE_OUTER } from "../hub-trample";
import {
  HubGlowNodes,
  HubShadowNodes,
  HubUniformNodes,
  hubUniforms,
} from "./hub-uniforms.tsl";
import {
  styleAmbient,
  styleBands,
  stylePalette,
  stylePaletteAmount,
  styleSunColor,
} from "./hub-style.tsl";

/*
 * The island's shared shader functions in TSL: the windows lit at night, the glow
 * map, the headlights, the local lights and the light itself (hub-light.ts), the wind
 * (hub-wind.ts), the trampled grass (hub-trample.ts), each a TSL function with its
 * layout (a real function in the generated GLSL / WGSL, its arguments typed). (They
 * were translated line for line from the old WebGL renderer's GLSL chunks, their
 * names kept.)
 *
 * The material's part (the attribute `hubBiome`, the flat varyings, the instanced
 * world position, the extension's hooks) is hub-lit.tsl.ts; the creatures' motions
 * hub-fauna.tsl.ts. The light itself is split at the albedo hook: hubGlowDecode
 * (before it), hubLit (after it).
 */

type F = Node<"float">;
type I = Node<"int">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** A float literal of a constant (as the old GLSL chunks inlined them) */
const f = (value: number) => float(value);

// ---- Pure helpers (no uniform) ----

/** hub-wind.ts hubWindHash: a hash of a 2D point, 0..1 */
export const hubWindHash = Fn(([p]: [V2]) =>
  fract(sin(dot(p, vec2(127.1, 311.7))).mul(43_758.5453))
).setLayout({
  name: "hubWindHash",
  type: "float",
  inputs: [{ name: "p", type: "vec2" }],
});

/** hub-wind.ts hubWindNoise: a smooth value noise, 0..1 */
export const hubWindNoise = Fn(([p]: [V2]) => {
  const i = floor(p).toVar();
  const t = fract(p).toVar();
  t.assign(t.mul(t).mul(vec2(3).sub(t.mul(2))));
  const a = hubWindHash(i);
  const b = hubWindHash(i.add(vec2(1, 0)));
  const c = hubWindHash(i.add(vec2(0, 1)));
  const d = hubWindHash(i.add(vec2(1, 1)));
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}).setLayout({
  name: "hubWindNoise",
  type: "float",
  inputs: [{ name: "p", type: "vec2" }],
});

/** litByHub's hubCoverHash */
export const hubCoverHash = Fn(([p]: [V2]) =>
  fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43_758.5453))
).setLayout({
  name: "hubCoverHash",
  type: "float",
  inputs: [{ name: "p", type: "vec2" }],
});

/** litByHub's hubCoverNoise: the cover's patches */
export const hubCoverNoise = Fn(([p]: [V2]) => {
  const i = floor(p).toVar();
  const t = fract(p).toVar();
  t.assign(t.mul(t).mul(vec2(3).sub(t.mul(2))));
  return mix(
    mix(hubCoverHash(i), hubCoverHash(i.add(vec2(1, 0))), t.x),
    mix(hubCoverHash(i.add(vec2(0, 1))), hubCoverHash(i.add(vec2(1, 1))), t.x),
    t.y
  );
}).setLayout({
  name: "hubCoverNoise",
  type: "float",
  inputs: [{ name: "p", type: "vec2" }],
});

/** hub-wildlife.ts hubIs: 1 when a vertex's mark (hubFauna.y) is `mark` */
export const hubIs = Fn(([value, mark]: [F, F]) =>
  f(1).sub(step(0.5, abs(value.sub(mark))))
).setLayout({
  name: "hubIs",
  type: "float",
  inputs: [
    { name: "value", type: "float" },
    { name: "mark", type: "float" },
  ],
});

/** hub-wildlife.ts hubPitch: a turn about y (the nose, x, up by `a`) */
export const hubPitch = Fn(([p, a]: [V3, F]) => {
  const c = cos(a).toVar();
  const s = sin(a).toVar();
  return vec3(p.x.mul(c).sub(p.z.mul(s)), p.y, p.x.mul(s).add(p.z.mul(c)));
}).setLayout({
  name: "hubPitch",
  type: "vec3",
  inputs: [
    { name: "p", type: "vec3" },
    { name: "a", type: "float" },
  ],
});

/** hub-wildlife.ts hubRoll: a turn about x */
export const hubRoll = Fn(([p, a]: [V3, F]) => {
  const c = cos(a).toVar();
  const s = sin(a).toVar();
  return vec3(p.x, p.y.mul(c).sub(p.z.mul(s)), p.y.mul(s).add(p.z.mul(c)));
}).setLayout({
  name: "hubRoll",
  type: "vec3",
  inputs: [
    { name: "p", type: "vec3" },
    { name: "a", type: "float" },
  ],
});

/**
 * The position from the camera (px, the world's axes), worked out per vertex: what a
 * facet's normal is derived from. The world position itself (up to 28 000 px from the
 * origin) steps by 0.002 px in 32 bits: near the camera, as much as a pixel's own
 * step, its derivatives were noise (whole facets speckled where the light bands turn)
 */
export const hubFromCamera = (): V3 =>
  varying(
    modelWorldMatrix
      .mul(vec4(positionLocal, 1))
      .xyz.sub(cameraPosition) as never,
    "vHubFromCamera"
  ) as unknown as V3;

/**
 * litByHub (fragment): a facet's normal from the screen-space derivatives of its
 * position (hubFromCamera; the low-poly look, no normals stored). Fragment stage only
 */
export const hubFacetNormal = Fn(([world]: [V3]) =>
  normalize(cross(dFdx(world), dFdy(world)))
);

/**
 * litByHub (fragment, `#include <color_fragment>`): a glowing color decoded (red over
 * 1.5: red - GLOW). Returns the albedo (rgb) and the glow (a: 0 or 1)
 */
export const hubGlowDecode = Fn(([rgb]: [V3]) => {
  const glow = step(1.5, rgb.x).toVar();
  return vec4(rgb.x.sub(glow.mul(GLOW)), rgb.y, rgb.z, glow);
}).setLayout({
  name: "hubGlowDecode",
  type: "vec4",
  inputs: [{ name: "rgb", type: "vec3" }],
});

/**
 * hub-light.ts LAMP_VERTEX (vertex): a window lit at night decoded from its vertex
 * color (red over LAMP - 0.5: `LAMP + 2 × id + red`), `foot` its prop's foot (world
 * xy: the instance's or the mesh's origin), `night` uNight. Returns the color to pass
 * on (a lit window: warm + GLOW in red; else its day color; not a window: as it was)
 */
export const hubWindowColor = Fn(([color, foot, night]: [V3, V2, F]) => {
  const out = vec3(color).toVar();
  If(color.x.greaterThan(LAMP - 0.5), () => {
    const id = floor(color.x.sub(LAMP).mul(0.5)).toVar();
    const day = vec3(color.x.sub(LAMP).sub(id.mul(2)), color.y, color.z);
    const p = fract(
      vec3(floor(foot.mul(0.25)), id.mul(7.31)).mul(0.1031)
    ).toVar();
    p.addAssign(dot(p, p.yzx.add(33.33)));
    const seed = fract(p.x.add(p.y).mul(p.z)).toVar();
    const on = step(seed, 0.66).mul(step(seed.mul(1.05).add(0.05), night));
    const warm = mix(
      vec3(1, 0.6, 0.24),
      vec3(1, 0.8, 0.46),
      fract(seed.mul(9.7))
    );
    out.assign(select(on.greaterThan(0.5), warm.add(vec3(GLOW, 0, 0)), day));
  });
  return out;
}).setLayout({
  name: "hubWindowColor",
  type: "vec3",
  inputs: [
    { name: "color", type: "vec3" },
    { name: "foot", type: "vec2" },
    { name: "night", type: "float" },
  ],
});

/** hub-light.ts hubBeam: one headlight's beam on a facet (`to`: from the lamp) */
export const hubBeam = Fn(([to, dir, normal]: [V3, V2, V3]) => {
  const d = length(to.xy).toVar();
  const along = to.xy.div(max(d, 0.5));
  const c = dot(along, dir).toVar();
  const cone = smoothstep(0.78, 0.99, c);
  // (the GLSL's `pow((d - 75.0) / 32.0, 2.0)`: a negative base within 75 px, undefined
  // by GLSL, NaN by WGSL and by a plain exp2(y log2 x). What the GLSL really draws,
  // measured (ANGLE on Metal, Apple M4, 2026-12): the constant exponent 2.0 folded
  // into x * x, exp(-x²) to the bit, the beams lit right ahead of the kart; the same
  // pow with an exponent from a uniform, or in a shader using isnan() (fast math off),
  // gives NaN. So the square written out: the GLSL's look on every GPU, any backend)
  const off = d.sub(75).div(32).toVar();
  const hot = smoothstep(0.95, 0.995, c).mul(exp(off.mul(off).negate()));
  const fall = f(1).div(d.mul(d).mul(HEADLIGHT_FALL).add(1));
  // (grazing: the facet's incidence, the light coming from a little above the lamps)
  const lamp = vec3(to.xy, to.z.sub(5)).toVar();
  const toLamp = lamp.negate().div(max(length(lamp), 1));
  const incidence = max(dot(normal, toLamp), 0).mul(0.8).add(0.2);
  return cone.mul(fall).add(hot.mul(0.35)).mul(incidence);
}).setLayout({
  name: "hubBeam",
  type: "float",
  inputs: [
    { name: "to", type: "vec3" },
    { name: "dir", type: "vec2" },
    { name: "normal", type: "vec3" },
  ],
});

/** The functions reading the island's shared uniforms (built for a set of nodes) */
export interface HubFunctions {
  /** hub-light.ts hubWetAt: a biome slot's wetness */
  hubWetAt: (b: I) => F;
  /**
   * The drawn style's palette of a biome slot on a color (hub-style.ts, before the
   * light), by `amount` (stylePaletteAmount; 0: the color as it was)
   */
  hubPalette: (color: V3, b: I, amount: F) => V3;
  /** litByHub's slot of a biome index (NO_BIOME and beyond: the last) */
  hubBiomeSlot: (biome: F) => I;
  /** hub-light.ts hubGlowAt: the glow's light at a world point (fragment) */
  hubGlowAt: (world: V3, night: F) => V3;
  /** hub-light.ts hubHeadlight: the headlights' light on a facet */
  hubHeadlight: (world: V3, normal: V3) => V3;
  /** hub-light.ts hubHeadlit: what the beams add to a surface of that color */
  hubHeadlit: (albedo: V3, world: V3, normal: V3) => V3;
  /** hub-light.ts hubUnder: 0..1 in the underground */
  hubUnder: (world: V3) => F;
  /** hub-crater.ts craterAt: 0..1 in Lava Works' crater (its light on) */
  hubCrater: (world: V3) => F;
  /** hub-light.ts hubLocalLight: the local lights' light on a facet */
  hubLocalLight: (world: V3, normal: V3) => V3;
  /**
   * litByHub's light (fragment, after its HUB_ALBEDO hook): the albedo (decoded,
   * hubGlowDecode) lit by the hour, the weather's ground of the biome, the glow, the
   * local lights and the headlights. `facet`: the facet's normal (hubFacetNormal)
   */
  hubLit: (
    albedo: V3,
    glow: F,
    world: V3,
    facet: V3,
    biome: F,
    soft: F,
    swept: F,
    detail: F,
    shade: F
  ) => V3;
  /** hub-wind.ts hubWindGust: 0..1, the gust over a point now */
  hubWindGust: (xy: V2) => F;
  /** hub-wind.ts hubWindOffset: a vertex's displacement (world xy) by the wind */
  hubWindOffset: (world: V3, flex: F, amount: F) => V2;
  /** hub-trample.ts hubTrample: the kart's push on a blade whose foot is at xy */
  hubTrample: (xy: V2) => V2;
}

/** The functions on these uniforms' nodes (their biome slots compiled in) */
export function buildHubFunctions(u: HubUniformNodes): HubFunctions {
  const L = u.light;
  const G = u.glow;
  const W = u.wind;
  const T = u.trample;
  const sunDir = L.uSunDir as V3;
  const sunColor = L.uSunColor as V3;
  const moonDir = L.uMoonDir as V3;
  const moonColor = L.uMoonColor as V3;
  // (le style dessiné, hub-style.ts : la teinte des ombres, les paliers ; éteint,
  // la lumière d'avant au bit près)
  const style = u.style.uStyle as V4;
  const night = L.uNight as F;
  const headPos = L.uHeadPos as V3;
  const headDir = L.uHeadDir as V3;
  const headSide = L.uHeadSide as V3;
  const localOn = L.uLocalOn as V4;
  const underBox = L.uUnderBox as V4;
  const underZ = L.uUnderZ as V4;
  const craterBox = L.uCraterBox as V4;
  const craterZ = L.uCraterZ as V4;
  const craterLight = L.uCraterLight as V4;
  const glowGrid = G.uGlowGrid as V3;
  const glowAtlas = G.uGlowAtlas as V4;
  const windDir = W.uWindDir as V2;
  const trampleBox = T.uTrampleBox as V4;

  // (hub-light.ts biomeValues: the wetness four slots a vector, then the palette a
  // vector per slot)
  const hubWetAt = Fn(([b]: [I]) => {
    const q = b.div(int(4)).toVar();
    // (a vector's component by a dynamic index, as the GLSL's `v[i]`)
    const packed = L.uHubBiome.element(q) as unknown as {
      element: (index: I) => F;
    };
    return packed.element(b.sub(q.mul(int(4))));
  }).setLayout({
    name: "hubWetAt",
    type: "float",
    inputs: [{ name: "b", type: "int" }],
  });

  const paletteStart = int(Math.ceil(u.slots / 4));
  const hubPalette = Fn(([color, b, amount]: [V3, I, F]) =>
    stylePalette(
      color,
      L.uHubBiome.element(paletteStart.add(b)) as unknown as V4,
      amount
    )
  ).setLayout({
    name: "hubPalette",
    type: "vec3",
    inputs: [
      { name: "color", type: "vec3" },
      { name: "b", type: "int" },
      { name: "amount", type: "float" },
    ],
  });

  const hubBiomeSlot = Fn(([biome]: [F]) =>
    int(min(biome, u.slots - 1).add(0.5))
  ).setLayout({
    name: "hubBiomeSlot",
    type: "int",
    inputs: [{ name: "biome", type: "float" }],
  });

  const hubGlowAt = Fn(([world, glowNight]: [V3, F], builder: NodeBuilder) => {
    const g = vec2(world.x, world.y.negate()).div(glowGrid.x).toVar();
    const tile = floor(g).toVar();
    if (readsWords(builder)) {
      return glowFromWords(G, g, tile).mul(glowNight.mul(0.95).add(0.2));
    }
    const slot = floor(
      G.uGlowIndex(tile.add(0.5).div(glowGrid.yz)).rg.mul(255).add(0.5)
    ).toVar();
    const inside = step(0, min(tile.x, tile.y))
      .mul(step(tile.x, glowGrid.y.sub(1)))
      .mul(step(tile.y, glowGrid.z.sub(1)));
    const px = slot
      .mul(glowAtlas.x)
      .add(glowAtlas.y)
      .add(g.sub(tile).mul(glowAtlas.x.sub(glowAtlas.y.mul(2))));
    return G.uGlowMap(px.div(glowAtlas.zw)).rgb.mul(
      inside.mul(glowNight.mul(0.95).add(0.2))
    );
  }).setLayout({
    name: "hubGlowAt",
    type: "vec3",
    inputs: [
      { name: "world", type: "vec3" },
      { name: "night", type: "float" },
    ],
  });

  const hubHeadlight = Fn(([world, normal]: [V3, V3]) => {
    const out = vec3(0).toVar();
    If(headDir.z.greaterThanEqual(0.01), () => {
      const to = world.sub(headPos).toVar();
      const ahead = dot(to.xy, headDir.xy);
      const reach = smoothstep(-0.5, 3, ahead)
        .mul(
          f(1).sub(
            smoothstep(HEADLIGHT_REACH[0], HEADLIGHT_REACH[1], length(to.xy))
          )
        )
        .mul(f(1).sub(smoothstep(30, 70, abs(to.z))))
        // (not on a ceiling: the underside of a deck, of a vault, over the lamps)
        .mul(
          f(1).sub(smoothstep(0.25, 0.6, normal.z.negate()).mul(step(0, to.z)))
        )
        .toVar();
      If(reach.greaterThan(0), () => {
        const aim = headDir.xy.mul(120).toVar();
        const side = vec3(headSide.xy, 0).toVar();
        const beams = hubBeam(
          to.sub(side),
          normalize(aim.sub(side.xy)),
          normal
        ).add(hubBeam(to.add(side), normalize(aim.add(side.xy)), normal));
        out.assign(
          vec3(1, 0.945, 0.84).mul(
            headDir.z.mul(headSide.z).mul(reach).mul(beams).mul(0.65)
          )
        );
      });
    });
    return out;
  }).setLayout({
    name: "hubHeadlight",
    type: "vec3",
    inputs: [
      { name: "world", type: "vec3" },
      { name: "normal", type: "vec3" },
    ],
  });

  const hubHeadlit = Fn(([albedo, world, normal]: [V3, V3, V3]) => {
    const out = vec3(0).toVar();
    const lamp = hubHeadlight(world, normal).toVar();
    If(lamp.x.greaterThan(0), () => {
      const high = max(albedo.x, max(albedo.y, albedo.z)).toVar();
      const low = min(albedo.x, min(albedo.y, albedo.z));
      const wash = smoothstep(
        0.12,
        0.6,
        high.sub(low).div(max(high, 0.001))
      ).mul(HEADLIGHT_WASH);
      const grey = dot(albedo, vec3(0.299, 0.587, 0.114));
      out.assign(lamp.mul(mix(albedo, vec3(grey), wash)));
    });
    return out;
  }).setLayout({
    name: "hubHeadlit",
    type: "vec3",
    inputs: [
      { name: "albedo", type: "vec3" },
      { name: "world", type: "vec3" },
      { name: "normal", type: "vec3" },
    ],
  });

  const hubUnder = Fn(([world]: [V3]) => {
    const lo = smoothstep(
      underBox.xy,
      underBox.xy.add(underZ.z),
      world.xy
    ).toVar();
    const hi = vec2(1)
      .sub(smoothstep(underBox.zw.sub(underZ.z), underBox.zw, world.xy))
      .toVar();
    return localOn.w
      .mul(lo.x)
      .mul(lo.y)
      .mul(hi.x)
      .mul(hi.y)
      .mul(step(underZ.x, world.z))
      .mul(step(world.z, underZ.y));
  }).setLayout({
    name: "hubUnder",
    type: "float",
    inputs: [{ name: "world", type: "vec3" }],
  });

  const hubCrater = Fn(([world]: [V3]) => {
    const r = length(world.xy.sub(craterBox.xy));
    return craterZ.w
      .mul(f(1).sub(smoothstep(craterBox.z, craterBox.w, r)))
      .mul(f(1).sub(smoothstep(craterZ.x, craterZ.y, world.z)));
  }).setLayout({
    name: "hubCrater",
    type: "float",
    inputs: [{ name: "world", type: "vec3" }],
  });

  const hubLocalLight = Fn(([world, normal]: [V3, V3]) => {
    const sum = float(0).toVar();
    const day = float(0).toVar();
    Loop(
      {
        start: int(0),
        end: int(HUB_LOCAL_LIGHTS),
        type: "int",
        condition: "<",
      },
      ({ i }: { i: I }) => {
        If(float(i).greaterThanEqual(localOn.x), () => {
          Break();
        });
        const lamp = (L.uLocalLights.element(i) as unknown as V4).toVar();
        const to = lamp.xyz.sub(world).toVar();
        const d = length(to).toVar();
        const k = max(f(1).sub(d.div(localOn.y)), 0).toVar();
        const incidence = max(dot(normal, to.div(max(d, 1))), 0)
          .mul(0.7)
          .add(0.3);
        const light = abs(lamp.w)
          .mul(k)
          .mul(k)
          .div(d.mul(d).mul(LOCAL_LIGHT_FALL).add(1))
          .mul(incidence)
          .toVar();
        // (a daylight: negative)
        If(lamp.w.lessThan(0), () => {
          day.addAssign(light);
        }).Else(() => {
          sum.addAssign(light);
        });
      }
    );
    return vec3(...LOCAL_LIGHT_COLOR)
      .mul(sum)
      .add(vec3(...DAYLIGHT_COLOR).mul(day))
      .mul(step(world.z, localOn.z));
  }).setLayout({
    name: "hubLocalLight",
    type: "vec3",
    inputs: [
      { name: "world", type: "vec3" },
      { name: "normal", type: "vec3" },
    ],
  });

  const hubLit = Fn(
    ([albedo, glow, world, facet, biome, soft, swept, detail, shade]: [
      V3,
      F,
      V3,
      V3,
      F,
      F,
      F,
      F,
      F,
    ]) => {
      const normal = normalize(
        mix(facet, vec3(0, 0, 1), soft.mul(SOFT_UP))
      ).toVar();
      const b = hubBiomeSlot(biome).toVar();
      const dry = f(1).sub(glow).toVar();
      // (le style dessiné : la palette du biome, pas sur ce qui luit)
      const color = hubPalette(
        albedo,
        b,
        stylePaletteAmount(style, night).mul(dry)
      )
        .mul(f(1).sub(hubWetAt(b).mul(0.32).mul(dry)))
        .toVar();
      const cover = (L.uHubCover.element(b) as unknown as V4).toVar();
      const up = smoothstep(0.3, 0.85, normal.z).toVar();
      // (in soft patches growing with the cover, the ground's texture showing through)
      const patch = hubCoverNoise(world.xy.mul(1 / 140))
        .mul(0.65)
        .add(hubCoverNoise(world.xy.mul(1 / 37).add(11)).mul(0.35))
        .toVar();
      const covered = smoothstep(
        patch.sub(0.12),
        patch.add(0.12),
        cover.w.mul(up.add(0.25))
      );
      color.assign(
        mix(
          color,
          cover.xyz.mul(detail),
          covered.mul(up).mul(dry).mul(f(1).sub(swept))
        )
      );
      // (le style dessiné : le soleil et la lune en paliers, le soleil plus chaud,
      // l'ambiante teintée du côté de l'ombre)
      // (les ombres au sol, hub-shadows.ts : la lumière directe ôtée dans la tache —
      // une face à l'ombre, sa teinte d'ombre du style comprise —, un peu d'ambiante)
      // (Lava Works' crater: its smoke, the lava's light from below, its neons)
      const crater = float(0).toVar();
      If(craterZ.w.greaterThan(0), () => {
        crater.assign(hubCrater(world));
      });
      // (the underground: out of the sun; a cave's glow map as bright by day as at
      // night, uUnderZ.w)
      const under = float(0).toVar();
      If(localOn.w.greaterThan(0), () => {
        under.assign(hubUnder(world));
      });
      // (sous le plafond d'une caverne, d'une galerie de mine ou du cratère de Lava
      // Works : pas de soleil, donc pas d'ombre du soleil — ni la directe ni l'ambiante)
      const shadowLight = u.shadow.uShadowMapLight as V4;
      const shadeOpen = shade
        .mul(f(1).sub(under))
        .mul(f(1).sub(crater))
        .toVar();
      const direct = f(1).sub(shadeOpen.mul(shadowLight.x)).toVar();
      const sunBand = styleBands(max(dot(normal, sunDir), 0) as F, style)
        .mul(direct)
        .toVar();
      const ambient = styleAmbient(L.uAmbient as V3, style, sunBand)
        .mul(f(1).sub(shadeOpen.mul(shadowLight.y)))
        .toVar();
      const sky = styleSunColor(sunColor, style)
        .mul(sunBand)
        .add(
          moonColor.mul(
            styleBands(max(dot(normal, moonDir), 0) as F, style).mul(direct)
          )
        )
        .toVar();
      const light = ambient
        .add(sky)
        .add(
          hubGlowAt(
            world,
            max(max(night, crater.mul(CRATER_GLOW_NIGHT)), under.mul(underZ.w))
          )
        )
        .toVar();
      If(crater.greaterThan(0), () => {
        // (the floor's facets looking down the most lit, the ones up the rim less)
        const below = mix(f(1), f(CRATER_UP), smoothstep(-0.2, 1, normal.z))
          .mul(
            mix(f(1), f(CRATER_RIM), smoothstep(craterZ.z, craterZ.x, world.z))
          )
          .toVar();
        light.subAssign(
          crater.mul(
            ambient
              .mul(vec3(1).sub(vec3(...CRATER_AMBIENT)))
              .add(sky.mul(f(1).sub(craterLight.w)))
          )
        );
        light.addAssign(craterLight.xyz.mul(crater.mul(below)));
      });
      // (the mine's lanterns near the kart, its underground out of the sun)
      If(localOn.w.greaterThan(0), () => {
        light.subAssign(
          under.mul(ambient.mul(1 - UNDER_AMBIENT).add(sky.mul(1 - UNDER_SUN)))
        );
        // (out of it, in the sun, the lanterns hardly show: their light by night)
        light.addAssign(
          hubLocalLight(world, normal).mul(
            mix(night.mul(1 - LOCAL_DAY).add(LOCAL_DAY), 1, under)
          )
        );
      });
      // (the kart's headlights: on the color washed out, not on the glowing parts)
      return color
        .mul(
          mix(
            light,
            vec3(night.mul(0.25).add(1).add(crater.mul(CRATER_GLOW))),
            glow
          )
        )
        .add(hubHeadlit(color, world, normal).mul(dry));
    }
  ).setLayout({
    name: "hubLit",
    type: "vec3",
    inputs: [
      { name: "albedo", type: "vec3" },
      { name: "glow", type: "float" },
      { name: "world", type: "vec3" },
      { name: "facet", type: "vec3" },
      { name: "biome", type: "float" },
      { name: "soft", type: "float" },
      { name: "swept", type: "float" },
      { name: "detail", type: "float" },
      { name: "shade", type: "float" },
    ],
  });

  const hubWindGust = Fn(([xy]: [V2]) => {
    // (the field moving downwind: along the direction, minus the distance travelled)
    const side = vec2(windDir.y.negate(), windDir.x).toVar();
    const p = vec2(dot(xy, windDir).sub(W.uWindTravel), dot(xy, side)).toVar();
    const n = hubWindNoise(p.mul(vec2(0.0045, 0.0025)))
      .mul(0.65)
      .add(hubWindNoise(p.mul(vec2(0.014, 0.009)).add(17)).mul(0.35));
    return smoothstep(0.3, 0.85, n);
  }).setLayout({
    name: "hubWindGust",
    type: "float",
    inputs: [{ name: "xy", type: "vec2" }],
  });

  const hubWindOffset = Fn(([world, flex, amount]: [V3, F, F]) => {
    const strength = W.uWindStrength;
    const gust = hubWindGust(world.xy);
    const phase = hubWindHash(floor(world.xy.mul(0.05)))
      .mul(6.2831)
      .toVar();
    const bend = strength.mul(gust.mul(0.75).add(0.45));
    const sway = sin(
      W.uWindPhase.mul(2.3).add(phase).add(dot(world.xy, windDir).mul(0.02))
    ).mul(strength.mul(0.3).add(0.12));
    const flutter = sin(W.uWindPhase.mul(7.1).add(phase.mul(3)))
      .mul(0.06)
      .mul(strength.add(0.3));
    const side = vec2(windDir.y.negate(), windDir.x);
    const k = flex.mul(flex);
    return windDir
      .mul(bend.add(sway))
      .add(side.mul(flutter))
      .mul(k)
      .mul(amount);
  }).setLayout({
    name: "hubWindOffset",
    type: "vec2",
    inputs: [
      { name: "world", type: "vec3" },
      { name: "flex", type: "float" },
      { name: "amount", type: "float" },
    ],
  });

  const hubTrample = Fn(([xy]: [V2]) => {
    const out = vec2(0).toVar();
    If(
      xy.x
        .greaterThanEqual(trampleBox.x)
        .and(xy.y.greaterThanEqual(trampleBox.y))
        .and(xy.x.lessThanEqual(trampleBox.z))
        .and(xy.y.lessThanEqual(trampleBox.w)),
      () => {
        // (the kart standing there: away from it)
        const away = xy
          .sub((T.uTrample.element(int(0)) as unknown as V4).xy)
          .toVar();
        const near = length(away).toVar();
        const push = away
          .div(max(near, 0.001))
          .mul(f(1).sub(smoothstep(TRAMPLE_INNER + 1, TRAMPLE_OUTER + 8, near)))
          .toVar();
        // (the trail: the segment pressing the hardest)
        const best = vec2(0).toVar();
        const most = float(0).toVar();
        Loop(
          {
            start: int(0),
            end: int(TRAMPLE_MAX - 1),
            type: "int",
            condition: "<",
          },
          ({ i }: { i: I }) => {
            If(float(i).add(1.5).greaterThan(T.uTrampleCount), () => {
              Break();
            });
            const a = (T.uTrample.element(i) as unknown as V4).toVar();
            const b = (T.uTrample.element(i.add(1)) as unknown as V4).toVar();
            const ab = b.xy.sub(a.xy).toVar();
            const l2 = dot(ab, ab).toVar();
            const t = select(
              l2.greaterThan(0.01),
              xy.sub(a.xy).dot(ab).div(l2).clamp(0, 1),
              f(0)
            ).toVar();
            const way = mix(a.zw, b.zw, t).toVar();
            const press = length(way).toVar();
            const off = xy.sub(a.xy.add(ab.mul(t))).toVar();
            const press2 = press
              .mul(
                f(1).sub(smoothstep(TRAMPLE_INNER, TRAMPLE_OUTER, length(off)))
              )
              .toVar();
            If(press2.greaterThan(most), () => {
              const fwd = way.div(max(press, 0.001)).toVar();
              const side = vec2(fwd.y.negate(), fwd.x).toVar();
              const across = dot(off, side).toVar();
              // (forward, and out to the side it stands on: less right under the wheels)
              best.assign(
                fwd.mul(1.1).add(
                  side
                    .mul(sign(across))
                    .mul(0.6)
                    .mul(smoothstep(0, 4, abs(across)))
                )
              );
              most.assign(press2);
            });
          }
        );
        out.assign(push.mul(0.7).add(best.mul(most)));
      }
    );
    return out;
  }).setLayout({
    name: "hubTrample",
    type: "vec2",
    inputs: [{ name: "xy", type: "vec2" }],
  });

  return {
    hubWetAt,
    hubPalette,
    hubBiomeSlot,
    hubGlowAt,
    hubHeadlight,
    hubHeadlit,
    hubUnder,
    hubCrater,
    hubLocalLight,
    hubLit,
    hubWindGust,
    hubWindOffset,
    hubTrample,
  } as unknown as HubFunctions;
}

/**
 * Les images partagées lues en tampons (hub-buffers.ts) : en WebGPU ; en WebGL 2 (pas
 * de tampon), les images
 */
const readsWords = (builder: NodeBuilder) =>
  (builder as unknown as { isAvailable(name: string): boolean }).isAvailable(
    "storageBuffer"
  );

type U = Node<"uint">;
/** `k` dans 0..`last` (flottants entiers), en indice */
const cellAt = (k: F, last: F) => clamp(k, 0, last).toUint() as unknown as U;

/** Le mélange de quatre texels (la lecture filtrée d'une image) */
const bilinear = <T extends V3 | V4>(
  read: (x: F, y: F) => T,
  from: V2,
  part: V2
): T => {
  const at = (x: number, y: number) =>
    read(from.x.add(x) as F, from.y.add(y) as F) as V4;
  return mix(
    mix(at(0, 0), at(1, 0), part.x),
    mix(at(0, 1), at(1, 1), part.x),
    part.y
  ) as unknown as T;
};

/** hubGlowAt depuis le tampon : rien lu de plus sur une case noire */
function glowFromWords(G: HubGlowNodes, g: V2, tile: V2): V3 {
  const grid = G.uGlowGrid as V3;
  const atlas = G.uGlowAtlas as V4;
  const light = vec3(0).toVar();
  const inside = min(tile.x, tile.y)
    .greaterThanEqual(0)
    .and(tile.x.lessThan(grid.y))
    .and(tile.y.lessThan(grid.z));
  If(inside, () => {
    const slot = G.uGlowWords
      .element(tile.y.mul(grid.y).add(tile.x).toUint() as unknown as Node)
      .toVar();
    If(slot.notEqual(uint(0)), () => {
      const start = grid.y.mul(grid.z).toUint().toVar();
      const px = vec2(
        slot.bitAnd(uint(0xff_ff)).toFloat(),
        slot.shiftRight(uint(16)).toFloat()
      )
        .mul(atlas.x)
        .add(atlas.y)
        .add(g.sub(tile).mul(atlas.x.sub(atlas.y.mul(2))))
        .sub(0.5)
        .toVar();
      const from = floor(px).toVar();
      const texel = (x: F, y: F) => {
        const word = G.uGlowWords
          .element(
            start
              .add(cellAt(y, atlas.w.sub(1) as F).mul(atlas.z.toUint()))
              .add(cellAt(x, atlas.z.sub(1) as F)) as unknown as Node
          )
          .toVar();
        const root = vec3(
          word.bitAnd(uint(1023)).toFloat(),
          word.shiftRight(uint(10)).bitAnd(uint(1023)).toFloat(),
          word.shiftRight(uint(20)).bitAnd(uint(1023)).toFloat()
        )
          .div(1023)
          .toVar();
        return root.mul(root) as unknown as V3;
      };
      light.assign(bilinear(texel, from as V2, px.sub(from) as V2));
    });
  });
  return light as unknown as V3;
}

const half = (word: U) => unpackHalf2x16(word) as unknown as V2;

/** Le texel filtré du masque des ombres en `uv` depuis le tampon */
function shadowFromWords(S: HubShadowNodes, uv: V2): V4 {
  const size = (S.uShadowMapLight as V4).w;
  const last = size.sub(1) as F;
  const px = uv.mul(size).sub(0.5).toVar();
  const from = floor(px).toVar();
  const texel = (x: F, y: F) => {
    const at = cellAt(y, last)
      .mul(size.toUint())
      .add(cellAt(x, last))
      .mul(uint(2))
      .toVar();
    return vec4(
      half(S.uShadowWords.element(at as unknown as Node)),
      half(S.uShadowWords.element(at.add(uint(1)) as unknown as Node))
    ) as unknown as V4;
  };
  return bilinear(texel, from as V2, px.sub(from) as V2);
}

/**
 * La force des ombres au sol en un point (monde) : le masque (hub-shadow-map.ts) lu à
 * sa place (x, y), sa tranche de hauteur (le point dedans), le fondu autour du kart ;
 * 0 coupé. `above` (un grand décor : son sommet, monde) : seulement l'ombre d'un objet
 * nettement plus haut que lui (le canal a). Lu au niveau 0 (au sommet comme au pixel, hors du flot uniforme), en ligne
 * (pas une fonction à part : la même au sommet et au pixel d'un matériau)
 */
export function hubShadowAt(world: V3, above?: F): F {
  const S = hubTsl().uniforms.shadow;
  const box = S.uShadowMapBox as V4;
  const fade = S.uShadowMapFade as V4;
  const light = S.uShadowMapLight as V4;
  // (une lecture filtrée : les tranches sont écrites sur tout le quad de chaque tache,
  // au-delà de son bord doux — le filtre ne mêle jamais une tache et le fond vide là
  // où elle se voit)
  // (lignes retournées : la ligne 0 du masque est son bord nord)
  const at = world.xy.sub(box.xy).mul(box.z);
  const uv = vec2(at.x, f(1).sub(at.y));
  const far = length(world.xy.sub(fade.xy)).toVar();
  // (coupé ou trop loin : rien de lu en tampon — `light.z` et le fondu l'effacent)
  const texel = Fn((_: unknown, builder: NodeBuilder) => {
    if (!readsWords(builder)) {
      return S.uShadowMap(uv as unknown as Node, {
        level: float(0) as unknown as Node,
      });
    }
    const read = vec4(0).toVar();
    If(light.z.greaterThan(0).and(far.lessThan(fade.w)), () => {
      read.assign(shadowFromWords(S, uv as unknown as V2));
    });
    return read;
  })().toVar() as unknown as V4;
  const z = world.z.sub(box.w).toVar();
  const lo = texel.z.negate();
  const inside = smoothstep(lo.sub(SHADOW_MAP_SOFT), lo, z).mul(
    f(1).sub(smoothstep(texel.y, texel.y.add(SHADOW_MAP_SOFT), z))
  );
  const shade = texel.x
    .mul(inside)
    .mul(f(1).sub(smoothstep(fade.z, fade.w, far)))
    .mul(light.z);
  if (!above) {
    return shade as unknown as F;
  }
  // (un grand décor : l'ombre d'un objet nettement plus haut que son sommet `above`
  // (monde) seulement — jamais la sienne : shadowAboveShare)
  const top = above.sub(box.w).add(SHADOW_TOP_BIAS + SHADOW_TOP_MARGIN);
  return shade.mul(
    smoothstep(top, top.add(SHADOW_TOP_SOFT), texel.w)
  ) as unknown as F;
}

export interface HubTsl {
  uniforms: HubUniformNodes;
  fn: HubFunctions;
}

let cached: HubTsl | null = null;

/**
 * The island's uniforms and functions for its biome slots now (built again with
 * them: another island).
 *
 * IMPORTANT: three caches a layout function's code once per backend (NodeBuilder
 * buildFunctionNode), the uniforms it reads declared by the first material built
 * with it only: the next ones' shaders don't compile (undeclared uniforms). A
 * material's shaders take their own functions, `hubBuildFunctions()` called while
 * they are built (in its Fn); these shared ones are for the tests and the pure
 * helpers above (no uniform: shared safely)
 */
export function hubTsl(): HubTsl {
  const uniforms = hubUniforms();
  if (cached?.uniforms !== uniforms) {
    cached = { uniforms, fn: buildHubFunctions(uniforms) };
  }
  return cached;
}

/**
 * The functions on the shared uniforms, fresh for one material's build (see hubTsl):
 * call it inside the material's Fn, each build its own
 */
export function hubBuildFunctions(): HubFunctions {
  return buildHubFunctions(hubTsl().uniforms);
}
