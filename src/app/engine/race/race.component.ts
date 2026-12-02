import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgClass } from "@angular/common";
import { DriverService } from "../services/driver.service";
import { CircuitService } from "../services/circuit.service";
import { GameService } from "../services/game.service";
import { ControlsService } from "../services/controls.service";
import { RaceService } from "../services/race.service";
import { Rules } from "../models/rules";
import { POWERS, POWER_IDS } from "../models/power";
import { ControlsKey } from "../enums/controls";
import { StickComponent } from "../stick/stick.component";
import { TimePipe } from "../../shared/pipes/time.pipe";
import { LapTimePipe } from "../../shared/pipes/lap-time.pipe";

/**
 * The race screen: the Three.js canvas and the HUD. The HUD reads the game's signals,
 * so Angular only refreshes it when the lap, the time or the received items change.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "kart-race",
  templateUrl: "./race.component.html",
  styleUrls: ["./race.component.scss"],
  imports: [StickComponent, NgClass, TimePipe, LapTimePipe],
})
export class RaceComponent implements OnInit, OnDestroy {
  private driverService = inject(DriverService);
  private circuitService = inject(CircuitService);
  private gameService = inject(GameService);
  private raceService = inject(RaceService);
  private controlsService = inject(ControlsService);

  private readonly screenRef =
    viewChild.required<ElementRef<HTMLElement>>("screen");

  readonly exitRace = output<void>();

  readonly rules = input.required<Rules>();

  public readonly race = this.raceService.race;
  public readonly isLoading = this.raceService.loading;
  public readonly time = this.gameService.time;
  public readonly position = this.gameService.position;
  public readonly standings = this.gameService.standings;
  public readonly countdown = this.gameService.countdown;
  public readonly lap = this.gameService.lap;
  public readonly lapTimes = this.gameService.lapTimes;
  /** Slipstream gauge (0..1), and its boost (keyed: the text pops at each one) */
  public readonly slipstream = this.gameService.slipstream;
  public readonly slipstreamBoost = this.gameService.slipstreamBoost;
  /** The object held (item boxes), drawn like a slot machine; the blurred view */
  public readonly power = computed(() => {
    const id = this.gameService.playerPower();
    return id ? POWERS[id] : null;
  });
  public readonly powerUses = this.gameService.playerPowerUses;
  public readonly powerRolling = this.gameService.playerPowerRolling;
  public readonly poisoned = this.gameService.poisoned;
  public readonly blackout = this.gameService.blackout;
  public readonly powerIcons = POWER_IDS.map((id) => POWERS[id].icon);
  /** Item boxes in this race */
  public readonly hasItems = computed(() => !!this.race()?.rules.items);
  public readonly bestLapTime = computed(() => {
    const times = this.lapTimes();
    return times.length > 0 ? Math.min(...times) : null;
  });
  public readonly receivedItems = this.gameService.receivedItems;
  public readonly jumpButtonPushed = this.controlsService.jumpPushed;

  public readonly circuitBackground = signal("");

  public readonly isTouchScreen = this.controlsService.isTouchDevice;
  readonly keys = ControlsKey;

  ngOnDestroy(): void {
    this.controlsService.setRacing(false);
    this.raceService.clearRace();
  }

  /** A touch button pressed or released (the touch keeps its own events) */
  touch(event: Event, key: ControlsKey, pressed: boolean) {
    event.preventDefault();
    this.controlsService.touchButton(key, pressed);
  }

  ngOnInit(): void {
    this.controlsService.setRacing(true);
    const driver = this.driverService.currentDriver;
    const circuit = this.circuitService.currentCircuit;

    if (!driver || !circuit) {
      this.exitRace.emit();
      return;
    }

    this.circuitBackground.set(circuit.bgColor);

    this.raceService.initRace(this.screenRef().nativeElement, this.rules());
  }
}
