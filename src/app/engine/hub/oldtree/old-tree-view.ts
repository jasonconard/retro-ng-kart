import {
  type BufferGeometry,
  Group,
  Mesh,
  type MeshBasicMaterial,
  type Scene,
} from "three";
import { TINY_WORLD } from "../progression/shrink";
import { AMBER_TREASURE, DROP, FLOORS, OLD_TREE } from "./old-tree";
import {
  amberTear,
  antModel,
  insectModel,
  treeInside,
  treeShell,
  waterDrop,
} from "./old-tree-models";
import { ANT_COUNT, ANT_LAP, ANT_TRAIL, ROOT_FOLK } from "./tree-folk";

/** Le dedans n'est dessiné que depuis lui, ou d'aussi près de son pied (px) */
const INSIDE_SEEN = 95;
/** Les habitants des galeries : d'aussi près d'eux (unités de l'arbre) */
const FOLK_SEEN = 330;
/** Le cap d'un habitant (0 : vers −v) ; son modèle regarde +y */
const facing = (turn: number) => Math.PI - (turn * Math.PI) / 180;

/** Les gouttes de la Goutte : où, leur retard ; elles tombent en DROP_FALL secondes */
const DROPS = [
  { u: DROP.u + 9, v: DROP.v - 9, late: 0 },
  { u: DROP.u + 4, v: DROP.v - 13, late: 1.3 },
  { u: DROP.u + 15, v: DROP.v - 6, late: 2.6 },
];
const DROP_EVERY = 3.4;
const DROP_FALL = 0.7;
const DROP_HIGH = 25;

/** La longueur du tour des ouvrières, tronçon par tronçon */
const LEGS = ANT_TRAIL.map(([u, v], k) => {
  const [nu, nv] = ANT_TRAIL[(k + 1) % ANT_TRAIL.length];
  return { u, v, du: nu - u, dv: nv - v, long: Math.hypot(nu - u, nv - v) };
});
const LAP = LEGS.reduce((sum, leg) => sum + leg.long, 0);

/** Le vieil arbre (old-tree-models.ts), présent dès le chargement, à sa place */
export class OldTreeView {
  private readonly near = new Group();
  private readonly inside = new Group();
  private readonly life = new Group();
  private readonly far: Mesh;
  private readonly folk: Mesh[];
  private readonly ants: Mesh[];
  private readonly drops: Mesh[];
  private readonly amber: Mesh;
  private readonly geometries: BufferGeometry[] = [];
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly material: MeshBasicMaterial,
    private readonly found: () => boolean
  ) {
    const { x, y, way, base } = OLD_TREE;
    this.far = this.mesh(treeShell(false));
    for (const one of [this.near, this.far]) {
      one.name = "old-tree";
      one.position.set(x, -y, base);
      one.scale.setScalar(TINY_WORLD);
      one.rotation.z = ((way + 180) * Math.PI) / 180;
    }
    this.folk = ROOT_FOLK.map((one) => {
      const mesh = this.mesh(insectModel(one));
      mesh.position.set(-one.u, one.v, FLOORS[one.level]);
      mesh.rotation.z = facing(one.turn);
      return mesh;
    });
    const loads = [0, 1, 2].map((load) => antModel(load));
    this.geometries.push(...loads);
    this.ants = Array.from(
      { length: ANT_COUNT },
      (_, k) => new Mesh(loads[k % 3], material)
    );
    const drop = waterDrop();
    this.geometries.push(drop);
    this.drops = DROPS.map(({ u, v }) => {
      const mesh = new Mesh(drop, material);
      mesh.position.set(-u, v, 0);
      return mesh;
    });
    this.amber = this.mesh(amberTear());
    this.life.add(
      ...this.folk.filter((_, k) => ROOT_FOLK[k].level === 0),
      ...this.ants,
      ...this.drops,
      this.amber
    );
    this.inside.add(this.mesh(treeInside()), this.life);
    this.near.add(
      this.mesh(treeShell(true)),
      this.inside,
      ...this.folk.filter((_, k) => ROOT_FOLK[k].level !== 0)
    );
    scene.add(this.near);
    farScene.add(this.far);
  }

  private mesh(geometry: BufferGeometry): Mesh {
    this.geometries.push(geometry);
    return new Mesh(geometry, this.material);
  }

  render(dt: number, cameraX: number, cameraY: number, height: number) {
    const away = Math.hypot(cameraX - OLD_TREE.x, cameraY - OLD_TREE.y);
    this.near.visible = away < this.reach - OLD_TREE.reach * TINY_WORLD;
    this.far.visible = !this.near.visible;
    this.inside.visible = away < INSIDE_SEEN;
    if (!this.near.visible) {
      return;
    }
    this.time += dt;
    // (en haut, le village d'en bas ne se voit plus)
    this.life.visible =
      height < OLD_TREE.base + FLOORS[1] * TINY_WORLD &&
      away < FOLK_SEEN * TINY_WORLD;
    for (const [k, mesh] of this.folk.entries()) {
      const { kind, level, turn } = ROOT_FOLK[k];
      if (level === 0 && !(this.inside.visible && this.life.visible)) {
        continue;
      }
      const t = this.time + k * 1.9;
      // (la fourmi dirige à grands gestes, le grillon joue, les autres se balancent)
      const busy = kind === "fourmi" || kind === "grillon";
      mesh.position.z =
        FLOORS[level] +
        (kind === "chenille" ? Math.abs(Math.sin(t * 2.2)) * 0.5 : 0);
      mesh.rotation.y = busy ? Math.sin(t * 7) * 0.09 : 0;
      mesh.rotation.z = facing(turn) + Math.sin(t * (busy ? 1.4 : 0.6)) * 0.22;
    }
    if (!this.inside.visible || !this.life.visible) {
      return;
    }
    for (const [k, ant] of this.ants.entries()) {
      this.march(ant, k);
    }
    for (const [k, drop] of this.drops.entries()) {
      const t = (this.time + DROPS[k].late) % DROP_EVERY;
      const fall = Math.min(1, t / DROP_FALL);
      drop.visible = fall < 1 || t > DROP_EVERY - 1.2;
      drop.position.z =
        FLOORS[0] + (fall < 1 ? (1 - fall * fall) * DROP_HIGH : DROP_HIGH);
      // (elle gonfle au plafond avant de se détacher)
      drop.scale.setScalar(
        fall < 1 ? 1 : Math.max(0.05, (t - DROP_EVERY + 1.2) / 1.2)
      );
    }
    this.amber.visible = !this.found();
    this.amber.position.set(
      -AMBER_TREASURE.u,
      AMBER_TREASURE.v,
      FLOORS[0] + 6.4 + Math.sin(this.time * 1.6) * 0.6
    );
    this.amber.rotation.z = this.time * 0.7;
  }

  /** Une ouvrière sur le tour (tree-folk.ts), à son rang */
  private march(ant: Mesh, k: number) {
    let along = ((this.time / ANT_LAP + k / ANT_COUNT) % 1) * LAP;
    for (const leg of LEGS) {
      if (along <= leg.long) {
        const t = along / leg.long;
        const hop = Math.abs(Math.sin(this.time * 9 + k)) * 0.25;
        ant.position.set(
          -(leg.u + leg.du * t),
          leg.v + leg.dv * t,
          FLOORS[0] + hop
        );
        const want = Math.atan2(leg.du, leg.dv);
        const turn = want - ant.rotation.z;
        ant.rotation.z +=
          (turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))) * 0.15;
        return;
      }
      along -= leg.long;
    }
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
  }
}
