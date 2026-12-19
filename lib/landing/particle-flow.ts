export const flowSamples = 128;
export const flowStride = 11;
const bands = [-0.34, -0.115, 0.12, 0.345];
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

export function sampleFlow(data: Float32Array, start: number, mix: number, channel: number) {
  return data[start + channel] + (data[start + flowStride + channel] - data[start + channel]) * mix;
}

// Cache the geometry shared by thousands of particles. Only rebuild on resize.
// Eleven float channels per sample: about 23 KB for all four streams.
export function buildParticleFlow(width: number, height: number, beam: number, tankCenter: number) {
  const data = new Float32Array(bands.length * (flowSamples + 1) * flowStride);
  const inletX = tankCenter - Math.min(89, width * 0.112);
  const inletY = height * 0.515;
  const fanScale = Math.min(1, (inletX - beam) / 160);
  for (let lane = 0; lane < bands.length; lane++) {
    for (let sample = 0; sample <= flowSamples; sample++) {
      const progress = sample / flowSamples;
      const approach = progress * 0.55 + smooth(progress) * 0.45;
      const gathering = smooth(clamp((approach - 0.72) / 0.28));
      const taper = 1 - gathering;
      const inletWidth = smooth(clamp((1 - approach) / 0.15));
      const drift = 9 * Math.sin(Math.PI * approach) * fanScale * taper;
      const driftPhase = approach * 9 + lane * 1.8;
      const x = beam + (inletX - beam) * approach;
      const i = (lane * (flowSamples + 1) + sample) * flowStride;
      data[i] = x;
      data[i + 1] = height / 2 + (inletY - height / 2) * smooth(approach);
      data[i + 2] = bands[lane] * height * fanScale * taper;
      data[i + 3] = (40 + 38 * Math.sin(Math.PI * approach)) * fanScale * inletWidth;
      data[i + 4] = Math.sin(driftPhase) * drift;
      data[i + 5] = Math.cos(driftPhase) * drift;
      data[i + 6] = Math.sin(approach * 12) * 1.5 * inletWidth;
      data[i + 7] = Math.cos(approach * 12) * 1.5 * inletWidth;
      data[i + 8] = gathering;
      data[i + 9] = smooth(clamp((approach - 0.92) / 0.08));
      data[i + 10] = 6 * Math.sqrt(Math.max(0, 1 - Math.min(1, (inletX - x) / 3) ** 2));
    }
  }
  return data;
}

// Keep fractional deadlines rather than resetting the interval after every paint.
// This avoids accidentally dropping to 20/30 fps after a slightly late browser frame.
export class FramePacer {
  private deadline: number | undefined;
  reset() { this.deadline = undefined; }
  due(now: number, fps: number) {
    const interval = 1000 / fps;
    if (this.deadline === undefined) this.deadline = now;
    if (now + 1 < this.deadline) return false;
    this.deadline += interval;
    if (this.deadline < now - interval) this.deadline = now + interval;
    return true;
  }
}
