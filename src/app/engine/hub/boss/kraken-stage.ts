import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import type { HubWater } from "../hub-water";
import type { HubWind } from "../hub-wind";
import type { TunnelTerrain } from "../hub-tunnels";
import type { Kraken, KrakenEvents } from "./kraken";
import { SEABED } from "./kraken-sea";
import { KrakenModels, KrakenView } from "./kraken-view";
import { apartBox } from "./kraken-water";

/**
 * Le combat du Kraken branché sur l'île (hub.service.ts n'a que quelques appels) : la mer
 * de l'arène est la sienne (le relief la lit, l'eau de l'île n'y est plus dessinée), la
 * houle monte avec ses phases, et sous la mer le sol est le fond.
 */

/** La houle de chaque phase (HubWind.force) */
const SEA_STATE = [0.3, 0.4, 0.55, 0.45, 0.3] as const;
/** La mer de l'arène va jusque-là au-delà d'elle (px) : passé le dôme */
const BEYOND = 60;

export class KrakenStage {
  readonly view: KrakenView;
  private readonly reach: number;

  constructor(
    scene: Scene,
    readonly foe: Kraken,
    models: KrakenModels,
    private readonly water: HubWater,
    private readonly wind: HubWind,
    private readonly terrain: TunnelTerrain
  ) {
    const { x, y, radius } = foe.arena;
    this.reach = radius + BEYOND;
    foe.sea.base = (px, py) => water.rideHeight(px, py);
    water.apart = apartBox(foe.arena);
    wind.force = SEA_STATE[0];
    terrain.flood = (px, py) =>
      Math.hypot(px - x, py - y) > this.reach
        ? Number.NaN
        : foe.sea.rise(px, py);
    terrain.floodSea = true;
    this.view = new KrakenView(scene, foe, models, water.material);
  }

  /** Avant chaque pas : le sol est le fond tant qu'on est sous la mer */
  tick() {
    const { deep } = this.foe.sea;
    this.terrain.covered = deep;
    this.wind.force = SEA_STATE[this.foe.phase];
  }

  /** Le relief à la place de l'île, sous la mer (TunnelTerrain.overlay) ; null : l'eau */
  get overlay(): ((x: number, y: number) => number) | null {
    return this.foe.sea.deep ? this.bed : null;
  }

  private readonly bed = (x: number, y: number): number => {
    const { arena } = this.foe;
    return Math.hypot(x - arena.x, y - arena.y) > this.reach
      ? Number.NaN
      : SEABED;
  };

  /** Ce que ses boîtes et ses repères ajoutent au sol de l'île (la mer : 0) */
  lift(x: number, y: number): number {
    return this.foe.sea.rise(x, y);
  }

  moved(events: KrakenEvents) {
    this.view.moved(events);
  }

  render(now: number, kart: Racer | null) {
    this.view.render(now, kart);
  }

  dispose() {
    this.view.dispose();
    this.water.apart = null;
    this.wind.force = null;
    this.terrain.flood = null;
    this.terrain.floodSea = false;
    this.terrain.covered = false;
    this.terrain.overlay = null;
  }
}
