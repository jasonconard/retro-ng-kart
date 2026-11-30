import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  input,
  signal,
} from "@angular/core";
import { Driver } from "../../../engine/models/driver";

const FRAMES = ["-128px 0", "-64px 0", "-128px 0", "-192px 0"];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-driver-cell",
  templateUrl: "./driver-cell.component.html",
  styleUrls: ["./driver-cell.component.scss"],
})
export class DriverCellComponent implements OnInit, OnDestroy {
  readonly driver = input.required<Driver>();
  readonly selected = input(false);

  private intervalId = -1;
  private readonly frame = signal(0);

  readonly backgroundImage = computed(
    () => `url("${this.driver().mainBackground}")`
  );
  readonly spriteImage = computed(() => `url("${this.driver().sprite.url}")`);
  readonly spritePosition = computed(
    () => FRAMES[this.selected() ? this.frame() : 0]
  );

  ngOnInit(): void {
    this.intervalId = window.setInterval(() => {
      // Only the selected driver is animated
      if (this.selected()) {
        this.frame.update((frame) => (frame + 1) % FRAMES.length);
      }
    }, 200);
  }

  ngOnDestroy(): void {
    window.clearInterval(this.intervalId);
  }
}
