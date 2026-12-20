"use strict";

// node tools/test-side-bosses.cjs
// Isoler le boss de chaque zone et mesurer la fenêtre de son premier coup.
const assert = require("node:assert/strict");
const { game, levels, debug, tap } = require("./combat-harness.cjs");
const arenas = levels.campaignRuntime.linearRoute.filter(id => levels.areas[id].enemies.some(e => e.boss));

async function encounter(id, dt, gap) {
  global.KageSave.clear();
  await game.start();
  debug.setSideArea(id, "campaignWest");
  const enemies = debug.areaSnapshot().enemies;
  const index = enemies.findIndex(e => e.boss);
  enemies.forEach((e, i) => {
    if (i !== index) debug.setSideEnemy(i, { hp: 0, dead: true });
  });
  const boss = patch => debug.setSideEnemy(index, patch);
  boss({ attackCooldown: 10 });
  tap("d"); // Fin de la protection d'entrée.
  for (let i = 0; i < 5; i++) debug.step(0.2);
  const enemy = boss({ facing: -1, attackCooldown: 0 });
  const center = enemy.x + enemy.w / 2;
  const player = game.getState().player2d;
  const place = offset => debug.setPlayer2d({
    x: center + offset - player.w / 2, y: 300 - player.h,
    vx: 0, vy: 0, grounded: true, facing: offset < 0 ? 1 : -1,
  });
  place(-(gap ?? (enemy.behaviorFamily === "spirit" ? 65 : 40)));
  debug.setPlayerCombat({ invulnerable: 0 });
  debug.step(dt);
  assert.ok(boss().attack > 0 && boss().bossStrike, id + " : attaque absente");
  return { boss, place };
}

function remaining(enemy) {
  return enemy.attack - enemy.attackDuration * (1 - enemy.bossStrike.activeAt);
}

async function check(dt) {
  for (const id of arenas) {
    const { boss } = await encounter(id, dt);
    const warning = remaining(boss());
    const hp = game.getState().health;
    assert.ok(warning > 0.4, id + " : avertissement trop court");
    let elapsed = 0;
    while (elapsed + dt < warning - 1e-6) {
      debug.step(dt);
      elapsed += dt;
      assert.equal(game.getState().health, hp, id + " : impact prématuré");
    }
    debug.step(dt);
    assert.ok(game.getState().health < hp, id + " : aucun impact à portée");
  }
  const ram = await encounter("kurokawa-market-east", dt, 110);
  assert.ok(ram.boss().bossStrike.travel > 0);
  const initialX = ram.boss().x;
  const gate = ram.boss().bossStrike.end;
  const hp = game.getState().health;
  ram.place(12); // Passer derrière avant la charge.
  for (let i = 0; i < 0.75 / dt; i++) {
    debug.step(dt);
    assert.equal(ram.boss().facing, -1, "Demi-tour pendant la charge");
    assert.equal(ram.boss().bossStrike.end, gate, "Portée mobile pendant l'attaque");
  }
  assert.ok(ram.boss().x < initialX - 40);
  assert.equal(game.getState().health, hp, "Charge dans le dos du taureau");

  const sweep = await encounter("fields-burning-granary", dt, 80);
  assert.ok(sweep.boss().bossStrike.low);
  for (let i = 0; i < 1 / dt && remaining(sweep.boss()) > 0.25; i++) debug.step(dt);
  tap(" ");
  for (let i = 0; i < 0.3 / dt && !sweep.boss().attackHitApplied; i++) debug.step(dt);
  assert.ok(sweep.boss().attackHitApplied);
  assert.ok(game.getState().player2d.y + game.getState().player2d.h < 276);
  assert.equal(game.getState().health, hp, "Balayage impossible à sauter");

  const phase = await encounter("kurokawa-market-east", dt, 80);
  phase.boss({ hp: 20 });
  debug.step(dt);
  assert.equal(phase.boss().massivePhase, 2);
  assert.equal(phase.boss().attack, 0, "Coup de la phase précédente encore actif");
  assert.ok(phase.boss().detachedEquipment.cooldown > 0);
  for (const kind of ["charge", "kick"]) {
    for (let i = 0; i < 2 / dt && !phase.boss().attack; i++) debug.step(dt);
    assert.equal(phase.boss().attackKind, kind);
    assert.equal(phase.boss().facing, kind === "kick" ? 1 : -1);
    for (let i = 0; i < 1 / dt && remaining(phase.boss()) > 0.14; i++) debug.step(dt);
    assert.ok(game.guard());
    for (let i = 0; i < 0.16 / dt; i++) debug.step(dt);
    game.releaseGuard();
  }
  assert.equal(game.getState().perfectParries, 2);
  assert.equal(game.getState().health, hp);
  console.log(arenas.length + " boss 2D, impacts, charge, saut, phase et parades à " + (dt * 1000).toFixed(2) + " ms");
}

(async () => {
  await new Promise(setImmediate); // Le registre renseigne les phases et l'équipement.
  assert.equal(arenas.length, 10);
  for (const dt of [0.033, 1 / 60]) await check(dt);
})().catch(error => { console.error(error); process.exitCode = 1; });
