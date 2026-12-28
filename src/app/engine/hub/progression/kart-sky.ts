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

/** L'aide du vol reste à l'écran ce temps (pas) */
const HINT = 420;
/** La jauge avance par crans : l'écran n'est pas redessiné à chaque pas */
const NOTCHES = 20;

export interface SkyHud {
  /** La charge du super saut (0..1) */
  charge: number;
  /** Il vient de décoller : comment on vole */
  flying: boolean;
}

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

  private flown = 0;
  private notch = 0;
  private hinting = false;

  /** Ce que l'écran montre, s'il a changé depuis la dernière fois (sinon undefined) */
  hud(): SkyHud | null | undefined {
    const notch = Math.floor(this.jump.charge * NOTCHES);
    const hinting = this.flight.on && this.flown < HINT;
    if (notch === this.notch && hinting === this.hinting) {
      return undefined;
    }
    this.notch = notch;
    this.hinting = hinting;
    return notch > 0 || hinting
      ? { charge: notch / NOTCHES, flying: hinting }
      : null;
  }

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
    racer.rotors = flight.on;
    this.flown = flight.on ? this.flown + 1 : 0;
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
    if (racer) {
      racer.rotors = false;
    }
    if (this.flight.on && racer) {
      racer.glideVz = null;
    }
    this.flight.reset();
    this.jump.reset();
    this.shown = 0;
    this.squash = 0;
  }
}
