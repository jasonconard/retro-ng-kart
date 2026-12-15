import { TestBed } from "@angular/core/testing";
import { DriverCellComponent } from "./driver-cell.component";
import { Driver } from "../../../engine/models/driver";

function driver(turntable: number): Driver {
  return new Driver({
    id: "test",
    name: "Test",
    sprite: { url: "sprite.png", mat: null },
    mainBackground: "bg.png",
    turntable,
  });
}

describe("DriverCellComponent", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function create(turntable: number, selected: boolean) {
    const fixture = TestBed.createComponent(DriverCellComponent);
    fixture.componentRef.setInput("driver", driver(turntable));
    fixture.componentRef.setInput("selected", selected);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it("shows the driver from the front (first view, row 4) when not selected", () => {
    const cell = create(32, false);
    vi.advanceTimersByTime(1000);
    expect(cell.spritePosition()).toBe("0px -512px");
  });

  it("turns all around when selected: 32 views in 4 s, 8 per row", () => {
    const cell = create(32, true);
    vi.advanceTimersByTime(125 * 9);
    // view 9: second row of views, second column
    expect(cell.spritePosition()).toBe("-128px -640px");
    vi.advanceTimersByTime(125 * 23);
    // a whole turn: back to the front
    expect(cell.spritePosition()).toBe("0px -512px");
  });

  it("keeps the back views without the views all around", () => {
    const cell = create(0, true);
    expect(cell.spritePosition()).toBe("-256px 0");
    vi.advanceTimersByTime(200);
    expect(cell.spritePosition()).toBe("-128px 0");
  });
});
