import {
  BufferAttribute,
  BufferGeometry,
  ColorManagement,
  Points,
  PointsMaterial,
  Scene,
} from "three";
import {
  adaptPointsForWebGPU,
  colorManaged,
  createRenderer,
  deviceBack,
  rendererLoaders,
  ThreeWebGPUModule,
} from "./renderer-factory";
import { rendererUsed } from "./renderer-choice";

/** A WebGPURenderer stand-in (jsdom has neither WebGPU nor WebGL) */
class FakeWebGPURenderer {
  static backend: { isWebGPUBackend?: boolean; isWebGLBackend?: boolean } = {
    isWebGPUBackend: true,
  };
  static fail = false;
  /** La carte graphique du prochain rendu, sa perte */
  static device: { lost: Promise<unknown>; destroy: () => void } | null = null;
  static made: FakeWebGPURenderer[] = [];
  readonly backend = {
    ...FakeWebGPURenderer.backend,
    device: FakeWebGPURenderer.device,
  };
  onDeviceLost: (info: { api: string; message: string }) => void = () =>
    undefined;
  readonly dispose = vi.fn();
  constructor(readonly parameters: { forceWebGL?: boolean }) {
    FakeWebGPURenderer.made.push(this);
  }
  async init() {
    if (FakeWebGPURenderer.fail && !this.parameters.forceWebGL) {
      throw new Error("no adapter");
    }
    return this;
  }
}

describe("createRenderer", () => {
  const original = { ...rendererLoaders };
  let adapter: boolean;

  beforeEach(() => {
    adapter = true;
    FakeWebGPURenderer.backend = { isWebGPUBackend: true };
    FakeWebGPURenderer.fail = false;
    FakeWebGPURenderer.device = null;
    FakeWebGPURenderer.made = [];
    rendererUsed.set(null);
    rendererLoaders.adapter = vi.fn(async () => adapter);
    rendererLoaders.webgpu = vi.fn(async () => ({
      WebGPURenderer: FakeWebGPURenderer,
    })) as unknown as typeof rendererLoaders.webgpu;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    Object.assign(rendererLoaders, original);
    vi.restoreAllMocks();
  });

  it("auto: WebGPU where the browser gives an adapter", async () => {
    const created = await createRenderer({ choice: "auto", alpha: true });
    expect(created.used).toBe("webgpu");
    expect(rendererUsed()).toBe("webgpu");
    expect(
      (created.renderer as unknown as FakeWebGPURenderer).parameters
    ).toEqual({ alpha: true });
  });

  it("auto: the WebGL 2 backend without an adapter", async () => {
    adapter = false;
    FakeWebGPURenderer.backend = { isWebGLBackend: true };
    const created = await createRenderer({ choice: "auto" });
    expect(created.used).toBe("webgl2");
    expect(
      (created.renderer as unknown as FakeWebGPURenderer).parameters
    ).toEqual({ forceWebGL: true });
  });

  it("webgl2: the WebGL 2 backend forced, no adapter asked", async () => {
    FakeWebGPURenderer.backend = { isWebGLBackend: true };
    const created = await createRenderer({ choice: "webgl2" });
    expect(rendererLoaders.adapter).not.toHaveBeenCalled();
    expect(
      (created.renderer as unknown as FakeWebGPURenderer).parameters
    ).toEqual({ forceWebGL: true });
    expect(rendererUsed()).toBe("webgl2");
  });

  it("webgpu: forced, no adapter asked (three falls back by itself)", async () => {
    const created = await createRenderer({ choice: "webgpu" });
    expect(created.used).toBe("webgpu");
    expect(rendererLoaders.adapter).not.toHaveBeenCalled();
  });

  it("passes the WebGL 2 backend and the GPU's timer on", async () => {
    const { renderer } = await createRenderer({
      choice: "webgpu",
      forceWebGL: true,
      trackTimestamp: true,
      stencil: true,
    });
    expect((renderer as unknown as FakeWebGPURenderer).parameters).toEqual({
      stencil: true,
      forceWebGL: true,
      trackTimestamp: true,
    });
  });

  it("WebGPU failing to start: made again on the WebGL 2 backend", async () => {
    FakeWebGPURenderer.fail = true;
    const created = await createRenderer({ choice: "webgpu" });
    expect(FakeWebGPURenderer.made).toHaveLength(2);
    expect(FakeWebGPURenderer.made[0].dispose).toHaveBeenCalled();
    expect(
      (created.renderer as unknown as FakeWebGPURenderer).parameters
    ).toEqual({ forceWebGL: true });
  });

  it("passes a device lost on", async () => {
    const lost = vi.fn();
    const { renderer } = await createRenderer({
      choice: "webgpu",
      onDeviceLost: lost,
    });
    (renderer as unknown as FakeWebGPURenderer).onDeviceLost({
      api: "WebGPU",
      message: "gone",
    });
    expect(lost).toHaveBeenCalledWith("gone");
  });

  describe("the device destroyed (Safari's reason, silenced by three)", () => {
    let lose: (info: { reason: string; message: string }) => void;
    let destroy: ReturnType<typeof vi.fn<() => void>>;
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    const leave = (persisted: boolean) =>
      window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted }));

    beforeEach(() => {
      destroy = vi.fn<() => void>();
      FakeWebGPURenderer.device = {
        lost: new Promise((resolve) => (lose = resolve)),
        destroy,
      };
    });

    it("by the browser: passed on, the renderer drawing no more", async () => {
      const lost = vi.fn();
      const { renderer } = await createRenderer({
        choice: "webgpu",
        onDeviceLost: lost,
      });
      lose({ reason: "destroyed", message: "" });
      await settle();
      expect(lost).toHaveBeenCalledTimes(1);
      expect(renderer).toMatchObject({ _isDeviceLost: true });
    });

    it("by our own dispose: nothing said", async () => {
      const lost = vi.fn();
      const { renderer } = await createRenderer({
        choice: "webgpu",
        onDeviceLost: lost,
      });
      renderer.dispose();
      lose({ reason: "destroyed", message: "" });
      await settle();
      expect(lost).not.toHaveBeenCalled();
    });

    it("another reason: left to three, not said twice", async () => {
      const lost = vi.fn();
      await createRenderer({ choice: "webgpu", onDeviceLost: lost });
      lose({ reason: "unknown", message: "gone" });
      await settle();
      expect(lost).not.toHaveBeenCalled();
    });

    it("the page left: its memory given back, not when kept for a return", async () => {
      const lost = vi.fn();
      const { renderer } = await createRenderer({
        choice: "webgpu",
        onDeviceLost: lost,
      });
      leave(true);
      expect(destroy).not.toHaveBeenCalled();
      leave(false);
      expect(destroy).toHaveBeenCalledTimes(1);
      lose({ reason: "destroyed", message: "" });
      await settle();
      expect(lost).not.toHaveBeenCalled();
      renderer.dispose();
      leave(false);
      expect(destroy).toHaveBeenCalledTimes(1);
    });
  });
});

describe("deviceBack", () => {
  const original = { ...rendererLoaders };

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    vi.useRealTimers();
    Object.assign(rendererLoaders, original);
  });

  /** Refusée `times` fois, puis donnée */
  const refused = (times: number) => {
    let asked = 0;
    const device = vi.fn(async () => ++asked > times);
    rendererLoaders.device = device;
    return device;
  };

  it("asks again until the browser gives the device back", async () => {
    const device = refused(3);
    const back = deviceBack(8000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await back).toBe(true);
    expect(device).toHaveBeenCalledTimes(4);
  });

  it("gives up after its wait", async () => {
    refused(Infinity);
    const back = deviceBack(2000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await back).toBe(false);
  });

  it("no WebGPU in this browser: no wait", async () => {
    const device = vi.fn(async () => null);
    rendererLoaders.device = device;
    expect(await deviceBack(8000)).toBe(false);
    expect(device).toHaveBeenCalledTimes(1);
  });
});

describe("colorManaged", () => {
  it("turns three's color management on for the render, then back as it was", () => {
    const was = ColorManagement.enabled;
    ColorManagement.enabled = false;
    try {
      expect(colorManaged(() => ColorManagement.enabled)).toBe(true);
      expect(ColorManagement.enabled).toBe(false);
      expect(() =>
        colorManaged(() => {
          throw new Error("lost");
        })
      ).toThrow("lost");
      expect(ColorManagement.enabled).toBe(false);
    } finally {
      ColorManagement.enabled = was;
    }
  });
});

describe("adaptPointsForWebGPU", () => {
  it("draws the big points as instanced sprites, undone after", async () => {
    const webgpu = (await import("three/webgpu")) as ThreeWebGPUModule;
    const scene = new Scene();
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(12 * 3), 3)
    );
    const material = new PointsMaterial({ size: 0.28, transparent: true });
    const points = new Points(geometry, material);
    scene.add(points);

    const undo = adaptPointsForWebGPU(scene, webgpu);
    expect(material.visible).toBe(false);
    const sprite = points.children[0] as InstanceType<typeof webgpu.Sprite>;
    expect(sprite.count).toBe(12);
    expect(sprite.material).toBeInstanceOf(webgpu.PointsNodeMaterial);
    expect((sprite.material as unknown as PointsMaterial).size).toBe(0.28);

    // (adapted once only)
    adaptPointsForWebGPU(scene, webgpu);
    expect(points.children).toHaveLength(1);

    undo();
    expect(material.visible).toBe(true);
    expect(points.children).toHaveLength(0);
  });

  it("follows the points' look, draw range and colors", async () => {
    const webgpu = (await import("three/webgpu")) as ThreeWebGPUModule;
    const scene = new Scene();
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(20 * 3), 3)
    );
    geometry.setAttribute(
      "color",
      new BufferAttribute(new Float32Array(20 * 3), 3)
    );
    const material = new PointsMaterial({
      size: 26,
      vertexColors: true,
      transparent: true,
      alphaTest: 0.3,
    });
    const points = new Points(geometry, material);
    scene.add(points);
    adaptPointsForWebGPU(scene, webgpu);
    const sprite = points.children[0] as InstanceType<typeof webgpu.Sprite>;
    const node = sprite.material as unknown as PointsMaterial & {
      colorNode: unknown;
    };
    expect(node.alphaTest).toBe(0.3);
    expect(node.colorNode).not.toBeNull();

    geometry.setDrawRange(0, 7);
    material.opacity = 0.4;
    material.color.setHex(0xff_00_00);
    sprite.onBeforeRender(
      ...([] as unknown as Parameters<typeof sprite.onBeforeRender>)
    );
    expect(sprite.count).toBe(7);
    expect(node.opacity).toBe(0.4);
    expect(node.color.getHex()).toBe(0xff_00_00);
  });
});
