import { Injectable, inject, signal } from "@angular/core";
import { type DriveActions, MoveAction } from "../models/racer";
import { Subject } from "rxjs";
import { Stick } from "../models/stick";
import { ControlsKey, ControlsType } from "../enums/controls";
import { RotateDirection } from "../models/racer";
import { SettingsService } from "../../shared/services/settings.service";
import { GamepadService, steerCurve } from "./gamepad.service";
import { PowerAim } from "../models/power";
import { AIM_SLIDE_FULL, slideAim, stickAim } from "../world/power-aim";
/**
 * Stick: steers past this many pixels sideways (at the default sensitivity, 6: the
 * more sensitive, the smaller)
 */
const STICK_DEAD_ZONE = 12;
const DEFAULT_SENSITIVITY = 6;
/** ...and turns the kart whole that far (px, at the default sensitivity) */
const STICK_FULL = 44;

@Injectable({
  providedIn: "root",
})
export class ControlsService {
  private settings = inject(SettingsService);
  /** A game pad: its keys added to the keyboard's and the touch screen's */
  readonly gamepad = inject(GamepadService);

  /** Touch joystick shown on the screen */
  public readonly stickState = signal<Stick | null>(null);
  public readonly jumpPushed = signal(false);
  /**
   * The jump's finger slid onto FREIN (a drift braking, as LB + LT on a pad): the
   * brake held by it too, until it leaves or lifts
   */
  public readonly brakeSlid = signal(false);
  /** The object button's finger: where it was put, how far it slid (px) */
  private aimTouch: { x0: number; y0: number; dx: number; dy: number } | null =
    null;
  /**
   * The object button's finger slid, for its mark on the button: its way and reach
   * (-1..1 each, y down; null: no finger on it)
   */
  public readonly aimSlide = signal<{ x: number; y: number } | null>(null);
  /** FREIN pressed by its own finger */
  private brakeTouched = false;

  private keydownSubject = new Subject<string>();
  public keydownState = this.keydownSubject.asObservable();

  public inverted: boolean = false;
  public invertedTimeout: number = -1;

  private stickRadius = 60;
  /** The touch stick's steering (-1 left … 1 right; 0: at rest) */
  private touchSteer = 0;

  public stick: Stick = null;

  public isTouchDevice: boolean = "ontouchstart" in document.documentElement;

  private GO_FORWARD_ACC = 3;
  private GO_BACKWARD_ACC = 6;
  private GO_FORWARD_CB = 1;
  private GO_BACKWARD_CB = 4;

  /** The stick's finger: where it was put down */
  private directionTouches: { id: number; x: number; y: number } | null = null;

  public mode: ControlsType = ControlsType.keyboard;
  /** A race is on (its keys don't reach the page) */
  private racing = false;
  /** Driven by touch: the kart accelerates on its own */
  public touchDriving = false;
  public orientation = screen.orientation ? screen.orientation.angle : 180;

  public accelerometer = null;
  public down: Partial<Record<ControlsKey, boolean>> = {};

  constructor() {
    document.addEventListener("keydown", (e) => {
      // (typing in a text field, a pseudo, a code: letters, not the kart's keys)
      if (ControlsService.typing(e)) {
        return;
      }
      this.keydownSubject.next(e.code);
      const key: ControlsKey = this.getKeyFromKeyboardEvent(e);
      if (key !== null) {
        this.down[key] = true;
        // Racing: Space and the arrows don't scroll nor press a focused button
        if (this.racing) {
          e.preventDefault();
        }
      }
      //this.down[e.which] = true;
    });

    document.addEventListener("keyup", (e) => {
      const key: ControlsKey = this.getKeyFromKeyboardEvent(e);
      if (key !== null) {
        this.down[key] = false;
      }
    });
  }

  /** A key typed into a text field (not a checkbox, not a button) */
  static typing(e: KeyboardEvent): boolean {
    const target = e.target as HTMLElement | null;
    if (target instanceof HTMLTextAreaElement || target?.isContentEditable) {
      return true;
    }
    return (
      target instanceof HTMLInputElement &&
      !["checkbox", "radio", "button", "range", "submit"].includes(target.type)
    );
  }

  getKeyFromKeyboardEvent(e: KeyboardEvent): ControlsKey {
    // (the keys' places: ZQSD on an AZERTY keyboard, WASD on a QWERTY one)
    switch (e.code) {
      case "ArrowUp":
      case "KeyW":
        return ControlsKey.arrow_up;
      case "ArrowDown":
      case "KeyS":
        return ControlsKey.arrow_down;
      case "ArrowLeft":
      case "KeyA":
        return ControlsKey.arrow_left;
      case "ArrowRight":
      case "KeyD":
        return ControlsKey.arrow_right;
      case "Space":
        return ControlsKey.jump;
      case "KeyF":
        return ControlsKey.obj;
      case "KeyR":
        return ControlsKey.look_back;
      case "KeyE":
        return ControlsKey.shrink;
      case "KeyC":
        return ControlsKey.dive;
      case "KeyX":
        return ControlsKey.figure;
    }
    return null;
  }

  public invertBindings(duration: number) {
    if (!this.inverted) {
      this.inverted = true;
      this.invertedTimeout = setTimeout(() => {
        this.inverted = false;
      }, duration);
    }
  }

  public updateStick(stick: Stick) {
    this.stick = stick;
    this.stickState.set(stick);
  }

  public updateJump(jumpPushed: boolean) {
    this.jumpPushed.set(jumpPushed);
  }

  /** A race is on: its keys are kept from the page (see the keydown listener) */
  public setRacing(racing: boolean) {
    this.racing = racing;
    this.gamepad.setRacing(racing);
    if (!racing) {
      this.down = {};
    }
  }

  /** Un combat de boss : la touche « Regarder derrière » le cible (boss/boss-lock.ts) */
  public lookLocks = false;

  /** Looking behind (R, the touch button, or the pad's Y) */
  public get lookingBack(): boolean {
    return !this.lookLocks && this.isDown(ControlsKey.look_back);
  }

  /** A key held: on the keyboard, a touch button, or the pad */
  public isDown(key: ControlsKey): boolean {
    return (
      !!this.down[key] || (this.gamepad.isConnected && !!this.gamepad.held[key])
    );
  }

  /**
   * The object button's finger (its touch events: start, moves, end): where it was
   * put, where it is now (null: lifted), the aim it slides
   */
  public aimSlid(event: TouchEvent, phase: "start" | "move" | "end") {
    if (phase === "end") {
      this.aimTouch = null;
      this.aimSlide.set(null);
      return;
    }
    const touch = event.targetTouches[0];
    if (!touch) {
      return;
    }
    if (phase === "start" || !this.aimTouch) {
      this.aimTouch = { x0: touch.clientX, y0: touch.clientY, dx: 0, dy: 0 };
      this.aimSlide.set({ x: 0, y: 0 });
      return;
    }
    event.preventDefault();
    const dx = touch.clientX - this.aimTouch.x0;
    const dy = touch.clientY - this.aimTouch.y0;
    this.aimTouch.dx = dx;
    this.aimTouch.dy = dy;
    // (its mark: as far as the longest throw at most)
    const scale = 1 / Math.max(AIM_SLIDE_FULL, Math.hypot(dx, dy));
    this.aimSlide.set({ x: dx * scale, y: dy * scale });
  }

  /**
   * The aim the player gives now, while its object key is held: the object button's
   * finger slid (a tap: ahead), else the pad's right stick tilted; null: neither, the
   * keys aim (world/power-aim.ts keyAim)
   */
  public aimPointer(): PowerAim | null {
    if (this.aimTouch) {
      return slideAim(this.aimTouch.dx, this.aimTouch.dy);
    }
    return this.gamepad.isConnected
      ? stickAim(this.gamepad.stick.x, this.gamepad.stick.y)
      : null;
  }

  /** A touch button pressed or released (and the touch screen is used) */
  public touchButton(key: ControlsKey, pressed: boolean) {
    this.touchDriving = true;
    if (key === ControlsKey.arrow_down) {
      this.brakeTouched = pressed;
      this.down[key] = pressed || this.brakeSlid();
      return;
    }
    this.down[key] = pressed;
    if (key === ControlsKey.jump) {
      this.updateJump(pressed);
      // (the jump's finger lifted: off FREIN too)
      if (!pressed) {
        this.slideBrake(false);
      }
    }
  }

  /** The jump's finger on FREIN (true) or off it: the brake held by it too, or not */
  public slideBrake(on: boolean) {
    if (on === this.brakeSlid()) {
      return;
    }
    this.brakeSlid.set(on);
    this.down[ControlsKey.arrow_down] = on || this.brakeTouched;
  }

  /**
   * The jump's finger moved (touchmove on SAUT, which keeps its events wherever the
   * finger goes): on FREIN, the brake held too
   */
  public jumpSlid(event: TouchEvent) {
    event.preventDefault();
    const touch = event.targetTouches[0];
    if (!touch) {
      return;
    }
    const under = document.elementFromPoint(touch.clientX, touch.clientY);
    this.slideBrake(!!under?.closest(".touch-btn.brake"));
  }

  public bindTouching(canvas: HTMLElement) {
    // The game owns every touch on the canvas: without this, Safari (iPhone, iPad)
    // takes a sliding finger for a scroll or a swipe and cancels it
    canvas.style.touchAction = "none";

    canvas.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        this.touchDriving = true;
        if (this.directionTouches) {
          return;
        }
        const rect = canvas.getBoundingClientRect();
        // (the other side has the buttons: jump, brake, object; the settings choose)
        const stickLeft = this.settings.value.stickSide === "left";
        for (const touch of e.changedTouches) {
          const left = touch.clientX - rect.left <= rect.width / 2;
          if (left === stickLeft) {
            // (a copy: Safari may reuse and update its Touch objects)
            this.directionTouches = {
              id: touch.identifier,
              x: touch.clientX,
              y: touch.clientY,
            };
            this.updateStick({
              begin: { x: touch.clientX, y: touch.clientY },
              current: { x: touch.clientX, y: touch.clientY },
              radius: this.stickRadius,
            });
            return;
          }
        }
      },
      { passive: false }
    );

    const release = (e: TouchEvent) => {
      if (this.stickTouch(e.changedTouches)) {
        this.directionTouches = null;
        this.touchSteer = 0;
        this.updateStick(null);
        this.down[ControlsKey.arrow_left] = false;
        this.down[ControlsKey.arrow_right] = false;
      }
    };
    canvas.addEventListener("touchend", release, false);
    canvas.addEventListener("touchcancel", release, false);

    canvas.addEventListener(
      "touchmove",
      (e) => {
        e.preventDefault();
        const finger = this.stickTouch(e.changedTouches);
        if (!finger) {
          return;
        }
        const start = this.directionTouches;
        if (this.stick) {
          // The knob follows the finger, kept inside the circle
          const max = this.stick.radius - 10;
          let x = finger.clientX - this.stick.begin.x;
          let y = finger.clientY - this.stick.begin.y;
          const dist = Math.hypot(x, y);
          if (dist > max) {
            x = (x / dist) * max;
            y = (y / dist) * max;
          }
          this.updateStick({
            ...this.stick,
            current: { x: this.stick.begin.x + x, y: this.stick.begin.y + y },
          });
        }

        // The stick only steers (the kart goes on its own, the brake has its
        // button): left or right, past a small dead zone
        const dx = finger.clientX - start.x;
        const scale =
          (11 - this.settings.value.stickSensitivity) /
          (11 - DEFAULT_SENSITIVITY);
        const deadZone = STICK_DEAD_ZONE * scale;
        this.touchSteer =
          Math.sign(dx) *
          steerCurve(
            (Math.abs(dx) - deadZone) / ((STICK_FULL - STICK_DEAD_ZONE) * scale)
          );
        this.down[ControlsKey.arrow_left] = dx < -deadZone;
        this.down[ControlsKey.arrow_right] = dx > deadZone;
      },
      { passive: false }
    );
  }

  /** The stick's finger among these touches, if there */
  private stickTouch(touches: TouchList): Touch | undefined {
    const id = this.directionTouches?.id;
    return id === undefined
      ? undefined
      : [...touches].find((t) => t.identifier === id);
  }

  /**
   * Set a bind for actions (useful for touchscreen btn)
   * @param input : ControlsKey
   * @param status : boolean
   */
  public setBind(input: ControlsKey, status: boolean) {
    this.down[input] = status;
  }

  public setMode(mode: ControlsType) {
    this.mode = mode;
  }

  /**
   * The accelerator held, for the start gauge: the forward pedal (keys, pad); on a
   * touch screen the stick held, even with « Accélération automatique » on (else the
   * gauge would always run into the red)
   */
  public startThrottle(): boolean {
    if (
      this.mode === ControlsType.keyboard &&
      this.touchDriving &&
      !this.gamepad.isActive
    ) {
      return !!this.directionTouches && !this.isDown(ControlsKey.arrow_down);
    }
    const actions = this.getAction();
    return !!(actions[MoveAction.go_forward] || actions[MoveAction.brake_turn]);
  }

  /**
   * Where the driving stick is, whole (x right, y down, -1..1), the pad's left one or
   * the finger's: a ring drawn with it is a figure (race/figure.ts)
   */
  public wholeStick(out: { x: number; y: number }) {
    if (this.gamepad.isActive) {
      out.x = this.gamepad.lead.x;
      out.y = this.gamepad.lead.y;
    } else if (this.stick) {
      const reach = this.stick.radius - 10;
      out.x = (this.stick.current.x - this.stick.begin.x) / reach;
      out.y = (this.stick.current.y - this.stick.begin.y) / reach;
    } else {
      out.x = out.y = 0;
    }
  }

  /**
   * The steering of the stick held, the pad's or the screen's (-1 left … 1 right);
   * undefined: at rest, or the keys and the cross steer, all or nothing
   */
  private stickSteering(): number | undefined {
    const steer = this.gamepad.isActive ? this.gamepad.steer : this.touchSteer;
    if (steer === 0) {
      return undefined;
    }
    return this.inverted ? -steer : steer;
  }

  public getAction(): DriveActions {
    const actions: DriveActions = {};
    let rotation = null;

    switch (this.mode) {
      case ControlsType.keyboard: {
        // On a touch screen the kart goes on its own (the brake button stops it), or
        // while the stick is held (the settings)
        // (a pad played with: its own pedals, the touch screen's driving set aside)
        // (the jump held — a drift: the brake no longer stops the kart, both pedals
        // together as on a keyboard or a pad, a tight braking drift)
        const touchDriving = this.touchDriving && !this.gamepad.isActive;
        const forward = touchDriving
          ? (!this.isDown(ControlsKey.arrow_down) ||
              this.isDown(ControlsKey.jump)) &&
            (this.settings.value.autoAccelerate || !!this.directionTouches)
          : this.isDown(
              this.inverted ? ControlsKey.arrow_down : ControlsKey.arrow_up
            );
        const backward = this.isDown(
          this.inverted ? ControlsKey.arrow_up : ControlsKey.arrow_down
        );
        if (forward && backward) {
          // Both pedals: a tight turn, not a stop
          actions[MoveAction.brake_turn] = true;
        } else if (forward) {
          actions[MoveAction.go_forward] = true;
        } else if (backward) {
          actions[MoveAction.go_backward] = true;
        } else {
          actions[MoveAction.no_move] = true;
        }

        if (
          this.isDown(
            this.inverted ? ControlsKey.arrow_right : ControlsKey.arrow_left
          )
        ) {
          actions[MoveAction.turn_left] = true;
        } else if (
          this.isDown(
            this.inverted ? ControlsKey.arrow_left : ControlsKey.arrow_right
          )
        ) {
          actions[MoveAction.turn_right] = true;
        } else {
          actions[MoveAction.no_turn] = true;
        }
        const steer = this.stickSteering();
        if (steer !== undefined) {
          actions.steer = steer;
        }

        if (this.isDown(ControlsKey.jump)) {
          actions[MoveAction.jump] = true;
        }

        if (this.isDown(ControlsKey.dive)) {
          actions[MoveAction.dive] = true;
        }

        if (this.isDown(ControlsKey.obj)) {
          actions[MoveAction.object] = true;
        }

        break;
      }
      case ControlsType.keyboard_inverted: {
        break;
      }
      case ControlsType.touchscreen: {
        if (this.accelerometer) {
          if (this.accelerometer.z < this.GO_FORWARD_ACC) {
            actions[MoveAction.go_backward] = true;
          } else if (this.accelerometer.z > this.GO_BACKWARD_ACC) {
            actions[MoveAction.go_forward] = true;
          } else {
            actions[MoveAction.no_move] = true;
          }

          rotation = this.getCurrentRotation();
          if (rotation && rotation.turn === RotateDirection.left) {
            actions[MoveAction.turn_left] = true;
          } else if (rotation && rotation.turn === RotateDirection.right) {
            actions[MoveAction.turn_right] = true;
          } else {
            actions[MoveAction.no_turn] = true;
          }
        }

        if (this.down[ControlsKey.jump]) {
          actions[MoveAction.jump] = true;
        }

        if (this.isDown(ControlsKey.dive)) {
          actions[MoveAction.dive] = true;
        }

        if (this.down[ControlsKey.obj]) {
          actions[MoveAction.object] = true;
        }

        break;
      }
      case ControlsType.cardboard: {
        if (this.accelerometer) {
          if (this.accelerometer.z < this.GO_FORWARD_CB) {
            actions[MoveAction.go_backward] = true;
          } else if (this.accelerometer.z > this.GO_BACKWARD_CB) {
            actions[MoveAction.go_forward] = true;
          } else {
            actions[MoveAction.no_move] = true;
          }

          rotation = this.getCurrentRotation();
          if (rotation && rotation.turn === RotateDirection.left) {
            actions[MoveAction.turn_left] = true;
          } else if (rotation && rotation.turn === RotateDirection.right) {
            actions[MoveAction.turn_right] = true;
          } else {
            actions[MoveAction.no_turn] = true;
          }
        }

        if (this.down[ControlsKey.jump]) {
          actions[MoveAction.jump] = true;
        }

        if (this.isDown(ControlsKey.dive)) {
          actions[MoveAction.dive] = true;
        }

        if (this.down[ControlsKey.obj]) {
          actions[MoveAction.object] = true;
        }

        break;
      }
      // No default
    }

    return actions;
  }

  public getCurrentRotation(): { turn: RotateDirection; ratio: number } {
    this.orientation = screen.orientation ? screen.orientation.angle : 180;
    if (!this.accelerometer) return null;
    if (this.orientation === 90) {
      if (this.accelerometer.y < -1) {
        return {
          turn: RotateDirection.left,
          ratio: Math.abs(this.accelerometer.y + 1),
        };
      }
      if (this.accelerometer.y > 1) {
        return {
          turn: RotateDirection.right,
          ratio: Math.abs(this.accelerometer.y - 1),
        };
      }
    }
    if (this.orientation === 270) {
      if (this.accelerometer.y > 1) {
        return {
          turn: RotateDirection.left,
          ratio: Math.abs(this.accelerometer.y - 1),
        };
      }
      if (this.accelerometer.y < -1) {
        return {
          turn: RotateDirection.right,
          ratio: Math.abs(this.accelerometer.y + 1),
        };
      }
    }

    if (this.orientation === 180) {
      if (this.accelerometer.x < -1) {
        return {
          turn: RotateDirection.left,
          ratio: Math.abs(this.accelerometer.x + 1),
        };
      }
      if (this.accelerometer.x > 1) {
        return {
          turn: RotateDirection.right,
          ratio: Math.abs(this.accelerometer.x - 1),
        };
      }
    }
    if (this.orientation === 0) {
      if (this.accelerometer.x > 1) {
        return {
          turn: RotateDirection.left,
          ratio: Math.abs(this.accelerometer.x - 1),
        };
      }
      if (this.accelerometer.x < -1) {
        return {
          turn: RotateDirection.right,
          ratio: Math.abs(this.accelerometer.x + 1),
        };
      }
    }

    return null;
  }
}
