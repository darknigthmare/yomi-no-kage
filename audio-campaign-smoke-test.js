"use strict";

const assert = require("node:assert/strict");
require("./audio.js");

// Observer les événements programmés sans exiger une carte son ni un navigateur.
const audio = new globalThis.FeudalHorrorAudio({ autoUnlock: false });
const notes = [];
const noises = [];
audio._tone = (note) => notes.push(note);
audio._noiseBurst = (noise) => noises.push(noise);
audio._startDrone = () => {};
audio.context = { currentTime: 0, state: "running" };
audio.musicPlaying = true;
audio.musicGain = { name: "music" };
audio.ambienceGain = {
  name: "ambience",
  gain: {
    cancelScheduledValues() {},
    setValueAtTime() {},
    linearRampToValueAtTime(value) { this.value = value; },
  },
};

for (const state of ["travel", "yomi", "boss"]) {
  const melodies = new Set();
  for (let actOrder = 1; actOrder <= 7; actOrder++) {
    notes.length = 0;
    noises.length = 0;
    audio.setMusicState(state, { actOrder, mode: state === "travel" ? "side" : "fps" });
    for (let i = 0; i < 160; i++) {
      audio._scheduleMusic();
      audio.context.currentTime += 0.09;
    }
    assert.ok(noises.some((n) => n.destination === audio.ambienceGain), `ambiance ${state}/${actOrder}`);
    const melody = notes.filter((n) => n.destination === audio.musicGain).map((n) => n.frequency);
    assert.ok(melody.length > 16 && melody.every(Number.isFinite));
    melodies.add(JSON.stringify(melody));
    for (const event of [...notes, ...noises]) {
      assert.ok(event.gain > 0 && event.duration > 0);
      assert.ok([audio.musicGain, audio.ambienceGain].includes(event.destination));
    }
  }
  assert.equal(melodies.size, 7, `sept motifs distincts en ${state}`);
}

const { KageLevels } = require("./level-data.js");
const bosses = Object.values(KageLevels.areas).filter((area) => area.completionGate?.targetEnemyId);
const phrases = new Set();
for (const area of bosses) {
  const bossId = area.completionGate.targetEnemyId;
  audio.setMusicState("boss", { actOrder: area.actOrder, mode: "side", bossId });
  const phrase = audio.score.melody.slice(0, 16);
  audio.setMusicState("boss", { actOrder: area.actOrder, mode: "fps" });
  assert.notDeepEqual(phrase, audio.score.melody.slice(0, 16), bossId);
  phrases.add(JSON.stringify(phrase));
}
assert.equal(bosses.length, 9);
assert.equal(phrases.size, bosses.length, "une réponse musicale par gardien de campagne");

notes.length = 0;
noises.length = 0;
audio._onVisibility({ type: "pagehide" });
audio.context.currentTime += 60;
audio._scheduleMusic();
assert.equal(notes.length + noises.length, 0, "pas de programmation en arrière-plan");
audio._onVisibility({ type: "pageshow" });
audio.musicVolume = 0;
audio._scheduleMusic();
assert.ok(noises.length > 0 && [...notes, ...noises].every(e => e.destination === audio.ambienceGain));
audio.musicVolume = 0.19;
audio.setAmbienceVolume(-1);
assert.equal(audio.ambienceGain.gain.value, 0);
notes.length = 0;
noises.length = 0;
audio.context.currentTime += 600;
audio._scheduleMusic();
assert.ok(notes.length > 0 && notes.length <= 4, "la reprise ne doit pas empiler les temps manqués");
assert.ok([...notes, ...noises].every((n) => n.destination === audio.musicGain));
audio.setAmbienceVolume(2);
assert.equal(audio.ambienceGain.gain.value, 1);
audio.setMusicState("title");
audio._scheduleMusic();
assert.ok([...notes, ...noises].every((n) => n.destination === audio.musicGain), "pas de décor au titre");
console.log("Audio campagne OK — 7 motifs, 9 gardiens, bus séparés et reprise.");
