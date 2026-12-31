import { Audio, AudioListener } from "three";

export enum SoundKey {
  drift,
  engine,
  bonus,
  superbonus,
  stageMusic,
  stageFailed,
  stageSuccess,
  /** The menus' music (title screen, choices, settings) */
  menuMusic,
}

export interface Sound {
  url: string;
  volume: number;
  loop: boolean;
  /** The part that loops (s): what comes before plays once (none: the whole file) */
  span?: { start: number; end: number };
  /** Its speed, and its pitch with it (none: 1): a race's last lap */
  tempo?: number;
  listener?: AudioListener;
  audio?: Audio;
  audioBackup?: Audio;
  ready?: boolean;
  started?: boolean;
  /** Loop sound asked to play before its file was loaded: plays once loaded */
  wanted?: boolean;
  /** Paused (a game's pause): kept where it was, not played until resumed */
  held?: boolean;
}
