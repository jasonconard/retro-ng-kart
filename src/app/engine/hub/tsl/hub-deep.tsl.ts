import type { Material } from "three";
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  distance,
  dot,
  exp,
  faceDirection,
  float,
  length,
  max,
  min,
  mix,
  mod,
  modelWorldMatrix,
  normalize,
  positionGeometry,
  pow,
  select,
  sin,
  smoothstep,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import {
  AddEquation,
  CustomBlending,
  DoubleSide,
  OneFactor,
  ZeroFactor,
} from "three/webgpu";
import type { Node } from "three/webgpu";
import { OUTLINE_SILHOUETTE_ALPHA } from "../../render/outline";
import type { DeepUniforms } from "../deep/deep-uniforms";
import { bareMaterial, uniformOf } from "./hub-materials.tsl";

/*
 * Le grand fond (hub/deep/) : ses quatre matières, préparées au chargement de l'île.
 * - `ground` : tout ce qui est solide (le sol, les coraux, les ruines, les habitants) :
 *   la lumière du haut par paliers, perdue avec la profondeur, les caustiques, la lampe
 *   du kart, les algues balancées et écartées par lui ;
 * - `sea` : la bulle d'eau autour de la caméra, plus claire vers le haut ;
 * - `swim` : les bancs de poissons et les méduses, déplacés par le vertex shader ;
 * - `light` : la lumière ajoutée (les rayons, les bulles, les halos, le plancton).
 * Toutes finissent dans la même brume, celle de `sea` dans leur direction.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

function readers(uniforms: DeepUniforms) {
  return {
    time: uniformOf<F>("uDeepTime", uniforms.uDeepTime),
    water: uniformOf<V3>("uDeepWater", uniforms.uDeepWater),
    top: uniformOf<V3>("uDeepTop", uniforms.uDeepTop),
    low: uniformOf<V3>("uDeepLow", uniforms.uDeepLow),
    sun: uniformOf<V3>("uDeepSun", uniforms.uDeepSun),
    ambient: uniformOf<V3>("uDeepAmbient", uniforms.uDeepAmbient),
    kart: uniformOf<V4>("uDeepKart", uniforms.uDeepKart),
    look: uniformOf<V4>("uDeepLook", uniforms.uDeepLook),
  };
}
type Reads = ReturnType<typeof readers>;

/** La couleur de l'eau au loin, dans la direction d'un regard (sa montée : -1..1) */
function waterColor(u: Reads, rise: F): V3 {
  const down = mix(u.low, u.water, smoothstep(-0.75, 0.02, rise));
  return mix(down, u.top, smoothstep(0.02, 0.95, rise)) as unknown as V3;
}

/** Des lignes de lumière qui ondulent (0..1) : quatre sinus, sans texture */
function caustics(at: V2, time: F): F {
  const x = at.x as unknown as F;
  const y = at.y as unknown as F;
  const a = sin(
    x
      .mul(0.105)
      .add(time.mul(0.7))
      .add(sin(y.mul(0.071).add(time.mul(0.45))).mul(1.8))
  );
  const b = sin(
    y
      .mul(0.123)
      .sub(time.mul(0.6))
      .add(sin(x.mul(0.063).sub(time.mul(0.38))).mul(2))
  );
  return pow(float(1).sub(abs(a.add(b)).mul(0.5)), 7) as unknown as F;
}

/** La brume sur une couleur : `keep`, ce qu'une lueur garde de plus */
function fogged(u: Reads, color: V3, world: V3, keep: F): V3 {
  const eye = world.sub(cameraPosition).toVar() as unknown as V3;
  const far = length(eye).toVar() as unknown as F;
  const thick = pow(far.div(u.look.x), 1.6);
  const share = float(1)
    .sub(exp(thick.negate()))
    .mul(float(1).sub(keep.mul(0.45)));
  return mix(
    color,
    waterColor(u, eye.z.div(max(far, 0.001)) as unknown as F),
    share
  ) as unknown as V3;
}

/** La lumière du haut et la lampe du kart sur une facette */
function lit(u: Reads, albedo: V3, normal: V3, world: V3): V3 {
  const depth = max(world.z.negate(), 0);
  const day = exp(depth.div(u.look.y).negate()).toVar();
  const up = normal.z.toVar();
  // (trois paliers doux : le style dessiné du jeu)
  const bands = smoothstep(-0.35, -0.2, up)
    .mul(0.34)
    .add(smoothstep(0.18, 0.34, up).mul(0.33))
    .add(smoothstep(0.66, 0.8, up).mul(0.33));
  const light = u.ambient
    .mul(day.mul(0.55).add(0.45))
    .mul(up.mul(0.16).add(0.9))
    .add(u.sun.mul(day).mul(bands))
    .toVar();
  const lines = caustics(
    world.xy.add(normal.xy.mul(8)) as unknown as V2,
    u.time
  );
  light.addAssign(u.sun.mul(lines.mul(day).mul(max(up, 0)).mul(u.look.z)));
  // (la lampe du kart : plus il fait noir, plus elle éclaire)
  const toKart = u.kart.xyz.add(vec3(0, 0, 7)).sub(world);
  const near = clamp(float(1).sub(length(toKart).div(210)), 0, 1);
  const facing = dot(normal, normalize(toKart)).mul(0.5).add(0.5);
  light.addAssign(
    vec3(1, 0.92, 0.72).mul(near.mul(near).mul(facing).mul(u.kart.w))
  );
  return albedo.mul(light) as unknown as V3;
}

function project(world: V3): Node {
  return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world, 1)));
}

export function deepGround(uniforms: DeepUniforms): Material {
  const u = readers(uniforms);
  const packed = attribute("deepNormal", "vec4") as unknown as V4;
  const paint = attribute("deepColor", "vec4") as unknown as V4;
  const placed = (
    modelWorldMatrix.mul(vec4(positionGeometry, 1)) as unknown as V4
  ).xyz;
  const world = Fn(() => {
    const at = vec3(placed).toVar();
    const sway = packed.w;
    const wave = vec2(
      sin(u.time.mul(0.9).add(at.x.mul(0.017)).add(at.z.mul(0.027))),
      cos(u.time.mul(0.7).add(at.y.mul(0.019)).add(at.z.mul(0.023)))
    ).mul(22);
    // (écartées par le kart qui passe)
    const away = at.xy.sub(u.kart.xy);
    const d = max(length(away), 0.5);
    const push = smoothstep(34, 4, d).mul(
      smoothstep(60, 20, abs(at.z.sub(u.kart.z)))
    );
    at.addAssign(vec3(wave.add(away.div(d).mul(push).mul(30)).mul(sway), 0));
    return at;
  })();
  const vWorld = varying(world, "vDeepWorld") as unknown as V3;
  const vNormal = varying(
    (modelWorldMatrix.mul(vec4(packed.xyz, 0)) as unknown as V4).xyz,
    "vDeepNormal"
  ) as unknown as V3;
  const vPaint = varying(paint, "vDeepPaint") as unknown as V4;
  const fragment = Fn(() => {
    const normal = normalize(vNormal).mul(faceDirection).toVar();
    const glow = vPaint.w as unknown as F;
    const color = lit(
      u,
      vPaint.rgb as unknown as V3,
      normal as unknown as V3,
      vWorld
    );
    const pulse = sin(
      u.time.mul(1.3).add(vWorld.x.mul(0.05)).add(vWorld.y.mul(0.04))
    )
      .mul(0.1)
      .add(1.05);
    const shown = mix(color, vPaint.rgb.mul(pulse), glow);
    return vec4(
      min(fogged(u, shown as unknown as V3, vWorld, glow), 1),
      OUTLINE_SILHOUETTE_ALPHA
    );
  })();
  const material = bareMaterial(
    uniforms,
    project(world as unknown as V3),
    fragment,
    "hub-deep-ground"
  );
  material.side = DoubleSide;
  return material;
}

export function deepSea(uniforms: DeepUniforms): Material {
  const u = readers(uniforms);
  const world = (
    modelWorldMatrix.mul(vec4(positionGeometry, 1)) as unknown as V4
  ).xyz as unknown as V3;
  const vWorld = varying(world, "vDeepWorld") as unknown as V3;
  const fragment = Fn(() => {
    const way = normalize(vWorld.sub(cameraPosition)).toVar();
    const color = waterColor(u, way.z as unknown as F).toVar();
    // (la surface vue d'en dessous : ses lignes de lumière, plus nettes au zénith)
    const at = way.xy.div(max(way.z, 0.08)).mul(120).add(cameraPosition.xy);
    const day = exp(cameraPosition.z.div(u.look.y));
    const lines = caustics(at as unknown as V2, u.time).mul(
      smoothstep(0.3, 0.92, way.z)
    );
    color.addAssign(u.sun.mul(lines.mul(day).mul(0.55)));
    return vec4(min(color, 1), OUTLINE_SILHOUETTE_ALPHA);
  })();
  const material = bareMaterial(
    uniforms,
    project(world),
    fragment,
    "hub-deep-sea"
  );
  material.side = DoubleSide;
  material.depthWrite = false;
  material.depthTest = false;
  return material;
}

/**
 * Les nageurs : `deepHome` (le milieu de leur ronde, leur phase 0..1), `deepSwim` (le
 * rayon de la ronde, sa hauteur, leur vitesse en px/s, leur sorte : 0 un poisson, 1
 * une méduse), `deepShift` (leur place dans le banc)
 */
export function deepSwim(uniforms: DeepUniforms): Material {
  const u = readers(uniforms);
  const paint = attribute("deepColor", "vec4") as unknown as V4;
  const home = attribute("deepHome", "vec4") as unknown as V4;
  const swim = attribute("deepSwim", "vec4") as unknown as V4;
  const shift = attribute("deepShift", "vec3") as unknown as V3;
  const p = positionGeometry;
  const world = Fn(() => {
    const phase = home.w.mul(6.2832);
    const jelly = swim.w;
    const angle = phase.add(u.time.mul(swim.z).div(max(swim.x, 1))).toVar();
    const c = cos(angle).toVar();
    const s = sin(angle).toVar();
    // Le poisson : son corps ondule, il suit sa ronde (une ellipse)
    const wag = sin(u.time.mul(9).add(phase.mul(7)).add(p.x.mul(0.9))).mul(
      max(p.x.negate(), 0).mul(0.22)
    );
    const side = p.y.add(wag);
    const ahead = normalize(vec2(s.negate(), c.mul(0.72))).toVar();
    const place = vec3(
      home.x.add(c.mul(swim.x)),
      home.y.add(s.mul(swim.x).mul(0.72)),
      home.z.add(sin(angle.mul(2).add(phase)).mul(swim.y))
    ).add(shift);
    const fish = vec3(
      place.x.add(ahead.x.mul(p.x)).sub(ahead.y.mul(side)),
      place.y.add(ahead.y.mul(p.x)).add(ahead.x.mul(side)),
      place.z.add(p.z)
    );
    // La méduse : sa cloche bat, ses tentacules traînent
    const beat = sin(u.time.mul(1.7).add(phase)).toVar();
    const bell = float(1).add(
      beat.mul(0.16).mul(select(p.z.greaterThan(0), float(1), float(-0.5)))
    );
    const drift = sin(u.time.mul(0.35).add(phase).add(p.z.mul(0.06))).mul(
      max(p.z.negate(), 0).mul(0.3)
    );
    const medusa = vec3(
      home.x.add(c.mul(swim.x)).add(p.x.mul(bell)).add(drift),
      home.y.add(s.mul(swim.x)).add(p.y.mul(bell)).add(drift.mul(0.6)),
      home.z
        .add(sin(u.time.mul(0.23).add(phase)).mul(swim.y))
        .add(p.z.mul(float(1).sub(beat.mul(0.08))))
    );
    const at = (
      modelWorldMatrix.mul(vec4(mix(fish, medusa, jelly), 1)) as unknown as V4
    ).xyz.toVar();
    // (le banc s'ouvre devant le kart)
    const away = at.sub(u.kart.xyz);
    const d = max(length(away), 1);
    at.addAssign(
      away
        .div(d)
        .mul(smoothstep(52, 10, d))
        .mul(26)
    );
    return at;
  })();
  const vWorld = varying(world, "vDeepWorld") as unknown as V3;
  const vPaint = varying(paint, "vDeepPaint") as unknown as V4;
  const fragment = Fn(() => {
    const flat = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    // (tournée vers la caméra : le même sens sur WebGPU et WebGL)
    const eye = cameraPosition.sub(vWorld);
    const normal = flat.mul(
      select(dot(flat, eye).lessThan(0), float(-1), float(1))
    );
    const glow = vPaint.w as unknown as F;
    const color = lit(
      u,
      vPaint.rgb as unknown as V3,
      normal as unknown as V3,
      vWorld
    );
    const shown = mix(color, vPaint.rgb, glow);
    return vec4(
      min(fogged(u, shown as unknown as V3, vWorld, glow), 1),
      OUTLINE_SILHOUETTE_ALPHA
    );
  })();
  const material = bareMaterial(
    uniforms,
    project(world as unknown as V3),
    fragment,
    "hub-deep-swim"
  );
  material.side = DoubleSide;
  return material;
}

/**
 * La lumière ajoutée : `deepHome` (son pied, sa phase), `deepSwim` (sa taille, la
 * hauteur où elle monte, sa vitesse, sa sorte : 0 un rayon du soleil, 1 une bulle, 2 un
 * halo, 3 du plancton), `deepColor` (sa couleur, sa force) ; `position` : le coin
 * (-1..1) d'un carré tourné vers l'œil, ou le point d'un rayon
 */
export function deepLight(uniforms: DeepUniforms): Material {
  const u = readers(uniforms);
  const paint = attribute("deepColor", "vec4") as unknown as V4;
  const home = attribute("deepHome", "vec4") as unknown as V4;
  const swim = attribute("deepSwim", "vec4") as unknown as V4;
  const p = positionGeometry;
  const kind = swim.w;
  const phase = home.w.mul(6.2832);
  const centre = Fn(() => {
    const run = mod(home.w.add(u.time.mul(swim.z).div(max(swim.y, 1))), 1);
    const bubble = vec3(
      home.x.add(sin(u.time.mul(1.3).add(phase)).mul(3)),
      home.y.add(cos(u.time.mul(1.1).add(phase)).mul(3)),
      home.z.add(run.mul(swim.y))
    );
    // (le plancton : une boîte de 300 px qui suit la caméra)
    const box = 300;
    const drift = home.xyz.add(
      vec3(u.time.mul(1.4), u.time.mul(0.9), sin(u.time.mul(0.3).add(phase)))
    );
    const specks = cameraPosition
      .add(mod(drift.sub(cameraPosition), box))
      .sub(box / 2);
    const placed = select(kind.greaterThan(1.5), home.xyz, bubble);
    return select(
      kind.greaterThan(2.5),
      specks,
      (modelWorldMatrix.mul(vec4(placed, 1)) as unknown as V4).xyz
    );
  })() as unknown as V3;
  const view = cameraViewMatrix.mul(vec4(centre, 1)) as unknown as V4;
  const board = vec4(view.xy.add(p.xy.mul(swim.x)), view.z, 1);
  const beamAt = (modelWorldMatrix.mul(vec4(p, 1)) as unknown as V4).xyz;
  const beam = cameraViewMatrix.mul(vec4(beamAt, 1));
  const isBeam = kind.lessThan(0.5);
  const vertex = cameraProjectionMatrix.mul(select(isBeam, beam, board));
  const vAt = varying(
    select(isBeam, beamAt, centre),
    "vDeepAt"
  ) as unknown as V3;
  const vCorner = varying(p.xy, "vDeepCorner") as unknown as V2;
  const vPaint = varying(paint, "vDeepPaint") as unknown as V4;
  const vKind = varying(kind, "vDeepKind") as unknown as F;
  const vPhase = varying(phase, "vDeepPhase") as unknown as F;
  const fragment = Fn(() => {
    const r = length(vCorner);
    const ring = smoothstep(0.62, 0.86, r)
      .mul(smoothstep(1, 0.9, r))
      .add(smoothstep(0.34, 0.12, length(vCorner.sub(vec2(-0.35, 0.35)))));
    const halo = pow(max(float(1).sub(r), 0), 2).mul(
      sin(u.time.mul(1.6).add(vPhase)).mul(0.18).add(0.82)
    );
    const speck = smoothstep(1, 0.2, r);
    const ray = sin(u.time.mul(0.35).add(vPhase)).mul(0.35).add(0.65);
    const shape = select(
      vKind.lessThan(0.5),
      ray.mul(u.look.w),
      select(
        vKind.lessThan(1.5),
        ring,
        select(vKind.lessThan(2.5), halo, speck)
      )
    );
    const far = distance(vAt, cameraPosition).toVar();
    const clear = exp(pow(far.div(u.look.x), 1.6).negate());
    // (rien collé à la caméra)
    const near = smoothstep(6, 30, far);
    return vec4(vPaint.rgb.mul(vPaint.w).mul(shape).mul(clear).mul(near), 1);
  })();
  const material = bareMaterial(uniforms, vertex, fragment, "hub-deep-light");
  material.transparent = true;
  material.depthWrite = false;
  // (ajoutée, sans toucher l'alpha : il dit à la passe des contours où tracer)
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = OneFactor;
  material.blendDst = OneFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneFactor;
  material.side = DoubleSide;
  return material;
}
