import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  RenderTarget,
  Scene,
  SRGBColorSpace,
} from "three";
import { Kart3d, Kart3dLook } from "../../engine/kart3d/kart3d";
import {
  AnyRenderer,
  colorManaged,
  createRenderer,
} from "../../engine/render/renderer-factory";
import { RendererChoice } from "../../engine/render/renderer-choice";
import { SettingsService } from "../../shared/services/settings.service";

/** Where the camera looks from (3/4 front), and at */
const CAMERA = { x: 3.3, y: 1.7, z: 3.6, target: 0.55, fov: 26 };
/** Turntable: radians per second on its own, per pixel dragged, per key press */
const SPIN = 0.35;
const DRAG = 0.012;
const KEY_TURN = Math.PI / 4;

/** Lights shared by the showroom and the snapshots */
function light(scene: Scene) {
  scene.add(new HemisphereLight("#fff6ea", "#3a3050", 1.6));
  const sun = new DirectionalLight("#ffffff", 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
}

function placeCamera(camera: PerspectiveCamera) {
  camera.position.set(CAMERA.x, CAMERA.y, CAMERA.z);
  camera.lookAt(0, CAMERA.target, 0);
}

/**
 * The garage's showroom: the pilot in its vehicle in 3D, turning slowly on its
 * turntable; drag it or call `turn()` (Q / E) to look round. Rebuilt when the look
 * changes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-kart-showroom",
  template: `<canvas
    #canvas
    [class.ready]="ready()"
    (pointerdown)="grab($event)"
    (pointermove)="drag($event)"
    (pointerup)="release()"
    (pointercancel)="release()"></canvas>`,
  styles: `
    :host {
      display: block;
      position: relative;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: grab;
      opacity: 0;
      transition: opacity 0.25s ease;
      touch-action: none;
    }
    canvas.ready {
      opacity: 1;
    }
  `,
})
export class KartShowroomComponent {
  readonly look = input.required<Kart3dLook>();

  readonly ready = signal(false);
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  private readonly settings = inject(SettingsService);
  private renderer: AnyRenderer | null = null;
  private stopped = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(CAMERA.fov, 1, 0.1, 50);
  private kart: Kart3d | null = null;
  /** The look being built (a newer one wins) */
  private building = 0;
  private angle = -0.5;
  private target = this.angle;
  private dragX: number | null = null;
  private frame = 0;
  private last = 0;

  constructor() {
    light(this.scene);
    placeCamera(this.camera);
    afterNextRender(() => void this.start());
    effect(() => {
      const look = this.look();
      void this.build(look);
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** A quarter turn to the left (-1) or right (1) */
  turn(direction: -1 | 1) {
    this.target += direction * KEY_TURN;
  }

  grab(event: PointerEvent) {
    this.dragX = event.clientX;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  }

  drag(event: PointerEvent) {
    if (this.dragX === null) {
      return;
    }
    this.target += (event.clientX - this.dragX) * DRAG;
    this.angle = this.target;
    this.dragX = event.clientX;
  }

  release() {
    this.dragX = null;
  }

  private async build(look: Kart3dLook) {
    const id = ++this.building;
    const kart = await Kart3d.create(look);
    if (id !== this.building || !kart) {
      kart?.dispose();
      return;
    }
    if (this.kart) {
      this.scene.remove(this.kart.group);
      this.kart.dispose();
    }
    this.kart = kart;
    kart.group.rotation.y = this.angle;
    this.scene.add(kart.group);
    this.ready.set(true);
  }

  /** The renderer of the settings (initialised first, nothing drawn before) */
  private async start() {
    const canvas = this.canvas().nativeElement;
    const { renderer } = await createRenderer({
      choice: this.settings.value.renderer,
      canvas,
      antialias: true,
      alpha: true,
    });
    if (this.stopped) {
      renderer.dispose();
      return;
    }
    this.renderer = renderer;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.last = performance.now();
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.render(dt);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private render(dt: number) {
    const renderer = this.renderer;
    const canvas = renderer.domElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) {
      return;
    }
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    // on its own it turns slowly; a turn asked eases there
    if (this.dragX === null) {
      if (Math.abs(this.target - this.angle) > 0.002) {
        this.angle += (this.target - this.angle) * Math.min(1, dt * 6);
      } else {
        this.angle += SPIN * dt;
        this.target = this.angle;
      }
    }
    if (this.kart) {
      this.kart.group.rotation.y = this.angle;
      this.kart.update(dt, { speed: 0, steer: 0, boost: 0 });
    }
    colorManaged(() => renderer.render(this.scene, this.camera));
  }

  private stop() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    this.building++;
    this.kart?.dispose();
    this.kart = null;
    this.renderer?.dispose();
    this.renderer = null;
  }
}

// ---- still pictures (the options' previews) ----
// (drawn into a render target, read back asynchronously: a WebGPU canvas can't be
// read reliably by toDataURL)

let still: Promise<{
  renderer: AnyRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  target: RenderTarget;
  /** Rows read top first (WebGPU) or bottom first (the WebGL 2 backend) */
  topFirst: boolean;
}> | null = null;
const stills = new Map<string, Promise<string>>();
/** One snapshot at a time (the shared renderer, its target resized) */
let queue: Promise<unknown> = Promise.resolve();

/** The shared hidden renderer (made once, on the renderer setting's choice) */
function stillRenderer(choice: RendererChoice) {
  still ??= createRenderer({ choice, alpha: true }).then(
    ({ renderer, used }) => {
      renderer.outputColorSpace = SRGBColorSpace;
      const scene = new Scene();
      light(scene);
      const camera = new PerspectiveCamera(CAMERA.fov, 1, 0.1, 50);
      placeCamera(camera);
      const target = new RenderTarget(1, 1, { samples: 4 });
      return { renderer, scene, camera, target, topFirst: used === "webgpu" };
    }
  );
  return still;
}

/**
 * Pixels read from a render target (rgba, alpha premultiplied by the antialiasing's
 * resolve) as a data URL, the rows put top first
 */
export function pixelsToDataUrl(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  topFirst: boolean
): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return "";
  }
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const row = topFirst ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const from = (row * width + x) * 4;
      const to = (y * width + x) * 4;
      const alpha = pixels[from + 3];
      const scale = alpha > 0 ? 255 / alpha : 0;
      for (let c = 0; c < 3; c++) {
        image.data[to + c] = Math.min(
          255,
          Math.round(pixels[from + c] * scale)
        );
      }
      image.data[to + 3] = alpha;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * A still picture of a look (a data URL, cached), drawn by one shared hidden
 * renderer: the options' previews without a renderer each
 */
export function kartSnapshot(
  look: Kart3dLook,
  width = 240,
  height = 200,
  choice: RendererChoice = "auto"
): Promise<string> {
  const key = JSON.stringify([look, width, height]);
  if (!stills.has(key)) {
    const run = async () => {
      const kart = await Kart3d.create(look);
      if (!kart) {
        return "";
      }
      const { renderer, scene, camera, target, topFirst } =
        await stillRenderer(choice);
      const ratio = Math.min(2, window.devicePixelRatio);
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      target.setSize(w, h);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      kart.group.rotation.y = -0.5;
      scene.add(kart.group);
      // (the target as the output: the colors in the output's color space)
      renderer.setRenderTarget(target);
      renderer.setOutputRenderTarget(target);
      renderer.setClearColor(0x00_00_00, 0);
      renderer.clear();
      colorManaged(() => renderer.render(scene, camera));
      renderer.setOutputRenderTarget(null);
      renderer.setRenderTarget(null);
      scene.remove(kart.group);
      kart.dispose();
      const pixels = await renderer.readRenderTargetPixelsAsync(
        target,
        0,
        0,
        w,
        h
      );
      return pixelsToDataUrl(pixels, w, h, topFirst);
    };
    const next = queue.then(run, run);
    queue = next.catch(() => undefined);
    stills.set(key, next);
  }
  return stills.get(key);
}
