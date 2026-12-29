import { TestBed } from "@angular/core/testing";
import {
  GamepadService,
  PAD,
  STICK_DEAD_ZONE,
  stickSteer,
  applyDeadZone,
  driveKeys,
  menuDirection,
  readPad,
} from "./gamepad.service";
import { ControlsService } from "./controls.service";
import { ControlsKey } from "../enums/controls";
import { MoveAction } from "../models/racer";
import { SettingsService } from "../../shared/services/settings.service";
import { AudioService } from "./audio.service";

/** A fake pad (the Gamepad API's shape): buttons pressed, axes, a rumble or none */
class FakePad {
  id = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";
  index = 0;
  connected = true;
  mapping: GamepadMappingType = "standard";
  timestamp = 0;
  axes: number[] = [0, 0, 0, 0];
  buttons: { pressed: boolean; touched: boolean; value: number }[] = Array.from(
    { length: 17 },
    () => ({
      pressed: false,
      touched: false,
      value: 0,
    })
  );
  vibrationActuator: { playEffect: ReturnType<typeof vi.fn> } | null = {
    playEffect: vi.fn(() => Promise.resolve("complete")),
  };

  press(button: number, pressed = true, value = pressed ? 1 : 0) {
    this.buttons[button] = { pressed, touched: pressed, value };
    return this;
  }
}

/** navigator.getGamepads replaced by one giving these pads */
function fakeGamepads(pads: (FakePad | null)[]) {
  Object.defineProperty(navigator, "getGamepads", {
    configurable: true,
    value: () => pads as unknown as Gamepad[],
  });
}

function connectPad(pad: FakePad) {
  window.dispatchEvent(
    Object.assign(new Event("gamepadconnected"), { gamepad: pad })
  );
}

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
};

describe("the pad's reading", () => {
  it("keeps the sticks at rest in their dead zone, rescaled past it", () => {
    expect(applyDeadZone(0.1, -0.1)).toEqual({ x: 0, y: 0 });
    expect(applyDeadZone(STICK_DEAD_ZONE, 0)).toEqual({ x: 0, y: 0 });
    expect(applyDeadZone(1, 0).x).toBeCloseTo(1);
    const half = applyDeadZone(-(STICK_DEAD_ZONE + 1) / 2, 0);
    expect(half.x).toBeCloseTo(-0.5);
    expect(applyDeadZone(NaN, 0)).toEqual({ x: 0, y: 0 });
  });

  it("steers as far as the stick is pushed, gently near its centre", () => {
    expect(stickSteer(0.1)).toBe(0);
    expect(stickSteer(NaN)).toBe(0);
    expect(stickSteer(1)).toBe(1);
    expect(stickSteer(-1)).toBe(-1);
    const turns = [0.2, 0.4, 0.6, 0.8].map((x) => stickSteer(x));
    expect([...turns].sort((p, q) => p - q)).toEqual(turns);
    expect(stickSteer(0.5)).toBeGreaterThan(0.15);
    expect(stickSteer(0.5)).toBeLessThan(0.5);
    expect(stickSteer(-0.5)).toBeCloseTo(-stickSteer(0.5));
  });

  it("maps the standard buttons to the keyboard's driving keys", () => {
    const keys = (pad: FakePad) => driveKeys(readPad(pad as never));
    expect(keys(new FakePad().press(PAD.RT, true, 0.8))).toMatchObject({
      [ControlsKey.arrow_up]: true,
      [ControlsKey.arrow_down]: false,
    });
    expect(keys(new FakePad().press(PAD.A))[ControlsKey.arrow_up]).toBe(true);
    expect(
      keys(new FakePad().press(PAD.LT, true, 0.5))[ControlsKey.arrow_down]
    ).toBe(true);
    expect(keys(new FakePad().press(PAD.B))[ControlsKey.arrow_down]).toBe(true);
    expect(keys(new FakePad().press(PAD.X))[ControlsKey.obj]).toBe(true);
    expect(keys(new FakePad().press(PAD.Y))[ControlsKey.look_back]).toBe(true);
    expect(keys(new FakePad().press(PAD.RB))[ControlsKey.jump]).toBe(true);
    // (LB: the object, the right thumb free to aim)
    expect(keys(new FakePad().press(PAD.LB))[ControlsKey.obj]).toBe(true);
    expect(keys(new FakePad().press(PAD.LB))[ControlsKey.jump]).toBe(false);
    expect(keys(new FakePad().press(PAD.LEFT))[ControlsKey.arrow_left]).toBe(
      true
    );
    // (under water: LB takes the kart down, the object stays on X)
    const deep = driveKeys(readPad(new FakePad().press(PAD.LB) as never), true);
    expect(deep[ControlsKey.dive]).toBe(true);
    expect(deep[ControlsKey.obj]).toBe(false);
    expect(keys(new FakePad().press(PAD.LB))[ControlsKey.dive]).toBe(false);
    // A trigger barely touched: no pedal
    expect(
      keys(new FakePad().press(PAD.RT, true, 0.1))[ControlsKey.arrow_up]
    ).toBe(false);
  });

  it("steers with the left stick past its threshold only", () => {
    const pad = new FakePad();
    pad.axes = [0.3, 0, 0, 0];
    expect(driveKeys(readPad(pad as never))[ControlsKey.arrow_left]).toBe(
      false
    );
    expect(driveKeys(readPad(pad as never))[ControlsKey.arrow_right]).toBe(
      false
    );
    pad.axes = [0.9, 0, 0, 0];
    expect(driveKeys(readPad(pad as never))[ControlsKey.arrow_right]).toBe(
      true
    );
    pad.axes = [-0.9, 0.1, 0, 0];
    expect(driveKeys(readPad(pad as never))[ControlsKey.arrow_left]).toBe(true);
  });

  it("gives the menus a direction from the cross or the stick", () => {
    expect(menuDirection(readPad(new FakePad().press(PAD.DOWN) as never))).toBe(
      "ArrowDown"
    );
    const pad = new FakePad();
    pad.axes = [0, -0.9, 0, 0];
    expect(menuDirection(readPad(pad as never))).toBe("ArrowUp");
    pad.axes = [0.2, 0.1, 0, 0];
    expect(menuDirection(readPad(pad as never))).toBeNull();
  });

  it("reads a pad without the standard mapping: triggers and cross on axes", () => {
    const pad = new FakePad();
    pad.mapping = "" as GamepadMappingType;
    pad.buttons = pad.buttons.slice(0, 6);
    pad.axes = [0, 0, 0, 0, 0, 0.9, 0, -1];
    const s = readPad(pad as never);
    expect(s.buttons[PAD.RT]).toBe(true);
    expect(s.buttons[PAD.LT]).toBe(false);
    expect(s.buttons[PAD.UP]).toBe(true);
  });

  it("swaps A and B when asked", () => {
    const s = readPad(new FakePad().press(PAD.A) as never, true);
    expect(s.buttons[PAD.A]).toBe(false);
    expect(s.buttons[PAD.B]).toBe(true);
  });

  it("names a pad without its vendor's numbers", () => {
    expect(GamepadService.shortName(new FakePad().id)).toBe(
      "Xbox Wireless Controller"
    );
  });
});

describe("GamepadService", () => {
  let pad: FakePad;
  let service: GamepadService;

  beforeEach(() => {
    localStorage.clear();
    pad = new FakePad();
    fakeGamepads([pad]);
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    service = TestBed.inject(GamepadService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.documentElement.classList.remove("input-pad");
    delete (navigator as unknown as Record<string, unknown>)["getGamepads"];
  });

  it("does nothing without a pad (no polling, no keys)", () => {
    fakeGamepads([null]);
    const keys = vi.fn();
    document.addEventListener("keydown", keys);
    service.poll();
    expect(service.connected()).toBe(false);
    expect(keys).not.toHaveBeenCalled();
    document.removeEventListener("keydown", keys);
  });

  it("knows a pad connected, its name, and it gone", () => {
    connectPad(pad);
    expect(service.connected()).toBe(true);
    expect(service.padId()).toBe("Xbox Wireless Controller");
    fakeGamepads([]);
    window.dispatchEvent(new Event("gamepaddisconnected"));
    expect(service.connected()).toBe(false);
    expect(service.padId()).toBeNull();
  });

  it("dit la manette perdue seulement si l'on jouait avec", () => {
    const lost = vi.fn();
    service.lost$.subscribe(lost);
    connectPad(pad);
    const unplug = () => {
      fakeGamepads([]);
      window.dispatchEvent(new Event("gamepaddisconnected"));
    };
    service.isActive = false;
    unplug();
    expect(lost).not.toHaveBeenCalled();
    fakeGamepads([pad]);
    connectPad(pad);
    pad.press(PAD.A);
    service.poll(1000);
    unplug();
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it("vibre tant que le kart dérape, plus fort à chaque couleur, un choc d'abord", () => {
    const playEffect = vi.fn<
      (type: string, one: Record<string, number>) => Promise<void>
    >(() => Promise.resolve());
    Object.assign(pad, { vibrationActuator: { playEffect } });
    connectPad(pad);
    pad.press(PAD.A);
    service.poll(1000);
    const clock = vi.spyOn(performance, "now");
    const at = (now: number, level: number) => {
      clock.mockReturnValue(now);
      service.rumbleDrift(level);
    };
    at(5000, 0);
    at(5016, 0);
    expect(playEffect).toHaveBeenCalledTimes(1);
    at(5032, 1);
    at(5048, 2);
    const weak = playEffect.mock.calls.map(([, one]) => one["weakMagnitude"]);
    expect(weak).toHaveLength(3);
    expect(weak[0]).toBeLessThan(weak[1]);
    expect(weak[1]).toBeLessThan(weak[2]);
    service.rumble("hit");
    at(5250, 2);
    expect(playEffect).toHaveBeenCalledTimes(4);
    at(5320, 2);
    expect(playEffect).toHaveBeenCalledTimes(5);
    clock.mockRestore();
  });

  it("sends the keyboard's keys to the menus, once per press", () => {
    connectPad(pad);
    const keys: string[] = [];
    const listener = (e: KeyboardEvent) =>
      keys.push((e.shiftKey ? "Shift+" : "") + e.key);
    document.addEventListener("keydown", listener);
    pad.press(PAD.DOWN);
    service.poll(1000);
    service.poll(1016);
    pad.press(PAD.DOWN, false);
    pad.press(PAD.A);
    service.poll(1032);
    pad.press(PAD.A, false).press(PAD.B);
    service.poll(1048);
    pad.press(PAD.B, false).press(PAD.LB);
    service.poll(1064);
    document.removeEventListener("keydown", listener);
    expect(keys).toEqual(["ArrowDown", "Enter", "Escape", "Shift+Tab"]);
    expect(service.active()).toBe(true);
    expect(document.documentElement.classList).toContain("input-pad");
  });

  it("repeats a held direction in the menus", () => {
    connectPad(pad);
    const keys = vi.fn();
    document.addEventListener("keydown", keys);
    pad.press(PAD.RIGHT);
    service.poll(0);
    service.poll(200);
    expect(keys).toHaveBeenCalledTimes(1);
    service.poll(400);
    service.poll(540);
    expect(keys).toHaveBeenCalledTimes(3);
    document.removeEventListener("keydown", keys);
  });

  it("clicks the focused button with A, as Enter does", () => {
    connectPad(pad);
    const button = document.createElement("button");
    const click = vi.fn();
    button.addEventListener("click", click);
    document.body.appendChild(button);
    button.focus();
    pad.press(PAD.A);
    service.poll();
    expect(click).toHaveBeenCalledTimes(1);
    // A page that handles Enter itself (preventDefault): no click
    const stop = (e: KeyboardEvent) => e.preventDefault();
    document.addEventListener("keydown", stop);
    pad.press(PAD.A, false);
    service.poll();
    pad.press(PAD.A);
    service.poll();
    expect(click).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", stop);
    button.remove();
  });

  it("drives: the keys held, no menu keys; a menu over the game: the keys again", () => {
    connectPad(pad);
    service.setRacing(true);
    const keys = vi.fn();
    document.addEventListener("keydown", keys);
    pad.press(PAD.RT).press(PAD.X);
    service.poll();
    expect(service.held[ControlsKey.arrow_up]).toBe(true);
    expect(service.held[ControlsKey.obj]).toBe(true);
    expect(keys).not.toHaveBeenCalled();

    service.setOverlay("pause", true);
    pad.press(PAD.RT, false).press(PAD.X, false);
    service.poll();
    pad.press(PAD.B);
    service.poll();
    expect(service.held).toEqual({});
    expect(keys).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", keys);
  });

  it("tells Start and Select to the pages, driving or not", () => {
    connectPad(pad);
    const presses: number[] = [];
    service.pressed$.subscribe(({ button }) => presses.push(button));
    service.setRacing(true);
    pad.press(PAD.START);
    service.poll();
    pad.press(PAD.START, false).press(PAD.SELECT);
    service.poll();
    expect(presses).toEqual([PAD.START, PAD.SELECT]);
  });

  it("gives the touch controls back on a touch, not just after the pad's use", () => {
    connectPad(pad);
    pad.press(PAD.A);
    service.poll(1000);
    expect(service.active()).toBe(true);
    // (a Red Magic's shoulder trigger touches the screen while playing)
    service.otherInput(1500);
    expect(service.active()).toBe(true);
    service.otherInput(4000);
    expect(service.active()).toBe(false);
    expect(document.documentElement.classList).not.toContain("input-pad");
  });

  it("rumbles with a dual-rumble effect, when on", () => {
    connectPad(pad);
    pad.press(PAD.A);
    service.poll();
    service.rumble("hit");
    expect(pad.vibrationActuator?.playEffect).toHaveBeenCalledWith(
      "dual-rumble",
      expect.objectContaining({ strongMagnitude: 1 })
    );
    TestBed.inject(SettingsService).update({ gamepadRumble: false });
    service.rumble("turbo");
    expect(pad.vibrationActuator?.playEffect).toHaveBeenCalledTimes(1);
  });

  it("rumbles silently without motors (iOS), or when the effect fails", () => {
    connectPad(pad);
    pad.press(PAD.A);
    service.poll();
    pad.vibrationActuator = null;
    expect(() => service.rumble("hit")).not.toThrow();
    pad.vibrationActuator = {
      playEffect: vi.fn(() => {
        throw new Error("NotSupportedError");
      }),
    };
    expect(() => service.rumble("item")).not.toThrow();
    pad.vibrationActuator = {
      playEffect: vi.fn(() => Promise.reject(new Error("nope"))),
    };
    expect(() => service.rumble("turbo")).not.toThrow();
  });
});

describe("ControlsService with a pad", () => {
  let pad: FakePad;

  beforeEach(() => {
    localStorage.clear();
    pad = new FakePad();
    fakeGamepads([pad]);
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    delete (navigator as unknown as Record<string, unknown>)["getGamepads"];
  });

  it("adds the pad's keys to the keyboard's", () => {
    const controls = TestBed.inject(ControlsService);
    connectPad(pad);
    controls.setRacing(true);
    pad.press(PAD.RT);
    pad.axes = [-1, 0, 0, 0];
    controls.gamepad.poll();
    const actions = controls.getAction();
    expect(actions[MoveAction.go_forward]).toBe(true);
    expect(actions[MoveAction.turn_left]).toBe(true);
    pad.press(PAD.Y);
    controls.gamepad.poll();
    expect(controls.lookingBack).toBe(true);
  });

  it("the stick steers bit by bit, the cross and the keys all or nothing", () => {
    const controls = TestBed.inject(ControlsService);
    connectPad(pad);
    controls.setRacing(true);
    pad.axes = [0.5, 0, 0, 0];
    controls.gamepad.poll();
    expect(controls.getAction().steer).toBeCloseTo(stickSteer(0.5));
    controls.inverted = true;
    expect(controls.getAction().steer).toBeCloseTo(-stickSteer(0.5));
    controls.inverted = false;
    pad.axes = [0, 0, 0, 0];
    pad.press(PAD.LEFT);
    controls.gamepad.poll();
    expect(controls.getAction().steer).toBeUndefined();
    expect(controls.getAction()[MoveAction.turn_left]).toBe(true);
    pad.press(PAD.LEFT, false);
    controls.gamepad.poll();
    controls.setBind(ControlsKey.arrow_right, true);
    expect(controls.getAction().steer).toBeUndefined();
    expect(controls.getAction()[MoveAction.turn_right]).toBe(true);
  });

  it("a pad played with on a touch screen: no more auto acceleration", () => {
    // (auto acceleration chosen: off by default)
    TestBed.inject(SettingsService).update({ autoAccelerate: true });
    const controls = TestBed.inject(ControlsService);
    connectPad(pad);
    controls.setRacing(true);
    controls.touchDriving = true;
    expect(controls.getAction()[MoveAction.go_forward]).toBe(true);
    pad.press(PAD.X);
    controls.gamepad.poll();
    expect(controls.getAction()[MoveAction.go_forward]).toBeUndefined();
    expect(controls.getAction()[MoveAction.no_move]).toBe(true);
  });
});
