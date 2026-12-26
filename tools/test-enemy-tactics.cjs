"use strict";

// Situations contrôlées dans le moteur, en complément des parcours complets.
// Les témoins, leur relève et les obstacles changent à chaque essai.
const assert = require("node:assert/strict");
const { game, levels, debug } = require("./combat-harness.cjs");

const snapshot = fps => {
  const view = debug.combatSnapshot();
  return fps ? view.fpsEnemies : view.sideEnemies;
};

async function room(fps) {
  global.KageSave.clear();
  await game.start();
  debug.clearSide();
  for (let t = 0; t < 8.5; t += 0.1) debug.step(0.1);
  assert.equal(game.getState().engagementGrace, 0);
  if (fps) {
    debug.setMode("fps");
    debug.clearFps();
    for (let t = 0; t < 2.5; t += 0.1) debug.step(0.1);
    debug.setFpsPlayer({ x: 11.5, y: 11.5, angle: 0 });
  } else debug.setPlayer2d({ x: 422.5, y: 273, grounded: true });
  assert.equal(game.getState().health, 100);
}

function guard(fps, slot, x, facing = -1, patch = {}) {
  const common = { behaviorFamily: "melee", hp: 4, dead: false, dying: false,
    boss: false, attack: 0, attackCooldown: 0, hurtTimer: 0 };
  if (fps) {
    const { ai } = debug.setFpsEnemy(slot, {});
    debug.setFpsEnemy(slot, { ...common, x, y: 11.5, engagementAngle: 0,
      ai: { ...ai, homeX: x, homeY: 11.5, heading: facing < 0 ? Math.PI : 0 },
      ...patch });
  } else {
    const { ai } = debug.setSideEnemy(slot, {});
    debug.setSideEnemy(slot, { ...common, platformId: null,
      ai: { ...ai, homeX: x - 8, homeY: 276, platformId: null },
      x: x - 8, y: 276, w: 16, h: 24, facing, ...patch });
  }
}

async function alerts(fps, dt) {
  await room(fps);
  if (fps) debug.setFpsPlayer({ x: 2.5, y: 9.5 });
  guard(fps, 0, fps ? 4.5 : 500, -1, fps ? { y: 9.5 } : {});
  guard(fps, 1, fps ? 5.5 : 565, 1, fps ? { y: 9.5 } : {});
  guard(fps, 2, fps ? 6.5 : 625, 1, fps ? { y: 9.5 } : {});
  debug.step(dt);
  const [watch, near, far] = snapshot(fps);
  assert.equal(watch.ai.state, "pursue");
  assert.equal(near.ai.state, "pursue", "Le voisin tourné de dos ignore l’alerte");
  assert.equal(near.ai.lastKnownX, watch.ai.lastKnownX);
  assert.ok(near.ai.memoryTime <= 1.5 && near.ai.memoryTime > 0);
  assert.equal(far.ai.lastKnownX, null, "Alerte relayée à tout le groupe");

  await room(fps);
  const portals = levels.areas[game.getState().sideAreaId].portals;
  if (fps) {
    // Ces deux couloirs sont séparés par un mur à y = 10.
    debug.setFpsPlayer({ x: 2.5, y: 9.5 });
    guard(true, 0, 4.5, -1, { y: 9.5 });
    guard(true, 1, 4.5);
  } else {
    portals.push({ type: "side", collision: "solidDoor", x: 535, blockWidth: 12 });
    guard(false, 0, 500);
    guard(false, 1, 565);
  }
  try {
    debug.step(dt);
    const [scout, behind] = snapshot(fps);
    assert.equal(scout.ai.state, "pursue");
    assert.equal(behind.ai.lastKnownX, null, "Alerte à travers une porte ou un mur");
  } finally {
    if (!fps) portals.pop();
  }
}

async function alternate(fps, dt) {
  await room(fps);
  guard(fps, 0, fps ? 10.9 : 413, 1);
  guard(fps, 1, fps ? 12.1 : 447);
  const starts = [];
  for (let t = 0; t < 1.2; t += dt) {
    debug.step(dt);
    snapshot(fps).slice(0, 2).forEach(({ ai }, index) => {
      if (ai.state === "attack") starts[index] ??= t;
    });
  }
  assert.ok(Number.isFinite(starts[0]) && Number.isFinite(starts[1]), "Pas de relève");
  assert.ok(Math.abs(starts[1] - starts[0]) > 0.22, "Deux attaques simultanées");
}

async function crossing(fps, dt) {
  await room(fps);
  if (fps) debug.setFpsPlayer({ x: 2.5, y: 11.5 });
  guard(fps, 0, fps ? 4.5 : 560, -1, { behaviorFamily: "ranged" });
  debug.step(dt);
  assert.equal(snapshot(fps)[0].ai.state, "attack", "Le tireur sans obstacle doit viser");
  guard(fps, 1, fps ? 3.5 : 495, -1, { hurtTimer: 5 });
  for (let t = 0; t < 1.5; t += dt) debug.step(dt);
  assert.equal(game.getState().health, 100, "Le tireur a traversé son allié");
  (fps ? debug.setFpsEnemy : debug.setSideEnemy)(1, { dead: true });
  for (let t = 0; t < 4; t += dt) debug.step(dt);
  assert.ok(game.getState().health < 100, "Le tireur ne reprend pas le tir");
}

async function flanks(dt) {
  await room(true);
  debug.setFpsPlayer({ x: 11.5, y: 12.1 });
  guard(true, 0, 13.5, -1, { y: 12.1, behaviorFamily: "ranged" });
  guard(true, 1, 12.1, -1, { y: 12.1, hurtTimer: 8 });
  debug.step(dt);
  assert.notEqual(snapshot(true)[0].ai.state, "attack", "Tir engagé sur un allié");
  for (let t = 0; t < 6; t += dt) debug.step(dt);
  const [shooter, front] = snapshot(true);
  assert.ok(Math.abs(shooter.y - front.y) > 0.5, "Tireur resté en file");
  assert.ok(game.getState().health < 100, "Le flanc libre est inutilisé");

  await room(false);
  guard(false, 0, 520, -1, { behaviorFamily: "ranged" });
  guard(false, 1, 490, -1, { hurtTimer: 4 });
  for (let t = 0; t < 3; t += dt) debug.step(dt);
  assert.ok(debug.areaSnapshot().enemies[0].x > 545, "Archer collé au premier rang");
  assert.equal(game.getState().health, 100, "Tir à travers le premier rang");
}

(async () => {
  await new Promise(setImmediate);
  assert.ok(debug.assetStatus().roster.ready);
  for (const dt of [0.033, 1 / 60]) {
    for (const fps of [false, true]) {
      await alerts(fps, dt);
      await alternate(fps, dt);
      await crossing(fps, dt);
    }
    await flanks(dt);
    console.log("Alertes, relèves, lignes de tir et flancs 2D et FPS à", (dt * 1000).toFixed(2), "ms");
  }
})();
