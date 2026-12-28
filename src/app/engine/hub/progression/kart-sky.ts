import type { Racer } from "../../models/racer";
import { Flight, FlightEvent } from "./flight";
import { SuperJump, SuperJumpEvent } from "./super-jump";

/**
 * Le super saut et le vol branchés sur le kart du joueur (HubService n'a que des appels
 * courts) : leurs états (super-jump.ts, flight.ts), ce qu'ils font à sa hauteur, et ce que
 * le dessin en tire. En vol, sa vitesse verticale passe par `racer.glideVz`, comme sous
 * la voile.
 */

/** Les roues basculent, les pales sortent, en ce temps (ms) */
const UNFOLD = 420;
/** Le kart se tasse et se détend en ce temps (ms) */
const SQUASH = 70;

export interface SkyInput {
  /** La touche de saut */
  held: boolean;
  /** Le frein : descendre */
  sink: boolean;
  /** Il tourne (0..1) */
  steer: number;
  mayJump: boolean;
  mayFly: boolean;
  /** Le sol sous lui (px), et le plus bas où il peut descendre là (un toit) */
  ground: number;
  low: number;
}

export interface SkyEvents {
  jump: SuperJumpEvent;
  flight: FlightEvent;
  /** La charge perdue en tournant : on dérape */
  drift: boolean;
}

export class KartSky {
  readonly jump = new SuperJump();
  readonly flight = new Flight();
  /** Les hélices (0 rangées … 1 lancées), pour le dessin */
  shown = 0;
  /** Le kart tassé par sa charge (0..1), pour le dessin */
  squash = 0;
  private readonly events: SkyEvents = {
    jump: null,
    flight: null,
    drift: false,
  };

  get flying(): boolean {
    return this.flight.on;
  }

  /** Avant la hauteur du kart (RacerService.updateHeight) */
  tick(racer: Racer, input: SkyInput): SkyEvents {
    const { events, flight } = this;
    const flew = flight.on;
    events.flight = flight.tick({
      held: input.held,
      sink: input.sink,
      may: input.mayFly && !Number.isNaN(racer.h),
      h: racer.h,
      ground: input.ground,
      low: input.low,
    });
    if (flight.on) {
      if (!racer.airborne) {
        racer.airborne = true;
        racer.airTicks = 0;
      }
      // (une pente qui monte sous lui : il la survole)
      if (racer.h <= input.ground + 1 && flight.vz < 0.4 && !input.sink) {
        flight.vz = 0.4;
      }
      racer.glideVz = flight.vz;
    } else if (flew) {
      racer.glideVz = null;
    }
    const charged = this.jump.charge;
    events.jump = this.jump.tick({
      held: input.held,
      may: input.mayJump && !flight.on,
      ground: !racer.airborne,
      steer: input.steer,
    });
    events.drift =
      charged > 0 && this.jump.charge === 0 && input.held && !racer.airborne;
    if (typeof events.jump === "number") {
      racer.airborne = true;
      racer.airTicks = 0;
      racer.vz = events.jump;
    }
    return events;
  }

  /** Une image : les hélices et la carrosserie d'un cran */
  show(delta: number) {
    const way = this.flight.on ? delta : -delta;
    this.shown = Math.min(1, Math.max(0, this.shown + way / UNFOLD));
    this.squash +=
      (this.jump.charge - this.squash) * Math.min(1, delta / SQUASH);
    if (this.squash < 0.002) {
      this.squash = 0;
    }
  }

  /** Emmené ailleurs, agrippé à une paroi : tout est rangé d'un coup */
  reset(racer: Racer | null) {
    if (this.flight.on && racer) {
      racer.glideVz = null;
    }
    this.flight.reset();
    this.jump.reset();
    this.shown = 0;
    this.squash = 0;
  }
}
