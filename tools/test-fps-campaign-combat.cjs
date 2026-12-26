"use strict";

// node tools/test-fps-campaign-combat.cjs [--60hz]
// Entrée par le seuil 2D. Ensuite, seuls le clavier, la visée tactile et
// l'horloge agissent sur la partie, jusqu'au retour par l'autel.
const assert = require("node:assert/strict");
const { game, levels, debug, walk, tap, chooseDifficulty } = require("./combat-harness.cjs");
const dt = process.argv.includes("--60hz") ? 1 / 60 : 0.033;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cell = p => ({ x: Math.floor(p.x), y: Math.floor(p.y) });

function clearSight(grid, p, q) {
  const steps = Math.ceil(distance(p, q) * 20);
  for (let i = 1; i < steps; i++) {
    const x = Math.floor(p.x + (q.x - p.x) * i / steps);
    const y = Math.floor(p.y + (q.y - p.y) * i / steps);
    if (!grid[y]?.[x]) return false;
  }
  return true;
}

// Rejoindre la case voisine par son centre afin de contourner les angles.
function nextStep(grid, p, q) {
  const target = cell(q);
  const queue = [cell(p)];
  const visited = new Set([queue[0].y * grid[0].length + queue[0].x]);
  for (const { x, y, first } of queue) {
    if (x === target.x && y === target.y) return first || q;
    for (const [cx, cy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const key = cy * grid[0].length + cx;
      if (!grid[cy]?.[cx] || visited.has(key)) continue;
      visited.add(key);
      queue.push({ x: cx, y: cy, first: first || { x: cx + 0.5, y: cy + 0.5 } });
    }
  }
  assert.fail("Cible hors du réseau de couloirs");
}

async function play(mission, difficulty, contact) {
  global.KageSave.clear();
  chooseDifficulty(difficulty);
  await game.start();
  // Laisser expirer la grâce du début de partie avant le seuil. Le sas
  // propre à l’entrée FPS conserve sa durée normale.
  for (let t = 0; t < 10 && game.getState().engagementGrace > 0; t += dt) debug.step(dt);
  const entry = debug.setSideArea(mission.sourceAreaId, "campaignFpsReturn");
  assert.equal(entry.nearbyPortal, "campaign-fps-" + mission.id);
  game.interact();
  let state = game.getState();
  assert.equal(state.difficulty, difficulty);
  assert.equal(state.engagementGrace, 0);
  assert.equal(state.health, 100);
  const result = fightFps(mission, { difficulty, contact });
  const after = game.getState();
  assert.equal(after.campaignSeals, 1, mission.id);
  assert.equal(after.kills, mission.enemies.length, mission.id);
  if (!contact) assert.ok(result.shots > 0, mission.id + " sans tir");
  return result;
}

function fightFps(mission, { difficulty, contact = false, step = debug.step }) {
  let state = game.getState();
  assert.equal(state.mode, "fps");
  assert.equal(state.fpsMissionId, mission.id);
  assert.equal(state.fpsRemaining, mission.enemies.length);
  const { x, y, angle } = state.playerFps;
  assert.deepEqual([x, y, angle], mission.start);
  const { altar, walkable } = debug.fpsMissionSnapshot();
  const { fpsReach } = debug.progressionSnapshot().melee;
  let echoes = [];
  let hp = state.health;
  let shots = 0;
  let nextAction = 0;
  let riposte = false;
  let previous = [];
  // En combat rapproché, enchaîner les actions plus vite. Les deux cadences
  // restent les mêmes dans les trois difficultés.
  const cadence = contact ? 0.12 : 0.18;
  for (let elapsed = 0; elapsed < 180; elapsed += dt) {
    const p = state.playerFps;
    const context = `${contact ? "Contact" : "Mixte"} ${difficulty} ${mission.id} t=${elapsed.toFixed(1)} à ${p.x.toFixed(1)},${p.y.toFixed(1)} (${state.fpsRemaining} restants)`;
    assert.ok(state.health > 0 && state.status === "playing", context);
    const enemies = debug.combatSnapshot().fpsEnemies;
    const nearest = (a, b) => distance(p, a) - distance(p, b);
    const visible = enemies.filter(e => e.hp > 0 && distance(p, e) < 7 && clearSight(walkable, p, e)).sort(nearest);
    const enemy = visible[0];
    // Variante sans kunais. Prendre le premier coup sans garde dans chaque
    // mission. Dans la bambouseraie, presser aussi la tireuse sans la frapper
    // jusqu'à ce qu'elle riposte à portée de katana.
    const challenge = contact && mission.id === "bamboo-moon-sanctum" && !riposte;
    const pressing = challenge && enemy?.behaviorFamily === "ranged";
    if (pressing && distance(p, enemy) < 0.85 && enemy.ai.state === "attack"
      && previous[enemies.indexOf(enemy)]?.ai.state !== "attack") riposte = true;
    previous = enemies;
    const exposed = contact && (hp === 100 || pressing);
    // Les échos donnés par l'autel sont des positions fixes, jamais un
    // suivi des ennemis à travers les murs.
    echoes = echoes.filter(mark => enemies[mark.slot].hp > 0 && distance(p, mark) > 0.7);
    if (!enemy && !echoes.length && distance(p, altar) < 1 && clearSight(walkable, p, altar)) {
      walk(null);
      game.interact();
      if (!state.fpsRemaining) {
        const after = game.getState();
        assert.equal(after.mode, "side", context);
        assert.equal(after.status, "playing", context);
        if (contact) {
          assert.ok(hp < 100, context + " sans dégâts");
          assert.equal(shots, 0, context);
          assert.ok(!challenge, context + " sans riposte à courte portée");
        }
        assert.equal(after.sideAreaId, mission.sourceAreaId, context);
        return { difficulty, id: mission.id, seconds: +elapsed.toFixed(1),
          minHP: +hp.toFixed(1), shots, parries: state.perfectParries };
      }
      echoes = enemies.map(({ x, y, hp }, slot) => ({ x, y, hp, slot })).filter(e => e.hp > 0);
    }
    const goal = enemy || echoes.sort(nearest)[0] || altar;
    const range = distance(p, goal);
    const aim = enemy && range <= fpsReach ? enemy : nextStep(walkable, p, goal);
    const delta = Math.atan2(aim.y - p.y, aim.x - p.x) - p.angle;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    debug.lookFps(Math.sign(turn) * Math.min(Math.abs(turn), 6 * dt) / 0.0045);
    walk(Math.abs(turn) < 0.4 && (!enemy || range > (exposed ? 0.65 : 1.05)) ? "w" : null);
    if (enemy && elapsed >= nextAction && !exposed) {
      const danger = enemies.some(e => e.volleyDanger) || visible.some(e => e.ai.state === "attack");
      if (danger && state.parryTimer < cadence && !state.attackTimer) tap("u");
      else if (!danger && Math.abs(turn) < 0.12 && !state.attackTimer) {
        if (range < fpsReach && state.stamina >= 20) tap("l");
        else if (!contact && range < 4.5 && state.ammo) tap("k");
      }
      nextAction = elapsed + cadence;
    }
    const ammo = state.ammo;
    state = step(dt);
    if (ammo > state.ammo) shots++;
    hp = Math.min(hp, state.health);
  }
  assert.fail(difficulty + " " + mission.id + " inachevée après trois minutes");
}

module.exports = { fightFps };

if (require.main === module) (async () => {
  await new Promise(setImmediate);
  assert.ok(debug.assetStatus().roster.ready);
  const missions = levels.campaignFpsMissions.filter(m => m.required);
  assert.equal(missions.length, 7);
  for (const contact of [false, true]) {
    const rows = [];
    for (const difficulty of ["story", "standard", "veteran"]) {
      for (const mission of missions) rows.push(await play(mission, difficulty, contact));
      assert.ok(rows.some(row => row.difficulty === difficulty && row.parries > 0),
        difficulty + " sans parade réussie");
    }
    console.log(contact ? "Katana seul, premier coup subi" : "Katana et kunais", Math.round(1000 * dt) + " ms");
    console.table(rows);
  }
})();
