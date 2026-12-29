import { MeshBasicMaterial, Object3D } from "three";
import { VILLAGER } from "../hub-props";
import type { IslandNpc } from "../island";
import { type Puppet, loadPuppet } from "../village/puppet";
import { allThemes } from "./theme-courses";
import { CHASE, RoutePath, ThemePose } from "./theme-rules";

/**
 * LE VOLEUR DE LANTERNES (2026-12-29) : un singe à pied, la lanterne au bout de la queue.
 * Son squelette et ses gestes viennent de Blender (design/hub/blender/singe.py), fondus
 * l'un dans l'autre (village/puppet.ts). Il attend devant le départ et fait son numéro ;
 * pendant la poursuite il galope à quatre pattes, fait la roue, court à reculons en tirant
 * la langue. Sa bulle (hub-talk.ts) : une moquerie nouvelle toutes les quelques secondes.
 */
export const THIEF_OF = "chase-bambou";
/** Plus grand qu'un habitant : on le suit de loin */
const SCALE = 1.7;
/** Son modèle : 1 unité, un habitant debout (px) */
const UNIT = VILLAGER.top * SCALE * 0.94;
/** Une moquerie toutes les (s) */
const TAUNT = 5;
const SEEN = 2600;
/** Au-delà (px), une image sur deux */
const CALM = 420;
/** Une roue l'emmène de côté d'autant (px) */
const WHEEL = UNIT * 2.1;
/** Son galop tel qu'il est animé (px/s) : plus vite, il accélère le pas */
const GALLOP = UNIT * 6;
/** Il se tourne en (s) */
const TURN = 0.11;

interface Act {
  gesture: string;
  /** Sa durée (s) */
  time: number;
  speed?: number;
  /** De quel côté il est tourné : son dos vers nous, sa gauche vers où il va */
  facing?: "back" | "side";
}

/** Son numéro, devant le départ : la roue d'un côté, plus tard la même à l'envers */
const REST: readonly Act[] = [
  { gesture: "joie", time: 2.16 },
  { gesture: "roue", time: 0.8 },
  { gesture: "nargue", time: 2.7 },
  { gesture: "derriere", time: 2.7, facing: "back" },
  { gesture: "roue", time: 0.8, speed: -1 },
  { gesture: "rire", time: 2.6 },
];
/** Sa fuite */
const RUN: readonly Act[] = [
  { gesture: "galop", time: 2.4 },
  { gesture: "roue", time: 0.56, speed: 1.43, facing: "side" },
  { gesture: "galop", time: 1 },
  { gesture: "recule", time: 1.1, facing: "back" },
];

/** L'acte joué à cet instant (s), et depuis quand (s) */
export function actAt(
  acts: readonly Act[],
  t: number
): { act: Act; index: number; since: number } {
  let since = t % acts.reduce((sum, act) => sum + act.time, 0);
  let index = 0;
  while (index < acts.length - 1 && since >= acts[index].time) {
    since -= acts[index++].time;
  }
  return { act: acts[index], index, since };
}

/** Où en est sa roue de côté (0..1) : il plante les mains, passe, se relève */
function rolled(since: number, time: number): number {
  const k = Math.max(0, Math.min(1, (since / time - 0.14) / 0.72));
  return k * k * (3 - 2 * k);
}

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
  head: UNIT * 1.12,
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
  private puppet: Puppet | null = null;
  private readonly rest = thiefRest();
  private last = 0;
  private skipped = 0;
  private turn: number | null = null;
  /** Le début de sa fuite (s), son dernier point */
  private started: number | null = null;
  private step = -1;
  private at: { x: number; y: number } | null = null;
  private pace = GALLOP;

  constructor(
    parent: Object3D,
    material: MeshBasicMaterial,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    if (this.rest) {
      THIEF_NPC.x = this.rest.x;
      THIEF_NPC.y = this.rest.y;
      THIEF_NPC.view = [this.rest.x + 30, this.rest.y + 30];
    }
    loadPuppet("singe-voleur", material).then((puppet) => {
      if (puppet) {
        this.puppet = puppet;
        puppet.mesh.scale.setScalar(UNIT);
        puppet.mesh.visible = false;
        parent.add(puppet.mesh);
      }
    });
  }

  /** Une image : `run`, où il en est de sa fuite ; null, il attend devant le départ */
  update(now: number, kartX: number, kartY: number, run: ThemePose | null) {
    const at = run ?? this.rest;
    const t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    const mesh = this.puppet?.mesh;
    if (!mesh || !this.puppet) {
      return;
    }
    const away = at ? Math.hypot(at.x - kartX, at.y - kartY) : Infinity;
    if (!at || away > SEEN || !this.loaded(at.x, at.y)) {
      mesh.visible = false;
      this.turn = this.at = null;
      return;
    }
    if (run && this.started === null) {
      this.started = t;
      this.step = -1;
    } else if (!run && this.started !== null) {
      this.started = this.at = null;
      this.step = -1;
    }
    const { act, index, since } = run
      ? actAt(RUN, t - this.started!)
      : actAt(REST, t);
    // (son cap : le devant du modèle vers +y)
    const way = (at.rotation * Math.PI) / 180 + Math.PI;
    let { x, y } = at;
    let turn = run ? way : Math.atan2(-(kartX - x), -(kartY - y));
    if (run) {
      this.follow(run, dt);
      if (act.facing === "back") {
        turn += Math.PI;
      } else if (act.facing === "side") {
        turn -= Math.PI / 2;
      }
    } else {
      // (entre ses deux roues, il est de l'autre côté du chemin)
      const wheel = act.gesture === "roue";
      const across = wheel
        ? index === 1
          ? rolled(since, act.time)
          : 1 - rolled(since, act.time)
        : index > 1 && index < 5
          ? 1
          : 0;
      // (face au départ, sa gauche : celle du chemin remonté)
      const left = way + Math.PI + Math.PI / 2;
      x += -Math.sin(left) * (across - 0.5) * WHEEL;
      y += -Math.cos(left) * (across - 0.5) * WHEEL;
      if (wheel) {
        turn = way + Math.PI;
      } else if (act.facing === "back") {
        turn += Math.PI;
      }
    }
    THIEF_NPC.x = x;
    THIEF_NPC.y = y;
    THIEF_NPC.beat = Math.floor(t / TAUNT);
    if (this.step !== index) {
      this.step = index;
      this.puppet.play(act.gesture, act.speed ?? 1, act.gesture === "roue");
    }
    if (run && act.gesture !== "roue") {
      this.puppet.play(
        act.gesture,
        Math.max(0.9, Math.min(1.7, this.pace / GALLOP))
      );
    }
    this.turn = this.turnTo(turn, dt);
    mesh.position.set(x, -y, this.heightAt(x, y));
    mesh.rotation.z = this.turn;
    mesh.visible = true;
    this.skipped += dt;
    if (away < CALM || this.skipped > 0.03) {
      this.puppet.step(this.skipped);
      this.skipped = 0;
    }
  }

  /** Son allure (px/s), lissée */
  private follow(run: ThemePose, dt: number) {
    if (this.at && dt > 0) {
      const pace = Math.hypot(run.x - this.at.x, run.y - this.at.y) / dt;
      this.pace += (pace - this.pace) * Math.min(1, dt * 6);
    }
    this.at ??= { x: 0, y: 0 };
    this.at.x = run.x;
    this.at.y = run.y;
  }

  /** Il se tourne en douceur, par le plus court */
  private turnTo(want: number, dt: number): number {
    if (this.turn === null) {
      return want;
    }
    const gap = want - this.turn;
    const short = Math.atan2(Math.sin(gap), Math.cos(gap));
    return this.turn + short * (1 - Math.exp(-dt / TURN));
  }

  dispose() {
    this.puppet?.dispose();
  }
}
