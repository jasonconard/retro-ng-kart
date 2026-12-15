import { BufferGeometry, Texture, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FAUNA_TRACKS } from "../hub-fauna-track";
import { HUB_GLOW, setHubBiomeCount } from "../hub-light";
import { setHubNodes } from "../hub-node-materials";
import { PropMaterials, faunaReach, propModel } from "../hub-props";
import { WILDLIFE, WILD_SIZES } from "../hub-wildlife";
import {
  MotionAlgebra,
  MotionScope,
  MotionType,
  parseMotion,
  runMotion,
} from "./motion-script";
import { FAUNA_DEFINES } from "./hub-fauna.tsl";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { TslBackend, compileObject } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** All the creature types: the biomes' animals and hub-props.ts FAUNA's own */
const SPECIES = [
  ...Object.keys(WILDLIFE),
  "birds",
  "butterflies",
  "fish",
  "crabs",
  "wisps",
];

// ---- The same walk on the CPU: the scripts' (GLSL's) semantics on numbers ----

type Value = number | number[] | number[][];

const isVec = (v: Value): v is number[] =>
  Array.isArray(v) && typeof v[0] === "number";
const vec = (v: Value): number[] => v as number[];
/** A function applied per component (scalars broadcast) */
const zip = (args: Value[], f: (...x: number[]) => number): Value => {
  const size = Math.max(...args.map((a) => (isVec(a) ? a.length : 1)));
  if (!args.some(isVec)) {
    return f(...(args as number[]));
  }
  return Array.from({ length: size }, (_, i) =>
    f(...args.map((a) => (isVec(a) ? a[i] : (a as number))))
  );
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const flatten = (args: Value[]) => args.flatMap((a) => (isVec(a) ? a : [a]));
const construct =
  (size: number) =>
  (...args: Value[]) => {
    const all = flatten(args) as number[];
    return all.length === 1 ? Array.from({ length: size }, () => all[0]) : all;
  };
const lengthOf = (v: Value) => Math.hypot(...(isVec(v) ? v : [v as number]));
const SWIZZLE = "xyzw";

const CPU_CALLS: Record<string, (...args: Value[]) => Value> = {
  sin: (a) => zip([a], Math.sin),
  cos: (a) => zip([a], Math.cos),
  abs: (a) => zip([a], Math.abs),
  fract: (a) => zip([a], (x) => x - Math.floor(x)),
  floor: (a) => zip([a], Math.floor),
  sign: (a) => zip([a], Math.sign),
  sqrt: (a) => zip([a], Math.sqrt),
  exp: (a) => zip([a], Math.exp),
  pow: (a, b) => zip([a, b], Math.pow),
  mod: (a, b) => zip([a, b], (x, y) => x - y * Math.floor(x / y)),
  min: (a, b) => zip([a, b], Math.min),
  max: (a, b) => zip([a, b], Math.max),
  clamp: (x, a, b) =>
    zip([x, a, b], (v, lo, hi) => Math.min(hi, Math.max(lo, v))),
  mix: (a, b, t) => zip([a, b, t], (x, y, s) => x + (y - x) * s),
  step: (e, x) => zip([e, x], (edge, v) => (v < edge ? 0 : 1)),
  smoothstep: (a, b, x) => zip([a, b, x], smooth),
  atan: (y, x) =>
    x === undefined
      ? zip([y], Math.atan)
      : zip([y, x], (a, b) => Math.atan2(a, b)),
  length: lengthOf,
  distance: (a, b) => lengthOf(zip([a, b], (x, y) => x - y)),
  dot: (a, b) => vec(a).reduce((s, x, i) => s + x * vec(b)[i], 0),
  normalize: (a) => {
    const l = lengthOf(a);
    return zip([a], (x) => x / l);
  },
  float: (a) => a,
  int: (a) => Math.trunc(a as number),
  vec2: construct(2),
  vec3: construct(3),
  vec4: construct(4),
};

const CPU_ALGEBRA: MotionAlgebra<Value> = {
  num: (value) => value,
  binary: (op, a, b) => {
    switch (op) {
      case "+":
        return zip([a, b], (x, y) => x + y);
      case "-":
        return zip([a, b], (x, y) => x - y);
      case "*":
        return zip([a, b], (x, y) => x * y);
      case "/":
        return zip([a, b], (x, y) => x / y);
      case "<":
        return Number((a as number) < (b as number));
      case ">":
        return Number((a as number) > (b as number));
      case "<=":
        return Number((a as number) <= (b as number));
      case ">=":
        return Number((a as number) >= (b as number));
      case "==":
        return Number(a === b);
      case "!=":
        return Number(a !== b);
      case "&&":
        return Number(!!a && !!b);
      case "||":
        return Number(!!a || !!b);
    }
    throw new Error(op);
  },
  unary: (op, a) => (op === "-" ? zip([a], (x) => -x) : Number(!a)),
  call: (name, args) => {
    const fn = CPU_CALLS[name];
    if (!fn) {
      throw new Error(`no ${name}`);
    }
    return fn(...args);
  },
  select: (c, a, b) => (c ? a : b),
  member: (value, field) => {
    const picked = [...field].map((c) => vec(value)[SWIZZLE.indexOf(c)]);
    return picked.length === 1 ? picked[0] : picked;
  },
  index: (value, index) => (value as Value[])[index as number] as Value,
  declare: (type: MotionType, value) =>
    type === "float" || type === "int"
      ? value
      : construct(Number(type.at(-1)))(value),
  store: (variable, field, value) => {
    if (!field) {
      return value;
    }
    const out = [...vec(variable)];
    const values = isVec(value) ? value : [value as number];
    [...field].forEach((c, i) => (out[SWIZZLE.indexOf(c)] = values[i]));
    return out;
  },
  branch: (cond, then, otherwise) => (cond ? then() : otherwise?.()),
  loop: (from, to, body) => {
    for (let i = from as number; i < (to as number); i++) {
      body(i);
    }
  },
};

const turn = (p: number[], a: number) => [
  p[0] * Math.cos(a) - p[1] * Math.sin(a),
  p[0] * Math.sin(a) + p[1] * Math.cos(a),
  p[2],
];

/** A motion run on the CPU for one vertex (its mark `wing`, its member `k`) */
function cpuMotion(
  motion: string,
  input: {
    p: number[];
    k: number;
    wing: number;
    seed: number;
    t: number;
    night: number;
    size: number;
    scale: number;
    hue?: number;
  }
): number[] {
  const scope: MotionScope<Value> = {
    values: {
      transformed: input.p,
      hubFoot: [0, 0, 0],
      hubSeed: input.seed,
      hubK: input.k,
      hubWing: input.wing,
      hubT: input.t,
      hubSize: input.size,
      hubHue: input.hue ?? 0,
      hubModel: [
        [input.scale, 0, 0, 0],
        [0, input.scale, 0, 0],
        [0, 0, input.scale, 0],
        [0, 0, 0, 1],
      ],
      uNight: input.night,
      uHubTime: 0,
      uCaveBats: [0, 1, 2, 3].map(() => [0, 0, 0, 0]),
      instanceColor: [1, 1, 1],
      hubP: input.p,
      hubRide: 1,
    },
    functions: {
      hubIs: (mark) =>
        1 - (Math.abs(input.wing - (mark as number)) < 0.5 ? 0 : 1),
      hubPitch: (p, a) => {
        const [x, y, z] = vec(p);
        const c = Math.cos(a as number);
        const s = Math.sin(a as number);
        return [x * c - z * s, y, x * s + z * c];
      },
      hubRoll: (p, a) => {
        const [x, y, z] = vec(p);
        const c = Math.cos(a as number);
        const s = Math.sin(a as number);
        return [x, y * c - z * s, y * s + z * c];
      },
      hubTurn: (p, a) => turn(vec(p), a as number),
      hubFlap: (p, w, a) => {
        const [x, y, z] = vec(p);
        const wing = w as number;
        const angle = a as number;
        return [
          x,
          y + (y * Math.cos(angle) - y) * wing,
          z + wing * Math.abs(y) * Math.sin(angle),
        ];
      },
    },
  };
  runMotion(parseMotion(motion, FAUNA_DEFINES), CPU_ALGEBRA, scope);
  return scope.values["hubP"] as number[];
}

/** A creature type's motion, as its material gets it */
function motionOf(type: string): string {
  return WILDLIFE[type].motion;
}

describe("the creatures' motion scripts read (motion-script.ts)", () => {
  const run = (source: string, values: Record<string, Value> = {}) => {
    const scope: MotionScope<Value> = { values: { ...values } };
    runMotion(parseMotion(source, FAUNA_DEFINES), CPU_ALGEBRA, scope);
    return scope.values;
  };

  it("reads the scripts' precedence (GLSL's), unary minus and ternary", () => {
    const out = run(`
      float a = 1.0 + 2.0 * 3.0 - 4.0 / 2.0;
      float b = -2.0 * 3.0 > -7.0 ? 1.0 : 0.0;
      float c = 2.0 - 1.0 - 1.0;
      float d = 1.0 < 2.0 && 3.0 < 2.0 || 1.0 > 0.0 ? 5.0 : 6.0;
      float e = 8.0 / 2.0 / 2.0;`);
    expect(out["a"]).toBe(5);
    expect(out["b"]).toBe(1);
    expect(out["c"]).toBe(0);
    expect(out["d"]).toBe(5);
    expect(out["e"]).toBe(2);
  });

  it("assigns a component, compounds, swizzles, indexes", () => {
    const out = run(`
      vec3 v = vec3(1.0);
      v.y += 2.0;
      v *= 2.0;
      vec2 w = v.zy;
      int i = int(2.0 + 0.5);
      float x = vec4(5.0, 6.0, 7.0, 8.0)[i];`);
    expect(out["v"]).toEqual([2, 6, 2]);
    expect(out["w"]).toEqual([2, 6]);
    expect(out["x"]).toBe(7);
  });

  it("runs its branches, its loops (block scoped) and its #ifdef", () => {
    const out = run(`
      float s = 0.0;
      for (int i = 0; i < 4; i++) {
        float d = 1.0;
        if (s > 2.5) {
          s += 10.0;
        } else if (s > 0.5) {
          s += 2.0 * d;
        } else {
          s += d;
        }
      }
      #ifdef USE_INSTANCING_COLOR
        float tinted = 1.0;
      #else
        float tinted = 0.0;
      #endif
      #ifdef NOT_DEFINED
        float never = 1.0;
      #endif`);
    expect(out["s"]).toBe(23);
    expect(out["tinted"]).toBe(1);
    expect(out["never"]).toBeUndefined();
    expect(out["d"]).toBeUndefined();
  });

  it("throws on what it can't read", () => {
    expect(() => parseMotion("float a = b++;")).toThrow();
    expect(() => parseMotion("while (true) {}")).toThrow();
    expect(() => run("float a = unknownName;")).toThrow();
  });

  it("parses every creature's motion", () => {
    for (const type of Object.keys(WILDLIFE)) {
      expect(() => parseMotion(motionOf(type), FAUNA_DEFINES)).not.toThrow();
    }
  });
});

/**
 * The motion walked on the CPU against the creatures' tracks (hub-fauna-track.ts,
 * the same motions written by hand in TypeScript): each member's moved vertices
 * gathered round its track's point (its middle, within its radius)
 */
describe("the creatures' motions walked on the CPU, against their tracks", () => {
  const SEEDS = [0.13, 0.62, 0.87];
  const TIMES = [0, 7.3, 41.9, 133.4];
  const wildSizes = WILD_SIZES as Record<string, number>;
  for (const type of Object.keys(WILDLIFE)) {
    it(`${type}: its members where its track says`, () => {
      const track = FAUNA_TRACKS[type] ?? null;
      expect(track, `${type} has a track`).not.toBeNull();
      if (!track) {
        return;
      }
      const geometry = propModel(type) as BufferGeometry;
      const position = geometry.getAttribute("position");
      const fauna = geometry.getAttribute("hubFauna");
      // (sized as its track: on a host of HOST_SCALE)
      const scale = wildSizes[type] ? 1.65 : 1;
      const size = (wildSizes[type] ?? 1) / scale;
      const point = new Vector3();
      let checked = 0;
      for (const seed of SEEDS) {
        for (const t of TIMES) {
          for (const night of [0, 1]) {
            for (let k = 0; k < track.members; k++) {
              if (!track.at(k, seed, t, night, point)) {
                continue;
              }
              const sum = [0, 0, 0];
              let count = 0;
              for (let i = 0; i < position.count; i++) {
                if (Math.round(fauna.getX(i)) !== k) {
                  continue;
                }
                const moved = cpuMotion(motionOf(type), {
                  p: [position.getX(i), position.getY(i), position.getZ(i)],
                  k,
                  wing: fauna.getY(i),
                  seed,
                  t,
                  night,
                  size,
                  scale,
                });
                sum[0] += moved[0];
                sum[1] += moved[1];
                sum[2] += moved[2];
                count++;
              }
              expect(count).toBeGreaterThan(0);
              const middle = sum.map((s) => s / count);
              const off = Math.hypot(
                middle[0] - point.x,
                middle[1] - point.y,
                middle[2] - point.z
              );
              expect(
                off,
                `${type} member ${k}, seed ${seed}, t ${t}, night ${night}`
              ).toBeLessThan(track.radius * 1.5 + 0.5);
              checked++;
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(0);
      geometry.dispose();
      // (every member walked at 3 seeds × 4 times: slow on the CI runners)
    }, 30_000);
  }
});

describe("the creatures in TSL (step 7b)", () => {
  let index: Texture;
  beforeEach(() => {
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
    setHubBiomeCount(20);
  });
  afterEach(() => {
    HUB_GLOW.uGlowIndex.value = index;
    setHubNodes(null);
  });

  it("knows every species as a creature", () => {
    for (const type of SPECIES) {
      expect(faunaReach(type), type).toBeGreaterThan(0);
    }
  });

  for (const type of SPECIES) {
    it(`${type}: its motion compiles in GLSL and WGSL, within the budget`, () => {
      setHubNodes(HUB_NODE_MATERIALS);
      const materials = new PropMaterials();
      const mesh = materials.mesh(type, 4);
      setHubNodes(null);
      expect(mesh).not.toBeNull();
      if (!mesh) {
        return;
      }
      for (const backend of BACKENDS) {
        const compiled = compileObject(mesh, backend);
        // (the motion in the vertex stage: the marks read, the wind's sway)
        expect(compiled.vertex).toContain("hubWindOffset");
        // (the tint before the light: three's own product left out)
        expect(compiled.fragment).toContain("vInstanceColor");
        expect(overBudget(compiled.budget)).toEqual([]);
      }
    });
  }

  it("tints before the light, once", () => {
    setHubNodes(HUB_NODE_MATERIALS);
    const materials = new PropMaterials();
    const mesh = materials.mesh("pigeon", 4);
    setHubNodes(null);
    if (!mesh) {
      throw new Error("no pigeon");
    }
    const { vertex, fragment } = compileObject(mesh, "glsl");
    // (declared, multiplied into the vertex color: not into the lit color again)
    expect(fragment.match(/vInstanceColor/g)?.length).toBe(2);
    expect(fragment).toMatch(/hubGlowDecode\([^;]*vInstanceColor/);
    // (the instance's matrix read once by the motion, the foot and the light: its
    // columns and three's own, within a vertex shader's 16 attributes)
    expect(vertex.match(/^layout\(.*\) in /gm)?.length).toBeLessThanOrEqual(16);
  });
});
