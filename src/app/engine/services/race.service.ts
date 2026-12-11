import { Injectable, inject, signal } from "@angular/core";
import { ControlsType } from "../enums/controls";
import { Racer } from "../models/racer";
import { DriverService } from "./driver.service";
import { CircuitService } from "./circuit.service";
import { ControlsService } from "./controls.service";
import { GameService } from "./game.service";
import { Race } from "../models/race";
import { Rules } from "../models/rules";
import { Driver } from "../models/driver";
import { Circuit } from "../models/circuit";
import { Point } from "../models/point";
import {
  createAi,
  gridPlaces,
  gridRacer,
  opponentLooks,
  pickOpponents,
} from "../race/starting-grid";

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

    const circuit = this.circuitService.currentCircuit;
    const playerDriver = this.driverService.currentDriver;
    // (a challenge may change the weather)
    this.circuitService.weatherOverride = rules.weather;
    // (a challenge's zone: its paths closed, its own start)
    const zone = rules.challenge?.zone;
    this.circuitService.closures = zone?.closures ?? [];
    const start = zone?.start ?? {
      ...circuit.startPosition,
      direction: circuit.direction,
    };
    const drivers = rules.opponentIds
      ? rules.opponentIds.map((id) =>
          this.driverService.drivers().find((driver) => driver.id === id)
        )
      : pickOpponents(
          this.driverService.drivers(),
          playerDriver,
          rules.opponents
        );
    // The player starts last, the AIs in front of them; in an arena, all round it
    const grid = gridPlaces(start, drivers.length + 1);
    const spawns = rules.battle ? circuit.spawns : undefined;
    const spawnOf = (i: number) => (spawns ? spawns[i % spawns.length] : null);

    const looks = opponentLooks(playerDriver, drivers);
    const opponents = drivers.map((driver, i) => {
      const spawn = spawnOf(i + 1);
      return this.createRacer(
        circuit,
        rules,
        driver,
        spawn ?? grid[i],
        spawn?.direction ?? start.direction,
        {
          ...looks[i],
          ai: createAi(i, drivers.length, rules.aiSkill),
        }
      );
    });
    const playerSpawn = spawnOf(0);
    const player = this.createRacer(
      circuit,
      rules,
      playerDriver,
      playerSpawn ?? grid.at(-1),
      playerSpawn?.direction ?? start.direction,
      {}
    );

    this.currentRace = {
      player,
      racers: [player, ...opponents],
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

  private createRacer(
    circuit: Circuit,
    rules: Rules,
    driver: Driver,
    position: Point,
    direction: number,
    options: Partial<Racer>
  ): Racer {
    return gridRacer(
      circuit.checkpoints,
      rules.difficulty,
      driver,
      position,
      direction,
      options
    );
  }
}
