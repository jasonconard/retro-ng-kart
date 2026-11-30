import { Object3D } from "three";

export interface Building {
  x: number;
  y: number;
  sizeX: number;
  sizeY: number;
  height: number;
  color: number;
  opacity: number;
  /** Key of the circuit's facades, none: plain color */
  facade?: string;
  obj: Object3D;
}
