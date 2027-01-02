import { DRAWN_COURSES } from "./challenge-courses";
import { growsInCourse } from "./course-clearings";

describe("les abords des obstacles des défis", () => {
  const jump = DRAWN_COURSES.bambou!.jump!;

  it("aucune plante dans un tremplin ni sur une cible, les autres restent", () => {
    const [ax, ay] = jump.ramp.a;
    const [bx, by] = jump.ramp.b;
    const middle = [(ax + bx) / 2, (ay + by) / 2] as const;
    expect(growsInCourse("bamboo", ...middle)).toBe(true);
    expect(growsInCourse("fern", jump.targets[1].x, jump.targets[1].y)).toBe(
      true
    );
    expect(growsInCourse("bamboo", middle[0] - 90, middle[1])).toBe(false);
  });

  it("le décor posé à la main n'est jamais retiré", () => {
    const { x, y } = jump.targets[0];
    for (const type of ["roadlight", "temple", "hintstele", "villager"]) {
      expect(growsInCourse(type, x, y)).toBe(false);
    }
  });
});
