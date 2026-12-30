/*
 * Safari (iPad, iPhone, Mac) montre parfois du noir quand les images WebGPU s'empilent :
 * il affiche le canevas avant que la carte graphique ait fini de le dessiner (mesuré sur
 * iPad le 2026-12-30 : 23 flashs en 86 s, aucun ainsi). Ici, chaque image est dessinée à
 * part, puis recopiée sur l'écran une fois finie, deux au plus en cours de dessin.
 */

/** Images en cours de dessin au plus : une seule tombe à 15 images par seconde */
const DRAWING_MOST = 2;
/** Deux en cours de dessin et la dernière montrée */
const IMAGES = DRAWING_MOST + 1;

/** GPUTextureUsage : COPY_SRC, TEXTURE_BINDING, RENDER_ATTACHMENT */
const IMAGE_USAGE = 1 | 4 | 16;

/** (à une autre taille que l'écran, au changement de finesse : étirée) */
const COPY_WGSL = /* wgsl */ `
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;
struct Corner {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}
@vertex fn vs(@builtin(vertex_index) i: u32) -> Corner {
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2;
  return Corner(vec4f(p.x * 2 - 1, 1 - p.y * 2, 0, 1), p);
}
@fragment fn fs(corner: Corner) -> @location(0) vec4f {
  return vec4f(textureSampleLevel(image, smooth_, corner.uv, 0).rgb, 1);
}`;

// (le peu de WebGPU utilisé ici : ses types ne sont pas dans le projet)
interface GpuTexture {
  width: number;
  height: number;
  createView(): unknown;
  destroy(): void;
}
interface GpuPass {
  setPipeline(pipeline: unknown): void;
  setBindGroup(index: number, group: unknown): void;
  draw(vertices: number): void;
  end(): void;
}
interface GpuDevice {
  createShaderModule(descriptor: object): unknown;
  createRenderPipeline(descriptor: object): {
    getBindGroupLayout(index: number): unknown;
  };
  createSampler(descriptor: object): unknown;
  createBindGroup(descriptor: object): unknown;
  createTexture(descriptor: object): GpuTexture;
  createCommandEncoder(): {
    beginRenderPass(descriptor: object): GpuPass;
    finish(): unknown;
  };
  queue: {
    submit(commands: unknown[]): void;
    onSubmittedWorkDone(): Promise<unknown>;
  };
}
interface GpuCanvasContext {
  getCurrentTexture(): GpuTexture;
}

/** Ce qu'il faut d'un WebGPURenderer */
export interface FinishedFramesRenderer {
  domElement: { width: number; height: number };
  backend: unknown;
}

interface Image {
  texture: GpuTexture;
  group: unknown;
  drawing: boolean;
  /** Son rang ; la plus récente finie est montrée */
  rank: number;
}

/** Les navigateurs d'Apple : les seuls à montrer des images pas finies */
export function showsUnfinishedFrames(
  vendor = globalThis.navigator?.vendor ?? ""
): boolean {
  return vendor.startsWith("Apple");
}

export class FinishedFrames {
  private readonly images: Image[] = [];
  /** L'image où three dessine, à la place de l'écran */
  private target: Image | null = null;
  private shown: Image | null = null;
  private shownRank = 0;
  private shownSize = "";
  private rank = 0;
  private disposed = false;
  private readonly screen: () => GpuTexture;
  private readonly pipeline: ReturnType<GpuDevice["createRenderPipeline"]>;
  private readonly sampler: unknown;

  /** Null hors de WebGPU (en WebGL 2, le navigateur attend l'image) */
  static of(
    renderer: FinishedFramesRenderer,
    format = (
      globalThis.navigator as unknown as {
        gpu?: { getPreferredCanvasFormat(): string };
      }
    )?.gpu?.getPreferredCanvasFormat()
  ): FinishedFrames | null {
    const { isWebGPUBackend, device, context } = renderer.backend as {
      isWebGPUBackend?: boolean;
      device?: GpuDevice;
      context?: GpuCanvasContext;
    };
    return isWebGPUBackend && device && context && format
      ? new FinishedFrames(renderer, device, context, format)
      : null;
  }

  private constructor(
    private readonly renderer: FinishedFramesRenderer,
    private readonly device: GpuDevice,
    private readonly context: GpuCanvasContext,
    private readonly format: string
  ) {
    const module = device.createShaderModule({ code: COPY_WGSL });
    this.pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module, entryPoint: "vs" },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    });
    this.sampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
    });
    this.screen = context.getCurrentTexture.bind(context);
    context.getCurrentTexture = () => this.target?.texture ?? this.screen();
  }

  /**
   * À chaque image de l'écran : la dernière finie montrée. Faux tant que deux sont en
   * cours de dessin (rien à dessiner de plus pour l'instant)
   */
  next(): boolean {
    this.show();
    return this.images.filter((image) => image.drawing).length < DRAWING_MOST;
  }

  /** Dessine une image à part ; montrée par un prochain `next`, une fois finie */
  draw(render: () => void) {
    // (la taille du canevas vient de changer, il est vide : la dernière image dessus)
    if (this.shown && this.shownSize !== this.size()) {
      this.show();
    }
    const image = this.free();
    if (!image) {
      return;
    }
    image.drawing = true;
    image.rank = ++this.rank;
    this.target = image;
    try {
      render();
    } finally {
      this.target = null;
      const done = () => {
        image.drawing = false;
      };
      this.device.queue.onSubmittedWorkDone().then(done, done);
    }
  }

  dispose() {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.context.getCurrentTexture = this.screen;
    for (const image of this.images) {
      image.texture.destroy();
    }
    this.images.length = 0;
    this.shown = null;
  }

  private size(): string {
    const { width, height } = this.renderer.domElement;
    return `${width}x${height}`;
  }

  private show() {
    let last = this.shown;
    for (const image of this.images) {
      if (!image.drawing && image.rank > this.shownRank) {
        last = !last || image.rank > last.rank ? image : last;
      }
    }
    if (
      !last ||
      (last.rank === this.shownRank && this.shownSize === this.size())
    ) {
      return;
    }
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.screen().createView(),
          loadOp: "clear",
          storeOp: "store",
          clearValue: [0, 0, 0, 1],
        },
      ],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, last.group);
    pass.draw(3);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
    this.shown = last;
    this.shownRank = last.rank;
    this.shownSize = this.size();
  }

  /** Une image libre, à la taille du canevas (jamais celle montrée) */
  private free(): Image | null {
    const { width, height } = this.renderer.domElement;
    let image =
      this.images.find((one) => !one.drawing && one !== this.shown) ?? null;
    if (image?.texture.width === width && image.texture.height === height) {
      return image;
    }
    if (!image && this.images.length >= IMAGES) {
      return null;
    }
    const texture = this.device.createTexture({
      size: [width, height],
      format: this.format,
      usage: IMAGE_USAGE,
    });
    const group = this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: texture.createView() },
        { binding: 1, resource: this.sampler },
      ],
    });
    if (image) {
      image.texture.destroy();
      Object.assign(image, { texture, group });
    } else {
      image = { texture, group, drawing: false, rank: 0 };
      this.images.push(image);
    }
    return image;
  }
}
