import { DriverStats } from "./driverStats";

export interface DriverJson {
  id: string;
  name: string;
  mainColor: string;
  mainBackground: string;
  sprite: string;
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
