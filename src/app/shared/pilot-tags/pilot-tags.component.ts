import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  viewChild,
} from "@angular/core";
import { TAG_SLOTS } from "./pilot-tags";

/**
 * The pilots' tags' layer (« 13 · Arènes », section 11): 7 tags made once, placed every
 * frame by the game (pilot-tags.ts PilotTags), over the view, catching no touch.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-pilot-tags",
  templateUrl: "./pilot-tags.component.html",
  styleUrls: ["./pilot-tags.component.scss"],
  host: { "aria-hidden": "true" },
})
export class PilotTagsComponent {
  readonly slots = Array.from({ length: TAG_SLOTS }, (_, i) => i);
  readonly layer = viewChild.required<ElementRef<HTMLElement>>("layer");
}
