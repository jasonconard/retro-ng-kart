import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  viewChildren,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { MODES } from "../../menu/catalog";
import { RainComponent } from "../../menu/ui/rain.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { DriverCellComponent } from "../driver-choice/driver-cell/driver-cell.component";
import { IconComponent } from "../../menu/ui/icon.component";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-title",
  templateUrl: "./title.component.html",
  styleUrls: ["./title.component.scss"],
  imports: [RouterLink, DriverCellComponent, RainComponent, IconComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class TitleComponent {
  readonly modes = MODES;
  /** The last driver chosen, on stage */
  readonly driver = inject(MenuStateService).driver;

  private readonly buttons =
    viewChildren<ElementRef<HTMLAnchorElement>>("menuButton");

  constructor() {
    // The race selected first
    afterNextRender(() => this.buttons()[0]?.nativeElement.focus());
  }

  /** Up / down arrows move between the modes (Enter follows the link) */
  onKeydown(event: KeyboardEvent) {
    const buttons = this.buttons().map((ref) => ref.nativeElement);
    const index = buttons.indexOf(document.activeElement as HTMLAnchorElement);
    let next = -1;
    if (event.key === "ArrowDown") {
      next = (index + 1) % buttons.length;
    } else if (event.key === "ArrowUp") {
      next = (index - 1 + buttons.length) % buttons.length;
    }
    if (next >= 0) {
      event.preventDefault();
      buttons[next].focus();
    }
  }
}
