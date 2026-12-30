import type { PerspectiveCamera, Vector3 } from "three";
import type { Racer } from "../../models/racer";

/**
 * UNE PROMENADE GUIDÉE (l'avion du Grand Tour, la montgolfière, le bateau à hélice) : elle
 * porte le kart, HubService saute sa physique tant qu'il est `aboard`.
 */
export type RideId = "air" | "balloon" | "boat";
export type RideEvent = "jump" | "done" | null;

export interface RideHud {
  ride: RideId;
  /** On peut sauter, ou descendre */
  open: boolean;
  /** Le tour fait (0..1) */
  share: number;
}

export interface Ride {
  readonly id: RideId;
  readonly aboard: boolean;
  readonly hidden: boolean;
  /** Une voile prêtée, jusqu'au sol */
  sailing: boolean;
  readonly tilt: { readonly pitch: number; readonly roll: number };
  /** Là-haut : ni herbe ni ombres au sol à dessiner */
  readonly high: boolean;
  /** La vitesse de ce qui porte (px/s) : le compteur */
  readonly pace: number;
  /** Où l'on se retrouve si l'on tombe à l'eau */
  readonly shore: { x: number; y: number; rotation: number; h: number };
  near(x: number, y: number, h: number): boolean;
  board(racer: Racer): void;
  tick(racer: Racer, steer: number, jump: boolean, dt: number): RideEvent;
  hud(): RideHud;
  leave(): void;
}

/** Le lieu d'où elle part : sa caméra aussi */
export interface RideHost {
  readonly on: boolean;
  readonly tour: Ride;
  leave(): void;
  film(
    camera: PerspectiveCamera,
    target: Vector3,
    alpha: number,
    dt: number
  ): boolean;
}
