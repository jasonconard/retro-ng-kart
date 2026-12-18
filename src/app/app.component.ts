import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { SettingsService } from "./shared/services/settings.service";
import { MenuMusicService } from "./shared/services/menu-music.service";
import { MenuSfxService } from "./shared/services/menu-sfx.service";
import { AppVisibilityService } from "./shared/services/app-visibility.service";
import { ViewportFixService } from "./shared/services/viewport-fix.service";
import { I18nService } from "./shared/i18n/i18n.service";
import { UpdatePromptComponent } from "./shared/update-prompt/update-prompt.component";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-root",
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.scss"],
  imports: [RouterOutlet, UpdatePromptComponent],
})
export class AppComponent {
  constructor() {
    // The settings applied from the start (the sound's volumes)
    inject(SettingsService);
    // The language chosen (the page's lang follows)
    inject(I18nService);
    // The menus' music, following the screens
    inject(MenuMusicService);
    // The menus' sound effects (cursor, confirm, back)
    inject(MenuSfxService);
    // The app in the background: the games paused, every sound stopped
    inject(AppVisibilityService);
    // The screen turned (iOS): no band left by the old safe area
    inject(ViewportFixService);
  }
}
