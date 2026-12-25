import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  output,
} from "@angular/core";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { LAPS, OPPONENTS } from "../../../engine/hub/archipel/archipel-save";
import { PLOTS } from "../../../engine/hub/archipel/plot";
import { loadRecords } from "../../../engine/hub/race/race-rewards";
import { DIFFICULTIES } from "../../../menu/catalog";
import { MenuStateService } from "../../../menu/menu-state.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { lapText } from "./build-catalog";

interface Choice {
  id: string;
  label: TextKey;
  options: { text: string; key?: TextKey; on: boolean; pick: () => void }[];
}

/** Ce que la page donne à la course (HubService.startRace) */
export interface ArchipelRaceRules {
  laps: number;
  opponents: number;
  items: boolean;
}

/**
 * Le départ d'une course sur sa propre piste (design/roam-riders.pen, « 16 ·
 * Archipel », Lancer la course) : tours, cylindrée, adversaires, objets, son meilleur
 * tour. Les touches viennent de la page (onKey), la manette envoie les mêmes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-race",
  templateUrl: "./archipel-race.component.html",
  styleUrl: "./archipel-race.component.scss",
  imports: [IconComponent, TranslatePipe],
})
export class ArchipelRaceComponent implements OnDestroy {
  readonly archipel = inject(ArchipelService);
  private readonly menu = inject(MenuStateService);
  private readonly sfx = inject(MenuSfxService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly launched = output<ArchipelRaceRules>();
  readonly closed = output<void>();

  readonly choices = computed<Choice[]>(() => {
    const { archipel, menu } = this;
    return [
      {
        id: "laps",
        label: "arch.race.laps",
        options: LAPS.map((laps) => ({
          text: String(laps),
          on: archipel.laps() === laps,
          pick: () => archipel.setRace({ laps }),
        })),
      },
      {
        id: "class",
        label: "arch.race.class",
        options: DIFFICULTIES.map((info) => ({
          text: info.label.replace(/\D+$/, ""),
          on: menu.difficultyId() === info.id,
          pick: () => menu.difficultyId.set(info.id),
        })),
      },
      {
        id: "rivals",
        label: "arch.race.rivals",
        options: OPPONENTS.map((opponents) => ({
          text: String(opponents),
          on: archipel.opponents() === opponents,
          pick: () => archipel.setRace({ opponents }),
        })),
      },
      {
        id: "items",
        label: "arch.race.items",
        options: [true, false].map((items) => ({
          text: "",
          key: items ? "arch.race.yes" : "arch.race.no",
          on: archipel.items() === items,
          pick: () => archipel.setRace({ items }),
        })),
      },
    ];
  });

  readonly best = (() => {
    const lap = loadRecords()[PLOTS[0].id]?.lap;
    return lap === undefined ? null : lapText(lap);
  })();

  constructor() {
    this.sfx.setOverlay(true);
    afterNextRender(() => this.focus(".go"));
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  go(trial = false) {
    const { archipel } = this;
    this.launched.emit({
      laps: archipel.laps(),
      opponents: trial ? 0 : archipel.opponents(),
      items: !trial && archipel.items(),
    });
  }

  /** ↑ ↓ : la ligne, ← → : le choix, Entrée : le bouton visé, Échap : retour */
  onKey(event: KeyboardEvent) {
    const move = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") {
      event.preventDefault();
      this.closed.emit();
    } else if (move) {
      event.preventDefault();
      this.step(move);
    } else if (side) {
      event.preventDefault();
      this.slide(side);
    }
  }

  private step(by: number) {
    const rows = [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>("[data-row]"),
    ];
    const at = rows.findIndex((row) => row.contains(document.activeElement));
    const row = rows[Math.min(rows.length - 1, Math.max(0, at + by))];
    const target = row.matches("button")
      ? row
      : row.querySelector<HTMLElement>("[aria-checked=true]");
    target?.focus();
    this.sfx.play("move");
  }

  private slide(by: number) {
    const id = (
      document.activeElement as HTMLElement | null
    )?.closest<HTMLElement>("[data-row]")?.dataset["row"];
    const choice = this.choices().find((one) => one.id === id);
    if (!choice) {
      return;
    }
    const at = choice.options.findIndex(({ on }) => on);
    const next = Math.min(choice.options.length - 1, Math.max(0, at + by));
    if (next !== at) {
      choice.options[next].pick();
      this.focus(`[data-row="${choice.id}"] button:nth-of-type(${next + 1})`);
      this.sfx.play("move");
    }
  }

  private focus(selector: string) {
    this.host.nativeElement
      .querySelector<HTMLElement>(selector)
      ?.focus({ preventScroll: true });
  }
}
