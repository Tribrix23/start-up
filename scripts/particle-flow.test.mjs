import assert from "node:assert/strict";
import test from "node:test";
import { buildParticleFlow, flowSamples, flowStride, sampleFlow, FramePacer } from "../lib/landing/particle-flow.ts";

test("cached flow stays finite and converges into the inlet at desktop and phone sizes", () => {
  for (const [width, height, beam, tank] of [[1100, 310, 583, 951.5], [350, 240, 145, 290]]) {
    const flow = buildParticleFlow(width, height, beam, tank);
    assert.ok(flow.byteLength < 24_000);
    assert.ok(flow.every(Number.isFinite));
    const inlet = tank - Math.min(89, width * 0.112);
    for (let lane = 0; lane < 4; lane++) {
      const first = lane * (flowSamples + 1) * flowStride;
      const last = first + flowSamples * flowStride;
      assert.ok(Math.abs(flow[first] - beam) < 0.001);
      assert.ok(Math.abs(flow[last] - inlet) < 0.001);
      assert.equal(flow[last + 9], 1);
      assert.equal(flow[last + 3], 0);
      for (let sample = 0; sample < flowSamples; sample++) {
        const i = first + sample * flowStride;
        assert.ok(flow[i + flowStride] >= flow[i]);
        assert.ok(sampleFlow(flow, i, 0.5, 0) >= flow[i]);
        assert.ok(sampleFlow(flow, i, 0.5, 0) <= flow[i + flowStride]);
      }
    }
  }
});

test("frame pacing tolerates timing jitter without dropping to half rate", () => {
  for (const refresh of [60, 120, 144]) {
    const pacer = new FramePacer();
    let paints = 0;
    for (let frame = 0; frame < refresh * 2; frame++) {
      if (pacer.due(frame * 1000 / refresh + (frame % 2 ? 0.2 : 0), 60)) paints++;
    }
    assert.ok(Math.abs(paints - 120) <= 1, `${refresh}Hz: ${paints} paints`);
    pacer.reset();
    assert.equal(pacer.due(10_000, 60), true);
    assert.equal(pacer.due(10_001, 60), false);
  }
});
