import { TestBed } from "@angular/core/testing";
import { ControlsService } from "./controls.service";
import { ControlsKey, ControlsType } from "../enums/controls";
import { MoveAction } from "../models/racer";
import { AudioService } from "./audio.service";

const SILENT = {} as AudioService;

describe("controls: SAUT slid onto FREIN", () => {
  let controls: ControlsService;
  let brake: HTMLButtonElement;

  /** A move of SAUT's finger over `under` (what the screen has there) */
  function slide(under: Element | null) {
    // (the test's DOM has no layout: what is under the finger given)
    const doc = document as unknown as Record<string, unknown>;
    doc["elementFromPoint"] = () => under;
    controls.jumpSlid({
      preventDefault: () => undefined,
      targetTouches: [{ clientX: 10, clientY: 10 }],
    } as unknown as TouchEvent);
    delete doc["elementFromPoint"];
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    controls = TestBed.inject(ControlsService);
    brake = document.createElement("button");
    brake.className = "touch-btn brake";
    brake.append(document.createElement("span"));
    document.body.append(brake);
  });

  afterEach(() => {
    brake.remove();
    TestBed.resetTestingModule();
  });

  it("brakes too while the jump's finger is on FREIN, a drift braking", () => {
    controls.touchButton(ControlsKey.jump, true);
    slide(brake.firstElementChild);
    expect(controls.isDown(ControlsKey.jump)).toBe(true);
    expect(controls.isDown(ControlsKey.arrow_down)).toBe(true);
    expect(controls.brakeSlid()).toBe(true);
    // (off FREIN again: the jump held alone)
    slide(document.body);
    expect(controls.isDown(ControlsKey.arrow_down)).toBe(false);
    expect(controls.isDown(ControlsKey.jump)).toBe(true);
  });

  it("lets the brake go when the jump's finger lifts on FREIN", () => {
    controls.touchButton(ControlsKey.jump, true);
    slide(brake);
    controls.touchButton(ControlsKey.jump, false);
    expect(controls.isDown(ControlsKey.jump)).toBe(false);
    expect(controls.isDown(ControlsKey.arrow_down)).toBe(false);
    expect(controls.brakeSlid()).toBe(false);
  });

  it("keeps FREIN held by its own finger when the jump's leaves it", () => {
    controls.touchButton(ControlsKey.arrow_down, true);
    controls.touchButton(ControlsKey.jump, true);
    slide(brake);
    slide(null);
    expect(controls.isDown(ControlsKey.arrow_down)).toBe(true);
    // (its own finger lifted while the jump's is on it: still braking)
    slide(brake);
    controls.touchButton(ControlsKey.arrow_down, false);
    expect(controls.isDown(ControlsKey.arrow_down)).toBe(true);
    controls.touchButton(ControlsKey.jump, false);
    expect(controls.isDown(ControlsKey.arrow_down)).toBe(false);
  });

  it("keeps accelerating while braking in a drift: both pedals, as on a pad", () => {
    controls.setMode(ControlsType.keyboard);
    // (the stick held: the kart goes on its own)
    (
      controls as unknown as { directionTouches: object | null }
    ).directionTouches = { id: 1, x: 0, y: 0 };
    controls.touchButton(ControlsKey.arrow_down, true);
    // (no drift: FREIN stops it)
    expect(controls.getAction()[MoveAction.brake_turn]).toBeUndefined();
    controls.touchButton(ControlsKey.jump, true);
    expect(controls.getAction()[MoveAction.brake_turn]).toBe(true);
  });
});
