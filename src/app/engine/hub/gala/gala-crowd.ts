import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
} from "three";
import { figureModel, figureOf, FIGURES, WAITER } from "./gala-folk";
import { DOMAIN, type Guest, type Spot } from "./gala-layout";

/**
 * Les invités debout, dedans ou dehors : quelques silhouettes répétées, chacune à sa
 * place ; devant le kart, ils font un pas de côté, puis reviennent.
 */

/** Ils s'écartent d'un kart à moins de ça (px) ; la part du chemin faite en une seconde */
const SHY = 17;
const QUICK = 7;

export class GalaCrowd {
  readonly meshes: readonly InstancedMesh[];
  private readonly geometries: BufferGeometry[] = [];
  /** Pour chacun : son maillage, sa place dedans, son pas de côté */
  private readonly slots: readonly (readonly [number, number])[];
  private readonly aside: Float32Array;
  private readonly spot = new Object3D();

  constructor(
    private readonly people: readonly Guest[],
    /** Combien de serveurs, à la fin de la liste */
    waiters: number,
    material: MeshBasicMaterial,
    private readonly origin: Spot,
    lit: boolean
  ) {
    const kinds = people.map((who, k) =>
      k >= people.length - waiters ? WAITER : figureOf(who, k)
    );
    const counts = Array<number>(FIGURES).fill(0);
    this.slots = kinds.map((kind) => [kind, counts[kind]++]);
    this.aside = new Float32Array(people.length * 2);
    this.meshes = counts.map((count, kind) => {
      const geometry = figureModel(kind, lit);
      this.geometries.push(geometry);
      const mesh = new InstancedMesh(geometry, material, Math.max(1, count));
      mesh.count = count;
      mesh.name = "gala-invites";
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    });
    for (let k = 0; k < people.length; k++) {
      this.place(k);
    }
  }

  private place(k: number) {
    const { u, v, way } = this.people[k];
    const { spot, aside, origin } = this;
    const [kind, slot] = this.slots[k];
    spot.position.set(
      DOMAIN.x + u + aside[2 * k] - origin[0],
      origin[1] - DOMAIN.y - v - aside[2 * k + 1],
      0.3
    );
    spot.rotation.set(0, 0, -way);
    spot.updateMatrix();
    this.meshes[kind].setMatrixAt(slot, spot.matrix);
    this.meshes[kind].instanceMatrix.needsUpdate = true;
  }

  /** Chacun se pousse devant le kart en (x, y) sur la carte */
  render(dt: number, x: number, y: number) {
    const [u, v] = [x - DOMAIN.x, y - DOMAIN.y];
    const { aside, people } = this;
    const share = Math.min(1, dt * QUICK);
    for (const [k, person] of people.entries()) {
      const [du, dv] = [person.u - u, person.v - v];
      const away = Math.hypot(du, dv);
      const push = away < SHY ? (SHY - away) / Math.max(1, away) : 0;
      const [a, b] = [aside[2 * k], aside[2 * k + 1]];
      if (push === 0 && Math.abs(a) + Math.abs(b) < 0.02) {
        continue;
      }
      aside[2 * k] = a + (du * push - a) * share;
      aside[2 * k + 1] = b + (dv * push - b) * share;
      this.place(k);
    }
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
  }
}

/**
 * Des ronds dans la salle de bal : deux tours sans s'arrêter, et l'orchestre s'emballe
 * quelques secondes. `tempo` : 1 d'habitude, FAST au plus fort.
 */
const FAST = 2.4;
const HOLD = 6;
export class Donuts {
  tempo = 1;
  private turned = 0;
  private left = 0;
  private x = Number.NaN;
  private y = 0;
  private way = 0;

  step(dt: number, x: number, y: number, inside: boolean) {
    const [dx, dy] = [x - this.x, y - this.y];
    const far = Math.hypot(dx, dy);
    if (!inside || !(far < 60)) {
      this.x = x;
      this.y = y;
      this.turned = 0;
    } else if (far > 1.5) {
      const way = Math.atan2(dy, dx);
      const turn = Math.atan2(
        Math.sin(way - this.way),
        Math.cos(way - this.way)
      );
      // (dans l'autre sens, ou tout droit : le compte retombe)
      this.turned =
        turn * this.turned < 0 ? 0 : this.turned * (1 - 0.12 * dt) + turn;
      this.way = way;
      this.x = x;
      this.y = y;
      if (Math.abs(this.turned) > Math.PI * 4) {
        this.turned = 0;
        this.left = HOLD;
      }
    }
    this.left = Math.max(0, this.left - dt);
    const goal = this.left > 0 ? FAST : 1;
    this.tempo += (goal - this.tempo) * Math.min(1, dt * 2);
  }
}
