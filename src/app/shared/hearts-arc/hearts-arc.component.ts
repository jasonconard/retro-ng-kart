import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from "@angular/core";
import {
  HEART_BURST_TIME,
  HeartState,
  heartArc,
  heartStates,
} from "./hearts-arc";

/**
 * The player's hearts in an arc over the kart (the Pencil mock-up « 12 · Boss Wukong »,
 * « 7 · Cœurs en arc au-dessus du kart »): `hp` full of `max`, a lost one bursting a
 * moment, the last one beating. Its host is the arc's anchor, hidden until the game
 * places it each frame (hearts-arc.ts HeartsArcPlacer: transform and visibility only).
 * In the boss's HUD and in the arena's HUD (the Bataille).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hearts-arc",
  templateUrl: "./hearts-arc.component.html",
  styleUrls: ["./hearts-arc.component.scss"],
  host: {
    class: "hearts-slot",
    role: "img",
    "[attr.aria-label]": "'Tes cœurs : ' + hp() + ' sur ' + max()",
  },
})
export class HeartsArcComponent {
  /** The hearts left, of the arc's */
  readonly hp = input.required<number>();
  readonly max = input.required<number>();

  /** The health before the last hit, while its lost hearts burst (null: none) */
  readonly lostFrom = signal<number | null>(null);
  /** The arc's places (by its count) */
  private readonly arc = computed(() => heartArc(this.max()));
  /** The hearts in their arc, left to right (their state, their place) */
  readonly hearts = computed(() => {
    const hp = this.hp();
    const arc = this.arc();
    const states: HeartState[] = heartStates(
      hp,
      this.max(),
      this.lostFrom() ?? hp
    );
    return states.map((state, i) => ({ state, ...arc[i] }));
  });

  constructor() {
    // A hit: the hearts it took burst a moment
    let hpBefore: number | null = null;
    let burstTimer: ReturnType<typeof setTimeout> | null = null;
    effect(() => {
      const hp = this.hp();
      untracked(() => {
        const before = hpBefore;
        hpBefore = hp;
        if (before === null || hp >= before) {
          if (before !== null && hp > before) {
            this.lostFrom.set(null);
          }
          return;
        }
        this.lostFrom.set(Math.max(before, this.lostFrom() ?? before));
        if (burstTimer) {
          clearTimeout(burstTimer);
        }
        burstTimer = setTimeout(
          () => this.lostFrom.set(null),
          HEART_BURST_TIME
        );
      });
    });
    inject(DestroyRef).onDestroy(() => {
      if (burstTimer) {
        clearTimeout(burstTimer);
      }
    });
  }
}
