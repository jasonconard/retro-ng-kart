import {
  Fn,
  abs,
  attribute,
  dot,
  float,
  length,
  max,
  min,
  mix,
  positionGeometry,
  select,
  smoothstep,
  sqrt,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import {
  CustomBlending,
  DoubleSide,
  MaxEquation,
  OneFactor,
} from "three/webgpu";
import type { Node } from "three/webgpu";
import type { HubUniformsMaterial } from "../hub-node-materials";
import { SHADOW_TOP_BIAS, SHADOW_TOP_FALL } from "../hub-shadow-map";
import {
  SHADOW_CORE,
  SHADOW_QUAD_MARGIN,
  SHADOW_ROUND,
  type ShadowUniforms,
} from "../hub-shadows";
import { bareMaterial, uniformOf } from "./hub-materials.tsl";

/*
 * Le masque des ombres au sol (hub-shadows.ts, hub-shadow-map.ts), vu de dessus : un
 * quad par ombre, allongé à l'opposé de l'astre selon la hauteur de la masse de
 * l'objet (uShadowSun.z : 0 au niveau « contact »), une tache douce, ronde ou en
 * rectangle arrondi. Chaque texel : la force (r), le haut de la tranche ombrée (g) et
 * son bas en négatif (b), par rapport à la hauteur de référence (uShadowRef.x), le
 * sommet de l'objet abaissé vers le bord de sa tache (a : shadowTopCode) ;
 * mélangés par MAX (la tache la plus forte, l'union des tranches). Tout ce qui change
 * (le niveau, l'heure) est un uniforme : un seul pipeline, pour la cible du masque.
 * La même forme que shadowShape / shadowSlice (hub-shadows.ts, testées).
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

export function shadowsMaterial(
  uniforms: ShadowUniforms
): HubUniformsMaterial<ShadowUniforms> {
  const uSun = uniformOf<V4>("uShadowSun", uniforms.uShadowSun);
  const uRef = uniformOf<V4>("uShadowRef", uniforms.uShadowRef);
  const foot = attribute("shadowFoot", "vec4") as unknown as V4;
  const axes = attribute("shadowAxes", "vec4") as unknown as V4;
  const shape = attribute("shadowShape", "vec4") as unknown as V4;
  // (le quad agrandi de SHADOW_QUAD_MARGIN px de chaque côté, la tache à sa taille :
  // la lecture filtrée des matériaux ne mêle jamais le fond — sa tranche vide — et le
  // bord d'une petite tache (un lampadaire, une jardinière : deux ou trois texels de
  // large), qui sinon se coupait en escalier le long des texels)
  const corner = (positionGeometry as unknown as V3).xy;
  const quad = corner.mul(
    vec2(
      float(1).add(float(SHADOW_QUAD_MARGIN).div(max(length(axes.xy), 0.001))),
      float(1).add(float(SHADOW_QUAD_MARGIN).div(max(length(axes.zw), 0.001)))
    )
  ) as unknown as V2;

  /** Le quad étiré (relatif au centre de la tache, monde) */
  const stretched = Fn(() => {
    const a = axes.xy;
    const b = axes.zw;
    const d = uSun.xy;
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
    return q.add(d.mul(mid.add(t.mul(half)).sub(along)));
  })() as unknown as V2;

  const vertex = Fn(() => {
    // (posé à plat : la caméra du masque le voit de dessus)
    return vec3(foot.xy.add(stretched), 0);
  })();

  const fragment = Fn(() => {
    const vQuad = varying(quad, "vShadowQuad") as unknown as V2;
    const vCorner = varying(foot.w, "vShadowCorner") as unknown as F;
    const vMoved = varying(stretched, "vShadowMoved") as unknown as V2;
    const vFoot = varying(foot.z.sub(uRef.x), "vShadowFoot") as unknown as F;
    const vTop = varying(shape.y, "vShadowTop") as unknown as F;
    const p = abs(vQuad);
    // (un bâtiment : un rectangle aux coins arrondis ; le reste : une ellipse)
    const box = length(max(p.sub(1 - SHADOW_ROUND), vec2(0))).div(SHADOW_ROUND);
    const radius = mix(length(p), box, vCorner);
    const cover = float(1)
      .sub(smoothstep(SHADOW_CORE, 1, radius))
      .toVar();
    const alpha = cover.mul(uSun.w);
    // (pas de rejet au bord : la tranche écrite sur tout le quad, même où la tache
    // est nulle — la lecture filtrée des matériaux n'y voit jamais le fond)
    // (la tranche ombrée : jusqu'au sommet, moins ce que le rayon descend en
    // s'éloignant, plus la pente permise ; sous le pied, la pente qui descend)
    const r = length(vMoved);
    const along = max(dot(vMoved, uSun.xy), 0);
    const drop = select(
      uSun.z.greaterThan(0.01),
      min(vTop, along.div(max(uSun.z, 0.01))),
      float(0)
    );
    const hi = vFoot.add(vTop).sub(drop).add(uRef.y.mul(r));
    const lo = vFoot.sub(uRef.w).sub(uRef.z.mul(r)).sub(drop);
    // (le sommet de l'objet, abaissé vers le bord de sa tache : shadowTopCode — la
    // lecture des grands décors, hubShadowAt)
    const top = vFoot
      .add(vTop)
      .add(SHADOW_TOP_BIAS)
      .sub(float(1).sub(cover).mul(SHADOW_TOP_FALL));
    return vec4(alpha, hi, lo.negate(), top);
  })();

  const material = bareMaterial(uniforms, null, fragment, "hub-shadows");
  // (le quad posé en place : la scène et la caméra du masque, le maillage sans matrice)
  (material as unknown as { positionNode: unknown }).positionNode = vertex;
  material.transparent = true;
  material.depthWrite = false;
  material.depthTest = false;
  // (le plus fort et l'union des tranches : MAX sur chaque canal)
  material.blending = CustomBlending;
  material.blendEquation = MaxEquation;
  material.blendSrc = OneFactor;
  material.blendDst = OneFactor;
  material.blendEquationAlpha = MaxEquation;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneFactor;
  material.side = DoubleSide;
  return material;
}
