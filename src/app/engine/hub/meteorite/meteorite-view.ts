import type { Mesh, Scene } from "three";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import {
  EDGE,
  GEODES,
  LEVEL,
  MID,
  RIDGE,
  ROCKS,
  METEOR,
  groundAt,
} from "./meteorite-layout";
import {
  TINTS,
  edgeModel,
  geodesModel,
  ridgeModel,
  rocksModel,
  shardModel,
  stoneModel,
  watchersModel,
} from "./meteorite-models";

/**
 * Le cratère dessiné. Ce qui bouge : les éclats en suspens autour de la météorite. Les
 * rochers où l'on roule ne bougent pas. La nuit, les cristaux et la braise ont leur halo.
 */
export function meteoriteGlows(): Glow[] {
  const glow = (
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    beacon?: number
  ): Glow => ({ x, y, z, size, color, beat: "lave", beacon });
  return [
    glow(MID.x, MID.y, LEVEL + METEOR.high * 0.6, 210, "#ff9a3d", 0.02),
    ...ROCKS.map(({ x, y, top, r, tint }) =>
      glow(x, y, top - 4, r * 2.6, TINTS[tint][0])
    ),
    ...RIDGE.map(({ x, y, tall, tint }, k) =>
      glow(
        x,
        y,
        groundAt(x, y) + tall * 0.55,
        tall * 1.5,
        TINTS[tint][0],
        k % 3 === 0 ? 0.012 : undefined
      )
    ),
    ...EDGE.map(({ x, y, tall, tint }) =>
      glow(x, y, groundAt(x, y) + tall * 0.5, tall * 1.7, TINTS[tint][0])
    ),
    ...GEODES.map(({ x, y, r, way }) =>
      glow(
        x + Math.cos(way) * r * 1.2,
        y + Math.sin(way) * r * 1.2,
        groundAt(x, y) + 8,
        34,
        "#ffd07a"
      )
    ),
  ];
}

/** Entre deux rochers, ces éclats tracent le saut ; les autres flottent au hasard */
const PER_LEAP = 3;
const TRACED = (ROCKS.length - 1) * PER_LEAP;
const SHARDS = TRACED + 14;

export class MeteoriteView extends ShoreView {
  private readonly shards: Mesh[] = [];

  constructor(scene: Scene, farScene: Scene, reach: number) {
    super(scene, farScene, reach, {
      name: "meteorite",
      ...MID,
      span: 560,
      detail: 1500,
      near: [stoneModel(), rocksModel(), geodesModel(), ridgeModel()],
      small: [edgeModel(), watchersModel()],
      far: [
        stoneModel(true),
        rocksModel(true),
        geodesModel(true),
        ridgeModel(true),
      ],
      glows: meteoriteGlows(),
      plumes: [],
    });
    const models = [0, 1, 2].map((tint) => shardModel(tint));
    for (let k = 0; k < SHARDS; k++) {
      const mesh = this.mesh(models[k % 3]);
      this.small.add(mesh);
      this.shards.push(mesh);
    }
    this.live();
  }

  protected override live() {
    for (const [k, mesh] of this.shards.entries()) {
      mesh.rotation.set(this.time * 0.2 + k, this.time * 0.13, k);
      if (k < TRACED) {
        const n = Math.floor(k / PER_LEAP);
        const [from, to] = [ROCKS[n], ROCKS[n + 1]];
        const way = Math.atan2(to.y - from.y, to.x - from.x);
        const long = Math.hypot(to.x - from.x, to.y - from.y);
        // (d'un bord à l'autre, en cloche, au-dessus d'un kart qui saute)
        const t = ((k % PER_LEAP) + 1) / (PER_LEAP + 1);
        const s = from.r + (long - from.r - to.r) * t;
        mesh.position.set(
          from.x + Math.cos(way) * s - MID.x,
          MID.y - from.y - Math.sin(way) * s,
          from.top +
            (to.top - from.top) * t +
            26 +
            60 * t * (1 - t) +
            Math.sin(this.time * 1.6 - k * 0.7) * 2
        );
        mesh.scale.setScalar(0.8);
        continue;
      }
      const a = k * 2.4 + this.time * 0.03;
      const r = 70 + ((k * 47) % 230);
      mesh.position.set(
        Math.cos(a) * r,
        Math.sin(a) * r,
        LEVEL + 24 + ((k * 61) % 200) + Math.sin(this.time * 0.5 + k) * 5
      );
    }
  }
}
