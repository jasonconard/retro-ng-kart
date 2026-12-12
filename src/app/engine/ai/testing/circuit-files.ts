import { Circuit } from "../../models/circuit";
import { Terrain } from "../../world/terrain";
import { computeWaterMap } from "../../world/water";

/**
 * The circuits read from the disk (the tests run in node), as CircuitService loads
 * them in the browser: for the races without a screen (race-laps.spec.ts, the AIs'
 * bench: ai-bench.spec.ts)
 */

export interface NodeFs {
  readFileSync(path: string, encoding?: string): Uint8Array & string;
  writeFileSync(path: string, data: string): void;
  mkdirSync(path: string, options?: { recursive?: boolean }): void;
}
interface NodeZlib {
  inflateSync(data: Uint8Array): Uint8Array;
}

/** The node modules (the tests run in node): the assets read from the disk */
export async function node(): Promise<{ fs: NodeFs; zlib: NodeZlib }> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
  const zlib = (await import(
    /* @vite-ignore */ "node:zlib" as string
  )) as NodeZlib;
  return { fs, zlib };
}

const PNG_CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** A PNG's pixels (8 bits, not interlaced: the maps), RGBA as a canvas gives them */
function readPng(data: Uint8Array, zlib: NodeZlib) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let width = 0;
  let height = 0;
  let channels = 0;
  const parts: Uint8Array[] = [];
  for (let at = 8; at < data.length;) {
    const length = view.getUint32(at);
    const type = String.fromCodePoint(...data.subarray(at + 4, at + 8));
    const body = data.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      channels = PNG_CHANNELS[body[9]] ?? 0;
      if (body[8] !== 8 || !channels || body[12]) {
        throw new Error("PNG not read");
      }
    } else if (type === "IDAT") {
      parts.push(body);
    }
    at += 12 + length;
  }
  const packed = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  parts.reduce((at, part) => (packed.set(part, at), at + part.length), 0);
  const raw = zlib.inflateSync(packed);
  const stride = width * channels;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = y * (stride + 1) + 1;
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[row + x - channels] : 0;
      const b = y > 0 ? out[row - stride + x] : 0;
      const c = x >= channels && y > 0 ? out[row - stride + x - channels] : 0;
      out[row + x] = (raw[line + x] + unfilter(filter, a, b, c)) & 255;
    }
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  const grey = channels < 3;
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    pixels[i * 4] = out[p];
    pixels[i * 4 + 1] = out[grey ? p : p + 1];
    pixels[i * 4 + 2] = out[grey ? p : p + 2];
    pixels[i * 4 + 3] = channels === 4 ? out[p + 3] : 255;
  }
  return { width, height, pixels };
}

function unfilter(filter: number, a: number, b: number, c: number): number {
  switch (filter) {
    case 1:
      return a;
    case 2:
      return b;
    case 3:
      return (a + b) >> 1;
    case 4: {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      if (pa <= pb && pa <= pc) {
        return a;
      }
      return pb <= pc ? b : c;
    }
    default:
      return 0;
  }
}

/** The circuit as CircuitService loads it: grounds, grip, water, relief */
export async function loadCircuit(id: string): Promise<Circuit> {
  const { fs, zlib } = await node();
  const circuit = JSON.parse(
    fs.readFileSync(`src/assets/json/maps/${id}.json`, "utf8")
  ) as Circuit;
  const image = (path: string) => readPng(fs.readFileSync(`src/${path}`), zlib);
  const grounds = image(circuit.normales);
  circuit.width = grounds.width;
  circuit.height = grounds.height;
  circuit.mapGrounds = Array.from({ length: grounds.width }, (_, x) =>
    Array.from(
      { length: grounds.height },
      (_, y) => grounds.pixels[(y * grounds.width + x) * 4] / 255
    )
  );
  if (circuit.gripMap) {
    circuit.gripGrounds = new Uint8Array(grounds.width * grounds.height).map(
      (_, i) => grounds.pixels[i * 4 + 1]
    );
  }
  if (circuit.water) {
    const map = image(circuit.map);
    circuit.waterMap = computeWaterMap(
      map.pixels,
      map.width,
      map.height,
      circuit.water.colors,
      circuit.water.tolerance,
      circuit.mapGrounds
    );
  }
  if (circuit.heightmap) {
    const heights = image(circuit.heightmap);
    circuit.terrain = Terrain.fromHeightmap(
      heights.pixels,
      heights.width,
      heights.height,
      circuit.heightScale ?? 1,
      circuit.terrainCell,
      circuit.heightPrecise
    );
  }
  // (no item boxes: they only change the points)
  circuit.items = [];
  return circuit;
}
