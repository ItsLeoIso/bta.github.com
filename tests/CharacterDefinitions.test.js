import test from "node:test";
import assert from "node:assert/strict";
import {
  CHARACTER_REGISTRY,
  CPU_RIVAL,
  STRIKER,
  getAvailableCharacters,
  getCharacterDefinition
} from "../src/characters/CharacterDefinitions.js";

test("the registry exposes the existing Striker and CPU Rival profiles", () => {
  assert.equal(getCharacterDefinition("striker"), STRIKER);
  assert.equal(getCharacterDefinition("cpu-rival"), CPU_RIVAL);
  assert.deepEqual(getAvailableCharacters().map(character => character.id), ["striker", "cpu-rival"]);
  assert.deepEqual(Object.keys(CHARACTER_REGISTRY), ["striker", "cpu-rival"]);
});

test("character stats preserve the established prototype matchup", () => {
  assert.deepEqual(STRIKER.stats, { moveSpeed: 300, damageMultiplier: 1 });
  assert.deepEqual(CPU_RIVAL.stats, { moveSpeed: 260, damageMultiplier: 1.05 });
});

test("both profiles expose the shared, frozen prototype move set and animation metadata", () => {
  for (const character of getAvailableCharacters()) {
    assert.ok(Object.isFrozen(character));
    assert.ok(Object.isFrozen(character.stats));
    assert.equal(character.moveSet.attacks.light.startupFrames, 5);
    assert.equal(character.moveSet.attacks.medium.launchVelocity, 520);
    assert.equal(character.moveSet.projectiles.arcLance.moveId, "arcLance");
    assert.ok(character.animations["attack-medium"].frames.length > 0);
    if (character.id === "striker") assert.ok(character.spriteSheet.src, "Striker uses the sprite atlas");
    else assert.equal(character.spriteSheet.src, null);
  }
});

test("unknown character ids are not silently replaced with another fighter", () => {
  assert.equal(getCharacterDefinition("not-a-character"), null);
});

test("Striker atlas file exists and covers every frame index the animation clips use", async () => {
  const { readFile, stat } = await import("node:fs/promises");
  const { resolve, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const striker = getCharacterDefinition("striker");
  const sheet = striker.spriteSheet;
  const png = await readFile(resolve(root, sheet.src));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const capacity = Math.floor(width / sheet.frameWidth) * Math.floor(height / sheet.frameHeight);
  assert.equal(Math.floor(width / sheet.frameWidth), sheet.columns);
  const maxFrame = Math.max(...Object.values(striker.animations).flatMap(clip => clip.frames));
  assert.ok(maxFrame < capacity, `clip frame ${maxFrame} must fit in atlas capacity ${capacity}`);
  const meta = JSON.parse(await readFile(resolve(root, "assets/sprites/striker/striker-atlas.json"), "utf8"));
  assert.equal(meta.frameWidth, sheet.frameWidth);
  assert.equal(meta.columns, sheet.columns);
  await stat(resolve(root, "assets/sprites/striker/striker-atlas.png"));
});
