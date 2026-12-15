import {
  Fn,
  If,
  Loop,
  abs,
  atan,
  attribute,
  clamp,
  cos,
  distance,
  dot,
  exp,
  float,
  floor,
  fract,
  instanceColor,
  int,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
  pow,
  select,
  sign,
  sin,
  smoothstep,
  sqrt,
  step,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type {
  FaunaShader,
  HubLitExtra,
  HubLitVertexIn,
  HubLitVertexOut,
} from "../hub-node-materials";
import {
  hubBuildFunctions,
  hubIs,
  hubPitch,
  hubRoll,
  hubTsl,
  hubWindHash,
} from "./hub-functions.tsl";
import { hubModel } from "./hub-lit.tsl";
import {
  GlslAlgebra,
  GlslScope,
  GlslStmt,
  GlslType,
  parseGlslMotion,
  runGlslMotion,
} from "./glsl-motion";
import { followUniform, sharedArray } from "./tsl-bind";

/*
 * The creatures in TSL (step 7b of the WebGPU migration): hub-props.ts faunaMaterial's
 * vertex patch (each creature's model moved by its motion: hub-wildlife.ts WILDLIFE,
 * hub-props.ts FAUNA) as litByHub's vertex extension. The motions are not copied:
 * their GLSL is parsed and walked over the TSL algebra below (glsl-motion.ts), the
 * same names given as the patch declares them (transformed, hubFoot, hubSeed, hubK,
 * hubWing, hubT, hubSize, hubHue, hubRide, hubModel, uNight, uHubTime, uCaveBats,
 * instanceColor), FAUNA_GLSL's and WILD_GLSL's helpers as TSL functions. Then as the
 * patch: the world position from hubP, the tree's sway at its height (hubWindOffset),
 * the light at the moved place (the offset). The tints applied before the light, as
 * the GLSL's vColor (`tinted`).
 */

type F = Node<"float">;
type V3 = Node<"vec3">;
type AnyNode = Node & Record<string, unknown>;

/** FAUNA_GLSL's hubFlap: a vertex's wing beat (`wing` 1: turned up by `angle`) */
export const hubFlap = Fn(([p, wing, angle]: [V3, F, F]) =>
  vec3(
    p.x,
    mix(p.y, p.y.mul(cos(angle)), wing),
    p.z.add(wing.mul(abs(p.y)).mul(sin(angle)))
  )
).setLayout({
  name: "hubFlap",
  type: "vec3",
  inputs: [
    { name: "p", type: "vec3" },
    { name: "wing", type: "float" },
    { name: "angle", type: "float" },
  ],
});

/** FAUNA_GLSL's hubTurn: a turn about z */
export const hubTurn = Fn(([p, a]: [V3, F]) => {
  const c = cos(a).toVar();
  const s = sin(a).toVar();
  return vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z);
}).setLayout({
  name: "hubTurn",
  type: "vec3",
  inputs: [
    { name: "p", type: "vec3" },
    { name: "a", type: "float" },
  ],
});

type Call = (...args: Node[]) => Node;

/** The GLSL builtins and constructors the motions call, as TSL's */
const BUILTINS: Record<string, Call> = {
  sin,
  cos,
  abs,
  fract,
  floor,
  sign,
  sqrt,
  exp,
  length,
  distance,
  dot,
  normalize,
  mix,
  step,
  smoothstep,
  clamp,
  max,
  min,
  mod,
  pow,
  atan,
  float,
  int,
  vec2,
  vec3,
  vec4,
} as unknown as Record<string, Call>;

const BINARY: Record<string, string> = {
  "+": "add",
  "-": "sub",
  "*": "mul",
  "/": "div",
  "<": "lessThan",
  ">": "greaterThan",
  "<=": "lessThanEqual",
  ">=": "greaterThanEqual",
  "==": "equal",
  "!=": "notEqual",
  "&&": "and",
  "||": "or",
};

const CONSTRUCTORS: Record<GlslType, Call> = {
  float,
  int,
  vec2,
  vec3,
  vec4,
} as unknown as Record<GlslType, Call>;

const method = (node: Node, name: string, ...args: Node[]): Node => {
  const fn = (node as AnyNode)[name];
  if (typeof fn !== "function") {
    throw new TypeError(`hub-fauna: no TSL method "${name}"`);
  }
  return (fn as Call).apply(node, args);
};

/**
 * The GLSL walked as TSL: each construct its node (`a + b` add, `a ? b : c` select,
 * a declaration a variable, an assignment `assign`, `if` If, `for` Loop)
 */
export const TSL_ALGEBRA: GlslAlgebra<Node> = {
  num: (value, isInt) => (isInt ? int(value) : float(value)) as Node,
  binary: (op, a, b) => {
    const name = BINARY[op];
    if (!name) {
      throw new Error(`hub-fauna: operator "${op}"`);
    }
    return method(a, name, b);
  },
  unary: (op, a) => method(a, op === "-" ? "negate" : "not"),
  call: (name, args) => {
    const fn = BUILTINS[name];
    if (!fn) {
      throw new Error(`hub-fauna: function "${name}"`);
    }
    return fn(...args);
  },
  select: (c, a, b) => select(c as never, a as never, b as never) as Node,
  member: (value, field) => {
    const out = (value as AnyNode)[field];
    if (!out) {
      throw new Error(`hub-fauna: member "${field}"`);
    }
    return out as Node;
  },
  index: (value, index) => method(value, "element", index),
  declare: (type, value) => method(CONSTRUCTORS[type](value), "toVar"),
  store: (variable, field, value) => {
    const target = field ? (variable as AnyNode)[field] : variable;
    method(target as Node, "assign", value);
    return variable;
  },
  branch: (cond, then, otherwise) => {
    const chain = If(cond as never, then);
    if (otherwise) {
      chain.Else(otherwise);
    }
  },
  loop: (from, to, body) => {
    Loop(
      { start: from, end: to, type: "int", condition: "<" } as never,
      ({ i }: { i: Node }) => body(i)
    );
  },
};

/** The defines the patch's motions see (an instanced mesh, tinted: FAUNA's) */
export const FAUNA_DEFINES: ReadonlySet<string> = new Set([
  "USE_INSTANCING",
  "USE_INSTANCING_COLOR",
]);

/** A motion's statements, parsed once (several materials may share a motion) */
const parsed = new Map<string, GlslStmt[]>();
export function faunaStatements(motion: string): GlslStmt[] {
  let statements = parsed.get(motion);
  if (!statements) {
    statements = parseGlslMotion(motion, FAUNA_DEFINES);
    parsed.set(motion, statements);
  }
  return statements;
}

/**
 * The names a motion reads (faunaMaterial's patch: its inputs, `hubP` and `hubRide`
 * as variables), FAUNA_GLSL's and WILD_GLSL's helpers (`hubIs` on the vertex's mark)
 */
export function faunaScope(inputs: {
  transformed: Node;
  hubFoot: Node;
  hubSeed: Node;
  hubK: Node;
  hubWing: Node;
  hubT: Node;
  hubSize: Node;
  hubHue: Node;
  hubModel: Node;
  uNight: Node;
  uHubTime: Node;
  uCaveBats: Node;
  instanceColor: Node;
}): GlslScope<Node> {
  const declare = TSL_ALGEBRA.declare;
  const wing = inputs.hubWing as F;
  return {
    values: {
      ...inputs,
      hubP: declare("vec3", inputs.transformed),
      hubRide: declare("float", float(1) as Node),
    },
    functions: {
      hubIs: (mark) => hubIs(wing, mark as F) as Node,
      hubPitch: (p, a) => hubPitch(p as V3, a as F) as Node,
      hubRoll: (p, a) => hubRoll(p as V3, a as F) as Node,
      hubTurn: (p, a) => hubTurn(p as V3, a as F) as Node,
      hubFlap: (p, wingOf, angle) =>
        hubFlap(p as V3, wingOf as F, angle as F) as Node,
      hubWindHash: (p) => hubWindHash(p as Node<"vec2">) as Node,
    },
  };
}

/**
 * hub-props.ts faunaMaterial's patch as litByHub's extension: the creature's vertices
 * moved by its motion (model units, before the instance's matrix), swaying with its
 * tree, the light following
 */
export function faunaLit(shader: FaunaShader): HubLitExtra {
  const statements = faunaStatements(shader.motion);
  const U = shader.uniforms;
  const rideHeight = followUniform("uRideHeight", U.uRideHeight);
  const rideBend = followUniform("uRideBend", U.uRideBend);
  const wildSize = followUniform("uWildSize", U.uWildSize);
  const caveBats = sharedArray("uCaveBats", U.uCaveBats);
  return {
    tinted: true,
    vertex: ({ world, position, foot }: HubLitVertexIn): HubLitVertexOut => {
      // (its own functions: the wind's read uniforms, see hubBuildFunctions)
      const { uniforms } = hubTsl();
      const fn = hubBuildFunctions();
      const model = hubModel();
      const fauna = attribute("hubFauna", "vec2") as unknown as Node<"vec2">;
      const scope = faunaScope({
        transformed: position,
        hubFoot: foot,
        hubSeed: hubWindHash(floor(foot.xy)) as Node,
        hubK: fauna.x,
        hubWing: fauna.y,
        hubT: uniforms.wind.uWindPhase,
        hubSize: wildSize.div(
          length((method(model, "element", int(0) as Node) as Node<"vec4">).xyz)
        ) as Node,
        hubHue: attribute("hubHue", "float") as unknown as Node,
        hubModel: model,
        uNight: uniforms.light.uNight,
        uHubTime: uniforms.time.uHubTime,
        uCaveBats: caveBats as unknown as Node,
        instanceColor: instanceColor as unknown as Node,
      });
      runFaunaMotion(statements, scope);
      const hubP = scope.values["hubP"] as V3;
      const hubRide = scope.values["hubRide"] as F;
      const moved = model.mul(vec4(hubP, 1)).xyz.toVar();
      moved.xy.addAssign(
        fn.hubWindOffset(
          foot,
          clamp(hubP.z.div(rideHeight), 0, 1),
          rideBend.mul(hubRide)
        )
      );
      return { offset: moved.sub(world) as V3 };
    },
  };
}

/** A motion walked as TSL (inside a material's build) */
export function runFaunaMotion(
  statements: readonly GlslStmt[],
  scope: GlslScope<Node>
) {
  runGlslMotion(statements, TSL_ALGEBRA, scope);
}
