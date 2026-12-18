/**
 * Sound files played from their decoded buffer (the engines' loops, the menus' and
 * the items' effects). An MP3 starts and ends with a little digital silence (its
 * encoder's padding): a loop skips it, or a gap would be heard at each turn.
 */

/** Under this, a sample is the encoder's silence */
export const SILENCE = 1e-4;

/** Where a loop really starts and ends (s): the padding's silence left out */
export function loopBounds(
  data: Float32Array,
  sampleRate: number
): { start: number; end: number } {
  let start = 0;
  let end = data.length - 1;
  while (start < end && Math.abs(data[start]) < SILENCE) {
    start++;
  }
  while (end > start && Math.abs(data[end]) < SILENCE) {
    end--;
  }
  return { start: start / sampleRate, end: (end + 1) / sampleRate };
}
