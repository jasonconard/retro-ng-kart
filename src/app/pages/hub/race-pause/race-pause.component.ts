import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { OptionsPanelComponent } from "../hub-pause/options-panel.component";
import { PauseInfo, PauseText } from "./pause-info";
import { arenaGameLabel } from "../hub-arena-choice/arena-games-en";

type RaceAction = "resume" | "restart" | "giveUp" | "options";

/**
 * The pause of a race or an arena's game, on the island or on its own map (the Pencil
 * mock-ups « Pause · en course » and « 9 · Pause en arène »): its eyebrow, the place's
 * name, its pills (lap, place, time; an arena's time left and what counts), an
 * arena's reminder of its rules, then Reprendre, Recommencer (not together), Options,
 * Abandonner and the note. A card (upright, a computer), two columns on a phone held
 * sideways. Keys from the page: ↑ ↓ ← → choose, Enter, Escape resumes (from the
 * options: back).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-race-pause",
  templateUrl: "./race-pause.component.html",
  styleUrls: ["./race-pause.component.scss"],
  imports: [IconComponent, TranslatePipe, OptionsPanelComponent],
  host: { role: "dialog", "aria-modal": "true", "aria-label": "Pause" },
})
export class RacePauseComponent implements OnDestroy {
  private readonly sfx = inject(MenuSfxService);
  private readonly i18n = inject(I18nService);

  /** What it shows (pause-info.ts) */
  readonly info = input.required<PauseInfo>();
  /** A race run together: no restart, it goes on for the others */
  readonly together = input(false);
  readonly resumed = output<void>();
  readonly restart = output<void>();
  readonly giveUp = output<void>();
  readonly quit = output<void>();

  readonly optionsOpen = signal(false);
  readonly focus = signal(0);
  private readonly options = viewChild(OptionsPanelComponent);

  readonly actions = computed(() => {
    const list: { id: RaceAction; icon: string; label: TextKey }[] = [
      { id: "resume", icon: "play", label: "race.resume" },
    ];
    if (!this.together()) {
      list.push({ id: "restart", icon: "rotate-ccw", label: "race.restart" });
    }
    list.push(
      { id: "options", icon: "settings", label: "race.options" },
      { id: "giveUp", icon: "log-out", label: "race.giveUp" }
    );
    return list;
  });

  constructor() {
    this.sfx.setOverlay(true);
  }

  /** A text of the pause in the player's language (pause-info.ts) */
  say(text: string, said: PauseText["said"] | undefined): string {
    if (!said) {
      return text;
    }
    const game = said.game
      ? { game: arenaGameLabel(said.game, this.i18n.language()) }
      : {};
    return this.i18n.t(said.key, { ...said.params, ...game });
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  run(id: RaceAction) {
    switch (id) {
      case "resume":
        this.resumed.emit();
        break;
      case "restart":
        this.restart.emit();
        break;
      case "giveUp":
        this.giveUp.emit();
        break;
      case "options":
        this.optionsOpen.set(true);
        break;
    }
  }

  onKey(event: KeyboardEvent) {
    if (this.optionsOpen()) {
      if (!this.options()?.onKey(event) && event.key === "Escape") {
        this.optionsOpen.set(false);
      }
      return;
    }
    const count = this.actions().length;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
      case "ArrowRight":
      case "ArrowLeft":
        event.preventDefault();
        this.focus.set(
          (this.focus() +
            (event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1) +
            count) %
            count
        );
        this.sfx.play("move");
        break;
      case "Enter":
        event.preventDefault();
        this.run(this.actions()[this.focus()].id);
        break;
      case "Escape":
        this.resumed.emit();
        break;
    }
  }
}
