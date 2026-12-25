import type { Mesh, Scene } from "three";
import type { Glow } from "../eastcoast/shore-view";
import { ShoreView } from "../eastcoast/shore-view";
import {
  BAR,
  BEACH,
  CABINS,
  ICE,
  LEVEL,
  TOP,
  TOWEL,
  TOWERS,
} from "./beach-layout";
import {
  BALL,
  BEACH_SMALL,
  LANTERNS,
  MAST,
  ballModel,
  bannerModel,
  beachModels,
  farModels,
} from "./beach-models";
import type { ShovelLeap } from "./beach-run";

/**
 * La plage, dessinée (beach-models.ts) : le fanion du donjon flotte, un gros ballon va et
 * vient devant les cabines ; la nuit, les bougies du château, les lampions de la paillote et
 * les quatre feux de la serviette (allumés par un saut réussi).
 */

const MARKS = 4;

/** Le ballon : il va et vient, au nord du sentier (px depuis le milieu) */
const ROLL = { x: 230, y: -224, far: 60, every: 16 } as const;

export function beachGlows(): Glow[] {
  const candle = (a: number, r: number, z: number, size: number): Glow => ({
    x: BEACH.x + Math.cos(a) * r,
    y: BEACH.y - Math.sin(a) * r,
    z,
    size,
    color: "#ffb55e",
    beat: "feu",
  });
  return [
    ...[1, -1].flatMap((s) =>
      [1, -1].map((t): Glow => ({
        x: TOWEL.x + s * (TOWEL.along + 6),
        y: TOWEL.y + t * (TOWEL.across + 12),
        z: LEVEL + 16,
        size: 40,
        color: "#ffe28a",
        beat: "feu",
      })),
    ),
    // (la grande bougie du donjon : le repère)
    {
      x: BEACH.x,
      y: BEACH.y,
      z: TOP + 104,
      size: 130,
      color: "#ffc46a",
      beat: "lave",
      beacon: 0.026,
    },
    ...[0.3, 1.45, 2.5, 3.6, 4.55, 5.5].map((a) => candle(a, 48, TOP + 22, 46)),
    ...[0.9, 2.6, 4.2, 5.7].map((a) => candle(a, 32, TOP + 63, 36)),
    ...TOWERS.map(({ x, y, top }): Glow => ({
      x,
      y,
      z: top + 5,
      size: 38,
      color: "#ffbf66",
      beat: "feu",
      beacon: 0.008,
    })),
    ...LANTERNS.flatMap(([x, y, z], k): Glow[] =>
      k % 7 === 6
        ? []
        : [
            {
              x,
              y,
              z: z - 1.8,
              size: 17,
              color: ["#ff8a5a", "#ffd062", "#ff6f7d", "#9fe0b0"][k % 4],
              beat: "lave",
            },
          ],
    ),
    {
      x: BAR.x,
      y: BAR.y,
      z: LEVEL + 18,
      size: 74,
      color: "#ffb45a",
      beat: "feu",
      beacon: 0.013,
    },
    ...CABINS.map(({ x, y }): Glow => ({
      x: x + 5,
      y: y + 8,
      z: LEVEL + 14,
      size: 22,
      color: "#ffcf7a",
      beat: "feu",
    })),
    {
      x: ICE.x,
      y: ICE.y,
      z: LEVEL + 15,
      size: 30,
      color: "#ffa8b8",
      beat: "feu",
    },
  ];
}

export class BeachView extends ShoreView {
  private readonly banner: Mesh;
  private readonly ball: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly leap: ShovelLeap,
  ) {
    const small: readonly string[] = BEACH_SMALL;
    const made = (little: boolean) =>
      Object.entries(beachModels)
        .filter(([name]) => small.includes(name) === little)
        .map(([, make]) => make());
    super(scene, farScene, reach, {
      name: "plage",
      ...BEACH,
      span: 620,
      detail: 1400,
      near: made(false),
      small: made(true),
      far: farModels(),
      glows: beachGlows(),
      plumes: [],
    });
    this.banner = this.mesh(bannerModel());
    this.banner.position.set(0, 0, MAST.top - 13);
    this.ball = this.mesh(ballModel());
    this.ball.rotation.order = "ZYX";
    this.near.add(this.banner, this.ball);
    this.live(0, true);
  }

  protected override dark(k: number): boolean {
    return k < MARKS && this.leap.shine === 0 && this.leap.stage === 0;
  }

  protected override live(_dt: number, close: boolean) {
    if (!close) {
      return;
    }
    const { time } = this;
    this.banner.rotation.z = 0.5 + 0.3 * Math.sin(time * 0.6);
    this.banner.scale.y = 1 + 0.7 * Math.sin(time * 3.4);
    const go = Math.sin((time / ROLL.every) * Math.PI * 2) * ROLL.far;
    this.ball.position.set(ROLL.x + go, -ROLL.y, LEVEL + BALL - 0.6);
    this.ball.rotation.y = go / BALL;
  }
}
