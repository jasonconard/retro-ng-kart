import type { MeshBasicMaterial } from "three";
import {
  Discard,
  Fn,
  If,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cross,
  dFdx,
  dFdy,
  distance,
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
  mod,
  output,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  normalize,
  positionGeometry,
  positionLocal,
  positionWorld,
  reflect,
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
import type { Node, NodeBuilder, UniformArrayNode } from "three/webgpu";
import type {
  HubUniformsMaterial,
  WakeUniforms,
  WaterNodeOptions,
} from "../hub-node-materials";
import { WAKE_PIXELS } from "../hub-wake";
import { WATER_TSL } from "../hub-water";
import { hubBuildFunctions, hubTsl } from "./hub-functions.tsl";
import { SHORE_EMPTY } from "./hub-ground.tsl";
import { hubMisted } from "./hub-mist.tsl";
import { styleWaterBands } from "./hub-style.tsl";
import { bareMaterial, uniformOf } from "./hub-materials.tsl";
import {
  followTexture,
  followUniform,
  gatheredArray,
  sharedUniform,
} from "./tsl-bind";
import { keyByNodes } from "./node-key";
import { OUTLINE_WATER_ALPHA } from "../../render/outline";

/*
 * The island's water and its wake in TSL (translated line for line from the
 * old GLSL):
 *
 * - waterNodes (hub-water.ts waterMaterial): the sea's waves
 *   rolling with the wind (calmed round the kart), the bands by the shore map, the
 *   tinted lakes, the shallows and their pebbles, the foam (the shore's line, the
 *   wave line, the open water's cells, the crests), the two flat tones and the
 *   glints; the plane's hole round the waves' grid. In its basic material's node
 *   slots (colorNode, positionNode), the scene's fog three's own;
 * - wakeMaterial (hub-wake.ts): the ribbon's V, read at the center of its pixel-art
 *   cell by the derivatives;
 * The water's color under the island's mist (tsl/hub-mist.tsl.ts hubMisted).
 * Le style dessiné (étape 3d, hub-water.ts) mêlé dans le même shader par uWaveCalm.w :
 * les aplats selon la profondeur, le liseré d'écume, les vagues en traits, les reflets
 * en aplats ; à 0, l'eau d'origine.
 *
 * WGSL's uniformity: the implicit texture reads and the derivatives all at the top
 * of the fragment, before any discard (taken last), the branches as selects.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const v3 = (rgb: readonly number[]) => vec3(rgb[0], rgb[1], rgb[2]);

// ---- hub-water.ts ----

/** waterHash: a hash of a 2D point, 0..1 (pure: shared safely) */
export const waterHash = Fn(([p]: [V2]) =>
  fract(sin(dot(p, vec2(127.1, 311.7))).mul(43_758.5453))
).setLayout({
  name: "waterHash",
  type: "float",
  inputs: [{ name: "p", type: "vec2" }],
}) as unknown as (p: Node) => F;

/** waterNoise: a smooth value noise (pure: shared safely) */
export const waterNoise = Fn(([p]: [V2]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  f.assign(f.mul(f).mul(vec2(3).sub(f.mul(2))));
  return mix(
    mix(waterHash(i), waterHash(i.add(vec2(1, 0))), f.x),
    mix(waterHash(i.add(vec2(0, 1))), waterHash(i.add(vec2(1, 1))), f.x),
    f.y
  );
}).setLayout({
  name: "waterNoise",
  type: "float",
  inputs: [{ name: "p", type: "vec2" }],
}) as unknown as (p: Node) => F;

/** The water's own uniforms (WATER_UNIFORMS), as nodes */
interface WaterInputs {
  time: F;
  /** The shore map read at a world point (its red and green) */
  shore: (world: V2) => V4;
  unit: F;
  far: F;
  /** Le bleu profond loin des terres (1), ou nulle part (0) */
  deepSea: F;
  calm: V4;
  /** The tinted waters' boxes, then their colours (one uniform buffer) */
  tints: UniformArrayNode<"vec4">;
  /** The pit's box, no water over it (map px: x0, y0, x1, y1) */
  dry: V4;
}

function waterInputs(): WaterInputs {
  const U = WATER_TSL.uniforms;
  const map = followTexture("uShore", {
    get value() {
      return U.uShore.value ?? SHORE_EMPTY;
    },
  });
  const scale = sharedUniform("uShoreScale", U.uShoreScale) as V2;
  const offset = sharedUniform("uShoreOffset", U.uShoreOffset) as V2;
  return {
    time: followUniform("uWaterTime", U.uWaterTime),
    shore: (world) =>
      map(
        vec2(world.x, world.y.negate()).mul(scale).add(offset)
      ) as unknown as V4,
    unit: followUniform("uShoreUnit", U.uShoreUnit),
    far: followUniform("uWaveFar", U.uWaveFar),
    deepSea: followUniform("uDeepSea", U.uDeepSea),
    calm: sharedUniform("uWaveCalm", U.uWaveCalm) as V4,
    dry: sharedUniform("uWaterDry", U.uWaterDry) as V4,
    tints: gatheredArray("uWaterTints", () => [
      ...U.uWaterTintBox.value,
      ...U.uWaterTint.value,
    ]),
  };
}

/** How far the waves' grid sinks over a pit (px: far under its floor) */
const DRY_SINK = 5000;

/** Is the world point in the pit's box (map px: x0, y0, x1, y1; the map's y down) */
function inDryBox(dry: V4, world: V2) {
  const y = world.y.negate();
  return world.x
    .greaterThan(dry.x)
    .and(world.x.lessThan(dry.z))
    .and(y.greaterThan(dry.y))
    .and(y.lessThan(dry.w));
}

/** waterShore: the distance to the shore (px: + in the water) */
function waterShore(inputs: WaterInputs, world: V2): F {
  return inputs.shore(world).x.mul(255).sub(128).mul(inputs.unit);
}

/** waterWaves: the waves' height (-1..1), rolling with the wind */
function waterWaves(p: V2, t: F, d0: V2): F {
  const d1 = vec2(
    d0.x.mul(0.87).sub(d0.y.mul(0.5)),
    d0.x.mul(0.5).add(d0.y.mul(0.87))
  );
  const d2 = vec2(
    d0.x.mul(0.82).add(d0.y.mul(0.57)),
    d0.x.negate().mul(0.57).add(d0.y.mul(0.82))
  );
  return sin(dot(p, d0).mul(0.024).sub(t.mul(1.5)))
    .mul(0.55)
    .add(sin(dot(p, d1).mul(0.041).sub(t.mul(2.1)).add(1.3)).mul(0.3))
    .add(sin(dot(p, d2).mul(0.067).sub(t.mul(2.7)).add(4.1)).mul(0.15));
}

/**
 * VERTEX's waves (WATER_WAVES): the vertex lowered in the troughs (local units, in
 * the position's slot) and the crest passed on (vWaterCrest)
 */
function waterWaved(inputs: WaterInputs): { position: V3; crest: F } {
  const T = WATER_TSL.tones;
  const { wind } = hubTsl().uniforms;
  // (the swell's own direction, never turning: hub-water.ts SWELL_DIR)
  const swell = vec2(T.swell[0], T.swell[1]) as unknown as V2;
  const world = modelWorldMatrix.mul(vec4(positionGeometry, 1))
    .xyz as unknown as V3;
  const depth = smoothstep(10, 140, waterShore(inputs, world.xy));
  const fade = float(1).sub(
    smoothstep(
      inputs.far.mul(0.6),
      inputs.far,
      distance(world.xy, cameraPosition.xy)
    )
  );
  const calm = float(1).sub(
    inputs.calm.z.mul(
      float(1).sub(
        smoothstep(
          T.waveCalm[0],
          T.waveCalm[1],
          distance(world.xy, inputs.calm.xy)
        )
      )
    )
  );
  const amp = float(T.waveHeight)
    .mul(float(0.25).add(min(wind.uWindStrength, 1.6).mul(0.75)))
    .mul(depth)
    .mul(fade)
    .mul(calm)
    .toVar();
  const h = waterWaves(world.xy, inputs.time, swell).toVar();
  // (only under the sea's level: never through a lake or a river near sea level;
  // sunk far below over the pit dug below it, the toxic lab's: its triangles down
  // there under its floor, those across its side steep under its rim, no discard)
  const drop = h
    .sub(1)
    .mul(amp)
    .sub(select(inDryBox(inputs.dry, world.xy), float(DRY_SINK), float(0)));
  const position = positionLocal.add(
    modelWorldMatrixInverse.mul(vec4(0, 0, drop, 0)).xyz
  ) as unknown as V3;
  return { position, crest: h.mul(step(0.01, amp)) };
}

/**
 * The waves' height (-1..1) over a sheet whose points already follow them, computed on
 * the processor (a boss's own sea: its `hubSwell` attribute, boss/kraken-water.ts): the
 * same relief in flat tones and foam as the sea around it, no seam in colour between
 * the two. 0 by the shore, where the sea has none
 */
function sheetCrest(inputs: WaterInputs): F {
  const T = WATER_TSL.tones;
  const world = modelWorldMatrix.mul(vec4(positionGeometry, 1))
    .xyz as unknown as V3;
  const swell = vec2(T.swell[0], T.swell[1]) as unknown as V2;
  return waterWaves(world.xy, inputs.time, swell)
    .mul(step(10.5, waterShore(inputs, world.xy)))
    .mul(attribute("hubSwell", "float") as unknown as F) as unknown as F;
}

/** FRAGMENT: the water's color (the light applied: the basic pipeline adds none) */
function waterColor(
  inputs: WaterInputs,
  crestNode: F,
  options: WaterNodeOptions
): V4 {
  const T = WATER_TSL.tones;
  const hole = options.hole;
  const holeCenter = hole
    ? (uniformOf<V2>("uWaterHoleCenter", { value: hole.center }) as V2)
    : null;
  const holeHalf = hole ? uniformOf<F>("uWaterHoleHalf", hole.half) : null;
  return Fn((builder: NodeBuilder) => {
    // (its own functions: a layout function's uniforms declared once per backend)
    const { uniforms } = hubTsl();
    const fn = hubBuildFunctions();
    const L = uniforms.light;
    const windDir = uniforms.wind.uWindDir as V2;
    const sunDir = L.uSunDir as V3;
    const sunColor = L.uSunColor as V3;
    const night = L.uNight;
    const vertexShore =
      options.vertexShore && builder.geometry?.hasAttribute("hubShore");
    // (x : la distance à leur ligne d'eau, y : sa part, z : 1 dans un bassin de port)
    const shoreAttr = (vertexShore
      ? varying(attribute("hubShore", "vec3"), "vWaterShore")
      : vec3(0)) as unknown as V3;
    const wPort = shoreAttr.z;
    const sheet =
      !options.waves && !!builder.geometry?.hasAttribute("hubSwell");
    const rolls = options.waves || sheet;
    const crest = (rolls
      ? varying(
          (sheet ? sheetCrest(inputs) : crestNode) as never,
          "vWaterCrest"
        )
      : float(0)) as unknown as F;
    const world = positionWorld as unknown as V3;
    const wP = world.xy.toVar() as unknown as V2;
    const wT = inputs.time;
    // (rivers, lakes: the distance to their drawn waterline near it, the shore map beyond)
    const wD = mix(waterShore(inputs, wP), shoreAttr.x, shoreAttr.y).toVar();
    const wWob = waterNoise(wP.mul(0.012).add(wT.mul(0.05)))
      .sub(0.5)
      .mul(30)
      .add(
        waterNoise(wP.mul(0.05).sub(wT.mul(0.1)))
          .sub(0.5)
          .mul(8)
      )
      .toVar();
    const wAa = max(fwidth(wD), 0.5).toVar();
    // The bands: shallows by the shore, open water, the deep sea far out
    const wShallow = smoothstep(
      float(T.shallowBand).sub(wAa),
      float(T.shallowBand).add(wAa),
      wD.add(wWob)
    ).toVar();
    const wDeep = smoothstep(
      float(T.openBand).sub(wAa.mul(4)),
      float(T.openBand).add(wAa.mul(4)),
      wD.add(wWob.mul(3)).mul(inputs.deepSea)
    ).toVar();
    const wCol = mix(v3(T.shallow), v3(T.open), wShallow).toVar();
    wCol.assign(mix(wCol, v3(T.deep), wDeep));
    // (le style dessiné, étape 3d : sa part, 0 éteint ; ses aplats selon la profondeur)
    const S = T.style;
    const wStyle = inputs.calm.w.toVar() as unknown as F;
    wCol.assign(
      mix(
        wCol,
        // (un bassin de port : profond jusqu'au pied des quais, sans lagon)
        mix(
          styleWaterBands(
            wD.add(wWob.mul(2)),
            wD.add(wWob.mul(3)).mul(inputs.deepSea),
            wAa,
            S
          ),
          v3(S.deep),
          wPort
        ),
        wStyle
      )
    );
    // The swell's relief: flat tones by the waves' height, soft-edged, broken a little
    if (rolls) {
      const wNear = float(1).sub(
        smoothstep(
          T.swellFar[0],
          T.swellFar[1],
          distance(wP, cameraPosition.xy)
        )
      );
      const wH = crest.add(waterNoise(wP.mul(0.06)).sub(0.5).mul(0.16)).toVar();
      const wBand = (at: number) => smoothstep(at - 0.04, at + 0.04, wH);
      const wLow = float(1).sub(wBand(T.swellLow[0]));
      const wGain = wNear
        .mul(min(uniforms.wind.uWindStrength.mul(0.6).add(0.55), 1.2))
        // (calmed round a kart: level there, its crest passed on as 0)
        .mul(step(0.0001, abs(crest)))
        .toVar();
      wCol.mulAssign(float(1).sub(wLow.mul(T.swellLow[1]).mul(wGain)));
      wCol.assign(
        mix(
          wCol,
          v3(S.lagoon),
          wBand(T.swellHigh[0])
            .mul(T.swellHigh[1])
            .add(wBand(T.swellTop[0]).mul(T.swellTop[1]))
            .mul(wGain)
        )
      );
    }
    // (a lake of another tint: inside its box)
    const wMap = vec2(wP.x, wP.y.negate()).toVar() as unknown as V2;
    const wTintGlow = vec3(0).toVar();
    for (let k = 0; k < T.tints; k++) {
      const box = inputs.tints.element(int(k) as never) as unknown as V4;
      const tint = inputs.tints.element(
        int(T.tints + k) as never
      ) as unknown as V4;
      const wBox = smoothstep(
        vec2(0),
        vec2(T.tintEdge),
        min(wMap.sub(box.xy), box.zw.sub(wMap))
      ).toVar() as unknown as V2;
      const wTint = wBox.x.mul(wBox.y).toVar();
      wCol.assign(
        mix(wCol, tint.xyz.mul(mix(float(1), T.tintOpen, wShallow)), wTint)
      );
      wTintGlow.addAssign(tint.xyz.mul(tint.w.mul(wTint)));
    }
    // The shallows: lighter the shallower, the bed's pebbles through them, easing
    // into the deep water
    const wFordG = inputs
      .shore(wP.add(vec2(wWob, wWob.negate()).mul(0.35)))
      .y.toVar();
    // (le style : leur bord plus fondu, les marches de la carte des rivages effacées)
    const wFord = smoothstep(
      mix(float(T.fordIn[0]), float(S.fordIn), wStyle),
      T.fordIn[1],
      wFordG
    );
    const wFordCol = mix(
      v3(T.fordLimit),
      v3(T.fordEdge),
      smoothstep(T.fordTone[0], T.fordTone[1], wFordG)
    )
      .mul(
        float(1).sub(float(T.pebbles).mul(step(0.6, waterNoise(wP.mul(0.09)))))
      )
      .toVar();
    wCol.assign(mix(wCol, wFordCol, wFord));
    // The foam: a line on the shore, a wave line coming in and going back
    const wLap = float(0.5)
      .add(sin(wT.mul(1.1).add(waterNoise(wP.mul(0.004)).mul(6))).mul(0.5))
      .toVar();
    // (le style : un liseré plus large qui respire avec la vague, au bord en dentelle
    // — un bruit fin qui dérive, effacé de loin : pas de scintillement)
    const wLace = waterNoise(
      wP.mul(0.11).add(vec2(wT.mul(0.21), wT.mul(-0.17)))
    )
      .sub(0.5)
      .mul(S.foamLace * 2)
      .mul(float(1).sub(smoothstep(1, 3, wAa)))
      .mul(wStyle);
    // (les rivières et les lacs : un liseré plus fin que celui de la mer ; les
    // facettes des morceaux au niveau de la mer la longent : le sien)
    const wSea = (
      options.vertexShore
        ? options.seaLevel === undefined
          ? float(0)
          : float(1).sub(
              smoothstep(
                options.seaLevel + S.seaAbove[0],
                options.seaLevel + S.seaAbove[1],
                world.z
              )
            )
        : float(1)
    ) as F;
    const wRim = mix(
      float(3.5),
      mix(
        float(S.foamInland).add(wLap.mul(S.foamInlandBreath)),
        float(S.foamWidth).add(wLap.mul(S.foamBreath)),
        // (un quai de port : le liseré fin)
        wSea.mul(float(1).sub(wPort))
      ),
      wStyle
    ).toVar();
    const wLine = float(11).add(wLap.mul(16)).add(wRim.sub(3.5));
    const wFoam = float(1).sub(
      smoothstep(
        wRim.sub(wAa),
        wRim.add(wAa),
        wD.add(wWob.mul(mix(float(0.15), float(0.22), wStyle))).add(wLace)
      )
    );
    const wRingHalf = mix(float(1.6), float(2.1), wStyle);
    const wRing = float(1)
      .sub(
        smoothstep(
          wRingHalf.sub(wAa),
          wRingHalf.add(wAa),
          abs(wD.add(wWob.mul(0.2)).sub(wLine))
        )
      )
      .mul(
        step(
          mix(float(0.35), float(0.2), wStyle),
          waterNoise(wP.mul(0.03).add(wT.mul(0.07)))
        )
      )
      .mul(float(1).sub(wLap.mul(mix(float(0.6), float(0.35), wStyle))));
    // Foam patterns on the open water: cell edges drifting with the wind, broken
    const wQ = wP.mul(0.0085).sub(windDir.mul(wT).mul(0.05)).toVar();
    const wCell = floor(wQ).toVar();
    const wFr = fract(wQ).toVar();
    const wF1 = float(8).toVar();
    const wF2 = float(8).toVar();
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        const o = vec2(x, y);
        const h = vec2(
          waterHash(wCell.add(o)),
          waterHash(wCell.add(o).add(17.3))
        );
        const moved = float(0.5).add(
          sin(wT.mul(0.4).add(h.mul(6.2831))).mul(0.4)
        );
        const d = length(o.add(moved).sub(wFr)).toVar();
        // (if / else if: the nearest two kept)
        wF2.assign(select(d.lessThan(wF1), wF1, min(wF2, d)));
        wF1.assign(min(wF1, d));
      }
    }
    const wEdge = wF2.sub(wF1).toVar();
    const wEdgeAa = max(fwidth(wEdge), 0.01).toVar();
    const wPattern = float(1)
      .sub(
        smoothstep(float(0.035).sub(wEdgeAa), float(0.035).add(wEdgeAa), wEdge)
      )
      .mul(step(0.55, waterNoise(wP.mul(0.004).add(3))))
      .mul(0.45)
      .mul(smoothstep(30, 90, wD))
      // (le style : des traits à leur place)
      .mul(float(1).sub(wStyle));
    // Le style : les vagues en traits au large, des arcs couchés en rangées décalées
    // (une orientation fixe : le vent tourne, les traits ne pivotent pas), qui
    // naissent, glissent et s'effacent ; effacés de loin (un pixel de l'écran plus
    // large que leur épaisseur : pas de moiré), sur l'eau ouverte seulement
    const wPix = length(fwidth(wP)).toVar();
    const wAlong = wP.y.sub(wT.mul(S.strokeSpeed)).div(S.strokeCell[1]).toVar();
    const wRow = floor(wAlong);
    const wAcross = wP.x.div(S.strokeCell[0]).add(wRow.mul(0.5)).toVar();
    const wId = vec2(floor(wAcross), wRow).toVar() as unknown as V2;
    const wH1 = waterHash(wId).toVar();
    const wH2 = waterHash(wId.add(31.7)).toVar();
    const wLife = fract(wT.div(S.strokeCycle).add(wH2.mul(5.3)));
    const wGrow = sin(wLife.mul(Math.PI)).toVar();
    const wDu = fract(wAcross)
      .sub(0.5)
      .add(wH2.sub(0.5).mul(0.3))
      .mul(S.strokeCell[0])
      .toVar();
    const wDv = fract(wAlong)
      .sub(0.5)
      .add(fract(wH1.mul(13.1)).sub(0.5).mul(0.35))
      .mul(S.strokeCell[1]);
    const wStrokeAa = max(wPix, 0.35);
    const wHalfLen = wGrow.mul(S.strokeHalf);
    const wStroke = float(1)
      .sub(
        smoothstep(
          float(S.strokeThick).sub(wStrokeAa),
          float(S.strokeThick).add(wStrokeAa),
          abs(wDv.add(wDu.mul(wDu).mul(S.strokeBend)))
        )
      )
      .mul(
        float(1).sub(
          smoothstep(wHalfLen.sub(wStrokeAa.mul(2)), wHalfLen, abs(wDu))
        )
      )
      .mul(step(float(1).sub(S.strokeShare), wH1))
      .mul(float(1).sub(smoothstep(S.strokeFar[0], S.strokeFar[1], wPix)))
      .mul(smoothstep(30, 70, wD))
      .mul(float(1).sub(night.mul(S.strokeNight)))
      .mul(wStyle);
    // Foam on the waves' crests
    // (le style : plus rare, les traits à côté)
    const wGale = min(uniforms.wind.uWindStrength, 1.4).mul(T.swellFoam);
    const wCrestAt = mix(float(0.62), float(S.crest), wStyle).sub(wGale);
    const wCrest = smoothstep(
      wCrestAt,
      mix(float(0.66), float(S.crest + 0.04), wStyle).sub(wGale),
      crest.add(waterNoise(wP.mul(0.04)).sub(0.5).mul(0.3))
    ).mul(
      // (in lace, never a white sheet: thin threads, a noise's contour line, wider
      // the nearer the crest)
      float(1).sub(
        smoothstep(
          0.7,
          1,
          abs(
            waterNoise(wP.mul(0.16).add(wT.mul(0.12)))
              .add(waterNoise(wP.mul(0.45)).mul(0.25))
              .sub(0.62)
          ).div(max(crest.sub(wCrestAt), 0).mul(0.22).add(0.035))
        )
      )
    );
    const wAll = max(
      max(wFoam, wRing),
      max(wPattern.mul(float(1).sub(wDeep.mul(0.5))), max(wCrest, wStroke))
    ).toVar();
    // Two flat tones: the faces toward the sun lighter, a glint where it reflects
    const wN = normalize(cross(dFdx(world), dFdy(world))).toVar();
    wN.assign(wN.mul(sign(wN.z)));
    const wSunFlat = normalize(sunDir.xy.add(vec2(0.0001)));
    const wTone = float(0.8).add(
      smoothstep(-0.03, 0.03, dot(wN.xy, wSunFlat)).mul(0.2)
    );
    const wView = normalize(cameraPosition.sub(world));
    const wMirror = dot(reflect(sunDir.negate(), wN), wView).toVar();
    const wGlint = step(0.985, wMirror)
      .mul(step(0.6, waterNoise(wP.mul(0.08).add(wT.mul(0.6)))))
      .mul(float(1).sub(night))
      // (le style : des reflets en aplats plutôt que des paillettes)
      .mul(float(1).sub(wStyle.mul(0.7)));
    // Le style : les reflets en aplats, de larges taches plus claires du côté du
    // soleil (son lobe, découpé par un bruit lent aux bords nets)
    const wSheenAa = max(fwidth(wMirror), 0.004);
    const wSheen = smoothstep(
      float(S.sheenLobe[0]).sub(wSheenAa),
      float(S.sheenLobe[1]).add(wSheenAa),
      wMirror
    )
      .mul(
        smoothstep(
          0.47,
          0.53,
          waterNoise(wP.mul(0.018).add(vec2(wT.mul(0.05), wT.mul(0.03))))
        )
      )
      .mul(float(1).sub(night))
      .mul(wStyle.mul(S.sheenAmount))
      .toVar();
    const wLight = (L.uAmbient as V3)
      .add(sunColor.mul(max(sunDir.z, 0)).mul(wTone))
      .add((L.uMoonColor as V3).mul(max((L.uMoonDir as V3).z, 0)))
      .add(fn.hubGlowAt(world, night))
      .toVar();
    const wOut = wCol.mul(wLight).mul(1.15).toVar();
    wOut.assign(
      mix(wOut, wOut.mul(S.sheenGain).add(sunColor.mul(0.06)), wSheen)
    );
    const wFoamCol = vec3(0.95, 0.98, 1).mul(
      max(wLight, vec3(float(0.25).add(night.mul(0.15))))
    );
    wOut.assign(mix(wOut, wFoamCol, wAll));
    wOut.addAssign(sunColor.mul(wGlint).mul(0.9));
    wOut.addAssign(
      wTintGlow.mul(night.mul(T.tintGlow)).mul(float(1).sub(wAll))
    );
    // (the plane beyond: nothing in the waves' square; taken last, after the
    // derivatives: WGSL's uniformity)
    if (holeCenter && holeHalf) {
      const wHole = abs(world.xy.sub(holeCenter));
      If(max(wHole.x, wHole.y).lessThan(holeHalf), () => {
        Discard();
      });
      // (nor over the pit dug below the sea's level, the toxic lab's: the plane's
      // only, which discards already; the waves' grid sunk there, waterWaved)
      If(inDryBox(inputs.dry, world.xy), () => {
        Discard();
      });
    }
    return vec4(wOut, 1);
  }, "vec4")() as unknown as V4;
}

/**
 * The water's look on its basic material (its node slots: WebGPURenderer's
 * conversion copies them)
 */
export function waterNodes(
  material: MeshBasicMaterial,
  options: WaterNodeOptions
) {
  const inputs = waterInputs();
  const waved = options.waves ? waterWaved(inputs) : null;
  const slots = material as unknown as {
    colorNode: Node | null;
    positionNode: Node | null;
    outputNode: Node | null;
  };
  const shown = waterColor(inputs, waved?.crest ?? float(0), options);
  // (the island's mist over it: tsl/hub-mist.tsl.ts)
  slots.colorNode = vec4(
    hubMisted(shown.xyz, positionWorld as unknown as V3),
    shown.w
  ) as unknown as Node;
  slots.positionNode = waved?.position ?? null;
  // (son alpha : pas de contours sur l'eau ni devant elle, render/outline.ts ;
  // l'écran est opaque, l'alpha n'y paraît pas)
  slots.outputNode = vec4(
    (output as unknown as V4).xyz,
    OUTLINE_WATER_ALPHA
  ) as unknown as Node;
  keyByNodes(material);
  material.needsUpdate = true;
}

// ---- hub-wake.ts ----

/** The wake's bayer2 (mod floored, as GLSL's and three's tsl_mod) */
function bayer2(p: V2): F {
  return mod(p.x.mul(2).add(p.y.mul(3)), 4);
}

function bayer4(p: V2): F {
  const q = mod(p, vec2(4)).toVar() as unknown as V2;
  return bayer2(mod(q, vec2(2)) as unknown as V2)
    .mul(4)
    .add(bayer2(floor(q.div(2)) as unknown as V2))
    .add(0.5)
    .div(16);
}

/**
 * The wake's ribbon: vWake (x across, y the distance driven, z the fade, w along
 * from the kart) read at the center of its pixel-art cell (the derivatives of the
 * world position), the V's arms, the inner dashes, the stirred water and ripples
 */
export function wakeMaterial(
  uniforms: WakeUniforms
): HubUniformsMaterial<WakeUniforms> {
  const uTime = uniformOf<F>("uTime", uniforms.uTime);
  const fragment = Fn(() => {
    const vWake = varying(attribute("aWake", "vec4"), "vWake") as unknown as V4;
    const vWorld = (positionWorld as unknown as V3).xy;
    const cell = floor(vWorld.mul(WAKE_PIXELS)).toVar() as unknown as V2;
    const off = cell.add(0.5).div(WAKE_PIXELS).sub(vWorld).toVar();
    const dx = dFdx(vWorld).toVar();
    const dy = dFdy(vWorld).toVar();
    // (the derivatives out of the branch: WGSL's uniformity)
    const wx = dFdx(vWake).toVar();
    const wy = dFdy(vWake).toVar();
    const det = dx.x.mul(dy.y).sub(dy.x.mul(dx.y)).toVar();
    const a = off.x.mul(dy.y).sub(dy.x.mul(off.y)).div(det);
    const b = dx.x.mul(off.y).sub(off.x.mul(dx.y)).div(det);
    const w = select(
      abs(det).greaterThan(1e-9),
      vWake.add(wx.mul(a)).add(wy.mul(b)),
      vWake
    ).toVar() as unknown as V4;
    const across = abs(w.x).toVar();
    const fade = clamp(w.z, 0, 1).toVar();
    const wobble = sin(w.y.mul(0.9).add(uTime.mul(6)).add(sign(w.x).mul(1.7)))
      .mul(0.07)
      .toVar();
    // The arms: a white line along each edge, thicker near the kart, broken up as it fades
    const thick = mix(float(0.1), float(0.2), fade).toVar();
    const edge = float(0.84).add(wobble).toVar();
    const arm = step(abs(across.sub(edge)), thick);
    // A thinner inner line, in dashes
    const inner = step(
      abs(across.sub(float(0.6).add(wobble.mul(0.6)))),
      0.05
    ).mul(
      step(
        0.45,
        fract(w.y.mul(0.11).sub(uTime.mul(0.4)).add(sign(w.x).mul(0.3)))
      )
    );
    // Between the arms: the water stirred, lighter, crossed by ripples
    const stirred = step(across, edge.sub(thick)).toVar();
    const ripple = stirred
      .mul(step(0.82, sin(w.y.mul(0.55).sub(uTime.mul(7)).add(across.mul(4)))))
      .toVar();
    const dither = bayer4(cell);
    const lines = max(arm, inner.mul(0.8))
      .mul(step(dither, fade.mul(2.6)))
      .toVar();
    const alpha = max(
      lines.mul(0.92),
      stirred.mul(ripple.mul(0.22).add(0.2)).mul(min(1, fade.mul(1.5)))
    ).toVar();
    If(alpha.lessThan(0.01), () => {
      Discard();
    });
    const color = mix(
      vec3(0.62, 0.95, 0.95),
      vec3(0.96, 1, 1),
      max(lines, ripple)
    );
    // (the tip under the kart: faded in over its first px)
    return vec4(color, alpha.mul(smoothstep(0.5, 3, w.w)));
  })();
  const material = bareMaterial(uniforms, null, fragment, "hub-wake");
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -4;
  return material;
}
