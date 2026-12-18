import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import {
  Notice,
  NoticeService,
  ZoneCount,
} from "../../../engine/hub/notices/notice.service";
import { IconComponent } from "../../../menu/ui/icon.component";

/**
 * The notifications' pile (design « 2 · Pile »): at the left, under the place's name (a
 * computer) or the mini-map (a phone); the successes and the discoveries, two cards at
 * most, the newest above, the next one waiting in a grey card. A discovery tells its
 * zone's progress: its places and its animals, each its counter and its bar (« 5 ·
 * Progression »), golden once all is found. The challenge's panel keeps the top centre.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-notice-pile",
  imports: [IconComponent],
  templateUrl: "./notice-pile.component.html",
  styleUrls: ["./notice-pile.component.scss"],
  host: { "[class.paused]": "notices.paused()" },
})
export class NoticePileComponent {
  readonly notices = inject(NoticeService);

  /** The card's look: success, place, animal, a complete zone */
  look(notice: Notice): string {
    if (notice.kind === "success" || notice.kind === "boss") {
      return notice.kind;
    }
    if (notice.zone?.complete && notice.eyebrow === "Zone complète !") {
      return "complete";
    }
    return notice.kind;
  }

  icon(notice: Notice): string {
    switch (this.look(notice)) {
      case "success":
        return "trophy";
      case "boss":
        return "skull";
      case "complete":
        return "crown";
      case "place":
        return "map-pin";
      default:
        return "paw-print";
    }
  }

  /** A bar's share (%) */
  share(count: ZoneCount, less = 0): number {
    return count.total > 0
      ? (Math.max(0, count.found - less) / count.total) * 100
      : 0;
  }

  /** The time bar's delay (ms, negative: the time already gone) */
  gone(notice: Notice): number {
    return notice.left - notice.time;
  }
}
