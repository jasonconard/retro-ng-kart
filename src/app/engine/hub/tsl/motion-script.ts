/*
 * The creatures' motion scripts (hub-wildlife.ts WILDLIFE, hub-props.ts FAUNA: their
 * `motion`, a small C-like language: data, not a shader any more) read and walked
 * over an algebra. One walk, two algebras: TSL nodes (hub-fauna.tsl.ts, the island's
 * materials) and plain numbers (the tests: the motion worked out on the CPU, checked
 * against the creatures' tracks). The scripts stay the one source of the motions (no
 * second copy to keep in step), the translation is the same for all of them, each
 * construct mapped once. (They were GLSL run in the old WebGL renderer's vertex
 * shaders: the syntax kept, so their translation is unchanged.)
 *
 * What it reads: `float|int|vec2|vec3|vec4 name = expr;`, `name (=|+=|-=|*=|/=) expr;`
 * (a component too: `hubB.y += ...`), `if (...) {...} else if (...) {...} else {...}`,
 * `for (int i = A; i < B; i++) {...}`, `#ifdef NAME / #else / #endif`, `//` comments;
 * expressions: numbers, names, calls (builtins, constructors, the helpers given),
 * `a ? b : c`, `|| && == != < > <= >= + - * /`, unary `- !`, swizzles, `[i]`.
 * Anything else throws (a motion using more: teach it here, the tests compile them all).
 *
 * No three import: pure, loaded with hub/tsl (on demand) or by the tests.
 */

export type MotionType = "float" | "int" | "vec2" | "vec3" | "vec4";

export type MotionExpr =
  | { k: "num"; value: number; int: boolean }
  | { k: "id"; name: string }
  | { k: "call"; name: string; args: MotionExpr[] }
  | { k: "bin"; op: string; a: MotionExpr; b: MotionExpr }
  | { k: "un"; op: string; a: MotionExpr }
  | { k: "tern"; c: MotionExpr; a: MotionExpr; b: MotionExpr }
  | { k: "member"; obj: MotionExpr; field: string }
  | { k: "index"; obj: MotionExpr; index: MotionExpr };

export type MotionStmt =
  | { k: "decl"; type: MotionType; name: string; init: MotionExpr }
  | {
      k: "assign";
      name: string;
      field: string | null;
      op: string;
      value: MotionExpr;
    }
  | { k: "if"; cond: MotionExpr; then: MotionStmt[]; else: MotionStmt[] | null }
  | {
      k: "for";
      name: string;
      from: MotionExpr;
      to: MotionExpr;
      body: MotionStmt[];
    };

const TYPES = new Set<string>(["float", "int", "vec2", "vec3", "vec4"]);

/** The preprocessor's part: `#ifdef`/`#ifndef`, `#else`, `#endif` (nested) */
export function motionPreprocess(
  source: string,
  defines: ReadonlySet<string>
): string {
  const out: string[] = [];
  // (each open block: is it kept, was its parent kept)
  const stack: { keep: boolean; parent: boolean }[] = [];
  const kept = () => stack.every((block) => block.keep);
  for (const line of source.split("\n")) {
    const directive = /^\s*#\s*(\w+)\s*(\w*)/.exec(line);
    if (!directive) {
      out.push(kept() ? line : "");
      continue;
    }
    const [, word, name] = directive;
    switch (word) {
      case "ifdef":
      case "ifndef": {
        const parent = kept();
        const has = defines.has(name);
        stack.push({ keep: word === "ifdef" ? has : !has, parent });

        break;
      }
      case "else": {
        const top = stack.at(-1);
        if (!top) {
          throw new Error("motion-script: #else without #ifdef");
        }
        top.keep = !top.keep;

        break;
      }
      case "endif": {
        if (!stack.pop()) {
          throw new Error("motion-script: #endif without #ifdef");
        }

        break;
      }
      default: {
        throw new Error(`motion-script: unknown directive #${word}`);
      }
    }
    out.push("");
  }
  if (stack.length > 0) {
    throw new Error("motion-script: #ifdef not closed");
  }
  return out.join("\n");
}

type Token = { t: "num" | "id" | "op"; v: string };

const OPERATORS = [
  "+=",
  "-=",
  "*=",
  "/=",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "++",
  "+",
  "-",
  "*",
  "/",
  "=",
  "<",
  ">",
  "!",
  "?",
  ":",
  "(",
  ")",
  "{",
  "}",
  "[",
  "]",
  ",",
  ";",
  ".",
];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (source.startsWith("//", i)) {
      const end = source.indexOf("\n", i);
      i = end < 0 ? source.length : end;
      continue;
    }
    const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(source.slice(i));
    if (number) {
      tokens.push({ t: "num", v: number[0] });
      i += number[0].length;
      continue;
    }
    const name = /^[A-Z_a-z]\w*/.exec(source.slice(i));
    if (name) {
      tokens.push({ t: "id", v: name[0] });
      i += name[0].length;
      continue;
    }
    const op = OPERATORS.find((o) => source.startsWith(o, i));
    if (!op) {
      throw new Error(`motion-script: unexpected "${c}"`);
    }
    tokens.push({ t: "op", v: op });
    i += op.length;
  }
  return tokens;
}

/** Binary operators by precedence (lowest first), all left-associative */
const LEVELS = [
  ["||"],
  ["&&"],
  ["==", "!="],
  ["<", ">", "<=", ">="],
  ["+", "-"],
  ["*", "/"],
];

class Parser {
  private at = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token | undefined {
    return this.tokens[this.at + offset];
  }

  private isOp(v: string, offset = 0) {
    const token = this.peek(offset);
    return token?.t === "op" && token.v === v;
  }

  private expect(v: string) {
    const token = this.tokens[this.at++];
    if (token?.v !== v) {
      throw new Error(
        `motion-script: expected "${v}", got "${token?.v ?? "end"}"`
      );
    }
  }

  private name(): string {
    const token = this.tokens[this.at++];
    if (token?.t !== "id") {
      throw new Error(`motion-script: expected a name, got "${token?.v}"`);
    }
    return token.v;
  }

  program(): MotionStmt[] {
    const out: MotionStmt[] = [];
    while (this.at < this.tokens.length) {
      out.push(this.statement());
    }
    return out;
  }

  private block(): MotionStmt[] {
    if (!this.isOp("{")) {
      return [this.statement()];
    }
    this.expect("{");
    const out: MotionStmt[] = [];
    while (!this.isOp("}")) {
      if (this.at >= this.tokens.length) {
        throw new Error("motion-script: block not closed");
      }
      out.push(this.statement());
    }
    this.expect("}");
    return out;
  }

  private statement(): MotionStmt {
    const token = this.peek();
    if (token?.t === "id" && token.v === "if") {
      this.at++;
      this.expect("(");
      const cond = this.expression();
      this.expect(")");
      const then = this.block();
      let otherwise: MotionStmt[] | null = null;
      if (this.peek()?.v === "else") {
        this.at++;
        otherwise = this.block();
      }
      return { k: "if", cond, then, else: otherwise };
    }
    if (token?.t === "id" && token.v === "for") {
      this.at++;
      this.expect("(");
      this.expect("int");
      const name = this.name();
      this.expect("=");
      const from = this.expression();
      this.expect(";");
      if (this.name() !== name) {
        throw new Error("motion-script: a for loop on another variable");
      }
      this.expect("<");
      const to = this.expression();
      this.expect(";");
      if (this.name() !== name) {
        throw new Error("motion-script: a for loop on another variable");
      }
      this.expect("++");
      this.expect(")");
      return { k: "for", name, from, to, body: this.block() };
    }
    if (token?.t === "id" && TYPES.has(token.v) && this.peek(1)?.t === "id") {
      this.at++;
      const name = this.name();
      this.expect("=");
      const init = this.expression();
      this.expect(";");
      return { k: "decl", type: token.v as MotionType, name, init };
    }
    const name = this.name();
    let field: string | null = null;
    if (this.isOp(".")) {
      this.at++;
      field = this.name();
    }
    const op = this.tokens[this.at++];
    if (op?.t !== "op" || !["=", "+=", "-=", "*=", "/="].includes(op.v)) {
      throw new Error(`motion-script: expected an assignment, got "${op?.v}"`);
    }
    const value = this.expression();
    this.expect(";");
    return { k: "assign", name, field, op: op.v, value };
  }

  expression(): MotionExpr {
    const c = this.binary(0);
    if (!this.isOp("?")) {
      return c;
    }
    this.at++;
    const a = this.expression();
    this.expect(":");
    const b = this.expression();
    return { k: "tern", c, a, b };
  }

  private binary(level: number): MotionExpr {
    if (level >= LEVELS.length) {
      return this.unary();
    }
    let a = this.binary(level + 1);
    for (;;) {
      const token = this.peek();
      if (token?.t !== "op" || !LEVELS[level].includes(token.v)) {
        return a;
      }
      this.at++;
      a = { k: "bin", op: token.v, a, b: this.binary(level + 1) };
    }
  }

  private unary(): MotionExpr {
    if (this.isOp("-") || this.isOp("!")) {
      const op = this.tokens[this.at++].v;
      return { k: "un", op, a: this.unary() };
    }
    if (this.isOp("+")) {
      this.at++;
      return this.unary();
    }
    return this.postfix(this.primary());
  }

  private primary(): MotionExpr {
    const token = this.tokens[this.at++];
    if (!token) {
      throw new Error("motion-script: unexpected end");
    }
    if (token.t === "num") {
      return {
        k: "num",
        value: Number(token.v),
        int: !/[.e]/i.test(token.v),
      };
    }
    if (token.t === "op" && token.v === "(") {
      const inner = this.expression();
      this.expect(")");
      return inner;
    }
    if (token.t === "id") {
      if (this.isOp("(")) {
        this.at++;
        const args: MotionExpr[] = [];
        while (!this.isOp(")")) {
          args.push(this.expression());
          if (!this.isOp(")")) {
            this.expect(",");
          }
        }
        this.expect(")");
        return { k: "call", name: token.v, args };
      }
      return { k: "id", name: token.v };
    }
    throw new Error(`motion-script: unexpected "${token.v}"`);
  }

  private postfix(expr: MotionExpr): MotionExpr {
    for (;;) {
      if (this.isOp(".")) {
        this.at++;
        expr = { k: "member", obj: expr, field: this.name() };
      } else if (this.isOp("[")) {
        this.at++;
        const index = this.expression();
        this.expect("]");
        expr = { k: "index", obj: expr, index };
      } else {
        return expr;
      }
    }
  }
}

/** A motion's statements (preprocessed with these defines) */
export function parseMotion(
  source: string,
  defines: ReadonlySet<string> = new Set()
): MotionStmt[] {
  return new Parser(tokenize(motionPreprocess(source, defines))).program();
}

/**
 * What a walk computes with: values (TSL nodes, numbers...) and the statements'
 * effects on its variables (a TSL variable assigned in place, a number replaced)
 */
export interface MotionAlgebra<T> {
  num(value: number, int: boolean): T;
  binary(op: string, a: T, b: T): T;
  unary(op: string, a: T): T;
  /** A builtin or a constructor (`sin`, `mix`, `vec3`, `int`...) */
  call(name: string, args: T[]): T;
  select(c: T, a: T, b: T): T;
  member(value: T, field: string): T;
  index(value: T, index: T): T;
  /** A variable declared with its first value (its type's) */
  declare(type: MotionType, value: T): T;
  /** A variable (or one of its components) assigned: what it holds now */
  store(variable: T, field: string | null, value: T): T;
  branch(cond: T, then: () => void, otherwise: (() => void) | null): void;
  loop(from: T, to: T, body: (index: T) => void): void;
}

/** A walk's names: the inputs and variables (assignable), the helpers (functions) */
export interface MotionScope<T> {
  values: Record<string, T>;
  functions?: Record<string, (...args: T[]) => T>;
}

/**
 * The statements run over an algebra, from these names (assigned ones replaced in
 * `scope.values`: read the outputs there, e.g. `hubP`)
 */
export function runMotion<T>(
  statements: readonly MotionStmt[],
  algebra: MotionAlgebra<T>,
  scope: MotionScope<T>
) {
  const functions = scope.functions ?? {};
  // (block scopes: the innermost last; the outermost is the caller's values)
  let frames: Map<string, T>[] = [];
  /**
   * A block run later maybe (TSL builds an If's or a Loop's body when the shader is
   * built, not when called): its enclosing scopes kept for it
   */
  const later = <A extends unknown[]>(
    run: (...args: A) => void
  ): ((...args: A) => void) => {
    const enclosing = [...frames];
    return (...args) => {
      const outer = frames;
      frames = [...enclosing];
      try {
        run(...args);
      } finally {
        frames = outer;
      }
    };
  };
  const find = (name: string): { frame: Map<string, T> | null } => {
    for (let k = frames.length - 1; k >= 0; k--) {
      if (frames[k].has(name)) {
        return { frame: frames[k] };
      }
    }
    if (name in scope.values) {
      return { frame: null };
    }
    throw new Error(`motion-script: unknown name "${name}"`);
  };
  const read = (name: string): T => {
    const { frame } = find(name);
    return frame ? (frame.get(name) as T) : scope.values[name];
  };
  const write = (name: string, value: T) => {
    const { frame } = find(name);
    if (frame) {
      frame.set(name, value);
    } else {
      scope.values[name] = value;
    }
  };
  const expr = (e: MotionExpr): T => {
    switch (e.k) {
      case "num":
        return algebra.num(e.value, e.int);
      case "id":
        return read(e.name);
      case "call": {
        const args = e.args.map(expr);
        const helper = functions[e.name];
        return helper ? helper(...args) : algebra.call(e.name, args);
      }
      case "bin":
        return algebra.binary(e.op, expr(e.a), expr(e.b));
      case "un":
        return algebra.unary(e.op, expr(e.a));
      case "tern":
        return algebra.select(expr(e.c), expr(e.a), expr(e.b));
      case "member":
        return algebra.member(expr(e.obj), e.field);
      case "index":
        return algebra.index(expr(e.obj), expr(e.index));
    }
  };
  const block = (statements: readonly MotionStmt[]) => {
    frames.push(new Map());
    for (const s of statements) {
      statement(s);
    }
    frames.pop();
  };
  const statement = (s: MotionStmt) => {
    switch (s.k) {
      case "decl": {
        const frame = frames.at(-1);
        const value = algebra.declare(s.type, expr(s.init));
        if (frame) {
          frame.set(s.name, value);
        } else {
          scope.values[s.name] = value;
        }
        return;
      }
      case "assign": {
        const variable = read(s.name);
        let value = expr(s.value);
        if (s.op !== "=") {
          const now = s.field ? algebra.member(variable, s.field) : variable;
          value = algebra.binary(s.op[0], now, value);
        }
        write(s.name, algebra.store(variable, s.field, value));
        return;
      }
      case "if": {
        const otherwise = s.else;
        algebra.branch(
          expr(s.cond),
          later(() => block(s.then)),
          otherwise ? later(() => block(otherwise)) : null
        );
        return;
      }
      case "for": {
        algebra.loop(
          expr(s.from),
          expr(s.to),
          later((index: T) => {
            frames.push(new Map([[s.name, index]]));
            block(s.body);
            frames.pop();
          })
        );
        return;
      }
    }
  };
  // (the motion's own top level: its declarations are the caller's values)
  for (const s of statements) {
    statement(s);
  }
}
