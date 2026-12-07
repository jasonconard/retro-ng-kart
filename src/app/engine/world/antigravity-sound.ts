/**
 * The player's kart going onto an anti-gravity section: a short magnetic hum rising
 * (two detuned sines sweeping up, a soft shimmer), synthesized (no file)
 */
export function playAntiGravitySound(ctx: BaseAudioContext, out: AudioNode) {
  const now = ctx.currentTime;
  const length = 0.55;
  const gain = ctx.createGain();
  gain.connect(out);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  for (const detune of [0, 7]) {
    const tone = ctx.createOscillator();
    tone.type = "sine";
    tone.frequency.setValueAtTime(220 + detune, now);
    tone.frequency.exponentialRampToValueAtTime(660 + detune * 3, now + length);
    tone.connect(gain);
    tone.start(now);
    tone.stop(now + length);
  }
  const shimmer = ctx.createOscillator();
  shimmer.type = "triangle";
  shimmer.frequency.setValueAtTime(1320, now);
  shimmer.frequency.exponentialRampToValueAtTime(1980, now + length);
  const soft = ctx.createGain();
  soft.gain.value = 0.25;
  shimmer.connect(soft).connect(gain);
  shimmer.start(now);
  shimmer.stop(now + length);
}
