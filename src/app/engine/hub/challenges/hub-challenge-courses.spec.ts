import { Mesh, Scene } from "three";
import { describe, expect, it } from "vitest";
import { CHALLENGES } from "./challenge-catalog";
import type { ChallengeMarks } from "./challenge.service";
import { HubChallengeCourses } from "./hub-challenge-courses";

/** Les maillages d'un parcours, par son nom */
interface Course {
  id: string;
  x: number;
  y: number;
  running: boolean;
  mesh: Mesh | null;
}

describe("les parcours des défis sur l'île", () => {
  it("montrent leurs portes pendant leur défi seulement ; tremplins et panneaux restent", () => {
    const view = new HubChallengeCourses(
      new Scene(),
      () => 0,
      () => true
    );
    const courses = (view as unknown as { courses: Course[] }).courses;
    const played = CHALLENGES.filter(({ id }) =>
      courses.some((course) => course.id === id)
    );
    expect(played.length).toBeGreaterThan(30);
    for (const challenge of played) {
      const own = courses.find(({ id }) => id === challenge.id)!;
      expect(own.running, challenge.id).toBe(true);
      const { x, y } = own;
      // (en balade, juste à côté : aucune porte d'aucun défi)
      view.update(0, x, y, null);
      expect(
        courses.filter((c) => c.running && c.mesh?.visible).map(({ id }) => id)
      ).toEqual([]);
      const marks = { challenge, next: 0, ghost: null, theme: null };
      view.update(0, x, y, marks as unknown as ChallengeMarks);
      expect(
        courses.filter((c) => c.running && c.mesh?.visible).map(({ id }) => id),
        challenge.id
      ).toEqual(own.mesh ? [challenge.id] : []);
    }
    for (const course of courses.filter(({ id }) =>
      /^(rampe|panneau)-/.test(id)
    )) {
      view.update(0, course.x, course.y, null);
      expect(course.mesh?.visible, course.id).toBe(true);
    }
    view.dispose();
  });
});
