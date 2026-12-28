import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import {
  MID,
  RINGS,
  inObservatory,
  observatoryBlocks,
  ringUnder,
} from "./observatory-layout";
import { ObservatoryView } from "./observatory-view";

/** L'Observatoire des étoiles, branché d'un bloc (HubService : des appels courts) */
export class Observatory {
  /** L'heure du planétaire (s) : la même pour les roues et pour le dessin */
  time = 0;
  private view: ObservatoryView | null = null;
  private readonly aim = { dx: 0, dy: 0 };

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new ObservatoryView(scene, farScene, reach, this);
  }

  get on(): boolean {
    return this.view !== null;
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.on && observatoryBlocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.on && inObservatory(x, y, h);
  }

  /** Un pas : les anneaux avancent ; celui sous le kart l'emporte et le tourne (null : aucun) */
  turn(racer: Racer): { dx: number; dy: number } | null {
    this.time += 1 / 60;
    if (!this.on || racer.airborne) {
      return null;
    }
    const k = ringUnder(racer);
    if (k < 0) {
      return null;
    }
    const step = (Math.PI * 2) / (RINGS[k].lap * 60);
    const [x, y] = [racer.x - MID.x, racer.y - MID.y];
    this.aim.dx = -y * step;
    this.aim.dy = x * step;
    // (un angle de la carte qui monte : le cap du kart, compté depuis le sud, descend)
    const turn = (step * 180) / Math.PI;
    racer.rotation -= turn;
    racer.heading -= turn;
    racer.angle -= step;
    return this.aim;
  }

  render(dt: number, x: number, y: number, facing: Quaternion) {
    this.view?.render(dt, x, y, facing);
  }
}
