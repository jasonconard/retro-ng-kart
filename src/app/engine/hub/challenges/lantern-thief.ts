import { Mesh, MeshBasicMaterial, Object3D } from "three";
import { LowPolyBuilder } from "../../world/lowpoly";
import { VILLAGER } from "../hub-props";
import type { IslandNpc } from "../island";
import { folkModel } from "../village/folk-models";
import { allThemes } from "./theme-courses";
import { CHASE, RoutePath, ThemePose } from "./theme-rules";

/**
 * LE VOLEUR DE LANTERNES (2026-12-29) : un singe, à pied. Il attend devant le départ, la
 * lanterne à la main, saute de joie, fait la roue et tortille du derrière ; pendant la
 * poursuite il détale, enchaîne les roues, et se retourne pour se moquer. Sa bulle
 * (hub-talk.ts) : une moquerie nouvelle toutes les quelques secondes (`beat`).
 */
export const THIEF_OF = "chase-bambou";
/** Plus grand qu'un habitant : on le suit de loin */
const SCALE = 1.05;
/** Le milieu de son corps (unités du modèle) : la roue tourne autour */
const MIDDLE = 4.4;
/** Une moquerie toutes les (s) */
const TAUNT = 5;
const SEEN = 2600;

const TAUNTS: readonly (readonly [string, string])[] = [
  ["Hi hi hi ! Elle est à moi, la lanterne !", "Hee hee! The lantern's mine!"],
  [
    "Tu conduis avec les pieds ? Moi aussi !",
    "Driving with your feet? Me too!",
  ],
  [
    "Trop lent ! Même le bambou pousse plus vite !",
    "Too slow! Bamboo grows faster!",
  ],
  [
    "Regarde, sans les mains ! Et sans le kart !",
    "Look, no hands! And no kart!",
  ],
  ["Tu veux une banane pour la route ?", "Fancy a banana for the road?"],
  [
    "J'ai le temps de faire une roue. Ou trois !",
    "Time for a cartwheel. Or three!",
  ],
];

/** Lui, comme personnage qui parle : le même objet, sa place suivie à chaque image */
export const THIEF_NPC: IslandNpc = {
  id: "voleur-de-lanternes",
  name: "Chapardeur",
  nameEn: "Pilferer",
  x: 0,
  y: 0,
  head: VILLAGER.top * SCALE,
  view: [0, 0],
  lines: TAUNTS.map(([fr]) => fr),
  linesEn: TAUNTS.map(([, en]) => en),
  // (on l'entend de plus loin que les autres : il s'enfuit)
  reach: 1.5,
  beat: 0,
};

/** Où il attend : sur le tracé, bien en vue du départ */
export function thiefRest(): ThemePose | null {
  const route = allThemes().find((theme) => theme.id === THIEF_OF)?.route;
  return route ? new RoutePath(route.path).at(CHASE.shown) : null;
}

export class LanternThief {
  readonly mesh: Mesh;
  private readonly rest = thiefRest();
  private ground: number | null = null;

  constructor(
    parent: Object3D,
    material: MeshBasicMaterial,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    const b = new LowPolyBuilder(() => 0, 17);
    b.albedo = true;
    folkModel(b, "monkey", {
      tunic: "#3a3a44",
      tunicDark: "#26262e",
      hat: "#d03a3a",
      hatDark: "#942626",
    });
    // (la lanterne volée, à bout de bras)
    b.box([2.7, 0.9, 1.1], 1.3, 1.3, 1.5, 0, "#5a4632", true);
    b.blob([2.7, 0.9, 1.9], 0.85, 0.85, "#ffd86a", 0.02, true);
    // (son milieu à l'origine : la roue)
    b.lift(0, -MIDDLE);
    this.mesh = b.mesh() ?? new Mesh();
    (this.mesh.material as MeshBasicMaterial).dispose?.();
    this.mesh.material = material;
    this.mesh.scale.setScalar(SCALE);
    this.mesh.rotation.order = "ZYX";
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    if (this.rest) {
      THIEF_NPC.x = this.rest.x;
      THIEF_NPC.y = this.rest.y;
      THIEF_NPC.view = [this.rest.x + 30, this.rest.y + 30];
    }
  }

  /** Une image : `run`, où il en est de sa fuite ; null, il attend devant le départ */
  update(now: number, kartX: number, kartY: number, run: ThemePose | null) {
    const at = run ?? this.rest;
    const { mesh } = this;
    if (
      !at ||
      Math.hypot(at.x - kartX, at.y - kartY) > SEEN ||
      !this.loaded(at.x, at.y)
    ) {
      mesh.visible = false;
      return;
    }
    const t = now / 1000;
    THIEF_NPC.x = at.x;
    THIEF_NPC.y = at.y;
    THIEF_NPC.beat = Math.floor(t / TAUNT);
    if (run) {
      this.ground = null;
    }
    const ground = run
      ? this.heightAt(at.x, at.y)
      : (this.ground ??= this.heightAt(at.x, at.y));
    const heading = (at.rotation * Math.PI) / 180 + Math.PI;
    let turn = heading;
    let hop = 0;
    let wheel = 0;
    if (run) {
      const k = t % 3;
      if (k < 1.4) {
        // (il détale en bondissant)
        hop = Math.abs(Math.sin(t * 9)) * 2.6;
      } else if (k < 2.3) {
        // (deux roues, de côté dans le sens de la marche)
        turn += Math.PI / 2;
        wheel = ((k - 1.4) / 0.9) * Math.PI * 4;
        hop = 1.2;
      } else {
        // (il se retourne et se moque)
        turn += Math.PI + Math.sin(t * 16) * 0.35;
        hop = Math.abs(Math.sin(t * 11)) * 2.2;
      }
    } else {
      const k = t % 6;
      // (face au kart)
      turn = Math.atan2(-(kartX - at.x), -(kartY - at.y));
      if (k < 2) {
        hop = Math.abs(Math.sin(t * 7)) * 3;
      } else if (k < 3) {
        wheel = (k - 2) * Math.PI * 2;
      } else if (k < 4) {
        wheel = (4 - k) * Math.PI * 2;
      } else {
        // (le derrière, et il tortille)
        turn += Math.PI + Math.sin(t * 14) * 0.4;
      }
    }
    mesh.position.set(at.x, -at.y, ground + MIDDLE * SCALE + hop);
    mesh.rotation.set(0, wheel, turn);
    mesh.visible = true;
  }
}
