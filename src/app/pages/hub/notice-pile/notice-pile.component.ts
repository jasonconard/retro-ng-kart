import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from "@angular/core";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import {
  Notice,
  NoticeService,
  ZoneCount,
} from "../../../engine/hub/notices/notice.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { noticeEn } from "./notice-en";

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
  imports: [IconComponent, TranslatePipe],
  templateUrl: "./notice-pile.component.html",
  styleUrls: ["./notice-pile.component.scss"],
  host: { "[class.paused]": "notices.paused()" },
})
export class NoticePileComponent {
  readonly notices = inject(NoticeService);
  private readonly carnet = inject(CarnetService);
  private readonly i18n = inject(I18nService);
  private readonly glass = viewChild<ElementRef<HTMLElement>>("glass");

  constructor() {
    // (the hub draws the discovery's mirror into the glass's box)
    effect((onCleanup) => {
      const glass = this.glass()?.nativeElement ?? null;
      this.carnet.mirrorSlot = glass;
      onCleanup(() => {
        if (this.carnet.mirrorSlot === glass) {
          this.carnet.mirrorSlot = null;
        }
      });
    });
  }

  /** The newest discovery's card, of an animal or a place: its live mirror on top */
  mirrored(notice: Notice): boolean {
    const toast = notice.toast;
    return (
      !!toast &&
      toast === this.carnet.toast() &&
      !!(toast.at || toast.place) &&
      this.carnet.mirror()
    );
  }

  /** The card's look: success, place, animal, a rare animal, a complete zone */
  look(notice: Notice): string {
    if (notice.tone === "rare") {
      return "rare";
    }
    if (notice.kind === "success" || notice.kind === "boss") {
      return notice.kind;
    }
    if (notice.zone?.complete && notice.eyebrow === "Zone complète !") {
      return "complete";
    }
    return notice.kind;
  }

  icon(notice: Notice): string {
    // (a discovery's photo taken again)
    if (notice.toast?.retake) {
      return "camera";
    }
    switch (this.look(notice)) {
      case "success":
        return "trophy";
      case "boss":
        return "skull";
      case "complete":
        return "crown";
      case "place":
        return "map-pin";
      case "hint":
        return "scroll-text";
      case "rare":
        return "sparkles";
      default:
        return "paw-print";
    }
  }

  /** A notice's text in the chosen language (written in French by its service) */
  say(text: string): string {
    return this.i18n.language() === "en" ? noticeEn(text) : text;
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
