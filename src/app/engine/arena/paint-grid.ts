import { METRES_PER_PX } from "../../shared/speedometer/speedometer";

/**
 * The Peinture's floor (paint.ts): a grid laid on the arena's dome box, low
 * (PAINT_SIZE cells a side, ~5 map px a cell), each cell of the floor blank, blue or
 * red. A splash paints the cells of a disc with a ragged edge (and, a big one, a few
 * drops round it), its team's colour over anything. Everything is counted as it is
 * painted (each team's cells, each kart's cells held now, each kart's cells painted
 * in all): nothing is counted again over the grid. The texels (RGBA: red channel the
 * blues, green the reds) are the paint's texture's (paint-layer.ts), changed in place.
 */

/** Cells a side of the grid */
export const PAINT_SIZE = 128;

/** No team on a cell; the blues' (team 0) and the reds' (team 1) */
export const BLANK = 0;
const OWNER_OF_TEAM = [1, 2];

/** A splash's edge: its radius times 1 − RAGGED .. 1 + RAGGED/2, cell by cell */
const RAGGED = 0.22;
/** A splash this wide at least (map px) throws drops round it */
const DROPS_FROM = 12;

/** A cell's hash (0..1): the same splash's edge always ragged alike */
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374_761_393) ^ Math.imul(y, 668_265_263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

export class PaintGrid {
  readonly size: number;
  /** The grid's corner, a cell's side (map px) */
  readonly x0: number;
  readonly y0: number;
  readonly cell: number;
  /** 1: a cell of the floor (paintable) */
  readonly mask: Uint8Array;
  /** BLANK, 1 (blues) or 2 (reds) */
  readonly owner: Uint8Array;
  /** Who painted the cell (its kart's slot + 1), 0: nobody */
  readonly painter: Uint8Array;
  /** The texture's texels: RGBA, red the blues, green the reds */
  readonly texels: Uint8Array;
  /** The floor's cells */
  readonly paintable: number;
  /** Each team's cells now */
  readonly teamCells: [number, number] = [0, 0];
  /** Each kart's cells now (its slot), its cells painted in all */
  readonly held: Int32Array;
  readonly laid: Int32Array;
  /** Changed since: bumped at each change (the mini-map, the texture) */
  version = 0;
  private seed = 1;
  /**
   * Online, the host: the cells changed since `changes()` (each once), null: not
   * followed (alone)
   */
  private dirty: Uint8Array | null = null;
  private changed: number[] = [];

  constructor(
    box: readonly [number, number, number, number],
    open: (x: number, y: number) => boolean,
    slots: number,
    size = PAINT_SIZE,
    starts: readonly { x: number; y: number }[] = []
  ) {
    const [bx0, by0, bx1, by1] = box;
    const side = Math.max(bx1 - bx0, by1 - by0);
    this.size = size;
    this.cell = side / size;
    this.x0 = (bx0 + bx1) / 2 - side / 2;
    this.y0 = (by0 + by1) / 2 - side / 2;
    const cells = size * size;
    this.mask = new Uint8Array(cells);
    this.owner = new Uint8Array(cells);
    this.painter = new Uint8Array(cells);
    this.texels = new Uint8Array(cells * 4);
    this.held = new Int32Array(slots);
    this.laid = new Int32Array(slots);
    for (let iy = 0; iy < size; iy++) {
      for (let ix = 0; ix < size; ix++) {
        const x = this.x0 + (ix + 0.5) * this.cell;
        const y = this.y0 + (iy + 0.5) * this.cell;
        // (its middle and its corners: a thin wall across it, not floor)
        const q = this.cell * 0.45;
        if (
          open(x, y) &&
          open(x - q, y - q) &&
          open(x + q, y - q) &&
          open(x - q, y + q) &&
          open(x + q, y + q)
        ) {
          this.mask[iy * size + ix] = 1;
        }
      }
    }
    if (starts.length > 0) {
      this.keepReached(starts);
    }
    let paintable = 0;
    for (const cell of this.mask) {
      paintable += cell;
    }
    this.paintable = paintable;
  }

  /**
   * Only the floor reached from the starts, cell to cell (a pocket of ground walled
   * off: no paint there, not counted, no AI sent for it)
   */
  private keepReached(starts: readonly { x: number; y: number }[]) {
    const { size, mask } = this;
    const seen = new Uint8Array(size * size);
    const queue = new Int32Array(size * size);
    let head = 0;
    let tail = 0;
    for (const start of starts) {
      const i = this.index(start.x, start.y);
      if (i >= 0 && mask[i] === 1 && !seen[i]) {
        seen[i] = 1;
        queue[tail++] = i;
      }
    }
    while (head < tail) {
      const i = queue[head++];
      const ix = i % size;
      const neighbours = [
        ix > 0 ? i - 1 : -1,
        ix < size - 1 ? i + 1 : -1,
        i - size,
        i + size,
      ];
      for (const j of neighbours) {
        if (j >= 0 && j < size * size && mask[j] === 1 && !seen[j]) {
          seen[j] = 1;
          queue[tail++] = j;
        }
      }
    }
    for (let i = 0; i < mask.length; i++) {
      mask[i] &= seen[i];
    }
  }

  /** The cell under (x, y), -1: off the grid */
  index(x: number, y: number): number {
    const ix = Math.floor((x - this.x0) / this.cell);
    const iy = Math.floor((y - this.y0) / this.cell);
    if (ix < 0 || iy < 0 || ix >= this.size || iy >= this.size) {
      return -1;
    }
    return iy * this.size + ix;
  }

  /** The team whose paint is at (x, y): 0, 1, -1 none (or no floor) */
  teamAt(x: number, y: number): number {
    const i = this.index(x, y);
    return i < 0 ? -1 : this.owner[i] - 1;
  }

  /** A cell of the floor at (x, y) */
  floorAt(x: number, y: number): boolean {
    const i = this.index(x, y);
    return i >= 0 && this.mask[i] === 1;
  }

  /**
   * A splash of `team`'s paint by the kart in `slot`, round (x, y), `radius` map px:
   * its ragged disc, a big one's drops round it. The cells changed (counted)
   */
  splat(
    x: number,
    y: number,
    radius: number,
    team: number,
    slot: number
  ): number {
    // `| 0` wraps to int32 (the LCG needs it): Math.trunc would not
    /* eslint-disable unicorn/prefer-math-trunc */
    const seed = (this.seed =
      (Math.imul(this.seed, 1_103_515_245) + 12_345) | 0);
    /* eslint-enable unicorn/prefer-math-trunc */
    let changed = this.disc(x, y, radius, team, slot, seed);
    if (radius >= DROPS_FROM) {
      // (drops thrown round it: a few small discs just past its edge)
      const drops = 3 + (seed >>> 29);
      for (let k = 0; k < drops; k++) {
        const a = hash(k, 7, seed) * Math.PI * 2;
        const d = radius * (1.05 + hash(k, 11, seed) * 0.45);
        const r = Math.max(
          this.cell * 0.9,
          radius * (0.1 + hash(k, 13, seed) * 0.12)
        );
        changed += this.disc(
          x + Math.cos(a) * d,
          y + Math.sin(a) * d,
          r,
          team,
          slot,
          seed ^ (k + 1)
        );
      }
    }
    return changed;
  }

  private disc(
    x: number,
    y: number,
    radius: number,
    team: number,
    slot: number,
    seed: number
  ): number {
    const { size, cell } = this;
    const fx = (x - this.x0) / cell - 0.5;
    const fy = (y - this.y0) / cell - 0.5;
    const r = radius / cell;
    const reach = r * (1 + RAGGED / 2);
    const ix0 = Math.max(0, Math.ceil(fx - reach));
    const ix1 = Math.min(size - 1, Math.floor(fx + reach));
    const iy0 = Math.max(0, Math.ceil(fy - reach));
    const iy1 = Math.min(size - 1, Math.floor(fy + reach));
    const mine = OWNER_OF_TEAM[team] ?? 1;
    const by = slot + 1;
    let changed = 0;
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = iy * size + ix;
        if (this.mask[i] === 0 || this.owner[i] === mine) {
          continue;
        }
        const dx = ix - fx;
        const dy = iy - fy;
        const edge = r * (1 - RAGGED + hash(ix, iy, seed) * RAGGED * 1.5);
        if (dx * dx + dy * dy > edge * edge) {
          continue;
        }
        this.set(i, mine, by);
        changed++;
      }
    }
    if (changed > 0) {
      this.version++;
    }
    return changed;
  }

  /** The cells changed followed from now on (online, the host: told to the guests) */
  track() {
    this.dirty ??= new Uint8Array(this.size * this.size);
  }

  /** The cells changed since the last call (each once), the list emptied */
  changes(): number[] {
    const changed = this.changed;
    this.changed = [];
    const dirty = this.dirty;
    if (dirty) {
      for (const i of changed) {
        dirty[i] = 0;
      }
    }
    return changed;
  }

  /** A cell as sent: its owner (BLANK, 1, 2) × 16 + its painter (its slot + 1) */
  valueAt(i: number): number {
    return this.owner[i] * 16 + this.painter[i];
  }

  /**
   * A cell as the host has it (online, a guest): its owner, who painted it; the
   * counts follow (nothing laid: the host counts the paint laid). False: nothing
   * changed (or no such cell)
   */
  put(i: number, value: number): boolean {
    const owner = value >> 4;
    const by = value & 15;
    if (
      i < 0 ||
      i >= this.owner.length ||
      owner > 2 ||
      this.mask[i] === 0 ||
      (this.owner[i] === owner && this.painter[i] === by)
    ) {
      return false;
    }
    const was = this.owner[i];
    if (was !== BLANK) {
      this.teamCells[was - 1]--;
      const before = this.painter[i];
      if (before > 0 && before <= this.held.length) {
        this.held[before - 1]--;
      }
    }
    this.owner[i] = owner;
    this.painter[i] = owner === BLANK ? 0 : by;
    if (owner !== BLANK) {
      this.teamCells[owner - 1]++;
      if (by > 0 && by <= this.held.length) {
        this.held[by - 1]++;
      }
    }
    const t = i * 4;
    this.texels[t] = owner === 1 ? 255 : 0;
    this.texels[t + 1] = owner === 2 ? 255 : 0;
    this.texels[t + 3] = owner === BLANK ? 0 : 255;
    this.version++;
    return true;
  }

  /** A cell painted `owner` by the kart `by` (its slot + 1): the counts follow */
  private set(i: number, owner: number, by: number) {
    const was = this.owner[i];
    if (was !== BLANK) {
      this.teamCells[was - 1]--;
      const before = this.painter[i];
      if (before > 0) {
        this.held[before - 1]--;
      }
    }
    this.owner[i] = owner;
    this.painter[i] = by;
    this.teamCells[owner - 1]++;
    if (by > 0) {
      this.held[by - 1]++;
      this.laid[by - 1]++;
    }
    const t = i * 4;
    this.texels[t] = owner === 1 ? 255 : 0;
    this.texels[t + 1] = owner === 2 ? 255 : 0;
    this.texels[t + 3] = 255;
    const dirty = this.dirty;
    if (dirty && dirty[i] === 0) {
      dirty[i] = 1;
      this.changed.push(i);
    }
  }

  /** The painted cells (both teams) */
  get painted(): number {
    return this.teamCells[0] + this.teamCells[1];
  }

  /** The floor painted (0..1) */
  coverage(): number {
    return this.paintable ? this.painted / this.paintable : 0;
  }

  /**
   * Each team's share of the paint (%, rounded, the two making 100; none painted:
   * 0 and 0)
   */
  shares(): [number, number] {
    const painted = this.painted;
    if (painted === 0) {
      return [0, 0];
    }
    const blue = Math.round((this.teamCells[0] / painted) * 100);
    return [blue, 100 - blue];
  }

  /** A cell's area (m²) */
  get cellArea(): number {
    const side = this.cell * METRES_PER_PX;
    return side * side;
  }

  /** The cells of the floor not of `team` within a square of `half` cells round (x, y) */
  notOurs(x: number, y: number, team: number, half: number): number {
    const { size } = this;
    const cx = Math.floor((x - this.x0) / this.cell);
    const cy = Math.floor((y - this.y0) / this.cell);
    const mine = OWNER_OF_TEAM[team] ?? 1;
    let count = 0;
    // (every other cell: a sample, cheap)
    for (let iy = cy - half; iy <= cy + half; iy += 2) {
      if (iy < 0 || iy >= size) {
        continue;
      }
      for (let ix = cx - half; ix <= cx + half; ix += 2) {
        if (ix < 0 || ix >= size) {
          continue;
        }
        const i = iy * size + ix;
        if (this.mask[i] === 1 && this.owner[i] !== mine) {
          // (the rivals' paint: a little less, the karts slowed on it)
          count += this.owner[i] === BLANK ? 1 : 0.9;
        }
      }
    }
    return count;
  }
}
