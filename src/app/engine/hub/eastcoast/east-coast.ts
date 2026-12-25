import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { blackBlocks, inBlack } from "./black-layout";
import { BlackView } from "./black-view";
import { cargoBlocks, inCargo } from "./cargo-layout";
import { CargoRound } from "./cargo-round";
import { CargoView } from "./cargo-view";
import { EMBER_CHEST } from "./black-layout";
import { GEYSER_PACE, GEYSER_RISE, Geysers } from "./geysers";

/**
 * La côte est de l'île, branchée d'un bloc (HubService n'a que des appels courts) :
 * l'avion-cargo et ses colis, la Côte noire et ses geysers.
 */
export class EastCoast {
  readonly round = new CargoRound();
  readonly geysers = new Geysers();
  private cargo: CargoView | null = null;
  private black: BlackView | null = null;

  /** Ses vues, au chargement de l'île ; `has` : un trésor déjà trouvé */
  build(
    scene: Scene,
    farScene: Scene,
    reach: number,
    has: (id: string) => boolean
  ) {
    this.cargo = new CargoView(scene, farScene, reach, this.round);
    this.black = new BlackView(scene, farScene, reach, this.geysers, () =>
      has(EMBER_CHEST.id)
    );
  }

  get on(): boolean {
    return this.cargo !== null;
  }

  dispose() {
    this.cargo?.dispose();
    this.black?.dispose();
    this.cargo = null;
    this.black = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && (cargoBlocks(racer, x, y) || blackBlocks(racer, x, y));
  }

  /** Le nom du lieu (clé des textes), null ailleurs */
  zone(x: number, y: number, h: number) {
    if (!this.on) {
      return null;
    }
    return inCargo(x, y, h)
      ? ("hud.place.cargo" as const)
      : inBlack(x, y, h)
        ? ("hud.place.black" as const)
        : null;
  }

  /** Un pas : le geyser qui lance le kart, toujours à la même allure (true : il vole) */
  geysersThrow(racer: Racer): boolean {
    this.geysers.tick();
    if (this.geysers.under(racer) < 0) {
      return false;
    }
    racer.airborne = true;
    racer.airTicks = 0;
    racer.vz = GEYSER_RISE;
    racer.accelerationLevel =
      (GEYSER_PACE * racer.difficulty) / (racer.ground || 1);
    return true;
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.cargo?.render(dt, x, y, facing);
    this.black?.render(dt, x, y, facing);
  }
}
