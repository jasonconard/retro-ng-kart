import { Injectable, effect, inject, untracked } from "@angular/core";
import { IsleText } from "../../multi/multi-isles";
import { MultiService } from "../../multi/multi.service";
import { HubService } from "../hub.service";
import { PlotSave, readSharedPlot, writePlot } from "./archipel-save";
import { ArchipelService } from "./archipel.service";

/** L'hôte construit : ses gestes, montrés d'un coup quand il souffle (ms), sans trop tarder */
const CALM = 1200;
const LATEST = 4000;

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
  /** Des changements à montrer : le premier, depuis quand (null : rien) */
  private since: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.multi.onIsle = (isle) => this.receive(isle);
    effect(() => {
      // (ce que l'hôte a changé pendant une course ici : à l'arrivée)
      if (!this.racing()) {
        untracked(() => {
          if (this.multi.role() === "guest") {
            this.settle();
          }
        });
      }
    });
    effect(() => {
      if (this.multi.role() === "host") {
        this.multi.shareIsles(this.archipel.saved().map((one) => textOf(one)));
      }
    });
    effect(() => {
      // (l'hôte parti en pleine course sur son île : elle se finit d'abord)
      if (this.multi.role() !== "guest" && !this.racing()) {
        untracked(() => {
          this.rest();
          this.isles = [];
          this.archipel.leave();
        });
      }
    });
  }

  /** Une course se prépare ou se court : l'île dessous ne change pas */
  private racing(): boolean {
    const [on, coming] = [this.hub.raceHud(), this.hub.raceComing()];
    return !!on || coming;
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
    // (une île refaite coûte plus d'une image : pas à chaque geste, on roule peut-être)
    const now = performance.now();
    this.since ??= now;
    clearTimeout(this.timer);
    if (this.racing()) {
      return;
    }
    if (
      this.archipel.host() === this.multi.hostName() &&
      this.archipel.count() === isles.length
    ) {
      this.timer = setTimeout(
        () => {
          if (!this.racing()) {
            this.settle();
          }
        },
        Math.min(CALM, Math.max(0, this.since + LATEST - now))
      );
    } else {
      this.show();
    }
  }

  /** Ce qui attendait est montré maintenant (une course part) */
  settle() {
    if (this.since !== null) {
      this.show();
    }
  }

  private show() {
    this.rest();
    this.archipel.visit(
      this.multi.hostName(),
      this.isles.map(({ plot }) => plot)
    );
  }

  private rest() {
    this.since = null;
    clearTimeout(this.timer);
  }

  /** Une île dont le nom n'a pas de sens : « Île n° 2 » */
  private nameOf(at: number): string {
    return this.archipel.plotTitle(at);
  }
}
