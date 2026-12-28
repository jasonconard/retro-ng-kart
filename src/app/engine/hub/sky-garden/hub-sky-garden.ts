import { signal } from "@angular/core";
import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import { HubTalk } from "../hub-talk";
import type { IslandPlatform } from "../hub-platforms";
import type { AbilityId } from "../progression/abilities";
import { SKY_FOLK, skyGardenNpcs } from "./sky-folk";
import type { SkyGardenService } from "./sky-garden.service";
import {
  LIFT_FOOT_AT,
  SKY_ISLES,
  SKY_STEPS,
  type SkyIsleId,
  isleRise,
  isleShare,
  skyGardenSurfaces,
  skyIsle,
  skyIsleAt,
  skyRockUnder,
  skySpot,
  skyStepAt,
} from "./sky-isles";
import { skyChestAt, skyGardenLids } from "./sky-places";
import {
  type SkyMedal,
  type SkyTrialId,
  SkyTrialRun,
  skyBetter,
  skyMedal,
  skyTrialCoins,
  skyTrialPowers,
  skyTrialTotal,
} from "./sky-trials";
import { SkyGardenView } from "./sky-view";

/**
 * Les Jardins suspendus, tenus pour HubService : leurs îles, leurs coffres, leurs trois
 * défis, leurs habitants, leur vue. Le service n'a que des appels courts ici.
 */

const STEP = 1 / 60;
/** Le chrono affiché : dix fois par seconde */
const ROUND_EVERY = 6;
/** Sous le rocher d'une île, un kart qui vole garde cette distance (px) */
const ROOF = 7;

export interface SkyGardenHost {
  save: SkyGardenService;
  /** Des pièces gagnées, et pour quoi */
  award(name: string, coins: number): void;
  /** Un mot à l'écran (une clé i18n), ses valeurs */
  say(key: SkyGardenWord, values?: Record<string, string>): void;
  sound(id: "chest" | "ring" | "end"): void;
  /** Une capacité gagnée (ou prêtée pour un essai) */
  has(id: AbilityId): boolean;
  english(): boolean;
}

export type SkyGardenWord =
  | "hud.garden.locked.vol"
  | "hud.garden.locked.super-saut"
  | `hud.garden.ready.${SkyTrialId}`
  | "hud.garden.lost"
  | `hud.garden.${"time" | "figures"}.${SkyMedal | "none"}`;

export interface SkyRound {
  id: SkyTrialId;
  /** Le temps couru, ou celui qui reste (les figures) */
  time: number;
  done: number;
  /** 0 : sans fin (les figures) */
  total: number;
}

export class HubSkyGarden {
  readonly trial = new SkyTrialRun();
  /** Le défi des jardins qui court (null : aucun) */
  readonly round = signal<SkyRound | null>(null);
  private readonly npcs = skyGardenNpcs();
  private readonly talk: HubTalk;
  private view: SkyGardenView | null = null;
  /** Le kart est à la hauteur de cette île */
  private on: SkyIsleId | null = null;
  private ticks = 0;
  private shut: SkyTrialId | null = null;

  constructor(
    private readonly host: SkyGardenHost,
    /** Ce que dit un habitant à présent (une quête), null : ses phrases à lui */
    linesOf: (npc: string) => readonly string[] | null = () => null
  ) {
    this.talk = new HubTalk(this.npcs, (npc) => linesOf(npc.id), 0.5);
  }

  /** Les sols des jardins, à ajouter à ceux de l'île */
  static surfaces(): IslandPlatform[] {
    return [...skyGardenSurfaces(), ...skyGardenLids()];
  }

  show(
    scene: Scene,
    farScene: Scene,
    o: {
      reach: number;
      light: boolean;
      groundAt: (x: number, y: number) => number;
    }
  ) {
    this.view = new SkyGardenView(scene, farScene, {
      ...o,
      found: (id) => this.host.save.chests().has(id),
    });
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.leave();
  }

  /** Le kart n'est plus en balade sur l'île (une course, le grand fond) */
  leave() {
    this.on = null;
    this.stop();
  }

  /** Le défi s'arrête, sans un mot (une course, un voyage) */
  stop() {
    this.trial.stop();
    this.shut = null;
    if (this.round()) {
      this.round.set(null);
    }
  }

  /** Pendant un défi des jardins, ce pouvoir est-il permis ? (vrai : aucun ne court) */
  allows(id: AbilityId): boolean {
    const { def, running } = this.trial;
    return !running || !def || skyTrialPowers(def.id).includes(id);
  }

  /** Un pas de balade, la hauteur du kart faite ; `free` : ni défi ni combat */
  tick(kart: Racer, free: boolean) {
    if (!this.view) {
      return;
    }
    this.ticks++;
    this.on = skyIsleAt(kart.x, kart.y, kart.h)?.id ?? null;
    this.keepUnder(kart);
    if (!free) {
      this.stop();
      return;
    }
    if (!kart.airborne) {
      if (this.on) {
        this.host.save.visit(this.on);
      }
      this.open(kart);
    }
    this.run(kart);
  }

  render(dt: number, now: number, cameraX: number, cameraY: number) {
    this.view?.render(dt, now, cameraX, cameraY, this.trial);
  }

  /** Celui à qui parler ici (null : le kart n'est sur aucune île des jardins) */
  get talker(): HubTalk | null {
    return this.on ? this.talk : null;
  }

  /** L'herbe des jardins, sinon très bas : rien ne cache un habitant */
  readonly groundAt = (x: number, y: number): number => {
    const isle = this.on ? skyIsle(this.on) : null;
    return isle && isleShare(isle, x - isle.x, y - isle.y) <= 1
      ? isle.top + isleRise(isle, x - isle.x, y - isle.y)
      : 0;
  };

  /** Le nom de l'île, ou de l'escalier (null : ailleurs) */
  zoneName(): string | null {
    const english = this.host.english();
    if (this.on) {
      const isle = skyIsle(this.on);
      return english ? isle.nameEn : isle.name;
    }
    return null;
  }

  /** Les lieux où poser le kart d'essai : le pied du courant, les îles, l'escalier */
  static spots(): Record<string, [number, number, number, number]> {
    const { x, y, ground } = LIFT_FOOT_AT;
    const last = SKY_STEPS.at(-1)!;
    const spots: Record<string, [number, number, number, number]> = {
      pied: [x, y - 170, ground + 20, 0],
    };
    for (const { id, spot } of SKY_ISLES) {
      const at = skySpot(id, spot.u, spot.v);
      spots[id] = [at.x, at.y, at.h + 1, spot.way];
    }
    spots["marche"] = [last.x - 12, last.y + 12, last.top + 1, 0];
    return spots;
  }

  static readonly folk = SKY_FOLK;

  private open(kart: Racer) {
    const chest = skyChestAt(kart.x, kart.y, kart.h);
    if (chest && this.host.save.claim(chest.id)) {
      this.host.sound("chest");
      this.host.award(
        this.host.english() ? chest.nameEn : chest.name,
        chest.coins
      );
    }
  }

  /** Il vole sous une île : le rocher l'arrête (il a franchi son dessous à ce pas) */
  private keepUnder(kart: Racer) {
    if (!kart.airborne || kart.glideVz === null) {
      return;
    }
    const under = skyRockUnder(kart.x, kart.y, kart.h + ROOF);
    if (Number.isNaN(under)) {
      return;
    }
    if (kart.prevH + ROOF <= under + 4) {
      kart.h = Math.min(kart.h, under - ROOF);
    } else {
      // (entré par le flanc : il reste dehors)
      kart.x = kart.prevX;
      kart.y = kart.prevY;
      kart.accelerationLevel *= 0.5;
    }
  }

  private run(kart: Racer) {
    const { trial, host } = this;
    const event = trial.step(kart, STEP, (id) => host.has(id));
    const { def } = trial;
    if (!def || !event) {
      if (trial.running && this.ticks % ROUND_EVERY === 0) {
        this.tell();
      }
      return;
    }
    const name = host.english() ? def.nameEn : def.name;
    switch (event) {
      case "locked": {
        if (this.shut !== def.id) {
          this.shut = def.id;
          host.say(`hud.garden.locked.${def.needs}`, { name });
        }
        break;
      }
      case "armed": {
        this.shut = null;
        host.say(`hud.garden.ready.${def.id}`, { name });
        break;
      }
      case "start": {
        this.tell();
        break;
      }
      case "step": {
        host.sound("ring");
        this.view?.rings.tick(kart, performance.now());
        this.tell();
        break;
      }
      case "lost": {
        this.round.set(null);
        host.say("hud.garden.lost");
        break;
      }
      case "end": {
        this.round.set(null);
        this.finish(def.id, name, trial.score);
        trial.def = null;
      }
    }
  }

  private finish(id: SkyTrialId, name: string, score: number) {
    const { host } = this;
    const best = host.save.record(id, score);
    const medal = skyMedal(id, score);
    const time = id !== "figures";
    host.sound("end");
    host.say(`hud.garden.${time ? "time" : "figures"}.${medal ?? "none"}`, {
      name,
      score: time ? score.toFixed(1) : String(score),
    });
    const coins =
      score > 0 && skyBetter(id, score, best)
        ? skyTrialCoins(id, score, best)
        : 0;
    if (coins > 0) {
      host.award(name, coins);
    }
  }

  private tell() {
    const { def, time, done } = this.trial;
    if (def) {
      this.round.set({
        id: def.id,
        time: def.counts === "time" ? time : Math.max(0, def.limit - time),
        done,
        total: skyTrialTotal(def.id),
      });
    }
  }

  /** La marche sous le kart (-1 : aucune) : les essais */
  static readonly stepAt = skyStepAt;
}
