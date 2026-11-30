import { DriverStats } from "./driverStats";

export interface DriverJson {
  id: string;
  name: string;
  mainColor: string;
  mainBackground: string;
  sprite: string;
  /** Views all around (360°) in the sprite sheet, for the menu; none: only the back */
  turntable?: number;
  stats: DriverStats;
}

export interface CircuitLink {
  id: string;
  name: string;
  link: string;
}

export interface GameData {
  drivers: DriverJson[];
  circuits: CircuitLink[];
}
