"use strict";

// node tools/test-side-bosses.cjs
// Isoler le boss de chaque zone et mesurer la fenêtre de son premier coup.
const assert = require("node:assert/strict");
const { game, levels, debug, tap } = require("./combat-harness.cjs");
const arenas = levels.campaignRuntime.linearRoute.filter(id => levels.areas[id].enemies.some(e => e.boss));

async function encounter(id, dt, gap, startX) {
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
  const enemy = boss({ facing: -1, attackCooldown: 0, ...(startX ? { x: startX } : {}) });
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
  assert.ok(!ram.boss().brokenPropIds?.length, "Charrette détruite pendant l'armé");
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
  assert.deepEqual(ram.boss().brokenPropIds, ["arena-cart"]);
  assert.ok(!ram.boss().weakPointTimer, "Aucune palissade percutée");
  await game.start({ continue: true });
  debug.setSideArea("kurokawa-market-east", "bossCheckpoint");
  assert.deepEqual(ram.boss().brokenPropIds, ["arena-cart"], "Charrette réapparue à la reprise");

  const hay = await encounter("kurokawa-market-east", dt, 110, 1580);
  for (let i = 0; i < 0.75 / dt; i++) debug.step(dt);
  assert.deepEqual(hay.boss().brokenPropIds, ["arena-hay"]);
  assert.ok(game.getState().health < hp, "Le foin ne doit pas bloquer l'impact");

  const charge = async avoid => {
    const wall = await encounter("kurokawa-market-east", dt, 110, 1260);
    if (avoid) wall.place(40);
    for (let i = 0; i < 0.75 / dt; i++) debug.step(dt);
    assert.ok(wall.boss().bossStrike.barrier);
    assert.ok(!wall.boss().brokenPropIds?.length, "Palissade encore debout");
    return wall;
  };
  const collision = await charge(false);
  assert.ok(game.getState().health < hp && !collision.boss().weakPointTimer);
  const wall = await charge(true);
  assert.equal(game.getState().health, hp);
  assert.equal(wall.boss().weakPoint.id, "yoke-straps");
  assert.ok(wall.boss().hurtTimer > 0 && wall.boss().weakPointTimer > 0.9);
  wall.place(30);
  const before = wall.boss().hp;
  assert.ok(game.attack());
  for (let i = 0; i < 0.32 / dt; i++) debug.step(dt);
  const exposedDamage = before - wall.boss().hp;
  assert.ok(exposedDamage > 0);
  for (let i = 0; i < 1 / dt; i++) debug.step(dt);
  assert.equal(wall.boss().weakPointTimer, 0, "Fin de la fenêtre sur les sangles");
  const control = await charge(true);
  control.boss({ weakPointTimer: 0 });
  control.place(30);
  assert.ok(game.attack());
  for (let i = 0; i < 0.32 / dt; i++) debug.step(dt);
  assert.equal(exposedDamage, Math.round((before - control.boss().hp) * 1.7));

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
    if (kind === "kick") {
      assert.equal(phase.boss().weakPoint.id, "hind-legs");
      assert.ok(phase.boss().weakPointTimer > 0);
      for (let i = 0; i < 0.46 / dt; i++) debug.step(dt);
      assert.equal(phase.boss().facing, 1, "Demi-tour prématuré après la ruade");
    }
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
