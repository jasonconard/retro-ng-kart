import { KartSounds, KartState } from "./kart-sounds";

const STILL: KartState = {
  speed: 0,
  ground: null,
  airborne: false,
  airTicks: 0,
  trick: false,
  jumpStart: -1,
  wallHits: 0,
  scrapes: 0,
  miniTurbos: 0,
  hearts: 3,
  floating: false,
};
const FRAME = 1 / 60;

describe("les bruits du kart", () => {
  const ids = (sounds: KartSounds, state: Partial<KartState>, dt = FRAME) =>
    sounds.update({ ...STILL, ...state }, dt).map((shot) => shot.id);

  it("rien en arrivant, puis chaque chose une seule fois", () => {
    const sounds = new KartSounds(() => 0.5);
    expect(ids(sounds, { wallHits: 4, miniTurbos: 2 })).toEqual([]);
    expect(ids(sounds, { wallHits: 5, miniTurbos: 2 })).toEqual(["kart-mur"]);
    expect(ids(sounds, { wallHits: 5, miniTurbos: 3 })).toEqual([
      "kart-mini-turbo",
    ]);
    expect(ids(sounds, { wallHits: 5, miniTurbos: 3 })).toEqual([]);
    // (une autre course : les compteurs repartent de zéro)
    expect(ids(sounds, {})).toEqual([]);
  });

  it("deux murs coup sur coup : un seul bruit, plus fort quand on va vite", () => {
    const sounds = new KartSounds(() => 0.5);
    sounds.update({ ...STILL, speed: 1 }, FRAME);
    const [fast] = sounds.update({ ...STILL, wallHits: 1 }, FRAME);
    expect(fast.volume).toBe(1);
    expect(ids(sounds, { wallHits: 2 })).toEqual([]);
    const [slow] = sounds.update({ ...STILL, wallHits: 3 }, 1);
    expect(slow.volume).toBeLessThan(0.5);
  });

  it("l'atterrissage d'un vrai vol, la figure dès qu'elle part", () => {
    const sounds = new KartSounds(() => 0.5);
    ids(sounds, { airborne: true, airTicks: 4 });
    expect(ids(sounds, {})).toEqual([]);
    ids(sounds, { airborne: true, airTicks: 20 });
    const trick = { airborne: true, airTicks: 40, trick: true };
    expect(ids(sounds, trick)).toEqual(["kart-figure"]);
    expect(ids(sounds, trick)).toEqual([]);
    expect(ids(sounds, {})).toEqual(["kart-atterrit"]);
  });

  it("le saut, le cœur perdu, les bouées", () => {
    const sounds = new KartSounds(() => 0.5);
    ids(sounds, {});
    expect(ids(sounds, { jumpStart: 100 })).toEqual(["kart-saut"]);
    expect(ids(sounds, { hearts: 2 })).toEqual(["course-coeur"]);
    expect(ids(sounds, { hearts: 2, floating: true })).toEqual([
      "kart-bouee-gonfle",
    ]);
    expect(ids(sounds, { hearts: 2 })).toEqual(["kart-bouee-degonfle"]);
  });

  it("le sol roule selon la vitesse, change en fondu, se tait en l'air", () => {
    const sounds = new KartSounds();
    const roll = (state: Partial<KartState>, times = 60) => {
      for (let k = 0; k < times; k++) {
        sounds.update({ ...STILL, ...state }, FRAME);
      }
      return new Map(sounds.loops());
    };
    const slow = roll({ ground: "bois", speed: 0.2 }).get("sol-bois")!;
    const fast = roll({ ground: "bois", speed: 1 }).get("sol-bois")!;
    expect(fast.volume).toBeGreaterThan(slow.volume);
    expect(fast.rate).toBeGreaterThan(slow.rate);
    const change = roll({ ground: "sable", speed: 1 }, 2);
    expect([...change.keys()].sort()).toEqual(["sol-bois", "sol-sable"]);
    expect(roll({ ground: "sable", speed: 1, airborne: true }).size).toBe(0);
  });
});
