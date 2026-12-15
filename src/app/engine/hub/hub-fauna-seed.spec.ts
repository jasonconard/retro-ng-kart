import { ShaderMaterial, WebGLRenderTarget } from "three";
import { afterEach, describe, expect, it } from "vitest";
import {
  FaunaSeedReader,
  faunaSeedGuess,
  faunaSeedOfPixel,
} from "./hub-fauna-track";
import { HubRenderer, setHubNodes } from "./hub-node-materials";
import { HUB_NODE_MATERIALS } from "./tsl/hub-materials.tsl";

/** A small deterministic random (the same inputs each run) */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) >>> 0;
    return s / 2 ** 32;
  };
}

/** The shaders' fragment (GLSL and TSL alike), in 32-bit floats: a seed's 3 bytes */
function seedBytes(seed: number): [number, number, number] {
  const f = Math.fround;
  let v = f(f(Math.min(Math.max(seed, 0), 0.999_999_94)) * 256);
  const r = Math.floor(v);
  v = f(f(v - r) * 256);
  const g = Math.floor(v);
  const b = Math.floor(f(f(v - g) * 256));
  return [r, g, b];
}

/** A WebGLRenderer as the reader uses it, its pixel the GPU's (bytes given) */
function fakeWebGL(bytes: () => [number, number, number]) {
  const calls: string[] = [];
  let target: unknown = null;
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => {
      calls.push(next ? "target" : "screen");
      target = next;
    },
    render: () => calls.push("render"),
    readRenderTargetPixels: (
      from: unknown,
      _x: number,
      _y: number,
      _w: number,
      _h: number,
      out: Uint8Array
    ) => {
      expect(from).toBeInstanceOf(WebGLRenderTarget);
      calls.push("read");
      out.set([...bytes(), 255]);
    },
  };
  return { renderer: renderer as unknown as HubRenderer, calls };
}

/** A node renderer (WebGPURenderer) as the reader uses it: its reads asynchronous */
function fakeNodes(bytes: () => [number, number, number]) {
  const calls: string[] = [];
  let target: unknown = null;
  const renderer = {
    isWebGPURenderer: true,
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => {
      target = next;
    },
    render: () => calls.push("render"),
    readRenderTargetPixelsAsync: () => {
      calls.push("read");
      const pixel = new Uint8Array([...bytes(), 255]);
      return Promise.resolve(pixel);
    },
  };
  return { renderer: renderer as unknown as HubRenderer, calls };
}

describe("FaunaSeedReader: the creatures' seeds", () => {
  afterEach(() => setHubNodes(null));

  it("keeps the WebGL path as it was (its GLSL, a synchronous read)", () => {
    const reader = new FaunaSeedReader();
    const quad = (reader as unknown as { quad: { material: ShaderMaterial } })
      .quad;
    expect(quad.material).toBeInstanceOf(ShaderMaterial);
    expect(quad.material.vertexShader).toContain(
      "return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);"
    );
    expect(quad.material.vertexShader).toContain(
      "vSeed = hubWindHash(floor(uFoot));"
    );
    const next = random(7);
    let bytes: [number, number, number] = [0, 0, 0];
    const { renderer, calls } = fakeWebGL(() => bytes);
    for (let k = 0; k < 2000; k++) {
      bytes = [
        Math.floor(next() * 256),
        Math.floor(next() * 256),
        Math.floor(next() * 256),
      ];
      const [r, g, b] = bytes;
      // (the reader's former expression, bit for bit)
      expect(reader.read(renderer, next() * 30_000, -next() * 30_000)).toBe(
        (r + (g + b / 256) / 256) / 256
      );
    }
    expect(calls.slice(0, 4)).toEqual(["target", "render", "read", "screen"]);
  });

  it("decodes the shaders' 24 bits to the seed (10 000 seeds)", () => {
    const next = random(11);
    for (let k = 0; k < 10_000; k++) {
      const seed = Math.fround(next());
      const [r, g, b] = seedBytes(seed);
      const read = faunaSeedOfPixel(r, g, b);
      expect(Math.abs(read - seed)).toBeLessThan(2 ** -23);
      // (read again: the very same bytes)
      expect(seedBytes(read)).toEqual([r, g, b]);
    }
  });

  it("gives the node renderer exactly the WebGL path's seeds for the GPU's pixels", async () => {
    setHubNodes(HUB_NODE_MATERIALS);
    const next = random(23);
    const feet = Array.from({ length: 500 }, () => [
      next() * 30_000,
      -next() * 30_000,
    ]);
    // (the GPU's hash, whatever it is: the same pixel drawn for a foot by either path)
    const gpu = new Map(
      feet.map(([x, y]) => [`${Math.floor(x)},${Math.floor(y)}`, next()])
    );
    let foot = "";
    const pixel = () => seedBytes(gpu.get(foot) ?? 0);
    const webgl = fakeWebGL(pixel);
    const nodes = fakeNodes(pixel);
    const glReader = new FaunaSeedReader();
    const nodeReader = new FaunaSeedReader();
    for (const [x, y] of feet) {
      foot = `${Math.floor(x)},${Math.floor(y)}`;
      const expected = glReader.read(webgl.renderer, x, y);
      let later: number | null = null;
      const now = nodeReader.read(nodes.renderer, x, y, (seed) => {
        later = seed;
      });
      // (at once: the CPU's guess; the GPU's a little later)
      expect(now).toBe(faunaSeedGuess(x, y));
      await Promise.resolve();
      await Promise.resolve();
      expect(later).toBe(expected);
      // (kept: read at once the next time, nothing drawn again)
      const draws = nodes.calls.length;
      expect(nodeReader.read(nodes.renderer, x, y)).toBe(expected);
      expect(await nodeReader.seedOf(nodes.renderer, x, y)).toBe(expected);
      expect(nodes.calls.length).toBe(draws);
    }
  });

  it("can't trust a CPU sine: one rounding of it changes the seed", () => {
    // The hash amplifies sin() 43 758 times: a GPU's sine a single float32 step off
    // (GLSL leaves its precision to the driver; real GPUs are often further off on
    // such big arguments) changes more than half the seeds: hence the GPU read
    const next = random(5);
    let changed = 0;
    const count = 1000;
    for (let k = 0; k < count; k++) {
      const x = Math.floor(next() * 30_000);
      const y = Math.floor(-next() * 30_000);
      const f = Math.fround;
      const dot = f(f(x * f(127.1)) + f(y * f(311.7)));
      const sine = f(Math.sin(dot));
      const step = 2 ** (Math.floor(Math.log2(Math.abs(sine))) - 23);
      const seedOf = (s: number) => {
        const v = f(f(s) * f(43_758.5453));
        return v - Math.floor(v);
      };
      if (seedOf(sine) !== seedOf(sine + step)) {
        changed++;
      }
    }
    expect(changed).toBeGreaterThan(count * 0.5);
  });
});
