import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { RouterOutlet } from "@angular/router";

type FullscreenDocument = Document & {
  webkitCancelFullScreen?: () => Promise<void>;
};
type FullscreenElement = HTMLElement & {
  webkitRequestFullScreen?: () => Promise<void>;
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-root",
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.scss"],
  imports: [RouterOutlet],
})
export class AppComponent {
  public readonly deviceFullscreenEnabled = signal(false);

  toggleFullscreen() {
    if (this.deviceFullscreenEnabled()) {
      const doc = document as FullscreenDocument;
      (doc.exitFullscreen || doc.webkitCancelFullScreen)?.call(doc);
      this.deviceFullscreenEnabled.set(false);
    } else {
      const el = document.documentElement as FullscreenElement;
      (el.requestFullscreen || el.webkitRequestFullScreen)?.call(el);
      this.deviceFullscreenEnabled.set(true);
    }
  }
}
