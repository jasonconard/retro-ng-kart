import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import {
  MUSIC_TRACKS,
  MusicTrack,
} from "../../engine/music/library/music-catalog";
import {
  MusicPlayerService,
  MusicScope,
} from "../../engine/music/library/music-player.service";
import { MusicVersion } from "../../engine/music/library/music-library.service";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";
import { StaggerDirective } from "../../shared/motion/stagger.directive";

const SCOPES: readonly MusicScope[] = [
  "all",
  "favourites",
  "ride",
  "race",
  "fight",
  "moment",
];

const VERSIONS: readonly { id: MusicVersion; icon: string }[] = [
  { id: "day", icon: "sun" },
  { id: "night", icon: "moon" },
  { id: "fast", icon: "zap" },
];

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Une flèche sur la barre d'avancée (s) */
const SEEK = 5;

/** « 1:05 » */
export function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * L'écran Musiques (design/roam-riders.pen, « 20 · Musiques ») : les morceaux du jeu par
 * famille, ceux encore à entendre dans l'ombre, et le lecteur. Dans la pause de l'île et
 * sur l'écran titre (`closable`). Debout, un petit lecteur en bas s'ouvre en grand.
 * Ses touches viennent de la page (onKey) : les flèches, Entrée, F (favori), C (lecture).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-music-board",
  templateUrl: "./music-board.component.html",
  styleUrl: "./music-board.component.scss",
  imports: [IconComponent, StaggerDirective, TranslatePipe],
  host: { "[class.opened]": "opened()" },
})
export class MusicBoardComponent {
  readonly player = inject(MusicPlayerService);
  readonly library = this.player.library;
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly closable = input(false);
  readonly closed = output<void>();

  readonly versions = VERSIONS;
  readonly scope = signal<MusicScope>("all");
  /** Debout : le lecteur ouvert en grand */
  readonly opened = signal(false);

  readonly scopes = computed(() =>
    SCOPES.map((id) => ({
      id,
      label: `music.scope.${id}` as TextKey,
      count: this.player.list(id).length,
    }))
  );
  /** Les morceaux de la famille, dans l'ordre ; ceux à entendre à leur place */
  readonly tracks = computed(() => {
    const scope = this.scope();
    if (scope === "favourites") {
      return this.library.favourites();
    }
    return MUSIC_TRACKS.filter(
      (track) => scope === "all" || track.family === scope
    );
  });
  /** Celui du lecteur : le choisi, sinon le premier à écouter */
  readonly shown = computed<MusicTrack>(
    () => this.player.current() ?? this.library.unlocked()[0]
  );
  /** La barre d'avancée ; un air de balade : ses versions à la place */
  readonly rides = computed(() => this.shown().source.kind === "jazz");
  /** « Balade · Retro City » (les courses : une fois suffit) */
  readonly eyebrow = computed(() => {
    const { family, place } = this.shown();
    const where = this.i18n.t(place);
    return family === "race"
      ? where
      : `${this.i18n.t(`music.scope.${family}` as TextKey)} · ${where}`;
  });
  readonly length = computed(() => this.player.length() ?? 0);

  readonly clockOf = clockOf;

  listen(track: MusicTrack) {
    if (this.player.current()?.id === track.id) {
      this.player.toggle();
    } else {
      this.player.choose(track.id, this.scope());
    }
  }

  toggle() {
    if (this.player.current()) {
      this.player.toggle();
    } else {
      this.player.choose(this.shown().id, "all");
    }
  }

  isCurrent(track: MusicTrack): boolean {
    return this.player.current()?.id === track.id;
  }

  seek(input: HTMLInputElement) {
    this.player.seek(Number(input.value));
  }

  /** Vrai : la touche a servi */
  onKey(event: KeyboardEvent): boolean {
    const focused = document.activeElement as HTMLElement | null;
    const inside = !!focused && this.host.nativeElement.contains(focused);
    switch (event.key) {
      case "Escape":
        if (this.opened()) {
          event.preventDefault();
          this.opened.set(false);
          return true;
        }
        if (this.closable()) {
          event.preventDefault();
          this.closed.emit();
          return true;
        }
        return false;
      case "Enter":
      case " ":
        if (!inside) {
          event.preventDefault();
          this.toggle();
        }
        return true;
      case "c":
      case "C":
        if (!event.repeat) {
          this.toggle();
        }
        return true;
      case "f":
      case "F":
        if (!event.repeat) {
          const id = inside
            ? focused.closest<HTMLElement>("[data-track]")?.dataset["track"]
            : undefined;
          this.library.toggleFavourite(id ?? this.shown().id);
        }
        return true;
      case "ArrowLeft":
      case "ArrowRight":
        if (inside && focused.matches("input")) {
          event.preventDefault();
          this.player.seek(
            this.player.position() + (event.key === "ArrowLeft" ? -SEEK : SEEK)
          );
          return true;
        }
        event.preventDefault();
        this.move(event.key);
        return true;
      case "ArrowUp":
      case "ArrowDown":
        event.preventDefault();
        this.move(event.key);
        return true;
    }
    return false;
  }

  /** Une flèche : le bouton le plus proche de ce côté */
  private move(key: string) {
    const targets = [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>("[data-nav]"),
    ].filter((el) => el.offsetWidth > 0);
    const current = document.activeElement as HTMLElement | null;
    if (!current || !targets.includes(current)) {
      (targets.find((el) => el.matches(".listen.on")) ?? targets[0])?.focus();
      return;
    }
    const from = current.getBoundingClientRect();
    const [ax, ay] = ARROWS[key];
    let best: HTMLElement | null = null;
    let least = Infinity;
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - from.left - from.width / 2;
      const dy = r.top + r.height / 2 - from.top - from.height / 2;
      const along = dx * ax + dy * ay;
      if (el === current || along <= 4) {
        continue;
      }
      const across = Math.abs(dx * ay) + Math.abs(dy * ax);
      if (ax !== 0 && across > (from.height + r.height) / 2) {
        continue;
      }
      const score = along + across * (ax === 0 ? 0.6 : 2.5);
      if (score < least) {
        least = score;
        best = el;
      }
    }
    best?.focus({ preventScroll: true });
    best?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}
