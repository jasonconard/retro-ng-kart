import { PerspectiveCamera, Vector3 } from "three";
import {
  TALK_SWITCH,
  HubTalk,
  TALK_FAR,
  TALK_NEAR,
  talkInSight,
  talkScreen,
} from "./hub-talk";
import { IslandNpc, SOLID_PROPS } from "./island";
import { propModel, VILLAGER } from "./hub-props";

const BRUMAIRE: IslandNpc = {
  id: "brumaire",
  name: "Vieux Brumaire",
  x: 1000,
  y: 1000,
  head: 21.6,
  view: [1000, 1130],
  lines: ["Je crois que ça va être brumeux cette nuit…", "Bonne route !"],
};
const BOULON: IslandNpc = {
  id: "boulon",
  name: "Boulon",
  x: 5000,
  y: 1000,
  head: 22.5,
  view: [5120, 1000],
  lines: ["Attention, la lave monte toutes les vingt secondes !"],
};

const CANVAS = { left: 10, top: 20, width: 844, height: 390 };

/** A camera at `eye` (world) looking at `at` (z up, as the hub's) */
function camera(eye: Vector3, at: Vector3): PerspectiveCamera {
  const cam = new PerspectiveCamera(60, CANVAS.width / CANVAS.height, 1, 5000);
  cam.up.set(0, 0, 1);
  cam.position.copy(eye);
  cam.lookAt(at);
  cam.updateMatrixWorld();
  return cam;
}

describe("hub-talk: the talking characters' bubble", () => {
  it("projects a point before the camera onto the canvas, none behind it", () => {
    const head = new Vector3(0, 0, 20);
    const cam = camera(new Vector3(0, -200, 40), head);
    const out = { x: 0, y: 0 };
    const at = talkScreen(head, cam, CANVAS, out);
    expect(at).not.toBeNull();
    // (looked at: the canvas' middle)
    expect(out.x).toBeCloseTo(CANVAS.left + CANVAS.width / 2, 3);
    expect(out.y).toBeCloseTo(CANVAS.top + CANVAS.height / 2, 3);
    // (higher in the world: higher on the screen)
    const above = { x: 0, y: 0 };
    talkScreen(new Vector3(0, 0, 40), cam, CANVAS, above);
    expect(above.y).toBeLessThan(out.y);
    // (behind the camera, far off to the side: none)
    expect(talkScreen(new Vector3(0, -400, 40), cam, CANVAS, out)).toBeNull();
    expect(talkScreen(new Vector3(600, 0, 20), cam, CANVAS, out)).toBeNull();
  });

  it("hides a head behind a hill", () => {
    const eye = new Vector3(0, 0, 30);
    const head = new Vector3(200, 0, 30);
    expect(talkInSight(eye, head, () => 0)).toBe(true);
    // (a ridge half way: world x 100 is map x 100)
    const ridge = (x: number) => (Math.abs(x - 100) < 15 ? 60 : 0);
    expect(talkInSight(eye, head, ridge)).toBe(false);
  });

  it("appears near the character, stays in the gap, fades out beyond", () => {
    const talk = new HubTalk([BRUMAIRE, BOULON]);
    const seen = () => true;
    expect(talk.update(1000, 1000 + TALK_NEAR + 20, false, seen)).toBeNull();
    const near = talk.update(1000, 1000 + TALK_NEAR - 10, false, seen);
    expect(near?.npc.id).toBe("brumaire");
    expect(near?.on).toBe(true);
    expect(near?.line).toBe(BRUMAIRE.lines[0]);
    // (the same object while nothing changes: no signal set)
    expect(talk.update(1000, 1000 + TALK_NEAR - 5, false, seen)).toBe(near);
    // (in the gap between the two distances: still on)
    expect(
      talk.update(1000, 1000 + (TALK_NEAR + TALK_FAR) / 2, false, seen)?.on
    ).toBe(true);
    // (beyond: fading out, the same character and line)
    const gone = talk.update(1000, 1000 + TALK_FAR + 5, false, seen);
    expect(gone?.on).toBe(false);
    expect(gone?.npc.id).toBe("brumaire");
    // (near again: his next line)
    expect(talk.update(1000, 1100, false, seen)?.line).toBe(BRUMAIRE.lines[1]);
    // (elsewhere: the other character)
    expect(talk.update(5050, 1000, false, seen)?.npc.id).toBe("boulon");
  });

  it("gives the bubble to a neighbour much nearer than the one speaking (the hamlet)", () => {
    const greeter = { ...BRUMAIRE, id: "greeter", x: 1000, y: 1000 };
    const fisher = { ...BOULON, id: "fisher", x: 1170, y: 1000 };
    const talk = new HubTalk([greeter, fisher]);
    const seen = () => true;
    expect(talk.update(1000, 1050, false, seen)?.npc.id).toBe("greeter");
    // (half way: still the greeter, no flicker between the two)
    expect(talk.update(1085, 1050, false, seen)?.npc.id).toBe("greeter");
    // (by the fisher, the greeter still within TALK_FAR: the fisher speaks)
    expect(talk.update(1160, 1020, false, seen)?.npc.id).toBe("fisher");
    expect(TALK_SWITCH).toBeGreaterThan(0);
    // (the fisher out of sight, the greeter in it: the greeter speaks again)
    const out = talk.update(1120, 1020, false, (npc) => npc.id === "greeter");
    expect(out?.npc.id).toBe("greeter");
    expect(out?.on).toBe(true);
  });

  it("stays off while the head is out of the screen or out of sight", () => {
    const talk = new HubTalk([BRUMAIRE]);
    let visible = false;
    const seen = () => visible;
    expect(talk.update(1000, 1100, false, seen)?.on).toBe(false);
    visible = true;
    expect(talk.update(1000, 1100, false, seen)?.on).toBe(true);
  });

  it("is hidden in a race, the pause, the cinema view", () => {
    const talk = new HubTalk([BRUMAIRE]);
    const seen = vi.fn(() => true);
    expect(talk.update(1000, 1050, true, seen)).toBeNull();
    expect(seen).not.toHaveBeenCalled();
    expect(talk.update(1000, 1050, false, seen)?.on).toBe(true);
    // (a race starting next to him: off at once)
    expect(talk.update(1000, 1050, true, seen)?.on).toBe(false);
  });

  it("draws Vieux Brumaire light, poorer afar, solid", () => {
    const near = propModel("villager");
    const far = propModel("villager", true);
    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    const triangles = (near?.getAttribute("position").count ?? 0) / 3;
    const farTriangles = (far?.getAttribute("position").count ?? 0) / 3;
    expect(triangles).toBeLessThan(500);
    expect(farTriangles).toBeLessThan(triangles / 2);
    // (his hat's tip: the bubble's anchor, tools/hub/npcs.py VILLAGER_TOP)
    near?.computeBoundingBox();
    expect(near?.boundingBox?.max.z ?? 0).toBeCloseTo(VILLAGER.top, 1);
    expect(SOLID_PROPS["villager"]).toBeGreaterThan(1);
  });
});

describe("hub-talk: lines that change (the prelude's mentor)", () => {
  it("says the lines given for a character, from their first one when they change", () => {
    let lines = ["un", "deux"];
    const talk = new HubTalk([BRUMAIRE], (npc) =>
      npc.id === BRUMAIRE.id ? lines : null
    );
    const say = () => {
      const shown = talk.update(BRUMAIRE.x, BRUMAIRE.y, false, () => true);
      talk.update(BRUMAIRE.x + 5000, BRUMAIRE.y, false, () => true);
      return shown?.line;
    };
    expect(say()).toBe("un");
    expect(say()).toBe("deux");
    lines = ["trois", "quatre"];
    expect(say()).toBe("trois");
  });

  it("says something else at once when its lines changed (refresh)", () => {
    let lines = ["Un balai a fui."];
    const talk = new HubTalk([BRUMAIRE], () => lines);
    const at = () =>
      talk.update(BRUMAIRE.x + 50, BRUMAIRE.y, false, () => true);
    expect(at()).toMatchObject({ line: "Un balai a fui.", on: true });
    lines = ["Merci !"];
    expect(at()?.line).toBe("Un balai a fui.");
    talk.refresh();
    expect(at()).toMatchObject({ line: "Merci !", on: true });
    // (the same bubble as long as nothing changes)
    expect(at()).toBe(at());
  });
});
