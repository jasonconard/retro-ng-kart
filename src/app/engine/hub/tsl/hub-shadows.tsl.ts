import {
  Fn,
  If,
  Discard,
  abs,
  attribute,
  cameraPosition,
  dot,
  float,
  length,
  max,
  mix,
  positionGeometry,
  smoothstep,
  sqrt,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import {
  AddEquation,
  CustomBlending,
  DoubleSide,
  DstColorFactor,
  OneFactor,
  ZeroFactor,
} from "three/webgpu";
import type { Node } from "three/webgpu";
import type { HubUniformsMaterial } from "../hub-node-materials";
import type { ShadowUniforms } from "../hub-shadows";
import { bareMaterial, uniformOf } from "./hub-materials.tsl";

/*
 * Les ombres au sol des décors (hub-shadows.ts) : un quad par ombre, posé sur le plan
 * du sol sous elle, allongé à l'opposé de l'astre selon la hauteur de la masse de
 * l'objet (uShadowSun.z : 0 au niveau « contact »), une tache douce, ronde ou en
 * rectangle arrondi, effacée sur la fin de la portée. Tout ce qui change (le niveau,
 * l'heure, le style) est un uniforme : un seul pipeline, jamais recompilé.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** px : la tache tirée vers la caméra (au-dessus du sol, des routes, sans les décoller) */
export const SHADOW_PULL = 6;
/** Le centre plein de la tache (sa part du rayon), puis le fondu jusqu'au bord */
export const SHADOW_CORE = 0.45;
/** Les coins d'un bâtiment : l'arrondi (part de la demi-largeur) */
export const SHADOW_ROUND = 0.4;

export function shadowsMaterial(
  uniforms: ShadowUniforms
): HubUniformsMaterial<ShadowUniforms> {
  const uSun = uniformOf<V4>("uShadowSun", uniforms.uShadowSun);
  const uColor = uniformOf<V3>("uShadowColor", uniforms.uShadowColor);
  const uFade = uniformOf<V4>("uShadowFade", uniforms.uShadowFade);
  const foot = attribute("shadowFoot", "vec4") as unknown as V4;
  const axes = attribute("shadowAxes", "vec4") as unknown as V4;
  const shape = attribute("shadowShape", "vec4") as unknown as V4;
  const quad = (positionGeometry as unknown as V3).xy;

  const vertex = Fn(() => {
    const a = axes.xy;
    const b = axes.zw;
    const d = uSun.xy;
    // (le quad sur le pied : ses axes, monde)
    const q = a.mul(quad.x).add(b.mul(quad.y)).toVar();
    // (le long de l'ombre : la tache de -r à +r devient de mb·s - r à mt·s + r)
    const da = dot(a, d);
    const db = dot(b, d);
    const r = max(sqrt(da.mul(da).add(db.mul(db))), 0.001);
    const along = dot(q, d);
    const t = along.div(r);
    const s = uSun.z;
    const mid = shape.x.add(shape.y).mul(s).mul(0.5);
    const half = r.add(shape.y.sub(shape.x).mul(s).mul(0.5));
    const moved = q.add(d.mul(mid.add(t.mul(half)).sub(along))).toVar();
    const z = foot.z.add(dot(shape.zw, moved));
    const world = vec3(foot.xy.add(moved), z).toVar();
    // (tirée vers la caméra : au-dessus du sol et des routes)
    const toEye = (cameraPosition as unknown as V3).sub(world);
    return world.add(
      toEye.mul(float(SHADOW_PULL).div(max(length(toEye), SHADOW_PULL * 2)))
    );
  })();

  const fragment = Fn(() => {
    const vQuad = varying(quad, "vShadowQuad") as unknown as V2;
    const vCorner = varying(foot.w, "vShadowCorner") as unknown as F;
    // (effacées sur la fin de la portée : la distance au kart de leur pied)
    const far = length(foot.xy.sub(uFade.xy));
    const vFade = varying(
      float(1).sub(smoothstep(uFade.z, uFade.w, far)),
      "vShadowFade"
    ) as unknown as F;
    const p = abs(vQuad);
    // (un bâtiment : un rectangle aux coins arrondis ; le reste : une ellipse)
    const box = length(max(p.sub(1 - SHADOW_ROUND), vec2(0))).div(SHADOW_ROUND);
    const radius = mix(length(p), box, vCorner);
    const alpha = float(1)
      .sub(smoothstep(SHADOW_CORE, 1, radius))
      .mul(uSun.w)
      .mul(vFade)
      .toVar();

    If(alpha.lessThan(0.004), () => {
      Discard();
    });
    // (multipliée : le sol assombri vers la teinte d'ombre, sa couleur gardée)
    return vec4(mix(vec3(1), uColor, alpha), 1);
  })();

  const material = bareMaterial(uniforms, null, fragment, "hub-shadows");
  // (le quad posé en place : la scène et la caméra de three, le maillage sans matrice)
  (material as unknown as { positionNode: unknown }).positionNode = vertex;
  material.transparent = true;
  material.depthWrite = false;
  // (le sol fois la teinte : une ombre, pas un voile noir ; son alpha gardé)
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = DstColorFactor;
  material.blendDst = ZeroFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneFactor;
  // (vue d'en dessous aussi : le miroir des découvertes, une pente raide)
  material.side = DoubleSide;
  return material;
}
