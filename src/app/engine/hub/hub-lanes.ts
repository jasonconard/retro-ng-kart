import {
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  RepeatWrapping,
  Scene,
} from "three";
import type { Racer } from "../models/racer";
import type { RacingLine } from "../ai/racing-line";
import { deckHeight, type IslandDeck } from "./hub-platforms";

/**
 * A deck's conveyor belts with two lanes (Lava Works' high deck and grates:
 * tools/hub/decks.py `belts`, island.json's decks): over a stretch of the deck two
 * lanes side by side, each half its width; one runs the deck's way (the kart on it
 * carried faster, a soft boost pad's), the other against it (its top speed held
 * down, eased: no sudden stop); they swap every `cycle` s, the swap told `notice` s
 * before (the chevrons blink between their two looks). Their clock: the race's
 * (from its start: every kart of a race together sees the same lanes) or the
 * island's (a ride).
 *
 * The kart's share of it: `racer.belt` (driver.service.ts: over 1 its speed carried,
 * under 1 its top speed), eased toward the lane's; on the deck's roadway only (its
 * height: not on the ground under it), never in the air. The AI karts pick the fast
 * lane (`racer.ai.lane`: their line shifted aside, ai-driver.ts).
 *
 * Drawn: a strip over each lane, a grating banded yellow and black at its edges,
 * chevrons pointing and running the lane's way (green: fast, red: slow), unlit (the
 * boost pads' glow at night). One mesh a stretch (one draw call), its texture's
 * offset moved each frame; a swap or a blink rewrites its UVs (two sets made once).
 */

/** A belt as laid (decks.py lay_belts): its points, the lane fast first (1 left, 2 right), its cycle */
export interface DeckBelt {
  from: number;
  to: number;
  first: 1 | 2;
  /** s: a swap every cycle, told `notice` s before; the clock's s at the first */
  cycle: number;
  notice: number;
  phase: number;
  /** The fast lane's speed factor, the slow one's top speed factor */
  fast: number;
  slow: number;
}

/** px: a kart counts on the roadway within this of its height */
const LEVEL = 8;
/** The kart's factor eased toward its lane's by this much a tick */
const EASE = 0.03;
/** px: the AIs pick their lane this far before the stretch (on the same deck) */
const APPROACH = 160;
/** s: the AIs pick the lane fast this long ahead (a swap told: they move over) */
const FORESIGHT = 0.8;
/** px: an AI kept this far inside its lane's middle at most (the karts spread) */
const SPREAD = 8;
/** px: the lanes' gap in the middle, their lift over the roadway (over the deck's planks) */
const GAP = 1;
const LIFT = 0.6;
/** px along a chevron (one texture's height), their speed (px a second) */
const PERIOD = 40;
const SPEED = 60;
/** The texture (pixels): a lane's column across, a chevron along; two columns: fast, slow */
const TEX_W = 16;
const TEX_H = 16;
/** Its paint: the grating, its bars, the edges' bands, the chevrons */
const GRATE = "#221c19";
const BAR = "#4a423c";
const BAND = ["#f2c230", "#141010"];
const FAST = "#6dff5a";
const SLOW = "#ff3b24";
/** A blink's half period (ms) while a swap is told */
const BLINK = 125;
/** Their glow at night: never darker than this share */
const MIN_LIGHT = 0.8;

/** The lane fast at `t` (s on the belt's clock: 1 left, 2 right), the swap told */
export function beltState(
  belt: DeckBelt,
  t: number
): { fast: 1 | 2; told: boolean } {
  const turns = (t - belt.phase) / belt.cycle;
  const n = Math.floor(turns);
  const within = (turns - n) * belt.cycle;
  const even = ((n % 2) + 2) % 2 === 0;
  const fast = even === (belt.first === 1) ? 1 : 2;
  return { fast, told: within >= belt.cycle - belt.notice };
}

/** Where a point lies on a stretch: its segment, the share along it, px to the left */
interface Place {
  k: number;
  share: number;
  off: number;
}

/** A stretch readied: its deck, its belt, its points' left normals, its box */
class Stretch {
  readonly normals: [number, number][];
  readonly box: [number, number, number, number];

  constructor(
    readonly deck: IslandDeck,
    readonly belt: DeckBelt,
    /** Its first point for the AIs' choice (APPROACH px before it) */
    readonly early: number
  ) {
    const line = deck.line;
    this.normals = line.map((_, k) => {
      const a = line[Math.max(0, k - 1)];
      const b = line[Math.min(line.length - 1, k + 1)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
    });
    const reach = deck.half + deck.rim;
    const box: [number, number, number, number] = [
      Infinity,
      Infinity,
      -Infinity,
      -Infinity,
    ];
    for (let k = early; k <= belt.to; k++) {
      box[0] = Math.min(box[0], line[k][0] - reach);
      box[1] = Math.min(box[1], line[k][1] - reach);
      box[2] = Math.max(box[2], line[k][0] + reach);
      box[3] = Math.max(box[3], line[k][1] + reach);
    }
    this.box = box;
  }

  /** (x, y) on the deck between its points `from` and `to`: where, else null */
  place(x: number, y: number, from: number): Place | null {
    const box = this.box;
    if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) {
      return null;
    }
    const line = this.deck.line;
    let best: Place | null = null;
    for (let k = from; k < this.belt.to; k++) {
      const a = line[k];
      const b = line[k + 1];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const length = Math.hypot(dx, dy) || 1;
      const along = ((x - a[0]) * dx + (y - a[1]) * dy) / length;
      if (along < -0.5 || along > length + 0.5) {
        continue;
      }
      // (across: the left of its way positive, hub-platforms.ts onDeck's)
      const off = ((x - a[0]) * dy - (y - a[1]) * dx) / length;
      if (!best || Math.abs(off) < Math.abs(best.off)) {
        best = {
          k,
          share: Math.max(0, Math.min(1, along / length)),
          off,
        };
      }
    }
    return best && Math.abs(best.off) <= this.deck.half ? best : null;
  }

  /** The roadway's height at a place (its bank too) */
  height(at: Place): number {
    const bank = this.deck.bank;
    const tilt = bank
      ? bank[at.k] + (bank[at.k + 1] - bank[at.k]) * at.share
      : 0;
    return deckHeight(this.deck.line, at.k, at.share) + tilt * at.off;
  }
}

/** What the lanes need of a kart */
export type LaneKart = Pick<
  Racer,
  "x" | "y" | "h" | "airborne" | "belt" | "ai"
>;

export class HubLanes {
  private readonly stretches: Stretch[] = [];
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  private readonly meshes: Mesh[] = [];
  /** Each mesh's two UV sets (the left lane fast, the right one), the one shown */
  private readonly uvs: [Float32Array, Float32Array][] = [];
  private readonly shown: number[] = [];

  constructor(
    private readonly scene: Scene | null,
    decks: readonly IslandDeck[]
  ) {
    for (const deck of decks) {
      for (const belt of deck.belts ?? []) {
        let early = belt.from;
        let back = 0;
        while (early > 0 && back < APPROACH) {
          back += Math.hypot(
            deck.line[early][0] - deck.line[early - 1][0],
            deck.line[early][1] - deck.line[early - 1][1]
          );
          early--;
        }
        this.stretches.push(new Stretch(deck, belt, early));
      }
    }
    this.texture = HubLanes.laneTexture();
    this.material = new MeshBasicMaterial({
      map: this.texture,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    if (!scene) {
      return;
    }
    for (const stretch of this.stretches) {
      const [geometry, left, right] = HubLanes.strip(stretch);
      const mesh = new Mesh(geometry, this.material);
      mesh.renderOrder = 3;
      this.meshes.push(mesh);
      this.uvs.push([left, right]);
      this.shown.push(1);
      scene.add(mesh);
    }
  }

  /** Each belt's mesh's `measure` (hub-crater-cull.ts: its level in Lava Works' bowl) */
  meshLevels<T>(measure: (mesh: Mesh) => T): T[] {
    return this.meshes.map(measure);
  }

  /** Any belt to drive on */
  get empty(): boolean {
    return this.stretches.length === 0;
  }

  /**
   * A physics step at `t` (s on the lanes' clock) for each kart: its lane's factor
   * (eased; 1 off the belts), an AI's lane picked (`line`: the race's racing line)
   */
  tick(karts: readonly LaneKart[], t: number, line?: RacingLine | null) {
    for (const kart of karts) {
      this.drive(kart, t);
      if (kart.ai && line) {
        kart.ai.lane = this.pick(kart, t, line);
      }
    }
  }

  /** The kart's speed factor this tick, eased toward its lane's */
  private drive(kart: LaneKart, t: number) {
    // (in the air: the factor kept to its landing)
    if (kart.airborne) {
      return;
    }
    let target = 1;
    for (const stretch of this.stretches) {
      const at = stretch.place(kart.x, kart.y, stretch.belt.from);
      if (!at || Math.abs(kart.h - stretch.height(at)) > LEVEL) {
        continue;
      }
      const { fast } = beltState(stretch.belt, t);
      target =
        (at.off >= 0 ? 1 : 2) === fast ? stretch.belt.fast : stretch.belt.slow;
      break;
    }
    const now = kart.belt ?? 1;
    const next =
      now < target
        ? Math.min(target, now + EASE)
        : Math.max(target, now - EASE);
    kart.belt = next === 1 ? undefined : next;
  }

  /**
   * An AI's shift from its line toward the lane fast a little ahead (px,
   * ai-driver.ts offsetPoint's way: to the right of the line positive), on or just
   * before a stretch; undefined elsewhere (its own offset)
   */
  private pick(
    kart: LaneKart,
    t: number,
    line: RacingLine
  ): number | undefined {
    const ai = kart.ai;
    if (!ai) {
      return undefined;
    }
    for (const stretch of this.stretches) {
      const here = stretch.place(kart.x, kart.y, stretch.early);
      if (!here || Math.abs(kart.h - stretch.height(here)) > LEVEL) {
        continue;
      }
      // (the line's point there, on the deck: its offset from the deck's middle)
      const point = line.points[ai.lineIndex];
      const on = point ? stretch.place(point.x, point.y, stretch.early) : null;
      const base = on ? on.off : here.off;
      const { fast } = beltState(stretch.belt, t + FORESIGHT);
      const half = stretch.deck.half / 2;
      const spread = Math.max(-SPREAD, Math.min(SPREAD, ai.offset * 0.3));
      const goal = (fast === 1 ? half : -half) + spread;
      // (the deck's left is offsetPoint's negative shift)
      return base - goal;
    }
    return undefined;
  }

  /**
   * Every frame at `t` (s on the lanes' clock): the chevrons run, blink before a swap;
   * none drawn while out of the camera's sight (`hidden`: Lava Works' bowl,
   * hub-crater-cull.ts)
   */
  render(t: number, light = 1, hidden = false) {
    if (this.meshes.length === 0) {
      return;
    }
    for (const mesh of this.meshes) {
      mesh.visible = !hidden;
    }
    if (hidden) {
      return;
    }
    this.texture.offset.y = -(((t * SPEED) / PERIOD) % 1);
    this.material.color.setScalar(Math.max(MIN_LIGHT, light));
    this.stretches.forEach((stretch, n) => {
      const { fast, told } = beltState(stretch.belt, t);
      const blink = told && Math.floor((t * 1000) / BLINK) % 2 === 1;
      const show = blink ? 3 - fast : fast;
      if (show === this.shown[n]) {
        return;
      }
      this.shown[n] = show;
      const uv = this.meshes[n].geometry.getAttribute(
        "uv"
      ) as Float32BufferAttribute;
      (uv.array as Float32Array).set(this.uvs[n][show - 1]);
      uv.needsUpdate = true;
    });
  }

  /**
   * A stretch's two strips (its lanes: the left of its way, then the right), over
   * its roadway, and their two UV sets (the left lane fast, the right one): the fast
   * lane's chevrons (the texture's first column) along the way, the slow one's (its
   * second) against it
   */
  static strip(stretch: Stretch): [BufferGeometry, Float32Array, Float32Array] {
    const { deck, belt, normals } = stretch;
    const line = deck.line;
    const half = deck.half;
    const positions: number[] = [];
    const left: number[] = [];
    const right: number[] = [];
    const index: number[] = [];
    let along = 0;
    // (each lane: its inner edge, its outer one; u across its column, v along)
    const lanes: [number, number][] = [
      [GAP / 2, half],
      [-GAP / 2, -half],
    ];
    for (let k = belt.from; k <= belt.to; k++) {
      if (k > belt.from) {
        along += Math.hypot(
          line[k][0] - line[k - 1][0],
          line[k][1] - line[k - 1][1]
        );
      }
      const v = along / PERIOD;
      const tilt = deck.bank ? deck.bank[k] : 0;
      lanes.forEach(([inner, outer], lane) => {
        for (const [off, u] of [
          [inner, 0],
          [outer, 1],
        ]) {
          positions.push(
            line[k][0] + normals[k][0] * off,
            -(line[k][1] + normals[k][1] * off),
            line[k][2] + tilt * off + LIFT
          );
          // (u inside its column: half a texel off its edges)
          const across = (0.5 + u * (TEX_W - 1)) / (2 * TEX_W);
          const fastFirst = lane === 0;
          left.push(fastFirst ? across : 0.5 + across, fastFirst ? v : -v);
          right.push(fastFirst ? 0.5 + across : across, fastFirst ? -v : v);
        }
      });
      if (k > belt.from) {
        const a = (k - 1 - belt.from) * 4;
        const b = a + 4;
        // (facing up: the left lane's edges the other way round across the way,
        // its triangles wound the other way)
        index.push(a, b, a + 1, b, b + 1, a + 1);
        index.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute([...left], 2));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return [geometry, new Float32Array(left), new Float32Array(right)];
  }

  /**
   * The lanes' paint, two columns (fast, slow): a dark grating, its bars across,
   * yellow and black bands along its edges, a chevron pointing up the texture (the
   * canvas' top: its far end), pixel art
   */
  static laneTexture(): CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 2 * TEX_W;
    canvas.height = TEX_H;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      [FAST, SLOW].forEach((arrow, column) => {
        const x0 = column * TEX_W;
        ctx.fillStyle = GRATE;
        ctx.fillRect(x0, 0, TEX_W, TEX_H);
        ctx.fillStyle = BAR;
        for (let y = 0; y < TEX_H; y += 2) {
          ctx.fillRect(x0 + 2, y, TEX_W - 4, 1);
        }
        for (let y = 0; y < TEX_H; y += 4) {
          for (const x of [x0, x0 + TEX_W - 2]) {
            ctx.fillStyle = BAND[(y / 4) % 2];
            ctx.fillRect(x, y, 2, 4);
          }
        }
        ctx.fillStyle = arrow;
        for (let x = 3; x < TEX_W - 3; x++) {
          const y = 3 + Math.round(Math.abs(x + 0.5 - TEX_W / 2) * 0.9);
          ctx.fillRect(x0 + x, y, 1, 3);
        }
      });
    }
    const texture = new CanvasTexture(canvas);
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = RepeatWrapping;
    return texture;
  }

  dispose() {
    for (const mesh of this.meshes) {
      this.scene?.remove(mesh);
      mesh.geometry.dispose();
    }
    this.material.dispose();
    this.texture.dispose();
  }
}
