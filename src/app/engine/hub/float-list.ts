/**
 * A list of numbers filled while building a model (a chunk of ground, a tile of
 * grass), kept from one build to the next: its buffer grows once to the biggest one and
 * is reused (`clear`), the model's attribute copied out of it at its exact size
 * (`copy`). No number[] growing through tens of thousands of numbers each build, the
 * garbage collector's old generation spared (Safari's long pauses).
 */
export class FloatList {
  /** The numbers, `length` of them in use */
  array: Float32Array;
  length = 0;

  constructor(capacity = 4096) {
    this.array = new Float32Array(capacity);
  }

  /** Emptied for the next build (its buffer kept) */
  clear() {
    this.length = 0;
  }

  /** Up to 9 numbers at the end (as an array's push, without its arguments' array) */
  push(
    a: number,
    b?: number,
    c?: number,
    d?: number,
    e?: number,
    f?: number,
    g?: number,
    h?: number,
    i?: number
  ) {
    const count = arguments.length;
    this.reserve(count);
    const array = this.array;
    let at = this.length;
    array[at++] = a;
    if (count > 1) {
      array[at++] = b as number;
    }
    if (count > 2) {
      array[at++] = c as number;
    }
    if (count > 3) {
      array[at++] = d as number;
      if (count > 4) {
        array[at++] = e as number;
      }
      if (count > 5) {
        array[at++] = f as number;
      }
      if (count > 6) {
        array[at++] = g as number;
      }
      if (count > 7) {
        array[at++] = h as number;
      }
      if (count > 8) {
        array[at++] = i as number;
      }
    }
    this.length = at;
  }

  /** A point's three numbers (or any three of a list, from `from`) at the end */
  pushXyz(point: ArrayLike<number>, from = 0) {
    this.reserve(3);
    const array = this.array;
    const at = this.length;
    array[at] = point[from];
    array[at + 1] = point[from + 1];
    array[at + 2] = point[from + 2];
    this.length = at + 3;
  }

  /** All of a list's numbers at the end */
  pushAll(values: ArrayLike<number>) {
    this.reserve(values.length);
    this.array.set(values as ArrayLike<number>, this.length);
    this.length += values.length;
  }

  /** The numbers in use, copied (the model's own) */
  copy(): Float32Array {
    return this.array.slice(0, this.length);
  }

  /** Each facet's 3 values all its last vertex's (as chunks.ts flatFacets) */
  flatFacets(): this {
    const array = this.array;
    for (let k = 0; k + 2 < this.length; k += 3) {
      array[k] = array[k + 1] = array[k + 2];
    }
    return this;
  }

  private reserve(count: number) {
    if (this.length + count <= this.array.length) {
      return;
    }
    let size = this.array.length * 2;
    while (size < this.length + count) {
      size *= 2;
    }
    const array = new Float32Array(size);
    array.set(this.array.subarray(0, this.length));
    this.array = array;
  }
}
