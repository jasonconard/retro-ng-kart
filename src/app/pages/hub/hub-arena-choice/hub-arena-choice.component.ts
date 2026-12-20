import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  afterRenderEffect,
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

/** A game's rule in two words: its tile on a phone (the mock-up « 13 · Arènes ») */
const TAGS: Record<ArenaGameInfo["id"], string> = {
  battle: "1 objet = 1 cœur",
  survival: "Météorites",
  bomb: "Patate chaude",
  virus: "Évite le vert",
  zone: "Premier dedans",
  flag: "2 équipes",
  paint: "Peins le sol",
};

/** Its 3 rules as short chips (a phone in landscape) */
const CHIPS: Record<ArenaGameInfo["id"], [string, string, string]> = {
  battle: ["3 ou 5 cœurs", "1 objet = 1 cœur", "2 à 5 min"],
  survival: ["Météorites", "Zone qui rétrécit", "Dernier en vie"],
  bomb: ["10 s de mèche", "1 choc = passée", "Le moins gagne"],
  virus: ["1 contaminé", "1 contact", "2 à 5 min"],
  zone: ["Zone au hasard", "Premier dedans", "5 points"],
  flag: ["2 équipes", "Le drapeau", "3 prises"],
  paint: ["2 équipes", "Ta couleur = vitesse", "Le plus peint"],
};

/**
 * How far to scroll a box so that an item in it is wholly seen, with a margin
 * (0: already seen); the item taller than the box: its top
 */
export function revealOffset(
  item: { top: number; bottom: number },
  box: { top: number; bottom: number },
  margin = 8,
): number {
  const top = box.top + margin;
  const bottom = box.bottom - margin;
  if (item.top < top || item.bottom - item.top > bottom - top) {
    return item.top - top;
  }
  return item.bottom > bottom ? item.bottom - bottom : 0;
}

/** The closest box that scrolls round an element (within the panel) */
function scroller(element: HTMLElement, root: HTMLElement): HTMLElement | null {
  for (
    let box = element.parentElement;
    box && box !== root;
    box = box.parentElement
  ) {
    const overflow = getComputedStyle(box).overflowY;
    if (
      (overflow === "auto" || overflow === "scroll") &&
      box.scrollHeight > box.clientHeight
    ) {
      return box;
    }
  }
  return null;
}

/** A setting's icon (its badge) */
const SETTING_ICONS: Record<string, string> = {
  hearts: "heart",
  duration: "timer",
  paintDuration: "timer",
  rivals: "users",
  items: "package",
};

/**
 * An arena's entrance on the island: its game chosen over the frozen island
 * (design/roam-riders.pen, page « 13 · Arènes », « 1 · Choix du jeu » in 5 formats).
 * The games on the left, the one chosen on the right (its picture, its rules, its
 * settings), the island's driver and kart.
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
  /** An online party's guest: the game proposed to its host (its name), not played */
  readonly proposeTo = input<string | null>(null);
  readonly launched = output<void>();
  readonly closed = output<void>();

  readonly games = ARENA_GAMES;
  readonly game = this.state.arenaGameInfo;
  readonly values = this.state.arenaSettings;
  readonly driver = this.state.driver;
  readonly arena = computed<Place>(
    () => ARENAS.find((arena) => arena.id === this.arenaId()) ?? ARENAS[0],
  );
  /** "Cratère · Mesa · Tremplins" (the image's chip) */
  readonly arenaChip = computed(() => {
    const arena = this.arena();
    const meta = arena.meta
      .split(" · ")
      .filter((part) => !/joueurs/.test(part));
    return [arena.name, ...meta.slice(1)].join(" · ");
  });
  /** "Désert · 8 pilotes" (the rivals set, and the player) */
  readonly where = computed(() => {
    const rivals = ARENA_SETTINGS.find((setting) => setting.id === "rivals");
    const at = this.values()["rivals"] ?? (rivals?.options.length ?? 1) - 1;
    const count = Number(rivals?.options[at] ?? 7) + 1;
    return [this.place(), `${count} pilotes`].filter(Boolean).join(" · ");
  });
  /** "Jeu 01 · Élimination" (and its objects, on a wide screen) */
  readonly eyebrow = computed(() => {
    const game = this.game();
    return `Jeu ${this.index(game)} · ${game.kind}`;
  });
  readonly itemsLabel = computed(() =>
    this.game().items ? "Objets" : "Sans objets",
  );
  readonly chips = computed(() => {
    const game = this.game();
    return game.rules.map((rule, i) => ({
      icon: rule.icon,
      text: CHIPS[game.id][i],
    }));
  });
  /** The settings' columns: 2 at most (a phone held upright: 3, or 2 × 2) */
  readonly paramColumns = computed(() => Math.min(2, this.settings().length));
  readonly paramColumnsUpright = computed(() => {
    const count = this.settings().length;
    return count === 4 ? 2 : Math.min(3, count);
  });
  /** The game's settings only (as the arena menu) */
  readonly settings = computed<Setting[]>(() =>
    ARENA_SETTINGS.filter((setting) =>
      this.game().settings.includes(setting.id),
    ),
  );
  /** The setting ← → change */
  private readonly row = signal(0);
  readonly focusedRow = computed(() =>
    Math.min(this.row(), this.settings().length - 1),
  );
  readonly launchLabel = computed(() => {
    const game = this.game();
    const what = `${ARTICLES[game.id] ?? "la "}${game.name}`;
    const host = this.proposeTo();
    return host === null ? `Lancer ${what}` : `Proposer ${what} à ${host}`;
  });
  /** The island's driver's portrait */
  readonly portrait = computed(
    () => `assets/players/${this.driver().id}/head.png`,
  );

  constructor() {
    this.sfx.setOverlay(true);
    afterNextRender(() =>
      this.host.nativeElement
        .querySelector<HTMLElement>(".arena-choice")
        ?.focus({ preventScroll: true }),
    );
    // (a short screen: the list and the card scroll. The game the keys or the pad
    // pick is kept in sight in the list, its card shown from its top; the setting
    // they change kept in sight in the card — the boxes only, never the page. At the
    // opening: the chosen game only, the card from its top, its title seen)
    let shown: string | null = null;
    afterRenderEffect({
      read: () => {
        const game = this.game().id;
        this.reveal(".game.selected");
        if (shown !== null && shown !== game) {
          this.toTop();
        }
        shown = game;
      },
    });
    let changes = 0;
    afterRenderEffect({
      read: () => {
        this.row();
        this.values();
        if (changes++ > 0) {
          this.reveal(".param.focused");
        }
      },
    });
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  /** The card (or its body, upright) back to its top */
  private toTop() {
    for (const box of this.host.nativeElement.querySelectorAll<HTMLElement>(
      ".card, .body",
    )) {
      box.scrollTop = 0;
    }
  }

  /** An element of the panel wholly seen in the box that scrolls round it */
  private reveal(selector: string) {
    const root = this.host.nativeElement;
    const item = root.querySelector<HTMLElement>(selector);
    const box = item && scroller(item, root);
    if (!item || !box) {
      return;
    }
    const offset = revealOffset(
      item.getBoundingClientRect(),
      box.getBoundingClientRect(),
    );
    if (offset !== 0) {
      box.scrollTop += offset;
    }
  }

  /** "01".."06" */
  index(game: ArenaGameInfo): string {
    return String(ARENA_GAMES.indexOf(game) + 1).padStart(2, "0");
  }

  tag(game: ArenaGameInfo): string {
    return TAGS[game.id];
  }

  settingIcon(setting: Setting): string {
    return SETTING_ICONS[setting.id] ?? "settings";
  }

  /** "1/2": the setting's value among its options */
  position(setting: Setting): string {
    return `${(this.values()[setting.id] ?? 0) + 1}/${setting.options.length}`;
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

  /** A setting's arrow tapped: highlighted, one step */
  stepSetting(row: number, step: number) {
    this.row.set(row);
    this.adjust(step);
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
      Math.max(0, value + step),
    );
    this.setSetting(setting.id, next);
  }
}
