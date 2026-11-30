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

/**
 * Without the views all around: cells of the sprite sheet (forward, left, forward,
 * right). Every sheet is shown 1280px wide (10 cells of 128px): the 640px ones are
 * scaled up 2x, pixelated.
 */
const FRAMES = ["-256px 0", "-128px 0", "-256px 0", "-384px 0"];
const CELL = 128;
/** The views all around: from row 4, 8 per row, the first one from the front */
const TURNTABLE_ROW = 4;
const TURNTABLE_PER_ROW = 8;
/** Time of a whole turn (ms) */
const TURN_DURATION = 4000;
/** Without the views all around: time of a frame (ms) */
const FRAME_DURATION = 200;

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
  /**
   * With the views all around: from the front, turning on itself when selected.
   * Otherwise: from the back, looking left and right when selected.
   */
  readonly spritePosition = computed(() => {
    const views = this.driver().turntable;
    const frame = this.selected() ? this.frame() : 0;
    if (!views) {
      return FRAMES[frame % FRAMES.length];
    }
    const view = frame % views;
    const column = view % TURNTABLE_PER_ROW;
    const row = TURNTABLE_ROW + Math.floor(view / TURNTABLE_PER_ROW);
    return `${-column * CELL}px ${-row * CELL}px`;
  });

  ngOnInit(): void {
    const views = this.driver().turntable;
    const duration = views ? TURN_DURATION / views : FRAME_DURATION;
    this.intervalId = window.setInterval(() => {
      // Only the selected driver is animated
      if (this.selected()) {
        this.frame.update((frame) => frame + 1);
      } else if (this.frame() !== 0) {
        this.frame.set(0);
      }
    }, duration);
  }

  ngOnDestroy(): void {
    window.clearInterval(this.intervalId);
  }
}
