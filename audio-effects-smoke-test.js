"use strict";

const assert = require("node:assert/strict");
require("./audio.js");
const arsenal = {};
require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("./arsenal.js"), "utf8"), { window: arsenal });
const melee = arsenal.KageArsenal.weapons.filter(w => w.playable && w.slots.some(slot => slot !== "ranged"));
const swaps = melee.flatMap(w => ["stow", "draw"].map(phase => ({
  phase, weaponId: w.id, family: w.category, weaponFamily: w.family,
})));

const surfaces = ["earth", "wood", "water", "mud", "stone", "metal", "tech", "asphalt", "tatami"];
const effects = {
  playWeather: ["gust", "rain", "thunder", "fire", "spirit", "data", "drip", "spark"],
  playEscort: ["warning", "aid", "safe"],
  playLanding: surfaces, playFootstep: surfaces, playDuel: ["start", "won", "lost"],
  playCombatCue: ["guard", "block", "guard-break", "dodge", "perfect-parry", "riposte"],
  playObjectiveCue: ["bell", "sluice", "generator", "overload", "snap", "embers", "memory", "sample",
    "rescue", "blessing", "lantern", "echo", "shortcut", "supply-wood", "supply-metal", "supply-tech",
    "brazier", "arc", "steam", "spores", "cones", "charge-ready", "finisher", "armor-break", "breach",
    "link-fire", "link-arc", "link-mist", "link-spores", "link-impact", "war-horn", "phase-shift", "foliage",
    "pincer", "watch-cover", "chronicle-boss", "chronicle-era", "chronicle-win", "brush-fire", "douse",
    "hatch", "vault-open", "duo-call", "plate-fall", "street-call", "street-thanks",
    "street-alarm", "street-safe", "boss-counter", "body-fall", "ascent", "mechanism",
    "height-vault", "convoy-arrival", "convoy-leave", "passage", "warning-trap", "escape-trap",
    "trade-buy", "trade-sale", "trade-alliance", "guard-torn", "wall-stun", "fronds"],
  playWeapon: ["katana", "shortBlade", "heavy", "polearm", "staff", "flexible", "capture", "fan", "bow", "throwing", "firearm"],
};

const audio = new FeudalHorrorAudio({ autoUnlock: false, music: false });
const events = [];
audio._tone = audio._noiseBurst = event => events.push(event);
const silent = () => {
  for (const [method, cues] of Object.entries(effects)) {
    for (const cue of cues) assert.equal(audio[method](cue), false, cue);
  }
  for (const method of ["playImpact", "playKatana", "playShot", "playTransition"]) {
    assert.equal(audio[method](), false, method);
  }
  assert.equal(audio.playWeaponSwap("draw"), false);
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
assert.equal(audio.playWeaponSwap("guard"), false);
assert.equal(events.length, 0);

function capture(method, cue, ...args) {
  events.length = 0;
  assert.equal(audio[method](cue, ...args), true, cue);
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
for (const cue of ["fire", "spark", "drip", "spirit", "data", "thunder"]) {
  for (const pan of [-0.77, 0.77]) {
    audio.context.currentTime += 4;
    const voices = capture("playWeather", cue, 0.6, { pan });
    assert.equal(voices[0].pan, pan);
    assert.ok(voices.every(v => v.pan * pan >= 0));
  }
}
for (const cue of effects.playEscort) assert.equal(capture("playEscort", cue, { pan: -0.6 })[0].pan, -0.6);
const contacts = new Set();
for (const surface of surfaces) {
  const step = capture("playFootstep", surface);
  const landing = capture("playLanding", surface);
  assert.ok(landing[0].gain > step[0].gain && landing[0].duration > step[0].duration);
  const light = capture("playLanding", surface, 0.32);
  assert.ok(landing[1].duration > light[1].duration && landing[1].endFrequency < light[1].endFrequency);
  assert.equal(landing.length, light.length + 2, "second appui des réceptions fortes sur " + surface);
  contacts.add(step[1].endFrequency);
}
assert.equal(contacts.size, surfaces.length, "une résonance par matériau");
const duels = effects.playDuel.map(cue => capture("playDuel", cue).map(e => e.frequency).join(","));
assert.equal(new Set(duels).size, 3);
const rhythm = voices => voices.map(e => [e.type, e.start, e.duration]);
const activations = effects.playObjectiveCue.map(cue => capture("playObjectiveCue", cue)
  .map(e => [e.frequency, e.start, e.duration].join("/")).join(","));
assert.equal(new Set(activations).size, activations.length);
assert.equal(audio.playObjectiveCue("echo"), false, "une seule réponse de l'autel pendant sa résonance");
audio.context.currentTime += 0.65;
capture("playObjectiveCue", "echo");
const doors = ["wood", "tatami", "stone", "metal", "tech"];
assert.equal(new Set(doors.map(surface => capture("playObjectiveCue", "shortcut", { surface })[2].frequency)).size, doors.length);
const rhythms = effects.playCombatCue.map(cue => JSON.stringify(rhythm(capture("playCombatCue", cue))));
assert.equal(new Set(rhythms).size, effects.playCombatCue.length, "rythmes distincts indépendants du timbre et de la stéréo");
assert.equal(audio.playCombatCue("guard"), false, "une touche maintenue ne cumule pas les levées de garde");
audio.context.currentTime += 0.15;
capture("playCombatCue", "guard");
assert.equal(capture("playCombatCue", "dodge", { surface: "wood" }).at(-1).type, "bandpass");
assert.equal(capture("playCombatCue", "dodge", { surface: "earth" }).at(-1).type, "lowpass");
const parry = capture("playCombatCue", "perfect-parry", { family: "katana" });
assert.ok(capture("playCombatCue", "perfect-parry", { family: "staff" })[2].frequency < parry[2].frequency);
audio.indoors = true;
assert.equal(capture("playCombatCue", "perfect-parry").length, parry.length + 1);
audio.indoors = false;
const riposte = rhythm(capture("playCombatCue", "riposte"));
for (const family of effects.playWeapon) {
  capture("playWeapon", family);
  if (["firearm", "bow", "throwing"].includes(family)) continue;
  assert.deepEqual(rhythm(capture("playWeapon", family, "light", { riposte: true })), riposte);
}
for (const { id, family, category } of melee) {
  const swings = [1, 2, 3].map(comboStep =>
    capture("playWeapon", category, "light", { comboStep, weaponFamily: family, activeAt: 0.105 }));
  for (const [sleeve, edge] of swings) {
    assert.equal(sleeve.start, audio.context.currentTime);
    assert.ok(edge.start > sleeve.start && edge.start < sleeve.start + 0.105, id);
    assert.equal(sleeve.pan, -edge.pan);
  }
  const [cut, back, end] = swings.map(swing => swing[1]);
  assert.ok(back.start < cut.start && cut.start < end.start, id);
  assert.ok(back.duration < cut.duration && cut.duration < end.duration, id);
  assert.ok(end.duration < capture("playWeapon", category, "heavy", { weaponFamily: family })[0].duration, id);
  assert.ok(cut.pan * back.pan < 0 && Math.abs(end.pan) < Math.abs(cut.pan), id);
  assert.equal(swings[2].length, swings[0].length + 1, id);
}
const voice = weaponFamily => capture("playWeapon", "shortBlade", "light", { weaponFamily, comboStep: 1 });
assert.equal(voice("trainingBlade")[1].type, "bandpass", "bois du bokutō");
assert.equal(voice("breaker")[1].type, "triangle", "fer du hachiwari");
assert.equal(voice("dagger")[1].type, "highpass", "lame du tantō");
assert.ok(capture("playWeapon", "heavy", "light", { activeAt: 0.19 })[1].start >
  capture("playWeapon", "heavy", "light", { activeAt: 0.08 })[1].start);
for (const options of swaps) {
  const draw = options.phase === "draw";
  const notes = capture("playWeaponSwap", options.phase, options);
  const [slide, latch] = notes;
  assert.equal(slide.frequency < slide.endFrequency, draw, options.weaponId);
  assert.equal(latch.start < slide.start, draw, options.weaponId);
  assert.ok(notes.length <= 5 && notes.every(e => Math.abs(e.pan) <= 0.2
    && e.start + e.duration - audio.context.currentTime <= 0.22), options.weaponId);
}
const drawVoices = id => capture("playWeaponSwap", "draw", swaps.find(w => w.weaponId === id && w.phase === "draw"));
assert.ok(drawVoices("bokuto")[0].endFrequency < drawVoices("01-kurokage")[0].endFrequency);
assert.ok(drawVoices("otsuchi")[1].frequency < drawVoices("bo")[1].frequency);
assert.equal(drawVoices("chigiriki").filter(e => e.resonant).length, 3);
assert.ok(drawVoices("tessen-ouvert").length > drawVoices("tessen-ferme").length);
console.log(`Effets audio OK — 8 ambiances, ${surfaces.length} surfaces, 3 sons de duel, 6 gestes, ${effects.playObjectiveCue.length} interactions, 11 familles et `
  + melee.length + " armes de mêlée, rangement et dégainage compris.");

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
    const combos = ["01-kurokage", "tanto", "bokuto", "jitte", "otsuchi", "masakari", "su-yari",
      "sasumata", "bo", "chigiriki", "tessen-ferme", "kunai"].flatMap(id => {
      const { category, family } = melee.find(weapon => weapon.id === id);
      return [1, 2, 3].map(comboStep => ({ category, weaponFamily: family, comboStep }));
    });
    const results = await page.evaluate(async groups => {
      let seed = 0xA710;
      Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
      const renders = [];
      for (const [method, cues] of Object.entries(groups)) {
        for (const cue of cues) {
          const sound = new FeudalHorrorAudio({ autoUnlock: false, music: false,
            ...(method === "overlap" && { masterVolume: 1, sfxVolume: 1 }) });
          sound._ensureContext();
          sound._canPlay = () => true;
          if (method === "swap") {
            sound.playWeaponSwap(cue.phase, cue);
          } else if (method === "combo") {
            sound.playWeapon(cue.category, "light", { ...cue, activeAt: 0.12 });
          } else if (method === "shortcut") {
            sound.playObjectiveCue("shortcut", { surface: cue });
          } else if (method === "overlap") {
            sound.indoors = true;
            sound.playLanding("metal");
            if (cue === "shortcut") {
              sound.playWeapon("heavy", "light", { weaponFamily: "axe", comboStep: 3 });
              sound.playObjectiveCue("shortcut", { surface: "metal" });
              sound.playImpact("armor");
            } else {
              sound.playWeapon("heavy", "swing");
              sound.playCombatCue(cue);
              if (cue === "guard-break") sound.playPlayerHurt();
            }
          } else sound[method](cue);
          const buffer = await sound.context.startRendering();
          const left = buffer.getChannelData(0);
          const right = buffer.getChannelData(1);
          let peak = 0, mono = 0, stereo = 0, end = 0, energy = 0;
          for (let i = 0; i < buffer.length; i++) {
            const level = Math.max(Math.abs(left[i]), Math.abs(right[i]));
            peak = Math.max(peak, level);
            mono = Math.max(mono, Math.abs((left[i] + right[i]) / 2));
            stereo += Math.abs(left[i] - right[i]);
            energy += (left[i] ** 2 + right[i] ** 2) / 2;
            if (level > 0.00001) end = i / buffer.sampleRate;
          }
          renders.push({ method, cue, peak, mono, stereo, end, energy });
        }
      }
      return renders;
    }, { ...effects, combo: combos, shortcut: doors.slice(1), overlap: ["guard-break", "perfect-parry", "shortcut"], swap: swaps });
    for (const { method, cue, peak, mono, stereo, end } of results) {
      assert.ok(peak > 0.0001 && peak < 1 && end < 3.1, method + " " + cue);
      if (method === "playCombatCue") assert.ok(mono > 0.01 && end < 0.5, cue);
      if (method === "swap") {
        assert.ok(stereo > 0 && mono > 0.01 && mono > peak * 0.7 && end < 0.25, JSON.stringify(cue));
      }
      if (method === "combo" || method === "shortcut" || method === "playEscort" || cue === "war-horn" || /^(supply|link)-/.test(cue)
          || ["lantern", "echo", "shortcut", "brazier", "arc", "steam", "spores", "cones",
            "charge-ready", "finisher", "armor-break", "breach"].includes(cue)) {
        assert.ok(stereo > 0 && mono > 0.01 && end < 1, JSON.stringify(cue));
      }
      if (cue === "dodge") assert.ok(stereo > 0);
      if (cue === "rain") assert.ok(stereo > 0 && end > 2);
      if (cue === "thunder") assert.ok(end > 2.6, "le grondement dépasse la durée du tampon");
    }
    const steps = results.filter(r => r.method === "combo");
    const spreadDb = values => 10 * Math.log10(Math.max(...values) / Math.min(...values));
    const swapSounds = results.filter(r => r.method === "swap");
    const levels = spreadDb(swapSounds.map(r => r.energy));
    console.log("Écart maximal des", swapSounds.length, "rengainages et dégainages en dB", levels.toFixed(2));
    assert.ok(levels < 4, "équilibre des changements d’arme");
    const combosByWeapon = steps.filter(r => r.cue.comboStep === 1).map(first =>
      steps.filter(r => r.cue.weaponFamily === first.cue.weaponFamily).map(r => r.energy));
    const strikes = Math.max(...combosByWeapon.map(spreadDb));
    const weapons = spreadDb(combosByWeapon.map(combo => combo.reduce((a, b) => a + b)));
    console.log("Écarts maximaux en dB, frappes", strikes.toFixed(2), "armes", weapons.toFixed(2));
    assert.ok(strikes < 6 && weapons < 6, "équilibre des frappes et des armes");
    const combat = results.filter(r => r.method === "playCombatCue" || r.method === "overlap");
    console.log("Crêtes après compression en dBFS", combat.map(({ method, cue, peak }) =>
      (method === "overlap" ? "cumul " : "") + cue + " " + (20 * Math.log10(peak)).toFixed(1)).join(", "));
    console.log(results.length + " rendus stéréo vérifiés dans Chromium " + browser.version());
  } finally {
    await browser.close();
  }
}
if (process.argv.includes("--render")) renderEffects().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
