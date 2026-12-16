import { TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { GarageBoardComponent } from "./garage-board.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameMode } from "../../engine/models/rules";
import { AudioService } from "../../engine/services/audio.service";
import { KartShowroomComponent } from "../../menu/ui/kart-showroom.component";
import { SettingsService } from "../../shared/services/settings.service";
import { TYRES } from "../../menu/catalog";
import { DriverService } from "../../engine/services/driver.service";
import { DriverJson } from "../../engine/models/gameData";
import { node } from "../../engine/ai/testing/circuit-files";

async function drivers(): Promise<DriverJson[]> {
  const { fs } = await node();
  return (
    JSON.parse(fs.readFileSync("src/assets/json/gamedata.json", "utf8")) as {
      drivers: DriverJson[];
    }
  ).drivers;
}

@Component({ selector: "app-kart-showroom", template: "" })
class FakeShowroom {
  readonly look = input<unknown>();
  turn = vi.fn();
}

describe("GarageBoardComponent", () => {
  async function create() {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GarageBoardComponent],
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    })
      .overrideComponent(GarageBoardComponent, {
        remove: { imports: [KartShowroomComponent] },
        add: { imports: [FakeShowroom] },
      })
      .compileComponents();
    TestBed.inject(SettingsService).update({ language: "fr" });
    TestBed.inject(DriverService).loadDrivers(await drivers());
    const state = TestBed.inject(MenuStateService);
    state.mode.set(GameMode.hub);
    const fixture = TestBed.createComponent(GarageBoardComponent);
    await fixture.whenStable();
    return { fixture, state, board: fixture.componentInstance };
  }

  it("shows the pilots, the parts and the stats", async () => {
    const { fixture, state } = await create();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll(".cell").length).toBe(
      fixture.componentInstance.drivers().length
    );
    // (the vehicle, the tyres, the accessory, the cylinder class, the effects)
    expect(el.querySelectorAll(".part").length).toBe(5);
    expect(el.querySelectorAll(".stat").length).toBe(6);
    expect(el.textContent).toContain(state.driver().name);
  });

  it("opens phones on the pilots, a tap on one choosing it", async () => {
    const { fixture, state, board } = await create();
    const el: HTMLElement = fixture.nativeElement;
    expect(board.sub()).toBe("pilot");
    expect(el.querySelector(".board")!.getAttribute("data-sub")).toBe("pilot");
    const other = board.drivers().find((d) => d.id !== state.driver().id)!;
    el.querySelector<HTMLButtonElement>(
      `.cell[aria-label="${other.name}"]`
    )!.click();
    await fixture.whenStable();
    expect(state.driver().id).toBe(other.id);
  });

  it("changes a part with the arrows and moves between the lines", async () => {
    const { fixture, state, board } = await create();
    board.row.set("tyres");
    const before = state.tyres().id;
    expect(
      board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }))
    ).toBe(true);
    await fixture.whenStable();
    expect(state.tyres().id).not.toBe(before);
    const index = TYRES.findIndex((t) => t.id === state.tyres().id);
    expect(fixture.nativeElement.textContent).toContain(
      `${index + 1}/${TYRES.length}`
    );

    board.onKey(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(board.row()).toBe("vehicle");
  });

  it("changes the pilot from its line, and opens the effects", async () => {
    const { fixture, state, board } = await create();
    const first = state.driver().id;
    board.row.set("pilot");
    board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(state.driver().id).not.toBe(first);

    board.row.set("custom");
    board.onKey(new KeyboardEvent("keydown", { key: "Enter" }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".fx")).not.toBeNull();
    board.onKey(new KeyboardEvent("keydown", { key: "Escape" }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".fx")).toBeNull();
  });

  it("the pilot first, Enter to the vehicle, Escape back", async () => {
    const { board, state } = await create();
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    expect(board.row()).toBe("pilot");
    const drivers = board.drivers();
    state.selectDriver(drivers[0]);
    key("ArrowDown");
    // (a row down: 4 pilots further)
    expect(drivers.findIndex((d) => d.id === state.driver().id)).toBe(4);
    key("Enter");
    expect(board.row()).toBe("vehicle");
    // (the vehicle's top: ↑ stays, Escape goes back)
    key("ArrowUp");
    expect(board.row()).toBe("vehicle");
    expect(key("Escape")).toBe(true);
    expect(board.row()).toBe("pilot");
    // (on the pilot, Escape is the host's)
    expect(key("Escape")).toBe(false);
  });

  it("works the effects' window with the keys", async () => {
    const { fixture, state, board } = await create();
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    board.row.set("custom");
    key("Enter");
    await fixture.whenStable();
    const first = board.effects[0].id;
    const on = state.effects()[first].on;
    key("Enter");
    expect(state.effects()[first].on).toBe(!on);
    const color = state.effects()[first].color;
    key("ArrowRight");
    expect(state.effects()[first].color).not.toBe(color);
    expect(state.effects()[first].on).toBe(true);
    key("ArrowDown");
    expect(board.fxIndex()).toBe(1);
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelectorAll(".fx-row")[1].classList
    ).toContain("focus");
    for (let i = 0; i < board.effects.length; i++) {
      key("ArrowDown");
    }
    key("Enter");
    await fixture.whenStable();
    expect(board.effectsOpen()).toBe(false);
  });

  it("sets the cylinder class from its line in the vehicle", async () => {
    const { fixture, state, board } = await create();
    state.difficultyId.set("cc100");
    board.row.set("cc");
    board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(state.difficultyId()).toBe("cc150");
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("150cc · Turbo");
  });
});
