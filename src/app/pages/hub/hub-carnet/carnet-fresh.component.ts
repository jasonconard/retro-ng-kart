import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from "@angular/core";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * « 2 nouveaux »: the notebook's pages found and not opened yet (the pause's line).
 * In a narrow menu (phones in portrait: .items is the container) the count alone, the
 * word kept for the screen readers.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-fresh",
  imports: [TranslatePipe],
  template: `{{ count()
    }}<span>
      {{
        (count() > 1 ? "island.carnet.freshMany" : "island.carnet.freshOne") | t
      }}</span
    >`,
  styles: `
    :host {
      flex: none;
      padding: 3px 6px;
      border-radius: 4px;
      background: #ffc83d;
      color: #0a0a12;
      font-family: "Press Start 2P", monospace;
      font-size: 7px;
      text-transform: uppercase;
      white-space: nowrap;
    }
    @container (max-width: 360px) {
      span {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
    }
  `,
})
export class CarnetFreshComponent {
  readonly count = input(0);
}

/** « 12/53 lieux · 6/31 animaux » (phones, narrow screens: « 12/53 · 6/31 ») */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-carnet-tally",
  template: `{{ book.placesFound() }}/{{ book.placesTotal
    }}<span> lieux</span> · {{ book.speciesFound() }}/{{ book.speciesTotal
    }}<span> animaux</span>`,
  styles: `
    :host {
      flex: none;
    }
    @media (max-height: 520px), (max-width: 480px) {
      span {
        display: none;
      }
    }
  `,
})
export class CarnetTallyComponent {
  readonly book = inject(CarnetService);
}
