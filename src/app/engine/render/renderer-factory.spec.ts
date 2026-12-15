import {
  BufferAttribute,
  BufferGeometry,
  Points,
  PointsMaterial,
  Scene,
  WebGLRenderer,
} from "three";
import {
  adaptPointsForWebGPU,
  createRenderer,
  rendererLoaders,
  ThreeWebGPUModule,
  wantsWebGPU,
} from "./renderer-factory";
import { rendererUsed } from "./renderer-choice";

/** A WebGPURenderer stand-in (jsdom has neither WebGPU nor WebGL) */
class FakeWebGPURenderer {
  static backend: { isWebGPUBackend?: boolean; isWebGLBackend?: boolean } = {
    isWebGPUBackend: true,
  };
  static fail = false;
  readonly backend = FakeWebGPURenderer.backend;
  onDeviceLost: (info: { api: string; message: string }) => void = () =>
    undefined;
  readonly dispose = vi.fn();
  constructor(readonly parameters: object) {}
  async init() {
    if (FakeWebGPURenderer.fail) {
      throw new Error("no adapter");
    }
    return this;
  }
}

describe("createRenderer", () => {
  const original = { ...rendererLoaders };
  const webgl = { isWebGLRenderer: true } as unknown as WebGLRenderer;
  let hasGpu: boolean;

  beforeEach(() => {
    hasGpu = false;
    FakeWebGPURenderer.backend = { isWebGPUBackend: true };
    FakeWebGPURenderer.fail = false;
    rendererUsed.set(null);
    rendererLoaders.hasWebGPU = () => hasGpu;
    rendererLoaders.webgl = vi.fn(() => webgl);
    rendererLoaders.webgpu = vi.fn(async () => ({
      WebGPURenderer: FakeWebGPURenderer,
    })) as unknown as typeof rendererLoaders.webgpu;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    Object.assign(rendererLoaders, original);
    vi.restoreAllMocks();
  });

  it("draws with WebGL by default, without loading three/webgpu", async () => {
    const created = await createRenderer({ choice: "webgl", alpha: true });
    expect(created.renderer).toBe(webgl);
    expect(created.used).toBe("webgl");
    expect(rendererLoaders.webgl).toHaveBeenCalledWith({ alpha: true });
    expect(rendererLoaders.webgpu).not.toHaveBeenCalled();
    expect(rendererUsed()).toBe("webgl");
  });

  it("auto: WebGL where the browser has no navigator.gpu", async () => {
    expect(wantsWebGPU("auto")).toBe(false);
    const created = await createRenderer({ choice: "auto" });
    expect(created.used).toBe("webgl");
    expect(rendererLoaders.webgpu).not.toHaveBeenCalled();
  });

  it("auto: WebGPU where the browser has it", async () => {
    hasGpu = true;
    const created = await createRenderer({ choice: "auto" });
    expect(created.used).toBe("webgpu");
    expect(created.renderer).toBeInstanceOf(FakeWebGPURenderer);
    expect(created.webgpu).not.toBeNull();
  });

  it("WebGPU without navigator.gpu: its WebGL 2 backend, told", async () => {
    FakeWebGPURenderer.backend = { isWebGLBackend: true };
    const created = await createRenderer({ choice: "webgpu" });
    expect(created.used).toBe("webgpu-gl");
    expect(rendererUsed()).toBe("webgpu-gl");
  });

  it("WebGPU failing to start: WebGL instead", async () => {
    FakeWebGPURenderer.fail = true;
    const created = await createRenderer({ choice: "webgpu" });
    expect(created.renderer).toBe(webgl);
    expect(created.used).toBe("webgl");
    expect(created.webgpu).toBeNull();
  });

  it("three/webgpu failing to load: WebGL instead", async () => {
    rendererLoaders.webgpu = () => Promise.reject(new Error("offline"));
    const created = await createRenderer({ choice: "webgpu" });
    expect(created.used).toBe("webgl");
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

    undo();
    expect(material.visible).toBe(true);
    expect(points.children).toHaveLength(0);
  });
});
