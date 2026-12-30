import type { Texture } from "three";
import {
  Fn,
  If,
  abs,
  attribute,
  clamp,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  fract,
  fwidth,
  int,
  length,
  max,
  min,
  mix,
  positionGeometry,
  select,
  sign,
  sin,
  smoothstep,
  step,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
// (three's values from three/webgpu, not "three": this chunk keeps to the node build)
import {
  DataArrayTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RedFormat,
} from "three/webgpu";
import type { Node, NodeBuilder, UniformArrayNode } from "three/webgpu";
import { HUB_DECALS, hubDecalsLayout } from "../hub-decals";
import {
  HUB_GROUND,
  HUB_MIX_BASE,
  HUB_MIX_SPAN,
  HubGroundMode,
  ICE_PLAIN,
  ICE_SWEPT,
  SAND_WIND_XY,
} from "../hub-ground";
import { hubBiomeSlots } from "../hub-light";
import {
  GRAIN_DARK,
  GRAIN_DARK_UNDER,
  GRAIN_ROCK_SCALE,
  GRAIN_ROCK_STRENGTH,
  GRAIN_SIDE,
  HUB_MATERIALS,
  MATERIAL,
} from "../hub-materials";
import { hubFacetNormal, hubFromCamera } from "./hub-functions.tsl";
import type { HubLitAlbedoIn, HubLitExtra } from "../hub-node-materials";
import { FAR_WATER } from "../hub-water";
import { NO_BIOME } from "../island";
import { GRAIN_ALONG } from "../../world/lowpoly";
import { chainHubLit, flat, hubModel } from "./hub-lit.tsl";
import { roadCut, roadLook, roadSwept } from "./hub-road.tsl";
import { styleWaterBands } from "./hub-style.tsl";
import { hubUniforms } from "./hub-uniforms.tsl";
import {
  GlslUniform,
  followTexture,
  gatheredArray,
  sharedUniform,
} from "./tsl-bind";

/*
 * The island's ground in TSL: litByHub's albedo extensions (translated line for line
 * from the old GLSL patches), the uniforms read through tsl-bind.ts:
 *
 * - groundLit (hub-ground.ts): the biome's look from the tiling noise
 *   at three scales (patches, grain, specks, ripples and dunes, the sand up close,
 *   the rock on the steep facets in strata, the canyon's bands, the cracked crusts),
 *   the joins between two biomes (`hubMix`), the painted facets and the ice
 *   (`hubPlain`), the low banks (`hubBank`); "terrain", "road", "far";
 * - decalsLit (hub-decals.ts decalPatch): the circuits', fields', paths' and streets'
 *   decals from their atlas pages, read with their own image's gradients (textureGrad),
 *   nearest or `smooth` (4 texels mixed by their alpha), `crisp`, `soft`, `swept`;
 * - farWaterLit (hub-water.ts FAR_WATER): the far island's rivers and lakes;
 * - grainLit (hub-materials.ts patchMaterialGrain): the pixel-art grain of marked
 *   faces (a texture array read by its gradients).
 *
 * WGSL's uniformity: a texture read with implicit derivatives (`texture`) and the
 * derivatives themselves only in uniform control flow, so they are all taken before
 * any `If` (`toVar`: emitted where called); the reads inside a branch go by their
 * gradients (`grad`, textureGrad).
 */

type F = Node<"float">;
type I = Node<"int">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/*
 * Le sol calmé du style dessiné (étape 3c), vers l'illustration de référence : des
 * aplats, de grandes taches douces et quelques motifs francs, pas un grain fin. Mêlé
 * au sol d'origine par `uStyle.w` × le calme du biome (uGroundQ.z, hub-ground.ts) :
 * le même shader, 0 éteint (l'ancien sol au bit près), rien à recompiler.
 */

/**
 * Les taches sèches / claires et grasses / sombres : des aplats aux bords fondus (un
 * passage progressif à hauteur de kart, plus court que le fondu d'origine, 0,30)
 */
export const CALM_DRY = [0.48, 0.66] as const;
export const CALM_LUSH = [0.51, 0.69] as const;
/** Le grain : seule l'échelle moyenne (~300 px), faible : de grandes taches douces */
export const CALM_GRAIN = 0.3;
/**
 * Les taches (fleurs, touffes, feuilles, cendres…) : de petits points discrets (~6 px,
 * l'échelle fine du bruit) groupés en massifs (~70 px, l'échelle moyenne : seulement
 * où elle passe CALM_CLUSTER), aux bords fondus (CALM_SPECK_SOFT, comme les grands
 * aplats, centrés sur leur seuil), CALM_SPECK_DENSE × la densité du biome dedans
 * (un gros tiers de moins qu'avant). Loin, les mipmaps les effacent (des aplats)
 */
export const CALM_CLUSTER = [0.54, 0.66] as const;
export const CALM_SPECK_DENSE = 0.85;
export const CALM_SPECK_SOFT = 0.1;
/** Leur couleur proche de celle du sol (celle d'origine : 0,8) */
export const CALM_SPECK = 0.36;

/** A GLSL `mat2(a, b, c, d) * p` (column-major: its columns (a, b), (c, d)) */
function rotate(m: readonly [number, number, number, number], p: V2): V2 {
  return vec2(
    p.x.mul(m[0]).add(p.y.mul(m[2])),
    p.x.mul(m[1]).add(p.y.mul(m[3]))
  ) as unknown as V2;
}

/** A uniform array's element (its typed node) */
function at<T extends Node>(array: UniformArrayNode<"vec4">, index: I): T {
  return array.element(index as never) as unknown as T;
}

/** The ground's vectors per biome slot, in this order, gathered in one array */
const GROUND_FIELDS = [
  "uGroundDry",
  "uGroundLush",
  "uGroundP",
  "uGroundSpeck",
  "uGroundRock",
  "uGroundQ",
  "uGroundBase",
] as const;
type GroundField = (typeof GROUND_FIELDS)[number];

interface GroundNodes {
  slots: number;
  noise: (uv: Node) => V4;
  /** A slot's vector of a field (`uGround`: the arrays gathered, by slot) */
  field: (name: GroundField, slot: I) => V4;
  /**
   * A slot's color (a vec3 field, read as its rgb): the gathered vec4 kept would make
   * the ground's color a vec4 (its w then counted by a dot: the cover's detail too
   * bright, the snow white-washed)
   */
  color: (name: GroundField, slot: I) => V3;
}

let ground: GroundNodes | null = null;

/**
 * The ground's uniforms as nodes (shared by its materials, as the light's), built
 * again with the biome slots (another island: setHubGroundBiomes): its seven arrays
 * by biome gathered in one (a uniform buffer each, else: 12 at most a stage)
 */
function groundNodes(): GroundNodes {
  const G = HUB_GROUND;
  if (!ground || ground.slots !== hubBiomeSlots()) {
    const slots = hubBiomeSlots();
    const stride = GROUND_FIELDS.length;
    const gathered = gatheredArray("uGround", () =>
      Array.from({ length: slots * stride }, (_, k) => {
        const values = G[GROUND_FIELDS[k % stride]].value as object[];
        return values[Math.floor(k / stride)];
      })
    );
    const noise = followTexture("uHubGroundNoise", G.uHubGroundNoise);
    ground = {
      slots,
      noise: (uv) => noise(uv) as unknown as V4,
      field: (name: GroundField, slot: I) =>
        at<V4>(
          gathered,
          slot.mul(stride).add(GROUND_FIELDS.indexOf(name)) as unknown as I
        ),
      color: (name: GroundField, slot: I) =>
        at<V4>(
          gathered,
          slot.mul(stride).add(GROUND_FIELDS.indexOf(name)) as unknown as I
        ).xyz as unknown as V3,
    };
  }
  return ground;
}

/** A geometry attribute passed on (smooth, or flat), 0 without it (as WebGL) */
function passed(name: string, as: string, isFlat = false): F {
  const value = Fn(
    (builder: NodeBuilder) =>
      builder.geometry?.hasAttribute(name)
        ? (attribute(name, "float") as unknown as Node)
        : float(0),
    "float"
  )() as unknown as Node;
  return isFlat
    ? flat<F>(value, as)
    : (varying(value as never, as) as unknown as F);
}

/** litByHub's extension for a ground material: its look, then the decals */
export function groundLit(mode: HubGroundMode): HubLitExtra {
  if (mode === "road") {
    // (les pixels hors de son bord, jetés après toute lecture d'image : roadLook)
    let gone: F | null = null;
    return chainHubLit(
      {
        albedo: (input) =>
          groundAlbedo(mode, input, (cut) => {
            gone = cut;
          }),
      },
      decalsLit(),
      {
        light: ({ color }) => {
          if (gone) {
            roadCut(gone);
          }
          return color;
        },
      }
    );
  }
  return chainHubLit(
    { albedo: (input) => groundAlbedo(mode, input) },
    decalsLit()
  );
}

/** Les taches des pentes nues : l'herbe rase, les pierres d'un éboulis, la neige */
const SLOPE_GRASS = [0.45, 0.5, 0.25] as const;
const SLOPE_SCREE = [0.52, 0.5, 0.48] as const;
const SLOPE_SNOW = [0.8, 0.85, 0.93] as const;

/**
 * Les pentes nues autour des sommets (hub-ground.ts `slopes`, rangé sous 0 dans
 * uGroundQ.w), par taches larges aux bords cassés, tirées des bruits déjà lus :
 * l'herbe rase sur ce qui est plat, des coulées d'éboulis gris et leurs pierres sur
 * ce qui penche, des névés au-dessus de ~260 px
 */
function bareSlopes(
  col: V3,
  world: V3,
  normal: V3,
  [large, mid, fine, small]: [V4, V4, V4, V4],
  lane: F
): V3 {
  const amount = clamp(lane.negate(), 0, 1);
  const steep = float(1).sub(abs(normal.z));
  const ragged = fine.w.sub(0.5).mul(0.24).add(small.y.sub(0.5).mul(0.1));
  const patch = (value: F, from: number, soft = 0.015) =>
    smoothstep(from, from + soft, value.add(ragged)) as unknown as F;
  // (la pente déplace le seuil au lieu de couper : pas de bord droit de facette)
  const grass = patch(
    mid.w.mul(0.7).add(large.y.mul(0.3)).sub(steep.mul(0.7)) as unknown as F,
    0.55,
    0.03
  );
  const scree = patch(
    mid.y
      .mul(0.6)
      .add(large.z.mul(0.4))
      .add(min(steep, 0.12).mul(0.5)) as unknown as F,
    0.59
  );
  const snow = patch(
    mid.x.mul(0.65).add(large.w.mul(0.35)) as unknown as F,
    0.69
  ).mul(smoothstep(230, 300, world.z.add(mid.z.mul(60))));
  // (les pierres de l'éboulis : par plaques un peu plus claires ou plus sombres)
  const stones = smoothstep(0.55, 0.6, small.z)
    .mul(0.08)
    .sub(smoothstep(0.57, 0.62, small.x).mul(0.09))
    .add(1);
  const grown = mix(col, vec3(...SLOPE_GRASS), grass.mul(0.5));
  const fallen = mix(grown, vec3(...SLOPE_SCREE).mul(stones), scree.mul(0.7));
  // (le névé : troué de pierres, des creux bleutés tassés par le vent)
  const holes = smoothstep(0.6, 0.62, fine.z.mul(0.65).add(mid.y.mul(0.35)));
  const packed = float(1).sub(
    smoothstep(0.5, 0.53, fine.x.mul(0.6).add(mid.w.mul(0.4))).mul(0.12)
  );
  const frozen = vec3(...SLOPE_SNOW).mul(
    vec3(packed.mul(packed), packed, packed.add(1).mul(0.5))
  );
  return mix(
    col,
    mix(fallen, frozen, snow.mul(float(1).sub(holes))),
    amount
  ) as unknown as V3;
}

/** The ground's look (hub-ground.ts albedo(mode), joinGlsl) */
function groundAlbedo(
  mode: HubGroundMode,
  input: HubLitAlbedoIn,
  cut?: (gone: F) => void
) {
  const { albedo, glow, world, biome } = input;
  const g = groundNodes();
  const slots = g.slots;
  // (hubBiomeSlotGlsl, hubHasBiomeGlsl)
  const slot = (b: F) => int(min(b, slots - 1).add(0.5)) as unknown as I;
  const hasBiome = (b: F) => step(b, slots - 1.5) as unknown as F;
  const gP = world.xy.toVar() as unknown as V2;
  const gM = g
    .noise(
      rotate([0.28, -0.96, 0.96, 0.28], gP)
        .mul(1 / 2300)
        .add(vec2(0.37, 0.71))
    )
    .toVar() as unknown as V4;
  const gOn = float(1).sub(glow).mul(hasBiome(biome)).toVar() as unknown as F;
  const uStyle = hubUniforms().style.uStyle as unknown as V4;
  if (mode === "road") {
    const plain = albedo.mul(
      float(1).add(gOn.mul(gM.x.sub(0.5).mul(0.1).add(gM.z.sub(0.5).mul(0.1))))
    ) as unknown as V3;
    // (le revêtement des routes de l'île : hub-road.tsl.ts)
    const fine = g
      .noise(rotate([0.6, -0.8, 0.8, 0.6], gP).mul(1 / 190))
      .toVar() as unknown as V4;
    const small = g.noise(gP.mul(1 / 83)).toVar() as unknown as V4;
    const road = roadLook(
      plain,
      albedo,
      g.color("uGroundBase", slot(biome)),
      world,
      fine,
      gM,
      small,
      hubUniforms().light.uNight
    );
    cut?.(road.gone);
    return { albedo: road.color, swept: roadSwept() };
  }
  const far = mode === "far";
  const terrain = mode === "terrain";
  const gL = g
    .noise(rotate([0.8, 0.6, -0.6, 0.8], gP).mul(1 / 10_500))
    .toVar() as unknown as V4;
  const gF = (far
    ? vec4(0.5)
    : g
        .noise(
          rotate([-0.5, 0.866, -0.866, -0.5], gP)
            .mul(1 / 1370)
            .add(vec2(0.13, 0.52))
        )
        .toVar()) as unknown as V4;
  // (the facet's normal from the derivatives: before any branch)
  const gN = hubFacetNormal(hubFromCamera()).toVar() as unknown as V3;
  const gFoot = (far ? float(0) : length(fwidth(gP)).toVar()) as unknown as F;
  const gG = (far
    ? vec4(0.5)
    : g
        .noise(
          rotate([0.6, -0.8, 0.8, 0.6], gP)
            .mul(1 / 190)
            .add(vec2(0.61, 0.27))
        )
        .toVar()) as unknown as V4;
  const gBase = vec3(albedo).toVar() as unknown as V3;
  const biomeAt = float(biome).toVar() as unknown as F;
  const vHubPlain = terrain ? passed("hubPlain", "vHubPlain", true) : float(0);
  const vHubBank = terrain ? passed("hubBank", "vHubBank") : float(0);
  if (terrain) {
    // A join between two biomes (joinGlsl): past a threshold broken by the noise,
    // the fragment is of the second biome (its base color, look and weather)
    const vHubMix = passed("hubMix", "vHubMix");
    const gMixB = floor(vHubMix).toVar() as unknown as F;
    const gMixT = vHubMix
      .sub(gMixB)
      .sub(Number(HUB_MIX_BASE.toFixed(2)))
      .mul(Number((1 / HUB_MIX_SPAN).toFixed(4)))
      .toVar() as unknown as F;
    If(gMixT.greaterThan(0.08).and(gOn.greaterThan(0.5)), () => {
      const gEdge = gMixT.add(
        sign(gMixB.sub(biome)).mul(
          gM.y
            .sub(0.5)
            .mul(0.36)
            .add(gM.z.sub(0.5).mul(0.26))
            // (calmé : sans la petite échelle, un bord moins haché)
            .add(
              gF.z
                .sub(0.5)
                .mul(0.2)
                .mul(
                  float(1).sub(uStyle.w.mul(g.field("uGroundQ", slot(biome)).z))
                )
            )
        )
      );
      If(gEdge.greaterThan(0.5), () => {
        const own = g.color("uGroundBase", slot(biome));
        const other = g.color("uGroundBase", slot(gMixB));
        gBase.mulAssign(other.div(max(own, vec3(0.01))));
        biomeAt.assign(gMixB);
      });
    });
  }
  const gB = slot(biomeAt).toVar() as unknown as I;
  const gPar = g.field("uGroundP", gB).toVar() as unknown as V4;
  const gQ = g.field("uGroundQ", gB).toVar() as unknown as V4;
  // (le sol calmé du style dessiné : 0 éteint)
  const gCalm = uStyle.w.mul(gQ.z).toVar() as unknown as F;
  // Dry / light and lush / dark patches (large, broken by the mid scale); calmed:
  // flatter patches, their edges blended, the same coverage
  const gDryV = gL.x.mul(0.65).add(gM.x.mul(0.35)).toVar() as unknown as F;
  const gLushV = gL.w.mul(0.6).add(gL.y.mul(0.4)).toVar() as unknown as F;
  const gDry = mix(
    smoothstep(0.42, 0.72, gDryV),
    smoothstep(CALM_DRY[0], CALM_DRY[1], gDryV),
    gCalm
  );
  const gLush = mix(
    smoothstep(0.45, 0.75, gLushV),
    smoothstep(CALM_LUSH[0], CALM_LUSH[1], gLushV),
    gCalm
  );
  const gCol = gBase
    .mul(mix(vec3(1), g.color("uGroundDry", gB), gDry.mul(gPar.x)))
    .toVar() as unknown as V3;
  gCol.mulAssign(mix(vec3(1), g.color("uGroundLush", gB), gLush.mul(gPar.x)));
  // The grain (mid and fine brightness)
  // (calmed: the mid scale alone, faint)
  const gGrain = mix(
    gM.x
      .sub(0.5)
      .mul(0.5)
      .add(gM.z.sub(0.5).mul(0.6))
      .add(gF.y.sub(0.5).mul(0.6)),
    gM.x.sub(0.5).mul(CALM_GRAIN),
    gCalm
  );
  gCol.mulAssign(float(1).add(gGrain.sub(0.12).mul(gPar.y).mul(1.6)));
  if (!far) {
    // Specks (fade out far away: the mipmaps bring the noise to 0.5); calmed:
    // grouped in clumps (flower beds, leaf litter), faint, their edges blended
    const gDense = float(1)
      .sub(gPar.w.mul(CALM_SPECK_DENSE))
      .toVar() as unknown as F;
    const gSpeck = mix(
      smoothstep(float(1).sub(gPar.w), float(1).sub(gPar.w).add(0.05), gF.z),
      smoothstep(
        gDense.sub(CALM_SPECK_SOFT / 2),
        gDense.add(CALM_SPECK_SOFT / 2),
        gG.y
      ).mul(smoothstep(CALM_CLUSTER[0], CALM_CLUSTER[1], gM.y)),
      gCalm
    ).mul(step(0.001, gPar.w));
    gCol.assign(
      mix(
        gCol,
        g.color("uGroundSpeck", gB),
        gSpeck.mul(mix(float(0.8), CALM_SPECK, gCalm))
      )
    );
    // Ripples and dunes on the sands (faded when the pixel is wider than them)
    const gRip = sin(
      dot(gP, vec2(0.085, 0.055)).add(gM.x.mul(9)).add(gL.y.mul(14))
    ).mul(float(1).sub(smoothstep(8, 24, gFoot)));
    const gDune = sin(dot(gP, vec2(0.021, 0.013)).add(gL.x.mul(10))).mul(
      float(1).sub(smoothstep(30, 90, gFoot))
    );
    gCol.mulAssign(
      float(1).sub(
        gPar.z.mul(
          gRip
            .mul(0.5)
            .add(0.5)
            .mul(0.09)
            .mul(gL.w.add(0.5))
            .add(gDune.mul(0.5).add(0.5).mul(0.07))
        )
      )
    );
    // The sand up close: wind ripples (a gentle side, a sharp crest), a grain of
    // light and dark specks, the dunes' slip faces in shade
    const wind = vec2(SAND_WIND_XY[0], SAND_WIND_XY[1]);
    const gSand = min(gPar.z, 1);
    const gRp = dot(gP, wind)
      .mul(1 / 11)
      .add(gM.y.mul(7))
      .add(gF.x.mul(2.5))
      .add(gG.x.mul(0.6));
    const gSaw = fract(gRp).toVar();
    const gCrest = smoothstep(0, 0.75, gSaw).mul(
      float(1).sub(smoothstep(0.75, 1, gSaw))
    );
    const gClose = float(1).sub(smoothstep(2, 5.5, gFoot));
    const gSpecks = gG.w.sub(0.5).mul(0.7).add(gG.y.sub(0.5).mul(0.5));
    const gLee = smoothstep(0.08, 0.3, dot(gN.xy, wind)).toVar();
    gCol.mulAssign(
      float(1).sub(
        gSand.mul(
          float(1)
            .sub(gCrest)
            .mul(0.2)
            .mul(gClose)
            .mul(gL.z.mul(0.4).add(0.6))
            .add(
              max(0, gSpecks.negate())
                .mul(0.35)
                .mul(float(1).sub(smoothstep(4, 10, gFoot)))
                // (calmed: no grain of specks, the ripples alone)
                .mul(float(1).sub(gCalm))
            )
            .add(gLee.mul(0.07))
        )
      )
    );
    gCol.assign(
      mix(gCol, gCol.mul(vec3(1, 0.93, 0.85)), gSand.mul(gLee).mul(0.6))
    );
  }
  // Rock on the steep facets, in strata
  const gRockAmt = smoothstep(
    0.25,
    0.42,
    float(1).sub(abs(gN.z)).add(gM.x.sub(0.5).mul(0.2))
  ).toVar() as unknown as F;
  if (terrain) {
    // A low bank by a river or lake: natural ground (no rock), damp
    gRockAmt.mulAssign(float(1).sub(vHubBank));
    gCol.mulAssign(float(1).sub(vHubBank.mul(0.1)));
  }
  const gRk = g.field("uGroundRock", gB).toVar() as unknown as V4;
  const gStrata = sin(world.z.mul(0.09).add(gL.y.mul(8)).add(gM.x.mul(3)));
  const gStrataFine = sin(world.z.mul(0.43).add(gM.y.mul(5)).add(gF.x.mul(2)));
  // (calmed: the thick strata alone, no fine grain, the same brightness)
  const gRock = gRk.xyz
    .mul(
      float(1)
        .add(gStrata.mul(gRk.w))
        .add(gStrataFine.mul(gRk.w).mul(0.5).mul(float(1).sub(gCalm)))
    )
    .mul(
      mix(
        gM.z.mul(0.2).add(0.84).add(gF.y.mul(0.16)),
        gM.z.mul(0.12).add(0.96),
        gCalm
      )
    );
  gCol.assign(mix(gCol, gRock, gRockAmt));
  // The red canyon's layers: thin bands by height, crisp, evened out where a pixel
  // spans a band (no shimmer far away)
  const gZb = world.z
    .mul(1 / 10)
    .add(gL.y.mul(1.2))
    .add(gM.x.mul(0.4))
    .toVar() as unknown as F;
  const gZw = fwidth(gZb).toVar() as unknown as F;
  const gLayer = smoothstep(-0.3, 0.3, sin(gZb.mul(6.2832)))
    .sub(0.5)
    .mul(float(1).sub(smoothstep(0.25, 0.6, gZw)));
  const gBand = vec3(1)
    .add(gLayer.mul(vec3(0.14, 0.17, 0.19)))
    .add(vec3(0.05, 0.04, 0.03).mul(sin(gZb.mul(1.9).add(1.3))));
  gCol.mulAssign(
    mix(
      vec3(1),
      gBand,
      select(gQ.y.lessThan(0), gQ.y.negate().mul(gRockAmt), gQ.y)
    )
  );
  gCol.assign(bareSlopes(gCol, world, gN, [gL, gM, gF, gG], gQ.w));
  if (!far) {
    // A cracked crust: polygons (a hex tiling warped by the noise) parted by
    // raised cracks, each a shade of its own. Up close only
    If(gQ.x.greaterThan(0), () => {
      const gH = gP
        .mul(1 / 28)
        .add(vec2(gM.y, gF.w).sub(0.5).mul(0.8))
        .add(vec2(gG.x, gG.w).sub(0.5).mul(0.12))
        .toVar() as unknown as V2;
      const gHs = vec2(1, 1.732_050_8);
      const gHc = floor(vec4(gH, gH.sub(vec2(0.5, 1))).div(vec4(gHs, gHs)))
        .add(0.5)
        .toVar() as unknown as V4;
      const gHd = vec4(
        gH.sub(gHc.xy.mul(gHs)),
        gH.sub(gHc.zw.add(0.5).mul(gHs))
      ).toVar() as unknown as V4;
      const gNear = dot(gHd.xy, gHd.xy).lessThan(dot(gHd.zw, gHd.zw)).toVar();
      const gHq = abs(select(gNear, gHd.xy, gHd.zw)).toVar() as unknown as V2;
      const gEdge = float(0.5)
        .sub(max(dot(gHq, gHs.mul(0.5)), gHq.x))
        .toVar() as unknown as F;
      const gAa = max(gFoot.mul(1 / 28), 0.004);
      const gNearK = gQ.x
        .mul(float(1).sub(smoothstep(3, 8, gFoot)))
        .toVar() as unknown as F;
      const gCrack = float(1)
        .sub(smoothstep(0.012, gAa.mul(1.5).add(0.012), gEdge))
        .mul(gNearK)
        .toVar() as unknown as F;
      const gRim = float(1)
        .sub(smoothstep(0.04, gAa.add(0.09), gEdge))
        .mul(gNearK)
        .sub(gCrack);
      const gId = select(gNear, gHc.xy, gHc.zw.add(0.5));
      const gTone = fract(sin(dot(gId, vec2(12.99, 78.23))).mul(43_758.55)).sub(
        0.5
      );
      gCol.mulAssign(
        float(1).add(gTone.mul(0.06).mul(gNearK)).add(gRim.mul(0.05))
      );
      gCol.assign(
        mix(gCol, gCol.mul(vec3(0.84, 0.86, 0.9).sub(gQ.w.mul(0.5))), gCrack)
      );
    });
  }
  let swept: F | undefined;
  if (terrain) {
    // Painted roads, bridges, ice: only a slight wear; the ice mostly swept of the
    // weather's snow
    gCol.assign(
      mix(
        gCol,
        gBase.mul(
          float(1).add(gM.x.sub(0.5).mul(0.1)).add(gM.z.sub(0.5).mul(0.1))
        ),
        min(vHubPlain, 1)
      )
    );
    swept = max(
      input.swept,
      step(ICE_PLAIN - 0.5, vHubPlain).mul(Number(ICE_SWEPT.toFixed(2)))
    ) as unknown as F;
  }
  // (the texture kept under the weather's snow, sand, ash)
  const luma = vec3(0.3, 0.5, 0.2);
  const gLum = dot(gBase, luma);
  const detail = mix(
    float(1),
    clamp(dot(gCol, luma).div(max(gLum, 0.001)), 0.6, 1.3),
    gOn
  ) as unknown as F;
  return {
    albedo: mix(gBase, gCol, gOn) as unknown as V3,
    biome: terrain ? biomeAt : undefined,
    swept,
    detail,
  };
}

/**
 * A placeholder for a texture not loaded yet, sampled as the loaded one will be: its
 * filters are compiled in on WebGPU (both nearest: a textureLoad, no mipmaps, no
 * gradients), so they must match it, the shader built once
 */
function placeholder<T extends Texture>(
  texture: T,
  minFilter: Texture["minFilter"],
  magFilter: Texture["magFilter"]
): T {
  texture.minFilter = minFilter;
  texture.magFilter = magFilter;
  texture.generateMipmaps = minFilter === LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The decals' pages until loaded (pixel art: nearest up close, mipmapped afar), one
 * each: three merges the reads of one texture into one binding, so the pages built
 * on one placeholder would all read the first one once loaded
 */
const PAGE_EMPTY: Texture[] = [];

function pageEmpty(p: number): Texture {
  PAGE_EMPTY[p] ??= placeholder(
    new DataTexture(new Uint8Array(4), 1, 1),
    LinearMipmapLinearFilter,
    NearestFilter
  );
  return PAGE_EMPTY[p];
}

/** An atlas page's texture, followed (replaced once loaded) */
function pageSource(p: number): GlslUniform<Texture> {
  return {
    get value() {
      const page = HUB_DECALS.uDecalPages.value[p];
      return page.minFilter === NearestFilter ? pageEmpty(p) : page;
    },
  };
}

/** The decals over the ground's albedo (hub-decals.ts decalPatch, decalBlock) */
export function decalsLit(): HubLitExtra {
  return {
    albedo: (input) => {
      const layout = hubDecalsLayout();
      if (!layout.count) {
        return {};
      }
      const { world, glow } = input;
      const D = HUB_DECALS;
      // (their rectangles, cells and pages' sizes in one array: a uniform buffer)
      const count = layout.count;
      const gathered = gatheredArray("uDecals", () => [
        ...D.uDecalRects.value.slice(0, count),
        ...D.uDecalCells.value.slice(0, count),
        ...D.uDecalPageSizes.value.slice(0, layout.pageCount),
      ]);
      const vector = <T extends Node>(index: number) =>
        at<T>(gathered, int(index) as unknown as I);
      const pages = Array.from({ length: layout.pageCount }, (_, p) =>
        followTexture(`uDecalPage${p}`, pageSource(p))
      );
      // (the map's px per screen px, out of the decals' tests: a derivative within
      // a branch is undefined)
      const dWx = vec2(dFdx(world.x), dFdx(world.y).negate()).toVar();
      const dWy = vec2(dFdy(world.x), dFdy(world.y).negate()).toVar();
      const albedo = vec3(input.albedo).toVar() as unknown as V3;
      const detail = float(input.detail).toVar() as unknown as F;
      const soft = float(input.soft).toVar() as unknown as F;
      const swept = float(input.swept).toVar() as unknown as F;
      for (let k = 0; k < layout.count; k++) {
        const p = layout.pages[k];
        const dR = vector<V4>(k).toVar() as unknown as V4;
        const dUv = vec2(world.x, world.y.negate())
          .sub(dR.xy)
          .div(dR.z)
          .toVar() as unknown as V2;
        If(
          dUv.x
            .greaterThanEqual(0)
            .and(dUv.y.greaterThanEqual(0))
            .and(dUv.x.lessThanEqual(1))
            .and(dUv.y.lessThanEqual(1)),
          () => {
            const dCell = vector<V4>(count + k).toVar() as unknown as V4;
            const dPage = vector<V4>(2 * count + p).xy.toVar() as unknown as V2;
            // (its own image's gradients: texels per map px, as its image alone)
            const dScale = dCell.zw.div(dR.z.mul(dPage));
            const dGx = dWx.mul(dScale).toVar() as unknown as V2;
            const dGy = dWy.mul(dScale).toVar() as unknown as V2;
            // (its reads kept inside its rectangle)
            const dTex = max(
              length(dGx.mul(dPage)),
              length(dGy.mul(dPage))
            ).toVar() as unknown as F;
            const dIn = vec2(
              min(max(dTex, 0.5), min(dCell.z, dCell.w).mul(0.5))
            ).toVar() as unknown as V2;
            const dPx = clamp(
              dUv.mul(dCell.zw),
              dIn,
              dCell.zw.sub(dIn)
            ).toVar() as unknown as V2;
            const read = (texel: V2) =>
              pages[p](dCell.xy.add(texel).div(dPage), {
                grad: [dGx, dGy],
              }) as unknown as V4;
            let dC: V4;
            if (layout.smooth[k]) {
              const dQ = dPx.sub(0.5).toVar() as unknown as V2;
              const dF = fract(dQ).toVar() as unknown as V2;
              if (layout.crisp[k]) {
                // (the mix kept to the texels' edges up close)
                dF.assign(
                  clamp(
                    dF
                      .sub(0.5)
                      .div(clamp(dTex.mul(2), 0.25, 1))
                      .add(0.5),
                    0,
                    1
                  )
                );
              }
              const dB = floor(dQ).add(0.5).toVar() as unknown as V2;
              const sum = vec4(0).toVar() as unknown as V4;
              for (const [i, j] of [
                [0, 0],
                [1, 0],
                [0, 1],
                [1, 1],
              ]) {
                const dO = vec2(i, j);
                const dAt = clamp(dB.add(dO), dIn, dCell.zw.sub(dIn));
                const dS = read(dAt as unknown as V2).toVar() as unknown as V4;
                const dW2 = mix(float(1).sub(dF), dF, dO) as unknown as V2;
                sum.addAssign(
                  vec4(dS.xyz.mul(dS.w), dS.w).mul(dW2.x).mul(dW2.y)
                );
              }
              dC = vec4(sum.xyz.div(max(sum.w, 1e-4)), sum.w) as unknown as V4;
            } else {
              dC = read(dPx).toVar() as unknown as V4;
            }
            const dEdge = min(dUv, float(1).sub(dUv)).mul(dR.z);
            // (not on the glowing lava: the island draws it)
            const dK2 = smoothstep(0, dR.w, min(dEdge.x, dEdge.y))
              .mul(dC.w)
              .mul(float(1).sub(glow))
              .toVar() as unknown as F;
            albedo.assign(mix(albedo, dC.xyz, dK2));
            detail.assign(mix(detail, 1, dK2));
            if (layout.soft[k]) {
              soft.assign(max(soft, dK2));
            }
            if (layout.swept[k]) {
              swept.assign(max(swept, dK2));
            }
          }
        );
      }
      return { albedo, detail, soft, swept };
    },
  };
}

/** The shore map until loaded (hub-water.ts: linear) */
export const SHORE_EMPTY = placeholder(
  new DataTexture(new Uint8Array(4), 1, 1),
  LinearFilter,
  LinearFilter
);

/** The grain's motifs until loaded (hub-materials.ts: nearest, mipmapped) */
const MOTIFS_EMPTY = (() => {
  const texture = new DataArrayTexture(new Uint8Array([128]), 1, 1, 1);
  texture.format = RedFormat;
  texture.unpackAlignment = 1;
  return placeholder(texture, LinearMipmapLinearFilter, NearestFilter);
})();

/**
 * litByHub's extension for the far island: its rivers' and lakes' facets (no biome,
 * no glow) in the water's tones (hub-water.ts FAR_WATER's hubFarWater), before the
 * ground's look. The shore map read out of the branch (WGSL's uniformity)
 */
export function farWaterLit(): HubLitExtra {
  return {
    albedo: ({ albedo, glow, world, biome }) => {
      const U = FAR_WATER.uniforms;
      const T = FAR_WATER.tones;
      const shore = followTexture("uShore", {
        get value() {
          return U.uShore.value ?? SHORE_EMPTY;
        },
      });
      const scale = sharedUniform("uShoreScale", U.uShoreScale) as V2;
      const offset = sharedUniform("uShoreOffset", U.uShoreOffset) as V2;
      const unit = sharedUniform(
        "uShoreUnit",
        U.uShoreUnit as unknown as GlslUniform<object>
      ) as unknown as F;
      // (the tinted waters' boxes, then their colors: one uniform buffer)
      const tinted = gatheredArray("uWaterTints", () => [
        ...U.uWaterTintBox.value,
        ...U.uWaterTint.value,
      ]);
      const fMap = vec2(world.x, world.y.negate()).toVar() as unknown as V2;
      const fShore = (
        shore(fMap.mul(scale).add(offset)) as unknown as V4
      ).toVar() as unknown as V4;
      const fD = fShore.x.mul(255).sub(128).mul(unit).toVar() as unknown as F;
      const fShallow = smoothstep(
        T.shallowBand - 10,
        T.shallowBand + 10,
        fD
      ).toVar() as unknown as F;
      const v3 = (rgb: readonly number[]) => vec3(rgb[0], rgb[1], rgb[2]);
      const fCol = mix(
        v3(T.shallow),
        v3(T.open),
        fShallow
      ).toVar() as unknown as V3;
      fCol.assign(
        mix(fCol, v3(T.deep), smoothstep(T.openBand - 40, T.openBand + 40, fD))
      );
      // (le style dessiné, étape 3d : les aplats de l'eau près, par la part de style de
      // l'eau, uWaveCalm.w ; 0 éteint)
      const fStyle = (sharedUniform("uWaveCalm", U.uWaveCalm) as unknown as V4)
        .w;
      fCol.assign(
        mix(fCol, styleWaterBands(fD, fD, float(0), T.style), fStyle)
      );
      for (let k = 0; k < T.tints; k++) {
        const box = at<V4>(tinted, int(k) as unknown as I);
        const tint = at<V4>(tinted, int(T.tints + k) as unknown as I);
        const fBox = smoothstep(
          vec2(0),
          vec2(T.tintEdge),
          min(fMap.sub(box.xy), box.zw.sub(fMap))
        ).toVar() as unknown as V2;
        fCol.assign(
          mix(
            fCol,
            tint.xyz.mul(mix(float(1), T.tintOpen, fShallow)),
            fBox.x.mul(fBox.y)
          )
        );
      }
      const fFord = mix(
        v3(T.fordLimit),
        v3(T.fordEdge),
        smoothstep(T.fordTone[0], T.fordTone[1], fShore.y)
      );
      fCol.assign(
        mix(
          fCol,
          fFord.mul(T.pebbles),
          smoothstep(T.fordIn[0], T.fordIn[1], fShore.y)
        )
      );
      const water = biome.greaterThan(NO_BIOME - 0.5).and(glow.lessThan(0.5));
      return {
        albedo: select(water, fCol.mul(T.gain), albedo) as unknown as V3,
      };
    },
  };
}

/**
 * litByHub's extension for the grain of marked faces (hub-materials.ts
 * patchMaterialGrain): the face's place at rest in its model (world px: the
 * instance's scale), its material flat; projected along the facet's main axis, read
 * by its gradients from the texture array
 */
export function grainLit(): HubLitExtra {
  return {
    albedo: ({ albedo, glow }) => {
      const motifs = followTexture("uHubMaterials", {
        get value() {
          const loaded = HUB_MATERIALS.uHubMaterials.value;
          return loaded.minFilter === NearestFilter ? MOTIFS_EMPTY : loaded;
        },
      });
      const uGrain = sharedUniform("uHubGrain", HUB_MATERIALS.uHubGrain) as V2;
      const model = hubModel() as unknown as {
        element(index: Node): V4;
      };
      const vHubGrain = varying(
        positionGeometry.mul(
          length(model.element(int(0) as never).xyz)
        ) as never,
        "vHubGrain"
      ) as unknown as V3;
      const vHubMaterial = passed("hubMaterial", "vHubMaterial", true);
      // (the derivatives out of the branch)
      const dx = dFdx(vHubGrain).toVar() as unknown as V3;
      const dy = dFdy(vHubGrain).toVar() as unknown as V3;
      const out = vec3(albedo).toVar() as unknown as V3;
      If(
        vHubMaterial
          .greaterThan(0.5)
          .and(glow.lessThan(0.5))
          .and(uGrain.y.greaterThan(0)),
        () => {
          // (its layer; its motif turned a quarter, along the face's length)
          const along = step(
            GRAIN_ALONG - 0.5,
            vHubMaterial
          ).toVar() as unknown as F;
          const layer = vHubMaterial
            .sub(along.mul(GRAIN_ALONG))
            .sub(1)
            .toVar() as unknown as F;
          // (projected along the facet's main axis: its normal in the model)
          const n = abs(cross(dx, dy)).toVar() as unknown as V3;
          const uvAt = vHubGrain.xz.toVar() as unknown as V2;
          const du = dx.xz.toVar() as unknown as V2;
          const dv = dy.xz.toVar() as unknown as V2;
          If(n.z.greaterThanEqual(max(n.x, n.y)), () => {
            uvAt.assign(vHubGrain.xy);
            du.assign(dx.xy);
            dv.assign(dy.xy);
          }).ElseIf(n.x.greaterThanEqual(n.y), () => {
            uvAt.assign(vHubGrain.yz);
            du.assign(dx.yz);
            dv.assign(dy.yz);
          });
          If(along.greaterThan(0.5), () => {
            uvAt.assign(uvAt.yx);
            du.assign(du.yx);
            dv.assign(dv.yx);
          });
          // (the rock's strata wider and softer)
          const rock = step(MATERIAL.rock - 1.5, layer).toVar() as unknown as F;
          const scale = uGrain.x.mul(
            mix(float(1), Number((1 / GRAIN_ROCK_SCALE).toFixed(3)), rock)
          );
          uvAt.mulAssign(scale);
          du.mulAssign(scale);
          dv.mulAssign(scale);
          // (the texels a screen pixel spans: faded out as they crowd)
          const foot = max(length(du), length(dv)).mul(GRAIN_SIDE);
          const k = uGrain.y
            .mul(float(1).sub(smoothstep(0.8, 2.5, foot)))
            .mul(mix(float(1), Number(GRAIN_ROCK_STRENGTH.toFixed(2)), rock))
            .toVar() as unknown as F;
          If(k.greaterThan(0), () => {
            const sample = motifs(uvAt, {
              layer: int(layer.add(0.5)) as unknown as Node,
              grad: [du, dv],
            }) as unknown as V4;
            const f = sample.x.mul(2).toVar() as unknown as F;
            // (on the darkest colors, its swing added too: their relief kept)
            const dark = float(1).sub(
              smoothstep(
                0,
                Number(GRAIN_DARK_UNDER.toFixed(3)),
                dot(out, vec3(0.2126, 0.7152, 0.0722))
              )
            );
            out.assign(
              max(
                out.mul(mix(float(1), f, k)).add(
                  f
                    .sub(1)
                    .mul(k)
                    .mul(dark)
                    .mul(Number(GRAIN_DARK.toFixed(3)))
                ),
                0
              )
            );
          });
        }
      );
      return { albedo: out };
    },
  };
}
