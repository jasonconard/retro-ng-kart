import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { FullscreenService } from "./shared/services/fullscreen.service";
import { SettingsService } from "./shared/services/settings.service";
import { MenuMusicService } from "./shared/services/menu-music.service";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-root",
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.scss"],
  imports: [RouterOutlet],
})
export class AppComponent {
  private readonly fullscreen = inject(FullscreenService);
  public readonly deviceFullscreenEnabled = this.fullscreen.enabled;

  constructor() {
    // The settings applied from the start (the sound's volumes)
    inject(SettingsService);
    // The menus' music, following the screens
    inject(MenuMusicService);
  }

  toggleFullscreen() {
    this.fullscreen.toggle();
  }
}
