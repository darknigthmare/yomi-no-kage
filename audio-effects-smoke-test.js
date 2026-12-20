"use strict";

const assert = require("node:assert/strict");
require("./audio.js");

const surfaces = ["earth", "wood", "water", "stone", "metal", "tech", "asphalt", "tatami"];
const effects = {
  playWeather: ["gust", "rain", "thunder", "fire", "spirit", "data", "drip", "spark"],
  playLanding: surfaces, playFootstep: surfaces, playDuel: ["start", "won", "lost"],
};

const audio = new FeudalHorrorAudio({ autoUnlock: false, music: false });
const events = [];
audio._tone = audio._noiseBurst = event => events.push(event);
const silent = () => {
  for (const [method, [cue]] of Object.entries(effects)) assert.equal(audio[method](cue), false);
  for (const method of ["playImpact", "playKatana", "playShot", "playCombatCue", "playWeapon", "playTransition"]) {
    assert.equal(audio[method](), false, method);
  }
  assert.equal(events.length, 0);
};
silent(); // Avant le geste de déverrouillage.
audio.supported = audio.unlocked = true;
audio.context = { state: "suspended", currentTime: 0 };
audio.ambienceGain = {};
audio.sfxGain = {};
silent();
audio.context.state = "running";
audio.muted = true;
silent();
audio.muted = false;
audio.setMasterVolume(0);
silent();
audio.setMasterVolume(0.72);
audio.masterGain = { gain: {
  cancelScheduledValues() {},
  setValueAtTime(value) { this.value = value; },
  linearRampToValueAtTime(value) { this.value = value; },
} };
audio._onVisibility({ type: "pagehide" });
silent();
assert.equal(audio.masterGain.gain.value, 0);
assert.equal(audio.isMuted(), false, "masquer la page ne change pas la préférence");
audio.setMasterVolume(0.31);
assert.equal(audio.masterGain.gain.value, 0, "réglage modifié en arrière-plan");
audio._onVisibility({ type: "pageshow" });
assert.equal(audio.masterGain.gain.value, 0.31);
audio.sfxVolume = audio.ambienceVolume = 0;
silent();
audio.ambienceVolume = 1;
assert.equal(audio.playImpact(), false);
assert.equal(audio.playWeather("rain"), true, "météo indépendante des effets");
audio.context.currentTime += 4;
events.length = 0;
audio.sfxVolume = audio.ambienceVolume = 1;
assert.equal(audio.playWeather("rain", 0), false);
assert.equal(audio.playWeather("inconnu"), false);
assert.equal(audio.playLanding("earth", -0.5), false);
assert.equal(audio.playDuel("left"), false);
assert.equal(events.length, 0);

function capture(method, cue, strength) {
  events.length = 0;
  assert.equal(audio[method](cue, strength), true, cue);
  assert.ok(events.length >= 2 && events.length <= 9);
  const weather = method === "playWeather";
  for (const e of events) {
    assert.equal(e.destination, weather ? audio.ambienceGain : audio.sfxGain);
    assert.ok(e.gain > 0 && e.gain <= 1 && e.frequency > 0);
    assert.ok(e.start >= audio.context.currentTime && e.duration > 0);
    assert.ok(e.start + e.duration <= audio.context.currentTime + 3);
    if (weather) assert.ok(Math.abs(e.pan) <= 1);
  }
  return events.slice();
}

for (const cue of effects.playWeather) {
  const full = capture("playWeather", cue, 2);
  assert.equal(audio.playWeather(cue), false, "une seule émission par instant");
  assert.equal(events.length, full.length);
  audio.context.currentTime += 4;
  const soft = capture("playWeather", cue, 0.5);
  assert.equal(soft[0].gain * 2, full[0].gain, cue);
}
const contacts = new Set();
for (const surface of surfaces) {
  const step = capture("playFootstep", surface);
  const landing = capture("playLanding", surface);
  assert.ok(landing[0].gain > step[0].gain && landing[0].duration > step[0].duration);
  contacts.add(step[1].endFrequency);
}
assert.equal(contacts.size, surfaces.length, "une résonance par matériau");
const duels = effects.playDuel.map(cue => capture("playDuel", cue).map(e => e.frequency).join(","));
assert.equal(new Set(duels).size, 3);
console.log("Effets audio OK — 8 ambiances, 8 surfaces, 3 sons de duel, volumes et limite de répétition.");

// Avec --render, contrôler aussi le signal en sortie du compresseur sans
// carte son. Le rendu hors ligne démarre après programmation des voix.
async function renderEffects() {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (require("node:fs").existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    await page.evaluate(() => {
      window.AudioContext = class extends OfflineAudioContext {
        constructor() { super(2, 44100 * 3.2, 44100); }
      };
    });
    await page.addScriptTag({ path: require.resolve("./audio.js") });
    const results = await page.evaluate(async groups => {
      const renders = [];
      for (const [method, cues] of Object.entries(groups)) {
        for (const cue of cues) {
          const sound = new FeudalHorrorAudio({ autoUnlock: false, music: false });
          sound._ensureContext();
          sound._canPlay = () => true;
          sound[method](cue);
          const buffer = await sound.context.startRendering();
          const left = buffer.getChannelData(0);
          const right = buffer.getChannelData(1);
          let peak = 0, stereo = 0, end = 0;
          for (let i = 0; i < buffer.length; i++) {
            const level = Math.max(Math.abs(left[i]), Math.abs(right[i]));
            peak = Math.max(peak, level);
            stereo += Math.abs(left[i] - right[i]);
            if (level > 0.00001) end = i / buffer.sampleRate;
          }
          renders.push({ method, cue, peak, stereo, end });
        }
      }
      return renders;
    }, effects);
    for (const { method, cue, peak, stereo, end } of results) {
      assert.ok(peak > 0.0001 && peak < 1 && end < 3.1, method + " " + cue);
      if (cue === "rain") assert.ok(stereo > 0 && end > 2);
      if (cue === "thunder") assert.ok(end > 2.6, "le grondement dépasse la durée du tampon");
    }
    console.log(results.length + " rendus stéréo vérifiés dans Chromium " + browser.version());
  } finally {
    await browser.close();
  }
}
if (process.argv.includes("--render")) renderEffects().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
