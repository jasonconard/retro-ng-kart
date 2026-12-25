import { type Mesh, type Scene } from "three";
import type { Glow } from "../eastcoast/shore-view";
import { ShoreView } from "../eastcoast/shore-view";
import { BELLS, CABINS, CANOPY, HUNG, OWL, POSTS } from "./canopy-layout";
import {
  BELL_UP,
  EYE,
  PAPERS,
  bellModel,
  cabinsModel,
  farModels,
  giantsModel,
  owlBody,
  owlHead,
  smallModel,
} from "./canopy-models";
import type { CanopyRound } from "./canopy-round";

/**
 * Hautebranche, dessiné (canopy-models.ts) : ses gros morceaux, ses petites choses, sa
 * silhouette au loin ; le Grand Hibou tourne la tête, un quart de tour après l'autre ; la nuit,
 * ses quatre yeux et les lanternes entre les arbres se voient de très loin.
 */

/** Les yeux d'abord (ils suivent la tête), puis les cloches (allumées en sonnant) */
const EYES = 4;

export function canopyGlows(): Glow[] {
  const at = { x: OWL.x, y: OWL.y, z: OWL.neck + EYE.z };
  return [
    ...Array.from({ length: EYES }, (): Glow => ({
      ...at,
      size: 46,
      color: "#ffae35",
      beat: "lave",
      beacon: 0.019,
    })),
    ...BELLS.map((one): Glow => ({
      x: one.x,
      y: one.y,
      z: one.z + BELL_UP - 3,
      size: 30,
      color: "#ffe28a",
      beat: "feu",
    })),
    ...HUNG.map((one, k): Glow => ({
      x: one.x,
      y: one.y,
      z: one.z,
      size: one.size,
      color: PAPERS[one.tint % PAPERS.length],
      beat: "feu",
      ...(k % 2 === 0 ? { beacon: 0.0065 } : {}),
    })),
    ...POSTS.map((one): Glow => ({
      x: one.x,
      y: one.y,
      z: one.z,
      size: one.size,
      color: PAPERS[one.tint % PAPERS.length],
      beat: "feu",
    })),
    // (les cabanes : une lueur devant chaque porte ; le ventre du hibou, des deux côtés)
    ...CABINS.map((one): Glow => ({
      x: one.x + one.to[0] * (one.r + 4),
      y: one.y + one.to[1] * (one.r + 4),
      z: one.z + 8,
      size: 26,
      color: "#ffc877",
      beat: "feu",
    })),
    ...[1, -1].map((s): Glow => ({
      x: OWL.x,
      y: OWL.y + s * (OWL.r + 4),
      z: OWL.low + 38,
      size: 44,
      color: "#ffc877",
      beat: "feu",
      beacon: 0.009,
    })),
  ];
}

/** Un quart de tour toutes les tant de secondes, en tant de temps */
const LOOK_EVERY = 9;
const LOOK_TIME = 1.6;
/** Le cap de la tête (rad) à un moment */
export function headTurn(time: number): number {
  const n = Math.floor(time / LOOK_EVERY);
  const t = Math.min(1, (time % LOOK_EVERY) / LOOK_TIME);
  // (tantôt un quart de tour, tantôt un peu moins : il regarde où il veut)
  const at = (k: number) => k * 0.95 + 0.5 * Math.sin(k * 2.4);
  return at(n - 1) + (at(n) - at(n - 1)) * t * t * (3 - 2 * t);
}

/** Une cloche qui vient de sonner se balance (s) */
const SWING = 4;

export class CanopyView extends ShoreView {
  private readonly heads: Mesh[] = [];
  private readonly bells: Mesh[] = [];
  private readonly rung: number[] = BELLS.map(() => Infinity);
  private readonly lamps: Glow[];

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly round: CanopyRound
  ) {
    const glows = canopyGlows();
    super(scene, farScene, reach, {
      name: "hautebranche",
      ...CANOPY,
      span: 620,
      detail: 1300,
      near: [giantsModel(), cabinsModel(), owlBody()],
      small: [smallModel()],
      far: farModels(),
      glows,
      plumes: [],
    });
    this.lamps = glows;
    for (const [group, model] of [
      [this.near, owlHead()],
      [this.far, owlHead(true)],
    ] as const) {
      const head = this.mesh(model);
      head.position.set(0, 0, OWL.neck);
      group.add(head);
      this.heads.push(head);
    }
    const bell = bellModel();
    for (const one of BELLS) {
      const mesh = this.mesh(bell);
      mesh.position.set(one.x - CANOPY.x, CANOPY.y - one.y, one.z + BELL_UP);
      mesh.rotation.order = "ZYX";
      mesh.rotation.z = -one.way;
      this.near.add(mesh);
      this.bells.push(mesh);
    }
    this.look();
  }

  protected override dark(k: number): boolean {
    const bell = k - EYES;
    return bell >= 0 && bell < BELLS.length && !this.round.done[bell];
  }

  /** La tête et ses yeux, au même cap */
  private look() {
    const turn = headTurn(this.time);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    for (const head of this.heads) {
      head.rotation.z = turn;
    }
    for (let k = 0; k < EYES; k++) {
      const u = (k & 1 ? 1 : -1) * EYE.x;
      const v = (k & 2 ? 1 : -1) * (EYE.out + 5);
      const one = this.lamps[k];
      one.x = OWL.x + u * c - v * s;
      one.y = OWL.y - (u * s + v * c);
    }
  }

  protected override live(dt: number, close: boolean) {
    this.look();
    if (!close) {
      return;
    }
    for (const [k, mesh] of this.bells.entries()) {
      this.rung[k] = this.round.done[k]
        ? Math.min(this.rung[k], SWING) - dt
        : Infinity;
      const left = this.rung[k];
      mesh.rotation.y =
        left > 0 && left <= SWING
          ? 0.75 * (left / SWING) * Math.sin(left * 7.5)
          : 0.05 * Math.sin(this.time * 0.9 + k);
    }
  }
}
