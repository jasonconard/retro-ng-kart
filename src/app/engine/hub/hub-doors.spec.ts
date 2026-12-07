import { DOOR_REACH, HubDoors } from "./hub-doors";
import { IslandSite } from "./island";

const SITES: IslandSite[] = [
  { id: "village", name: "Village", kind: "village", x: 0, y: 0, h: 0 },
  {
    id: "rooftop-arena",
    name: "Toit Néon",
    kind: "arena",
    x: 500,
    y: 500,
    h: 300,
    doors: [
      { x: 100, y: 100, toX: 500, toY: 520, rotation: 90 },
      { x: 540, y: 520, toX: 100, toY: 170, rotation: 0 },
    ],
  },
];

describe("HubDoors", () => {
  it("finds a door within its reach only", () => {
    const doors = new HubDoors(SITES);
    expect(doors.at(100, 100 + DOOR_REACH - 1)?.toX).toBe(500);
    expect(doors.at(100, 100 + DOOR_REACH + 1)).toBeNull();
    expect(new HubDoors([SITES[0]]).at(100, 100)).toBeNull();
  });

  it("takes the kart when it drives onto a door, once", () => {
    const doors = new HubDoors(SITES);
    expect(doors.entered(100, 160)).toBeNull();
    const door = doors.entered(100, 105);
    expect(door?.toY).toBe(520);
    expect(doors.entered(101, 104)).toBeNull();
    expect(doors.entered(100, 160)).toBeNull();
    expect(doors.entered(100, 105)).toBe(door);
  });

  it("does not take a kart put on a door", () => {
    const doors = new HubDoors(SITES);
    doors.placed(540, 520);
    expect(doors.entered(541, 520)).toBeNull();
    expect(doors.entered(600, 600)).toBeNull();
    expect(doors.entered(541, 520)?.toX).toBe(100);
  });
});
