import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { GamepadService, PAD } from "../../engine/services/gamepad.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { I18nService, TranslatePipe } from "../../shared/i18n/i18n.service";
import { StaggerDirective } from "../../shared/motion/stagger.directive";
import type { MusicBoardComponent as Board } from "../music/music-board.component";
import { MusicBoardComponent } from "../music/music-board.component";
import { RrLogoComponent } from "../../shared/rr-logo/rr-logo.component";
import { AppUpdateService } from "../../shared/services/app-update.service";
import { PwaInstallService } from "../../shared/services/pwa-install.service";

/** Keys that do not start the game (alone) */
const IGNORED_KEYS = new Set([
  "Tab",
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "CapsLock",
  "Escape",
]);

/**
 * The title screen (Roam Riders): the illustration, the logo and "Press Start", nothing
 * else. Any key, a click, a touch or a pad's button starts: the first time, the garage
 * (the driver, the kart), then the island; a player already known goes straight to the
 * island. A new version being downloaded (or downloaded) takes Press Start's place
 * until it is installed.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-title",
  templateUrl: "./title.component.html",
  styleUrls: ["./title.component.scss"],
  imports: [
    IconComponent,
    MusicBoardComponent,
    RrLogoComponent,
    StaggerDirective,
    TranslatePipe,
  ],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class TitleComponent {
  private readonly router = inject(Router);
  private readonly state = inject(MenuStateService);
  private readonly i18n = inject(I18nService);
  /** Installing the game (PWA); an iPhone's instructions shown */
  readonly pwa = inject(PwaInstallService);
  readonly iosHelp = signal(false);
  /** A new version: its download under way, or ready */
  readonly update = inject(AppUpdateService);
  /** L'écran Musiques, ouvert d'ici (son bouton, M, Y à la manette) */
  readonly music = signal(false);
  private readonly musicBoard = viewChild<Board>("board");
  /** (Y envoie aussi une touche : pas pour l'écran qu'il vient d'ouvrir) */
  private opening = false;
  /** Press Start pressed: the screen fades out */
  readonly leaving = signal(false);

  /** The download's share, as a whole percentage */
  percent(share: number) {
    return Math.round(share * 100);
  }

  /** The update takes Press Start's place (downloading, or ready to install) */
  readonly updating = computed(() => {
    const state = this.update.state();
    return state === "downloading" || state === "ready";
  });
  readonly updateText = computed(() => {
    const version = this.update.next?.() ?? "";
    return version
      ? this.i18n.t(
          this.update.state() === "ready"
            ? "title.updateReadySub"
            : "title.updatingSub",
          { version }
        )
      : this.i18n.t("title.updatingSubUnknown");
  });

  constructor() {
    // A pad's Start (its A comes as Enter, see GamepadService)
    inject(GamepadService)
      .pressed$.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(({ button }) => {
        if (button === PAD.Y && !this.music()) {
          this.openMusic();
        } else {
          this.start();
        }
      });
  }

  /** The game starts: the device's test then the garage the first time, else the island */
  start() {
    if (this.leaving() || this.updating() || this.iosHelp() || this.music()) {
      return;
    }
    this.leaving.set(true);
    const known = this.state.known();
    if (known) {
      this.state.mode.set(GameMode.hub);
    }
    setTimeout(
      () => void this.router.navigate(known ? ["/hub"] : ["/performances"]),
      280
    );
  }

  openMusic(event?: Event) {
    event?.stopPropagation();
    if (this.leaving() || this.iosHelp()) {
      return;
    }
    this.opening = true;
    setTimeout(() => (this.opening = false));
    this.music.set(true);
  }

  /** The browser's install dialog, or how to install it on an iPhone */
  install(event: Event) {
    event.stopPropagation();
    if (this.pwa.canPrompt()) {
      this.pwa.install();
    } else {
      this.iosHelp.set(true);
    }
  }

  onKeydown(event: KeyboardEvent) {
    if (this.music()) {
      if (!this.opening) {
        this.musicBoard()?.onKey(event);
      }
      return;
    }
    if (IGNORED_KEYS.has(event.key) || event.repeat) {
      return;
    }
    // (le bouton Musiques choisi au clavier : le navigateur le presse lui-même)
    const onMusic =
      event.target instanceof Element && !!event.target.closest(".title-music");
    if (onMusic && (event.key === "Enter" || event.key === " ")) {
      return;
    }
    if (event.key === "m" || event.key === "M") {
      this.openMusic();
      return;
    }
    if (this.iosHelp()) {
      if (event.key === "Enter") {
        this.iosHelp.set(false);
      }
      return;
    }
    if (
      this.updating() &&
      this.update.state() === "ready" &&
      event.key === "Enter"
    ) {
      void this.update.restart();
      return;
    }
    event.preventDefault();
    this.start();
  }
}
