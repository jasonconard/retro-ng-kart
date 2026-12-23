import type { Color, IUniform, Texture } from "three";
import {
  Fn,
  If,
  abs,
  atan,
  attribute,
  clamp,
  cos,
  dot,
  float,
  floor,
  fract,
  int,
  length,
  max,
  mix,
  mod,
  normalize,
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
} from "three/tsl";
// (three's values from three/webgpu, not "three": this chunk keeps to the node build)
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  SRGBColorSpace,
} from "three/webgpu";
import type { Node, NodeBuilder } from "three/webgpu";
import { GLOW } from "../hub-light";
import type {
  HubLitExtra,
  HubLitVertexIn,
  HubLitVertexOut,
} from "../hub-node-materials";
import type {
  HubPropNodes,
  SignpostNames,
  SpinUniforms,
  SwayUniforms,
} from "../hub-prop-nodes";
import { propShaderNumbers } from "../hub-props";
import type { PropShaderNumbers } from "../hub-props";
import { hubBuildFunctions, hubTsl, hubWindHash } from "./hub-functions.tsl";
import { flat, hubModel } from "./hub-lit.tsl";
import { followTexture } from "./tsl-bind";

/*
 * The props' own looks (hub-props.ts) in TSL: litByHub's extensions (translated line
 * for line from the old GLSL patches), their numbers compiled in (propShaderNumbers,
 * rounded as the old GLSL wrote them):
 *
 * - vertex: the variant parts (a part not shown folded into the foot, the beacons
 *   blinking, the cable car's cabins), the wind's sway (the kart's trampling), the
 *   spinning parts, the falls' mist, the dust devils, the machinery (turning,
 *   rocking, sliding, the clocks' hands, the airship), the mine's life, the steam's
 *   puffs. The moved vertex: an offset from where litByHub put it (its model's place
 *   moved, the instance's matrix applied);
 * - vertex color: the traffic lights, the clocks' dials lit at night, the mine's
 *   puddles glinting;
 * - albedo: the signposts' names, the tint of the glowing parts, the falls' streaks,
 *   the dust devils' fading, the steam soft; after the light: the steam's moonlight.
 *
 * The instance's matrix (a fall's axis, the mist's and the dust devils' phase): the
 * model's matrix times it (the props' meshes stand at the scene's
 * origin, their model's matrix the identity). The values a vertex hands to its
 * fragment go by a varying assigned in the position's flow (varyingProperty: a
 * `varying(node)` built from the fragment would leave its uniforms undeclared in the
 * vertex shader).
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** A model matrix's column (GLSL `m[k]`) */
interface Columns {
  element(index: Node): V4;
}

/** The numbers rounded as the old GLSL wrote them (`v.toFixed(digits)`) */
const fixed = (value: number, digits: number) => Number(value.toFixed(digits));

const TAU = 6.2831;

/** WebGL's value of an attribute the geometry lacks: (0, 0, 0, 1) cut to its size */
function attr<T extends Node>(
  name: string,
  type: "float" | "vec2" | "vec3" | "vec4"
): T {
  return Fn(
    (builder: NodeBuilder) =>
      builder.geometry?.hasAttribute(name)
        ? (attribute(name, type) as unknown as Node)
        : ({
            float: float(0),
            vec2: vec2(0, 0),
            vec3: vec3(0, 0, 0),
            vec4: vec4(0, 0, 0, 1),
          }[type] as unknown as Node),
    type
  )() as unknown as T;
}

/** A material's own uniform reading a module's `{ value }` (followed each draw) */
function own(name: string, source: IUniform<number> | undefined): F {
  const read = source ?? { value: 0 };
  return uniform(read.value)
    .setName(name)
    .onObjectUpdate(() => read.value) as unknown as F;
}

/** A model matrix's column k (GLSL `m[k]`) */
function column(model: Node, k: number): V4 {
  return (model as unknown as Columns).element(int(k) as unknown as Node);
}

/** A 2D turn by `a` (GLSL `vec2(x c - y s, x s + y c)`) */
function turn2(p: V2, a: F): V2 {
  const c = cos(a);
  const s = sin(a);
  return vec2(
    p.x.mul(c).sub(p.y.mul(s)),
    p.x.mul(s).add(p.y.mul(c))
  ) as unknown as V2;
}

/** The offset moving a vertex from litByHub's world position to `world` */
function moved(input: HubLitVertexIn, world: V3): HubLitVertexOut {
  return { offset: world.sub(input.world) as unknown as V3 };
}

/** A model's place in the world (the model's and the instance's matrices) */
function placed(model: Node, p: V3): V3 {
  return (model as Node<"mat4">).mul(vec4(p, 1)).xyz as unknown as V3;
}

/**
 * PART_VERTEX: the variant parts (`hubPart`: mask, wanted bit, motion; `hubHue`: the
 * instance's variant) at `p` (the model's place, maybe moved before): its world
 * position, the part shown or not (folded into the foot)
 */
function partVertex(
  N: PropShaderNumbers,
  model: Node,
  p: V3
): { world: V3; shown: F } {
  const u = hubTsl().uniforms;
  const part = attr<V3>("hubPart", "vec3");
  const hue = attr<F>("hubHue", "float");
  const { blink: B, cable: C } = N;
  const bit = select(
    part.x.greaterThan(0.5),
    mod(floor(hue.div(part.x).add(0.01)), 2),
    part.y
  ) as unknown as F;
  // (the beacons' lights: off most of each flash's period at night)
  const blink = step(B.mark - 0.5, part.z);
  const foot = placed(model, vec3(0, 0, 0) as unknown as V3);
  const flash = fract(
    u.time.uHubTime.div(fixed(B.period, 1)).add(hubWindHash(floor(foot.xy)))
  );
  const shown = float(1)
    .sub(step(0.5, abs(bit.sub(part.y))))
    .mul(
      float(1).sub(
        blink.mul(step(0.3, u.light.uNight)).mul(step(fixed(B.on, 2), flash))
      )
    ) as unknown as F;
  const trip = abs(
    fract(u.wind.uWindPhase.div(fixed(C.trip, 1)))
      .mul(2)
      .sub(1)
  );
  const along = smoothstep(0.05, 0.95, trip).mul(fixed(C.span, 1));
  const d = select(
    part.z.greaterThan(1.5),
    float(fixed(C.span, 1)).sub(along),
    along
  ) as unknown as F;
  const hubP = p.add(
    vec3(0, d, d.mul(fixed(C.slope, 3))).mul(
      step(0.5, part.z).mul(float(1).sub(blink))
    )
  ) as unknown as V3;
  return {
    world: placed(model, hubP.mul(shown) as unknown as V3),
    shown,
  };
}

/** The variant parts' extension (partMaterial), their place moved before by `move` */
function partsLit(
  N: PropShaderNumbers,
  move?: (p: V3, model: Node, foot: V3) => V3
): HubLitExtra {
  return {
    vertex: (input) => {
      const model = hubModel();
      const p = move ? move(input.position, model, input.foot) : input.position;
      return moved(input, partVertex(N, model, p).world);
    },
  };
}

/**
 * SWAY_VERTEX: the vertex moved downwind by its height over the model's (the gusts
 * at the foot), the leaves fluttering, laid down by the kart (`trample`)
 */
function swayOffset(
  input: HubLitVertexIn,
  uniforms: SwayUniforms,
  trample: boolean
): V2 {
  const u = hubTsl().uniforms;
  const fn = hubBuildFunctions();
  const position = input.position;
  const height = own("uSwayHeight", uniforms.uSwayHeight);
  const flex = clamp(position.z.div(height), 0, 1) as unknown as F;
  let sway = fn.hubWindOffset(
    input.foot,
    flex,
    own("uSwayBend", uniforms.uSwayBend)
  ) as unknown as V2;
  const leaf = smoothstep(0.45, 0.8, flex);
  const seed = hubWindHash(
    floor(position.xy.mul(0.7).add(position.z.mul(1.3)))
  );
  const phase = u.wind.uWindPhase;
  sway = sway.add(
    vec2(
      sin(phase.mul(8.3).add(seed.mul(TAU))),
      cos(phase.mul(7.1).add(seed.mul(4.7)))
    )
      .mul(leaf)
      .mul(own("uSwayLeaves", uniforms.uSwayLeaves))
      .mul(u.wind.uWindStrength.add(0.35))
  ) as unknown as V2;
  if (trample) {
    sway = sway.add(
      fn
        .hubTrample(input.foot.xy)
        .mul(flex)
        .mul(flex)
        .mul(own("uSwayTrample", uniforms.uSwayTrample))
    ) as unknown as V2;
  }
  return sway;
}

/** The turning machinery (worksMaterial's first lines): `p` moved */
function worksMove(N: PropShaderNumbers, p0: V3, model: Node, foot: V3): V3 {
  const u = hubTsl().uniforms;
  const W = N.works;
  const ship = W.airship;
  const r6 = (v: number) => fixed(v, 6);
  const time = u.time.uHubTime;
  const hour = u.time.uHubHour;
  const turn = attr<V3>("hubTurn", "vec3");
  const part = attr<V3>("hubPart", "vec3");
  const mode = turn.z;
  const p = vec3(p0).toVar() as unknown as V3 & {
    assign(value: Node): void;
  };
  If(mode.greaterThan(W.hand - 0.5), () => {
    // (a clock's hand: the island's hour, clockwise as its face is seen)
    const k = mode.sub(W.hand);
    const face = floor(k.mul(0.5).add(0.01));
    const hand = float(6.283_185_3)
      .mul(mix(hour.div(12), fract(hour), step(0.5, k.sub(face.mul(2)))))
      .mul(select(abs(face.sub(1.5)).lessThan(1), float(-1), float(1)));
    const onX = step(1.5, face);
    const arm = vec2(mix(p.x, p.y, onX), p.z).sub(turn.xy) as unknown as V2;
    const now = turn.xy.add(turn2(arm, hand as unknown as F));
    p.assign(vec3(mix(now.x, p.x, onX), mix(p.y, now.x, onX), now.y));
  })
    .ElseIf(mode.greaterThan(W.nightLit - 0.5), () => {
      // (lit at night: its color only, see worksColor)
    })
    .ElseIf(mode.greaterThan(W.slideZ), () => {
      // (a slide along z or x, on the hub's clock)
      const slideX = step(W.slideX, mode);
      const slide = turn.x.mul(
        sin(
          mode
            .sub(mix(float(W.slideZ), float(W.slideX), slideX))
            .mul(time)
            .add(turn.y)
        )
      );
      p.assign(
        p.add(vec3(slideX, 0, float(1).sub(slideX)).mul(slide)) as never
      );
    })
    .Else(() => {
      const angle = select(
        mode.greaterThan(W.rock),
        sin(mode.sub(W.rock).mul(time)).mul(fixed(W.rockSwing, 2)),
        select(
          mode.greaterThan(50),
          mode
            .sub(100)
            .mul(u.wind.uWindPhase)
            .add(hubWindHash(floor(foot.xy)).mul(TAU)),
          mode.mul(time)
        )
      ) as unknown as F;
      const now = turn.xy.add(turn2(p.xz.sub(turn.xy) as unknown as V2, angle));
      p.assign(vec3(now.x, p.y, now.y));
    });
  If(abs(part.x.sub(W.airshipBit)).lessThan(0.5), () => {
    // (the airship round its loop: leaning into the turn, swaying and pitching a
    // little, its nose along the way)
    const lap = time.mul(r6((Math.PI * 2) / ship.period));
    const at = vec2(cos(lap).mul(r6(ship.a)), sin(lap).mul(r6(ship.b)));
    const way = vec2(sin(lap).mul(r6(-ship.a)), cos(lap).mul(r6(ship.b)));
    const head = atan(way.y, way.x).sub(1.570_796_3) as unknown as F;
    const lean = sin(time.mul(r6((Math.PI * 2) / ship.sway[1])))
      .mul(r6(ship.sway[0]))
      .add(r6(ship.lean)) as unknown as F;
    const pitch = sin(time.mul(r6((Math.PI * 2) / ship.pitch[1]))).mul(
      r6(ship.pitch[0])
    ) as unknown as F;
    const xz = turn2(p.xz as unknown as V2, lean);
    const yz = turn2(vec2(p.y, xz.y) as unknown as V2, pitch);
    const xy = turn2(vec2(xz.x, yz.x) as unknown as V2, head);
    p.assign(vec3(xy.x.add(at.x), xy.y.add(at.y), yz.y.add(r6(ship.z))));
  });
  return p;
}

/** The clocks' dials lit softly at night (worksMaterial's NIGHT_LIT) */
function worksColor(N: PropShaderNumbers, color: V3): V3 {
  const u = hubTsl().uniforms;
  const W = N.works;
  const mode = attr<V3>("hubTurn", "vec3").z;
  const lit = smoothstep(0.1, 0.7, u.light.uNight);
  // (a warm glow, never darkened; the branch: not a hand, lit > 0)
  return select(
    mode
      .greaterThan(W.nightLit - 0.5)
      .and(mode.lessThanEqual(W.hand - 0.5))
      .and(lit.greaterThan(0)),
    vec3(GLOW, 0, 0).add(mix(color.mul(0.3), vec3(1, 0.84, 0.56), lit)),
    color
  ) as unknown as V3;
}

/** The mine's life (mineMaterial's first lines): `p` moved */
function mineMove(N: PropShaderNumbers, p0: V3, foot: V3): V3 {
  const u = hubTsl().uniforms;
  const M = N.mine;
  const { wagon, lift, dripCycles, skip } = M.life;
  const r3 = (v: number) => fixed(v, 3);
  const time = u.time.uHubTime;
  const mine = attr<V4>("hubMine", "vec4");
  const mode = mine.x;
  const p = vec3(p0).toVar() as unknown as V3 & {
    assign(value: Node): void;
  };
  If(mode.greaterThan(0.5), () => {
    const seed = hubWindHash(floor(foot.xy));
    If(mode.lessThan(M.wheel + 0.5), () => {
      // (the wagon: to and fro, resting at each end, slowing into it)
      const s = fract(time.div(r3(wagon.cycle)).add(seed));
      const rest = r3(wagon.rest * 0.5);
      const go = smoothstep(rest, 0.5, s).sub(smoothstep(0.5 + rest, 1, s));
      const along = go.mul(2).sub(1).mul(r3(wagon.travel)) as unknown as F;
      If(mode.greaterThan(M.wagon + 0.5), () => {
        // (a wheel: turned round its axle (y, z) as it rolls)
        const yz = mine.yz.add(
          turn2(
            p.yz.sub(mine.yz) as unknown as V2,
            along.negate().div(r3(wagon.wheel)) as unknown as F
          )
        );
        p.assign(vec3(p.x, yz.x, yz.y));
      });
      p.assign(p.add(vec3(0, along, 0)) as never);
    })
      .ElseIf(mode.lessThan(M.cableFoot + 0.5), () => {
        // (the lift: up, a rest at the top, down, a rest at the bottom)
        const s = fract(time.div(r3(lift.cycle)).add(seed));
        const rest = r3(lift.rest * 0.5);
        const up = smoothstep(rest, 0.5, s)
          .sub(smoothstep(0.5 + rest, 1, s))
          .mul(r3(lift.rise)) as unknown as F;
        If(
          mode.greaterThan(M.cage + 0.5).and(mode.lessThan(M.pulley + 0.5)),
          () => {
            // (the pulley: turned round its axle (x, z) as the cable runs)
            const xz = mine.yz.add(
              turn2(
                p.xz.sub(mine.yz) as unknown as V2,
                up.div(r3(lift.r)) as unknown as F
              )
            );
            p.assign(vec3(xz.x, p.y, xz.y));
          }
        ).Else(() => {
          p.assign(p.add(vec3(0, 0, up)) as never);
        });
      })
      .ElseIf(mode.lessThan(M.rippleRing + 0.5), () => {
        // (a drop and its ripple: its cycle, its phase; some cycles skipped)
        const cycle = select(
          mine.w.lessThan(1),
          float(r3(dripCycles[0])),
          select(
            mine.w.lessThan(2),
            float(r3(dripCycles[1])),
            float(r3(dripCycles[2]))
          )
        );
        const n = time
          .div(cycle)
          .add(fract(mine.w))
          .add(seed.mul(7))
          .toVar() as unknown as F;
        const t = fract(n).toVar() as unknown as F;
        const on = step(
          r3(skip),
          fract(
            sin(floor(n).mul(12.9898).add(seed.mul(78.233))).mul(43_758.5453)
          )
        );
        If(mode.lessThan(M.dropFall + 0.5), () => {
          // (swelling under the roof, then falling: gone as it lands)
          const c = vec3(mine.yz, r3(M.roof - 0.7));
          const grow = mix(0.35, 1, smoothstep(0, 0.55, t))
            .mul(on)
            .mul(step(t, 0.72));
          const fall = clamp(t.sub(0.55).div(0.17), 0, 1);
          p.assign(
            c
              .add(p.sub(c).mul(grow))
              .sub(vec3(0, 0, fall.mul(fall).mul(r3(M.roof - 0.95)))) as never
          );
        }).Else(() => {
          // (the ripple: spreading from where it landed, then gone)
          const k = clamp(t.sub(0.72).div(0.28), 0, 1);
          const size = mix(0.15, 1, sqrt(k))
            .mul(on)
            .mul(step(0.72, t))
            .mul(float(1).sub(step(0.98, t)));
          const xy = mine.yz.add(p.xy.sub(mine.yz).mul(size));
          p.assign(vec3(xy, p.z));
        });
      });
  });
  return p;
}

/** The mine's puddles glinting (mineMaterial's last branch) */
function mineColor(
  N: PropShaderNumbers,
  input: { color: V3; position: V3; foot: V3 }
): V3 {
  const u = hubTsl().uniforms;
  const mode = attr<V4>("hubMine", "vec4").x;
  const { color, position, foot } = input;
  const seed = hubWindHash(floor(foot.xy));
  const glint = sin(
    u.time.uHubTime
      .mul(1.9)
      .add(position.x.mul(1.3))
      .add(position.y.mul(0.9))
      .add(seed.mul(TAU))
  )
    .mul(0.22)
    .add(1);
  return select(
    mode.greaterThan(N.mine.rippleRing + 0.5),
    color.mul(glint),
    color
  ) as unknown as V3;
}

/** The steam's puffs (steamMaterial's first lines): `p` moved */
function steamMove(N: PropShaderNumbers, p0: V3, model: Node, foot: V3): V3 {
  const u = hubTsl().uniforms;
  const kinds = N.steam.kinds;
  const r3 = (v: number) => fixed(v, 3);
  const time = u.time.uHubTime;
  const puff = attr<V4>("hubPuff", "vec4");
  const p = vec3(p0).toVar() as unknown as V3 & {
    assign(value: Node): void;
  };
  If(puff.w.greaterThan(0.5), () => {
    const kind = floor(puff.w.add(0.001)).sub(1).toVar() as unknown as F;
    type Key = keyof (typeof kinds)[number];
    // (GLSL: `kind < 0.5 ? a : kind < 1.5 ? b : ...`)
    const pick = (key: Key): F => {
      let value: Node = float(r3(kinds.at(-1)[key]));
      for (let k = kinds.length - 2; k >= 0; k--) {
        value = select(kind.lessThan(k + 0.5), float(r3(kinds[k][key])), value);
      }
      return value as unknown as F;
    };
    const seed = hubWindHash(floor(foot.xy));
    const life = pick("life");
    const cycle = pick("cycle");
    const t = fract(
      time.div(life).add(fract(puff.w)).add(seed)
    ).toVar() as unknown as F;
    const born = time.sub(t.mul(life));
    const open = select(
      cycle.greaterThan(0),
      step(fract(born.div(max(cycle, 1)).add(seed.mul(3.7))), pick("open")),
      float(1)
    );
    const size = mix(pick("from"), pick("to"), t)
      .mul(smoothstep(0, 0.15, t))
      .mul(float(1).sub(smoothstep(0.55, 1, t)))
      .mul(open);
    const ease = float(1).sub(float(1).sub(t).mul(float(1).sub(t)));
    // (the wind's direction in the model: `vec3(dir, 0) * mat3(model)`)
    const wind = vec3(u.wind.uWindDir as V2, 0);
    const down0 = vec2(
      dot(wind, column(model, 0).xyz),
      dot(wind, column(model, 1).xyz)
    );
    const down = down0.div(max(length(down0), 1e-4));
    const drift = down
      .mul(pick("drift"))
      .mul(t)
      .mul(t)
      .mul(u.wind.uWindStrength.add(0.4));
    const move = vec3(
      drift.x,
      drift.y.add(pick("out").mul(ease)),
      pick("rise").mul(mix(ease, t.mul(t), step(kinds.length - 1.5, kind)))
    );
    p.assign(puff.xyz.add(p.sub(puff.xyz).mul(size)).add(move) as never);
  });
  return p;
}

/** Until the names are drawn: a clear texel, the canvas' filters (one sampler) */
const NAMES_EMPTY = (() => {
  const texture = new DataTexture(new Uint8Array(4), 1, 1);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
})();

/** La pièce tournante d'un objet (spinMaterial, beamMaterial) */
function spinLit(uniforms: SpinUniforms, upright: boolean) {
  return {
    vertex: (input: Parameters<NonNullable<HubLitExtra["vertex"]>>[0]) => {
      const u = hubTsl().uniforms;
      const model = hubModel();
      const p = input.position;
      const spin = attr<F>("hubSpin", "float");
      const height = own("uSpinHeight", uniforms.uSpinHeight);
      const angle = spin.mul(
        mix(
          u.wind.uWindPhase,
          u.time.uHubTime,
          own("uSpinCurrent", uniforms.uSpinCurrent)
        )
          .mul(own("uSpinSpeed", uniforms.uSpinSpeed))
          .add(hubWindHash(floor(input.foot.xy)).mul(TAU))
      ) as unknown as F;
      if (upright) {
        // (about z, reaching out with the night: folded into the axis by day)
        const arm = p.xy.mul(
          mix(
            float(1),
            max(u.light.uNight, own("uSpinDay", uniforms.uSpinDay)),
            spin
          )
        ) as unknown as V2;
        const xy = turn2(arm, angle);
        return moved(input, placed(model, vec3(xy, p.z) as unknown as V3));
      }
      const arm = vec2(p.x, p.z.sub(height)) as unknown as V2;
      const xz = turn2(arm, angle);
      return moved(
        input,
        placed(model, vec3(xz.x, p.y, xz.y.add(height)) as unknown as V3)
      );
    },
  };
}

/** The signposts' names on their arrows (signpostMaterial's HUB_ALBEDO) */
function signpostLit(N: PropShaderNumbers, names: SignpostNames): HubLitExtra {
  const S = N.sign;
  return {
    albedo: ({ albedo, glow }) => {
      const u = hubTsl().uniforms;
      const sample = followTexture("uSignNames", {
        get value(): Texture {
          const drawn = names.uSignNames.value;
          return drawn.magFilter === NearestFilter ? NAMES_EMPTY : drawn;
        },
      });
      const rows = own("uSignRows", names.uSignRows);
      const label = attr<V2>("hubLabel", "vec2");
      const hue = attr<F>("hubHue", "float");
      const site = flat<F>(
        mod(floor(hue.div(S.site).add(0.01)), 64),
        "vHubSite"
      );
      const km = flat<F>(floor(hue.div(S.km).add(0.01)), "vHubKm");
      // (its name over the whole board, or its short one and its distance: the
      // atlas' columns, each a third of it; both read out of the branch, WGSL's
      // uniformity)
      const su = clamp(label.x, 0.004, 0.996);
      const sv = clamp(label.y, 0, 1);
      const far = step(0.5, km);
      const ink0 = sample(
        vec2(far.add(su).div(3), site.add(sv).div(rows))
      ) as unknown as V4;
      const kmInk = sample(
        vec2(su.add(2).div(3), km.sub(1).add(sv).div(rows))
      ) as unknown as V4;
      const ink = select(
        far.greaterThan(0.5),
        vec4(mix(ink0.xyz, kmInk.xyz, kmInk.w), max(ink0.w, kmInk.w)),
        ink0
      ) as unknown as V4;
      const named = label.x.greaterThanEqual(0);
      return {
        albedo: select(
          named,
          mix(albedo, ink.xyz, ink.w),
          albedo
        ) as unknown as V3,
        // (lit by the lantern at night: readable in the dark)
        glow: select(
          named,
          max(glow, u.light.uNight.mul(fixed(S.night, 2))),
          glow
        ) as unknown as F,
      };
    },
  };
}

/** The props' extensions (hub-props.ts), their numbers read once */
function buildPropNodes(): HubPropNodes {
  let numbers: PropShaderNumbers | null = null;
  const N = () => (numbers ??= propShaderNumbers());
  const parts = () => partsLit(N());
  return {
    parts,
    signpost: (names) => ({ ...parts(), ...signpostLit(N(), names) }),
    partSway: (uniforms: SwayUniforms) => ({
      vertex: (input) => {
        const model = hubModel();
        const { world, shown } = partVertex(N(), model, input.position);
        const part = attr<V3>("hubPart", "vec3");
        const stillBits = own("uSwayStill", uniforms.uSwayStill);
        const still = select(
          part.x.greaterThan(0.5),
          mod(floor(stillBits.div(part.x).add(0.01)), 2),
          float(0)
        );
        const sway = swayOffset(input, uniforms, false)
          .mul(shown)
          .mul(float(1).sub(still));
        return moved(input, world.add(vec3(sway, 0)) as unknown as V3);
      },
    }),
    sway: (uniforms: SwayUniforms, trample: boolean) => ({
      vertex: (input) => ({
        offset: vec3(swayOffset(input, uniforms, trample), 0) as unknown as V3,
      }),
    }),
    spin: spinLit,
    // (les faisceaux : tournés de même, éteints vers leur bout)
    beam: (uniforms: SpinUniforms, reach: number) => ({
      vertex: (input) => {
        varyingProperty("float", "vBeam").assign(
          length(input.position.xy).div(fixed(reach, 4)) as never
        );
        return spinLit(uniforms, true).vertex(input);
      },
      albedo: () => {
        const out = float(1).sub(
          clamp(varyingProperty("float", "vBeam") as unknown as F, 0, 1)
        );
        return {
          alpha: out.mul(out) as unknown as F,
          soft: float(1) as unknown as F,
          swept: float(1) as unknown as F,
        };
      },
    }),
    tint: () => ({
      albedo: ({ albedo, glow }) => ({
        albedo: albedo.mul(
          mix(vec3(1, 1, 1), attr<V3>("hubTint", "vec3"), glow)
        ) as unknown as V3,
      }),
    }),
    waterfall: () => {
      const F_ = N().fall;
      return {
        vertex: (input) => {
          const axis = normalize(
            column(hubModel(), 0).xy.add(vec2(1e-6, 0))
          ) as unknown as V2;
          varyingProperty("float", "vFallAcross").assign(
            dot(input.world.xy, axis) as never
          );
          return {};
        },
        albedo: ({ albedo, world }) => {
          const u = hubTsl().uniforms;
          const across = varyingProperty(
            "float",
            "vFallAcross"
          ) as unknown as F;
          const lane = across.div(fixed(F_.column, 1));
          const columnAt = floor(lane);
          // (a streak: rounded across its column, its tail fading up, its tip soft; no
          // square block of a lighter blue)
          const off = fract(lane).mul(2).sub(1);
          const round = float(1).sub(off.mul(off));
          const seed = fract(sin(columnAt.mul(12.9898)).mul(43_758.5453));
          const streak = fract(
            world.z
              .div(fixed(F_.band, 1))
              .add(u.wind.uWindPhase.mul(1.6))
              .add(seed)
          );
          const drop = smoothstep(0.45, 0.92, streak).mul(
            float(1).sub(smoothstep(0.92, 1, streak))
          );
          return {
            albedo: albedo.mul(
              seed.sub(0.5).mul(0.1).add(drop.mul(0.3)).mul(round).add(0.98)
            ) as unknown as V3,
            swept: float(1) as unknown as F,
          };
        },
      };
    },
    mist: () => ({
      vertex: (input) => {
        const u = hubTsl().uniforms;
        const model = hubModel();
        const p = input.position;
        const time = u.time.uHubTime;
        const foot = column(model, 3);
        const phase = foot.x.mul(0.013).add(foot.y.mul(0.017));
        const wave = time
          .mul(0.7854)
          .add(phase)
          .add(p.x.mul(0.3))
          .add(p.y.mul(0.22));
        const z = p.z.add(sin(wave).mul(p.z.mul(0.12).add(0.5)));
        const xy = p.xy.mul(
          sin(time.mul(1.0472).add(phase.mul(1.7)).add(p.z.mul(0.4)))
            .mul(0.08)
            .add(1)
        );
        return moved(input, placed(model, vec3(xy, z) as unknown as V3));
      },
    }),
    dustDevil: () => {
      const D = N().dustDevil;
      const r4 = (v: number) => fixed(v, 4);
      return {
        vertex: (input) => {
          const u = hubTsl().uniforms;
          const model = hubModel();
          const p = input.position;
          const time = u.time.uHubTime;
          const seed = fract(
            sin(dot(floor(column(model, 3).xy), vec2(12.9898, 78.233))).mul(
              43_758.5453
            )
          ).toVar() as unknown as F;
          const dir = select(seed.greaterThan(0.5), float(1), float(-1));
          const up = clamp(
            p.z.sub(r4(D.foot)).div(r4(D.height - D.foot)),
            0,
            1
          ) as unknown as F;
          const life = sin(
            time.mul(r4((Math.PI * 2) / D.life)).add(seed.mul(TAU))
          )
            .mul(0.5)
            .add(0.5);
          const grow = smoothstep(0, 0.3, life);
          const a = dir
            .mul(time)
            .mul(r4(D.spin))
            .add(p.z.mul(r4(D.twist))) as unknown as F;
          let xy = turn2(p.xy as unknown as V2, a);
          xy = xy.mul(
            sin(time.mul(1.7).add(p.z.mul(0.25)).add(seed.mul(9)))
              .mul(0.12)
              .add(1)
          ) as unknown as V2;
          xy = xy.add(
            vec2(
              sin(time.mul(0.61).add(seed.mul(7)).add(p.z.mul(0.07))),
              cos(time.mul(0.47).add(seed.mul(5)).add(p.z.mul(0.05)))
            )
              .mul(up)
              .mul(up)
              .mul(6)
          ) as unknown as V2;
          const w = dir
            .mul(time)
            .mul(r4((Math.PI * 2) / D.period))
            .add(seed.mul(TAU));
          xy = xy
            .add(vec2(cos(w).mul(r4(D.loop[0])), sin(w).mul(r4(D.loop[1]))))
            .add(
              vec2(sin(w.mul(3).add(seed.mul(4))), cos(w.mul(2))).mul(2.5)
            ) as unknown as V2;
          varyingProperty("vec2", "vDust").assign(vec2(up, grow) as never);
          return moved(
            input,
            placed(model, vec3(xy, p.z.mul(mix(0.4, 1, grow))) as unknown as V3)
          );
        },
        albedo: () => {
          const dust = varyingProperty("vec2", "vDust") as unknown as V2;
          return {
            alpha: mix(float(1), float(0.35), dust.x)
              .mul(float(1).sub(smoothstep(0.72, 1, dust.x)))
              .mul(mix(float(0.25), float(1), dust.y)) as unknown as F,
            soft: float(1) as unknown as F,
            swept: float(1) as unknown as F,
          };
        },
      };
    },
    signal: (off: Color) => {
      const r4 = (v: number) => fixed(v, 4);
      const half = N().signalHalf;
      return {
        color: ({ color, position }) => {
          const u = hubTsl().uniforms;
          const red = step(13.1, position.z);
          const headY = step(position.x, position.y);
          const phase = step(0.5, fract(u.time.uHubTime.mul(r4(0.5 / half))));
          const redOn = abs(headY.sub(phase));
          const on = mix(float(1).sub(redOn), redOn, red);
          return select(
            color.x.greaterThan(1.5),
            mix(vec3(r4(off.r), r4(off.g), r4(off.b)), color, on),
            color
          ) as unknown as V3;
        },
      };
    },
    // (les marques des couleurs : traffic/traffic-models.ts MARK)
    traffic: () => {
      const paint = () => attribute("trafficPaint", "vec4") as unknown as V4;
      return {
        // (l'enseigne du taxi, rentrée dans la cabine des autres berlines)
        vertex: ({ position }) => ({
          offset: vec3(
            0,
            0,
            step(3.45 * 1.5, position.z)
              .mul(paint().w)
              .mul(-1.5)
          ) as unknown as V3,
        }),
        color: ({ color }) => {
          const night = smoothstep(
            0.05,
            0.4,
            hubTsl().uniforms.light.uNight
          ) as unknown as F;
          const brake = attribute("trafficBrake", "float") as unknown as F;
          const mark = floor(color.y.add(0.01).div(4)).toVar();
          const painted = step(3.5, color.z);
          const plain = mix(
            vec3(color.x, color.y.sub(mark.mul(4)), color.z),
            paint().xyz,
            painted
          );
          const is = (n: number) =>
            step(n - 0.5, mark).mul(step(mark, n + 0.5)) as unknown as F;
          // (allumés : la lueur, rouge + 2 ; les feux arrière plus vifs au freinage)
          const tail = max(brake, night.mul(0.55));
          const on = max(
            is(2).mul(tail),
            step(0.5, mark)
              .mul(float(1).sub(is(2)))
              .mul(night)
          );
          const glow = vec3(1, 0.93, 0.72)
            .mul(is(1))
            .add(
              vec3(1, 0.13, 0.1)
                .mul(is(2))
                .mul(mix(0.55, 1, brake))
            )
            .add(vec3(0.95, 0.72, 0.38).mul(is(3)))
            .add(vec3(1, 0.86, 0.45).mul(is(4)));
          return select(
            on.greaterThan(0.3),
            glow.add(vec3(2, 0, 0)),
            plain
          ) as unknown as V3;
        },
      };
    },
    works: () => ({
      ...partsLit(N(), (p, model, foot) => worksMove(N(), p, model, foot)),
      color: ({ color }) => worksColor(N(), color),
    }),
    mine: () => ({
      ...partsLit(N(), (p, _model, foot) => mineMove(N(), p, foot)),
      color: (input) => mineColor(N(), input),
    }),
    steam: () => {
      const S = N().steam;
      return {
        ...partsLit(N(), (p, model, foot) => steamMove(N(), p, model, foot)),
        // (soft: its facets' light evened out, no snow nor frost on it)
        albedo: () => ({
          soft: float(1) as unknown as F,
          swept: float(1) as unknown as F,
        }),
        // (at night: the moonlight it scatters, a little paler than the night's
        // sky, and the lanterns' light round it more, as a mist does)
        light: ({ color, world, glowAt }) => {
          const u = hubTsl().uniforms;
          return color.add(
            vec3(
              ...(S.night.map((v) => fixed(v, 3)) as [number, number, number])
            )
              .add(glowAt(world).mul(fixed(S.lanterns, 2)))
              .mul(u.light.uNight)
          ) as unknown as V3;
        },
      };
    },
  };
}

/** The props' extensions (hub-node-materials.ts HubNodeMaterials.props) */
export const HUB_PROP_NODES: HubPropNodes = buildPropNodes();
