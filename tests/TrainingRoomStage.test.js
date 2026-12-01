import test from "node:test";
import assert from "node:assert/strict";
import { CanvasRenderer } from "../src/engine/CanvasRenderer.js";
import { Arena } from "../src/engine/Arena.js";

function fakeContext() {
  const calls = [];
  const gradient = { addColorStop() {} };
  return new Proxy({ calls }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => gradient;
      return (...args) => { calls.push(prop); };
    },
    set() { return true; }
  });
}

test("training room draws without throwing and is deterministic", () => {
  const arena = new Arena({ trainingMode: true });
  const run = () => {
    const ctx = fakeContext();
    CanvasRenderer.prototype.drawTrainingRoom.call({}, ctx, arena);
    return ctx.calls;
  };
  const first = run();
  assert.ok(first.length > 100, "expected many draw calls");
  assert.deepEqual(run(), first);
});

test("render picks the training room only in Training mode", () => {
  for (const [trainingMode, expected] of [[true, "room"], [false, "city"]]) {
    const arena = new Arena({ trainingMode });
    const used = [];
    const fake = {
      context: fakeContext(), width: 960, height: 540, pixelRatio: 1,
      drawTrainingRoom() { used.push("room"); }, drawBackdrop() { used.push("city"); },
      drawFighter() {}, drawProjectiles() {}, drawCombatEffects() {}, drawCombatBoxes() {},
      drawHud() {}, drawOnlineHud() {}, drawComboCounter() {}, drawInputBuffer() {},
      drawCommandFeedback() {}, drawRoundOverlay() {}
    };
    CanvasRenderer.prototype.render.call(fake, arena, 0, false, null);
    assert.deepEqual(used, [expected]);
  }
});
