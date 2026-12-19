import {
  blurDrawn,
  BLUR_MIN,
  MotionBlur,
  motionBlurAmount,
} from "./motion-blur";
import { SpeedFx, SpeedRacer } from "../world/speed-fx";

function kart(bonus = 1): SpeedRacer {
  return { bonus, cometUntil: 0, elekUntil: 0, rainbowUntil: 0 };
}

describe("motion blur", () => {
  it("follows the boost, off with the setting or reduced motion", () => {
    expect(motionBlurAmount({ motionBlur: true }, 0.6, false)).toBe(0.6);
    expect(motionBlurAmount({ motionBlur: false }, 0.6, false)).toBe(0);
    expect(motionBlurAmount({ motionBlur: true }, 0.6, true)).toBe(0);
  });

  it("rises with a boost and falls back to exactly 0 after", () => {
    const fx = new SpeedFx();
    const racer = kart(1.8);
    for (let t = 0; t < 600; t += 16) {
      fx.update(racer, 16);
    }
    expect(fx.blur).toBeGreaterThan(0.5);
    racer.bonus = 1;
    for (let t = 0; t < 3000; t += 16) {
      fx.update(racer, 16);
    }
    expect(fx.blur).toBe(0);
  });

  it("draws straight to the screen when its strength is 0 (no pass)", () => {
    expect(blurDrawn(0)).toBe(false);
    expect(blurDrawn(BLUR_MIN / 2)).toBe(false);
    expect(blurDrawn(0.3)).toBe(true);
    const draw = vi.fn();
    const renderer = {
      setRenderTarget: vi.fn(),
      getRenderTarget: vi.fn(),
      getDrawingBufferSize: vi.fn(),
    };
    // (no three/webgpu needed: the pass is never touched at 0)
    const render = MotionBlur.prototype.render;
    render.call({} as MotionBlur, renderer as never, 0, draw);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(renderer.setRenderTarget).not.toHaveBeenCalled();
    expect(renderer.getDrawingBufferSize).not.toHaveBeenCalled();
  });
});
