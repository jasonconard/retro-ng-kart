import { Injectable, inject, signal } from "@angular/core";
import {
  DriftFire,
  MoveAction,
  Racer,
  RACER_PICS,
  RacerStatus,
  RotateDirection,
} from "../models/racer";
import {
  Cache,
  ColorManagement,
  DirectionalLight,
  LinearSRGBColorSpace,
  Material,
  MathUtils,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector2,
  WebGLRenderer,
} from "three";
import { forkJoin, Observable } from "rxjs";
import { map } from "rxjs/operators";
import { CircuitService } from "./circuit.service";
import { RacerService } from "./racer.service";
import { ItemService } from "./item.service";
import { ControlsService } from "./controls.service";
import {
  CAMERA_BACK,
  CAMERA_FOCUS,
  CAMERA_HEIGHT,
  CAMERA_MAX,
  CLIPPING_DIST,
} from "../kart.constants";
import { Race } from "../models/race";
import { RaceResult } from "../models/raceResult";
import { RacerItem } from "../models/racerItem";
import { CircuitSprite, SpritePosition } from "../models/circuitSprite";
import { AudioService } from "./audio.service";
import { SoundKey } from "../models/sound";

const degToRad = MathUtils.degToRad;

// Keep the pre-r152 color pipeline (no sRGB conversion) so textures render as before.
ColorManagement.enabled = false;
// Textures are loaded again on each race (retry): keep them in memory.
Cache.enabled = true;

/** The physics (speeds, drift, items' moves) is tuned for 60 ticks per second. */
const PHYSICS_STEP = 1000 / 60;
/** After a long pause (tab hidden), don't replay the whole lost time. */
const MAX_FRAME_DELTA = 250;
const FPS_SAMPLES = 100;
const CLIPPING_DIST_SQ = CLIPPING_DIST * CLIPPING_DIST;
const ITEM_ROTATION_PER_STEP = 0.05;

const DRIFT_PICS: Record<
  RotateDirection.left | RotateDirection.right,
  Record<DriftFire, Vector2[]>
> = {
  [RotateDirection.left]: {
    [DriftFire.none]: [
      RACER_PICS.DRIFT_LEFT_SMOKE,
      RACER_PICS.DRIFT_LEFT_SMOKE2,
      RACER_PICS.DRIFT_LEFT_SMOKE3,
    ],
    [DriftFire.red]: [
      RACER_PICS.DRIFT_LEFT_RED,
      RACER_PICS.DRIFT_LEFT_RED2,
      RACER_PICS.DRIFT_LEFT_RED3,
    ],
    [DriftFire.blue]: [
      RACER_PICS.DRIFT_LEFT_BLUE,
      RACER_PICS.DRIFT_LEFT_BLUE2,
      RACER_PICS.DRIFT_LEFT_BLUE3,
    ],
  },
  [RotateDirection.right]: {
    [DriftFire.none]: [
      RACER_PICS.DRIFT_RIGHT_SMOKE,
      RACER_PICS.DRIFT_RIGHT_SMOKE2,
      RACER_PICS.DRIFT_RIGHT_SMOKE3,
    ],
    [DriftFire.red]: [
      RACER_PICS.DRIFT_RIGHT_RED,
      RACER_PICS.DRIFT_RIGHT_RED2,
      RACER_PICS.DRIFT_RIGHT_RED3,
    ],
    [DriftFire.blue]: [
      RACER_PICS.DRIFT_RIGHT_BLUE,
      RACER_PICS.DRIFT_RIGHT_BLUE2,
      RACER_PICS.DRIFT_RIGHT_BLUE3,
    ],
  },
};

interface PlacedSprite {
  sprite: CircuitSprite;
  position: SpritePosition;
}

/**
 * Runs a race: one requestAnimationFrame loop with a fixed 60 Hz physics step and an
 * interpolated rendering (smooth on 60, 90, 120, 144 Hz screens). Angular is zoneless:
 * the loop never triggers change detection, only the HUD signals below do when they change.
 */
@Injectable({
  providedIn: "root",
})
export class GameService {
  private racerService = inject(RacerService);
  private itemService = inject(ItemService);
  private controlsService = inject(ControlsService);
  private circuitService = inject(CircuitService);
  private audioService = inject(AudioService);

  /** Set when the race is over. */
  public readonly result = signal<RaceResult | null>(null);
  public readonly points = signal(0);
  /** Race time in seconds (the HUD's chrono). */
  public readonly time = signal(0);
  /** Current lap, from 1 */
  public readonly lap = signal(1);
  /** Finished laps' times in ms */
  public readonly lapTimes = signal<number[]>([]);
  public readonly receivedItems = signal<RacerItem[]>([]);
  public readonly fps = signal(0);

  private container: HTMLElement | null = null;
  private camera: PerspectiveCamera | null = null;
  private scene: Scene | null = null;
  private renderer: WebGLRenderer | null = null;
  private threeCanvas: HTMLCanvasElement | null = null;
  private race: Race | null = null;

  private animation = 0;
  private beginTime = 0;
  private lastFrameTime = 0;
  private accumulator = 0;
  /** Physics ticks done, drives the drifting animation. */
  private ticks = 0;
  private lapStartTime = 0;
  /** Laps done when the last lap time was recorded */
  private lastTurn = 0;

  /** Player's state at the previous physics tick, for the interpolation. */
  private previous = { x: 0, y: 0, rotation: 0 };

  private frameDeltas = new Float32Array(FPS_SAMPLES);
  private frameDeltaIndex = 0;
  private frameDeltaCount = 0;
  private frameDeltaSum = 0;

  private placedSprites: PlacedSprite[] = [];

  private readonly onWindowResize = () => {
    if (!this.container || !this.camera || !this.renderer) {
      return;
    }
    this.camera.aspect =
      this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    );
  };

  initScene(container: HTMLElement, race: Race): Observable<Race> {
    return new Observable<Race>((observer) => {
      this.container = container;
      this.race = race;
      this.result.set(null);
      this.points.set(race.player.points);
      this.time.set(0);
      this.lap.set(1);
      this.lapTimes.set([]);
      this.receivedItems.set(race.player.receivedItems);

      this.camera = new PerspectiveCamera(
        100,
        container.clientWidth / container.clientHeight,
        1,
        CAMERA_MAX
      );
      this.camera.position.set(0, 0, race.player.z);
      this.camera.up.set(0, 0, 1);
      this.camera.lookAt(0, CAMERA_FOCUS, 0);

      const directionalLight = new DirectionalLight(0xff_ff_ff, 0.9 * Math.PI);
      directionalLight.position.set(750, -750, 1500);

      this.scene = new Scene();
      this.scene.add(directionalLight);

      window.addEventListener("resize", this.onWindowResize);

      // The circuit's music, loaded with the scene (plays once loaded)
      if (race.circuit.music) {
        this.audioService.setSound(SoundKey.stageMusic, {
          url: race.circuit.music,
          volume: race.circuit.musicVolume ?? 0.5,
          loop: true,
        });
      }

      const sub = this.loadResources().subscribe({
        next: () => {
          this.renderer = new WebGLRenderer({
            alpha: true,
            antialias: false,
            powerPreference: "high-performance",
          });
          this.renderer.outputColorSpace = LinearSRGBColorSpace;
          // Sharp on high density screens without overloading the phones' GPU
          this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
          this.renderer.setSize(container.clientWidth, container.clientHeight);

          this.threeCanvas = this.renderer.domElement;
          this.threeCanvas.style.zIndex = "13";
          container.append(this.threeCanvas);

          this.controlsService.bindTouching(this.threeCanvas);

          this.startAnimate();

          this.audioService.stopSound(SoundKey.stageFailed);
          this.audioService.stopSound(SoundKey.stageSuccess);
          this.audioService.playSound(SoundKey.stageMusic);

          observer.next(race);
          observer.complete();
        },
        error: (err) => observer.error(err),
      });

      return () => sub.unsubscribe();
    });
  }

  private loadResources(): Observable<void[]> {
    const scene = this.scene;
    return forkJoin([
      this.circuitService.loadCircuit().pipe(
        map((circuit) => {
          scene.add(circuit.three.mesh, circuit.background3d.mesh);
        })
      ),
      this.circuitService.loadItems().pipe(
        map((objs) => {
          scene.add(...objs);
        })
      ),
      this.circuitService.loadBuildings().pipe(
        map((buildings) => {
          for (const building of buildings) {
            scene.add(building.obj);
          }
        })
      ),
      this.circuitService.loadSprites().pipe(
        map((sprites) => {
          this.placedSprites = [];
          for (const sprite of sprites) {
            for (const position of sprite.positions) {
              scene.add(position.obj);
              this.placedSprites.push({ sprite, position });
            }
          }
        })
      ),
      this.racerService.loadDesignElement(this.race.player).pipe(
        map((design) => {
          scene.add(design.obj);
        })
      ),
    ]);
  }

  private startAnimate() {
    cancelAnimationFrame(this.animation);

    const player = this.race.player;
    this.previous.x = player.x;
    this.previous.y = player.y;
    this.previous.rotation = player.rotation;

    for (const item of this.race.circuit.items) {
      item.prevPos = { ...item.tempPos };
    }

    this.beginTime = performance.now();
    this.lastFrameTime = this.beginTime;
    this.lapStartTime = this.beginTime;
    this.lastTurn = player.turn;
    this.accumulator = 0;
    this.ticks = 0;

    this.animation = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    if (!this.race) {
      return;
    }

    const delta = Math.min(now - this.lastFrameTime, MAX_FRAME_DELTA);
    this.lastFrameTime = now;
    this.computeFPS(delta);

    this.accumulator += delta;
    while (this.accumulator >= PHYSICS_STEP) {
      this.updatePhysics(now);
      this.accumulator -= PHYSICS_STEP;
    }

    this.render(this.accumulator / PHYSICS_STEP, delta, now);
    this.updateHud(now);

    if (this.isGameFinished()) {
      this.animation = 0;
      this.sendResult();
    } else {
      this.animation = requestAnimationFrame(this.frame);
    }
  };

  private isGameFinished() {
    const laps = this.race.rules.laps;
    return laps !== null && this.race.player.turn >= laps;
  }

  private sendResult() {
    const race = this.race;
    race.result = {
      mode: race.rules.mode,
      raceTime: race.time,
      lapTimes: this.lapTimes(),
      points: race.player.points,
      itemNb: race.player.totalItems.length,
    };

    this.audioService.stopSound(SoundKey.drift);
    this.audioService.stopSound(SoundKey.engine);
    this.audioService.stopSound(SoundKey.stageMusic);
    this.audioService.playSound(SoundKey.stageSuccess);

    this.result.set(race.result);
  }

  private computeFPS(delta: number) {
    if (delta <= 0) {
      return;
    }
    if (this.frameDeltaCount === FPS_SAMPLES) {
      this.frameDeltaSum -= this.frameDeltas[this.frameDeltaIndex];
    } else {
      this.frameDeltaCount++;
    }
    this.frameDeltas[this.frameDeltaIndex] = delta;
    this.frameDeltaSum += delta;
    this.frameDeltaIndex = (this.frameDeltaIndex + 1) % FPS_SAMPLES;
    this.race.fps = Math.round(
      (1000 * this.frameDeltaCount) / this.frameDeltaSum
    );
  }

  /** The signals only notify the template when their value changes. */
  private updateHud(now: number) {
    const race = this.race;
    race.time = now - this.beginTime;
    this.time.set(Math.floor(race.time / 1000));
    this.lap.set(race.player.turn + 1);
    this.points.set(race.player.points);
    this.receivedItems.set(race.player.receivedItems);
    this.fps.set(race.fps);
  }

  // ---- Physics (fixed 60 Hz step) ----

  private updatePhysics(now: number) {
    const player = this.race.player;
    this.previous.x = player.x;
    this.previous.y = player.y;
    this.previous.rotation = player.rotation;

    this.ticks++;
    this.updateActions(player, now);
    this.updateItems();

    if (player.turn > this.lastTurn) {
      this.lastTurn = player.turn;
      this.lapTimes.update((times) => [...times, now - this.lapStartTime]);
      this.lapStartTime = now;
    }
  }

  private updateActions(player: Racer, now: number) {
    const actions = this.controlsService.getAction();

    if (actions[MoveAction.go_backward]) {
      this.racerService.move(player, MoveAction.go_backward);
    }
    if (actions[MoveAction.go_forward]) {
      this.racerService.move(player, MoveAction.go_forward);
    }
    if (actions[MoveAction.no_move]) {
      this.racerService.move(player, MoveAction.no_move);
      this.racerService.cancelDrift(player);
    }

    if (actions[MoveAction.turn_left]) {
      this.racerService.rotate(player, RotateDirection.left);
    }
    if (actions[MoveAction.turn_right]) {
      this.racerService.rotate(player, RotateDirection.right);
    }
    if (actions[MoveAction.no_turn]) {
      this.racerService.rotate(player, RotateDirection.front);
    }

    if (actions[MoveAction.jump]) {
      this.racerService.jump(player);
    } else {
      this.racerService.driftTurbo(player);
    }

    this.defineDriverMaterial(actions, now);
    this.defineDriverSound();
  }

  private updateItems() {
    for (const item of this.race.circuit.items) {
      if (item.obj && item.available) {
        item.prevPos.x = item.tempPos.x;
        item.prevPos.y = item.tempPos.y;
        this.itemService.nextFrame(item);
      }
    }
  }

  private defineDriverSound() {
    this.audioService.playSound(SoundKey.engine);
    const player = this.race.player;
    if (player.status === RacerStatus.drifting) {
      this.audioService.playSound(SoundKey.drift);
    } else {
      this.audioService.stopSound(SoundKey.drift);
    }

    const volume = Math.min(Math.max(player.speed / 3, 0.2), 0.4);
    this.audioService.updatePitch(
      SoundKey.engine,
      player.speed * (150 * player.driver.stats.weight)
    );
    this.audioService.updateVolume(SoundKey.engine, volume);
  }

  private defineDriverMaterial(
    actions: Partial<Record<MoveAction, boolean>>,
    now: number
  ) {
    const player = this.race.player;

    let racerPic: Vector2 = RACER_PICS.GO_FORWARD;

    if (player.status === RacerStatus.drifting) {
      const shake = this.ticks % 10;
      let frameValue = 1;
      if (shake > 6) {
        frameValue = 2;
      } else if (shake < 3) {
        frameValue = 0;
      }

      if (
        player.driftDirection === RotateDirection.left ||
        player.driftDirection === RotateDirection.right
      ) {
        const fire = this.racerService.getDriftingFire(player, now);
        racerPic = DRIFT_PICS[player.driftDirection][fire][frameValue];
      }
    } else if (actions[MoveAction.turn_left]) {
      racerPic = player.speed ? RACER_PICS.TURN_LEFT : RACER_PICS.SEE_LEFT;
    } else if (actions[MoveAction.turn_right]) {
      racerPic = player.speed ? RACER_PICS.TURN_RIGHT : RACER_PICS.SEE_RIGHT;
    }

    this.racerService.updateRacerPic(player, racerPic);
  }

  // ---- Rendering (every screen frame, interpolated between two ticks) ----

  private render(alpha: number, delta: number, now: number) {
    this.renderPlayer(alpha, now);
    this.renderItems(alpha, delta);
    this.renderSprites();
    this.renderer.render(this.scene, this.camera);
  }

  private renderPlayer(alpha: number, now: number) {
    const player = this.race.player;
    const driverObj = player.design?.obj;
    if (!driverObj) {
      return;
    }

    const x = this.previous.x + (player.x - this.previous.x) * alpha;
    const y = this.previous.y + (player.y - this.previous.y) * alpha;
    // Shortest way between the two angles (they wrap at 360)
    const rotationDiff =
      ((((player.rotation - this.previous.rotation) % 360) + 540) % 360) - 180;
    const rotation = this.previous.rotation + rotationDiff * alpha;

    const angle = degToRad(rotation - 90);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    driverObj.position.x = x - 2 * cos;
    driverObj.position.y = -y - 2 * sin;
    driverObj.position.z =
      player.zBeforeJump + this.racerService.getJumpHeight(player, now);
    player.design.plane.rotation.y = degToRad(rotation - 180);

    const camera = this.camera;
    camera.position.x = driverObj.position.x + CAMERA_BACK * cos;
    camera.position.y = driverObj.position.y + CAMERA_BACK * sin;
    camera.lookAt(
      driverObj.position.x + CAMERA_FOCUS * cos,
      driverObj.position.y + CAMERA_FOCUS * sin,
      player.z - CAMERA_HEIGHT
    );

    // Drifting: the kart shakes
    if (player.status === RacerStatus.drifting && this.ticks % 10 > 5) {
      driverObj.position.x += 0.1;
    }
  }

  private renderItems(alpha: number, delta: number) {
    const rotation = (ITEM_ROTATION_PER_STEP * delta) / PHYSICS_STEP;
    const cameraPos = this.camera.position;
    for (const item of this.race.circuit.items) {
      const obj = item.obj;
      if (!obj) {
        continue;
      }
      if (!item.available) {
        obj.visible = false;
        continue;
      }

      obj.rotation.x += rotation;
      obj.rotation.y += rotation;
      obj.position.x =
        item.prevPos.x + (item.tempPos.x - item.prevPos.x) * alpha;
      obj.position.y =
        item.prevPos.y + (item.tempPos.y - item.prevPos.y) * alpha;

      obj.visible =
        GameService.getDistSq(
          obj.position.x,
          obj.position.y,
          cameraPos.x,
          cameraPos.y
        ) < CLIPPING_DIST_SQ;
    }
  }

  /** Sprites face the camera and are hidden when far away. */
  private renderSprites() {
    const spriteRotation = this.race.player.design.plane.rotation.y;
    const cameraPos = this.camera.position;
    for (const { sprite, position } of this.placedSprites) {
      const visible =
        GameService.getDistSq(
          position.x,
          -position.y,
          cameraPos.x,
          cameraPos.y
        ) < CLIPPING_DIST_SQ;
      position.obj.visible = visible;
      if (visible && sprite.autorotate) {
        position.obj.rotation.y = spriteRotation;
      }
    }
  }

  public clearRace() {
    cancelAnimationFrame(this.animation);
    this.animation = 0;

    window.removeEventListener("resize", this.onWindowResize);

    if (this.scene) {
      GameService.disposeObject(this.scene);
    }
    this.racerService.disposeRacerGeometries();

    if (this.renderer) {
      this.renderer.dispose();
    }
    this.threeCanvas?.remove();

    this.threeCanvas = null;
    this.container = null;
    this.camera = null;
    this.scene = null;
    this.renderer = null;
    this.race = null;
    this.placedSprites = [];

    this.frameDeltas.fill(0);
    this.frameDeltaIndex = 0;
    this.frameDeltaCount = 0;
    this.frameDeltaSum = 0;
    this.points.set(0);
    this.time.set(0);
    this.lap.set(1);
    this.lapTimes.set([]);
    this.receivedItems.set([]);
    this.fps.set(0);

    this.audioService.stopSound(SoundKey.drift);
    this.audioService.stopSound(SoundKey.engine);
    this.audioService.stopSound(SoundKey.stageMusic);
  }

  /** Frees the GPU memory of the race's meshes (they are created again on each race). */
  private static disposeObject(root: Object3D) {
    const disposed = new Set<{ dispose(): void }>();
    const dispose = (resource: { dispose(): void } | null | undefined) => {
      if (resource && !disposed.has(resource)) {
        disposed.add(resource);
        resource.dispose();
      }
    };

    root.traverse((obj) => {
      const mesh = obj as Mesh;
      if (mesh.geometry) {
        dispose(mesh.geometry);
      }
      if (mesh.material) {
        const materials: Material[] = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const material of materials) {
          dispose((material as Material & { map?: Texture }).map);
          dispose(material);
        }
      }
    });
  }

  private static getDistSq(ax: number, ay: number, bx: number, by: number) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }
}
