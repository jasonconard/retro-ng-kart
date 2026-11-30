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
  Color,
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
  Vector3,
  WebGLRenderer,
} from "three";
import { forkJoin, Observable } from "rxjs";
import { map, switchMap } from "rxjs/operators";
import { CircuitService } from "./circuit.service";
import { RacerService } from "./racer.service";
import { ItemService } from "./item.service";
import { ControlsService } from "./controls.service";
import {
  CAMERA_BACK,
  CAMERA_FOCUS,
  CAMERA_HEIGHT,
  CAMERA_MAX,
} from "../kart.constants";
import { Race } from "../models/race";
import { RaceResult, Standing } from "../models/raceResult";
import { Checkpoint } from "../models/checkpoint";
import { RacingLine, computeRacingLine } from "../ai/racing-line";
import {
  Actions,
  getAiActions,
  nearestLineIndex,
  normalizeAngle,
} from "../ai/ai-driver";
import { RacerItem } from "../models/racerItem";
import { CircuitSprite, SpritePosition } from "../models/circuitSprite";
import { AudioService } from "./audio.service";
import { SoundKey } from "../models/sound";
import { FALL_SINK_TIME } from "../models/racer";
import { Rain } from "../world/rain";
import { Splashes } from "../world/splash";
import { Glows } from "../world/glows";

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

/** 3, 2, 1 before the start, then "GO!" shown a bit (ms) */
const COUNTDOWN_DURATION = 3000;
const GO_DURATION = 800;
/** Karts are discs of this radius for the collisions (map pixels) */
const KART_RADIUS = 4;
/** Ground under this value is a wall */
const WALL = 0.05;
/** Physics ticks between two standings updates */
const STANDINGS_TICKS = 6;
/** Seen from the camera, an AI kart turned more than this shows its side (degrees) */
const SIDE_VIEW_ANGLE = 25;
/** Fished out of the water some time after sinking (ms) */
const FALL_RESPAWN_PAUSE = 150;
/** Racing line points ahead, to turn the fished out kart the right way */
const RESPAWN_HEADING_POINTS = 4;
/** The rain falls around this point ahead of the camera (map pixels) */
const RAIN_AHEAD = 35;
const DEFAULT_RESPAWN_DELAY = 2000;
/** The camera follows the ground's height smoothly (ms to catch up ~63%) */
const CAMERA_GROUND_SMOOTHING = 90;

export interface LiveStanding {
  name: string;
  isPlayer: boolean;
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
  /** Player's position, from 1 */
  public readonly position = signal(1);
  /** Karts from the first to the last */
  public readonly standings = signal<LiveStanding[]>([]);
  /** Seconds before the start (3, 2, 1), 0: "GO!", null: no countdown shown */
  public readonly countdown = signal<number | null>(null);

  private container: HTMLElement | null = null;
  private camera: PerspectiveCamera | null = null;
  private scene: Scene | null = null;
  private renderer: WebGLRenderer | null = null;
  private threeCanvas: HTMLCanvasElement | null = null;
  private race: Race | null = null;
  private line: RacingLine | null = null;

  private animation = 0;
  /** performance.now() when the karts can go (after the countdown) */
  private startTime = 0;
  private lastFrameTime = 0;
  private accumulator = 0;
  /** Physics ticks done, drives the drifting animation. */
  private ticks = 0;
  private lapStartTime = 0;
  /** Laps done when the last lap time was recorded */
  private lastTurn = 0;
  /** Karts from the first to the last */
  private ranking: Racer[] = [];

  private frameDeltas = new Float32Array(FPS_SAMPLES);
  private frameDeltaIndex = 0;
  private frameDeltaCount = 0;
  private frameDeltaSum = 0;

  private placedSprites: PlacedSprite[] = [];
  private rain: Rain | null = null;
  private splashes: Splashes | null = null;
  private glows: Glows | null = null;
  private readonly rainTarget = new Vector3();
  /** Ground height the camera follows (smoothed) */
  private cameraGround = 0;
  private readonly light: [number, number, number] = [1, 1, 1];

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
      this.position.set(race.racers.length);
      this.standings.set([]);
      this.countdown.set(null);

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

      const weather = race.circuit.weather;
      this.rain =
        weather?.type === "rain"
          ? new Rain(this.scene, weather.density, (x, y) =>
              // (world y = -map y)
              this.circuitService.heightAt(x, -y)
            )
          : null;
      this.splashes = race.circuit.water ? new Splashes(this.scene) : null;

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
          this.prepareAi();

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

  /**
   * The circuit first (its water and light are computed with it: the decor is lit
   * with them), then the rest.
   */
  private loadResources(): Observable<void[]> {
    const scene = this.scene;
    return this.circuitService.loadCircuit().pipe(
      map((circuit) => {
        scene.add(circuit.three.mesh, circuit.background3d.mesh);
        const reliefs = this.circuitService.buildReliefs();
        if (reliefs) {
          scene.add(reliefs);
        }
      }),
      switchMap(() => this.loadDecorAndKarts())
    );
  }

  private loadDecorAndKarts(): Observable<void[]> {
    const scene = this.scene;
    return forkJoin([
      this.circuitService.loadItems().pipe(
        map((objs) => {
          for (const obj of objs) {
            scene.add(obj);
          }
        })
      ),
      this.circuitService.loadBuildings().pipe(
        map((buildings) => {
          for (const building of buildings) {
            scene.add(building.obj);
          }
        })
      ),
      this.circuitService.loadBarriers().pipe(
        map((barriers) => {
          if (barriers) {
            scene.add(barriers);
          }
        })
      ),
      this.circuitService.loadSprites().pipe(
        map((sprites) => {
          this.glows = this.circuitService.buildGlows();
          if (this.glows) {
            scene.add(this.glows.build());
          }
          this.placedSprites = [];
          for (const sprite of sprites) {
            for (const position of sprite.positions) {
              scene.add(position.obj);
              this.placedSprites.push({ sprite, position });
            }
          }
        })
      ),
      forkJoin(
        this.race.racers.map((racer) =>
          this.racerService.loadDesignElement(racer)
        )
      ).pipe(
        map((designs) => {
          for (const design of designs) {
            scene.add(design.obj);
          }
        })
      ),
    ]);
  }

  /** The racing line is computed once per circuit (the grounds are loaded by now). */
  private prepareAi() {
    const race = this.race;
    const aiRacers = race.racers.filter((racer) => racer.ai);
    const circuit = race.circuit;
    // (also where the karts fallen into the water are put back)
    if (aiRacers.length === 0 && !circuit.water) {
      this.line = null;
      return;
    }
    circuit.racingLine ??= computeRacingLine(
      circuit.mapGrounds,
      circuit.checkpoints
    );
    this.line = circuit.racingLine;
    for (const racer of aiRacers) {
      racer.ai.lineIndex = nearestLineIndex(racer, this.line);
    }
  }

  private startAnimate() {
    cancelAnimationFrame(this.animation);

    for (const racer of this.race.racers) {
      this.savePrevious(racer);
    }
    for (const item of this.race.circuit.items) {
      item.prevPos = { ...item.tempPos };
    }

    const now = performance.now();
    this.startTime = now + (this.race.rules.countdown ? COUNTDOWN_DURATION : 0);
    this.lastFrameTime = now;
    this.lapStartTime = this.startTime;
    this.lastTurn = 0;
    this.accumulator = 0;
    this.ticks = 0;
    this.ranking = [...this.race.racers].reverse();
    const player = this.race.player;
    this.cameraGround = this.circuitService.heightAt(player.x, player.y);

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
    return this.race.player.finishTime !== null;
  }

  private sendResult() {
    const race = this.race;
    this.updateRanking();
    const standings: Standing[] = this.ranking.map((racer, i) => ({
      position: i + 1,
      name: racer.name,
      driverId: racer.driver.id,
      isPlayer: !racer.ai,
      time: racer.finishTime,
    }));

    race.result = {
      mode: race.rules.mode,
      position: this.ranking.indexOf(race.player) + 1,
      raceTime: race.player.finishTime,
      lapTimes: this.lapTimes(),
      standings,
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
    race.time = Math.max(0, now - this.startTime);
    this.time.set(Math.floor(race.time / 1000));
    // (from 1, never more than the laps to do once finished)
    this.lap.set(
      Math.max(1, Math.min(race.player.turn + 1, race.rules.laps ?? Infinity))
    );
    this.points.set(race.player.points);
    this.receivedItems.set(race.player.receivedItems);
    this.fps.set(race.fps);

    if (!race.rules.countdown) {
      this.countdown.set(null);
    } else if (now < this.startTime) {
      this.countdown.set(Math.ceil((this.startTime - now) / 1000));
    } else {
      this.countdown.set(now < this.startTime + GO_DURATION ? 0 : null);
    }
  }

  // ---- Physics (fixed 60 Hz step) ----

  private updatePhysics(now: number) {
    const race = this.race;
    this.ticks++;

    for (const racer of race.racers) {
      this.savePrevious(racer);
    }

    // Before the start: the karts wait on the grid
    if (now < this.startTime) {
      this.defineDriverSound();
      return;
    }

    for (const racer of race.racers) {
      if (racer.fallStart >= 0) {
        this.updateFall(racer, now);
        if (!racer.ai) {
          this.defineDriverSound();
        }
        continue;
      }
      if (racer.ai) {
        const actions = getAiActions(racer, this.line, this.topSpeed(racer));
        this.applyActions(racer, actions);
      } else {
        const actions = this.controlsService.getAction();
        this.applyActions(racer, actions);
        this.defineDriverMaterial(actions, now);
        this.defineDriverSound();
      }
      this.checkWater(racer, now);
    }

    this.collideKarts();
    this.updateItems();

    const player = race.player;
    if (player.turn > this.lastTurn) {
      this.lastTurn = player.turn;
      this.lapTimes.update((times) => [...times, now - this.lapStartTime]);
      this.lapStartTime = now;
    }

    const laps = race.rules.laps;
    if (laps !== null) {
      for (const racer of race.racers) {
        if (racer.finishTime === null && racer.turn >= laps) {
          racer.finishTime = now - this.startTime;
        }
      }
    }

    if (this.ticks % STANDINGS_TICKS === 0 && race.racers.length > 1) {
      this.updateRanking();
    }
  }

  // ---- Water: the karts fall in, are fished out and put back on the road ----

  private get respawnDelay(): number {
    return this.race.circuit.water?.respawnDelay ?? DEFAULT_RESPAWN_DELAY;
  }

  /** In the water (and not jumping over it): falls in; else remembers the ground */
  private checkWater(racer: Racer, now: number) {
    if (racer.jumpStart >= 0) {
      return;
    }
    if (this.circuitService.isWater(racer.x, racer.y)) {
      racer.fallStart = now;
      racer.respawned = false;
      racer.accelerationLevel = 0;
      racer.speed = 0;
      this.racerService.cancelDrift(racer);
      this.splashes?.splash(
        racer.x,
        -racer.y,
        this.circuitService.heightAt(racer.x, racer.y)
      );
      if (!racer.ai) {
        this.audioService.stopSound(SoundKey.drift);
      }
    } else if (this.racerService.getGround(racer.x, racer.y) > WALL) {
      racer.lastDryX = racer.x;
      racer.lastDryY = racer.y;
    }
  }

  private updateFall(racer: Racer, now: number) {
    const t = now - racer.fallStart;
    if (!racer.respawned && t >= FALL_SINK_TIME + FALL_RESPAWN_PAUSE) {
      this.respawn(racer);
    }
    if (t >= this.respawnDelay) {
      racer.fallStart = -1;
      racer.respawned = false;
    }
  }

  /**
   * Back on the racing line, at the point closest to where the kart left the ground,
   * facing the way of the race.
   */
  private respawn(racer: Racer) {
    racer.respawned = true;
    const points = this.line?.points;
    if (!points?.length) {
      racer.x = racer.lastDryX;
      racer.y = racer.lastDryY;
      this.savePrevious(racer);
      return;
    }
    let best = 0;
    let bestDist = Infinity;
    for (const [i, candidate] of points.entries()) {
      const d = GameService.getDistSq(
        candidate.x,
        candidate.y,
        racer.lastDryX,
        racer.lastDryY
      );
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    const point = points[best];
    const ahead = points[(best + RESPAWN_HEADING_POINTS) % points.length];

    // A checkpoint between the bank and the line counts as crossed
    racer.x = racer.lastDryX;
    racer.y = racer.lastDryY;
    this.racerService.manageCheckpoints(racer, point.x, point.y);

    racer.x = point.x;
    racer.y = point.y;
    racer.lastDryX = point.x;
    racer.lastDryY = point.y;
    // The karts head to (sin(rotation), cos(rotation))
    racer.rotation =
      ((Math.atan2(ahead.x - point.x, ahead.y - point.y) * 180) / Math.PI +
        360) %
      360;
    racer.heading = racer.rotation;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    if (racer.ai) {
      racer.ai.lineIndex = best;
      racer.ai.stuckTicks = 0;
      racer.ai.recoverTicks = 0;
    }
    this.savePrevious(racer);
  }

  private savePrevious(racer: Racer) {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevRotation = racer.rotation;
  }

  private applyActions(racer: Racer, actions: Actions) {
    if (actions[MoveAction.go_backward]) {
      this.racerService.move(racer, MoveAction.go_backward);
    }
    if (actions[MoveAction.go_forward]) {
      this.racerService.move(racer, MoveAction.go_forward);
    }
    if (actions[MoveAction.no_move]) {
      this.racerService.move(racer, MoveAction.no_move);
      this.racerService.cancelDrift(racer);
    }

    if (actions[MoveAction.turn_left]) {
      this.racerService.rotate(racer, RotateDirection.left);
    }
    if (actions[MoveAction.turn_right]) {
      this.racerService.rotate(racer, RotateDirection.right);
    }
    if (actions[MoveAction.no_turn]) {
      this.racerService.rotate(racer, RotateDirection.front);
    }

    if (actions[MoveAction.jump]) {
      this.racerService.jump(racer);
    } else {
      this.racerService.driftTurbo(racer);
    }
  }

  /** Speed of a kart at full throttle on the road */
  private topSpeed(racer: Racer): number {
    return ((4 + 0.3 * racer.driver.stats.speed) * 40) / racer.difficulty;
  }

  /** The karts push each other apart (never into a wall). */
  private collideKarts() {
    const racers = this.race.racers;
    const minDist = 2 * KART_RADIUS;
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (a.fallStart >= 0 || b.fallStart >= 0) {
          continue;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDist || dist === 0) {
          continue;
        }
        const push = (minDist - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        this.pushKart(a, -nx * push, -ny * push);
        this.pushKart(b, nx * push, ny * push);
      }
    }
  }

  private pushKart(racer: Racer, dx: number, dy: number) {
    if (this.racerService.getGround(racer.x + dx, racer.y + dy) > WALL) {
      racer.x += dx;
      racer.y += dy;
    }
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

  /**
   * Finished karts first (by time), then by distance done: checkpoints crossed and how
   * close the next one is.
   */
  private updateRanking() {
    const race = this.race;
    const progress = new Map(
      race.racers.map((racer) => [racer, this.getProgress(racer)])
    );
    const ranking = [...race.racers].sort((a, b) => {
      if (a.finishTime !== null || b.finishTime !== null) {
        return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
      }
      return progress.get(b) - progress.get(a);
    });

    const changed = ranking.some((racer, i) => racer !== this.ranking[i]);
    this.ranking = ranking;
    this.position.set(ranking.indexOf(race.player) + 1);
    if (changed || this.standings().length === 0) {
      this.standings.set(
        ranking.map((racer) => ({ name: racer.name, isPlayer: !racer.ai }))
      );
    }
  }

  private getProgress(racer: Racer): number {
    const checkpoints = this.race.circuit.checkpoints;
    const count = checkpoints.length;
    const next = racer.checkpoint;
    const previous =
      checkpoints[(((racer.nbCheckpoint - 1) % count) + count) % count];
    const middle = (c: Checkpoint) => ({
      x: (c.a.x + c.b.x) / 2,
      y: (c.a.y + c.b.y) / 2,
    });
    const to = middle(next);
    const from = middle(previous);
    const segment = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const left = Math.hypot(to.x - racer.x, to.y - racer.y);
    return racer.nbCheckpoint + Math.min(1, Math.max(0, 1 - left / segment));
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

  private defineDriverMaterial(actions: Actions, now: number) {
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
    const cameraRotation = this.renderPlayer(alpha, now, delta);
    this.renderOpponents(alpha, now, cameraRotation);
    this.renderItems(alpha, delta);
    this.renderSprites();
    this.glows?.update(this.camera.quaternion);
    this.renderWeather(delta, cameraRotation);
    this.renderer.render(this.scene, this.camera);
  }

  /** Rain around the point the camera looks at, splashes of the fallen karts */
  private renderWeather(delta: number, cameraRotation: number) {
    const dt = delta / 1000;
    this.splashes?.update(dt);
    if (!this.rain) {
      return;
    }
    const angle = degToRad(cameraRotation - 90);
    const camera = this.camera.position;
    this.rainTarget.set(
      camera.x + RAIN_AHEAD * Math.cos(angle),
      camera.y + RAIN_AHEAD * Math.sin(angle),
      0
    );
    this.rain.update(dt, this.rainTarget, angle, camera.x, camera.y);
  }

  /** The kart's colors at its place: dark at night but under the lamps */
  private lightKart(racer: Racer, x: number, y: number) {
    const lighting = this.race.circuit.lighting;
    if (!lighting) {
      return;
    }
    const light = this.circuitService.lightAt(x, y, this.light);
    const min = lighting.minKartLight;
    const material = racer.design.material;
    material.color.setRGB(
      Math.max(min, light[0]),
      Math.max(min, light[1]),
      Math.max(min, light[2])
    );
    if (racer.tint !== null) {
      material.color.multiply(this.tintColor.setHex(racer.tint));
    }
  }

  private readonly tintColor = new Color();

  /** Interpolated rotation of a kart (the angles wrap at 360) */
  private static interpolateRotation(racer: Racer, alpha: number): number {
    return (
      racer.prevRotation +
      normalizeAngle(racer.rotation - racer.prevRotation) * alpha
    );
  }

  /** Places the player's kart and the camera behind it; returns the camera's rotation. */
  private renderPlayer(alpha: number, now: number, delta: number): number {
    const player = this.race.player;
    const driverObj = player.design?.obj;
    const rotation = GameService.interpolateRotation(player, alpha);
    if (!driverObj) {
      return rotation;
    }

    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;

    const angle = degToRad(rotation - 90);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    driverObj.position.x = x - 2 * cos;
    driverObj.position.y = -y - 2 * sin;
    const fall = this.racerService.getFallView(player, now, this.respawnDelay);
    const ground = this.circuitService.heightAt(x, y);
    driverObj.position.z =
      ground +
      player.zBeforeJump +
      this.racerService.getJumpHeight(player, now) +
      fall.z;
    driverObj.visible = fall.visible;
    player.design.plane.rotation.y = degToRad(rotation - 180);
    this.lightKart(player, x, y);

    // The camera follows the relief, smoothly (no shaking on small bumps)
    this.cameraGround +=
      (ground - this.cameraGround) *
      (1 - Math.exp(-delta / CAMERA_GROUND_SMOOTHING));
    const camera = this.camera;
    camera.position.x = driverObj.position.x + CAMERA_BACK * cos;
    camera.position.y = driverObj.position.y + CAMERA_BACK * sin;
    camera.position.z = this.cameraGround + player.z;
    camera.lookAt(
      driverObj.position.x + CAMERA_FOCUS * cos,
      driverObj.position.y + CAMERA_FOCUS * sin,
      this.cameraGround + player.z - CAMERA_HEIGHT
    );

    // Drifting: the kart shakes
    if (player.status === RacerStatus.drifting && this.ticks % 10 > 5) {
      driverObj.position.x += 0.1;
    }
    return rotation;
  }

  /**
   * The other karts face the camera (sprites): the view (back, left or right side)
   * depends on their direction compared with the camera's one.
   */
  private renderOpponents(alpha: number, now: number, cameraRotation: number) {
    const facing = degToRad(cameraRotation - 180);
    for (const racer of this.race.racers) {
      const obj = racer.design?.obj;
      if (!racer.ai || !obj) {
        continue;
      }
      const x = racer.prevX + (racer.x - racer.prevX) * alpha;
      const y = racer.prevY + (racer.y - racer.prevY) * alpha;
      obj.position.x = x;
      obj.position.y = -y;
      const fall = this.racerService.getFallView(racer, now, this.respawnDelay);
      obj.position.z =
        this.circuitService.heightAt(x, y) +
        racer.zBeforeJump +
        this.racerService.getJumpHeight(racer, now) +
        fall.z;
      // (three skips what is out of the camera's view)
      obj.visible = fall.visible;
      if (!obj.visible) {
        continue;
      }
      this.lightKart(racer, x, y);

      racer.design.plane.rotation.y = facing;
      const relative = normalizeAngle(
        GameService.interpolateRotation(racer, alpha) - cameraRotation
      );
      let pic = RACER_PICS.GO_FORWARD;
      if (relative > SIDE_VIEW_ANGLE) {
        pic = RACER_PICS.TURN_LEFT;
      } else if (relative < -SIDE_VIEW_ANGLE) {
        pic = RACER_PICS.TURN_RIGHT;
      }
      this.racerService.updateRacerPic(racer, pic);
    }
  }

  private renderItems(alpha: number, delta: number) {
    const rotation = (ITEM_ROTATION_PER_STEP * delta) / PHYSICS_STEP;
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
      obj.visible = true;
    }
  }

  /**
   * The autorotate sprites face the camera. All are always shown (three skips what is
   * out of the camera's view): no popping in the distance.
   */
  private renderSprites() {
    const spriteRotation = this.race.player.design.plane.rotation.y;
    for (const { sprite, position } of this.placedSprites) {
      if (sprite.autorotate) {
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
    this.line = null;
    this.ranking = [];
    this.placedSprites = [];
    this.rain = null;
    this.splashes = null;
    this.glows = null;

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
    this.position.set(1);
    this.standings.set([]);
    this.countdown.set(null);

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
