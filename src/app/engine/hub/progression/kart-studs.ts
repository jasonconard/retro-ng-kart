import type { Racer } from "../../models/racer";
import type { AbilityId } from "./abilities";
import { FROST_RUNS } from "./frost-runs";
import { runUnder, StudEvent, StudRider } from "./studs";

type Icy = (x: number, y: number) => boolean;

/**
 * Les pneus à crampons branchés sur l'île (HubService n'a que des appels courts) : le
 * kart du joueur sur la glace (studs.ts), ceux d'une course qui les prête, l'essai de la
 * console. Le sol des langues et leur dessin : avec les parois (kart-climb.ts).
 */
export class KartStuds {
  /** `hubDebug.crampons()` */
  debug = false;
  private readonly rider = new StudRider();
  private lentNow = false;

  /** Une langue de glace sous ce point */
  readonly frozen: Icy = (x, y) => runUnder(x, y) !== null;

  /** Un pas de balade, avant la conduite */
  tick(
    kart: Racer,
    may: boolean,
    icy: Icy,
    push: (dx: number, dy: number) => void
  ): StudEvent {
    this.lentNow = false;
    const { holds, dx, dy, event } = this.rider.tick({
      x: kart.x,
      y: kart.y,
      rotation: kart.rotation,
      speed: kart.speed,
      airborne: kart.airborne,
      may,
      ice: icy(kart.x, kart.y),
    });
    kart.studs = holds;
    if (dx || dy) {
      push(dx, dy);
    }
    return event;
  }

  /** Un pas de course : prêtés à tous, ou à personne */
  race(
    race: { racers: readonly Racer[] },
    lent: ReadonlySet<AbilityId>,
    icy: Icy
  ) {
    this.lentNow = lent.has("crampons");
    for (const kart of race.racers) {
      kart.studs = this.lentNow && !kart.airborne && icy(kart.x, kart.y);
    }
  }

  /** Prêtés par un combat, puis repris */
  lend(lent: Set<AbilityId>, on: boolean) {
    if (on) {
      lent.add("crampons");
    } else {
      lent.delete("crampons");
    }
  }

  /** Une image : sortis sur la glace, près d'une langue, ou le temps du prêt */
  animate(kart: Racer, may: boolean, icy: Icy, delta: number): number {
    const out = this.lentNow || (may && icy(kart.x, kart.y));
    return this.rider.animate(kart, may, out, delta);
  }

  /** Devant une langue, tourné vers elle (null : pas de ce nom) */
  foot(id: string | boolean): { x: number; y: number; way: number } | null {
    const run = FROST_RUNS.find((one) => one.id === id);
    if (!run) {
      return null;
    }
    const [[ax, ay], [bx, by]] = run.points;
    const long = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
    return {
      x: ax - ux * 45,
      y: ay - uy * 45,
      way: (Math.atan2(ux, uy) * 180) / Math.PI,
    };
  }

  /** Ce que répond la console */
  told(): string {
    return this.debug
      ? `pneus à crampons : essai ; langues : ${FROST_RUNS.map((one) => one.id).join(", ")}`
      : "pneus à crampons : selon la partie";
  }

  reset() {
    this.rider.reset();
    this.lentNow = false;
  }
}
