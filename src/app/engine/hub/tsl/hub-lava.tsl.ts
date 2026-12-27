import {
  attribute,
  cameraPosition,
  clamp,
  distance,
  float,
  fract,
  fwidth,
  mix,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  texture,
  vec2,
  vec3,
} from "three/tsl";
import { MeshBasicNodeMaterial } from "three/webgpu";
import type { Node } from "three/webgpu";
import type { HubUniformsMaterial, LavaUniforms } from "../hub-node-materials";
import { hubTsl } from "./hub-functions.tsl";
import { uniformOf } from "./hub-materials.tsl";
import { hubMisted } from "./hub-mist.tsl";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/*
 * La lave vivante (hub/forges/lava-view.ts) : des plaques de croûte sombres portées par le
 * courant, serrées contre les rives, rares au milieu où la lave est claire. Deux lectures
 * d'une même texture (les plaques : hub/forges/lava-plates.ts), décalées d'une demi-période
 * et fondues l'une dans l'autre : ça coule sans fin et sans saut. Des aplats, comme le reste ; les
 * couleurs telles quelles à l'écran (aucune conversion en sortie).
 */

/** La période d'une lecture (s), la vitesse de la rivière (px/s), un carreau (px) */
const PERIOD = 7;
const SPEED = 9;
const TILE = 104;
/** Au loin, l'aplat de l'île (px de la caméra) */
const FLAT = [650, 1250] as const;

export function lavaMaterial(
  uniforms: LavaUniforms
): HubUniformsMaterial<LavaUniforms> {
  const time = uniformOf<F>("uLavaTime", uniforms.uLavaTime);
  const base = uniformOf<V3>("uLava", uniforms.uLava);
  // (le courant : x, y du monde ; z : loin de la rive, px)
  const flow = attribute("flow", "vec3") as unknown as V3;
  const at = (positionGeometry as unknown as V3).xy;
  const turn = time.div(PERIOD);
  const read = (phase: F, shift: number): V4 =>
    texture(
      uniforms.tPlates.value,
      at
        .sub(flow.xy.mul(phase.sub(0.5).mul(SPEED * PERIOD)))
        .div(TILE)
        .add(vec2(shift, shift * 0.7)) as unknown as V2
    ) as unknown as V4;
  const one = fract(turn) as unknown as F;
  const two = fract(turn.add(0.5)) as unknown as F;
  const share = one.mul(2).sub(1).abs();
  const plates = mix(read(one, 0), read(two, 0.37), share) as unknown as V4;
  const away = flow.z;

  // (la croûte : presque d'un seul tenant contre la rive, des îlots au milieu)
  const open = smoothstep(1, 24, away.add(plates.z.sub(0.5).mul(14)));
  const need = mix(float(0.13), float(0.74), open);
  const over = plates.x.sub(need);
  const soft = clamp(fwidth(over), 0.01, 0.2);
  const crust = smoothstep(soft.negate(), soft, over);
  const rim = smoothstep(soft.negate(), soft, over.add(0.1));
  // (la lave nue, en trois aplats : l'orange de l'île, l'or, presque blanc au cœur)
  const breath = sin(time.mul(0.9).add(at.x.mul(0.02)).add(at.y.mul(0.03)))
    .mul(0.05)
    .add(plates.z);
  const heat = breath.add(open.mul(0.3)).sub(plates.x.mul(0.25));
  const step = clamp(fwidth(heat), 0.01, 0.2);
  const gold = smoothstep(step.negate(), step, heat.sub(0.62));
  const core = smoothstep(step.negate(), step, heat.sub(0.8));
  const melt = mix(
    mix(base, vec3(1, 0.61, 0.13), gold),
    vec3(1, 0.86, 0.46),
    core
  );
  const night = hubTsl().uniforms.light.uNight as unknown as F;
  const dark = mix(
    vec3(0.33, 0.17, 0.15),
    vec3(0.23, 0.14, 0.16),
    plates.y
  ).mul(mix(float(1), float(0.7), night));
  const near = mix(mix(melt, vec3(0.74, 0.17, 0.05), rim), dark, crust);
  const world = positionWorld as unknown as V3;
  const color = mix(
    near,
    base,
    smoothstep(FLAT[0], FLAT[1], distance(world, cameraPosition))
  );

  const material = new MeshBasicNodeMaterial();
  material.name = "forges-lave";
  material.colorNode = hubMisted(color as unknown as V3, world) as never;
  // (par-dessus la lave plate du sol, même quand il se simplifie au loin)
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -4;
  return Object.assign(material, {
    uniforms,
  }) as unknown as HubUniformsMaterial<LavaUniforms>;
}
