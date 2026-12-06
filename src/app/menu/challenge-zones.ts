import { ChallengeGate, Rect } from "../engine/models/challenge";

/**
 * Parts of the circuits closed off for the challenges: their start, the closures
 * (road blocks) and what is placed in them, in map pixels. Checked with a flood fill
 * from the start: the closures shut every way out.
 */
export interface ZoneLayout {
  start: { x: number; y: number; direction: number };
  closures: Rect[];
  /** Numbered gates, in their order */
  gates?: ChallengeGate[];
  coins?: { x: number; y: number }[];
}

/** Retro City, the park's sand paths around the grass islands */
export const PARK: ZoneLayout = {
  start: { x: 460, y: 150, direction: 90 },
  closures: [
    [408, 90, 8, 122],
    [712, 436, 214, 8],
  ],
  gates: [
    { x: 600, y: 135, direction: 90, halfWidth: 22 },
    { x: 900, y: 58, direction: 90, halfWidth: 22 },
    { x: 893, y: 250, direction: 0, halfWidth: 20 },
    { x: 800, y: 402, direction: 270, halfWidth: 20 },
    { x: 642, y: 350, direction: 180, halfWidth: 18 },
    { x: 670, y: 222, direction: 180, halfWidth: 18 },
    { x: 515, y: 260, direction: 0, halfWidth: 22 },
    { x: 480, y: 400, direction: 270, halfWidth: 22 },
  ],
};

/** Retro City, the two wooden piers over the north pond (there and back) */
export const PONDS: ZoneLayout = {
  start: { x: 690, y: 478, direction: 270 },
  closures: [
    [712, 436, 214, 8],
    [790, 577, 8, 112],
    [748, 686, 12, 16],
    [596, 736, 14, 24],
  ],
  gates: [
    { x: 592, y: 560, direction: 0, halfWidth: 14 },
    { x: 690, y: 660, direction: 90, halfWidth: 13 },
    { x: 650, y: 630, direction: 270, halfWidth: 13 },
    { x: 562, y: 580, direction: 180, halfWidth: 14 },
    { x: 480, y: 480, direction: 270, halfWidth: 24 },
  ],
};

/** Retro City, the ring around the oval lawn */
export const RING: ZoneLayout = {
  start: { x: 1000, y: 730, direction: 90 },
  closures: [
    [780, 697, 8, 280],
    [1086, 689, 112, 8],
    [788, 972, 124, 8],
  ],
};

/** Retro City, the streets west of the park */
export const STREETS: ZoneLayout = {
  start: { x: 240, y: 147, direction: 270 },
  closures: [
    [408, 90, 8, 122],
    [408, 1148, 8, 112],
  ],
  coins: [
    { x: 143, y: 130 },
    { x: 183, y: 207 },
    { x: 143, y: 284 },
    { x: 183, y: 361 },
    { x: 143, y: 438 },
    { x: 183, y: 514 },
    { x: 143, y: 591 },
    { x: 183, y: 668 },
    { x: 143, y: 745 },
    { x: 183, y: 822 },
    { x: 143, y: 899 },
    { x: 183, y: 976 },
    { x: 143, y: 1052 },
    { x: 183, y: 1129 },
    { x: 143, y: 1206 },
    { x: 183, y: 1283 },
    { x: 143, y: 1360 },
    { x: 331, y: 240 },
    { x: 371, y: 316 },
    { x: 331, y: 391 },
    { x: 371, y: 467 },
    { x: 331, y: 543 },
    { x: 371, y: 619 },
    { x: 331, y: 694 },
    { x: 371, y: 770 },
    { x: 331, y: 840 },
    { x: 371, y: 918 },
    { x: 331, y: 996 },
    { x: 371, y: 1074 },
    { x: 331, y: 1152 },
    { x: 371, y: 1230 },
    { x: 30, y: 126 },
    { x: 102, y: 166 },
    { x: 246, y: 166 },
    { x: 318, y: 126 },
    { x: 390, y: 166 },
    { x: 30, y: 480 },
    { x: 102, y: 520 },
    { x: 246, y: 520 },
    { x: 318, y: 480 },
    { x: 390, y: 520 },
    { x: 246, y: 883 },
    { x: 246, y: 1223 },
  ],
};

/** Neon Harbour, the parking: a slalom between the parked cars */
export const PARKING: ZoneLayout = {
  start: { x: 300, y: 720, direction: 0 },
  closures: [
    [166, 684, 478, 8],
    [162, 684, 8, 522],
    [162, 1198, 486, 8],
    [644, 684, 8, 522],
  ],
  gates: [
    { x: 300, y: 800, direction: 0, halfWidth: 24 },
    { x: 500, y: 800, direction: 90, halfWidth: 24 },
    { x: 615, y: 880, direction: 0, halfWidth: 24 },
    { x: 420, y: 960, direction: 270, halfWidth: 24 },
    { x: 300, y: 1080, direction: 0, halfWidth: 24 },
    { x: 360, y: 1180, direction: 90, halfWidth: 18 },
  ],
};

/** Neon Harbour, the lanes of the container yard */
export const YARD: ZoneLayout = {
  start: { x: 350, y: 330, direction: 90 },
  closures: [
    [330, 306, 394, 8],
    [326, 306, 8, 340],
    [326, 640, 398, 8],
    [720, 306, 8, 342],
  ],
  gates: [
    { x: 530, y: 332, direction: 90, halfWidth: 20 },
    { x: 697, y: 425, direction: 0, halfWidth: 20 },
    { x: 600, y: 425, direction: 270, halfWidth: 17 },
    { x: 348, y: 470, direction: 0, halfWidth: 16 },
    { x: 430, y: 515, direction: 90, halfWidth: 17 },
    { x: 520, y: 560, direction: 0, halfWidth: 22 },
    { x: 620, y: 613, direction: 90, halfWidth: 24 },
    { x: 697, y: 470, direction: 180, halfWidth: 20 },
  ],
  coins: [
    { x: 370, y: 332 },
    { x: 440, y: 332 },
    { x: 510, y: 332 },
    { x: 580, y: 332 },
    { x: 650, y: 332 },
    { x: 370, y: 425 },
    { x: 440, y: 425 },
    { x: 600, y: 425 },
    { x: 660, y: 425 },
    { x: 370, y: 515 },
    { x: 440, y: 515 },
    { x: 600, y: 515 },
    { x: 660, y: 515 },
    { x: 370, y: 613 },
    { x: 440, y: 613 },
    { x: 510, y: 613 },
    { x: 580, y: 613 },
    { x: 650, y: 613 },
    { x: 700, y: 613 },
    { x: 520, y: 380 },
    { x: 520, y: 470 },
    { x: 520, y: 560 },
    { x: 348, y: 380 },
    { x: 348, y: 470 },
    { x: 348, y: 560 },
    { x: 697, y: 380 },
    { x: 697, y: 470 },
    { x: 697, y: 560 },
  ],
};
