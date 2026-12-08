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
  /** Cliffs going up block the karts */
  readonly ledges?: boolean;
  /** 0..1 grip of the weather (1: dry) */
  readonly grip?: number;
  /** 0..1 grip of the ground itself (1: dry; less on ice, in the shallows) */
  gripAt?(x: number, y: number): number;
  /** In shallow water the kart drives through: its depth share (> 0), else 0 */
  wadeAt?(x: number, y: number): number;
}
