import { Injectable, inject, signal } from "@angular/core";
import { ControlsType } from "../enums/controls";
import { Racer, RacerStatus, RotateDirection } from "../models/racer";
import { CAMERA_HEIGHT } from "../kart.constants";
import { DriverService } from "./driver.service";
import { CircuitService } from "./circuit.service";
import { ControlsService } from "./controls.service";
import { MathUtils } from "three";
import { GameService } from "./game.service";
const degToRad = MathUtils.degToRad;
import { Race } from "../models/race";
import { Rules } from "../models/rules";

@Injectable({
  providedIn: "root",
})
export class RaceService {
  private gameService = inject(GameService);
  private driverService = inject(DriverService);
  private circuitService = inject(CircuitService);
  private controlsService = inject(ControlsService);

  public readonly loading = signal(true);
  public readonly race = signal<Race | null>(null);

  private currentRace: Race;
  public rules: Rules;

  private screenElem: HTMLElement = null;

  initRace(screenElem: HTMLElement, rules: Rules) {
    this.rules = rules;

    this.screenElem = screenElem;

    this.clearRace();

    this.loading.set(true);

    this.controlsService.setMode(
      window["cordova"] ? ControlsType.touchscreen : ControlsType.keyboard
    );

    //this.stereoEnabled = false;
    //this.accelerometer = null;

    const circuit = this.circuitService.currentCircuit;
    const player = new Racer({
      driver: this.driverService.currentDriver,
      rotation: circuit.direction,
      x: circuit.startPosition.x,
      y: circuit.startPosition.y,
      z: CAMERA_HEIGHT,

      angle: degToRad(0),
      driftDirection: RotateDirection.front,

      accelerationLevel: 0,
      speed: 0,
      ground: 1,
      groundBeforeJump: 1,
      zBeforeJump: 0,

      status: RacerStatus.normal,
      driftingTime: -1,

      canJump: true,
      rotateDirection: RotateDirection.front,

      bonus: 1,
      bonusTimeout: null,

      design: null,

      points: 0,

      nbCheckpoint: 0,
      checkpoint: circuit.checkpoints[0],

      turn: 0,
      totalTime: 0,

      receivedItems: [],
      totalItems: [],

      difficulty: rules.difficulty,
    });

    this.currentRace = {
      player,
      circuit,
      rules: this.rules,
      result: null,
      fps: 0,
      time: 0,
    };

    this.race.set(this.currentRace);

    setTimeout(() => {
      const sub = this.gameService
        .initScene(screenElem, this.currentRace)
        .subscribe(() => {
          this.loading.set(false);
          sub.unsubscribe();
        });
    });
  }

  public clearRace() {
    this.gameService.clearRace();
  }

  retry() {
    this.initRace(this.screenElem, this.rules);
  }
}
