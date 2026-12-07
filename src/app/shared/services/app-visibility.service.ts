import { DestroyRef, Injectable, inject, signal } from "@angular/core";
import { Subject, Subscription } from "rxjs";
import { AudioService } from "../../engine/services/audio.service";
import { GamepadService } from "../../engine/services/gamepad.service";

/** The gestures that let a phone's browser start the sound again */
const GESTURES = ["pointerdown", "touchend", "keydown", "click"];

/**
 * The app in the background: another tab, another app, the phone locked, the PWA
 * sent behind (visibilitychange, pagehide; on a touch screen the window's blur too).
 * The games pause themselves on `hidden$` (the island's pause menu, the races'
 * pause) and every sound stops at once (the audio context suspended). Shown again,
 * the sound comes back (what was playing: the menus' music; a game stays paused, its
 * music with it); if the browser refuses (iOS, Android), at the next touch, click,
 * key or pad's button.
 */
@Injectable({ providedIn: "root" })
export class AppVisibilityService {
  private audio = inject(AudioService);
  private pad = inject(GamepadService);

  /** The app hidden (or out of focus on a phone) */
  readonly hidden = signal(false);
  /** Hidden (true) or shown again (false): told once per change */
  readonly hidden$ = new Subject<boolean>();

  private docHidden = false;
  private blurred = false;
  /** Waiting for a gesture to resume the sound */
  private waiting: Subscription | null = null;
  private readonly onGesture = () => this.retryAudio();

  constructor() {
    if (typeof document === "undefined") {
      return;
    }
    const touch =
      typeof matchMedia === "function" &&
      matchMedia("(pointer: coarse)").matches;
    const onVisibility = () => {
      this.docHidden = document.visibilityState === "hidden";
      this.update();
    };
    const onPageHide = () => {
      this.docHidden = true;
      this.update();
    };
    const onPageShow = () => {
      this.docHidden = document.visibilityState === "hidden";
      this.blurred = false;
      this.update();
    };
    const onBlur = () => {
      if (touch) {
        this.blurred = true;
        this.update();
      }
    };
    const onFocus = () => {
      this.blurred = false;
      this.update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      this.stopWaiting();
    });
  }

  private update() {
    const hidden = this.docHidden || this.blurred;
    if (hidden === this.hidden()) {
      return;
    }
    this.hidden.set(hidden);
    if (hidden) {
      // (the games paused first: their engines and music stopped, then the rest)
      this.hidden$.next(true);
      this.stopWaiting();
      void this.audio.suspend();
    } else {
      this.hidden$.next(false);
      this.retryAudio();
    }
  }

  /** The sound resumed, else at the next gesture */
  private retryAudio() {
    if (this.hidden()) {
      return;
    }
    void this.audio.resume().then((running) => {
      if (running || this.hidden()) {
        this.stopWaiting();
      } else {
        this.waitGesture();
      }
    });
  }

  private waitGesture() {
    if (this.waiting) {
      return;
    }
    GESTURES.forEach((e) => document.addEventListener(e, this.onGesture, true));
    this.waiting = this.pad.pressed$.subscribe(this.onGesture);
  }

  private stopWaiting() {
    if (!this.waiting) {
      return;
    }
    GESTURES.forEach((e) =>
      document.removeEventListener(e, this.onGesture, true)
    );
    this.waiting.unsubscribe();
    this.waiting = null;
  }
}
