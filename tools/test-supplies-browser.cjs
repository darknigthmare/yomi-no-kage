"use strict";

// Exercices dans le vrai moteur, sans ajouter de commandes à la version publiée.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const probe = window.supplyProbe;
  const route = KageLevels.campaignRuntime.linearRoute;
  const counts = { health: 0, ammo: 0, wood: 0, metal: 0, tech: 0 };
  const requireState = (ok, message) => {
    if (!ok) throw new Error(probe.game.side.areaId + " · " + message);
  };
  await KageGame.start();
  KageGame.pause();
  for (const [i, id] of route.entries()) {
    const area = KageLevels.areas[id];
    const site = area.supply;
    const { game } = probe;
    const { side } = game;
    const player = side.player;
    probe.setCurrentSideArea(id, null, true);
    const props = probe.currentWorldProps().filter(p => p.id === site.propId);
    requireState(props.length === 1 && props[0].bottomY === 300 && !props[0].destructible,
      "support unique, visible et au sol");
    requireState(!area.platforms.some(p => p.ownerPropId === site.propId), "aucun appui à supprimer");
    await probe.requestBitmap(props[0].image).decode();
    side.cameraX = Math.max(0, site.x - 320);
    const paint = () => {
      probe.ctx.save();
      probe.ctx.translate(-side.cameraX, 0);
      requireState(probe.drawModularWorldProp(props[0]), "dessin du support");
      probe.ctx.restore();
    };
    paint();
    counts[site.kind]++;
    counts[site.material]++;
    const drops = () => probe.game.side.pickups.filter(p => p.supply && !p.taken);
    const enemies = side.enemies;
    // Isoler la portée du joueur sans déclencher le nettoyage de la zone.
    side.enemies = [];
    game.status = "playing";
    game.transition = game.attackCooldown = game.attackTimer = 0;
    game.settings.reducedMotion = Boolean(i % 2);
    const direction = i % 2 ? -1 : 1;
    const position = (distance, facing = direction, height = 0) => {
      player.x = site.x - distance * direction - player.w / 2;
      player.y = 300 - player.h - height;
      player.facing = facing;
    };
    const strike = (heavy = false) => {
      game.stamina = 100;
      game.attackCooldown = game.attackTimer = 0;
      requireState(probe.beginPlayerAttack(heavy ? "heavy" : "light"), "attaque");
      probe.resolvePlayerAttack();
    };
    position(24, -direction);
    strike();
    position(0, direction, 80);
    strike();
    position(110);
    strike(true);
    requireState(!game.openedSupplyIds.has(site.id) && drops().length === 0, "hors de portée");
    position(24);
    if (i === 0) {
      // Même en une seule image, ni les portes ni une cible plus proche
      // ne doivent laisser passer de tir. Un tir en hauteur manque le sceau.
      const gate = { type: "side", collision: "solidDoor", x: site.x - 16, blockWidth: 8 };
      area.portals.push(gate);
      strike();
      const shot = y => {
        side.projectiles = [{ x: site.x - 140, y, targetY: y, vx: 700, life: 1, damage: 1 }];
        probe.updateSideProjectiles(0.35);
      };
      shot(282);
      requireState(!game.openedSupplyIds.has(site.id) && !side.projectiles.length, "porte fermée");
      area.portals.pop();
      shot(205);
      requireState(!game.openedSupplyIds.has(site.id), "tir en hauteur");
      const enemy = enemies[0];
      const x = enemy.x;
      side.enemies = [enemy];
      enemy.x = site.x - 85;
      shot(282);
      requireState(!game.openedSupplyIds.has(site.id) && !side.projectiles.length, "ennemi devant");
      enemy.x = site.x + 43;
      const hp = enemy.hp;
      shot(282);
      requireState(enemy.hp < hp, "ennemi derrière atteint");
      enemy.x = x;
      side.enemies = [];
    } else if (i % 3 === 0) {
      position(85);
      game.attackCooldown = 0;
      game.ammoByType.kunai = game.ammo = 2;
      probe.performRanged();
      probe.updateSideProjectiles(0.45);
    } else strike(i % 3 === 1);
    requireState(game.openedSupplyIds.has(site.id), "sceau ouvert");
    paint();
    const debris = () => side.particles.filter(p => p.kind === "splinter" && p.supplyId === site.id);
    if (game.settings.reducedMotion) {
      requireState(!side.particles.some(p => p.kind === "splinter"), "aucun éclat en mode réduit");
    }
    requireState(debris().length === (game.settings.reducedMotion ? 0 : 13), "mode réduit");
    for (let frame = 0; frame < 20; frame++) {
      probe.updateParticles(side.particles, 1 / 30);
      requireState(debris().every(p => p.y <= 300), "sol des débris");
    }
    requireState(debris().length === 0, "fin des particules");
    position(0);
    strike();
    game.health = 100;
    game.ammoByType.kunai = game.ammo = probe.rangedAmmoCapacity(probe.currentRangedWeapon());
    probe.updateSidePickups();
    requireState(drops().length === 1 && drops()[0].sourceId === site.id, "réserve pleine, dépôt unique");
    side.enemies = enemies;
    game.status = "paused";
    if (i === 0) {
      await KageGame.start({ continue: true });
      KageGame.pause();
    } else {
      probe.setCurrentSideArea(route[i - 1], null, true);
      probe.setCurrentSideArea(id, null, true);
    }
    requireState(drops().length === 1 && drops()[0].sourceId === site.id, "dépôt conservé");
    const fresh = probe.game;
    const p = fresh.side.player;
    p.x = site.x - p.w / 2;
    p.y = 300 - p.h;
    fresh.health = 58;
    fresh.ammoByType.kunai = fresh.ammo = 0;
    const score = fresh.score;
    probe.updateSidePickups();
    probe.updateSidePickups();
    requireState(fresh[site.kind] === (site.kind === "health" ? 74 : 3)
      && fresh.score === score + 100 && !drops().length, "gain unique");
  }
  await KageGame.start({ continue: true });
  KageGame.pause();
  const report = KageGame.campaignSnapshot().completion;
  requireState(probe.game.openedSupplyIds.size === route.length, "ouvertures rechargées");
  for (const id of route) {
    probe.setCurrentSideArea(id, null, true);
    requireState(!probe.sealedSupply() && !probe.game.side.pickups.some(p => p.supply && !p.taken)
      && probe.game.takenPickupIds.has(KageLevels.areas[id].supply.id), "aucune duplication");
  }
  // Les objets ordinaires restent disponibles à pleine capacité, même
  // quand ils ne proviennent pas d’une réserve scellée.
  let ordinary = 0;
  for (const id of route) {
    probe.setCurrentSideArea(id, null, true);
    const { game } = probe;
    const player = game.side.player;
    for (const item of game.side.pickups.filter(p => !p.supply && ["ammo", "health"].includes(p.kind))) {
      player.x = item.x - player.w / 2;
      player.y = item.y;
      game.health = 100;
      game.ammoByType.kunai = game.ammo = 8;
      probe.updateSidePickups();
      requireState(!item.taken && !game.takenPickupIds.has(item.sourceId), "objet perdu à pleine capacité");
      game.health = 50;
      game.ammoByType.kunai = game.ammo = 0;
      probe.updateSidePickups();
      requireState(item.taken && game[item.kind] === (item.kind === "ammo" ? 0 : 50) + item.amount,
        "objet ordinaire indisponible après consommation");
      ordinary++;
    }
  }

  KageSave.clear();
  await KageGame.start();
  const { game } = probe;
  const action = () => KageGame.campaignAction("resupply");
  requireState(action().reason === "combat", "achat sans foyer");
  KageGame.debug.setActiveCheckpoint();
  requireState(KageGame.campaignAction("rest").reason === "full" && KageSave.load().hub.supplies === 2,
    "repos inutile facturé");
  const equip = ranged => KageGame.applyLoadout({ ...game.loadout, ranged });
  const weapons = KageArsenal.weapons.filter(w => w.maxAmmo > 0);
  const profile = KageSave.load();
  profile.unlocks.weapons.push(...weapons.map(w => w.id));
  KageSave.save(profile);
  for (const { id, ammoType, maxAmmo } of weapons) {
    equip(id);
    game.ammoByType[ammoType] = game.ammo = 0;
    requireState(action().reason === "funds", "achat sans fonds");
    const budget = KageSave.load();
    budget.currencies.mon = 120;
    KageSave.save(budget);
    requireState(action().ok && game.ammo === maxAmmo && KageSave.load().currencies.mon === 0,
      id + " achat plein");
    requireState(action().reason === "full", id + " achat répété");
  }
  for (const [small, large, type, total] of [["yumi-daikyu", "yumi-hankyu", "ya", 28],
    ["tanegashima-teppo", "tanegashima-cavalerie", "tamade", 10]]) {
    equip(large);
    game.ammoByType[type] = game.ammo = total;
    equip(small);
    requireState(KageSave.load().ammo[type] === total, "perte au changement de capacité");
    game.attackCooldown = 0;
    probe.performRanged();
    probe.updateHud();
    requireState(Number(document.getElementById("hud-ammo").textContent) === total - 1, "stock commun affiché");
    equip(large);
    requireState(game.ammo === total - 1 && KageSave.load().ammo[type] === total - 1, "stock commun après tir");
  }
  return { counts, supplies: report.supplies, total: report.overall.total, ordinary, weapons: weapons.length };
}

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.supplyProbe = { get game() {return game;}, ctx, currentWorldProps, requestBitmap,
          drawModularWorldProp, beginPlayerAttack, resolvePlayerAttack, performRanged, updateSideProjectiles,
          updateSidePickups, sealedSupply, updateParticles, setCurrentSideArea, rangedAmmoCapacity, currentRangedWeapon, updateHud };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const result = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual(result, { counts: { health: 14, ammo: 14, wood: 19, metal: 4, tech: 5 },
      supplies: { done: 28, total: 28 }, total: 100, ordinary: 80, weapons: 10 });
    console.log("OK — 28 réserves, mêlée, tir, obstacles, reprise, animation réduite", result);
  } finally { await browser.close(); }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
