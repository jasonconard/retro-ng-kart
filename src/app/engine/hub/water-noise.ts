/** The water noise's loudest (at full speed), and the speed it is loudest at (px/tick) */
export const WATER_NOISE_VOLUME = 0.35;
export const WATER_NOISE_TOP = 1.4;

/**
 * The kart driving through water (the island's river, the sea's shallows): a soft
 * looping splash, white noise through a band pass swaying a few times a second.
 * Built on the context into `out`; gives what stops it.
 */
export function playWaterNoise(
  ctx: BaseAudioContext,
  out: AudioNode
): () => void {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 650;
  band.Q.value = 0.9;
  // (the slosh: the band swaying)
  const sway = ctx.createOscillator();
  sway.frequency.value = 2.7;
  const swayDepth = ctx.createGain();
  swayDepth.gain.value = 260;
  sway.connect(swayDepth).connect(band.frequency);
  noise.connect(band).connect(out);
  noise.start();
  sway.start();
  return () => {
    noise.stop();
    sway.stop();
  };
}

/** Its volume (0 to 1): in the water, louder the faster the kart goes */
export function waterNoiseVolume(depth: number, speed: number): number {
  if (depth <= 0) {
    return 0;
  }
  return (
    WATER_NOISE_VOLUME *
    Math.min(1, 0.25 + (0.75 * Math.abs(speed)) / WATER_NOISE_TOP)
  );
}
