import { signal } from "@angular/core";
import type { MeshBasicMaterial, Scene } from "three";
import type { Actions } from "../../ai/ai-driver";
import type { Racer } from "../../models/racer";
import { HubTalk } from "../hub-talk";
import type { AbilityId } from "../progression/abilities";
import type { WildSpot } from "../oldtree/wild-places";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  DOOR,
  NAVE,
  OUTSIDE,
  SANCTUARY,
  SEALS,
  STAGES,
  Sanctuary,
  type SanctuarySpot,
  Z,
  inSanctuary,
  onIsland,
} from "./sanctuary";
import { nearKeeper, sanctuaryNpcs } from "./sanctuary-folk";
import {
  type SanctuaryMedal,
  SanctuaryRun,
  sanctuaryCoins,
  sanctuaryMedal,
} from "./sanctuary-run";
import { SanctuaryView } from "./sanctuary-view";
import type { SanctuaryService } from "./sanctuary.service";

/**
 * Le sanctuaire des Quatre Sceaux tenu pour HubService : ses murs, ses portes, son eau,
 * son déroulement, sa vue. Le service n'a que des appels courts ici.
 */

/** La grande porte s'ouvre d'aussi loin (px), en tant de pas */
const DOOR_NEAR = 92;
const DOOR_PACE = 1 / 26;
/** Le chrono affiché : dix fois par seconde */
const TELL_EVERY = 6;
/** Les pièces de la première visite entière */
export const HEART_COINS = 500;

export type SanctuaryWord =
  | "hud.seals.locked"
  | "hud.seals.shut"
  | "hud.seals.one"
  | "hud.seals.two"
  | "hud.seals.three"
  | "hud.seals.start"
  | "hud.seals.lost"
  | "hud.seals.heart"
  | "hud.seals.time"
  | "hud.seals.record"
  | "hud.seals.again";

export type SanctuarySound =
  "door" | "seal" | "splash" | "rune" | "start" | "end";

export interface SanctuaryHost {
  save: SanctuaryService;
  /** Cette capacité est gagnée (ou essayée depuis la console) */
  owns(id: AbilityId): boolean;
  /** Les pièces d'une médaille du sablier */
  award(medal: SanctuaryMedal, coins: number): void;
  /** Le succès de la première visite entière, et ses roues */
  won(coins: number): void;
  say(key: SanctuaryWord, values?: Record<string, string>): void;
  /** Trop grand pour la petite porte */
  refuse(): void;
  sound(id: SanctuarySound): void;
  /** Le kart posé ailleurs dans le sanctuaire, d'un coup */
  carry(spot: WildSpot): void;
}

export interface SanctuaryRound {
  time: number;
  seals: number;
  medal: SanctuaryMedal | null;
}

const WORDS = ["hud.seals.one", "hud.seals.two", "hud.seals.three"] as const;

export class HubSanctuary {
  readonly place = new Sanctuary();
  readonly run = new SanctuaryRun();
  /** La visite contre la montre en cours (null : aucune) */
  readonly round = signal<SanctuaryRound | null>(null);
  private readonly talk = new HubTalk(sanctuaryNpcs());
  private material: MeshBasicMaterial | null = null;
  private view: SanctuaryView | null = null;
  private ticks = 0;
  private told = false;
  private refused = false;
  private near = false;
  private h = 0;
  private opening = false;

  constructor(private readonly host: SanctuaryHost) {}

  get shown(): boolean {
    return this.view !== null;
  }

  show(scene: Scene, farScene: Scene, reach: number) {
    this.material = tinyMaterial();
    this.view = new SanctuaryView(scene, farScene, reach, this.material);
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.material?.dispose();
    this.material = null;
    this.leave();
  }

  /** Le kart n'est plus en balade sur l'île (une course, le grand fond) */
  leave() {
    this.near = false;
    this.stop();
  }

  /** Emmené ailleurs : plus d'eau autour de lui, plus de chrono */
  stop() {
    this.place.leaveWater();
    this.run.stop();
    this.run.moved();
    if (this.round()) {
      this.round.set(null);
    }
  }

  // ---- Ses murs, ses sols (les règles : sanctuary.ts) ----

  at(x: number, y: number, level: number): number {
    return this.place.at(x, y, level);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.shown && this.place.blocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.shown && this.place.inside(x, y, h);
  }

  room(x: number, y: number, h: number): boolean {
    return !this.shown || this.place.room(x, y, h);
  }

  /** Il roule sur la pierre dessinée telle quelle, sans herbe dessous */
  bare(x: number, y: number, h: number): boolean {
    return this.shown && !Number.isNaN(this.place.at(x, y, h));
  }

  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (this.shown) {
      this.place.keepCamera(kart, eye);
    }
  }

  /** Un pas dans la nef noyée : vrai s'il y nage (rien d'autre ne le conduit) */
  swim(kart: Racer, actions: Partial<Actions>): boolean {
    if (!this.shown) {
      return false;
    }
    const was = this.place.swimming;
    const swims = this.place.swim(kart, actions);
    if (this.place.swimming !== was) {
      this.host.sound("splash");
    }
    if (swims) {
      this.advance(kart);
    }
    return swims;
  }

  get swimming(): boolean {
    return this.place.swimming;
  }

  /** Un pas de balade, à terre ; rend l'aide à la petite porte (px, sur l'île) */
  tick(kart: Racer): { dx: number; dy: number } | null {
    if (!this.shown) {
      return null;
    }
    if (!this.place.near(kart.x, kart.y)) {
      this.near = false;
      if (this.run.time !== null) {
        this.advance(kart);
      }
      return null;
    }
    this.near = true;
    this.h = kart.h;
    // (l'étape gardée : une sauvegarde rechargée, remise à zéro)
    if (this.run.time === null) {
      this.run.seals = this.host.save.state().seals;
    }
    this.doors(kart);
    const refused = this.place.refused(kart);
    if (refused && !this.refused) {
      if (this.place.gate) {
        this.host.refuse();
      } else {
        this.host.say("hud.seals.shut");
      }
    }
    this.refused = refused;
    this.advance(kart);
    return this.place.aim(kart);
  }

  private doors(kart: Racer) {
    const { u, v } = inSanctuary(kart.x, kart.y);
    const before =
      v < DOOR.v &&
      Math.hypot(u - NAVE.u, v - DOOR.v) < DOOR_NEAR &&
      Math.abs(kart.h - SANCTUARY.base - Z.deck) < 24;
    const missing = SEALS.filter((id) => !this.host.owns(id));
    const open = before && missing.length === 0;
    const behind = v >= DOOR.v && v < DOOR.v + 60 && Math.abs(u - NAVE.u) < 30;
    if ((open || behind) && !this.opening) {
      this.host.sound("door");
    }
    this.opening = open || behind;
    this.place.door = Math.min(
      1,
      Math.max(0, this.place.door + (this.opening ? DOOR_PACE : -DOOR_PACE))
    );
    if (before && missing.length > 0 && !this.told) {
      this.host.say("hud.seals.locked", {
        n: String(SEALS.length - missing.length),
      });
      this.told = true;
    } else if (!before) {
      this.told = false;
    }
    this.place.gate = this.run.seals === 3;
  }

  private advance(kart: Racer) {
    this.ticks++;
    const { save, say, sound } = this.host;
    const event = this.run.step(kart, this.place.swimming);
    switch (event?.kind) {
      case "seal":
        save.reach(event.seals);
        sound("seal");
        say(WORDS[event.seals - 1]);
        break;
      case "start":
        save.reach(0);
        sound("start");
        say("hud.seals.start");
        break;
      case "lost":
        say("hud.seals.lost");
        break;
      case "recall":
        sound("rune");
        this.host.carry(onIsland(STAGES[this.run.seals]));
        this.run.moved();
        break;
      case "out":
        sound("rune");
        this.host.carry(onIsland(OUTSIDE));
        this.run.moved();
        break;
      case "heart":
        this.finish(event.time);
        break;
      default:
    }
    this.place.gate = this.run.seals === 3;
    if (this.run.time === null) {
      if (this.round()) {
        this.round.set(null);
      }
    } else if (event || this.ticks % TELL_EVERY === 0) {
      this.round.set({
        time: this.run.time,
        seals: this.run.seals,
        medal: sanctuaryMedal(this.run.time),
      });
    }
  }

  private finish(time: number | null) {
    const { save, say, sound, award, won } = this.host;
    const first = save.finish();
    sound("end");
    if (first) {
      won(HEART_COINS);
      say("hud.seals.heart");
    }
    if (time === null) {
      if (!first) {
        say("hud.seals.again");
      }
      return;
    }
    const best = save.record(time);
    say(best === null || time < best ? "hud.seals.record" : "hud.seals.time", {
      time: time.toFixed(1),
    });
    const medal = sanctuaryMedal(time);
    const coins = sanctuaryCoins(time, best);
    if (medal && coins > 0) {
      award(medal, coins);
    }
  }

  render(dt: number, cameraX: number, cameraY: number, night: number) {
    this.view?.render(dt, cameraX, cameraY, {
      owned: SEALS.map((id) => this.host.owns(id)),
      seals: this.run.seals,
      done: this.host.save.state().done,
      door: this.place.door,
      gate: this.place.gate,
      timed: this.run.time !== null,
      night,
    });
  }

  get talker(): HubTalk | null {
    return this.near && nearKeeper(this.h) && !this.place.swimming
      ? this.talk
      : null;
  }

  readonly groundAt = (x: number, y: number): number => {
    const h = this.place.at(x, y, SANCTUARY.base + Z.deck);
    return Number.isNaN(h) ? SANCTUARY.base : h;
  };

  zoneName(english: boolean): string | null {
    return this.near ? (english ? SANCTUARY.nameEn : SANCTUARY.name) : null;
  }

  /** Où poser le kart d'essai (hubDebug.lieu("sanctuaire", …)) */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, z: number, turn = 0) =>
      onIsland({ u, v, z, turn } satisfies SanctuarySpot);
    return {
      dehors: at(-60, -345, 0),
      porte: onIsland(STAGES[0]),
      nef: at(-60, -112, Z.deck),
      cour: onIsland(STAGES[1]),
      terrasse: onIsland(STAGES[2]),
      tour: onIsland(STAGES[3]),
      gouffre: at(68, 60, Z.chasm),
    };
  }
}
