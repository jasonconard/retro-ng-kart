import { Mesh, MeshBasicMaterial, Object3D } from "three";
import { LowPolyBuilder } from "../../world/lowpoly";
import { dataModel } from "../hub-props";
import type { IslandNpc } from "../island";
import { LIVESTOCK_MODELS } from "../livestock-models";
import type { QuestThing } from "./quest-table";

/**
 * Les petites quêtes dessinées sur l'île : l'objet à retrouver (il tourne et flotte un
 * peu, un « ! » au-dessus), le mouton qui suit le kart, et le « ! » sur l'habitant qui a
 * une quête à proposer ou qui attend le joueur. Avec le matériau des parcours des défis :
 * aucun matériau nouveau, tout est fait au chargement, caché, puis déplacé.
 */

type HeightAt = (x: number, y: number) => number;

/** Ce qu'il y a à dessiner (quest.service.ts) */
export interface QuestMarks {
  thing: QuestThing | null;
  /** Où est l'objet (px de la carte) */
  x: number;
  y: number;
  /** Il suit le kart (le mouton retrouvé) */
  follows: boolean;
  /** Le cap du kart (degrés, 0 au sud, 90 à l'est) : il trotte à son côté */
  turn: number;
  /** L'habitant sous le « ! » */
  sign: IslandNpc | null;
}

/** Montrés en deçà de (px du kart) */
const SEEN = 1500;
/** Le mouton trotte à côté du kart (px : sur son flanc, un peu devant la caméra) */
const FLANK = 22;
const AHEAD = 20;
/** Il traîne d'autant au plus (px) ; plus loin que `LOST`, il est là d'un bond */
const LAG = 8;
const LOST = 500;
const GOLD = "#ffcf3a";

/** Les objets, le pied en z = 0, le devant +y (unités : px) */
const THINGS: Record<QuestThing, (b: LowPolyBuilder) => void> = {
  broom: (b) => {
    b.prism([0, 0, 4], [0, 0, 15], 0.45, 0.45, 6, "#a8743e", undefined, true);
    b.prism([0, 0, 0], [0, 0, 4.4], 2.4, 0.9, 7, "#e6b84a", undefined, true);
    b.prism([0, 0, 3.6], [0, 0, 4.6], 1.2, 1, 7, "#c0392b");
  },
  sheep: (b) => dataModel(b, LIVESTOCK_MODELS[0]),
  kite: (b) => {
    // (un losange dressé, ses quatre toiles, sa queue de rubans)
    const [top, left, right, low] = [
      [0, 0, 15],
      [-4.6, 0, 10],
      [4.6, 0, 10],
      [0, 0, 3],
    ] as [number, number, number][];
    const mid: [number, number, number] = [0, 0.9, 10];
    b.tri(top, left, mid, "#ff6f91", true);
    b.tri(top, mid, right, "#ffd166", true);
    b.tri(left, low, mid, "#ffd166", true);
    b.tri(right, mid, low, "#ff6f91", true);
    for (let k = 0; k < 3; k++) {
      b.box(
        [k % 2 ? 0.8 : -0.8, 0, 2.2 - k],
        1.8,
        0.5,
        0.6,
        0.3,
        "#5cc8ff",
        true
      );
    }
  },
  hat: (b) => {
    b.prism([0, 0, 0], [0, 0, 2], 3.6, 3.6, 9, "#f4efe6", undefined, true);
    b.prism([0, 0, 2], [0, 0, 6.4], 3.3, 1.2, 9, "#c8322d");
    b.blob([0, 0, 7.4], 1.7, 1.7, "#f4efe6", 0.12);
  },
  mitten: (b) => {
    b.prism([0, 0, 0], [0, 0, 1.8], 2.3, 2.3, 8, "#f4efe6", undefined, true);
    b.blob([0, 0, 4.8], 2.5, 3.6, "#d23b3b", 0.05);
    b.blob([2.4, 0, 4.2], 1.1, 1.8, "#d23b3b", 0.05);
  },
  bucket: (b) => {
    b.prism([0, 0, 0], [0, 0, 6], 2.4, 3.5, 9, "#8fa3b0", "#4fb4e8", true);
    b.prism([0, 0, 5.4], [0, 0, 6.3], 3.7, 3.7, 9, "#5f717d", "#4fb4e8");
    b.box([-3.3, 0, 6], 0.5, 0.5, 3, 0, "#5f717d");
    b.box([3.3, 0, 6], 0.5, 0.5, 3, 0, "#5f717d");
    b.box([0, 0, 8.6], 7, 0.5, 0.5, 0, "#5f717d", true);
  },
  lantern: (b) => {
    b.prism([0, 0, 0], [0, 0, 1.2], 2.6, 2.6, 6, "#3b2b25", undefined, true);
    b.blob([0, 0, 4.2], 2.7, 3, "#ffb03a", 0.04, true);
    b.prism([0, 0, 7], [0, 0, 8.8], 3, 0.6, 6, "#a8322d", undefined, true);
    b.box([0, 0, 8.8], 0.5, 0.5, 2, 0, "#3b2b25");
  },
  carpet: (b) => {
    b.prism([-7, 0, 2.4], [7, 0, 2.4], 2.4, 2.4, 9, "#b3282d", "#e8b04a", true);
    for (const x of [-4.4, 4.4]) {
      b.prism(
        [x - 0.6, 0, 2.4],
        [x + 0.6, 0, 2.4],
        2.6,
        2.6,
        9,
        "#e8b04a",
        undefined,
        true
      );
    }
    b.box([0, 3, 0], 13, 3.4, 0.4, 0, "#8e1f24");
  },
  gear: (b) => {
    // (debout, l'axe vers +y)
    b.prism([0, -1, 6], [0, 1, 6], 4.2, 4.2, 10, "#c08a3e", undefined, true);
    b.prism([0, -1.3, 6], [0, 1.3, 6], 1.5, 1.5, 8, "#4a4e55", undefined, true);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.box(
        [Math.cos(a) * 4.7, 0, 5.2 + Math.sin(a) * 4.7],
        1.7,
        2,
        1.7,
        0,
        "#c08a3e",
        true
      );
    }
  },
  buoy: (b) => {
    // (un anneau debout de douze morceaux, rouges et blancs)
    for (let k = 0; k < 12; k++) {
      const at = (i: number): [number, number, number] => [
        Math.cos((i / 12) * Math.PI * 2) * 4.4,
        0,
        5.9 + Math.sin((i / 12) * Math.PI * 2) * 4.4,
      ];
      b.prism(at(k), at(k + 1), 1.5, 1.5, 6, k % 3 ? "#f4efe6" : "#d8332e");
    }
  },
};

/** Le « ! » : une goutte et son point */
function exclamation(b: LowPolyBuilder) {
  const ring = (z: number, r: number): [number, number, number][] =>
    Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    });
  // (il brille de lui-même, comme son point : on le voit de loin, la nuit aussi)
  const rings = [ring(2.8, 0.6), ring(6.2, 1.3), ring(7.2, 0.9)];
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k < 6; k++) {
      const [a, c] = [rings[r][k], rings[r][(k + 1) % 6]];
      const [d, e] = [rings[r + 1][k], rings[r + 1][(k + 1) % 6]];
      b.tri(a, c, e, GOLD, false, true);
      b.tri(a, e, d, GOLD, false, true);
    }
  }
  for (let k = 1; k < 5; k++) {
    b.tri(rings[2][0], rings[2][k], rings[2][k + 1], GOLD, false, true);
    b.tri(rings[0][0], rings[0][k + 1], rings[0][k], GOLD, false, true);
  }
  b.blob([0, 0, 1], 1, 1, GOLD, 0.04, true);
}

export class HubQuests {
  readonly root = new Object3D();
  private readonly things = new Map<QuestThing, Mesh>();
  private readonly sign: Mesh;
  private readonly finger: Mesh;
  private readonly sheep = { x: 0, y: 0, now: 0, at: false };

  constructor(
    parent: Object3D,
    private readonly material: MeshBasicMaterial,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    for (const thing of Object.keys(THINGS) as QuestThing[]) {
      this.things.set(thing, this.mesh(THINGS[thing]));
    }
    this.sign = this.mesh(exclamation);
    this.finger = this.mesh(exclamation);
    parent.add(this.root);
  }

  private mesh(draw: (b: LowPolyBuilder) => void): Mesh {
    const b = new LowPolyBuilder(() => 0, 29);
    b.albedo = true;
    draw(b);
    const mesh = b.mesh() ?? new Mesh();
    (mesh.material as MeshBasicMaterial).dispose?.();
    mesh.material = this.material;
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Une image ; `marks` null : rien (hors de l'île, une course) */
  update(now: number, kartX: number, kartY: number, marks: QuestMarks | null) {
    for (const [thing, mesh] of this.things) {
      mesh.visible = !!marks && marks.thing === thing;
    }
    this.finger.visible = false;
    this.sign.visible = false;
    if (!marks) {
      this.sheep.at = false;
      return;
    }
    const mesh = marks.thing ? this.things.get(marks.thing)! : null;
    if (mesh && marks.follows) {
      this.follow(now, mesh, marks.turn, kartX, kartY);
    } else if (mesh) {
      this.sheep.at = false;
      this.place(now, mesh, marks, kartX, kartY);
    }
    const npc = marks.sign;
    if (
      npc &&
      Math.hypot(npc.x - kartX, npc.y - kartY) < SEEN &&
      this.loaded(npc.x, npc.y)
    ) {
      this.sign.position.set(
        npc.x,
        -npc.y,
        this.heightAt(npc.x, npc.y) + npc.head + 5 + Math.sin(now / 300) * 1.2
      );
      this.sign.rotation.z = now / 900;
      this.sign.visible = true;
    }
  }

  /** L'objet à sa place, son « ! » au-dessus */
  private place(
    now: number,
    mesh: Mesh,
    marks: QuestMarks,
    kartX: number,
    kartY: number
  ) {
    const { x, y } = marks;
    mesh.visible = Math.hypot(x - kartX, y - kartY) < SEEN && this.loaded(x, y);
    if (!mesh.visible) {
      return;
    }
    const ground = this.heightAt(x, y);
    // (le mouton, lui, garde les pieds au sol et boude sur place)
    const still = marks.thing === "sheep";
    mesh.position.set(
      x,
      -y,
      ground + (still ? 0 : 2.5 + Math.sin(now / 420) * 1.2)
    );
    mesh.rotation.z = still ? Math.sin(now / 1700) * 0.5 : now / 1100;
    this.finger.position.set(x, -y, ground + 22 + Math.sin(now / 300) * 1.5);
    this.finger.rotation.z = now / 900;
    this.finger.visible = true;
  }

  /** Le mouton à côté du kart, à petits bonds, un peu en retard */
  private follow(
    now: number,
    mesh: Mesh,
    turn: number,
    kartX: number,
    kartY: number
  ) {
    const sheep = this.sheep;
    const heading = (turn * Math.PI) / 180;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const toX = kartX + sin * AHEAD - cos * FLANK;
    const toY = kartY + cos * AHEAD + sin * FLANK;
    const dt = Math.min(0.1, Math.max(0, (now - sheep.now) / 1000));
    sheep.now = now;
    const dx = toX - sheep.x;
    const dy = toY - sheep.y;
    const d = Math.hypot(dx, dy);
    const lost = !sheep.at || d > LOST;
    if (lost) {
      sheep.x = toX;
      sheep.y = toY;
      sheep.at = true;
    } else {
      const k = Math.max(1 - Math.exp(-dt * 5), d > LAG ? 1 - LAG / d : 0);
      sheep.x += dx * k;
      sheep.y += dy * k;
    }
    const trots = !lost && d > 2;
    mesh.rotation.z = trots
      ? Math.atan2(-dy, dx) - Math.PI / 2
      : heading + Math.PI;
    mesh.position.set(
      sheep.x,
      -sheep.y,
      this.heightAt(sheep.x, sheep.y) +
        (trots ? Math.abs(Math.sin(now / 110)) * 3 : 0)
    );
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [...this.things.values(), this.sign, this.finger]) {
      mesh.geometry.dispose();
    }
  }
}
