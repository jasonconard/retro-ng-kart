import { SpriteDescriptor } from "./spriteDescriptor";
import { DriverStats } from "./driverStats";
import { DriverJson } from "./gameData";

export class Driver {
  id: string;
  name: string;
  sprite: SpriteDescriptor;
  //sprites: { [key: string]: SpriteDescriptor };
  mainColor: string;
  mainBackground: string;
  /** Views all around (360°) in the sprite sheet, 0: none (only the back) */
  turntable: number;
  stats: DriverStats;
  /** Livery chosen in the garage: CSS filter chain recoloring the kart, null: none */
  livery: string | null;

  constructor(o: Partial<Driver>) {
    this.id = o.id;
    this.name = o.name;
    this.sprite = o.sprite;
    this.mainColor = o.mainColor;
    this.mainBackground = o.mainBackground;
    this.turntable = o.turntable ?? 0;
    this.stats = o.stats;
    this.livery = o.livery ?? null;
  }

  public static fromJson(jsonDriver: DriverJson) {
    return new Driver({
      ...jsonDriver,
      sprite: { url: jsonDriver.sprite, mat: null },
      stats: DriverStats.fromJson(jsonDriver.stats),
    });
  }
}
