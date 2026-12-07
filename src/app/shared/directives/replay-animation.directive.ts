import {
  Directive,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
} from "@angular/core";

/**
 * Replays the element's CSS animation each time the key changes, without recreating
 * the element (as a one-item @for keyed on the value did, Angular warning NG0956
 * about it): the countdown number pops again at each second, the slipstream burst
 * flashes at each boost.
 * The first value plays the animation as the element appears, as CSS does.
 */
@Directive({ selector: "[kartReplayAnimation]" })
export class ReplayAnimationDirective {
  /** Any value: a change replays the animations */
  public readonly kartReplayAnimation = input<unknown>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    let first = true;
    let last: unknown;
    afterRenderEffect(() => {
      const key = this.kartReplayAnimation();
      if (first || key === last) {
        first = false;
        last = key;
        return;
      }
      last = key;
      // (its animation taken off, the style read again, then given back: CSS plays
      // it from its start, even when it had finished and left getAnimations())
      const element = this.element.nativeElement;
      element.style.animationName = "none";
      void element.offsetWidth;
      element.style.animationName = "";
    });
  }
}
