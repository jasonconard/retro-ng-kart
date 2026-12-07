import { IslandDoor, IslandSite } from "./island";

/** A door takes the kart when it drives within this distance of it (map px) */
export const DOOR_REACH = 18;

/**
 * The sites' doors (Toit Néon's tower: its main door at its foot takes the kart up
 * onto its deck, its stairwell's door takes it back down in front of the main door;
 * tools/hub/circuits.py ROOF_SPIRE). A door takes the kart only when it drives onto
 * it (not while it stays there, nor where it arrives: never on a door).
 */
export class HubDoors {
  private readonly doors: IslandDoor[];
  /** The door the kart is on (it took it there, or it was put there) */
  private on: IslandDoor | null = null;

  constructor(sites: readonly IslandSite[]) {
    this.doors = sites.flatMap((site) => site.doors ?? []);
  }

  /** The door at (x, y) (map px), if any */
  at(x: number, y: number): IslandDoor | null {
    return (
      this.doors.find(
        (door) => Math.hypot(door.x - x, door.y - y) < DOOR_REACH
      ) ?? null
    );
  }

  /**
   * The kart at (x, y): the door it has just driven onto (to take it where it leads),
   * null otherwise
   */
  entered(x: number, y: number): IslandDoor | null {
    const door = this.at(x, y);
    const entered = door && door !== this.on ? door : null;
    this.on = door;
    return entered;
  }

  /** The kart put somewhere (a door, a teleport): no door taken there at once */
  placed(x: number, y: number) {
    this.on = this.at(x, y);
  }
}
