import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ARCHIPEL_STORAGE_KEY,
  newPlot,
  writeArchipel,
} from "../../../engine/hub/archipel/archipel-save";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { BARE, landOf } from "../../../engine/hub/archipel/land";
import { DECORS } from "../../../engine/hub/archipel/decor-catalog";
import { PAINTS, isEmpty } from "../../../engine/hub/archipel/paint";
import { Shape, newShape } from "../../../engine/hub/archipel/shapes";
import { ring } from "../../../engine/hub/archipel/testing/tracks";
import { CARNET_PLACES } from "../../../engine/hub/carnet/carnet-catalog";
import {
  CARNET_STORAGE_KEY,
  CarnetService,
} from "../../../engine/hub/carnet/carnet.service";
import { purse } from "../../../engine/hub/archipel/testing/purse";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { HubService } from "../../../engine/hub/hub.service";
import { AudioService } from "../../../engine/services/audio.service";
import {
  GamepadService,
  PAD,
  PadPress,
} from "../../../engine/services/gamepad.service";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelBuildComponent } from "./archipel-build.component";
import { BIOME_PLACE, biomeThumb } from "./land-catalog";

/** Une manette : ce qu'elle tient, ce qu'elle vient de presser */
function fakePad() {
  const buttons: boolean[] = Array.from({ length: 17 }, () => false);
  const presses = new Subject<PadPress>();
  return {
    buttons,
    press: (button: number) => {
      buttons[button] = true;
      presses.next({ button, driving: false });
    },
    service: {
      active: signal(false),
      pressed$: presses,
      snapshot: () => ({ buttons, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 }),
    },
  };
}

/**
 * L'écran ouvert sur une île sans three.js : l'image a 2 000 px de côté, un pixel pour
 * un px de l'île, son milieu au milieu
 */
async function open(tab: "relief" | "biomes" | "decor", shapes: Shape[] = []) {
  localStorage.setItem(
    ARCHIPEL_STORAGE_KEY,
    writeArchipel([{ ...newPlot("Mon île"), pieces: ring(), shapes }])
  );
  const view = { x: 0, y: 0, yaw: 0, pitch: 0, distance: 0 };
  const archipel = {
    base: { x: 0, y: 0, h: 12 },
    view: { ...view, turn: vi.fn(), zoom: vi.fn() },
    land: landOf(BARE),
    course: null,
    setTrack: vi.fn(),
    hold: vi.fn(),
    choose: vi.fn(),
    holdShape: vi.fn(),
    chooseShape: vi.fn(),
    brushAt: vi.fn(),
    showLevels: vi.fn(),
    holdDecor: vi.fn(),
    chooseDecor: vi.fn(),
    prepareRace: vi.fn(() => true),
    ends: vi.fn(),
    drag: vi.fn(),
    seen: vi.fn(() => true),
    aim: vi.fn((x: number, y: number) => () => ({ x: x * 1000, y: -y * 1000 })),
  };
  const pad = fakePad();
  const play = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: ChallengeService, useValue: purse() },
      {
        provide: HubService,
        useValue: {
          archipel,
          onArchipel: null,
          startBuilding: vi.fn(async () => true),
          stopBuilding: vi.fn(),
          ownPlots: vi.fn(),
          setPlotLand: vi.fn(),
          setPlotDecor: vi.fn(),
        },
      },
      {
        provide: AudioService,
        useValue: { setSound: () => undefined, setVolumes: () => undefined },
      },
      {
        provide: MenuSfxService,
        useValue: { play, setOverlay: () => undefined },
      },
      { provide: GamepadService, useValue: pad.service },
    ],
  });
  TestBed.inject(I18nService).setLanguage("fr");
  const service = TestBed.inject(ArchipelService);
  await service.open();
  service.setTab(tab);
  const fixture = TestBed.createComponent(ArchipelBuildComponent);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const sky = element.querySelector<HTMLElement>(".sky");
  vi.spyOn(sky, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 2000, 2000)
  );
  const point = (
    type: string,
    x: number,
    y: number,
    init: PointerEventInit = {}
  ) =>
    sky.dispatchEvent(
      new PointerEvent(`pointer${type}`, {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 1000 + x,
        clientY: 1000 + y,
        bubbles: true,
        ...init,
      })
    );
  return { archipel, element, fixture, pad, play, point, service };
}

/** Les étapes à annuler, de la plus récente à la première */
function steps(service: ArchipelService): number {
  let count = 0;
  while (service.canUndo()) {
    service.undo();
    count++;
  }
  return count;
}

const texts = (element: HTMLElement, selector: string) =>
  [...element.querySelectorAll(selector)].map((one) =>
    one.textContent.trim().replace(/\s+/g, " ")
  );

const hill = () => newShape("hill", 0, 0, 1);

describe("le relief et les biomes de l'île construite", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("passe d'un onglet à l'autre, au clic et à la manette", async () => {
    const { element, fixture, pad, service } = await open("relief");
    const [relief, biomes, track] =
      element.querySelectorAll<HTMLButtonElement>(".tab");
    expect(relief.getAttribute("aria-current")).toBe("page");
    expect(element.querySelectorAll(".piece")).toHaveLength(10);
    track.click();
    await fixture.whenStable();
    expect(service.tab()).toBe("track");
    expect(element.querySelector(".circuit")).not.toBeNull();
    pad.press(PAD.RB);
    expect(service.tab()).toBe("decor");
    pad.press(PAD.RB);
    expect(service.tab()).toBe("relief");
    pad.press(PAD.LB);
    pad.press(PAD.LB);
    expect(service.tab()).toBe("track");
    pad.press(PAD.LB);
    await fixture.whenStable();
    expect(biomes.getAttribute("aria-current")).toBe("page");
    expect(texts(element, ".tools button")).toEqual([
      "Pinceau",
      "Remplir",
      "Pipette",
      "Lisser",
    ]);
  });

  it("pose une forme, puis la règle d'un curseur : une seule étape de plus", async () => {
    const { element, fixture, point, service } = await open("relief");
    expect(texts(element, ".settings .eyebrow")).toEqual(["Prochaine forme"]);
    element.querySelectorAll<HTMLElement>(".piece")[2].click();
    point("down", 200, 100);
    point("up", 200, 100);
    await fixture.whenStable();
    expect(service.land.chosen()).toMatchObject({
      kind: "plateau",
      x: expect.closeTo(200, 3),
    });
    expect(texts(element, ".settings .head > *")).toEqual([
      "Forme choisie",
      "Plateau",
    ]);
    const [height] = element.querySelectorAll<HTMLInputElement>("label input");
    height.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    for (const value of ["20", "25", "30"]) {
      height.value = value;
      height.dispatchEvent(new Event("input"));
      await fixture.whenStable();
    }
    expect(texts(element, "label b")[0]).toBe("30 m");
    expect(service.land.chosen()?.height).toBe(90);
    document.dispatchEvent(new PointerEvent("pointerup"));
    height.dispatchEvent(new Event("change"));
    expect(service.land.chosen()?.height).toBe(90);
    service.undo();
    expect(service.land.shapes()[0].height).toBe(42);
    expect(steps(service)).toBe(1);
  });

  it("nomme les curseurs d'après la forme : une rivière, un lac sans hauteur", async () => {
    const { element, fixture } = await open("relief");
    const pieces = element.querySelectorAll<HTMLElement>(".piece");
    pieces[8].click();
    await fixture.whenStable();
    expect(texts(element, "label span")).toEqual([
      "Largeur",
      "Longueur",
      "Rondeur",
    ]);
    pieces[7].click();
    await fixture.whenStable();
    expect(texts(element, "label span")).toEqual(["Largeur", "Rondeur"]);
  });

  it("dit pourquoi une forme ne se pose pas là", async () => {
    const { element, fixture, play, point, service } = await open("relief");
    point("down", 980, 0, { pointerType: "touch" });
    point("up", 980, 0, { pointerType: "touch" });
    await fixture.whenStable();
    expect(service.land.shapes()).toHaveLength(0);
    expect(texts(element, ".fault")).toEqual([
      "Le milieu d'une forme reste à terre.",
    ]);
    expect(play).toHaveBeenLastCalledWith("back");
  });

  it("déplace la forme sous le doigt ; à côté, et au bouton du milieu, glisse la vue", async () => {
    const { archipel, point, service } = await open("relief", [hill()]);
    service.land.setReliefTool("pick");
    point("down", 600, 0);
    point("move", 640, 0);
    point("up", 640, 0);
    expect(archipel.drag).toHaveBeenCalledTimes(1);
    point("down", 0, 0, { button: 1 });
    point("move", 40, 0);
    point("up", 40, 0);
    expect(archipel.drag).toHaveBeenCalledTimes(2);
    expect(service.canUndo()).toBe(false);
    point("down", 20, 0);
    point("move", 60, 0);
    point("move", 220, 0);
    point("up", 220, 0);
    expect(archipel.drag).toHaveBeenCalledTimes(2);
    expect(service.land.chosen()).toMatchObject({
      x: expect.closeTo(200, 3),
      y: expect.closeTo(0, 3),
    });
    expect(steps(service)).toBe(1);
  });

  it("peint d'un trait depuis le point de départ ; un deuxième doigt prend la vue", async () => {
    const { archipel, point, service } = await open("biomes");
    service.land.takePaint("beach");
    const touch = { pointerType: "touch" };
    point("down", -100, 0, touch);
    point("move", -60, 0, touch);
    point("move", 100, 0, touch);
    expect(isEmpty(service.land["host"].save().paint)).toBe(false);
    expect(service.canUndo()).toBe(false);
    const second = { ...touch, pointerId: 2 };
    point("down", 300, 0, second);
    expect(service.canUndo()).toBe(true);
    expect(archipel.drag).not.toHaveBeenCalled();
    point("move", 340, 0, second);
    expect(archipel.drag).toHaveBeenCalledTimes(1);
    expect(archipel.view.zoom).toHaveBeenCalledTimes(1);
    point("up", 340, 0, second);
    point("move", 200, 0, touch);
    point("up", 200, 0, touch);
    expect(steps(service)).toBe(1);
  });

  it("à la manette, A tenu peint pendant que la vue bouge, lâché garde le trait", async () => {
    const { archipel, pad, service } = await open("biomes");
    service.land.takePaint("beach");
    pad.service.active.set(true);
    const pull = vi.spyOn(service, "pull");
    pad.press(PAD.A);
    expect(service.canUndo()).toBe(false);
    archipel.view.x = 50;
    await vi.waitFor(() => expect(pull).toHaveBeenCalled());
    pad.buttons[PAD.A] = false;
    await vi.waitFor(() => expect(service.canUndo()).toBe(true));
    expect(steps(service)).toBe(1);
  });

  it("à la manette, L3 change d'outil, R3 retire ce qui est choisi, la croix l'élargit", async () => {
    const { fixture, pad, point, service } = await open("relief", [hill()]);
    const { land } = service;
    const tools = ["pick", "soften", "erase", "place"];
    for (const tool of tools) {
      pad.press(PAD.LS);
      expect(land.reliefTool()).toBe(tool);
    }
    const held = land.kind();
    pad.press(PAD.RIGHT);
    expect(land.kind()).not.toBe(held);
    pad.press(PAD.LS);
    point("down", 0, 0);
    point("up", 0, 0);
    await fixture.whenStable();
    expect(land.chosen()).not.toBeNull();
    const kind = land.kind();
    const { size } = land.shapes()[0];
    pad.press(PAD.RIGHT);
    expect(land.shapes()[0].size).toBeGreaterThan(size);
    expect(land.kind()).toBe(kind);
    pad.press(PAD.RS);
    expect(land.shapes()).toHaveLength(0);
  });

  it("à la manette, Y annule, Y tenu refait ; B quitte par son Échap, une seule fois", async () => {
    const { fixture, pad, service } = await open("relief", [hill()]);
    const page = fixture.componentInstance;
    const closed = vi.fn();
    page.closed.subscribe(closed);
    pad.service.active.set(true);
    service.land.reliefTool.set("pick");
    service.land.use(() => ({ x: 0, y: 0 }));
    service.land.removeChosen();
    expect(service.land.shapes()).toHaveLength(0);
    const frame = () => new Promise(requestAnimationFrame);
    pad.press(PAD.Y);
    pad.buttons[PAD.Y] = true;
    await frame();
    expect(service.land.shapes()).toHaveLength(0);
    pad.buttons[PAD.Y] = false;
    await vi.waitFor(() => expect(service.land.shapes()).toHaveLength(1));
    pad.buttons[PAD.Y] = true;
    pad.press(PAD.Y);
    await vi.waitFor(() => expect(service.land.shapes()).toHaveLength(0), 2000);
    // (relâché après : rien de plus)
    pad.buttons[PAD.Y] = false;
    await frame();
    await frame();
    expect(service.land.shapes()).toHaveLength(0);

    pad.press(PAD.B);
    expect(closed).not.toHaveBeenCalled();
    page.onKey({
      key: "Escape",
      code: "Escape",
      isTrusted: false,
      preventDefault: () => undefined,
    } as KeyboardEvent);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("à la manette, Select court, sauf si un ami attend sa réponse", async () => {
    const { fixture, pad, service } = await open("decor");
    service.setTab("track");
    await fixture.whenStable();
    Object.assign(service, { ready: () => true });
    const show = vi.spyOn(service, "show").mockImplementation(() => undefined);
    fixture.componentRef.setInput("called", true);
    pad.press(PAD.SELECT);
    expect(show).not.toHaveBeenCalled();
    fixture.componentRef.setInput("called", false);
    pad.press(PAD.SELECT);
    expect(show).toHaveBeenCalledExactlyOnceWith("race");
  });

  it("à la manette, R3 passe au style de piste suivant, à la variante suivante", async () => {
    const { fixture, pad, service } = await open("decor");
    const next = vi.spyOn(service.decor, "nextVariant");
    pad.press(PAD.RS);
    expect(next).toHaveBeenCalledTimes(1);
    service.setTab("track");
    await fixture.whenStable();
    const style = service.style();
    pad.press(PAD.RS);
    expect(service.style()).not.toBe(style);
  });

  it("les touches : la taille du pinceau, tourner, Échap d'abord sur ce qui est choisi", async () => {
    const { fixture, service } = await open("relief", [hill()]);
    const page = fixture.componentInstance;
    const closed = vi.fn();
    page.closed.subscribe(closed);
    const press = (key: string) =>
      page.onKey({
        key,
        code: /^\d$/.test(key) ? `Digit${key}` : key,
        isTrusted: true,
        preventDefault: () => undefined,
      } as KeyboardEvent);
    press("3");
    const { radius } = service.land.softBrush();
    press(".");
    expect(service.land.softBrush().radius).toBeGreaterThan(radius);
    press("2");
    service.land.use(() => ({ x: 0, y: 0 }));
    const { dir, height } = service.land.chosen();
    press("r");
    press("h");
    expect(service.land.chosen()).toMatchObject({
      dir: (dir + 15) % 360,
      height: height + 6,
    });
    press("Escape");
    expect(service.land.chosen()).toBeNull();
    expect(closed).not.toHaveBeenCalled();
    press("Escape");
    expect(closed).toHaveBeenCalledOnce();
  });

  it("les biomes pas encore découverts : grisés, comptés, nommés", async () => {
    const { element, fixture, service } = await open("biomes");
    expect(texts(element, ".families button")).toEqual([
      "Découverts · 2",
      `À découvrir · ${PAINTS.length - 2}`,
    ]);
    const tiles = [...element.querySelectorAll<HTMLButtonElement>(".piece")];
    expect(texts(element, ".piece")).toEqual([
      "Prairie",
      "Plage",
      "Sakura",
      "Neige",
    ]);
    expect(tiles.map(({ disabled }) => disabled)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    tiles[2].click();
    expect(service.land.paint()).toBe("meadow");
    tiles[1].click();
    expect(service.land.paint()).toBe("beach");
    expect(texts(element, ".hint p")).toEqual([
      "Explore les Collines sakura et les Sommets enneigés sur l'île principale pour peindre avec leurs couleurs.",
    ]);
    element.querySelectorAll<HTMLElement>(".families button")[1].click();
    await fixture.whenStable();
    expect(element.querySelectorAll(".piece")).toHaveLength(PAINTS.length - 2);
  });

  it("tout découvert : plus rien à découvrir", async () => {
    const places = Object.fromEntries(
      CARNET_PLACES.map(({ id }) => [id, { at: 1 }])
    );
    localStorage.setItem(CARNET_STORAGE_KEY, JSON.stringify({ places }));
    const { element } = await open("biomes");
    expect(TestBed.inject(CarnetService).places()).not.toEqual({});
    expect(texts(element, ".families button")).toEqual([
      `Découverts · ${PAINTS.length}`,
    ]);
    expect(element.querySelector(".hint")).toBeNull();
    expect(element.querySelector(".locked")).toBeNull();
  });

  it("montre chaque biome par la photo d'un de ses lieux", () => {
    for (const paint of PAINTS) {
      const place = CARNET_PLACES.find(({ id }) => id === BIOME_PLACE[paint]);
      expect(place?.biome, paint).toBe(paint);
    }
  });

  it("chaque biome a sa vignette, tirée de cette photo", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      existsSync(path: string): boolean;
    };
    for (const paint of PAINTS) {
      expect(fs.existsSync(`src/${biomeThumb(paint)}`), paint).toBe(true);
    }
  });

  it("le décor : les découverts d'abord, les autres sous leur cadenas", async () => {
    const { element } = await open("decor");
    expect(texts(element, ".tools button")).toEqual([
      "Poser",
      "Semer",
      "Choisir",
      "Effacer",
    ]);
    const tiles = [...element.querySelectorAll<HTMLButtonElement>(".piece")];
    expect(tiles).toHaveLength(DECORS.length);
    const locked = tiles.map(({ disabled }) => disabled);
    expect(locked.indexOf(true)).toBeGreaterThan(10);
    expect(locked.lastIndexOf(false)).toBe(locked.indexOf(true) - 1);
    expect(texts(element, ".piece.locked small")).toContain("Sakura");
    expect(texts(element, ".settings label")).toEqual([
      "Taille× 1",
      "Semer autour8 arbres",
    ]);
  });

  it("pose un décor sous la souris, le règle, le retire ; la jauge suit", async () => {
    const { element, fixture, play, point, service } = await open("decor");
    const tap = async (x: number, y: number) => {
      point("down", x, y);
      point("up", x, y);
      await fixture.whenStable();
    };
    await tap(0, 0);
    expect(play).toHaveBeenLastCalledWith("confirm");
    expect(texts(element, ".room b")).toEqual(["1 / 300", "1 / 40"]);
    // (sur la piste : non, et pourquoi)
    await tap(-256, -128);
    expect(texts(element, ".fault")).toEqual(["Trop près de la piste."]);
    // (sur l'arbre : il est choisi)
    await tap(0, 0);
    expect(texts(element, ".settings .eyebrow")).toEqual(["Décor choisi"]);
    const [size] =
      element.querySelectorAll<HTMLInputElement>("input[type=range]");
    size.dispatchEvent(new Event("pointerdown"));
    size.value = "130";
    size.dispatchEvent(new Event("input"));
    size.dispatchEvent(new Event("change"));
    document.dispatchEvent(new Event("pointerup"));
    await fixture.whenStable();
    expect(texts(element, ".settings label")[0]).toBe("Taille× 1,3");
    element.querySelector<HTMLButtonElement>(".chosen .remove").click();
    await fixture.whenStable();
    expect(texts(element, ".room b")).toEqual(["0 / 300", "0 / 40"]);
    expect(steps(service)).toBe(3);
  });

  it("sème en glissant, sans bouger la vue", async () => {
    const { archipel, element, fixture, point, service } = await open("decor");
    element.querySelectorAll<HTMLButtonElement>(".tools button")[1].click();
    await fixture.whenStable();
    point("down", 300, 400);
    point("move", 330, 400);
    point("move", 500, 400);
    point("up", 500, 400);
    await fixture.whenStable();
    expect(service.decor.decor().length).toBeGreaterThan(8);
    expect(archipel.drag).not.toHaveBeenCalled();
    expect(steps(service)).toBe(1);
  });
});
