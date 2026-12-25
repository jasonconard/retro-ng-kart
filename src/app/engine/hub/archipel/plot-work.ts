/**
 * Ce qu'on veut voir sur une île construite (HubService), et ce qui reste à y refaire :
 * son sol ; puis, une fois ses morceaux montrés, ce qui y pousse ; un geste fini,
 * l'herbe, les ombres, la piste ; enfin son image de loin, une fois la construction
 * fermée. Un pas par image.
 */
import type { Decor } from "./decor";
import { type LandPlan, bareOf } from "./land";

export class PlotWork {
  /** À soi : l'île est dans le monde ; sinon, la mer */
  open = false;
  /** Le terrain voulu (land.ts) */
  plan: LandPlan;
  decor: readonly Decor[] = [];
  /** Celui qu'on tient, montré même mal placé */
  held: Decor | null = null;
  /** Vient d'être achetée : la mer cède la place, même à une île nue */
  fresh = false;
  /** Ses rives restent à écrire dans la mer, une fois sortie de l'eau */
  shore = false;

  land = false;
  planted = false;
  props = false;
  rest = false;
  /** Le sol a bougé depuis la dernière herbe */
  moved = false;
  /** Son image de loin n'est plus la bonne */
  far = false;

  /** `coast` : le rang de l'île (plot-shape.ts) */
  constructor(coast: number) {
    this.plan = bareOf(coast);
  }

  /** `live` : un geste en cours, un autre terrain suit (seul le dernier est calculé) */
  setLand(plan: LandPlan, live: boolean) {
    this.plan = plan;
    this.land = true;
    this.rest ||= !live;
  }

  setDecor(decor: readonly Decor[], held: Decor | null) {
    const was = this.decor;
    if (decor.length !== was.length || decor.some((one, k) => one !== was[k])) {
      this.decor = decor;
      this.planted = true;
      this.moved = true;
      this.far = true;
    }
    this.rest ||= !held;
    if (held !== this.held) {
      this.held = held;
      this.props = true;
    }
  }

  /** Quelque chose à refaire maintenant (`building` : l'image de loin attendra) */
  waiting(building: boolean): boolean {
    return (
      this.open &&
      (this.land ||
        this.planted ||
        this.props ||
        this.rest ||
        this.shore ||
        (this.far && !building))
    );
  }
}
