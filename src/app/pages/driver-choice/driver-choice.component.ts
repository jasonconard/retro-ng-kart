import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { DriverService } from "../../engine/services/driver.service";
import { Driver } from "../../engine/models/driver";
import { GameMode } from "../../engine/models/rules";
import { DriverCellComponent } from "./driver-cell/driver-cell.component";
import { DriverStatsComponent } from "./driver-stats/driver-stats.component";

const MODE_ROUTES: Record<GameMode, string> = {
  [GameMode.race]: "/course",
  [GameMode.challenge]: "/defis",
  [GameMode.sandbox]: "/sandbox",
};

const CELL_WIDTH = 100;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-driver-choice",
  templateUrl: "./driver-choice.component.html",
  styleUrls: ["./driver-choice.component.scss"],
  imports: [RouterLink, DriverCellComponent, DriverStatsComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
    "(window:resize)": "updateItemsPerRow()",
  },
})
export class DriverChoiceComponent {
  private driverService = inject(DriverService);
  private router = inject(Router);

  /** Route parameter: the mode to play after the choice */
  readonly mode = input<GameMode>(GameMode.sandbox);

  private readonly driverList =
    viewChild.required<ElementRef<HTMLElement>>("driverList");

  readonly drivers = this.driverService.drivers;
  readonly selectedDriver = signal<Driver>(
    this.driverService.currentDriver ?? this.drivers()[0]
  );
  private readonly selectedIndex = computed(() =>
    this.drivers().indexOf(this.selectedDriver())
  );
  private readonly itemsPerRow = signal(1);

  constructor() {
    afterNextRender(() => this.updateItemsPerRow());
  }

  selectDriver(driver: Driver) {
    this.selectedDriver.set(driver);
  }

  confirm() {
    this.driverService.selectDriver(this.selectedDriver());
    this.router.navigate([MODE_ROUTES[this.mode()] ?? "/"]);
  }

  updateItemsPerRow() {
    const width = this.driverList().nativeElement.clientWidth;
    this.itemsPerRow.set(Math.max(1, Math.floor(width / CELL_WIDTH)));
  }

  /** Arrows: choose the driver, Enter: confirm, Escape: back to the menu */
  onKeydown(event: KeyboardEvent) {
    const perRow = this.itemsPerRow();
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -perRow,
      ArrowDown: perRow,
    };

    if (event.key in moves) {
      event.preventDefault();
      const driver = this.drivers()[this.selectedIndex() + moves[event.key]];
      if (driver) {
        this.selectDriver(driver);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.confirm();
    } else if (event.key === "Escape") {
      this.router.navigate(["/"]);
    }
  }
}
