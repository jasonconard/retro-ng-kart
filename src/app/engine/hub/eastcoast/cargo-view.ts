import {
  BufferGeometry,
  Float32BufferAttribute,
  type Mesh,
  type Scene,
} from "three";
import {
  AXIS_Z,
  CAMP,
  CARGO,
  CARGO_LEVEL,
  CARGO_TURN,
  ENGINES,
  FIN_WING,
  FLARES,
  PARCELS,
  onMap,
} from "./cargo-layout";
import {
  campModel,
  farPlaneModel,
  hullModel,
  parcelModel,
  pileModel,
  scatterModel,
  shafts,
  wingsModel,
} from "./cargo-models";
import type { CargoRound } from "./cargo-round";
import { type Glow, type Plume, ShoreView } from "./shore-view";

/**
 * « Le Pélican posé », dessiné (cargo-models.ts) : l'avion, son camp, ses colis qui se
 * balancent, puis leur tas d'oreillers ; de jour, des rais de lumière par les trous de la
 * soute ; la nuit, le feu, les lampes, les fusées rouges et la balise de l'aile debout, qu'on
 * voit de très loin.
 */

const WARM = "#ffb55c";
const RED = "#ff4a34";
const L = CARGO_LEVEL;

const on = (
  u: number,
  v: number,
  z: number,
  size: number,
  color: string,
  beat: Glow["beat"],
  beacon?: number
): Glow => {
  const [x, y] = onMap(u, v);
  return { x, y, z, size, color, beat, ...(beacon ? { beacon } : {}) };
};

/** Les lampes des colis d'abord : éteintes une à une */
export function cargoGlows(): Glow[] {
  const wing = L + FIN_WING.tall;
  return [
    ...PARCELS.map((one, k): Glow => ({
      x: one.x,
      y: one.y,
      z: one.ground + one.up + 9,
      size: 26,
      color: "#ffd98a",
      beat: { every: 1.9, from: k * 0.41 },
      beacon: 0.006,
    })),
    on(
      FIN_WING.u + 15,
      FIN_WING.v - 24,
      wing + 3,
      74,
      RED,
      { every: 1.6, from: 0 },
      0.017
    ),
    on(FIN_WING.u + 6, FIN_WING.v - 10, L + 104, 34, WARM, "feu", 0.007),
    on(-333, -51, L + 137, 40, RED, { every: 1.6, from: 0.8 }, 0.01),
    ...FLARES.map(([x, y, z], k): Glow => ({
      x,
      y,
      z: z + 8,
      size: 30 + 4 * (k % 3),
      color: RED,
      beat: "feu",
      beacon: 0.006,
    })),
    on(CAMP.fire[0], CAMP.fire[1], L + 4, 44, "#ff9a3c", "feu", 0.009),
    on(CAMP.tent[0] + 3, CAMP.tent[1] + 3, L + 9, 26, WARM, "feu"),
    on(CAMP.table[0] + 4, CAMP.table[1] + 2, L + 6, 14, WARM, "feu"),
    // (la soute : ses plafonniers, ses deux bouches éclairées)
    ...[67, 29, -9, -47, -85].map((u) =>
      on(u, 0, AXIS_Z + 20, 24, WARM, "feu")
    ),
    ...[-180, -218, -256].map((u) =>
      on(u, -6 - (-150 - u) * 0.243, AXIS_Z + 20, 24, WARM, "feu")
    ),
    on(98, 0, AXIS_Z, 52, WARM, "feu", 0.01),
    on(-296, -42, AXIS_Z, 52, WARM, "feu", 0.01),
    on(208, 34, AXIS_Z - 1, 22, WARM, "feu"),
  ];
}

export function cargoPlumes(): Plume[] {
  const [fx, fy] = onMap(...CAMP.fire);
  const engine = ENGINES.find((one) => one.smokes)!;
  const [ex, ey] = onMap(engine.u, engine.v);
  return [
    {
      x: fx,
      y: fy,
      z: L + 7,
      puffs: 7,
      size: 9,
      high: 60,
      every: 5.5,
      color: "#d9d4cc",
    },
    {
      x: ex,
      y: ey,
      z: L + 10,
      puffs: 12,
      size: 17,
      high: 150,
      every: 9,
      color: "#5d5a5c",
    },
  ];
}

/** Les rais de lumière (u, v tournés vers la carte), plus clairs en haut */
function shaftModel(): BufferGeometry {
  const spots: number[] = [];
  const tints: number[] = [];
  const [c, s] = [Math.cos(CARGO_TURN), Math.sin(CARGO_TURN)];
  for (const [p, q, r, t] of shafts()) {
    for (const [one, alpha] of [
      [p, 0.3],
      [q, 0.3],
      [r, 0.05],
      [p, 0.3],
      [r, 0.05],
      [t, 0.05],
    ] as const) {
      spots.push(one[0] * c - one[1] * s, one[0] * s + one[1] * c, one[2]);
      tints.push(1, 0.94, 0.74, alpha);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 4));
  return geometry;
}

export class CargoView extends ShoreView {
  private readonly boxes: Mesh[] = [];
  private readonly piles: Mesh[] = [];
  private readonly rays: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly round: CargoRound
  ) {
    super(scene, farScene, reach, {
      name: "cargo",
      ...CARGO,
      span: 780,
      detail: 1500,
      near: [hullModel(), wingsModel()],
      small: [campModel(), scatterModel()],
      far: [farPlaneModel()],
      glows: cargoGlows(),
      plumes: cargoPlumes(),
    });
    const [box, pile] = [parcelModel(), pileModel()];
    for (const one of PARCELS) {
      const [crate, heap] = [this.mesh(box), this.mesh(pile)];
      crate.position.set(one.x - CARGO.x, CARGO.y - one.y, one.ground + one.up);
      heap.position.set(one.x - CARGO.x, CARGO.y - one.y, one.ground);
      this.small.add(crate, heap);
      this.boxes.push(crate);
      this.piles.push(heap);
    }
    this.rays = this.mesh(shaftModel(), this.air);
    this.rays.renderOrder = 4;
    this.near.add(this.rays);
  }

  protected override dark(k: number): boolean {
    return this.round.done[k] === true;
  }

  protected override live(_dt: number, close: boolean) {
    this.rays.visible = close && this.night < 0.5;
    if (!this.small.visible) {
      return;
    }
    for (const [k, box] of this.boxes.entries()) {
      const { up, look } = PARCELS[k];
      const done = this.round.done[k];
      box.visible = !done;
      this.piles[k].visible = done && look !== "eau";
      // (il se balance au bout de ses cordes, ou danse sur l'eau)
      const t = this.time * 1.1 + k;
      box.rotation.y = 0.09 * Math.sin(t);
      box.rotation.x = 0.07 * Math.cos(t * 0.8);
      box.position.z =
        PARCELS[k].ground +
        up +
        (look === "arbre" ? 0 : 0.8 * Math.sin(t * 1.3));
    }
  }
}
