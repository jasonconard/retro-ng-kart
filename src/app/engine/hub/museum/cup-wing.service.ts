import { Injectable, inject, signal } from "@angular/core";
import { CupProgressService } from "../../../menu/cup-progress.service";

/** L'aile des coupes du musée (cup-wing.ts) : les trophées gagnés, et la carte affichée */
@Injectable({ providedIn: "root" })
export class CupWingService {
  private readonly progress = inject(CupProgressService);
  /** Devant quoi est le kart : la coupe d'un socle, « honneur », ou rien */
  readonly card = signal<string | null>(null);

  /** La meilleure place dans cette coupe, toutes cylindrées (0 : jamais finie) */
  place(cup: string): number {
    return this.progress.bestPlace(cup);
  }
}
