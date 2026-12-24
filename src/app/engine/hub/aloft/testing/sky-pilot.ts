import { type Driver } from "../../../models/driver";
import { MoveAction, type Racer, RotateDirection } from "../../../models/racer";
import { Difficulty } from "../../../models/rules";
import { gridRacer } from "../../../race/starting-grid";
import type { DriverService } from "../../../services/driver.service";
import type { RacerService } from "../../../services/racer.service";
import type { TunnelTerrain } from "../../hub-tunnels";
import { Glider, type SkyIslet, type Updraft } from "../../progression/glider";

/** Le cap (degrés : 0 sud, 90 est) d'un point à un autre */
export const wayTo = (
  from: { x: number; y: number },
  to: { x: number; y: number }
) => ((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI + 360) % 360;

/**
 * Un joueur moyen sous sa voile, pour les tests : la vraie conduite (RacerService), la
 * vraie voile (Glider), le vrai sol (TunnelTerrain), aux branchements de HubService. Il ne
 * regarde son cap que tous les `slow` pas, et vise à quelques degrés près.
 */
export class SkyPilot {
  racer!: Racer;
  readonly glider: Glider;
  ticks = 0;
  /** L'écart de sa visée (degrés) */
  error = 0;
  slow = 12;
  may = true;
  /** Pendant la Descente du Dragon */
  through = false;
  /** Sa cylindrée (celle du menu pause) */
  difficulty = Difficulty.cc100;
  private turn = RotateDirection.front;

  constructor(
    private readonly service: RacerService,
    private readonly drivers: DriverService,
    private readonly terrain: TunnelTerrain,
    private readonly driver: Driver,
    drafts: readonly Updraft[]
  ) {
    this.glider = new Glider(drafts);
  }

  put(x: number, y: number, h: number, way: number) {
    this.racer = gridRacer([], this.difficulty, this.driver, { x, y }, way, {});
    this.racer.x = this.racer.prevX = x;
    this.racer.y = this.racer.prevY = y;
    this.racer.heading = this.racer.rotation = way;
    this.terrain.attend(h);
    this.service.resetHeight(this.racer);
    this.ticks = 0;
  }

  /** Un pas : `way` le cap voulu (null : tout droit), comme HubService.tick */
  step(o: {
    way?: number | null;
    gas?: boolean;
    held?: boolean;
    dive?: boolean;
    /** Le volant tenu (1 : à gauche, -1 : à droite), au lieu d'un cap */
    steer?: number;
  }) {
    const { racer, service, terrain } = this;
    this.ticks++;
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    if (o.way !== null && o.way !== undefined) {
      if (this.ticks % this.slow === 0) {
        const off = ((o.way + this.error - racer.rotation + 540) % 360) - 180;
        this.turn =
          Math.abs(off) < 6
            ? RotateDirection.front
            : off > 0
              ? RotateDirection.left
              : RotateDirection.right;
      }
    } else if (o.steer) {
      this.turn = o.steer > 0 ? RotateDirection.left : RotateDirection.right;
    } else {
      this.turn = RotateDirection.front;
    }
    terrain.attend(racer.h);
    service.move(racer, o.gas ? MoveAction.go_forward : MoveAction.no_move);
    service.rotate(racer, this.turn);
    terrain.follow(racer.x, racer.y, racer.h, racer.airborne);
    terrain.attend(racer.h);
    this.glider.tick(racer, {
      held: o.held ?? false,
      dive: o.dive ?? false,
      may: this.may,
      ground: terrain.heightAt(racer.x, racer.y),
      gas: o.gas ?? false,
      through: this.through,
    });
    const { pull } = this.glider;
    if (!service.blocked(racer, racer.x + pull.x, racer.y + pull.y)) {
      racer.x += pull.x;
      racer.y += pull.y;
    }
    terrain.gliding = racer.glideVz !== null;
    if (racer.glideVz !== null) {
      racer.accelerationLevel = this.glider.level(
        racer.accelerationLevel,
        this.drivers.getCarMaxSpeed(racer),
        racer.difficulty
      );
    }
    service.updateHeight(racer);
  }

  /** Debout au pied d'un courant : la touche gardée, il le monte à `high` ; vrai : arrivé */
  climb(draft: Updraft, high: number, most = 2400): boolean {
    for (let k = 0; k < most; k++) {
      const { racer } = this;
      if (racer.h >= high) {
        return true;
      }
      // (pas encore pris : il va vers son milieu)
      this.step({ way: wayTo(racer, draft), held: true });
    }
    return false;
  }

  /** Tourné vers ce point, à peu près */
  faces(to: { x: number; y: number }): boolean {
    const { racer } = this;
    const off = ((wayTo(racer, to) - racer.rotation + 540) % 360) - 180;
    return Math.abs(off) < 15;
  }

  /** Il plane vers une île et s'y pose ; vrai : posé dessus */
  landOn(islet: SkyIslet, most = 2400): boolean {
    for (let k = 0; k < most; k++) {
      const { racer } = this;
      const away = Math.hypot(racer.x - islet.x, racer.y - islet.y);
      const over = racer.h - islet.top;
      if (!racer.airborne && k > 20) {
        return away <= islet.radius && over > -6 && over < 30;
      }
      // (au-dessus : il pique ; trop haut : il fait un tour)
      const dive = away < islet.radius + 30 && over > 12;
      // (sur l'île, il lâche la voile près de l'herbe)
      const held = !(away < islet.radius - 10 && over < 25);
      this.step({
        way: wayTo(racer, islet),
        // (immobile en haut du courant : tourné vers l'île, il accélère)
        gas: this.glider.hovering && this.faces(islet),
        held,
        dive,
      });
    }
    return false;
  }
}
