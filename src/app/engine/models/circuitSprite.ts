import { Object3D } from "three";

export interface CircuitSprite {
  texfile: string;
  width: number;
  height: number;
  autorotate: boolean;
  obj: Object3D;
  positions: SpritePosition[];
}

export interface SpritePosition {
  x: number;
  y: number;
  ry?: number;
  obj: Object3D;
}
