import { Injectable, inject, signal } from "@angular/core";
import { MoveAction } from "../models/racer";
import { Subject } from "rxjs";
import { Stick } from "../models/stick";
import { MathUtils } from "three";
import { ControlsKey, ControlsType } from "../enums/controls";
import { RotateDirection } from "../models/racer";
import { SettingsService } from "../../shared/services/settings.service";
const degToRad = MathUtils.degToRad;
/**
 * Stick: steers past this many pixels sideways (at the default sensitivity, 6: the
 * more sensitive, the smaller)
 */
const STICK_DEAD_ZONE = 12;
const DEFAULT_SENSITIVITY = 6;

@Injectable({
  providedIn: "root",
})
export class ControlsService {
  private settings = inject(SettingsService);

  /** Touch joystick shown on the screen */
  public readonly stickState = signal<Stick | null>(null);
  public readonly jumpPushed = signal(false);

  private keydownSubject = new Subject<string>();
  public keydownState = this.keydownSubject.asObservable();

  public inverted: boolean = false;
  public invertedTimeout: number = -1;

  private stickRadius = 60;

  public stick: Stick = null;

  public isTouchDevice: boolean = "ontouchstart" in document.documentElement;

  private GO_FORWARD_ACC = 3;
  private GO_BACKWARD_ACC = 6;
  private GO_FORWARD_CB = 1;
  private GO_BACKWARD_CB = 4;

  private directionTouches = null;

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
    if (!racing) {
      this.down = {};
    }
  }

  /** Looking behind (R, or the touch button) */
  public get lookingBack(): boolean {
    return !!this.down[ControlsKey.look_back];
  }

  /** A touch button pressed or released (and the touch screen is used) */
  public touchButton(key: ControlsKey, pressed: boolean) {
    this.touchDriving = true;
    this.down[key] = pressed;
    if (key === ControlsKey.jump) {
      this.updateJump(pressed);
    }
  }

  public bindTouching(canvas: HTMLElement) {
    canvas.addEventListener(
      "touchstart",
      (e) => {
        const touches = e.touches.item(e.touches.length - 1);
        const canvasWidth = canvas.getBoundingClientRect().width;
        this.touchDriving = true;
        // (the other side has the buttons: jump, brake, object; the settings choose)
        const left = touches.clientX <= canvasWidth / 2;
        if (left === (this.settings.value.stickSide === "left")) {
          this.updateStick({
            begin: { x: touches.clientX, y: touches.clientY },
            current: { x: touches.clientX, y: touches.clientY },
            radius: this.stickRadius,
          });

          if (!this.directionTouches) {
            this.directionTouches = touches;
          }
        }
      },
      false
    );

    canvas.addEventListener(
      "touchend",
      (e) => {
        this.updateStick(null);
        const currentFingerReleased = e.changedTouches[0];
        if (
          this.directionTouches &&
          currentFingerReleased.identifier === this.directionTouches.identifier
        ) {
          this.directionTouches = null;
          this.down[ControlsKey.arrow_left] = false;
          this.down[ControlsKey.arrow_right] = false;
        }
      },
      false
    );

    canvas.addEventListener(
      "touchmove",
      (e) => {
        if (e["scale"] !== 1) {
          e.preventDefault();
        }
        const currentFingerMoved = e.changedTouches[0];
        if (
          this.directionTouches &&
          currentFingerMoved.identifier === this.directionTouches.identifier
        ) {
          const diffX =
            currentFingerMoved.clientX - this.directionTouches.clientX;
          const diffY =
            currentFingerMoved.clientY - this.directionTouches.clientY;
          const angle =
            (Math.asin(diffY / Math.hypot(diffX, diffY)) * 180) / Math.PI;

          let computedAngle = angle;
          if (diffX > 0) {
            computedAngle = 180 - angle;
          } else {
            computedAngle = (360 + angle) % 360;
          }

          if (this.stick) {
            const dist = Math.sqrt(
              Math.pow(this.stick.begin.x - currentFingerMoved.clientX, 2) +
                Math.pow(this.stick.begin.y - currentFingerMoved.clientY, 2)
            );
            if (dist > this.stick.radius - 10) {
              const x =
                Math.cos(degToRad(computedAngle)) * (-this.stick.radius + 10);
              const y =
                Math.sin(degToRad(computedAngle)) * (this.stick.radius - 10);
              this.updateStick({
                ...this.stick,
                current: {
                  x: x + this.stick.begin.x,
                  y: y + this.stick.begin.y,
                },
              });
            } else {
              this.updateStick({
                ...this.stick,
                current: {
                  x: currentFingerMoved.clientX,
                  y: currentFingerMoved.clientY,
                },
              });
            }
          }

          // The stick only steers (the kart goes on its own, the brake has its
          // button): left or right, past a small dead zone
          const dx = currentFingerMoved.clientX - this.directionTouches.clientX;
          const deadZone =
            (STICK_DEAD_ZONE * (11 - this.settings.value.stickSensitivity)) /
            (11 - DEFAULT_SENSITIVITY);
          this.down[ControlsKey.arrow_left] = dx < -deadZone;
          this.down[ControlsKey.arrow_right] = dx > deadZone;
        }
      },
      { passive: false }
    );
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

  public getAction(): Partial<Record<MoveAction, boolean>> {
    const actions: Partial<Record<MoveAction, boolean>> = {};
    let rotation = null;

    switch (this.mode) {
      case ControlsType.keyboard: {
        // On a touch screen the kart goes on its own (the brake button stops it), or
        // while the stick is held (the settings)
        const forward = this.touchDriving
          ? !this.down[ControlsKey.arrow_down] &&
            (this.settings.value.autoAccelerate || !!this.directionTouches)
          : this.down[
              this.inverted ? ControlsKey.arrow_down : ControlsKey.arrow_up
            ];
        const backward =
          this.down[
            this.inverted ? ControlsKey.arrow_up : ControlsKey.arrow_down
          ];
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
          this.down[
            this.inverted ? ControlsKey.arrow_right : ControlsKey.arrow_left
          ]
        ) {
          actions[MoveAction.turn_left] = true;
        } else if (
          this.down[
            this.inverted ? ControlsKey.arrow_left : ControlsKey.arrow_right
          ]
        ) {
          actions[MoveAction.turn_right] = true;
        } else {
          actions[MoveAction.no_turn] = true;
        }

        if (this.down[ControlsKey.jump]) {
          actions[MoveAction.jump] = true;
        }

        if (this.down[ControlsKey.obj]) {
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
