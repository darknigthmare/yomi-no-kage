"use strict";

// node tools/test-fps-walkthrough.cjs [--60hz]
// Aucun changement des PV, de l’IA, de la position ni de l’équipement.
// Seuls la visée tactile, le clavier et l’horloge sont pilotés.
const assert = require("node:assert/strict");
const { game, levels, debug, walk, tap } = require("./combat-harness.cjs");
const dt = process.argv.includes("--60hz") ? 1 / 60 : 0.033;

// Une esquive trop tardive ou un tir qui pivote en cours d’attaque est
// détecté en comparant deux départs au même point, face à la Générale.
function checkBow(strafe) {
  const archer = levels.oaths.find(d => d.attack.sound === "bow");
  assert.ok(game.campaignAction("duel", archer.id).ok);
  let state = game.getState();
  for (let elapsed = 0; elapsed < 10; elapsed += dt) {
    const { ai } = debug.combatSnapshot().fpsEnemies[0];
    if (ai.state === "attack") break;
    state = debug.step(dt);
  }
  assert.equal(debug.combatSnapshot().fpsEnemies[0].ai.state, "attack");
  if (strafe) walk("d");
  for (let elapsed = 0; elapsed < archer.attack.attackDuration; elapsed += dt) state = debug.step(dt);
  walk(null);
  if (strafe) assert.equal(state.health, 100, "La flèche a suivi le déplacement");
  else assert.ok(state.health < 100, "La flèche n’a pas touché Akio immobile");
  game.interact();
}

// Rester au contact sans se défendre doit rester dangereux, y compris
// lorsqu’un tireur n’a plus la place de reculer dans son arène.
function checkRetreat(id) {
  assert.ok(game.campaignAction("duel", id).ok);
  let state = game.getState();
  let initialHP;
  for (let elapsed = 0; elapsed < 16; elapsed += dt) {
    const enemy = debug.combatSnapshot().fpsEnemies[0];
    const p = state.playerFps;
    const dx = enemy.x - p.x, dy = enemy.y - p.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) - p.angle;
    debug.lookFps(Math.atan2(Math.sin(angle), Math.cos(angle)) / 0.0045);
    walk(distance > 0.75 ? "w" : null);
    if (distance < 0.9) initialHP ??= state.health;
    state = debug.step(dt);
    if (state.health < initialHP) break;
  }
  walk(null);
  assert.ok(state.health < initialHP, id + " reste sans défense au contact");
  game.interact();
}

// Aller au contact pendant le parcours masquerait une charge bloquée
// contre les piliers. Chaque géant doit atteindre Akio resté à l'entrée.
function checkCharge(id) {
  assert.ok(game.campaignAction("duel", id).ok, id);
  let state = game.getState();
  for (let elapsed = 0; elapsed < 16 && state.health === 100; elapsed += dt) {
    state = debug.step(dt);
  }
  assert.ok(state.health < 100, id + " ne peut pas toucher Akio à l'entrée");
  game.interact();
}

function fight(id, goal, fighters) {
  assert.ok(game.campaignAction("duel", id).ok, id);
  const seen = new Set();
  let state = game.getState();
  for (let elapsed = 0; elapsed < 180 && state.mode === "fps"; elapsed += dt) {
    const p = state.playerFps;
    const enemies = debug.combatSnapshot().fpsEnemies;
    const active = enemies.filter(e => e.hp > 0);
    const range = e => Math.hypot(e.x - p.x, e.y - p.y);
    const enemy = active.sort((a, b) => range(a) - range(b))[0] || enemies[0];
    assert.ok(state.health > 0, "Akio vaincu par " + enemy.rosterId);
    for (const e of enemies) seen.add(e.rosterId);
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx) - p.angle;
    debug.lookFps(Math.atan2(Math.sin(angle), Math.cos(angle)) / 0.0045);
    walk(distance > 0.85 && enemy.hp > 0 ? "w" : null);
    if (enemy.hp > 0) {
      const parry = goal === "parry" && !state.perfectParries;
      const defend = goal === "break" || goal === "untouched" || id === "procession" || fighters || goal === "hunt";
      const danger = active.some(e => e.ai.state === "attack");
      const shoot = (goal === "shot" && enemy.hp <= 7) || (goal === "untouched" && enemy.hp <= 10);
      if (parry || (defend && danger)) {
        // Renouveler la garde avant expiration, même entre deux pas de simulation.
        if (danger && state.parryTimer < 0.05) tap("u");
      } else if (shoot && state.ammo) tap("k");
      else if (distance < 1.17 && state.stamina >= 18 && !state.attackTimer) tap("l");
    }
    state = debug.step(dt);
  }
  walk(null);
  assert.equal(state.status, "campaign", id + " inachevé en 180 secondes");
  const { last } = game.campaignSnapshot().duels;
  assert.equal(last.outcome, "won", id);
  assert.ok(last.ms > 0);
  assert.deepEqual([...seen], fighters?.map(f => f.id) || (id === "procession" ? levels.bossRush.map(boss => boss.id) : [id]));
}

(async () => {
  await game.start();
  await new Promise(setImmediate);
  assert.ok(debug.assetStatus().roster.ready);
  assert.ok(game.openCampaign());
  const before = game.getState();
  checkBow(false);
  checkBow(true);
  for (const { id, family } of levels.oaths) {
    if (family === "ranged" || family === "spirit") checkRetreat(id);
  }
  for (const { id, oath } of levels.oaths) fight(id, oath);
  for (const { id, fighters } of levels.alliances) fight(id, null, fighters);
  for (const { id } of levels.hunts) {
    checkCharge(id);
    fight(id, "hunt");
  }
  for (const { id } of levels.duelists) fight(id);
  fight("procession");
  const { kept, done, rush, defeatedPairs, hunted } = game.campaignSnapshot().duels;
  assert.equal(hunted, levels.hunts.length);
  const { progress } = game.campaignSnapshot().duels;
  assert.equal(progress.total, 40);
  assert.equal(progress.cleared, progress.total);
  assert.equal(progress.percent, 100);
  assert.equal(progress.next, undefined);
  assert.equal(defeatedPairs, levels.alliances.length);
  assert.equal(kept, levels.oaths.length);
  assert.equal(done, levels.duelists.length);
  assert.equal(rush.cleared, levels.bossRush.length);
  const after = game.getState();
  for (const key of ["health", "ammo", "score", "kills", "player2d"]) {
    assert.deepEqual(after[key], before[key], key);
  }
  console.log(`Épreuves FPS réussies, ${done} duels, ${kept} serments, ${defeatedPairs} alliances, ${hunted} géants et ${rush.cleared} salles consécutives à ${(dt * 1000).toFixed(2)} ms.`);
})();
