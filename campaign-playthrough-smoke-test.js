"use strict";

// Trois chroniques sans saut de zone ni appel de validation d'objectif.
// Test technique, pas un playtest d'équilibrage. Les commandes de debug
// positionnent Akio, rapprochent les adversaires à 1 PV et accélèrent le
// temps. Les coups, objectifs, récompenses, autels et transitions restent
// ceux du jeu. Aucun clearSide, clearFps, setSideArea ou campaignEvaluate.
const assert = require("node:assert/strict");
const registry = require("./assets/modular/registry.json");
const storage = new Map();
let quotaExceeded = false;
let nextFrame;
global.window = global;
global.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem(key, payload) {
    if (quotaExceeded) throw new Error("QuotaExceededError");
    storage.set(key, payload);
  },
  removeItem: key => storage.delete(key),
};
const gradient = { addColorStop() {} };
const context = new Proxy({
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  measureText: () => ({ width: 64 }),
}, { get: (target, key) => target[key] ?? (() => {}) });
class Element {
  style = {};
  dataset = {};
  classList = {
    add() {}, remove() {}, toggle() {}, contains() { return false; },
  };
  addEventListener() {}
  setAttribute() {}
  focus() {}
  getContext() { return context; }
}
const elements = new Map();
global.document = {
  body: new Element(),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  },
  querySelectorAll: () => [],
  addEventListener() {},
  exitPointerLock() {},
};
const listeners = {};
global.addEventListener = (event, callback) => { listeners[event] = callback; };
global.requestAnimationFrame = callback => { nextFrame = callback; return 1; };
global.cancelAnimationFrame = () => {};
global.matchMedia = () => ({ matches: false });
global.fetch = async url => ({
  ok: String(url).startsWith("assets/modular/registry.json"),
  json: async () => registry,
});
require("./level-data.js");
require("./arsenal.js");
require("./save.js");
require("./atmosphere.js");
require("./game.js");

const { KageGame: game, KageSave: save, KageLevels: levels } = global;
const { debug, getState } = game;
const { linearRoute, legacyShortcutPortalIds } = levels.campaignRuntime;
const snapshot = debug.areaSnapshot;
const portal = id => snapshot().portals.find(entry => entry.id === id);
let walkRoute = false;
const rewards = () => {
  const { progress, currencies, hub, mastery } = save.load();
  return { kills: progress.kills, score: progress.score, currencies, hub, mastery };
};

function settle() {
  for (let i = 0; i < 5; i++) debug.step(0.2);
}

// La première chronique parcourt aussi le terrain 2D au clavier, y compris
// les retours en arrière. Elle détecte une porte placée hors d'atteinte.
function walkTo(x, radius = 12) {
  const distance = () => x - (getState().player2d.x + getState().player2d.w / 2);
  const key = distance() < 0 ? "a" : "d";
  debug.setPlayerCombat({ invulnerable: 60 });
  listeners.keydown({ key });
  for (let i = 0; i < 220 && Math.abs(distance()) > radius; i++) debug.step(0.2);
  listeners.keyup({ key });
  assert.ok(Math.abs(distance()) <= radius, `${getState().sideAreaId} : cible ${x} inaccessible`);
}

function interact(id) {
  assert.ok(debug.gameplayPortalIds().includes(id), id);
  if (walkRoute) walkTo(portal(id).x);
  else debug.warpToPortal(id);
  assert.equal(getState().nearbyPortal, id, id);
  game.interact();
}

function knockOut(index, fps) {
  const before = getState();
  debug.setPlayerCombat({ invulnerable: 5, attackCooldown: 0, stamina: 100 });
  if (fps) {
    const { x, y, angle } = before.playerFps;
    debug.setFpsEnemy(index, {
      x: x + 0.15 * Math.cos(angle), y: y + 0.15 * Math.sin(angle), hp: 1,
    });
  } else {
    const { x, y, w, h } = before.player2d;
    const target = snapshot().enemies[index];
    debug.setSideEnemy(index, {
      x: x + w / 2 - target.w / 2 - 10, y: y + h - target.h, hp: 1,
    });
    // Le test place aussi Akio face au centre des géants.
    debug.setPlayer2d({ facing: -1 });
  }
  assert.ok(game.attack());
  debug.step(0.2);
  debug.step(0.1);
  assert.ok(getState().kills > before.kills, before.sideAreaId + " / " + index);
}

async function resume() {
  const before = rewards();
  const area = getState().sideAreaId;
  await game.continue();
  assert.equal(getState().sideAreaId, area);
  assert.equal(getState().kills, before.kills);
  assert.equal(getState().mode, "side");
  assert.deepEqual(rewards(), before, area + " : récompense dupliquée à la reprise");
}

async function dieAndResume() {
  const { areaId, spawnId } = save.getProgress();
  debug.setPlayerCombat({ invulnerable: 0 });
  assert.ok(debug.damagePlayer(999));
  const now = performance.now();
  for (let i = 1; i <= 90 && getState().status === "dying"; i++) {
    nextFrame(now + i * 33);
  }
  assert.equal(getState().status, "ended");
  assert.ok(save.hasContinue());
  await resume();
  assert.equal(getState().player2d.x, levels.areas[areaId].spawns[spawnId].x);
}

// Recherche en largeur sur la grille réellement chargée. On suit le chemin
// trouvé avec les commandes du joueur pour éprouver aussi les collisions.
function walkFps(destination = "altar") {
  const mission = debug.fpsMissionSnapshot();
  const { walkable, id } = mission;
  const target = typeof destination === "number" ? mission.lanterns[destination] : mission[destination];
  const { x, y, angle } = getState().playerFps;
  const forward = [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
  const [dx, dy] = forward;
  const directions = { w: forward, s: [-dx, -dy], a: [dy, -dx], d: [-dy, dx] };
  // Les sauvetages restent praticables sans élimination. Réserver les
  // cellules des gardes immobiles pour tester les itinéraires d’évitement.
  if (mission.rescue && !getState().fpsPurified) {
    for (const [ex, ey] of levels.rescueFpsMissions.find(m => m.id === id).enemies) {
      walkable[Math.floor(ey)][Math.floor(ex)] = false;
    }
  }
  const queue = [[Math.floor(x), Math.floor(y), ""]];
  walkable[queue[0][1]][queue[0][0]] = false;
  for (const [column, row, path] of queue) {
    if (column === Math.floor(target.x) && row === Math.floor(target.y)) {
      for (const key of path) {
        listeners.keydown({ key });
        // Une cellule à 2,25 unités/s, en deux pas de moins de 250 ms.
        debug.step(0.5 / 2.25);
        debug.step(0.5 / 2.25);
        listeners.keyup({ key });
      }
      const player = getState().playerFps;
      assert.ok(Math.hypot(player.x - target.x, player.y - target.y) <= (destination === "altar" ? 1.35 : 0.62), id);
      return;
    }
    for (const [key, [mx, my]] of Object.entries(directions)) {
      if (!walkable[row + my]?.[column + mx]) continue;
      walkable[row + my][column + mx] = false;
      queue.push([column + mx, row + my, path + key]);
    }
  }
  assert.fail(id + " : aucun chemin vers " + destination);
}

async function purify(portalId, explore = false) {
  interact(portalId);
  assert.equal(getState().mode, "fps");
  settle();
  const count = getState().fpsRemaining;
  assert.ok(count > 1);
  knockOut(0, true);
  await resume();
  interact(portalId);
  assert.equal(getState().fpsRemaining, count - 1);
  settle();
  for (let i = 1; i < count; i++) knockOut(i, true);
  const { detour, walkable } = debug.fpsMissionSnapshot();
  if (detour) {
    const { x, y } = detour.shortcut;
    assert.equal(walkable[y][x], false, portalId + " : traverse ouverte avant la découverte");
  }
  if (explore) {
    assert.equal(detour.found, false);
    const before = rewards();
    walkFps("detour");
    const { x, y } = detour.shortcut;
    walkable[y][x] = true;
    assert.deepEqual(debug.fpsMissionSnapshot().walkable, walkable, portalId + " : traverse fermée");
    assert.ok(save.getProgress().takenPickupIds.includes(detour.id));
    assert.equal(rewards().currencies.yomiAsh, before.currencies.yomiAsh + 1);
    assert.equal(rewards().score, before.score + 250);
  }
  walkFps();
  game.interact();
  assert.equal(getState().mode, "side");
  const before = rewards();
  await resume();
  interact(portalId);
  assert.ok(getState().fpsPurified);
  assert.equal(getState().fpsRemaining, 0);
  settle();
  if (explore) {
    assert.equal(debug.fpsMissionSnapshot().detour.found, true);
    assert.deepEqual(debug.fpsMissionSnapshot().walkable, walkable, portalId + " : traverse refermée à la reprise");
    walkFps("detour");
    assert.deepEqual(rewards(), before, portalId + " : double récompense pour la cache");
  }
  walkFps();
  game.interact();
  assert.equal(getState().mode, "side");
  assert.deepEqual(rewards(), before, portalId + " : autel crédité deux fois");
  settle();
  return count;
}

// Rejouer les intérieurs après le générique détecte aussi les retours vers
// d'anciens chapitres qui pourraient effacer la victoire ou bloquer la suite.
async function completeEpilogue() {
  const overall = () => game.campaignSnapshot().completion.overall;
  assert.equal(overall().done, 64);
  for (const id of linearRoute) {
    const area = levels.areas[id];
    if (id !== getState().sideAreaId) {
      assert.ok(game.openCampaign());
      assert.ok(game.campaignAction("travel", id).ok, id);
      settle();
      assert.equal(getState().sideAreaId, id);
    }
    for (const item of area.pickups.filter(p => p.kind === "fragment")) {
      if (save.getProgress().takenPickupIds.includes(item.id)) continue;
      debug.setPlayer2d({ x: item.x - 7, y: item.y - 7, vx: 0, vy: 0 });
      debug.step(1 / 60);
      assert.ok(save.getProgress().takenPickupIds.includes(item.id));
    }
    for (const gate of area.portals.filter(p => p.type === "fps" && !p.rescue)) {
      const before = overall().done;
      if (gate.campaignMission) {
        interact(gate.id);
        settle();
        assert.equal(getState().fpsRemaining, 0);
        walkFps("detour");
        walkFps();
        game.interact();
        settle();
      } else {
        await purify(gate.id);
      }
      assert.equal(overall().done, before + 1, gate.id);
      assert.equal(save.getProgress().completed, true, gate.id);
    }
  }
  assert.equal(overall().done, 96);
  assert.ok(game.openCampaign());
  for (const quest of game.campaignSnapshot().quests) {
    if (quest.state.status === "available") assert.ok(game.campaignAction("accept-quest", quest.id).ok);
    assert.ok(game.campaignAction("claim-quest", quest.id).ok, quest.id);
  }
  game.closeCampaign();
  await resume();
  assert.deepEqual(overall(), { done: 100, total: 100, percent: 100 });
  const { weapons, pendingRewards } = game.campaignSnapshot().completion;
  assert.equal(weapons.done + pendingRewards, weapons.total);
  assert.equal(getState().kills, 252);
  console.log("Épilogue terminé, 100 étapes sur 100 après reprise");
  await completeRescues();
  await testDuels();
}

async function testDuels() {
  assert.equal(levels.duelists.length, 13);
  assert.equal(new Set(levels.duelists.map(d => d.id)).size, 13);
  assert.equal(new Set(levels.duelArenas.map(a => a.map.join(""))).size, 4);
  const courts = levels.duelArenas.concat([...levels.bossRush, ...levels.oaths, ...levels.alliances].map(d => d.court));
  assert.equal(new Set(courts.map(a => a.map.join(""))).size, 21);
  assert.equal(new Set(levels.alliances.flatMap(a => a.fighters.map(f => f.id))).size, 10);
  assert.equal(new Set(levels.oaths.map(d => d.oath)).size, 6);
  assert.equal(new Set(levels.bossRush.map(d => d.id)).size, 6);
  for (const court of courts) {
    const { map, start, boss } = court;
    assert.ok(map.every(row => row.length === map[0].length && /^1[01]+1$/.test(row)), court.label);
    assert.ok(!map[0].includes("0") && !map.at(-1).includes("0"), court.label);
    const queue = [[Math.floor(start[0]), Math.floor(start[1])]];
    const cells = new Set(queue.map(String));
    for (const [x, y] of queue) {
      for (const point of [[x - 1, y], [x, y + 1], [x + 1, y], [x, y - 1]]) {
        if (map[point[1]]?.[point[0]] !== "0" || cells.has(String(point))) continue;
        queue.push(point);
        cells.add(String(point));
      }
    }
    assert.ok(cells.has([Math.floor(boss[0]), Math.floor(boss[1])].join(",")));
    if (court.partner) {
      assert.ok(cells.has(court.partner.map(Math.floor).join(",")));
      // Une silhouette peut être soumise au Canvas puis complètement
      // occultée. Tester aussi les lignes de vue réelles depuis l'entrée.
      for (const [x, y] of [court.boss, court.partner]) {
        for (const offset of [-0.38, 0, 0.38]) {
          const dx = x + offset - start[0], dy = y - start[1];
          assert.ok(Math.abs(dx) < -dy * Math.tan(Math.PI / 6), court.label);
          for (let i = 0; i <= 100; i++) {
            const column = Math.floor(start[0] + dx * i / 100);
            const row = Math.floor(start[1] + dy * i / 100);
            assert.equal(map[row][column], "0", court.label + " silhouette masquée");
          }
        }
      }
    }
    assert.equal(cells.size, map.join("").replaceAll("1", "").length, court.label);
  }
  assert.ok(game.openCampaign());
  const first = levels.duelists[0].id;
  assert.equal(game.campaignAction("duel", "invalid").ok, false);
  assert.equal(game.campaignSnapshot().duels.done, 0);
  const campaign = () => {
    const data = save.load();
    delete data.revision;
    delete data.updatedAt;
    delete data.progress.duelTimes;
    delete data.progress.oathTimes;
    delete data.progress.allianceTimes;
    delete data.progress.huntTimes;
    delete data.progress.bossRush;
    return { data, state: getState(), area: snapshot() };
  };
  const initial = campaign();
  const enter = (id, ids = [id]) => {
    assert.ok(game.campaignAction("duel", id).ok, id);
    assert.equal(getState().duelId, id);
    assert.equal(getState().campaignSeals, initial.state.campaignSeals);
    assert.equal(getState().kills, initial.state.kills);
    assert.equal(getState().mode, "fps");
    assert.equal(getState().fpsRemaining, ids.length);
    assert.ok(!game.campaignAction("duel", first).ok);
    assert.deepEqual(debug.combatSnapshot().fpsEnemies.map(e => e.rosterId), ids);
    assert.ok(debug.fpsMissionSnapshot().startWalkable);
    assert.deepEqual(debug.fpsMissionSnapshot().invalidEnemyPositions, []);
    settle();
  };
  enter(first);
  const ammo = getState().ammo;
  game.ranged();
  assert.equal(getState().ammo, ammo - 1);
  debug.setPlayerCombat({ invulnerable: 0 });
  assert.ok(debug.damagePlayer(12, { material: "spirit" }));
  game.interact();
  assert.deepEqual(campaign(), initial);
  assert.equal(game.campaignSnapshot().duels.last.outcome, "left");
  enter(first);
  debug.setPlayerCombat({ invulnerable: 0 });
  assert.ok(debug.damagePlayer(999));
  const now = performance.now();
  for (let i = 1; i <= 90 && getState().status === "dying"; i++) nextFrame(now + i * 33);
  assert.equal(game.campaignSnapshot().duels.last.outcome, "lost");
  assert.deepEqual(campaign(), initial);
  assert.deepEqual(save.getProgress().duelTimes, {});

  // Aucune modification de la position ni des PV pour ce contrôle.
  // Chacun doit détecter le joueur immobile puis effectuer un premier coup.
  for (const { id } of levels.duelists) {
    enter(id);
    const hp = getState().health;
    for (let n = 0; n < 900 && getState().health === hp; n++) debug.step(1 / 30);
    assert.ok(getState().health < hp, id + " n’engage pas le duel en 30 s");
    game.interact();
    assert.deepEqual(campaign(), initial);
  }

  const win = (id, delay) => {
    enter(id);
    game.pause();
    debug.step(0.25);
    game.pause();
    for (let i = 0; i < delay; i++) debug.step(0.2);
    const p = getState().playerFps;
    debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.42, hp: 1 });
    assert.ok(game.attack());
    for (let n = 0; n < 15 && getState().mode === "fps"; n++) debug.step(0.1);
    assert.equal(getState().status, "campaign", id);
    assert.equal(game.campaignSnapshot().duels.last.outcome, "won");
    assert.deepEqual(campaign(), initial);
    return save.getProgress().duelTimes[id];
  };
  for (const { id } of levels.duelists) assert.ok(win(id, 2) > 0);
  const best = save.getProgress().duelTimes[first];
  assert.equal(win(first, 4), best);
  assert.equal(game.campaignSnapshot().duels.last.record, false);
  assert.ok(win(first, 0) < best);
  assert.equal(game.campaignSnapshot().duels.last.record, true);

  const times = save.getProgress().duelTimes;
  const begin = () => {
    assert.ok(game.campaignAction("duel", "procession").ok);
    assert.equal(getState().bossRushRound, 1);
    assert.equal(getState().health, 100);
    settle();
  };
  const defeat = round => {
    const p = getState().playerFps;
    debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.44, hp: 1 });
    debug.setPlayerCombat({ playerStagger: 0, invulnerable: 20 });
    assert.ok(game.attack());
    for (let n = 0; n < 20 && getState().bossRushRound === round; n++) debug.step(0.1);
  };
  begin();
  debug.setHealth(44);
  const before = getState().ammo;
  game.ranged();
  const remaining = getState().ammo;
  assert.equal(remaining, before - 1);
  settle();
  defeat(1);
  assert.equal(getState().bossRushRound, 2);
  assert.equal(getState().health, 56);
  assert.equal(getState().ammo, remaining);
  game.interact();
  assert.deepEqual(save.getProgress().bossRush, { cleared: 1, bestMs: 0 });
  assert.deepEqual(campaign(), initial);

  // Laisser chaque adversaire engager le joueur immobile à sa position
  // de départ. Seule la victoire qui suit le premier coup est assistée.
  for (const observe of [true, false]) {
    begin();
    for (const [i, boss] of levels.bossRush.entries()) {
      if (i) settle();
      assert.equal(getState().duelId, boss.id);
      assert.equal(getState().bossRushRound, i + 1);
      const enemy = debug.combatSnapshot().fpsEnemies[0];
      assert.equal(enemy.hp, boss.hp);
      assert.equal(enemy.rosterId, boss.id);
      assert.ok(debug.fpsMissionSnapshot().startWalkable);
      assert.deepEqual(debug.fpsMissionSnapshot().invalidEnemyPositions, []);
      if (observe) {
        const hp = getState().health;
        for (let n = 0; n < 900 && getState().health === hp; n++) debug.step(1 / 30);
        assert.ok(getState().health < hp, boss.id + " n’engage pas le combat");
        debug.setHealth(100);
      }
      defeat(i + 1);
    }
    assert.equal(game.campaignSnapshot().duels.last.outcome, "won");
    assert.equal(game.campaignSnapshot().duels.last.record, true);
    assert.equal(save.getProgress().bossRush.cleared, 6);
    assert.ok(save.getProgress().bossRush.bestMs > 0);
    assert.deepEqual(save.getProgress().duelTimes, times);
    assert.deepEqual(campaign(), initial);
  }
  const record = save.getProgress().bossRush;
  begin();
  debug.setPlayerCombat({ invulnerable: 0 });
  debug.damagePlayer(999);
  const end = performance.now();
  for (let i = 1; i <= 90 && getState().status === "dying"; i++) nextFrame(end + i * 33);
  assert.equal(game.campaignSnapshot().duels.last.outcome, "lost");
  assert.deepEqual(save.getProgress().bossRush, record);
  assert.deepEqual(campaign(), initial);

  // Un boss tué en dehors des conditions ne peut pas donner un record.
  for (const { id, oath, hp } of levels.oaths) {
    enter(id);
    assert.equal(debug.combatSnapshot().fpsEnemies[0].hp, hp);
    if (oath === "untouched") debug.setHealth(99);
    if (oath === "blade") {
      game.ranged();
      settle();
    }
    const p = getState().playerFps;
    debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.42, hp: 1 });
    assert.ok(game.attack());
    for (let n = 0; n < 20 && getState().mode === "fps"; n++) debug.step(0.1);
    assert.equal(game.campaignSnapshot().duels.last.outcome, "broken", id);
    assert.deepEqual(save.getProgress().oathTimes, {});
    assert.deepEqual(campaign(), initial);
  }
  const blade = levels.oaths.find(d => d.oath === "blade").id;
  enter(blade);
  game.interact();
  assert.equal(game.campaignSnapshot().duels.last.outcome, "left");
  assert.equal(game.campaignSnapshot().duels.kept, 0);
  const winBlade = delay => {
    enter(blade);
    for (let i = 0; i < delay; i++) debug.step(0.1);
    const p = getState().playerFps;
    debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.42, hp: 1 });
    game.attack();
    for (let n = 0; n < 20 && getState().mode === "fps"; n++) debug.step(0.1);
    assert.equal(game.campaignSnapshot().duels.last.outcome, "won");
    return save.getProgress().oathTimes[blade];
  };
  const oathRecord = winBlade(0);
  assert.ok(oathRecord > 0);
  assert.equal(winBlade(3), oathRecord);
  assert.equal(game.campaignSnapshot().duels.last.record, false);
  // Les deux ordres de victoire comptent. La première chute, même
  // suivie d'un retour au refuge, ne valide jamais le combat à elle seule.
  const strike = slot => {
    const p = getState().playerFps;
    debug.setFpsEnemy(slot, { x: p.x, y: p.y - 0.42, hp: 1 });
    assert.ok(game.attack());
    for (let n = 0; n < 12 && getState().mode === "fps"; n++) debug.step(0.1);
  };
  const pair = levels.alliances[0];
  for (const abandon of [true, false]) {
    enter(pair.id, pair.fighters.map(f => f.id));
    strike(1);
    assert.equal(getState().mode, "fps");
    assert.equal(getState().fpsRemaining, 1);
    if (abandon) game.interact();
    else {
      debug.setPlayerCombat({ invulnerable: 0 });
      assert.ok(debug.damagePlayer(999));
      const start = performance.now();
      for (let i = 1; i <= 90 && getState().status === "dying"; i++) nextFrame(start + i * 33);
    }
    assert.equal(game.campaignSnapshot().duels.last.outcome, abandon ? "left" : "lost");
    assert.deepEqual(save.getProgress().allianceTimes, {});
    assert.deepEqual(campaign(), initial);
  }
  for (const [i, alliance] of levels.alliances.entries()) {
    // Laisser les deux adversaires s'approcher sans que la défaite
    // d'Akio masque un partenaire coincé derrière le premier assaillant.
    for (const dt of [0.033, 1 / 60]) {
      enter(alliance.id, alliance.fighters.map(f => f.id));
      const attackers = new Set();
      debug.setPlayerCombat({ invulnerable: 20 });
      for (let t = 0; t < 18 && attackers.size < 2; t += dt) {
        debug.step(dt);
        for (const foe of debug.combatSnapshot().fpsEnemies) {
          if (foe.ai.state === "attack") attackers.add(foe.rosterId);
        }
      }
      assert.equal(attackers.size, 2, alliance.id + " · une attaque manque à " + dt);
      game.interact();
    }
    enter(alliance.id, alliance.fighters.map(f => f.id));
    strike(i % 2);
    assert.equal(game.campaignSnapshot().duels.defeatedPairs, i);
    strike(1 - i % 2);
    assert.equal(game.campaignSnapshot().duels.last.outcome, "won");
    assert.ok(save.getProgress().allianceTimes[alliance.id] > 0);
    assert.deepEqual(campaign(), initial);
  }
  const pairTimes = save.getProgress().allianceTimes;
  enter(pair.id, pair.fighters.map(f => f.id));
  settle();
  strike(1);
  strike(0);
  assert.equal(game.campaignSnapshot().duels.last.record, false);
  assert.deepEqual(save.getProgress().allianceTimes, pairTimes);
  assert.equal(new Set(levels.hunts.map(d => d.court)).size, 10);
  const regent = levels.hunts.find(h => h.id === "giant-10-yomi-no-kanrei");
  enter(regent.id);
  debug.setFpsEnemy(0, { hp: regent.hp * 0.25 });
  debug.step(0.1);
  const finalPhase = debug.combatSnapshot().fpsEnemies[0];
  assert.equal(finalPhase.phase, 3);
  assert.equal(finalPhase.equipmentAttached, true, "Le Kanrei a sauté le déploiement du nodachi");
  game.interact();
  assert.deepEqual(save.getProgress().huntTimes, {});
  for (const [i, hunt] of levels.hunts.entries()) {
    enter(hunt.id);
    assert.ok(courts.includes(hunt.court));
    assert.equal(game.campaignSnapshot().duels.hunted, i);
    const { phases, detachableParts } = global.KageMassiveBossProfiles[hunt.id];
    const [part] = detachableParts;
    for (const [index, phase] of phases.entries()) {
      const [high, low] = phase.healthRange;
      debug.setFpsEnemy(0, { hp: Math.round(hunt.hp * (high + low) / 2) });
      debug.step(0.1);
      const giant = debug.combatSnapshot().fpsEnemies[0];
      assert.equal(giant.phase, index + 1, hunt.id);
      const armed = part.attachPhase ? index >= phases.findIndex(p => p.id === part.attachPhase)
        : !(index && part.detachTransition);
      assert.equal(giant.equipmentAttached, armed, hunt.id + " " + phase.id);
    }
    strike(0);
    assert.equal(game.campaignSnapshot().duels.last.outcome, "won");
    assert.ok(save.getProgress().huntTimes[hunt.id] > 0);
    assert.deepEqual(campaign(), initial);
  }
  const huntTimes = save.getProgress().huntTimes;
  assert.deepEqual(save.getProgress().duelTimes, times);
  assert.deepEqual(save.getProgress().bossRush, record);
  assert.deepEqual(campaign(), initial);
  game.closeCampaign();
  assert.equal(game.campaignAction("duel", first).ok, false);
  await resume();
  assert.equal(game.campaignSnapshot().duels.kept, 1);
  assert.equal(game.campaignSnapshot().duels.defeatedPairs, 5);
  assert.equal(game.campaignSnapshot().duels.hunted, 10);
  assert.deepEqual(save.getProgress().huntTimes, huntTimes);
  assert.deepEqual(save.getProgress().allianceTimes, pairTimes);
  assert.equal(save.getProgress().oathTimes[blade], oathRecord);
  assert.equal(game.campaignSnapshot().duels.done, 13);
  assert.equal(game.campaignSnapshot().duels.rush.bestMs, record.bestMs);
  console.log("Procession des six, transferts, repli, records et défaites vérifiés");
  assert.equal(game.campaignSnapshot().completion.overall.percent, 100);
  console.log("13 duels, 6 serments, 5 alliances, 10 chasses, 21 arènes, défaite, repli et records vérifiés");
}

async function completeRescues() {
  const progress = () => game.campaignSnapshot().completion;
  assert.deepEqual(progress().rescues, { done: 0, total: 5 });
  assert.deepEqual(progress().lanterns, { done: 0, total: 10 });
  for (const [index, mission] of levels.rescueFpsMissions.entries()) {
    const area = levels.areas[mission.sourceAreaId];
    const gate = area.portals.find(p => p.rescue);
    assert.ok(game.openCampaign());
    assert.ok(game.campaignSnapshot().travel.destinations.find(d => d.areaId === area.id).rescue);
    assert.ok(game.campaignAction("travel", area.id).ok);
    settle();
    const enter = () => {
      interact(gate.id);
      assert.equal(getState().mode, "fps");
      assert.equal(debug.fpsMissionSnapshot().id, mission.id);
      mission.enemies.forEach(([x, y], i) => debug.setFpsEnemy(i, { x, y, hurtTimer: 300 }));
      settle();
    };
    enter();
    game.interact(); // Repli au point de départ avec la commande tactile.
    assert.equal(getState().mode, "side");
    settle();
    enter();
    walkFps();
    game.interact();
    assert.equal(getState().mode, "fps", "Autel ouvert sans les deux lanternes");
    const first = index % 2;
    walkFps(first);
    assert.equal(progress().lanterns.done, index * 2 + 1);
    if (index === 0) {
      await dieAndResume();
      assert.equal(progress().lanterns.done, 1);
      assert.equal(progress().rescues.done, 0);
      assert.match(elements.get("end-completion").textContent, /Sauvetages bonus 0\/5 · Lanternes 1\/10/);
      enter();
    }
    listeners.keydown({ key: "v" });
    listeners.keyup({ key: "v" });
    assert.equal(getState().mode, "side");
    assert.equal(getState().nearbyPortal, gate.id);
    await resume();
    enter();
    assert.equal(debug.fpsMissionSnapshot().lanterns[first].found, true);
    const before = rewards();
    walkFps(1 - first);
    assert.equal(progress().lanterns.done, index * 2 + 2);
    game.interact();
    assert.equal(getState().mode, "fps", "Autel activé à distance");
    walkFps();
    assert.equal(getState().fpsRemaining, mission.enemies.length);
    game.interact();
    assert.equal(getState().mode, "side");
    assert.equal(rewards().kills, before.kills);
    assert.equal(rewards().score, before.score + mission.reward.score);
    for (const [id, value] of Object.entries(mission.reward.currencies)) {
      assert.equal(rewards().currencies[id], before.currencies[id] + value);
    }
    const after = rewards();
    await resume();
    assert.equal(progress().rescues.done, index + 1);
    assert.equal(progress().overall.percent, 100);
    assert.ok(save.getProgress().completed);
    enter();
    assert.equal(getState().fpsRemaining, 0);
    walkFps();
    game.interact();
    settle();
    assert.deepEqual(rewards(), after);
  }
  console.log("5 sauvetages, 10 lanternes, chronique conservée à 100 %");
}

async function traverse(run) {
  walkRoute = run === 1;
  game.newGame();
  await game.start();
  assert.equal(save.load().settings.reducedMotion, true);
  assert.equal(getState().campaignCompatibilityMode, false);
  assert.equal(getState().kills, 0);
  assert.equal(getState().campaignSeals, 0);
  const start = game.campaignSnapshot();
  assert.deepEqual(start.completion.story, { done: 0, total: 35, percent: 0 });
  assert.deepEqual(start.completion.overall, { done: 0, total: 100, percent: 0 });
  assert.deepEqual(start.completion.weapons, { done: 3, total: 53 });
  assert.deepEqual(start.completion.rescues, { done: 0, total: 5 });
  assert.deepEqual(start.completion.lanterns, { done: 0, total: 10 });
  assert.equal(start.duels.done, 0);
  assert.equal(start.completion.elapsed, 0);
  assert.deepEqual(start.travel.destinations, []);
  assert.ok(game.openCampaign());
  assert.equal(game.campaignAction("travel", linearRoute.at(-1)).ok, false);
  game.closeCampaign();
  game.pause();
  nextFrame(performance.now() + 120000);
  assert.equal(game.campaignSnapshot().completion.elapsed, 0);
  game.pause();
  debug.step(0.2);
  assert.equal(game.campaignSnapshot().completion.elapsed, 0.2);
  if (run === 3) {
    for (const quest of start.quests.filter(q => q.state.status === "available")) {
      assert.ok(game.campaignAction("accept-quest", quest.id).ok);
    }
  }
  assert.equal(start.completion.fragments.done, 0);
  let kills = 0;
  let seals = 0;
  for (const [index, areaId] of linearRoute.entries()) {
    const area = levels.areas[areaId];
    const exit = area.objectivePortalId;
    const checkpoint = area.checkpoints[0];
    assert.equal(getState().sideAreaId, areaId);
    assert.equal(snapshot().aliveEnemyIds.length, area.enemies.length, areaId);
    assert.ok(debug.gameplayPortalIds().every(id => !legacyShortcutPortalIds.includes(id)));
    assert.ok(portal(exit).locked, exit);
    if (!walkRoute) {
      interact(exit);
      assert.equal(getState().pendingTravel, null);
      assert.equal(getState().portalConfirmation, null);
    }
    if (index === 0) await dieAndResume();
    if (walkRoute) walkTo(checkpoint.x);
    else debug.setPlayer2d({ x: checkpoint.x - getState().player2d.w / 2, y: 273, vx: 0, vy: 0 });
    debug.step(1 / 60);
    assert.ok(getState().consumedCheckpoints.includes(checkpoint.id), checkpoint.id);
    if (index === 0) await dieAndResume();
    const fps = area.portals.find(p => p.type === "fps" && !p.rescue && (p.campaignMission || run === 3));
    if (fps && run === 2) {
      kills += await purify(fps.id);
      assert.ok(portal(exit).locked);
    }
    const enemies = area.enemies.map((_, i) => i);
    if (run === 2) enemies.reverse();
    for (const i of enemies) {
      if (snapshot().enemies[i].dead) continue;
      knockOut(i, false);
      if (i === enemies[0]) {
        const alive = snapshot().aliveEnemyIds;
        await resume();
        assert.deepEqual(snapshot().aliveEnemyIds, alive, areaId);
      }
    }
    kills += enemies.length;
    if (run === 3) {
      const fragment = area.pickups.find((p) => p.kind === "fragment");
      if (fragment) {
        const surface = area.platforms.find(p => p.id === fragment.platformId);
        assert.equal(fragment.y, surface.y - 20);
        debug.setPlayer2d({ x: fragment.x - 7, y: surface.y - 27, vx: 0, vy: 0 });
        debug.step(1 / 60);
        assert.ok(save.getProgress().takenPickupIds.includes(fragment.id), areaId);
        await resume();
        assert.ok(!snapshot().remainingPickupIds.includes(fragment.id));
      }
    }
    for (const target of area.objectiveTargets || []) interact(target.portalId);
    assert.ok(snapshot().objective.completed, areaId);
    assert.ok(save.load().campaign.completedZoneIds.includes(area.campaignZoneId), areaId);
    if (fps && run !== 2) {
      if (fps.campaignMission) assert.ok(portal(exit).locked);
      if (fps.campaignMission) assert.equal(game.campaignSnapshot().travel.available, false);
      kills += await purify(fps.id, run === 3 && fps.campaignMission);
    }
    if (area.requiredFpsMissionId) seals++;
    await resume();
    assert.equal(getState().campaignSeals, seals);
    const { completion } = game.campaignSnapshot();
    assert.equal(completion.story.done, index + 1 + seals);
    assert.equal(completion.zones.done, index + 1);
    assert.equal(completion.objectives.done, index + 1);
    assert.equal(completion.seals.done, seals);
    assert.equal(completion.story.percent, Math.floor(100 * (index + 1 + seals) / 35));
    if (run === 3 && index === linearRoute.length - 1) {
      const travel = game.campaignSnapshot().travel;
      assert.deepEqual(travel.destinations.map(d => d.areaId), linearRoute);
      assert.ok(travel.destinations.every(d => !d.fragment && !d.cache));
      const { score, currencies } = rewards();
      debug.warpToPortal(fps.id);
      assert.equal(getState().nearbyPortal, fps.id);
      for (const target of [linearRoute[0], areaId]) {
        assert.ok(game.openCampaign());
        assert.ok(game.campaignAction("travel", target).ok);
        game.interact();
        assert.equal(getState().mode, "side", "ignorer le seuil FPS pendant le voyage");
        assert.equal(getState().pendingTravel.areaId, target);
        settle();
        assert.equal(getState().sideAreaId, target);
        assert.equal(save.getProgress().checkpoint, levels.areas[target].checkpoints[0].id);
        await resume();
        assert.equal(getState().sideAreaId, target);
        assert.equal(rewards().score, score);
        assert.deepEqual(rewards().currencies, currencies);
        assert.equal(game.campaignSnapshot().completion.story.done, 35);
      }
      for (const quest of game.campaignSnapshot().quests) {
        assert.equal(quest.state.status, "ready", quest.id);
        assert.ok(game.campaignAction("claim-quest", quest.id).ok);
        assert.equal(game.campaignAction("claim-quest", quest.id).ok, false);
      }
    }
    assert.equal(getState().kills, kills);
    assert.deepEqual(snapshot().aliveEnemyIds, []);
    if (index === 1 || (run === 2 && index > 0)) {
      const previous = levels.areas[linearRoute[index - 1]];
      const forward = previous.portals.find(p => p.id === previous.objectivePortalId);
      const back = area.portals.find(p => p.linkId === forward.linkId && p.bidirectional);
      assert.equal(back.destination.areaId, previous.id);
      if (forward.type !== "warp") assert.equal(back.visual, forward.visual);
      for (const [gate, destination] of [[back, previous.id], [forward, areaId]]) {
        assert.equal(portal(gate.id).locked, false, gate.id);
        interact(gate.id);
        if (gate.requiresConfirmation) {
          assert.ok(getState().portalConfirmation, gate.id);
          game.interact();
        }
        settle();
        assert.equal(getState().sideAreaId, destination, gate.id);
        assert.deepEqual(snapshot().aliveEnemyIds, []);
      }
      assert.equal(game.campaignSnapshot().completion.story.done, index + 1 + seals);
    }
    assert.equal(portal(exit).locked, false, exit);
    interact(exit);
    if (area.portals.find(p => p.id === exit).requiresConfirmation) {
      assert.ok(getState().portalConfirmation, exit);
      assert.equal(getState().status, "playing");
      game.interact();
    }
    settle();
  }
  const { campaign, progress } = save.load();
  assert.equal(campaign.completedObjectiveIds.length, 28);
  assert.equal(campaign.completedZoneIds.length, 28);
  assert.equal(campaign.completedActs.length, 7);
  assert.equal(progress.defeatedEnemyIds.length, kills);
  assert.equal(progress.consumedCheckpointIds.length, 28);
  assert.equal(progress.legacySealIds.length, run === 3 ? 2 : 0);
  assert.equal(getState().campaignSeals, 7);
  assert.equal(getState().status, "ended");
  assert.equal(progress.completed, true);
  assert.equal(save.hasContinue(), true, "la chronique reste accessible après la victoire");
  assert.equal(elements.get("restart-button").dataset.action, "continue");
  const { completion } = game.campaignSnapshot();
  assert.equal(completion.fragments.total, 21);
  for (let order = 1; order <= 7; order++) {
    const pages = completion.fragments.entries.filter(p => p.act === order);
    assert.equal(pages.length, 3);
    if (run === 3) assert.ok(pages.every(p => p.found));
  }
  assert.deepEqual(completion.contracts, { done: run === 3 ? 4 : 0, total: 4 });
  assert.deepEqual(completion.optional, { done: run === 3 ? 3 : 0, total: 3 });
  assert.deepEqual(completion.caches, { done: run === 3 ? 7 : 0, total: 7 });
  assert.equal(Object.keys(progress.timeByAct).length, 7);
  assert.ok(completion.route.every(act => act.time.side > 0 && act.time.fps > 0));
  const measured = completion.route.reduce((sum, act) => sum + act.time.side + act.time.fps, 0);
  assert.ok(Math.abs(measured - completion.elapsed) < 0.001);
  assert.deepEqual(progress.timeByAct, Object.fromEntries(completion.route.map(act => [act.id, act.time])));
  assert.ok(completion.route.every(act => act.zones.done === act.zones.total && act.seals.done === 1));
  assert.match(elements.get("end-completion").textContent, /Route 100 %/);
  if (run === 3) {
    assert.deepEqual(completion.overall, { done: 100, total: 100, percent: 100 });
    assert.ok(completion.route.every(a => a.completion.percent === 100));
    const summary = elements.get("end-completion").textContent;
    assert.match(summary, /Contrats 4\/4 · Fragments 21\/21/);
    assert.match(summary, /Intérieurs secrets 3\/3 · Arsenal \d+\/53/);
  }
  await resume();
  assert.deepEqual(game.campaignSnapshot().completion.overall, completion.overall);
  assert.ok(game.openCampaign());
  assert.ok(game.campaignAction("travel", linearRoute[0]).ok);
  settle();
  assert.equal(getState().sideAreaId, linearRoute[0]);
  assert.equal(save.getProgress().completed, true);
  assert.deepEqual(snapshot().aliveEnemyIds, []);
  if (run === 2) {
    const page = levels.areas[linearRoute[0]].pickups.find(p => p.kind === "fragment");
    assert.ok(!save.getProgress().takenPickupIds.includes(page.id));
    debug.setPlayer2d({ x: page.x - 7, y: page.y - 7, vx: 0, vy: 0 });
    debug.step(1 / 60);
    assert.equal(game.campaignSnapshot().completion.overall.done, completion.overall.done + 1);
  }
  await resume();
  assert.equal(save.getProgress().completed, true);
  assert.equal(game.campaignSnapshot().completion.story.percent, 100);
  assert.equal(game.campaignSnapshot().completion.overall.done, completion.overall.done + Number(run === 2));
  if (run === 2) await completeEpilogue();
  console.log({ run, zones: campaign.completedZoneIds.length, seals, kills });
}

(async () => {
  save.reset();
  quotaExceeded = true;
  save.setProgress({ kills: 9 });
  save.setProgress({ score: 100 });
  assert.equal(save.getProgress().kills, 9);
  assert.ok(save.storageStatus().fallback);
  quotaExceeded = false;
  save.setProgress({ started: true });
  assert.equal(JSON.parse(storage.get(save.key)).progress.kills, 9);
  assert.ok(save.storageStatus().persistent);
  storage.set(save.key, JSON.stringify({ schema: 1, progress: { started: true, seals: 2 } }));
  assert.equal(save.load().campaign.compatibilityMode, true);
  save.setSetting("reducedMotion", true);
  for (let run = 1; run <= 3; run++) await traverse(run);
  console.log("Campaign playthrough smoke test passed.");
})();
