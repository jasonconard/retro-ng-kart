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
  signal,
} from "@angular/core";
import {
  ARENAS,
  ARENA_GAMES,
  ARENA_SETTINGS,
  ArenaGameInfo,
  Place,
  Setting,
} from "../../../menu/catalog";
import { MenuStateService } from "../../../menu/menu-state.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { KeyCapComponent } from "../../../shared/pad-key/pad-key.component";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";

/** "la Bataille", "l'Épidémie", "le Drapeau" */
const ARTICLES: Partial<Record<ArenaGameInfo["id"], string>> = {
  virus: "l'",
  flag: "le ",
};

/**
 * An arena's entrance on the island: its game chosen over the frozen island
 * (design/retro-ng-kart.pen, "Entrée d'arène — choix du jeu"). The games on the left,
 * the one chosen on the right (its rules, its settings), the island's driver and kart.
 * The game and the settings are the arena menu's ones (MenuStateService): the last
 * played preselected, Enter twice plays it again. The keys come from the hub's page
 * (onKey): ↑ ↓ the game, ← → the highlighted setting, Tab the next setting, Enter
 * launches, Escape closes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-arena-choice",
  templateUrl: "./hub-arena-choice.component.html",
  styleUrls: ["./hub-arena-choice.component.scss"],
  imports: [IconComponent, KeyCapComponent],
})
export class HubArenaChoiceComponent implements OnDestroy {
  private state = inject(MenuStateService);
  private sfx = inject(MenuSfxService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The arena's id (ARENAS) */
  readonly arenaId = input.required<string>();
  /** Where it is ("Île · Désert") */
  readonly place = input("");
  readonly launched = output<void>();
  readonly closed = output<void>();

  readonly games = ARENA_GAMES;
  readonly game = this.state.arenaGameInfo;
  readonly values = this.state.arenaSettings;
  readonly driver = this.state.driver;
  readonly arena = computed<Place>(
    () => ARENAS.find((arena) => arena.id === this.arenaId()) ?? ARENAS[0]
  );
  /** "Cratère · Mesa · Tremplins" (the image's chip) */
  readonly arenaChip = computed(() => {
    const arena = this.arena();
    const meta = arena.meta
      .split(" · ")
      .filter((part) => !/joueurs/.test(part));
    return [arena.name, ...meta.slice(1)].join(" · ");
  });
  /** "Île · Désert · 8 joueurs" */
  readonly where = computed(() =>
    ["Île", this.place(), "8 joueurs"].filter(Boolean).join(" · ")
  );
  /** The game's settings only (as the arena menu) */
  readonly settings = computed<Setting[]>(() =>
    ARENA_SETTINGS.filter((setting) =>
      this.game().settings.includes(setting.id)
    )
  );
  /** The setting ← → change */
  private readonly row = signal(0);
  readonly focusedRow = computed(() =>
    Math.min(this.row(), this.settings().length - 1)
  );
  readonly launchLabel = computed(() => {
    const game = this.game();
    return `Lancer ${ARTICLES[game.id] ?? "la "}${game.name}`;
  });

  constructor() {
    this.sfx.setOverlay(true);
    afterNextRender(() =>
      this.host.nativeElement
        .querySelector<HTMLElement>(".arena-choice")
        ?.focus({ preventScroll: true })
    );
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  /** "01".."06" */
  index(game: ArenaGameInfo): string {
    return String(ARENA_GAMES.indexOf(game) + 1).padStart(2, "0");
  }

  select(game: ArenaGameInfo) {
    this.state.arenaGame.set(game.id);
  }

  setSetting(id: string, value: number, row?: number) {
    this.values.update((values) => ({ ...values, [id]: value }));
    if (row !== undefined) {
      this.row.set(row);
    }
  }

  launch() {
    this.launched.emit();
  }

  close() {
    this.closed.emit();
  }

  /** A key (from the hub's page while the panel is open) */
  onKey(event: KeyboardEvent) {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        this.close();
        return;
      case "Enter":
        event.preventDefault();
        if (!event.repeat) {
          this.launch();
        }
        return;
      case "ArrowUp":
      case "ArrowDown": {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const count = this.games.length;
        const at = this.games.indexOf(this.game());
        this.select(this.games[(at + step + count) % count]);
        return;
      }
      case "ArrowLeft":
      case "ArrowRight":
        event.preventDefault();
        this.adjust(event.key === "ArrowRight" ? 1 : -1);
        return;
      case "Tab": {
        event.preventDefault();
        const count = this.settings().length;
        if (count > 0) {
          const step = event.shiftKey ? -1 : 1;
          this.row.set((this.focusedRow() + step + count) % count);
        }
        return;
      }
    }
  }

  /** The highlighted setting's value, one step (kept within its options) */
  private adjust(step: number) {
    const setting = this.settings()[this.focusedRow()];
    if (!setting) {
      return;
    }
    const value = this.values()[setting.id] ?? 0;
    const next = Math.min(
      setting.options.length - 1,
      Math.max(0, value + step)
    );
    this.setSetting(setting.id, next);
  }
}
