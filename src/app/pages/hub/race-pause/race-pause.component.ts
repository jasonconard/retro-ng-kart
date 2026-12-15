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
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { OptionsPanelComponent } from "../hub-pause/options-panel.component";

type RaceAction = "resume" | "restart" | "giveUp" | "options";

/**
 * The pause of a race on the island (design « Pause · en course »): Reprendre,
 * Recommencer (not together), Abandonner (back to the island), Options. Keys from the
 * hub's page: ↑ ↓ choose, Enter, Escape resumes (from the options: back).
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

  /** "Course · Volcan · Tour 2 / 3" */
  readonly place = input("");
  /** Its title, its note (a challenge's: its own) */
  readonly heading = input<TextKey>("race.pause");
  readonly note = input<TextKey | null>(null);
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
      { id: "giveUp", icon: "flag", label: "race.giveUp" },
      { id: "options", icon: "settings", label: "race.options" }
    );
    return list;
  });

  constructor() {
    this.sfx.setOverlay(true);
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
        event.preventDefault();
        this.focus.set(
          (this.focus() + (event.key === "ArrowDown" ? 1 : -1) + count) % count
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
