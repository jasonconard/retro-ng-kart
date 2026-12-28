export enum ControlsType {
  keyboard,
  keyboard_inverted,
  touchscreen,
  cardboard,
}

export enum ControlsKey {
  arrow_up,
  arrow_down,
  arrow_left,
  arrow_right,
  jump,
  obj,
  /** Looks behind (the camera turns round) */
  look_back,
  /** Rapetisse, ou regrandit (la capacité, en balade : hub/progression/shrink.ts) */
  shrink,
  /** Sous l'eau : pique vers le fond, tant qu'elle est gardée (progression/dive.ts) */
  dive,
  /** Une figure en l'air (au clavier ; sinon un rond du stick : race/figure.ts) */
  figure,
}
