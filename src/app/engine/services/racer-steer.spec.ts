import { TestBed } from "@angular/core/testing";
import { Driver } from "../models/driver";
import {
  type DriveActions,
  MoveAction,
  Racer,
  RacerStatus,
  RotateDirection,
} from "../models/racer";
import { AudioService } from "./audio.service";
import { RacerService } from "./racer.service";

describe("RacerService : le virage au stick", () => {
  let service: RacerService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: {} }],
    });
    service = TestBed.inject(RacerService);
  });

  /** De combien il tourne en un pas (°, positif : à gauche) */
  function turn(actions: DriveActions, drift?: RotateDirection) {
    const racer = new Racer({
      driver: {
        stats: { speed: 3, acceleration: 3, handling: 3, traction: 3 },
      } as unknown as Driver,
      rotation: 180,
      difficulty: 1,
    });
    racer.speed = 2;
    if (drift !== undefined) {
      racer.status = RacerStatus.drifting;
      racer.driftDirection = drift;
    }
    service.steer(racer, actions);
    return { by: racer.rotation - 180, way: racer.rotateDirection };
  }
  const { turn_left, turn_right, no_turn } = MoveAction;

  it("à fond, il tourne comme au clavier, en dérapage aussi", () => {
    const { left, right } = RotateDirection;
    for (const drift of [undefined, left, right]) {
      expect(turn({ steer: -1 }, drift)).toEqual(
        turn({ [turn_left]: true }, drift)
      );
      expect(turn({ steer: 1 }, drift)).toEqual(
        turn({ [turn_right]: true }, drift)
      );
    }
  });

  it("à moitié poussé, il tourne moitié moins", () => {
    const full = turn({ [turn_right]: true }).by;
    expect(full).not.toBe(0);
    expect(turn({ steer: 0.5 }).by).toBeCloseTo(full / 2);
    expect(turn({ steer: -0.25 }).by).toBeCloseTo(-full / 4);
  });

  it("en dérapage, il passe sans à-coup du virage serré au virage large", () => {
    const { left } = RotateDirection;
    const straight = turn({ [no_turn]: true }, left).by;
    expect(turn({ steer: 0.001 }, left).by).toBeCloseTo(straight, 2);
    expect(turn({ steer: -0.001 }, left).by).toBeCloseTo(straight, 2);
  });

  it("à peine poussé, il ne lance pas de dérapage", () => {
    expect(turn({ steer: 0.05 }).way).toBe(RotateDirection.front);
    expect(turn({ steer: 0.5 }).way).toBe(RotateDirection.right);
  });
});
