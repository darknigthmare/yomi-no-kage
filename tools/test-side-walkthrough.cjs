"use strict";

// node tools/test-side-walkthrough.cjs [--60hz] [--damage]
// Chaque zone repart du point ouest avec l'équipement initial. Par défaut,
// seul Akio est invulnérable. Avec --damage, il doit parer pour survivre.
const assert = require("node:assert/strict");
const { game, levels, debug, walk, tap, chooseDifficulty } = require("./combat-harness.cjs");
const difficulty = process.argv.find(arg => arg.startsWith("--difficulty="))?.split("=")[1] || "standard";
const dt = process.argv.includes("--60hz") ? 1 / 60 : 0.033;
const damage = process.argv.includes("--damage");
const center = actor => actor.x + actor.w / 2;

async function clearArea(id) {
  // Réinitialiser aussi le profil en mémoire et la maîtrise des armes.
  global.KageSave.clear();
  await game.start();
  let state = debug.setSideArea(id, "campaignWest");
  assert.equal(state.difficulty, difficulty);
  if (!damage) state = debug.setPlayerCombat({ invulnerable: 100 });
  assert.equal(state.sideAreaId, id);
  return fightSide(state, { damage });
}

function fightSide(state, { damage, exposeAfterCheckpoint = false, ranged = false, step = debug.step }) {
  let exposed = exposeAfterCheckpoint;
  const id = state.sideAreaId;
  const before = state.kills;
  const reach = debug.progressionSnapshot().melee.sideReach;
  const count = levels.areas[id].enemies.length;
  let previousHP = Infinity;
  let stalled = 0;
  for (let elapsed = 0; elapsed < 90; elapsed += dt) {
    const p = state.player2d;
    assert.ok(state.health > 0, `${id} mort à x=${Math.round(p.x)}`);
    const living = debug.areaSnapshot().enemies.filter(e => !e.dead);
    if (!living.length) {
      walk(null);
      assert.equal(state.kills - before, count, id);
      return state;
    }
    const hp = living.reduce((total, e) => total + e.hp, 0);
    stalled = hp < previousHP ? 0 : stalled + dt;
    previousHP = hp;
    const distance = e => Math.abs(center(e) - center(p));
    const target = living.sort((a, b) => distance(a) - distance(b))[0];
    const dx = center(target) - center(p);
    const dy = p.y + p.h - target.feetY;
    assert.ok(stalled < 16, `${id} bloqué à x=${Math.round(p.x)} face à ${target.sourceId} (${target.hp} PV)`);

    const approach = Math.abs(dx) > reach * 0.68 || (Math.sign(dx) !== p.facing && Math.abs(dx) > 10);
    // Dans le donjon, rejoindre la galerie par l'escalier puis revenir au sol.
    const climb = id === "castle-donjon" && target.platformId && p.x >= 375 && p.x <= 1620 && dy > 16;
    if (p.grounded && (climb || (dy > 41 && Math.abs(dx) < 54))) tap(" ");
    if (p.grounded && !target.platformId && dy < -43) walk(p.x >= 1480 ? "d" : "a");
    else walk(approach ? (dx > 0 ? "d" : "a") : null);
    // Le scribe peut viser Akio pendant la récupération du boss. Le même
    // test que pour la couleur de l'alerte indique si Akio est dans la zone.
    const threat = damage && living.some(e => e.volleyDanger || (e.ai?.state === "attack"
      && distance(e) < 120 && Math.abs(p.y + p.h - e.feetY) < 55));
    // Comme dans le parcours FPS, renouveler la garde avant que le pas
    // suivant dépasse la fin de la fenêtre. Un test séparé mesure un appui isolé.
    if (!exposed) {
      if (threat && state.parryTimer <= dt) tap("u");
      else if (Math.abs(dx) < reach && Math.abs(dy) < 46 && state.stamina > 10 && !state.attackTimer) tap("j");
      else if (ranged && state.ammo && Math.abs(dx) < 290 && Math.abs(dx) > reach && Math.abs(dy) < 34
        && p.facing === Math.sign(dx) && !state.attackTimer) tap("k");
    }
    const hpBefore = state.health;
    const checkpoint = state.checkpoint;
    state = step(dt);
    if (state.health < hpBefore) exposed = false;
    if (exposeAfterCheckpoint && !checkpoint && state.checkpoint) exposed = true;
  }
  assert.fail(`${id} encore occupée après 90 secondes`);
}

module.exports = { fightSide };

if (require.main === module) (async () => {
  chooseDifficulty(difficulty);
  await new Promise(setImmediate);
  assert.ok(debug.assetStatus().roster.ready);
  const { linearRoute } = levels.campaignRuntime;
  let kills = 0;
  let lowestHealth = 100;
  let parries = 0;
  for (const id of linearRoute) {
    const result = await clearArea(id);
    kills += result.kills;
    lowestHealth = Math.min(lowestHealth, result.health);
    parries += result.perfectParries;
  }
  if (damage) assert.ok(parries > 0, "Aucune parade réussie");
  const defense = damage ? `${parries} parades` : "invulnérabilité";
  console.log(`Parcours 2D OK, ${difficulty}, ${linearRoute.length} zones, ${kills} ennemis, ${defense}, minimum en sortie ${Math.ceil(lowestHealth)} PV, pas de ${(dt * 1000).toFixed(2)} ms`);
})();
