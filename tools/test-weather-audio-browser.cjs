"use strict";

// Déverrouiller le vrai contexte audio puis avancer la simulation par pas de
// 50 ms. Un même appel JS peut ainsi couvrir un orage complet sans attente.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function exerciseSounds() {
  const game = window.KageGame;
  const { debug, getState } = game;
  await game.start();
  const check = (condition, label) => { if (!condition) throw Error(label); };
  const trace = window.soundTrace = [];
  let time = 0;
  for (const method of ["playWeather", "playFootstep", "playLanding", "playDuel"]) {
    const play = window.gameAudio[method];
    window.gameAudio[method] = function (cue, ...args) {
      // game.js tolère un échec audio. Conserver la trace même en cas d'erreur.
      const event = { method, cue, time };
      trace.push(event);
      event.played = play.call(this, cue, ...args);
      return event.played;
    };
  }
  const advance = ticks => {
    for (let i = 0; i < ticks; i++) {
      time += 0.05;
      debug.step(0.05);
    }
  };
  function hold(key, ticks) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    advance(ticks);
    window.dispatchEvent(new KeyboardEvent("keyup", { key }));
  }
  function walkAndJump(id, material) {
    debug.setSideArea(id, "campaignWest");
    debug.setPlayerCombat({ invulnerable: 60 });
    const start = trace.length;
    advance(2);
    hold("d", 9);
    advance(3);
    hold(" ", 1);
    advance(19);
    const steps = trace.slice(start).filter(e => e.method === "playFootstep");
    const landings = trace.slice(start).filter(e => e.method === "playLanding");
    check(steps.length && steps.every(e => e.played && e.cue === material), "Pas " + id);
    check(landings.length === 1 && landings[0].played && landings[0].cue === material, "Réception " + id);
  }

  // Mesurer le pic de lumière dans le ciel de la scène, sans reproduire
  // la formule de l'orage. Les gouttes isolées ne couvrent pas toute la ligne.
  const create = KageAtmosphere.create;
  let storm;
  KageAtmosphere.create = (...args) => (storm = create(...args));
  walkAndJump("fields-drowned-paddies", "water");
  KageAtmosphere.create = create;
  game.pause();
  const paused = trace.length;
  for (let i = 0; i < 220; i++) debug.step(0.05);
  check(getState().status === "paused" && trace.length === paused, "Nouveaux sons en pause");
  game.pause();
  const sky = new OffscreenCanvas(128, 1).getContext("2d", { willReadFrequently: true });
  let flash = 0, peak = 0;
  while (time < 11) {
    advance(1);
    sky.clearRect(0, 0, 128, 1);
    storm.rear(sky, 0);
    const pixels = sky.getImageData(0, 0, 128, 1).data;
    let alpha = 255;
    for (let i = 3; i < pixels.length; i += 4) alpha = Math.min(alpha, pixels[i]);
    if (alpha > peak) { peak = alpha; flash = time; }
  }
  const played = cue => trace.find(e => e.method === "playWeather" && e.cue === cue && e.played);
  check(played("rain")?.time < played("gust")?.time && played("gust").time < flash, "Pluie puis rafale");
  const lag = played("thunder")?.time - flash;
  check(peak > 0 && lag > 0.5 && lag < 2, "Tonnerre après la lueur de l'orage");
  walkAndJump("kai-forest-pass", "earth");
  for (const [id, cue] of [
    ["fields-burning-granary", "fire"], ["modern-subway-station", "drip"],
    ["cyber-maglev-ruins", "spark"], ["cyber-yomi-datacenter", "data"],
    ["forest-root-sanctuary", "spirit"],
  ]) {
    debug.setSideArea(id);
    advance(60);
    check(played(cue), id + " " + cue);
  }

  game.openCampaign();
  const { id, arena } = KageLevels.duelists.find(d => KageLevels.duelArenas[d.arena].crest === "pine");
  const court = KageLevels.duelArenas[arena];
  check(game.campaignAction("duel", id).ok, "Entrée en duel");
  advance(20);
  const start = trace.length;
  const feet = () => trace.slice(start).filter(e => e.method === "playFootstep");
  const angle = getState().playerFps.angle;
  hold("ArrowRight", 12);
  check(getState().playerFps.angle !== angle && !feet().length, "Rotation silencieuse");
  const y = court.map.length - 1.21;
  debug.setFpsPlayer({ x: court.start[0], y, angle: Math.PI / 2 });
  hold("w", 16);
  check(getState().playerFps.y === y && !feet().length, "Pas contre le mur");
  debug.setFpsPlayer({ angle: -Math.PI / 2 });
  hold("w", 12);
  const p = getState().playerFps;
  check(y - p.y > 1 && feet().length === 1 && feet()[0].played && feet()[0].cue === "stone",
    "Un pas sur la pierre de la Cour des pins");

  // Victoire assistée, puis défaite sur une nouvelle tentative. La mort du
  // joueur attend le retour au refuge via les trames normales du moteur.
  debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.42, hp: 1 });
  game.attack();
  advance(35);
  check(getState().status === "campaign" && game.campaignAction("duel", id).ok, "Revanche");
  advance(20);
  debug.setPlayerCombat({ invulnerable: 0 });
  check(debug.damagePlayer(999) && getState().status === "dying", "Défaite");
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.click("#settings-button");
    await page.waitForFunction(() => window.gameAudio?.unlocked && window.KageGame?.debug.assetStatus().roster.ready);
    await page.click("#settings-close");
    await page.evaluate(exerciseSounds);
    await page.waitForFunction(() => KageGame.getState().status === "campaign");
    const events = await page.evaluate(() => window.soundTrace);
    assert.ok(events.every(e => typeof e.played === "boolean"));
    assert.deepEqual(events.filter(e => e.method === "playDuel" && e.played).map(e => e.cue),
      ["start", "won", "start", "lost"]);
    assert.deepEqual(errors, []);
    console.log("Web Audio OK — orage, pause, 8 ambiances, pas et réceptions 2D, déplacements FPS et duels.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
