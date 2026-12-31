import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { MusicTrack } from "../../engine/music/library/music-catalog";
import { MusicPlayerService } from "../../engine/music/library/music-player.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { TranslatePipe } from "../../shared/i18n/i18n.service";

/** L'annonce reste si longtemps (ms) */
export const PILL_TIME = 4500;

/**
 * En roulant : le titre, quelques secondes, quand l'autoradio change de morceau ou
 * qu'un nouveau morceau rejoint l'écran Musiques. Posée par la page de l'île en balade
 * seulement : ce qui arrive pendant une course attend ici la balade.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-music-pill",
  imports: [IconComponent, TranslatePipe],
  template: `
    @if (shown(); as one) {
      <div
        class="pill"
        role="status"
        animate.leave="gone">
        <span class="disc"><app-icon name="music" /></span>
        <b>{{ one.track.title }}</b>
        <span>{{
          (one.fresh ? "music.pill.fresh" : "music.pill.radio") | t
        }}</span>
      </div>
    }
  `,
  styleUrl: "./music-pill.component.scss",
  host: { "[class.on]": "!!shown()" },
})
export class MusicPillComponent {
  private readonly player = inject(MusicPlayerService);
  readonly shown = signal<{ track: MusicTrack; fresh: boolean } | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const started = this.player.started();
      const audible = this.player.audible();
      const [fresh] = this.player.library.fresh();
      const busy = this.shown() !== null;
      untracked(() => {
        const track = this.player.current();
        if (audible && track && started !== this.player.announced) {
          this.player.announced = started;
          this.show(track, false);
        } else if (fresh && !busy) {
          this.player.library.fresh.update((list) => list.slice(1));
          this.show(fresh, true);
        }
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private show(track: MusicTrack, fresh: boolean) {
    clearTimeout(this.timer);
    this.shown.set({ track, fresh });
    this.timer = setTimeout(() => this.shown.set(null), PILL_TIME);
  }
}
