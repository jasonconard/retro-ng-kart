import { draftPace } from "../race/slipstream";
import { shrunkPace, shrunkPedals } from "../hub/progression/shrink";
import { DriverJson } from "../models/gameData";
import { Injectable, signal } from "@angular/core";
import { Driver } from "../models/driver";
import { DRIVERS_FILE, readDriverData } from "../data/data-files";
import { MoveAction, Racer } from "../models/racer";

/** Top speed (engine units): base + per point of the speed stat (1 to 6) */
export const MAX_SPEED_BASE = 200;
export const MAX_SPEED_PER_STAT = 3.2;
const BACK_SPEED_RATIO = 0.3;
/** Speed gained per tick: base + per point of the acceleration stat, fading near the top */
export const ACCELERATION_BASE = 1.6;
export const ACCELERATION_PER_STAT = 0.55;
export const ACCELERATION_FADE = 0.65;
const BACK_RATE = 0.6;
/** Speed lost per tick: braking, lifting off, both pedals (down to a share of the top) */
export const BRAKE = 5;
const COAST = 1.6;
const BRAKE_TURN = 2.2;
export const BRAKE_TURN_SPEED = 0.72;
const OVER_SPEED_DECAY = 2.5;
/** Rapetissé en pleine vitesse : vite ramené à son petit pas */
const OVER_SPEED_DECAY_SMALL = 8;

@Injectable({
  providedIn: "root",
})
export class DriverService {
  public readonly drivers = signal<Driver[]>([]);
  public currentDriver: Driver = null;

  loadDrivers(jsonDrivers: DriverJson[], file: unknown = DRIVERS_FILE) {
    // Names and stats of src/data/pilotes.json (hand-editable) over gamedata.json's
    const edits = readDriverData(file, jsonDrivers);
    const drivers = jsonDrivers.map((jsonDriver) => {
      const edit = edits.get(jsonDriver.id);
      return Driver.fromJson(
        edit
          ? {
              ...jsonDriver,
              name: edit.name ?? jsonDriver.name,
              stats: { ...jsonDriver.stats, ...edit.stats },
            }
          : jsonDriver
      );
    });
    this.currentDriver = drivers[0];
    this.drivers.set(drivers);
  }

  selectDriver(driver: Driver) {
    this.currentDriver = driver;
  }

  /**
   * Top speed (engine units: divided by the engine class to get map pixels per tick).
   * The speed stat only adds a little (+8% from 1 to 6): driving well matters more.
   */
  public getCarMaxSpeed(racer: Racer): number {
    return (
      (MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed) *
      (racer.ground || 1) *
      (racer.ai?.stretch ?? 1) *
      // (a belt's slow lane, the rivals' paint: its top speed held down, reached
      // smoothly)
      Math.min(1, racer.belt ?? 1) *
      Math.min(1, racer.paint ?? 1) *
      (racer.surge ?? 1) *
      // (les talents : race/talents.ts)
      (racer.aura ?? 1) *
      draftPace(racer) *
      (racer.size === undefined ? 1 : shrunkPace(racer.size))
    );
  }

  public getCarMaxBackSpeed(racer: Racer): number {
    return this.getCarMaxSpeed(racer) * (racer.reverse ?? BACK_SPEED_RATIO);
  }

  /**
   * The engine level (the speed before the ground and the boosts) after one tick of
   * the pedals: accelerating fades near the top speed (the acceleration stat makes
   * it quicker), braking is firm but not instant, both pedals hold the speed around
   * 3/4 of the top one (to turn tight, see RacerService.rotate).
   */
  public getCarCurrentAccelerationLevel(
    method: MoveAction,
    racer: Racer
  ): number {
    const level = racer.accelerationLevel;
    const max = this.getCarMaxSpeed(racer);
    const backMax = this.getCarMaxBackSpeed(racer);
    // (minuscule : ses pédales à sa taille)
    const feet = racer.size === undefined ? 1 : shrunkPedals(racer.size);
    const rate =
      (ACCELERATION_BASE +
        ACCELERATION_PER_STAT * racer.driver.stats.acceleration) *
      feet;
    const over = feet < 1 ? OVER_SPEED_DECAY_SMALL : OVER_SPEED_DECAY;
    let next = level;

    switch (method) {
      case MoveAction.go_forward: {
        next =
          level >= 0
            ? level + rate * (1 - ACCELERATION_FADE * Math.min(1, level / max))
            : level + BRAKE * feet;
        break;
      }
      case MoveAction.go_backward: {
        next = level > 0 ? level - BRAKE * feet : level - rate * BACK_RATE;
        break;
      }
      case MoveAction.brake_turn: {
        const hold = max * BRAKE_TURN_SPEED;
        next =
          level > hold
            ? Math.max(hold, level - BRAKE_TURN * feet)
            : Math.min(hold, level + rate * 0.5);
        break;
      }
      case MoveAction.no_move: {
        next =
          level > 0
            ? Math.max(0, level - COAST * feet)
            : Math.min(0, level + COAST * feet);
        break;
      }
      // No default
    }

    // Over the top speed (a slower ground, the end of a boost): slows down smoothly
    if (next > max) {
      return Math.max(max, level - over);
    }
    if (next < -backMax) {
      return Math.min(-backMax, level + over);
    }
    return next;
  }

  public getCarCurrentSpeed(racer: Racer) {
    // (a belt's fast lane, its team's paint: the kart carried faster)
    const carried =
      Math.max(1, racer.belt ?? 1) * Math.max(1, racer.paint ?? 1);
    if (racer.bonus > 1 && racer.ground !== 0) {
      return racer.accelerationLevel * racer.bonus * carried;
    }
    return racer.accelerationLevel * racer.bonus * racer.ground * carried;
  }
}
