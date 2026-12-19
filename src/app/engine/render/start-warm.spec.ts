import { Mesh, PerspectiveCamera, Scene } from "three";
import { warmBeforeStart } from "./start-warm";
import type { AnyRenderer } from "./renderer-factory";

/** A renderer whose compiling ends when the test says */
function fakeRenderer(compiled: Promise<void>) {
  const seen: { visible: boolean }[] = [];
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget: () => undefined,
    compileAsync: (scene: Scene) => {
      scene.traverse((child) => seen.push({ visible: child.visible }));
      return compiled;
    },
  } as unknown as AnyRenderer;
  return { renderer, seen };
}

describe("the race's programs before its countdown", () => {
  afterEach(() => vi.useRealTimers());

  it("compiles everything, the hidden objects too, then puts them back", async () => {
    const scene = new Scene();
    const hidden = new Mesh();
    hidden.visible = false;
    scene.add(hidden);
    const { renderer, seen } = fakeRenderer(Promise.resolve());
    const done = await warmBeforeStart(
      renderer,
      scene,
      new PerspectiveCamera(),
      4000
    );
    expect(done).toBe(true);
    expect(seen.every((child) => child.visible)).toBe(true);
    expect(hidden.visible).toBe(false);
  });

  it("starts anyway when the compiling lasts", async () => {
    vi.useFakeTimers();
    const { renderer } = fakeRenderer(new Promise(() => undefined));
    const done = warmBeforeStart(
      renderer,
      new Scene(),
      new PerspectiveCamera(),
      4000
    );
    await vi.advanceTimersByTimeAsync(4000);
    expect(await done).toBe(false);
  });
});
