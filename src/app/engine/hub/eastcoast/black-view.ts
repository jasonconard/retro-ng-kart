import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  type Scene,
} from "three";
import { chestBox, chestLid } from "../islets/islet-models";
import {
  ARCHES,
  BLACK,
  EMBER_CHEST,
  GEYSERS,
  HUTS,
  LIGHTHOUSE,
  POOLS,
  VEINS,
} from "./black-layout";
import { rocksModel, shoreModel } from "./black-models";
import type { Geysers } from "./geysers";
import { type Glow, type Plume, ShoreView } from "./shore-view";

/**
 * La Côte noire, dessinée (black-models.ts) : ses roches de près et de loin, la vapeur des
 * bassins, les geysers qui bouillonnent puis jaillissent ; la nuit, les veines de lave
 * respirent et les deux faisceaux du Phare de Suie tournent.
 */

const EMBER = "#ff7a2c";
const WARM = "#ffb55c";
/** Un tour du phare (s) ; la longueur, la largeur d'un faisceau (px) */
const LAP = 11;
const BEAM = { long: 620, wide: 46 } as const;
const CHEST_SCALE = 0.75;
const LANTERN = LIGHTHOUSE.level + LIGHTHOUSE.tall - 22;

export function blackGlows(): Glow[] {
  return [
    {
      x: LIGHTHOUSE.x,
      y: LIGHTHOUSE.y,
      z: LANTERN,
      size: 96,
      color: EMBER,
      beat: "lave",
      beacon: 0.02,
    },
    ...VEINS.flatMap((vein, n) =>
      vein
        .filter((_, k) => k % 2 === n % 2)
        .map(([x, y, z], k): Glow => ({
          x,
          y,
          z: z + 2,
          size: 19 + 5 * (k % 3),
          color: EMBER,
          beat: "lave",
          ...(k % 3 === 1 ? { beacon: 0.006 } : {}),
        }))
    ),
    ...ARCHES.map(({ x, y, level, tall }): Glow => ({
      x,
      y,
      z: level + tall - 14,
      size: 40,
      color: EMBER,
      beat: "lave",
    })),
    ...HUTS.map(([x, y, z], k): Glow => ({
      x: x + 17.6,
      y: y + 12 - k * 5,
      z: z + 12,
      size: 28,
      color: WARM,
      beat: "feu",
      beacon: 0.006,
    })),
    ...POOLS.map(({ x, y, level, rx }): Glow => ({
      x,
      y,
      z: level + 3,
      size: rx,
      color: "#6fd6e8",
      beat: "lave",
    })),
  ];
}

export function blackPlumes(geysers: Geysers): Plume[] {
  return [
    ...POOLS.flatMap(({ x, y, rx, ry, level }) =>
      [-0.4, 0.35].map((k): Plume => ({
        x: x + rx * k,
        y: y - ry * k,
        z: level + 1,
        puffs: 5,
        size: 15,
        high: 34,
        every: 6 + k,
        color: "#eef4f4",
      }))
    ),
    ...GEYSERS.flatMap(({ x, y, level }, k): Plume[] => [
      // (il bouillonne, puis sa colonne ; sa vapeur, toujours un peu)
      {
        x,
        y,
        z: level + 1,
        puffs: 6,
        size: 8,
        high: 9,
        every: 0.8,
        color: "#dff4f8",
        breath: () => geysers.warning(k),
        straight: true,
      },
      {
        x,
        y,
        z: level,
        puffs: 22,
        size: 13,
        high: 92,
        every: 0.62,
        color: "#f4fbfd",
        breath: () => geysers.burst(k),
        straight: true,
      },
      {
        x,
        y,
        z: level + 1,
        puffs: 3,
        size: 9,
        high: 30,
        every: 5,
        color: "#eef4f4",
      },
    ]),
  ];
}

/** Deux faisceaux opposés, plats et croisés, qui s'effacent au loin */
function beamModel(): BufferGeometry {
  const spots: number[] = [];
  const tints: number[] = [];
  const put = (x: number, y: number, z: number, alpha: number) => {
    spots.push(x, y, z);
    tints.push(1, 0.62, 0.3, alpha);
  };
  for (const s of [1, -1]) {
    for (const [ny, nz] of [
      [1, 0],
      [0, 1],
    ]) {
      const [near, far, w] = [5, BEAM.long * s, BEAM.wide];
      for (const e of [1, -1]) {
        put(near * s, 0, 0, 0.42);
        put(far, 0, -30, 0);
        put(far, ny * w * e, -30 + nz * w * e, 0);
        put(near * s, 0, 0, 0.42);
        put(far, ny * w * e, -30 + nz * w * e, 0);
        put(near * s, ny * 4 * e, nz * 4 * e, 0.1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 4));
  return geometry;
}

export class BlackView extends ShoreView {
  private readonly beams: Mesh[] = [];
  private readonly lid: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    geysers: Geysers,
    private readonly found: () => boolean
  ) {
    super(scene, farScene, reach, {
      name: "cote-noire",
      ...BLACK,
      span: 900,
      detail: 1600,
      near: [rocksModel()],
      small: [shoreModel()],
      far: [rocksModel(true)],
      glows: blackGlows(),
      plumes: blackPlumes(geysers),
    });
    const beam = beamModel();
    for (const group of [this.near, this.far]) {
      const one = this.mesh(beam, this.glow);
      one.position.set(LIGHTHOUSE.x - BLACK.x, BLACK.y - LIGHTHOUSE.y, LANTERN);
      one.renderOrder = 5;
      group.add(one);
      this.beams.push(one);
    }
    const { x, y, z, way } = EMBER_CHEST;
    const chest = new Group();
    chest.position.set(x - BLACK.x, BLACK.y - y, z);
    chest.rotation.z = ((way - 90) * Math.PI) / 180;
    chest.scale.setScalar(CHEST_SCALE);
    this.lid = this.mesh(chestLid());
    this.lid.position.set(6.5, 0, 8);
    chest.add(this.mesh(chestBox()), this.lid);
    this.near.add(chest);
  }

  protected override live(dt: number) {
    for (const beam of this.beams) {
      beam.visible = this.night > 0.05;
      beam.rotation.z = (this.time / LAP) * Math.PI * 2;
    }
    const open = this.found() ? 1.9 : 0;
    this.lid.rotation.y +=
      (open - this.lid.rotation.y) * (1 - Math.exp(-dt * 5));
  }
}
