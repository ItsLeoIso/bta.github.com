import test from "node:test";
import assert from "node:assert/strict";
import { SoundEffects, soundIdForCombatEvent, SOUND_PROFILES } from "../src/audio/SoundEffects.js";
import { Arena } from "../src/engine/Arena.js";

function fakeContext() {
  const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param() });
  return {
    currentTime: 0, sampleRate: 8000, state: "running", destination: {},
    createGain: node, createOscillator: node,
    createBuffer: (_c, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: node
  };
}

test("combat events map to sound ids", () => {
  assert.equal(soundIdForCombatEvent(null), null);
  assert.equal(soundIdForCombatEvent({ type: "hit", moveId: "light" }), "hitLight");
  assert.equal(soundIdForCombatEvent({ type: "hit", moveId: "medium" }), "hitMedium");
  assert.equal(soundIdForCombatEvent({ type: "hit", moveId: "heavy" }), "hitHeavy");
  assert.equal(soundIdForCombatEvent({ type: "hit", moveId: "arcLance" }), "hitSpecial");
  assert.equal(soundIdForCombatEvent({ type: "block" }), "block");
  assert.equal(soundIdForCombatEvent({ type: "block", outcome: "guardBreak" }), "guardBreak");
  assert.equal(soundIdForCombatEvent({ type: "juggleDrop" }), null);
  for (const id of ["hitLight", "hitMedium", "hitHeavy", "hitSpecial", "block", "guardBreak"]) {
    assert.ok(SOUND_PROFILES[id]);
  }
});

test("sound is a safe no-op until unlocked, when muted, or without Web Audio", () => {
  const sfx = new SoundEffects({ createContext: () => fakeContext() });
  assert.equal(sfx.play("hitLight"), false);
  assert.equal(sfx.unlock(), true);
  assert.equal(sfx.play("hitLight"), true);
  sfx.toggleMute();
  assert.equal(sfx.play("hitLight"), false);
  assert.equal(sfx.play("unknown"), false);
  const none = new SoundEffects({ createContext: () => null });
  assert.equal(none.unlock(), false);
  assert.equal(none.play("block"), false);
  const throwing = new SoundEffects({ createContext: () => { throw new Error("blocked"); } });
  assert.equal(throwing.unlock(), false);
});

test("Arena emits onCombatEvent when an attack connects", () => {
  const arena = new Arena();
  arena.opponent.x = arena.player.x + 120;
  const heard = [];
  arena.onCombatEvent = (e) => heard.push(e.type);
  const idle = { getWorldAxis: () => 0, wasPressed: () => false, isDown: () => false };
  const light = { ...idle, wasPressed: a => a === "light" };
  arena.update(1 / 60, light);
  for (let i = 0; i < 40; i += 1) arena.update(1 / 60, idle);
  assert.ok(heard.length >= 1, "expected a hit or block event");
});
