import { DestroyRef, Injectable, inject } from "@angular/core";
import { NavigationEnd, Router } from "@angular/router";
import { filter } from "rxjs";
import { AudioService } from "../../engine/services/audio.service";
import { SoundKey } from "../../engine/models/sound";

const MENU_MUSIC = "assets/m4a/lap-of-leisure.m4a";
const MENU_MUSIC_VOLUME = 0.5;

/**
 * The menus' music: plays in loop on the title screen and every choice screen
 * (driver, garage, circuit, cups, worlds, challenges, arena games, settings), stops on
 * the screens that play (race, sandbox, a cup's races, a challenge, an arena game),
 * except under their pause menu (the island's, a race's: pauseMenu).
 */
@Injectable({ providedIn: "root" })
export class MenuMusicService {
  private audio = inject(AudioService);
  private router = inject(Router);
  /** Paused by a screen that plays its own music (the settings' preview) */
  private paused = false;
  private inMenu = false;
  /** A game's pause menu open (the island's, a race's): the menu music under it */
  private overGame = false;

  constructor() {
    this.audio.setSound(SoundKey.menuMusic, {
      url: MENU_MUSIC,
      volume: MENU_MUSIC_VOLUME,
      loop: true,
    });
    const sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.inMenu = MenuMusicService.isMenu(e.urlAfterRedirects);
        this.update();
      });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  /** Stops the menu music while another one plays (`false`: back to it) */
  pause(paused: boolean) {
    this.paused = paused;
    this.update();
  }

  /**
   * A game's pause menu opened (`true`) or closed: its music plays under it, stops
   * when it closes (the game's own music held by the game's pause meanwhile)
   */
  pauseMenu(open: boolean) {
    if (open !== this.overGame) {
      this.overGame = open;
      this.update();
    }
  }

  private update() {
    if ((this.inMenu || this.overGame) && !this.paused) {
      this.audio.playSound(SoundKey.menuMusic);
    } else {
      this.audio.stopSound(SoundKey.menuMusic);
    }
  }

  /** Is this URL a menu screen (else a screen that plays) */
  static isMenu(url: string): boolean {
    const path = url.split(/[#?]/)[0];
    const parts = path.split("/").filter(Boolean);
    const [first] = parts;
    if (first === "course" || first === "sandbox" || first === "hub") {
      return false;
    }
    if (first === "coupes") {
      return parts.length === 1;
    }
    if (first === "defis") {
      return parts.length <= 2 || parts[3] === "pilote";
    }
    if (first === "arene") {
      return parts[1] !== "combat";
    }
    return true;
  }
}
