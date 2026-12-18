import { Directive, input } from "@angular/core";

/** How many items of a list arrive one after the other (the rest together, last) */
export const STAGGER_MAX = 8;

/** An item's place in its list's cascade: its index, capped at STAGGER_MAX */
export function staggerIndex(index: number): number {
  return Math.max(0, Math.min(Math.floor(index) || 0, STAGGER_MAX));
}

/**
 * A list's item arriving in cascade (styles/_motion.scss): `[appStagger]="$index"`
 * rises in fading in, each item ~35 ms after the one before; `staggerKind="pop"` pops
 * it instead (medals, swatches). Plays when the item enters the page (a filter, a
 * page, a section changed: the new items cascade); still under reduced motion or with
 * « Animations du menu » off.
 */
@Directive({
  selector: "[appStagger]",
  host: {
    "[class.mm-rise]": "staggerKind() === 'rise'",
    "[class.mm-pop]": "staggerKind() === 'pop'",
    "[style.--i]": "index()",
  },
})
export class StaggerDirective {
  readonly index = input(0, { alias: "appStagger", transform: staggerIndex });
  readonly staggerKind = input<"rise" | "pop">("rise");
}
