import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { Racer } from "../../engine/models/racer";
import {
  dialArc,
  dialScale,
  dialTicks,
  needleAngle,
  speedReading,
} from "./speedometer";

/** The needle catches up with the speed in about this long (ms) */
const NEEDLE_LAG = 90;
/** The number is written this often at most (ms) */
const VALUE_EVERY = 100;

/**
 * The speedometer (design: « Compteur de vitesse » in design/retro-ng-kart.pen): a
 * round neon dial, its needle, the speed in km/h, the cylinder class, a red zone near
 * the top speed; gold with « TURBO » during a boost, the needle shaking when pinned.
 * It reads the kart itself on each frame (requestAnimationFrame) and writes the
 * needle, the arc and the number straight into the SVG: no change detection at 60 Hz,
 * Angular only redraws the graduations when the top speed or the class changes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-speedometer",
  templateUrl: "./speedometer.component.html",
  styleUrls: ["./speedometer.component.scss"],
  host: {
    role: "img",
    "[attr.aria-label]": "'Compteur de vitesse, ' + scale().cc",
    "[class.neon]": "neon()",
  },
})
export class SpeedometerComponent implements OnDestroy {
  /** The kart to follow (null: none yet, the needle at rest) */
  readonly kart = input.required<() => Racer | null>();
  /** Roam Riders' gauge (the island): an arc, the speed big, no dial nor needle */
  readonly neon = input(false);

  /** The top speed and the class shown: the dial's graduations follow them */
  private readonly top = signal({ topKmh: 100, cc: "" });
  readonly scale = computed(() => {
    const { topKmh, cc } = this.top();
    const { max, redFrom } = dialScale(topKmh);
    const ticks = dialTicks(redFrom);
    return {
      max,
      cc,
      ticks: ticks.white,
      redTicks: ticks.red,
      redZone: dialArc(55.5, redFrom, 1),
    };
  });
  /** The whole sweep, drawn in part (its dashes) up to the speed */
  readonly sweep = dialArc(59, 0, 1);

  private readonly host = viewChild.required<ElementRef<HTMLElement>>("dial");
  private readonly needle =
    viewChild.required<ElementRef<SVGGElement>>("needle");
  private readonly arc = viewChild.required<ElementRef<SVGPathElement>>("arc");
  private readonly value =
    viewChild.required<ElementRef<SVGTextElement>>("value");
  private readonly unit =
    viewChild.required<ElementRef<SVGTextElement>>("unit");

  private frame = 0;
  private last = 0;
  private shown = 0;
  private writtenAt = 0;
  private written = "";
  private boost = false;
  private readonly still =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor() {
    afterNextRender(() => {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    this.update(now);
  };

  /** One frame: the needle eased towards the kart's speed (public for the tests) */
  update(now: number) {
    const racer = this.kart()();
    const reading = racer ? speedReading(racer) : null;
    if (reading) {
      const top = this.top();
      if (top.topKmh !== reading.topKmh || top.cc !== reading.cc) {
        this.top.set({ topKmh: reading.topKmh, cc: reading.cc });
      }
    }
    const target = reading?.kmh ?? 0;
    const dt = Math.max(0, now - this.last);
    this.last = now;
    this.shown += (target - this.shown) * Math.min(1, dt / NEEDLE_LAG);
    if (Math.abs(target - this.shown) < 0.5) {
      this.shown = target;
    }
    const { max } = this.scale();
    let angle = needleAngle(this.shown, max);
    // (pinned past the max: it shakes)
    if (this.shown > max && !this.still) {
      angle += Math.sin(now / 28) * 1.5;
    }
    this.needle().nativeElement.style.transform = `rotate(${angle.toFixed(2)}deg)`;
    const share = Math.min(1, this.shown / max) * 100;
    this.arc().nativeElement.setAttribute(
      "stroke-dasharray",
      `${share.toFixed(2)} 100`
    );
    const boost = !!reading?.boost;
    if (boost !== this.boost) {
      this.boost = boost;
      this.host().nativeElement.classList.toggle("boost", boost);
      this.unit().nativeElement.textContent = boost ? "TURBO" : "KM/H";
    }
    if (now - this.writtenAt >= VALUE_EVERY) {
      this.writtenAt = now;
      const text = String(Math.round(this.shown));
      if (text !== this.written) {
        this.written = text;
        this.value().nativeElement.textContent = text;
      }
    }
  }
}
