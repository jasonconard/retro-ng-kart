/**
 * What the kart physics reads of the ground under it. The circuits answer from their
 * images (CircuitService, the default); the hub's island answers from its tiles.
 */
export interface TerrainProvider {
  /** Speed factor of the ground (1 = road); <= 0.05 is a wall */
  ground(x: number, y: number): number;
  /** Water (or lava): the karts fall in */
  isWater(x: number, y: number): boolean;
  /** The ground's height (map pixels) */
  heightAt(x: number, y: number): number;
  /**
   * The ground's height as the karts drive it (their slopes, cliffs, take-offs), the
   * city's sidewalks left out: a kerb is no cliff (none: heightAt)
   */
  rideAt?(x: number, y: number): number;
  /** The city's sidewalk over `rideAt` at (x, y) (px): the kart climbs it gently */
  curbAt?(x: number, y: number): number;
  /** Cliffs going up block the karts */
  readonly ledges?: boolean;
  /**
   * A kart at height `h` (map px) over a wall at (x, y) clears it: a prop's solid
   * lower than it (the hub's island), the kart jumping over it
   */
  passOver?(x: number, y: number, h: number): boolean;
  /**
   * The highest top (map px) of the props' solids at (x, y) (-Infinity: none): a
   * kart coming down onto one stands on it
   */
  solidTop?(x: number, y: number): number;
  /** The ground's speed factor at (x, y) under the props' solids (as `ground`) */
  groundUnderProps?(x: number, y: number): number;
  /** 0..1 grip of the weather (1: dry) */
  readonly grip?: number;
  /** 0..1 grip of the ground itself (1: dry; less on ice, in the shallows) */
  gripAt?(x: number, y: number): number;
  /** In shallow water the kart drives through: its depth share (> 0), else 0 */
  wadeAt?(x: number, y: number): number;
  /**
   * In liquid water, shallow or deep: its depth share (> 0: the shallows up to 1, the
   * deep water up to 2), else 0 (the land, the ice, the lava): the kart sinks to it
   * (RacerService.sink)
   */
  waterDepth?(x: number, y: number): number;
}
