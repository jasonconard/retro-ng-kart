import { describe, expect, it } from "vitest";
import { propModel, SPLIT_VARIANTS } from "./hub-props";
import {
  HUB_PROP_SCALE,
  SOLID_PROPS,
  SOLID_VARIANTS,
  solidEntries,
} from "./island";
import type { SolidShape } from "./island";

/**
 * No invisible wall among the props: every solid (SOLID_PROPS, SOLID_VARIANTS: what
 * stops the kart) has something drawn along its outline, low enough to be in the
 * kart's way. The other way round (a model within its solid) is checked type by type
 * in hub-props.spec.ts.
 *
 * A solid's outline is walked every STEP model units; a point of it is seen when the
 * model (the variant's parts only) has a face within REACH of it under LOW (model
 * units: the kart, 8 px high, and what it would bump into). The share of its outline
 * not seen is the solid's phantom share.
 */
const STEP = 0.5;
/** Model units (4.5 px on the island): a solid this close to its model is its own */
const REACH = 3;
/** Model units (15 px): what stands lower than this is in the kart's way */
const LOW = 10;
/** A solid's outline may be unseen up to this share (a gate's opening, a porch) */
const MAX_PHANTOM = 0.25;
/** Model units: a point this deep in a box is inside it, not on its side */
const INSIDE = 0.01;

/** The model's faces under LOW, as points (model x, y) every STEP at most */
function lowPoints(type: string, variant: number | null): [number, number][] {
  // (a variant drawn in its own mesh: its own model, SPLIT_VARIANTS)
  const own =
    variant !== null && SPLIT_VARIANTS[type]?.includes(variant)
      ? variant
      : undefined;
  const geometry = propModel(type, false, own);
  const position = geometry?.getAttribute("position");
  if (!geometry || !position) {
    return [];
  }
  const part = geometry.getAttribute("hubPart");
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  const shown = (v: number) => {
    if (!part || variant === null) {
      return true;
    }
    const bit = part.getX(v);
    return bit < 0.5 || Math.floor(variant / bit) % 2 === part.getY(v);
  };
  const points: [number, number][] = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (!shown(a)) {
      continue;
    }
    const xs = [a, b, c].map((v) => position.getX(v));
    const ys = [a, b, c].map((v) => position.getY(v));
    const zs = [a, b, c].map((v) => position.getZ(v));
    if (Math.min(...zs) > LOW || Math.max(...zs) < -1) {
      continue;
    }
    const size = Math.max(
      Math.hypot(xs[1] - xs[0], ys[1] - ys[0], zs[1] - zs[0]),
      Math.hypot(xs[2] - xs[0], ys[2] - ys[0], zs[2] - zs[0])
    );
    const n = Math.min(40, Math.max(1, Math.ceil(size / STEP)));
    for (let u = 0; u <= n; u++) {
      for (let v = 0; u + v <= n; v++) {
        const [p, q] = [u / n, v / n];
        const z = zs[0] + (zs[1] - zs[0]) * p + (zs[2] - zs[0]) * q;
        if (z <= LOW) {
          points.push([
            xs[0] + (xs[1] - xs[0]) * p + (xs[2] - xs[0]) * q,
            ys[0] + (ys[1] - ys[0]) * p + (ys[2] - ys[0]) * q,
          ]);
        }
      }
    }
  }
  return points;
}

/** A solid's outline (model x, y) every STEP */
function outline(shape: SolidShape): [number, number][] {
  const out: [number, number][] = [];
  // (the prop at the origin, not turned: the map's y down, the model's up)
  const entries = solidEntries(shape, { x: 0, y: 0, scale: 1, rotation: 0 });
  for (const [x, y, a, b] of entries) {
    if (b === 0) {
      const n = Math.max(8, Math.ceil((2 * Math.PI * a) / STEP));
      for (let k = 0; k < n; k++) {
        const t = (2 * Math.PI * k) / n;
        out.push([x + a * Math.cos(t), -y + a * Math.sin(t)]);
      }
      continue;
    }
    for (let u = -a; u <= a; u += STEP) {
      out.push([x + u, -y - b], [x + u, -y + b]);
    }
    for (let v = -b; v <= b; v += STEP) {
      out.push([x - a, -y + v], [x + a, -y + v]);
    }
  }
  // (several boxes: the outline of them all, not their sides within another one)
  const within = ([px, py]: [number, number]) =>
    entries.some(
      ([x, y, a, b]) =>
        b !== 0 &&
        Math.abs(px - x) < a - INSIDE &&
        Math.abs(py + y) < b - INSIDE
    );
  return entries.length > 1 ? out.filter((point) => !within(point)) : out;
}

/** The share of a solid's outline with nothing drawn within REACH */
export function phantomShare(
  type: string,
  variant: number | null,
  shape: SolidShape
): number {
  const edge = outline(shape);
  if (edge.length === 0) {
    return 0;
  }
  const cells = new Set<number>();
  const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
  for (const [x, y] of lowPoints(type, variant)) {
    cells.add(key(Math.round(x / STEP), Math.round(y / STEP)));
  }
  const r = Math.ceil(REACH / STEP);
  let unseen = 0;
  for (const [x, y] of edge) {
    const [i, j] = [Math.round(x / STEP), Math.round(y / STEP)];
    let seen = false;
    for (let di = -r; di <= r && !seen; di++) {
      for (let dj = -r; dj <= r; dj++) {
        if (di * di + dj * dj <= r * r && cells.has(key(i + di, j + dj))) {
          seen = true;
          break;
        }
      }
    }
    unseen += seen ? 0 : 1;
  }
  return unseen / edge.length;
}

/** Every solid of the island's props: [type, variant (null: the type's own), shape] */
function solids(): [string, number | null, SolidShape][] {
  const out: [string, number | null, SolidShape][] = [];
  for (const [type, shape] of Object.entries(SOLID_PROPS)) {
    if (!SOLID_VARIANTS[type]) {
      out.push([type, null, shape]);
    }
  }
  for (const [type, variants] of Object.entries(SOLID_VARIANTS)) {
    for (const [variant, shape] of Object.entries(variants)) {
      out.push([type, Number(variant), shape]);
    }
  }
  return out;
}

/**
 * The solids known to reach beyond what is drawn (their phantom share, rounded up):
 * listed, to be fixed at their source one by one; none may be added, none may grow
 */
const KNOWN: Record<string, number> = {
  // (the circuits' buildings, left as they are with their circuits: Soirée de Gala's
  // palace, Toit Néon's tower in Retro City)
  galapalace: 0.6,
  "rooftower 1": 0.51,
};

describe("hub props: no solid without something drawn in the kart's way", () => {
  const rows = solids().map(([type, variant, shape]) => ({
    name: variant === null ? type : `${type} ${variant}`,
    share: phantomShare(type, variant, shape),
  }));

  it("draws something low along every solid's outline", () => {
    const phantoms = rows
      .filter((row) => row.share > (KNOWN[row.name] ?? MAX_PHANTOM))
      .map((row) => `${row.name}: ${(100 * row.share).toFixed(0)} %`);
    expect(phantoms).toEqual([]);
  });

  it("keeps its list of known phantoms up to date", () => {
    const fixed = Object.keys(KNOWN).filter(
      (name) =>
        (rows.find((row) => row.name === name)?.share ?? 0) <= MAX_PHANTOM
    );
    expect(fixed).toEqual([]);
  });

  it("measures a solid against its model", () => {
    // (a trunk's radius round its trunk: seen; the same far wider: a phantom)
    expect(phantomShare("pine", null, 3)).toBe(0);
    expect(phantomShare("pine", null, 40)).toBe(1);
    expect(HUB_PROP_SCALE * REACH).toBeLessThan(5);
  });
});
