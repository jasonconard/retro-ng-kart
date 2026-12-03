import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import {
  ARENAS,
  ARENA_GAMES,
  ARENA_SETTINGS,
  ArenaGameInfo,
  modeInfo,
} from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";

/**
 * Arena, step 1: the game (battle, survival, bomb, virus, zone, flag). A starting
 * grid of the games on the left, the one chosen in detail on the right.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-arena-games",
  templateUrl: "./arena-games.component.html",
  styleUrls: ["./arena-games.component.scss"],
  imports: [MenuScreenComponent, IconComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class ArenaGamesComponent {
  private router = inject(Router);
  private state = inject(MenuStateService);

  readonly info = modeInfo(GameMode.arena);
  readonly games = ARENA_GAMES;
  readonly game = this.state.arenaGameInfo;
  /** The arena shown behind (the one chosen, or the first one playable) */
  readonly arena = computed(
    () => ARENAS.find((arena) => arena.id === this.state.arenaId()) ?? ARENAS[0]
  );
  readonly settings = computed(() =>
    ARENA_SETTINGS.filter((setting) =>
      this.game().settings.includes(setting.id)
    ).map((setting) => setting.label)
  );
  readonly keys = [
    { key: "↑ ↓", label: "Choisir" },
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Menu" },
  ];

  constructor() {
    this.state.mode.set(GameMode.arena);
  }

  /** "01".."06" */
  index(game: ArenaGameInfo): string {
    return String(ARENA_GAMES.indexOf(game) + 1).padStart(2, "0");
  }

  select(game: ArenaGameInfo) {
    this.state.arenaGame.set(game.id);
  }

  confirm() {
    this.router.navigate(["/pilote", GameMode.arena]);
  }

  back() {
    this.router.navigate(["/"]);
  }

  onKeydown(event: KeyboardEvent) {
    const moves: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
    if (event.key in moves) {
      event.preventDefault();
      const next =
        ARENA_GAMES[ARENA_GAMES.indexOf(this.game()) + moves[event.key]];
      if (next) {
        this.select(next);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.confirm();
    } else if (event.key === "Escape") {
      this.back();
    }
  }
}
