import { signal } from "@angular/core";
import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import { HubTalk } from "../hub-talk";
import type { IslandPlatform } from "../hub-platforms";
import { CANYON_DRAFTS } from "../canyon/canyon-layout";
import { SKY_ISLETS, UPDRAFTS } from "../progression/glide-places";
import { type Updraft, draftAt, skyIsletSurfaces } from "../progression/glider";
import { SKY_GARDEN_DRAFTS } from "../sky-garden/sky-isles";
import { aloftNpcs } from "./aloft-folk";
import {
  ALOFT_PLACES,
  type AloftPlace,
  aloftAt,
  aloftChestAt,
  aloftLids,
  aloftPlace,
  aloftSpot,
} from "./aloft-places";
import {
  DESCENT_COUNT,
  type DescentMedal,
  DragonDescent,
  descentCoins,
  descentMedal,
} from "./aloft-race";
import { AloftView } from "./aloft-view";
import type { AloftService } from "./aloft.service";

/**
 * Le ciel de la grande île, tenu pour HubService : ses courants, ses trésors, la Descente
 * du Dragon, ses habitants, sa vue. Le service n'a que des appels courts ici.
 */

const STEP = 1 / 60;
/** Le chrono affiché : dix fois par seconde */
const ROUND_EVERY = 6;
/** Au pied d'un courant sans planeur, la touche gardée autant : le conseil (pas) */
const HINT_HOLD = 30;
/** …puis plus avant ce temps (pas) */
const HINT_AGAIN = 60 * 30;

export interface AloftHost {
  save: AloftService;
  /** Des pièces gagnées, et pour quoi */
  award(name: string, coins: number): void;
  /** Un mot à l'écran (une clé i18n), ses valeurs */
  say(key: AloftWord, values?: Record<string, string>): void;
  sound(id: "chest" | "ring" | "end"): void;
}

export type AloftWord =
  | "hud.sky.locked"
  | "hud.sky.hover"
  | "hud.sky.lost"
  | "hud.sky.time"
  | "hud.sky.record"
  | "hud.sky.column";

export interface AloftRound {
  time: number;
  passed: number;
  missed: number;
}

export class HubAloft {
  /** Les courants qui soufflent : la voile et le dessin lisent cette même liste */
  readonly drafts: Updraft[] = [];
  readonly race = new DragonDescent();
  /** La Descente en cours (null : aucune) */
  readonly round = signal<AloftRound | null>(null);
  private readonly npcs = aloftNpcs();
  private readonly talk = new HubTalk(this.npcs);
  private view: AloftView | null = null;
  /** Le kart à la hauteur d'une île du ciel (l'id de l'île) */
  private on: string | null = null;
  /** Les trésors d'où viennent les courants ouverts (une sauvegarde rechargée les change) */
  private blown: ReadonlySet<string> | null = null;
  private held = 0;
  private quiet = 0;
  private ticks = 0;
  private hovered = false;

  constructor(private readonly host: AloftHost) {
    this.blow();
  }

  /** Les sols du ciel, à ajouter à ceux de l'île */
  static surfaces(): IslandPlatform[] {
    return [...skyIsletSurfaces(SKY_ISLETS), ...aloftLids()];
  }

  show(
    scene: Scene,
    farScene: Scene,
    reach: number,
    groundAt: (x: number, y: number) => number
  ) {
    this.blow();
    this.view = new AloftView(
      scene,
      farScene,
      reach,
      this.drafts,
      (id) => this.host.save.chests().has(id),
      groundAt
    );
  }

  /** Le ciel est là (la grande île seulement) */
  get shown(): boolean {
    return this.view !== null;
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

  /** La Descente s'arrête (une course, un défi, un voyage) */
  stop() {
    this.race.stop();
    if (this.round()) {
      this.round.set(null);
    }
  }

  /**
   * Un pas de balade, la hauteur du kart faite ; `held` : la touche de saut ; `fly` : il
   * a le planeur ; `free` : ni défi ni combat. Vrai : un anneau vient de lui rendre son élan
   */
  tick(
    kart: Racer,
    o: { held: boolean; fly: boolean; free: boolean; now: number }
  ): boolean {
    this.ticks++;
    if (this.host.save.chests() !== this.blown) {
      this.blow();
    }
    this.on = aloftAt(kart.x, kart.y, kart.h)?.id ?? null;
    if (!o.free) {
      this.stop();
      return false;
    }
    this.hint(kart, o);
    if (!kart.airborne && this.on) {
      this.open(aloftChestAt(kart.x, kart.y, kart.h));
    }
    return o.fly && this.descend(kart, o.now);
  }

  render(
    dt: number,
    now: number,
    cameraX: number,
    cameraY: number,
    fly: boolean
  ) {
    this.view?.render(dt, now, cameraX, cameraY, fly);
  }

  /** Celui à qui parler ici (null : le kart n'est sur aucune île du ciel) */
  get talker(): HubTalk | null {
    return this.on ? this.talk : null;
  }

  /** Le sol sous un habitant du ciel */
  readonly groundAt = (x: number, y: number): number => {
    const islet = SKY_ISLETS.find(
      (one) => Math.hypot(x - one.x, y - one.y) <= one.radius
    );
    return islet?.top ?? 0;
  };

  /** Le nom du lieu, sur une île du ciel (null : ailleurs) */
  zoneName(english: boolean): string | null {
    const place = this.on ? aloftPlace(this.on) : null;
    return place && (english ? place.nameEn : place.name);
  }

  /** Les lieux où poser le kart d'essai : les départs, puis les îles */
  static spots(): Record<string, [number, number, number, number]> {
    const spots: Record<string, [number, number, number, number]> = {
      belvedere: [25_440, 19_900, 232, 24],
    };
    for (const draft of UPDRAFTS) {
      if (!SKY_ISLETS.some((one) => one.top === draft.base)) {
        const name = draft.id.replace("vers-", "").replace("gres-", "");
        spots[`pied-${name}`] = [draft.x, draft.y, draft.base + 20, 180];
      }
    }
    for (const { id, spot } of ALOFT_PLACES) {
      const { x, y, h } = aloftSpot(id, spot.u, spot.v);
      spots[id.replace("gres-", "")] = [x, y, h + 1, spot.way];
    }
    return spots;
  }

  /** Les courants ouverts : ceux de toujours, et ceux qu'un trésor a réveillés */
  private blow() {
    const { chests } = this.host.save;
    this.blown = chests();
    this.drafts.length = 0;
    for (const draft of UPDRAFTS) {
      if (!draft.needs || chests().has(draft.needs)) {
        this.drafts.push(draft);
      }
    }
    // (ceux du Grand Canyon des Vents : dessinés à part, canyon/)
    this.drafts.push(...CANYON_DRAFTS);
    // (ceux des Jardins suspendus : dessinés par sky-garden/)
    this.drafts.push(...SKY_GARDEN_DRAFTS);
  }

  private open(place: AloftPlace | null) {
    if (!place?.chest || !this.host.save.claim(place.id)) {
      return;
    }
    this.host.sound("chest");
    this.host.award(place.chest.name, place.chest.coins);
    if (UPDRAFTS.some((one) => one.needs === place.id)) {
      this.blow();
      this.host.say("hud.sky.column");
    }
  }

  private descend(kart: Racer, now: number): boolean {
    const event = this.race.step(kart, STEP);
    if (!event) {
      if (this.race.running && this.ticks % ROUND_EVERY === 0) {
        this.tell();
      }
      return false;
    }
    if (event === "lost") {
      this.stop();
      this.host.say("hud.sky.lost");
      return false;
    }
    this.view?.rings.tick(kart, now);
    if (event === "end") {
      this.round.set(null);
      this.finish(this.race.time);
    } else {
      this.tell();
      this.host.sound("ring");
    }
    return true;
  }

  private finish(time: number) {
    const best = this.host.save.record(time);
    const coins = descentCoins(time, best);
    const medal: DescentMedal | null = descentMedal(time);
    this.host.sound("end");
    this.host.say(
      best === null || time < best ? "hud.sky.record" : "hud.sky.time",
      { time: time.toFixed(1), medal: medal ?? "" }
    );
    if (coins > 0) {
      this.host.award(`La Descente du Dragon · ${medal}`, coins);
    }
  }

  private tell() {
    this.round.set({
      time: this.race.time,
      passed: Math.min(DESCENT_COUNT, this.race.next - 1),
      missed: this.race.missed,
    });
  }

  /** Immobile en haut d'un courant : la première fois, on lui dit comment repartir */
  hover() {
    if (!this.hovered) {
      this.hovered = true;
      this.host.say("hud.sky.hover");
    }
  }

  /** Au pied d'un courant, sans planeur, il insiste : on lui dit ce qui manque */
  private hint(kart: Racer, o: { held: boolean; fly: boolean }) {
    this.quiet--;
    const foot =
      !o.fly && o.held && draftAt(this.drafts, kart.x, kart.y, kart.h) !== null;
    this.held = foot ? this.held + 1 : 0;
    if (this.held === HINT_HOLD && this.quiet <= 0) {
      this.quiet = HINT_AGAIN;
      this.host.say("hud.sky.locked");
    }
  }
}
