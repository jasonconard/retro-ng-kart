import { signal } from "@angular/core";
import type { MeshBasicMaterial, Scene } from "three";
import type { Racer } from "../../models/racer";
import { HubTalk } from "../hub-talk";
import { TINY_WORLD } from "../progression/shrink";
import { tinyNpcs } from "./tiny-folk";
import {
  LAMPS,
  LampRound,
  type TinyMedal,
  tinyCoins,
  tinyMedal,
} from "./tiny-round";
import {
  TINY_TREASURE,
  TINY_VILLAGE,
  TinyVillage,
  fromVillage,
  inVillage,
  villageFloor,
} from "./tiny-village";
import { tinyBlocks } from "./tiny-course";
import { TinyCourseView } from "./tiny-course-view";
import { TinyVillageView, tinyMaterial } from "./tiny-village-view";
import type { TinyService } from "./tiny.service";

/**
 * Le petit monde de la grande île, tenu pour HubService : Chapeau-Bas, ses murs, son
 * trésor, sa Tournée, ses habitants, sa vue ; le circuit miniature, ses cailloux, sa vue. Le service n'a que des appels courts ici.
 */

const STEP = 1 / 60;
/** Le chrono affiché : dix fois par seconde */
const ROUND_EVERY = 6;
/** On se parle de tout près, à cette taille (part des distances de hub-talk.ts) */
const TALK_REACH = 0.1 * TINY_WORLD;

export type TinyWord =
  | "hud.tiny.locked"
  | "hud.tiny.shrink"
  | "hud.tiny.start"
  | "hud.tiny.lost"
  | "hud.tiny.time"
  | "hud.tiny.record";

export interface TinyHost {
  save: TinyService;
  /** Des pièces gagnées, et pour quoi */
  award(name: string, coins: number): void;
  /** Un mot à l'écran (une clé i18n), ses valeurs */
  say(key: TinyWord, values?: Record<string, string>): void;
  sound(id: "chest" | "lamp" | "end"): void;
}

export interface TinyRound {
  time: number;
  lit: number;
}

export class HubTiny {
  readonly village = new TinyVillage();
  readonly run = new LampRound();
  /** La Tournée en cours (null : aucune) */
  readonly round = signal<TinyRound | null>(null);
  private readonly talk = new HubTalk(tinyNpcs(), undefined, TALK_REACH);
  private material: MeshBasicMaterial | null = null;
  private view: TinyVillageView | null = null;
  private course: TinyCourseView | null = null;
  private within = false;
  /** On lui a dit qu'il est trop grand, tant qu'il reste devant */
  private told = false;
  private ticks = 0;

  constructor(private readonly host: TinyHost) {}

  show(scene: Scene, farScene: Scene, reach: number) {
    this.material = tinyMaterial();
    this.view = new TinyVillageView(scene, farScene, reach, this.material, {
      lit: this.run.lit,
      found: () => this.host.save.found().treasure,
    });
    this.course = new TinyCourseView(scene, farScene, reach, this.material);
  }

  /** Le petit monde est là (la grande île seulement) */
  get shown(): boolean {
    return this.view !== null;
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.course?.dispose();
    this.course = null;
    this.material?.dispose();
    this.material = null;
    this.leave();
  }

  /** Le kart n'est plus en balade sur l'île (une course, le grand fond) */
  leave() {
    this.within = false;
    this.stop();
  }

  /** La Tournée s'arrête (une course, un voyage) */
  stop() {
    if (this.run.running) {
      this.run.stop();
    }
    if (this.round()) {
      this.round.set(null);
    }
  }

  // ---- Ses murs, ses sols (les règles : tiny-village.ts) ----

  /** Le sol des dessus du petit monde (NaN : celui de l'île) */
  at(x: number, y: number, level: number): number {
    return this.village.at(x, y, level);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return (
      this.shown &&
      (this.village.blocks(racer, x, y) || tinyBlocks(racer, x, y))
    );
  }

  /** Dans un lieu étroit : il y reste petit */
  inside(x: number, y: number, h: number): boolean {
    return this.shown && this.village.inside(x, y, h);
  }

  room(x: number, y: number, h: number): boolean {
    return !this.shown || this.village.room(x, y, h);
  }

  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (this.shown) {
      this.village.keepCamera(kart, eye);
    }
  }

  /**
   * Un pas de balade ; `known` : il sait rapetisser ; `free` : ni défi ni combat. Rend
   * l'aide à l'entrée (px, sur l'île), null : aucune
   */
  tick(
    kart: Racer,
    o: { known: boolean; free: boolean }
  ): { dx: number; dy: number } | null {
    if (!this.shown) {
      return null;
    }
    this.ticks++;
    this.within = this.village.inside(kart.x, kart.y, kart.h);
    const refused = this.village.refused(kart);
    if (refused && !this.told) {
      this.host.say(o.known ? "hud.tiny.shrink" : "hud.tiny.locked");
    }
    this.told = refused;
    if (this.village.treasureAt(kart) && this.host.save.claim()) {
      this.host.sound("chest");
      this.host.award(TINY_TREASURE.name, TINY_TREASURE.coins);
    }
    if (o.free) {
      this.lamps(kart);
    } else {
      this.stop();
    }
    return this.village.aim(kart);
  }

  private lamps(kart: Racer) {
    if (!this.within && !this.run.running) {
      return;
    }
    const { u, v } = inVillage(kart.x, kart.y);
    const event = this.run.step(u, v, STEP);
    switch (event) {
      case "start":
        this.host.say("hud.tiny.start");
        this.host.sound("lamp");
        this.tell();
        break;
      case "lamp":
        this.host.sound("lamp");
        this.tell();
        break;
      case "lost":
        this.round.set(null);
        this.host.say("hud.tiny.lost");
        break;
      case "end":
        this.round.set(null);
        this.finish(this.run.time);
        break;
      default:
        if (this.run.running && this.ticks % ROUND_EVERY === 0) {
          this.tell();
        }
    }
  }

  private finish(time: number) {
    const best = this.host.save.record(time);
    const coins = tinyCoins(time, best);
    const medal: TinyMedal | null = tinyMedal(time);
    this.host.sound("end");
    this.host.say(
      best === null || time < best ? "hud.tiny.record" : "hud.tiny.time",
      { time: time.toFixed(1) }
    );
    if (coins > 0) {
      this.host.award(`La Tournée des loupiotes · ${medal}`, coins);
    }
  }

  private tell() {
    this.round.set({ time: this.run.time, lit: this.run.count });
  }

  render(dt: number, cameraX: number, cameraY: number) {
    this.view?.render(dt, cameraX, cameraY);
    this.course?.render(cameraX, cameraY);
  }

  /** Celui à qui parler ici (null : le kart n'est pas dans le village) */
  get talker(): HubTalk | null {
    return this.within ? this.talk : null;
  }

  readonly groundAt = (x: number, y: number): number => villageFloor(x, y);

  /** Le nom du lieu, dans le village (null : ailleurs) */
  zoneName(): string | null {
    return this.within ? TINY_VILLAGE.name : null;
  }

  /** Où poser le kart d'essai : devant le passage, sur la place */
  static spots(): Record<string, { x: number; y: number; way: number }> {
    const { way } = TINY_VILLAGE;
    return {
      dehors: { ...fromVillage(0, -170), way },
      dedans: { ...fromVillage(0, -38), way },
      defi: { ...fromVillage(18, -31), way: (way + 340) % 360 },
    };
  }
}

export const TINY_LAMPS = LAMPS.length;
