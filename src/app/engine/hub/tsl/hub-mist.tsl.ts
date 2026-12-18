import {
  Fn,
  If,
  cameraPosition,
  distance,
  float,
  floor,
  fract,
  mix,
  mod,
  sin,
  smoothstep,
  vec2,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { GORGE_MIST, MIST } from "../hub-mist";
import { hubTsl } from "./hub-functions.tsl";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/*
 * The island's patchy mist (hub-mist.ts MIST, the formula there), computed in the
 * shader (no texture: two layers of value noise, hashed on a 256-cell period so the
 * wrapped drift never jumps). Nothing computed while the mist is off (uMist.x and .y
 * at 0: a uniform branch), the second layer only with uMist.w (the low profiles: one).
 */

/** A cell's hash (0..1), its coordinates wrapped on MIST.period */
function hash(cell: V2): F {
  const c = mod(cell, MIST.period) as unknown as V2;
  return fract(
    sin(c.x.mul(127.1).add(c.y.mul(311.7))).mul(43_758.5453)
  ) as unknown as F;
}

/** Value noise (0..1) at p (in cells), smoothly interpolated */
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

/** A color under the island's mist at a world point (z up, px) */
export function hubMisted(color: V3, world: V3): V3 {
  return Fn(() => {
    const u = hubTsl().uniforms.mist;
    const mist = u.uMist as unknown as Node<"vec4">;
    const drift = u.uMistDrift as unknown as Node<"vec4">;
    const out = color.toVar();
    If(mist.x.add(mist.y).greaterThan(0.001), () => {
      const xy = world.xy as unknown as V2;
      const z = world.z as unknown as F;
      // (the gorge's mist: in its box, low over its floor)
      const [x0, y0, x1, y1] = GORGE_MIST.box;
      const e = GORGE_MIST.edge;
      const inBox = smoothstep(x0, x0 + e, xy.x)
        .mul(smoothstep(x1, x1 - e, xy.x))
        .mul(smoothstep(y0, y0 + e, xy.y))
        .mul(smoothstep(y1, y1 - e, xy.y));
      const low = smoothstep(mist.z, mist.z.sub(GORGE_MIST.soft), z);
      const gorge = mist.y.mul(inBox).mul(low).mul(GORGE_MIST.gain);
      // (two layers drifting opposite ways, the second one only with the detail)
      const noise = valueNoise(
        xy.add(drift.xy).div(MIST.scales[0]) as unknown as V2
      ).toVar();
      If(mist.w.greaterThan(0.5), () => {
        const fine = valueNoise(
          xy.add(drift.zw).div(MIST.scales[1]) as unknown as V2
        );
        noise.assign(noise.mul(0.6).add(fine.mul(0.4)));
      });
      const near = smoothstep(
        MIST.near,
        MIST.far,
        distance(world, cameraPosition)
      );
      // (the weather's mist thin near the camera; the gorge's, a ground mist
      // seen from inside, nearly as thick near as far)
      const amount = mist.x
        .mul(near.mul(0.65).add(0.35))
        .add(
          gorge.mul(
            near.mul(1 - GORGE_MIST.nearShare).add(GORGE_MIST.nearShare)
          )
        );
      const f = amount
        .mul(mix(float(0.45), float(1.25), noise))
        .mul(float(1).sub(smoothstep(MIST.low, MIST.high, z).mul(0.35)))
        .clamp(0, MIST.cap);
      out.assign(mix(color, u.uMistColor as unknown as V3, f));
    });
    return out;
  }, "vec3")() as unknown as V3;
}
