import { Injectable, effect, inject, untracked } from "@angular/core";
import { IsleText } from "../../multi/multi-isles";
import { MultiService } from "../../multi/multi.service";
import { HubService } from "../hub.service";
import { PlotSave, readSharedPlot, writePlot } from "./archipel-save";
import { ArchipelService } from "./archipel.service";

/** Le texte de chaque île, écrit une fois tant qu'elle ne change pas */
const texts = new WeakMap<PlotSave, string>();
function textOf(plot: PlotSave): string {
  const text = texts.get(plot) ?? writePlot(plot);
  texts.set(plot, text);
  return text;
}

/**
 * L'archipel d'une partie en ligne : tout le monde voit les îles de l'hôte. Chez lui,
 * elles partent à ses invités, et repartent quand il y construit ; chez un invité, elles
 * prennent la place des siennes jusqu'à la fin de la partie.
 */
@Injectable({ providedIn: "root" })
export class ArchipelPartyService {
  private readonly multi = inject(MultiService);
  private readonly archipel = inject(ArchipelService);
  private readonly hub = inject(HubService);

  /** Les îles de l'hôte reçues en entier, dans l'ordre, et leur texte */
  private isles: { text: string; plot: PlotSave }[] = [];

  constructor() {
    this.multi.onIsle = (isle) => this.receive(isle);
    effect(() => {
      if (this.multi.role() === "host") {
        this.multi.shareIsles(this.archipel.saved().map((one) => textOf(one)));
      }
    });
    effect(() => {
      // (l'hôte parti en pleine course sur son île : elle se finit d'abord)
      if (this.multi.role() !== "guest" && !this.hub.raceHud()) {
        untracked(() => {
          this.isles = [];
          this.archipel.leave();
        });
      }
    });
  }

  /** Une île de l'hôte, neuve ou changée ; elles arrivent dans l'ordre */
  private receive({ at, of, text }: IsleText) {
    const { isles } = this;
    if (at > isles.length || (isles[at]?.text === text && isles.length <= of)) {
      return;
    }
    if (isles[at]?.text !== text) {
      isles[at] = { text, plot: readSharedPlot(text, this.nameOf(at)) };
    }
    isles.length = Math.min(isles.length, of);
    this.archipel.visit(
      this.multi.hostName(),
      isles.map(({ plot }) => plot)
    );
  }

  /** Une île dont le nom n'a pas de sens : « Île n° 2 » */
  private nameOf(at: number): string {
    return this.archipel.plotTitle(at);
  }
}
