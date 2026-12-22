import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  viewChild,
} from "@angular/core";
import { HubService } from "../../../engine/hub/hub.service";
import { I18nService } from "../../../shared/i18n/i18n.service";

/**
 * A talking character's speech bubble (engine/hub/hub-talk.ts): its name in gold, its
 * line, its tip down to its head. The hub moves it over the head each frame (its
 * transform: HubService.aimTalk) and says when it shows (`on`: faded in, else faded
 * out). Never the focus, nothing to press; read out when it appears.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-talk",
  template: `
    <div
      #slot
      class="slot"
      aria-live="polite">
      @if (hub.talk(); as talk) {
        <div
          class="bubble"
          [class.on]="talk.on"
          [attr.aria-hidden]="!talk.on">
          <b class="name">{{
            english() ? (talk.npc.nameEn ?? talk.npc.name) : talk.npc.name
          }}</b>
          <p class="line">{{ english() ? talk.lineEn : talk.line }}</p>
          <svg
            class="tip"
            viewBox="0 0 16 12"
            aria-hidden="true">
            <path d="M0.75 0 8 11 15.25 0" />
          </svg>
        </div>
      }
    </div>
  `,
  styleUrls: ["./hub-talk.component.scss"],
})
export class HubTalkComponent {
  readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  readonly english = computed(() => this.i18n.language() === "en");
  private readonly slot = viewChild<ElementRef<HTMLElement>>("slot");

  constructor() {
    // (the hub moves the bubble itself)
    effect((onCleanup) => {
      const slot = this.slot()?.nativeElement ?? null;
      this.hub.talkSlot = slot;
      onCleanup(() => {
        if (this.hub.talkSlot === slot) {
          this.hub.talkSlot = null;
        }
      });
    });
  }
}
