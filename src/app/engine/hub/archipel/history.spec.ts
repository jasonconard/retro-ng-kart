import { History } from "./history";

describe("annuler et refaire", () => {
  it("revient en arrière et repart en avant", () => {
    const history = new History("a");
    expect(history.canUndo).toBe(false);
    expect(history.undo()).toBe("a");
    history.push("b");
    history.push("c");
    expect(history.undo()).toBe("b");
    expect(history.undo()).toBe("a");
    expect(history.canUndo).toBe(false);
    expect(history.redo()).toBe("b");
    expect(history.state).toBe("b");
  });

  it("oublie ce qui était annulé dès qu'on pose autre chose", () => {
    const history = new History(1);
    history.push(2);
    history.undo();
    history.push(3);
    expect(history.canRedo).toBe(false);
    expect(history.redo()).toBe(3);
    expect(history.undo()).toBe(1);
  });

  it("garde cent pas", () => {
    const history = new History(0);
    for (let k = 1; k <= 150; k++) {
      history.push(k);
    }
    let steps = 0;
    while (history.canUndo) {
      history.undo();
      steps++;
    }
    expect(steps).toBe(100);
    expect(history.state).toBe(50);
  });
});
