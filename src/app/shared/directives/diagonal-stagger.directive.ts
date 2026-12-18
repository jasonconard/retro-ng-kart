import {
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
} from "@angular/core";

/** Each diagonal's wait after the one before (ms), and the longest wait (8 steps) */
const STEP = 35;
const LONGEST = 8 * STEP;

/**
 * A grid's tiles shown one diagonal after the other: the first at the top left, then
 * the ones beside and below it, down to the last at the bottom right. Played again
 * each time its list changes (`appDiagonalStagger`: the list). The rows and the
 * columns are read from where the tiles are (any grid, any width).
 */
@Directive({
  selector: "[appDiagonalStagger]",
})
export class DiagonalStaggerDirective {
  /** The list shown: a new one plays the stagger again */
  readonly appDiagonalStagger = input<unknown>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    effect(() => {
      this.appDiagonalStagger();
      afterNextRender(() => this.play(), { injector: this.injector });
    });
  }

  private play() {
    // (still: reduced motion, or « Animations du menu » off)
    if (
      (typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches) ||
      document.documentElement.classList.contains("no-menu-motion")
    ) {
      return;
    }
    const tiles = [...this.host.nativeElement.children].filter(
      (child): child is HTMLElement => child instanceof HTMLElement
    );
    if (tiles.length === 0 || typeof tiles[0].animate !== "function") {
      return;
    }
    // (their row and column: the distinct tops and lefts, in order)
    const tops = [...new Set(tiles.map((tile) => tile.offsetTop))].sort(
      (a, b) => a - b
    );
    const lefts = [...new Set(tiles.map((tile) => tile.offsetLeft))].sort(
      (a, b) => a - b
    );
    for (const tile of tiles) {
      const diagonal =
        tops.indexOf(tile.offsetTop) + lefts.indexOf(tile.offsetLeft);
      tile.animate(
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 220,
          delay: Math.min(LONGEST, diagonal * STEP),
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
          fill: "backwards",
        }
      );
    }
  }
}
