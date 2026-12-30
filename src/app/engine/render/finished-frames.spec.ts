import { FinishedFrames, showsUnfinishedFrames } from "./finished-frames";

/** Une carte graphique de papier : ses images finies à la demande */
function fakeGpu() {
  const canvas = { width: 100, height: 50 };
  const screen = { name: "écran", createView: () => "écran" };
  const waiting: (() => void)[] = [];
  /** Les images montrées, dans l'ordre */
  const shown: number[] = [];
  const textures: { id: number; width: number; destroyed: boolean }[] = [];
  let group = 0;
  const device = {
    createShaderModule: () => ({}),
    createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
    createSampler: () => ({}),
    createBindGroup: ({ entries }: { entries: { resource: number }[] }) =>
      entries[0].resource,
    createTexture: ({ size }: { size: [number, number] }) => {
      const texture = {
        id: textures.length + 1,
        width: size[0],
        height: size[1],
        destroyed: false,
        createView: () => texture.id,
        destroy: () => {
          texture.destroyed = true;
        },
      };
      textures.push(texture);
      return texture;
    },
    createCommandEncoder: () => ({
      beginRenderPass: () => ({
        setPipeline: () => undefined,
        setBindGroup: (_: number, id: number) => {
          group = id;
        },
        draw: () => undefined,
        end: () => undefined,
      }),
      finish: () => group,
    }),
    queue: {
      submit: ([id]: number[]) => shown.push(id),
      onSubmittedWorkDone: () =>
        new Promise<void>((resolve) => waiting.push(resolve)),
    },
  };
  const context = { getCurrentTexture: () => screen as unknown };
  const renderer = {
    domElement: canvas,
    backend: { isWebGPUBackend: true, device, context },
  };
  const frames = FinishedFrames.of(renderer, "bgra8unorm") as FinishedFrames;
  /** Dessine une image ; la texture que three a reçue */
  const draw = () => {
    let got: unknown = null;
    frames.draw(() => {
      got = context.getCurrentTexture();
    });
    return got as { id: number } | null;
  };
  /** La carte graphique finit la plus ancienne image */
  const finish = async () => {
    waiting.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
  };
  return { canvas, screen, context, frames, textures, shown, draw, finish };
}

describe("FinishedFrames", () => {
  it("shows an image only once the GPU has finished it", async () => {
    const { frames, shown, draw, finish } = fakeGpu();
    expect(frames.next()).toBe(true);
    const image = draw();
    frames.next();
    expect(shown).toEqual([]);
    await finish();
    frames.next();
    expect(shown).toEqual([image?.id]);
    // (montrée une fois)
    frames.next();
    expect(shown).toHaveLength(1);
  });

  it("two images being drawn at most", async () => {
    const { frames, draw, finish } = fakeGpu();
    draw();
    expect(frames.next()).toBe(true);
    draw();
    expect(frames.next()).toBe(false);
    await finish();
    expect(frames.next()).toBe(true);
  });

  it("two finished together: the latest shown", async () => {
    const { frames, shown, draw, finish } = fakeGpu();
    draw();
    const latest = draw();
    await finish();
    await finish();
    frames.next();
    expect(shown).toEqual([latest?.id]);
  });

  it("three images for ever, the one on screen never drawn over", async () => {
    const { frames, textures, shown, draw, finish } = fakeGpu();
    for (let k = 0; k < 20; k++) {
      while (frames.next()) {
        expect(draw()?.id).not.toBe(shown.at(-1));
      }
      await finish();
    }
    expect(textures).toHaveLength(3);
    expect(shown.length).toBeGreaterThan(15);
  });

  it("the canvas resized (emptied): the last image back on it at once", async () => {
    const { canvas, frames, textures, shown, draw, finish } = fakeGpu();
    const first = draw();
    await finish();
    frames.next();
    canvas.width = 80;
    draw();
    expect(shown).toEqual([first?.id, first?.id]);
    expect(textures.at(-1).width).toBe(80);
  });

  it("a failed drawing gives the screen back", () => {
    const { context, frames, screen } = fakeGpu();
    expect(() =>
      frames.draw(() => {
        throw new Error("dessin");
      })
    ).toThrow("dessin");
    expect(context.getCurrentTexture()).toBe(screen);
  });

  it("disposed: its images let go, the screen given back", async () => {
    const { context, frames, screen, textures, draw } = fakeGpu();
    draw();
    frames.dispose();
    expect(textures.every(({ destroyed }) => destroyed)).toBe(true);
    expect(context.getCurrentTexture()).toBe(screen);
  });

  it("none on the WebGL 2 backend", () => {
    const renderer = { domElement: { width: 1, height: 1 }, backend: {} };
    expect(FinishedFrames.of(renderer, "bgra8unorm")).toBeNull();
  });

  it("Apple's browsers only", () => {
    expect(showsUnfinishedFrames("Apple Computer, Inc.")).toBe(true);
    expect(showsUnfinishedFrames("Google Inc.")).toBe(false);
    expect(showsUnfinishedFrames("")).toBe(false);
  });
});
