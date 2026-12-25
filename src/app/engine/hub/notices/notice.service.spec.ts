import { TestBed } from "@angular/core/testing";
import { COMPACT_TIME, NOTICE_TIME, NoticeService } from "./notice.service";

describe("La pile de notifications", () => {
  let notices: NoticeService;
  const discovery = (name: string) =>
    notices.push({
      kind: "place",
      eyebrow: "Lieu découvert",
      name,
      waiting: `Lieu : ${name}`,
    });
  const success = (name: string) =>
    notices.push({
      kind: "success",
      eyebrow: "Succès débloqué",
      name,
      waiting: `Succès : ${name}`,
      gain: 50,
    });
  const names = () => notices.shown().map((notice) => notice.name);

  beforeEach(() => {
    vi.useFakeTimers();
    notices = TestBed.inject(NoticeService);
  });

  afterEach(() => {
    notices.clear();
    vi.useRealTimers();
  });

  it("shows two cards at most, the newest above, the next one waiting", () => {
    discovery("A");
    discovery("B");
    discovery("C");
    discovery("D");
    expect(names()).toEqual(["B", "A"]);
    expect(notices.waiting()?.waiting).toBe("Lieu : C");
    expect(notices.waitingCount()).toBe(2);
  });

  it("keeps each card 4 s, then the next one comes in", () => {
    expect(NOTICE_TIME).toBe(4000);
    discovery("A");
    discovery("B");
    discovery("C");
    vi.advanceTimersByTime(NOTICE_TIME - 1);
    expect(names()).toEqual(["B", "A"]);
    vi.advanceTimersByTime(1);
    expect(names()).toEqual(["C"]);
    expect(notices.waiting()).toBeNull();
    vi.advanceTimersByTime(NOTICE_TIME);
    expect(names()).toEqual([]);
  });

  it("on a touch screen: one card at a time, 2 s each", () => {
    notices.compact.set(true);
    discovery("A");
    discovery("B");
    discovery("C");
    expect(names()).toEqual(["A"]);
    vi.advanceTimersByTime(COMPACT_TIME);
    expect(names()).toEqual(["B"]);
    vi.advanceTimersByTime(COMPACT_TIME);
    expect(names()).toEqual(["C"]);
    vi.advanceTimersByTime(COMPACT_TIME);
    expect(names()).toEqual([]);
  });

  it("puts a success before the discoveries", () => {
    discovery("A");
    success("Berger");
    expect(names()).toEqual(["Berger", "A"]);
    discovery("B");
    discovery("C");
    success("Pêcheur");
    // (the success waits first, before the discoveries told before it)
    expect(notices.waiting()?.name).toBe("Pêcheur");
    vi.advanceTimersByTime(NOTICE_TIME);
    expect(names()).toEqual(["Pêcheur", "B"]);
  });

  it("stops the time under the pause, then goes on", () => {
    discovery("A");
    vi.advanceTimersByTime(1000);
    notices.setPaused(true);
    vi.advanceTimersByTime(10_000);
    expect(names()).toEqual(["A"]);
    notices.setPaused(false);
    vi.advanceTimersByTime(NOTICE_TIME - 1000 - 10);
    expect(names()).toEqual(["A"]);
    vi.advanceTimersByTime(20);
    expect(names()).toEqual([]);
  });

  it("tells the newest discovery shown (the pointer's)", () => {
    success("Berger");
    expect(notices.discovery()).toBeNull();
  });
});
