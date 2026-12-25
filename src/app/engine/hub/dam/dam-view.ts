import { type Mesh, type Scene } from "three";
import type { Glow, Plume } from "../eastcoast/shore-view";
import { ShoreView } from "../eastcoast/shore-view";
import {
  DAM,
  GNAWER,
  GROUND,
  HIGH,
  HUT,
  LAMPS,
  LOW,
  SLAPPER,
  SLEEPER,
  TARGET,
} from "./dam-layout";
import {
  GNAW,
  SLAP,
  SLEEP_TURN,
  damModels,
  farModels,
  headModel,
  sleeperModel,
  tailModel,
} from "./dam-models";
import type { SlideRun } from "./dam-run";

/**
 * Le Grand Barrage, dessiné (dam-models.ts) : le dormeur respire, le rongeur ronge, la queue
 * du troisième se lève et claque l'eau ; la nuit, les lanternes de la crête et de la hutte.
 */

/** La queue : un coup toutes les tant de secondes, levée puis claquée (s) */
const SLAP_EVERY = 8;
const LIFT_TIME = 1.1;
const FALL_TIME = 0.16;
/** Son angle (rad, levée) à un moment */
export function tailLift(time: number): number {
  const t = time % SLAP_EVERY;
  if (t < LIFT_TIME) {
    const s = t / LIFT_TIME;
    return 1.15 * s * s * (3 - 2 * s);
  }
  if (t < LIFT_TIME + FALL_TIME) {
    return 1.15 * (1 - (t - LIFT_TIME) / FALL_TIME);
  }
  return 0;
}
/** L'éclaboussure qui suit (0..1) */
export function splashOf(time: number): number {
  const t = (time % SLAP_EVERY) - LIFT_TIME - FALL_TIME;
  return t < 0 || t > 1.4 ? 0 : 1 - t / 1.4;
}

/** Les quatre lumières de la cible d'abord : allumées par une glissade réussie */
const MARKS = 4;

export function damGlows(): Glow[] {
  const door = (s: number): Glow => ({
    x: HUT.x + HUT.ux * s * 84,
    y: HUT.y + HUT.uy * s * 84,
    z: HIGH + 15,
    size: 60,
    color: "#ffb45a",
    beat: "feu",
    beacon: 0.012,
  });
  return [
    ...[0.95, 2.2, 4.1, 5.35].map((a): Glow => ({
      x: TARGET.x + Math.cos(a) * (TARGET.r + 16),
      y: TARGET.y - Math.sin(a) * (TARGET.r + 16),
      z: TARGET.z + 27,
      size: 34,
      color: "#ffe28a",
      beat: "feu",
    })),
    door(1),
    door(-1),
    // (la lanterne au bout du mât : le repère)
    {
      x: HUT.x - HUT.ux * 10,
      y: HUT.y - HUT.uy * 10,
      z: HIGH + 143,
      size: 88,
      color: "#ffc46a",
      beat: "lave",
      beacon: 0.024,
    },
    ...LAMPS.map((one, k): Glow => ({
      x: one.x,
      y: one.y,
      z: one.z + 2,
      size: 30,
      color: k % 3 === 0 ? "#ffe08a" : "#ffbf66",
      beat: "feu",
      ...(k % 2 === 0 ? { beacon: 0.0075 } : {}),
    })),
  ];
}

export class DamView extends ShoreView {
  private readonly tail: Mesh;
  private readonly gnaw: Mesh;
  private readonly sleeper: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly run: SlideRun
  ) {
    const pool = GROUND.pool;
    const tailAt = [
      SLAPPER.x - Math.cos(SLAP.turn) * 46,
      SLAPPER.y + Math.sin(SLAP.turn) * 46,
    ];
    let clock = () => 0;
    const plumes: Plume[] = [
      {
        x: HUT.x + 14,
        y: HUT.y - 16,
        z: HIGH + 112,
        puffs: 8,
        size: 20,
        high: 90,
        every: 9,
        color: "#d8dde0",
      },
      {
        x: DAM.x + pool.x,
        y: DAM.y + pool.y - 14,
        z: pool.top,
        puffs: 7,
        size: 15,
        high: 14,
        every: 2.2,
        color: "#eef8fb",
        straight: true,
      },
      {
        x: tailAt[0],
        y: tailAt[1],
        z: SLAP.z,
        puffs: 8,
        size: 20,
        high: 26,
        every: 0.9,
        color: "#dff3fa",
        breath: () => splashOf(clock()),
        straight: true,
      },
    ];
    const { petit, ...big } = damModels;
    super(scene, farScene, reach, {
      name: "barrage",
      ...DAM,
      span: 600,
      detail: 1300,
      near: Object.values(big).map((make) => make()),
      small: [petit()],
      far: farModels(),
      glows: damGlows(),
      plumes,
    });
    clock = () => this.time;
    this.tail = this.put(
      tailModel(),
      SLAPPER.x - Math.cos(SLAP.turn) * 21,
      SLAPPER.y + Math.sin(SLAP.turn) * 21,
      SLAP.z + 2,
      SLAP.turn
    );
    this.gnaw = this.put(
      headModel(),
      GNAWER.x + Math.cos(GNAW.turn) * GNAW.out,
      GNAWER.y - Math.sin(GNAW.turn) * GNAW.out,
      LOW + GNAW.up,
      GNAW.turn
    );
    this.sleeper = this.put(
      sleeperModel(),
      SLEEPER.x,
      SLEEPER.y,
      HIGH,
      SLEEP_TURN
    );
  }

  private put(
    model: Parameters<ShoreView["mesh"]>[0],
    x: number,
    y: number,
    z: number,
    turn: number
  ): Mesh {
    const mesh = this.mesh(model);
    mesh.position.set(x - DAM.x, DAM.y - y, z);
    mesh.rotation.order = "ZYX";
    mesh.rotation.z = turn;
    this.near.add(mesh);
    return mesh;
  }

  protected override dark(k: number): boolean {
    return k < MARKS && this.run.shine === 0 && this.run.time < 0;
  }

  protected override live(_dt: number, close: boolean) {
    if (!close) {
      return;
    }
    const { time } = this;
    this.tail.rotation.y = tailLift(time);
    // (il ronge par à-coups, puis regarde son travail)
    const busy = time % 7 < 4.6;
    this.gnaw.rotation.y = busy ? 0.1 + 0.09 * Math.sin(time * 17) : -0.12;
    const breath = Math.sin(time * 1.1);
    this.sleeper.scale.set(
      1 + 0.008 * breath,
      1 + 0.02 * breath,
      1 + 0.05 * breath
    );
  }
}
