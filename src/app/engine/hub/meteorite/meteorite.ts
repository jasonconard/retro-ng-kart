import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { type LightEvent, LowGravity } from "./low-gravity";
import { BINOCLE, BINOCLE_NPC } from "./meteorite-folk";
import { groundAt, inMeteorite } from "./meteorite-layout";
import { MeteoriteView } from "./meteorite-view";
import { Soup } from "./soup";
import type { StarPlay } from "./star-rules";
import { type GeyserEvent, StarGeyser } from "./star-geyser";

/** Le Cratère de la météorite, branché d'un bloc (HubService : des appels courts) */
export class Meteorite {
  readonly gravity = new LowGravity();
  readonly geyser = new StarGeyser();
  /** La soupe en orbite (quests/quest.service.ts la prend, la rend) */
  readonly soup = new Soup({
    x: BINOCLE.x,
    y: BINOCLE.y,
    h: groundAt(BINOCLE.x, BINOCLE.y),
    turn: BINOCLE.turn,
  });
  /** Un défi du cratère en cours : sa pluie ; null : aucun (le geyser marche) */
  play: StarPlay | null = null;
  /** Les éclats attrapés déjà entendus */
  heard = 0;
  private view: MeteoriteView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new MeteoriteView(
      scene,
      farScene,
      reach,
      this.soup,
      this.geyser
    );
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
    this.geyser.stop(null);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inMeteorite(x, y, h);
  }

  /** Avant les pédales ; `top` : sa vitesse de pointe */
  before(
    racer: Racer,
    may: boolean,
    jump: boolean,
    gas: boolean,
    back: boolean,
    steer: number,
    top: number
  ): LightEvent | GeyserEvent {
    const free = may && this.on;
    const light = this.gravity.before(
      racer,
      free && !this.geyser.flying,
      jump,
      steer,
      top
    );
    const calm = free && this.play === null;
    return this.geyser.before(racer, calm, gas, back, steer, top) ?? light;
  }

  /** Avant sa hauteur */
  lift(racer: Racer) {
    if (this.geyser.flying) {
      this.geyser.lift(racer);
    } else {
      this.gravity.lift(racer);
    }
  }

  /** Une image : la caméra, puis le kart */
  render(
    dt: number,
    x: number,
    y: number,
    facing: Quaternion,
    kartX: number,
    kartY: number,
    kartH: number
  ) {
    if (!this.view) {
      return;
    }
    const { soup } = this;
    soup.move(dt, kartX, kartY, kartH);
    this.geyser.tick(dt);
    // (sa bulle le suit en l'air)
    const aloft = soup.tour >= 0;
    BINOCLE_NPC.x = aloft ? soup.cook.x : BINOCLE.x;
    BINOCLE_NPC.y = aloft ? soup.cook.y : BINOCLE.y;
    BINOCLE_NPC.h = aloft ? soup.cook.h : undefined;
    this.view.follow(kartX, kartY, kartH);
    this.view.rain = this.play?.drops ?? null;
    this.view.rock = this.play?.rock ?? -1;
    this.view.render(dt, x, y, facing);
  }
}
