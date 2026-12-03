import { Injectable, inject, signal } from "@angular/core";
import { ControlsType } from "../enums/controls";
import { AiState, Racer, RacerStatus, RotateDirection } from "../models/racer";
import { CAMERA_HEIGHT } from "../kart.constants";
import { DriverService } from "./driver.service";
import { CircuitService } from "./circuit.service";
import { ControlsService } from "./controls.service";
import { GameService } from "./game.service";
import { Race } from "../models/race";
import { Rules } from "../models/rules";
import { Driver } from "../models/driver";
import { Circuit } from "../models/circuit";
import { Point } from "../models/point";

/** Starting grid: two columns, the second one a bit behind (map pixels) */
const GRID_ROW_SPACING = 20;
const GRID_COLUMN_OFFSET = 10;
const GRID_HALF_WIDTH = 22;
/** Tints of the karts whose driver is already used (more opponents than drivers) */
const DUPLICATE_TINTS = [0xff_b0_b0, 0xb0_c8_ff, 0xc0_ff_b0, 0xff_e8_a0];

/** A shuffled copy (Fisher-Yates) */
function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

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
      : this.pickOpponents(playerDriver, rules.opponents);
    // The player starts last, the AIs in front of them; in an arena, all round it
    const grid = this.getGrid(start, drivers.length + 1);
    const spawns = rules.battle ? circuit.spawns : undefined;
    const spawnOf = (i: number) => (spawns ? spawns[i % spawns.length] : null);

    const usedDrivers = new Map<string, number>([[playerDriver.id, 1]]);
    const opponents = drivers.map((driver, i) => {
      const uses = (usedDrivers.get(driver.id) ?? 0) + 1;
      usedDrivers.set(driver.id, uses);
      const spawn = spawnOf(i + 1);
      return this.createRacer(
        circuit,
        rules,
        driver,
        spawn ?? grid[i],
        spawn?.direction ?? start.direction,
        {
          name: uses > 1 ? `${driver.name} ${uses}` : driver.name,
          tint:
            uses > 1
              ? DUPLICATE_TINTS[(uses - 2) % DUPLICATE_TINTS.length]
              : null,
          ai: this.createAi(i, drivers.length, rules.aiSkill),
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

  /**
   * The other drivers in a random order, then again (shuffled) if there are not
   * enough of them
   */
  private pickOpponents(player: Driver, count: number): Driver[] {
    const all = this.driverService.drivers();
    const others = all.filter((driver) => driver.id !== player.id);
    const pool = [...shuffle(others), ...shuffle(all)];
    return Array.from({ length: count }, (_, i) => pool[i % pool.length]);
  }

  /** The AIs at the front are the best ones, they spread on the road */
  private createAi(index: number, count: number, skill?: number): AiState {
    return {
      lineIndex: 0,
      offset: ((index % 3) - 1) * 10,
      skill: skill ?? 1 - (0.12 * index) / Math.max(1, count - 1),
      stuckTicks: 0,
      recoverTicks: 0,
    };
  }

  /**
   * Starting positions behind the start position (the front of the grid), in two
   * columns. The finish line is the circuit's last checkpoint, just ahead (a
   * challenge's zone has its own start).
   */
  private getGrid(
    start: Point & { direction: number },
    count: number
  ): Point[] {
    const angle = (start.direction * Math.PI) / 180;
    // The karts head to (sin(rotation), cos(rotation))
    const forward = { x: Math.sin(angle), y: Math.cos(angle) };
    const side = { x: -forward.y, y: forward.x };

    if (count === 1) {
      return [start];
    }
    return Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / 2);
      const column = i % 2;
      const back = row * GRID_ROW_SPACING + column * GRID_COLUMN_OFFSET;
      const lateral = column === 0 ? -GRID_HALF_WIDTH : GRID_HALF_WIDTH;
      return {
        x: start.x - forward.x * back + side.x * lateral,
        y: start.y - forward.y * back + side.y * lateral,
      };
    });
  }

  private createRacer(
    circuit: Circuit,
    rules: Rules,
    driver: Driver,
    position: Point,
    direction: number,
    options: Partial<Racer>
  ): Racer {
    const checkpoints = circuit.checkpoints;
    return new Racer({
      ...options,
      driver,
      rotation: direction,
      x: position.x,
      y: position.y,
      z: CAMERA_HEIGHT,

      angle: 0,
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

      // The karts start before the finish line (the last checkpoint): crossing it
      // starts the first lap
      nbCheckpoint: -1,
      checkpoint: checkpoints.at(-1),

      turn: 0,
      totalTime: 0,

      receivedItems: [],
      totalItems: [],

      difficulty: rules.difficulty,
    });
  }
}
