import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { CIRCUITS, DIFFICULTIES } from "../../../menu/catalog";
import { DIFFICULTY_NAMES_EN, circuitName } from "../../../menu/catalog-en";
import { MenuStateService } from "../../../menu/menu-state.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { RACE_RULES } from "../../../engine/models/rules";

/**
 * Le départ d'une course de l'île : sa cylindrée choisie par-dessus l'île arrêtée,
 * la dernière prise gardée (MenuStateService.difficultyId) ; Entrée deux fois à
 * l'entrée d'un circuit le relance comme avant. Hors course l'île se conduit toujours
 * en 200cc (ROAM_CLASS). Les touches viennent de la page (onKey) : ← → la cylindrée,
 * Entrée lance, Échap referme.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-race-choice",
  templateUrl: "./hub-race-choice.component.html",
  styleUrl: "./hub-race-choice.component.scss",
  imports: [IconComponent, KeyCapComponent, TranslatePipe],
})
export class HubRaceChoiceComponent implements OnDestroy {
  private readonly state = inject(MenuStateService);
  private readonly sfx = inject(MenuSfxService);
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Le circuit (son lieu sur l'île) */
  readonly course = input.required<{ id: string; name: string }>();
  /** Une coupe : ses circuits, dans l'ordre (vide : une course seule) */
  readonly races = input<readonly string[]>([]);
  /** Une autre coupe en cours, que celle-ci remplacerait */
  readonly instead = input<string | null>(null);
  readonly launched = output<void>();
  readonly closed = output<void>();

  readonly chosen = this.state.difficultyId;
  readonly classes = computed(() =>
    DIFFICULTIES.map((info) => ({
      ...info,
      name:
        (this.i18n.language() === "en" ? DIFFICULTY_NAMES_EN[info.id] : null) ??
        info.name,
    }))
  );
  readonly name = computed(() => {
    const { id, name } = this.course();
    return circuitName(id, name, this.i18n.language());
  });
  readonly laps = computed(
    () =>
      CIRCUITS.find((circuit) => circuit.id === this.course().id)?.laps ??
      RACE_RULES.laps
  );

  constructor() {
    this.sfx.setOverlay(true);
    afterNextRender(() =>
      this.host.nativeElement
        .querySelector<HTMLElement>(".race-choice")
        ?.focus({ preventScroll: true })
    );
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  onKey(event: KeyboardEvent) {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        this.closed.emit();
        return;
      case "Enter":
        event.preventDefault();
        if (!event.repeat) {
          this.launched.emit();
        }
        return;
      case "ArrowLeft":
      case "ArrowRight": {
        event.preventDefault();
        const at = DIFFICULTIES.findIndex((info) => info.id === this.chosen());
        const next = at + (event.key === "ArrowRight" ? 1 : -1);
        this.chosen.set(
          DIFFICULTIES[Math.min(DIFFICULTIES.length - 1, Math.max(0, next))].id
        );
        return;
      }
      case "Tab":
        event.preventDefault();
    }
  }
}
