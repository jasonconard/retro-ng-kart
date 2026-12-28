/**
 * Le test de performances : une image type (des couches de calculs par pixel, un nuage
 * de petits triangles), dessinée hors écran autant de fois qu'il tient en une seconde.
 * Sans three.js : la page du test se charge en un instant. WebGPU quand le navigateur
 * l'a, sinon WebGL 2. Ce qu'on en conseille : bench-advice.ts.
 */

export interface BenchResult {
  /** Une image type (ms) : moins, c'est mieux */
  frame: number;
  engine: "webgpu" | "webgl2";
}

const WIDTH = 1280;
const HEIGHT = 720;
/** Des triangles en bandes de brins, des couches sur tout l'écran */
const TRIANGLES = 60_000;
const LAYERS = 5;
/** La puce monte en fréquence ; puis la mesure (ms) */
const WARM = 260;
const MEASURE = 700;
/** Un lot d'images vise cette durée (ms) : l'attente de la fin ne compte plus */
const BATCH = 45;
const MOST = 64;
/** Le test entier, au plus (ms) : un pilote qui ne répond pas ne bloque personne */
const PATIENCE = 4000;

interface Bench {
  engine: BenchResult["engine"];
  /** Dessine tant d'images, résolue quand la puce a fini */
  draw(frames: number): Promise<void>;
  dispose(): void;
}

const NOISE_LOOP = 5;

const WGSL = `
struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f };
@vertex fn layer(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> Out {
  let p = vec2f(f32((v << 1u) & 2u), f32(v & 2u));
  return Out(vec4f(p * 2.0 - 1.0, 0.0, 1.0), p * 9.0 + f32(k) * 3.7);
}
@vertex fn blade(@builtin(vertex_index) v: u32) -> Out {
  let t = f32(v / 3u);
  let c = f32(v % 3u);
  let x = fract(t * 0.754877) * 2.0 - 1.0;
  let y = fract(t * 0.569840) * 2.0 - 1.0;
  let w = sin(t * 0.13 + c) * 0.004;
  return Out(vec4f(x + w + c * 0.003, y + select(0.0, 0.02, c == 1.0), 0.0, 1.0), vec2f(x, y));
}
fn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x),
    mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
@fragment fn shade(in: Out) -> @location(0) vec4f {
  var sum = 0.0; var p = in.uv; var a = 0.5;
  for (var o = 0; o < ${NOISE_LOOP}; o++) { sum += noise(p) * a; p = p * 2.03 + sum; a *= 0.5; }
  return vec4f(sum, sum * 0.7, 1.0 - sum, 0.3);
}
@fragment fn flat(in: Out) -> @location(0) vec4f { return vec4f(in.uv, 0.5, 0.3); }
`;

const GLSL_LAYER = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p * 9.0 + float(gl_InstanceID) * 3.7;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const GLSL_SHADE = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  float sum = 0.0, a = 0.5; vec2 p = uv;
  for (int o = 0; o < ${NOISE_LOOP}; o++) { sum += noise(p) * a; p = p * 2.03 + sum; a *= 0.5; }
  color = vec4(sum, sum * 0.7, 1.0 - sum, 0.3);
}`;
const GLSL_BLADE = `#version 300 es
out vec2 uv;
void main() {
  float t = float(gl_VertexID / 3), c = float(gl_VertexID % 3);
  float x = fract(t * 0.754877) * 2.0 - 1.0, y = fract(t * 0.569840) * 2.0 - 1.0;
  uv = vec2(x, y);
  gl_Position = vec4(x + sin(t * 0.13 + c) * 0.004 + c * 0.003,
    y + (c == 1.0 ? 0.02 : 0.0), 0.0, 1.0);
}`;
const GLSL_FLAT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
void main() { color = vec4(uv, 0.5, 0.3); }`;

/** Le peu de WebGPU qu'il faut (le projet n'en a pas les types) */
interface Pass {
  setPipeline(pipeline: unknown): void;
  draw(vertices: number, instances?: number): void;
  end(): void;
}
interface Device {
  createShaderModule(info: { code: string }): unknown;
  createTexture(info: object): { createView(): unknown; destroy(): void };
  createRenderPipelineAsync(info: object): Promise<unknown>;
  createCommandEncoder(): {
    beginRenderPass(info: object): Pass;
    finish(): unknown;
  };
  queue: {
    submit(list: unknown[]): void;
    onSubmittedWorkDone(): Promise<void>;
  };
  destroy(): void;
}
interface Gpu {
  requestAdapter(
    options?: object
  ): Promise<{ requestDevice(): Promise<Device> } | null>;
}

async function webgpuBench(): Promise<Bench | null> {
  const { gpu } = navigator as unknown as { gpu?: Gpu };
  const adapter = await gpu?.requestAdapter({
    powerPreference: "high-performance",
  });
  const device = await adapter?.requestDevice();
  if (!device) {
    return null;
  }
  const module = device.createShaderModule({ code: WGSL });
  const format = "rgba8unorm";
  const add = { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" };
  const pipeline = (vertex: string, fragment: string) =>
    device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module, entryPoint: vertex },
      fragment: {
        module,
        entryPoint: fragment,
        targets: [{ format, blend: { color: add, alpha: add } }],
      },
    });
  const [layer, blade] = await Promise.all([
    pipeline("layer", "shade"),
    pipeline("blade", "flat"),
  ]);
  // (16 : une cible de rendu)
  const target = device.createTexture({
    size: [WIDTH, HEIGHT],
    format,
    usage: 16,
  });
  const view = target.createView();
  return {
    engine: "webgpu",
    draw(frames) {
      const encoder = device.createCommandEncoder();
      for (let k = 0; k < frames; k++) {
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view,
              loadOp: "clear",
              storeOp: "store",
              clearValue: [0, 0, 0, 1],
            },
          ],
        });
        pass.setPipeline(layer);
        pass.draw(3, LAYERS);
        pass.setPipeline(blade);
        pass.draw(TRIANGLES * 3);
        pass.end();
      }
      device.queue.submit([encoder.finish()]);
      return device.queue.onSubmittedWorkDone();
    },
    dispose() {
      target.destroy();
      device.destroy();
    },
  };
}

function webglBench(): Bench | null {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const gl = canvas.getContext("webgl2", {
    powerPreference: "high-performance",
    antialias: false,
  });
  if (!gl) {
    return null;
  }
  const program = (vertex: string, fragment: string) => {
    const made = gl.createProgram();
    for (const [type, code] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null;
  };
  const layer = program(GLSL_LAYER, GLSL_SHADE);
  const blade = program(GLSL_BLADE, GLSL_FLAT);
  if (!layer || !blade) {
    return null;
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const pixel = new Uint8Array(4);
  return {
    engine: "webgl2",
    async draw(frames) {
      for (let k = 0; k < frames; k++) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(layer);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, LAYERS);
        gl.useProgram(blade);
        gl.drawArrays(gl.TRIANGLES, 0, TRIANGLES * 3);
      }
      // (lire un pixel attend la fin du dessin)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/**
 * Les lots dessinés pendant `time` ms : la durée d'une image, le meilleur lot (un à-coup
 * de l'appareil ne compte pas), et le lot suivant à la bonne taille
 */
async function run(
  bench: Pick<Bench, "draw">,
  time: number,
  frames: number,
  now: () => number
): Promise<{ frame: number; frames: number }> {
  const end = now() + time;
  let best = Infinity;
  let count = frames;
  do {
    const from = now();
    await bench.draw(count);
    const each = (now() - from) / count;
    best = Math.min(best, each);
    count = Math.max(1, Math.min(MOST, Math.round(BATCH / each)));
  } while (now() < end);
  return { frame: best, frames: count };
}

/** La mesure elle-même (à part, pour ses essais) */
export async function measure(
  bench: Pick<Bench, "draw">,
  now: () => number = () => performance.now()
): Promise<number> {
  const { frames } = await run(bench, WARM, 1, now);
  return (await run(bench, MEASURE, frames, now)).frame;
}

/** L'appareil mesuré ; null : rien ne dessine, ou il ne répond pas à temps */
export async function benchDevice(): Promise<BenchResult | null> {
  let bench: Bench | null = null;
  const late = new Promise<null>((done) => setTimeout(done, PATIENCE, null));
  const work = async (): Promise<BenchResult | null> => {
    bench = (await webgpuBench().catch(() => null)) ?? webglBench();
    return bench && { frame: await measure(bench), engine: bench.engine };
  };
  try {
    return await Promise.race([work().catch(() => null), late]);
  } finally {
    (bench as Bench | null)?.dispose();
  }
}
