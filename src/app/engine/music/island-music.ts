import type { MusicStyle } from "../../shared/services/settings.service";
import { AdaptiveMusicEngine, MusicOutput } from "./adaptive-music";
import { JazzBand, JazzMusic } from "./jazz/jazz-music";
import type { JazzSnapshot } from "./jazz/conductor";
import type { MusicSnapshot } from "./music-director";
import type { MusicState } from "./music-mood";

/**
 * La musique de l'île, dans le style choisi (Paramètres) : « jazz », un morceau par zone
 * qui s'emballe pendant un défi ; « discrete », quelques notes selon la conduite. En
 * balade seulement. Chacune n'est faite qu'à sa première image.
 */
export class IslandMusic {
  private jazz: JazzMusic | null = null;
  private quietly: AdaptiveMusicEngine | null = null;

  constructor(
    private readonly output: () => MusicOutput | null,
    private readonly style: () => MusicStyle,
    /** L'orchestre, partagé avec le lecteur de musique */
    private readonly band = new JazzBand(output)
  ) {}

  /** `race` : un défi en cours (les courses ont leur propre morceau : hub.service) */
  update(dt: number, state: MusicState, race: boolean) {
    if (this.style() === "jazz") {
      this.quietly?.hush();
      this.jazz ??= new JazzMusic(this.output, undefined, this.band);
      this.jazz.update(dt, state, race);
    } else {
      this.jazz?.hush();
      this.quietly ??= new AdaptiveMusicEngine(this.output);
      this.quietly.update(dt, state);
    }
  }

  /** Une victoire : le leitmotiv en grand ; non s'il ne peut pas être joué */
  win(): boolean {
    return this.style() === "jazz" && !!this.jazz?.win();
  }

  /** Une défaite : le silence, un moment */
  rest() {
    this.jazz?.rest();
  }

  /** Le silence tant qu'`update` n'est pas rappelé */
  hush() {
    this.jazz?.hush();
    this.quietly?.hush();
  }

  snapshot(): JazzSnapshot | MusicSnapshot | null {
    return (
      (this.style() === "jazz" ? this.jazz : this.quietly)?.snapshot() ?? null
    );
  }
}
