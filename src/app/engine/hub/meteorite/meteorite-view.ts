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
  binocleModel,
  dishModels,
  dropModel,
  dropRingModel,
  edgeModel,
  geodesModel,
  guideModel,
  heartStarModel,
  ridgeModel,
  rocksModel,
  shardModel,
  stoneModel,
  watchersModel,
} from "./meteorite-models";
import { DISHES, ORBITS, type Soup } from "./soup";
import { type Drop, RAIN } from "./star-rules";
import { HEART, NEAR, type StarGeyser } from "./star-geyser";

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
    // (dessous : au-dessus, il couperait le sol sous les roues)
    ...ROCKS.map(({ x, y, top, deep, tint }) =>
      glow(x, y, top - deep - 2, deep * 1.1, TINTS[tint][0])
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
/** Autour du cœur quand il se charge ; derrière le kart qu'il a lancé */
const RING = 10;
const TRAIL = 16;
/** Et ceux qui tournent autour de lui, en l'air */
const SWIRL = 7;
/** Un point du sillage toutes les (s) ; il s'éteint en (s) */
const TRAIL_STEP = 0.11;
const TRAIL_LIFE = TRAIL * TRAIL_STEP;

export class MeteoriteView extends ShoreView {
  private readonly shards: Mesh[] = [];

  private readonly ring: Mesh[] = [];
  private readonly trail: Mesh[] = [];
  private readonly swirl: Mesh[] = [];
  /** x, y, h, quand (s) : un point par éclat du sillage */
  private readonly path = new Float32Array(TRAIL * 4).fill(-1e6);
  private readonly dishes: Mesh[] = [];
  /** De quoi les voir de loin, tant qu'on les cherche */
  private readonly guides: Mesh[] = [];
  private readonly cook: Mesh;
  private readonly star: Mesh;
  /** La pluie d'éclats (star-rules.ts) ; null : il ne pleut pas */
  rain: readonly Drop[] | null = null;
  private readonly drops: Mesh[] = [];
  private readonly targets: Mesh[] = [];
  /** L'ascension : un cercle d'or sur le rocher où aller (-1 : aucun) */
  rock = -1;
  private readonly mark: Mesh;
  private readonly kart = { x: 0, y: 0, h: 0 };
  private laid = 0;
  private laidAt = -1;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly soup: Soup,
    private readonly geyser: StarGeyser
  ) {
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
      plumes: [
        {
          x: HEART.x,
          y: HEART.y,
          z: HEART.top,
          puffs: 16,
          size: 24,
          high: 330,
          every: 0.9,
          color: "#cfa6ff",
          straight: true,
          breath: () => geyser.jet,
        },
      ],
    });
    const models = [0, 1, 2].map((tint) => shardModel(tint));
    for (let k = 0; k < SHARDS; k++) {
      const mesh = this.mesh(models[k % 3]);
      this.small.add(mesh);
      this.shards.push(mesh);
    }
    for (let k = 0; k < RING + TRAIL + SWIRL; k++) {
      const mesh = this.mesh(models[k % 3]);
      mesh.visible = k < RING;
      this.near.add(mesh);
      const list = k < RING + TRAIL ? this.trail : this.swirl;
      (k < RING ? this.ring : list).push(mesh);
    }
    for (const model of dishModels()) {
      const mesh = this.mesh(model);
      this.small.add(mesh);
      this.dishes.push(mesh);
    }
    for (const { up } of ORBITS) {
      const mesh = this.mesh(guideModel(up));
      this.near.add(mesh);
      this.guides.push(mesh);
    }
    this.cook = this.mesh(binocleModel());
    this.small.add(this.cook);
    this.star = this.mesh(heartStarModel());
    this.star.position.z = HEART.top + 0.5;
    this.near.add(this.star);
    const [drop, goldDrop] = [dropModel(false), dropModel(true)];
    const [ring, goldRing] = [dropRingModel(false), dropRingModel(true)];
    this.mark = this.mesh(goldRing);
    this.near.add(this.mark);
    for (let k = 0; k < RAIN.drops; k++) {
      const gold = k % RAIN.goldEvery === RAIN.goldEvery - 1;
      const mesh = this.mesh(gold ? goldDrop : drop);
      const target = this.mesh(gold ? goldRing : ring);
      this.near.add(mesh, target);
      this.drops.push(mesh);
      this.targets.push(target);
    }
    this.live();
  }

  /** Les éclats qui tombent, et le cercle qui se referme là où ils tombent */
  private pour() {
    const { rain, time, mark } = this;
    mark.visible = this.rock >= 0;
    if (mark.visible) {
      const { x, y, r, top } = ROCKS[this.rock];
      const wide = r * (0.62 + 0.08 * Math.sin(time * 4));
      mark.position.set(x - MID.x, MID.y - y, top + 0.8);
      mark.scale.set(wide, wide, 1);
    }
    for (const [k, mesh] of this.drops.entries()) {
      const target = this.targets[k];
      mesh.visible = target.visible = rain !== null;
      if (!rain) {
        continue;
      }
      const { x, y, h, floor } = rain[k];
      const left = Math.max(0, (h - floor) / RAIN.high);
      mesh.position.set(x - MID.x, MID.y - y, h);
      mesh.rotation.set(0, 0, time * 1.4 + k);
      // (il éclôt en haut, s'éteint au sol)
      mesh.scale.setScalar(Math.min(1, (1 - left) * 12, 0.15 + left * 12));
      target.position.set(x - MID.x, MID.y - y, floor + 0.8);
      target.scale.set(7 + 20 * left, 7 + 20 * left, 1);
    }
  }

  /** Le kart, avant `render` */
  follow(x: number, y: number, h: number) {
    this.kart.x = x;
    this.kart.y = y;
    this.kart.h = h;
  }

  /** Le dîner, Barnabé, le cœur qui se charge, le sillage d'éclats */
  private alive() {
    const { soup, geyser, time, path, kart } = this;
    const { cook } = soup;
    this.cook.position.set(cook.x - MID.x, MID.y - cook.y, cook.h);
    // (en l'air, il ne sait plus trop où est le haut)
    const swing = Math.min(
      1,
      Math.max(0, cook.h - groundAt(cook.x, cook.y)) / 30
    );
    this.cook.rotation.set(
      Math.sin(time * 1.1) * 0.35 * swing,
      Math.sin(time * 0.8) * 0.3 * swing,
      cook.turn
    );
    for (let k = 0; k < DISHES; k++) {
      const { x, y, h, turn } = soup.dishes[k];
      const mesh = this.dishes[k];
      mesh.position.set(x - MID.x, MID.y - y, h);
      mesh.rotation.set(
        Math.sin(time * 0.9 + k) * 0.35,
        Math.cos(time * 0.7 + k) * 0.3,
        turn
      );
      // (à bord : petit, il ne cache pas la route ; en tour, il ne cache pas Barnabé)
      const idle = soup.open ? 2 : 1.25;
      const size = soup.tour >= 0 ? 0.6 : idle;
      const guide = this.guides[k];
      guide.visible = soup.open && !soup.taken[k] && !this.rain;
      if (guide.visible) {
        guide.position.set(x - MID.x, MID.y - y, h);
        guide.rotation.z = time * 0.9 + k;
      }
      mesh.scale.setScalar(soup.taken[k] ? 0.25 : size);
    }
    const { charge } = geyser;
    // (elle bat ; en charge, elle remplit le cercle : c'est le temps qu'il reste)
    const rest = 13 + 2.5 * Math.sin(time * 2.4);
    const wide = rest + (NEAR - rest) * charge;
    this.star.scale.set(wide, wide, 1);
    this.star.rotation.z = time * 0.35;
    for (const [k, mesh] of this.ring.entries()) {
      // (au repos aussi : une ronde qui dit « c'est ici »)
      const a = (k / RING) * Math.PI * 2 + time * (0.6 + charge * 5);
      const r = 46 - 28 * charge;
      mesh.position.set(
        Math.cos(a) * r,
        Math.sin(a) * r,
        HEART.top + 6 + charge * 16 + Math.sin(a * 3) * 2
      );
      mesh.rotation.set(a, 0, a);
      mesh.scale.setScalar(0.5 + 0.4 * charge);
    }
    if (geyser.flying && time - this.laidAt > TRAIL_STEP) {
      this.laidAt = time;
      const k = (this.laid++ % TRAIL) * 4;
      path[k] = kart.x + Math.sin(time * 9) * 5;
      path[k + 1] = kart.y + Math.cos(time * 7) * 5;
      path[k + 2] = kart.h + 2;
      path[k + 3] = time;
    }
    for (const [k, mesh] of this.swirl.entries()) {
      mesh.visible = geyser.flying;
      if (mesh.visible) {
        const a = (k / SWIRL) * Math.PI * 2 + time * 2.6;
        const r = 15 + 4 * Math.sin(time * 1.3 + k);
        mesh.position.set(
          kart.x - MID.x + Math.cos(a) * r,
          MID.y - kart.y + Math.sin(a) * r,
          kart.h + 7 + 8 * Math.sin(a * 2 + time)
        );
        mesh.rotation.set(time * 2 + k, time * 1.4, k);
        mesh.scale.setScalar(0.24);
      }
    }
    for (const [k, mesh] of this.trail.entries()) {
      const age = (time - path[k * 4 + 3]) / TRAIL_LIFE;
      mesh.visible = age > 0.06 && age < 1;
      if (mesh.visible) {
        mesh.position.set(
          path[k * 4] - MID.x,
          MID.y - path[k * 4 + 1],
          path[k * 4 + 2]
        );
        mesh.rotation.set(time * 2 + k, time * 1.4, k);
        mesh.scale.setScalar(0.62 * (1 - age));
      }
    }
  }

  protected override live() {
    this.alive();
    this.pour();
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
      // (sous la pluie : ceux qui tombent se voient mieux sans eux)
      mesh.visible = !this.rain;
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
