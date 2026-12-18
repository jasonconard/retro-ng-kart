import { noticeSound } from "./notice-sounds";
import { NoticeService } from "./notice.service";
import { TestBed } from "@angular/core/testing";

describe("notice sounds", () => {
  it("a place, the notebook, a success; none for a boss", () => {
    expect(
      noticeSound({ kind: "place", eyebrow: "Lieu découvert" })?.url
    ).toContain("place");
    expect(
      noticeSound({ kind: "place", eyebrow: "Nouveau tampon !" })?.url
    ).toContain("notebook");
    expect(
      noticeSound({ kind: "species", eyebrow: "Animal découvert" })?.url
    ).toContain("notebook");
    expect(
      noticeSound({ kind: "success", eyebrow: "Succès débloqué" })?.url
    ).toContain("unlock");
    expect(noticeSound({ kind: "boss", eyebrow: "Boss" })).toBeNull();
  });

  it("heard as each card shows, once (not again after the pause)", () => {
    vi.useFakeTimers();
    const notices = TestBed.inject(NoticeService);
    const heard: string[] = [];
    notices.onShown = (n) => heard.push(n.name);
    const card = {
      kind: "place" as const,
      eyebrow: "Lieu découvert",
      waiting: "",
    };
    notices.push({ ...card, name: "a" });
    notices.push({ ...card, name: "b" });
    notices.push({ ...card, name: "c" });
    expect(heard).toEqual(["a", "b"]);
    notices.setPaused(true);
    notices.setPaused(false);
    expect(heard).toEqual(["a", "b"]);
    vi.advanceTimersByTime(5000);
    expect(heard).toEqual(["a", "b", "c"]);
    vi.useRealTimers();
  });
});
