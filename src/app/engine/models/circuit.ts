import { RacingLine } from "../ai/racing-line";
import { Checkpoint } from "./checkpoint";
import { Point } from "./point";
import { Item } from "./item";
import { Building } from "./building";
import { CircuitSprite } from "./circuitSprite";
import { MeshWrapper } from "./meshWrapper";

export interface Circuit {
  id: string;
  name: string;
  width: number;
  height: number;
  map: string;
  normales: string;
  background: string;
  backgroundBottom: string;
  backgroundTop: string;
  background3d: MeshWrapper;
  //parallaxes: { img: string, speed: number, elem: HTMLElement }[];
  //parallaxSizes: { x: number, y: number, scale: number, width: number, height: number };
  bgColor: string;
  /** Music played in loop during the race */
  music?: string;
  musicVolume?: number;
  startPosition: Point;
  direction: number;
  mapGrounds: number[][];
  /** Computed once from the grounds and the checkpoints */
  racingLine?: RacingLine;
  three: MeshWrapper;
  checkpoints: Checkpoint[];
  items: Item[];
  sprites: Record<string, CircuitSprite>;
  buildings: Building[];
}
