import { Mesh, MeshBasicMaterial, Object3D } from "three";
import { LowPolyBuilder } from "../../world/lowpoly";
import type { IslandNpc } from "../island";
import { QUEST_MODELS, RIDING_MODELS } from "./quest-models";
import { KartFrame, QuestRides } from "./quest-ride";
import type { QuestThing } from "./quest-table";

/**
 * Les petites quêtes dessinées sur l'île : l'objet à retrouver (il tourne et flotte un
 * peu, un « ! » au-dessus ; un farceur se sauve d'un bond), ce qu'on transporte à côté du
 * kart (quest-ride.ts), et le « ! » sur l'habitant qui a une quête à proposer ou qui
 * attend le joueur. Avec le matériau des parcours des défis :
 * aucun matériau nouveau, tout est fait au chargement, caché, puis déplacé.
 */

type HeightAt = (x: number, y: number) => number;

/** Ce qu'il y a à dessiner (quest.service.ts) */
export interface QuestMarks {
  thing: QuestThing | null;
  /** Où est l'objet (px de la carte) */
  x: number;
  y: number;
  /** Il est en route avec le kart (retrouvé, ou un colis) */
  follows: boolean;
  /** Le cap du kart (degrés, 0 au sud, 90 à l'est), et sa hauteur */
  turn: number;
  h: number;
  /** L'habitant sous le « ! » */
  sign: IslandNpc | null;
}

/** Montrés en deçà de (px du kart) */
const SEEN = 1500;
/** Un farceur qui se sauve : ses bonds, en tant de s ; plus loin, c'est un autre objet */
const FLEES = 1.1;
const FLEE_FAR = 420;
const GOLD = "#ffcf3a";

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
  private readonly kart = { x: 0, y: 0, h: 0, turn: 0 };
  private readonly sign: Mesh;
  private readonly finger: Mesh;
  /** Ce qui change d'allure en route (le mouton gonflé, le tapis déroulé…) */
  private readonly riding = new Map<QuestThing, Mesh>();
  private readonly rides: QuestRides;
  /** L'objet au sol : où il était, où il va, depuis quand (ms) */
  private readonly spot = {
    thing: null as QuestThing | null,
    x: 0,
    y: 0,
    fromX: 0,
    fromY: 0,
    at: 0,
  };
  private followed = false;

  /** La pose du kart telle qu'elle est dessinée */
  set kartFrame(frame: KartFrame) {
    this.rides.kartFrame = frame;
  }

  /** Ce qui pèse à l'arrière du kart (quest-burden.ts) */
  get burden() {
    return this.rides.burden;
  }

  constructor(
    parent: Object3D,
    private readonly material: MeshBasicMaterial,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    for (const thing of Object.keys(QUEST_MODELS) as QuestThing[]) {
      this.things.set(thing, this.mesh(QUEST_MODELS[thing]));
      const riding = RIDING_MODELS[thing];
      if (riding) {
        this.riding.set(thing, this.mesh(riding));
      }
    }
    this.rides = new QuestRides(this.root, (draw) => this.mesh(draw), heightAt);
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
    // (le cap d'abord, puis le balancement : une roue roule droit devant elle)
    mesh.rotation.order = "ZYX";
    this.root.add(mesh);
    return mesh;
  }

  /** Une image ; `marks` null : rien (hors de l'île, une course) */
  update(now: number, kartX: number, kartY: number, marks: QuestMarks | null) {
    for (const mesh of this.things.values()) {
      mesh.visible = false;
    }
    for (const mesh of this.riding.values()) {
      mesh.visible = false;
    }
    this.finger.visible = false;
    this.sign.visible = false;
    if (!marks) {
      this.rides.stop(now);
      this.followed = false;
      return;
    }
    const { thing } = marks;
    const follows = !!thing && marks.follows;
    if (this.followed && !follows) {
      this.rides.stop(now, true);
    }
    this.followed = follows;
    if (thing && follows) {
      this.kart.x = kartX;
      this.kart.y = kartY;
      this.kart.h = marks.h;
      this.kart.turn = marks.turn;
      const mesh = this.riding.get(thing) ?? this.things.get(thing)!;
      this.rides.update(now, thing, mesh, this.kart);
    } else if (thing) {
      this.place(now, this.things.get(thing)!, marks, kartX, kartY);
    }
    this.rides.flyOff(now);
    const npc = marks.sign;
    if (
      npc &&
      Math.hypot(npc.x - kartX, npc.y - kartY) < SEEN &&
      this.loaded(npc.x, npc.y)
    ) {
      this.sign.position.set(
        npc.x,
        -npc.y,
        (npc.h ?? this.heightAt(npc.x, npc.y)) +
          npc.head +
          5 +
          Math.sin(now / 300) * 1.2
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
    const { spot } = this;
    if (
      spot.thing !== marks.thing ||
      spot.x !== marks.x ||
      spot.y !== marks.y
    ) {
      // (la même chose, un peu plus loin : elle s'est sauvée)
      const flees =
        spot.thing === marks.thing &&
        Math.hypot(marks.x - spot.x, marks.y - spot.y) < FLEE_FAR;
      spot.fromX = flees ? spot.x : marks.x;
      spot.fromY = flees ? spot.y : marks.y;
      spot.at = flees ? now : -Infinity;
      spot.thing = marks.thing;
      spot.x = marks.x;
      spot.y = marks.y;
    }
    const run = Math.min(1, (now - spot.at) / 1000 / FLEES);
    const x = spot.fromX + (spot.x - spot.fromX) * run;
    const y = spot.fromY + (spot.y - spot.fromY) * run;
    mesh.visible = Math.hypot(x - kartX, y - kartY) < SEEN && this.loaded(x, y);
    if (!mesh.visible) {
      return;
    }
    // (trois grands bonds)
    const ground =
      this.heightAt(x, y) + Math.abs(Math.sin(run * Math.PI * 3)) * 13;
    // (le mouton, lui, garde les pieds au sol et boude sur place)
    const still = marks.thing === "sheep";
    mesh.position.set(
      x,
      -y,
      ground + (still ? 0 : 2.5 + Math.sin(now / 420) * 1.2)
    );
    mesh.rotation.set(0, 0, still ? Math.sin(now / 1700) * 0.5 : now / 1100);
    mesh.scale.setScalar(1);
    this.finger.position.set(x, -y, ground + 22 + Math.sin(now / 300) * 1.5);
    this.finger.rotation.z = now / 900;
    this.finger.visible = true;
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [
      ...this.things.values(),
      ...this.riding.values(),
      this.sign,
      this.finger,
    ]) {
      mesh.geometry.dispose();
    }
    this.rides.dispose();
  }
}
