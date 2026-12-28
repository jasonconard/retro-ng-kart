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
  untracked,
  viewChild,
} from "@angular/core";
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
} from "three";
import { Kart3d, Kart3dLook, PilotDetail } from "../../engine/kart3d/kart3d";
import {
  buildBacklight,
  buildPodium,
  buildRoom,
  disposeStage,
  lightOf,
} from "./garage-stage";
import {
  AnyRenderer,
  colorManaged,
  createRenderer,
} from "../../engine/render/renderer-factory";
import { SettingsService } from "../../shared/services/settings.service";

/** The camera's field of view (degrees) */
const FOV = 26;
/** Radians per pixel dragged, per key press; idle, it sways this much, this fast */
const DRAG = 0.012;
const KEY_TURN = Math.PI / 4;
const TURN = Math.PI * 2;
const SWAY = 0.09;
const SWAY_SPEED = 0.5;
/** The kart still not there after this long (ms): it says so */
const PATIENCE = 250;
/** The finest models not there after this long (ms): the island's meanwhile */
const SLOW = 120;
/** The one accessory that stands over the pilot */
const UMBRELLA = "parapluie";
/** A silhouette's colour */
const SHADE = "#050c15";

/** What the camera looks at: one pose per part of the garage */
export type ShowroomPose =
  "face" | "bust" | "whole" | "side" | "wheel" | "back" | "front" | "engine";

interface PoseView {
  /** The kart turned (degrees, 0: facing us), the camera above (degrees) */
  yaw: number;
  pitch: number;
  /** The height seen (m), centred on the pilot's head + `up`; none: the whole kart */
  tall?: number;
  up?: number;
}

const POSES: Record<ShowroomPose, PoseView> = {
  face: { yaw: -24, pitch: 5, tall: 1.12, up: 0.17 },
  bust: { yaw: -28, pitch: 7, tall: 1.6, up: -0.08 },
  whole: { yaw: -36, pitch: 13 },
  side: { yaw: -58, pitch: 26 },
  wheel: { yaw: -66, pitch: 5, tall: 1.15 },
  back: { yaw: 155, pitch: 17 },
  front: { yaw: -28, pitch: 11 },
  engine: { yaw: 158, pitch: 14 },
};

function light(scene: Scene) {
  scene.add(new HemisphereLight("#fff6ea", "#3a3050", 1.6));
  const sun = new DirectionalLight("#ffffff", 2.2);
  sun.position.set(-1.6, 6, 4.6);
  scene.add(sun);
}

/**
 * The garage's showroom: the pilot in its vehicle in 3D on its podium, seen as `pose`
 * asks; drag it or call `turn()` (Q / E) to look round. Rebuilt when the look changes.
 * `room`: the garage in 3D around it (the strong devices); `shadow`: a silhouette.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-kart-showroom",
  template: `<canvas
    #canvas
    [class.ready]="drawn()"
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
      touch-action: pan-y;
    }
    canvas.ready {
      opacity: 1;
    }
    canvas:active {
      cursor: grabbing;
    }
  `,
})
export class KartShowroomComponent {
  readonly look = input.required<Kart3dLook>();
  readonly pose = input<ShowroomPose>("whole");
  readonly shadow = input(false);
  readonly room = input(false);
  /** The spectral lantern hung out, lit (unless the look hides it) */
  readonly lantern = input(false);
  /** The island's own models (already loaded), shown while the finest load */
  readonly detail = input<PilotDetail>("full");

  /** The first picture is drawn */
  readonly drawn = signal(false);
  /** The kart asked is not on the podium yet, and it shows */
  readonly waiting = signal(true);
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  private readonly settings = inject(SettingsService);
  private renderer: AnyRenderer | null = null;
  private stopped = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  private readonly podium = buildPodium();
  private readonly backlight = buildBacklight();
  private walls: Group | null = null;
  private kart: Kart3d | null = null;
  private readonly shade = new MeshBasicMaterial({ color: lightOf(SHADE) });
  /** The look being built (a newer one wins) */
  private building = 0;
  private patience: ReturnType<typeof setTimeout> | undefined;
  /** The kart's turn from its pose (dragged, Q / E), easing to `target` */
  private angle = 0;
  private target = 0;
  private yaw = (POSES.whole.yaw * Math.PI) / 180;
  private dragX: number | null = null;
  private frame = 0;
  private last = 0;
  private time = 0;
  /** What the camera frames, eased: its middle, the height seen, how high it is */
  private readonly eye = {
    x: 0,
    y: 0.7,
    z: 0,
    tall: 2.4,
    wide: 2.6,
    pitch: 0.2,
  };
  private placed = false;
  private readonly head = new Vector3(0, 0.95, -0.2);

  constructor() {
    light(this.scene);
    this.backlight.visible = false;
    this.scene.add(this.podium, this.backlight);
    afterNextRender(() => void this.start());
    effect(() => {
      const look = this.look();
      const shadow = this.shadow();
      untracked(() => void this.build(look, shadow));
    });
    effect(() => {
      this.pose();
      // (another part looked at: back to its own angle, the short way round)
      this.target = Math.round(this.target / TURN) * TURN;
    });
    effect(() => {
      const room = this.room();
      if (room && !this.walls) {
        this.walls = buildRoom();
        this.scene.add(this.walls);
      } else if (!room && this.walls) {
        this.scene.remove(this.walls);
        disposeStage(this.walls);
        this.walls = null;
      }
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

  /**
   * The finest models; those not loaded yet and slow to come: the island's own lighter
   * ones meanwhile (already there), swapped when the finest are ready.
   */
  private async build(look: Kart3dLook, shadow: boolean) {
    const id = ++this.building;
    clearTimeout(this.patience);
    this.patience = setTimeout(() => this.waiting.set(true), PATIENCE);
    const island = this.detail();
    let fine = false;
    const finest = Kart3d.create(look, "full").then((kart) => {
      fine = true;
      return kart;
    });
    if (island !== "full") {
      await Promise.race([
        finest,
        new Promise((resolve) => setTimeout(resolve, SLOW)),
      ]);
      if (!fine && id === this.building) {
        const light = await Kart3d.create(look, island);
        // (the finest came first, after all)
        if (fine) {
          light?.dispose();
        } else {
          await this.present(id, light, shadow);
        }
      }
    }
    await this.present(id, await finest, shadow);
  }

  /** This kart on the podium, if it is still the one asked */
  private async present(id: number, kart: Kart3d | null, shadow: boolean) {
    if (id !== this.building || !kart) {
      kart?.dispose();
      return;
    }
    if (shadow) {
      this.darken(kart);
    }
    // (its shaders made before it shows: no frame lost on the way)
    await this.renderer
      ?.compileAsync(kart.group, this.camera, this.scene)
      .catch(() => undefined);
    if (id !== this.building) {
      kart.dispose();
      return;
    }
    clearTimeout(this.patience);
    this.clear();
    this.kart = kart;
    this.backlight.visible = shadow;
    kart.group.updateWorldMatrix(true, true);
    kart.headAt(this.head);
    this.scene.add(kart.group);
    this.waiting.set(false);
  }

  /** The kart taken off the podium */
  private clear() {
    if (this.kart) {
      this.scene.remove(this.kart.group);
      this.kart.dispose();
      this.kart = null;
    }
  }

  /** A surprise: its outline only, nothing lit */
  private darken(kart: Kart3d) {
    kart.group.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) {
        return;
      }
      const see = Array.isArray(mesh.material)
        ? mesh.material[0]
        : mesh.material;
      if (see.transparent) {
        // (the soft shadow, the glows)
        mesh.layers.disableAll();
        return;
      }
      for (const own of [mesh.material].flat()) {
        own.dispose();
      }
      mesh.material = this.shade.clone();
    });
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
    const renderer = this.renderer!;
    const canvas = renderer.domElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) {
      return;
    }
    const ratio = renderer.getPixelRatio();
    if (
      canvas.width !== Math.floor(w * ratio) ||
      canvas.height !== Math.floor(h * ratio)
    ) {
      renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.time += dt;
    const pose = this.pose();
    const view = POSES[pose];
    const ease = this.placed ? Math.min(1, dt * 7) : 1;
    if (this.dragX === null) {
      this.angle += (this.target - this.angle) * Math.min(1, dt * 6);
    }
    this.yaw += ((view.yaw * Math.PI) / 180 - this.yaw) * ease;
    if (this.kart) {
      this.kart.group.rotation.y =
        this.yaw +
        this.angle +
        (this.dragX === null ? Math.sin(this.time * SWAY_SPEED) * SWAY : 0);
      // (the effects looked at: the engine running, a boost held)
      const running = pose === "engine";
      this.kart.update(dt, {
        speed: running ? 7 : 0,
        steer: 0,
        boost: running ? 0.75 : 0,
        lantern: this.lantern() && !this.shadow() ? 1 : 0,
      });
      this.aim(view, pose, ease);
      this.placed = true;
    }
    this.place();
    colorManaged(() => renderer.render(this.scene, this.camera));
    if (!this.drawn()) {
      this.drawn.set(true);
    }
  }

  /** Where the pose looks on this kart: its pilot's head, its front wheel, or all of it */
  private aim(view: PoseView, pose: ShowroomPose, ease: number) {
    const { w, l } = this.kart!.footprint;
    const yaw = (view.yaw * Math.PI) / 180;
    const top =
      this.head.y + (this.look().accessory === UMBRELLA ? 1.25 : 0.62);
    const across =
      Math.abs(Math.sin(yaw)) * l + Math.abs(Math.cos(yaw)) * w + 0.35;
    const lift =
      Math.abs(Math.cos(yaw)) * l * Math.sin((view.pitch * Math.PI) / 180);
    // (the podium as wide as the vehicle needs)
    const radius = Math.max(1.5, Math.hypot(w, l) / 2 + 0.06);
    const goal = { x: 0, y: 0, z: 0, tall: 0, wide: 0, pitch: 0 };
    goal.pitch = (view.pitch * Math.PI) / 180;
    if (pose === "wheel") {
      // (the front wheel on our side, turned with the kart)
      const x = w * 0.45;
      const z = l * 0.33;
      goal.x = x * Math.cos(yaw) + z * Math.sin(yaw);
      goal.z = z * Math.cos(yaw) - x * Math.sin(yaw);
      goal.y = 0.36;
      goal.tall = view.tall!;
      goal.wide = 1.15;
    } else if (view.tall) {
      goal.y = this.head.y + view.up!;
      goal.x = this.head.z * Math.sin(yaw);
      goal.z = this.head.z * Math.cos(yaw);
      goal.tall = view.tall;
      goal.wide = view.tall * 0.95;
    } else {
      // (from the podium's near edge to the pilot's hat)
      const low = -radius * Math.sin(goal.pitch) * 1.4 - 0.06;
      const high = top + lift * 0.5 + 0.1;
      goal.tall = high - low;
      goal.wide = across;
      goal.y = (high + low) / 2;
    }
    for (const key of Object.keys(goal) as (keyof typeof goal)[]) {
      this.eye[key] += (goal[key] - this.eye[key]) * ease;
    }
    this.podium.scale.set(radius, 1, radius);
  }

  private place() {
    const { x, y, z, wide, pitch } = this.eye;
    const { aspect, fov } = this.camera;
    const tall = Math.max(this.eye.tall, wide / aspect);
    const far = tall / 2 / Math.tan((fov * Math.PI) / 360);
    // (upright, the sheets cover the top: the kart a little lower)
    const drop = aspect < 1.1 ? tall * 0.13 : 0;
    this.camera.position.set(
      x,
      y + drop + far * Math.sin(pitch),
      z + far * Math.cos(pitch)
    );
    this.camera.lookAt(x, y + drop, z);
    if (this.backlight.visible) {
      this.backlight.position.set(x, 0.85, -1.9);
      this.backlight.scale.set(tall * 0.8, tall * 0.62, 1);
    }
  }

  private stop() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.patience);
    this.building++;
    this.clear();
    for (const part of [this.podium, this.backlight, this.walls]) {
      if (part) {
        disposeStage(part);
      }
    }
    this.shade.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
