"use strict";

// Impacts dans le moteur, puis relecture de la sauvegarde. Aucun crochet
// de test supplémentaire dans le jeu distribué.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { game, SCENERY_MATERIAL, SCENERY_BURSTS, setCurrentSideArea, currentWorldProps,
    isReactiveDetail, sideSceneryTarget, breakScenery, updateSideProjectiles,
    enterFps, currentMission, fpsInteriorFor, currentFpsMaterialScheme, fpsAtlasBitmap,
    requestBitmap, isFpsWalkableCell, breakFpsScenery, lineOfSight, beginPlayerAttack, resolvePlayerAttack } = sceneTest;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  const broken = game.brokenScenery;
  const results = { areas: 0, side: 0, missions: 0, fps: 0, bursts: 0, walls: 0 };
  const furniture = new Set();
  results.fragments = results.fires = 0;
  const { ctx, drawSceneryDebris } = sceneTest;
  // Mesurer le rendu réel à largeur identique. Un éclat monte au-dessus
  // du pied à l'impact puis tous retombent, y compris les panneaux en métal.
  async function debris(item, fps) {
    if (game.sceneryFires.has(item.id)) results.fires++;
    const material = SCENERY_MATERIAL[item.file];
    if (["fire", "cones", "spores"].includes(material) || item.file === "bassin-purification") return;
    await requestBitmap(item.image).decode();
    const reduced = game.settings.reducedMotion;
    const hit = broken.get(item.id);
    ctx.save();
    ctx.resetTransform();
    function render(age) {
      ctx.clearRect(0, 0, 240, 240);
      broken.set(item.id, { time: game.elapsed - age });
      drawSceneryDebris(item, 88, 192, 64, fps);
      const pixels = new Uint32Array(ctx.getImageData(0, 0, 240, 240).data.buffer);
      const background = pixels[0]; // Le canevas du jeu est opaque.
      return pixels.map(px => px === background ? 0 : px);
    }
    game.settings.reducedMotion = false;
    const flying = render(0.18);
    check(flying.some((px, i) => px && i < 145 * 240), "éclats absents · " + item.id);
    const settled = render(1);
    game.settings.reducedMotion = true;
    const still = render(0.18);
    if (!game.sceneryFires.has(item.id)) {
      check(!settled.some((px, i) => px && (i < 155 * 240 || i > 195 * 240)), "hors sol · " + item.id);
      check(still.every((px, i) => px === settled[i]), "éclats mobiles · " + item.id);
    }
    check(settled.some((px, i) => px && i >= 190 * 240), "sans appui · " + item.id);
    ctx.restore();
    broken.set(item.id, hit);
    game.settings.reducedMotion = reduced;
    furniture.add(item.file);
    results.fragments++;
  }
  const { side } = game;
  const score = game.score;
  const strike = () => {
    game.transition = game.attackCooldown = 0;
    game.stamina = 100;
    check(beginPlayerAttack("light"), "attaque légère");
    resolvePlayerAttack();
  };
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    setCurrentSideArea(id, null, true);
    const area = KageLevels.areas[id];
    const player = side.player;
    const props = currentWorldProps();
    const items = props.filter(p => isReactiveDetail(p, area));
    check(items.length, "aucun objet · " + id);
    results.areas++;
    for (const p of props.filter(p => !items.includes(p))) {
      breakScenery(p);
      check(!broken.has(p.id), "réserve, fond ou appui supprimé · " + p.id);
    }
    const originalEnemies = side.enemies;
    for (const item of items) {
      const x = item.x + item.width / 2;
      const burst = SCENERY_BURSTS[SCENERY_MATERIAL[item.file]];
      const before = broken.size;
      Object.assign(player, { facing: 1, x: x - player.w / 2, y: 300 - player.h });
      check(sideSceneryTarget(40)?.id === item.id, "inaccessible · " + item.id);
      const enemy = (dx, boss = false) => ({ x: x + dx - 8, w: 16, y: 265, h: 35, hp: 100,
        attack: 1, attackCooldown: 0, boss });
      const near = enemy(0), boss = enemy(0, true), far = enemy(180), blocked = enemy(50);
      side.enemies = [near, boss, far, blocked];
      area.portals.push({ type: "side", collision: "solidDoor", x: x + 24, blockWidth: 8 });
      game.settings.reducedMotion = Boolean(results.side % 2);
      side.particles = [];
      if (results.side === 0) {
        side.enemies = [];
        const shot = (start, vx, y) => {
          side.projectiles = [{ x: start, y, targetY: y, vx, life: 1, damage: 1 }];
          updateSideProjectiles(0.2);
        };
        shot(x + 38, -350, 282);
        shot(x - 50, 350, 200);
        check(!broken.has(item.id), "tir en hauteur ou à travers une porte");
        // Départ dans l'emprise du foyer, après les paniers placés à gauche.
        shot(x - 16, 200, 282);
      } else if (results.side === 1) {
        side.enemies = [];
        strike();
      } else {
        breakScenery(item);
        check(near.attack === (burst ? 0 : 1) && near.hp === 100, "interruption · " + item.id);
        check(boss.attack && far.attack && blocked.attack, "rayon, porte ou boss · " + item.id);
      }
      area.portals.pop();
      check(!game.settings.reducedMotion || !side.particles.length, "mouvement réduit");
      near.attack = 1;
      breakScenery(item);
      check(near.attack && broken.has(item.id) && broken.size === before + 1, "impact unique · " + item.id);
      results.side++;
      await debris(item, false);
      if (burst) results.bursts++;
    }
    side.enemies = originalEnemies;
  }
  check(game.score === score && !game.openedSupplyIds.size, "gain indu");
  await Promise.all(["feudal", "contemporary", "cyber"].map(id => requestBitmap(fpsAtlasBitmap(id)).decode()));
  for (let i = 0; i < game.fps.missions.length; i++) {
    enterFps(i, false);
    const mission = currentMission();
    const interior = fpsInteriorFor(mission, currentFpsMaterialScheme());
    const items = interior.props.filter(p => SCENERY_MATERIAL[p.file]);
    check(items.length, "intérieur vide · " + mission.id);
    const p = mission.player;
    results.missions++;
    for (const item of items) {
      let clear, wall;
      for (let k = 0; k < 32; k++) {
        const angle = k * Math.PI / 16;
        for (const r of [1.1, 1.8, 2.2]) {
          const x = item.x - r * Math.cos(angle), y = item.y - r * Math.sin(angle);
          if (!isFpsWalkableCell(mission.map[Math.floor(y)]?.[Math.floor(x)])) continue;
          if (!lineOfSight(mission, x, y, item.x, item.y)) wall = { x, y, angle };
          else if (r === 1.1) clear = { x, y, angle };
        }
      }
      check(clear, "aucun angle de frappe · " + item.id);
      if (wall) {
        Object.assign(p, wall);
        breakFpsScenery(mission, 2.3);
        check(!broken.has(item.id), "tir à travers un mur · " + item.id);
        results.walls++;
      }
      Object.assign(p, clear);
      p.angle += Math.PI;
      const active = mission.enemies;
      mission.enemies = [];
      if (item === items[0]) {
        game.transition = game.attackCooldown = 0;
        game.ammoByType[KageGame.getState().ammoType] = game.ammo = 2;
        KageGame.ranged();
        check(game.ammo === 1, "tir · " + item.id);
      } else if (item === items[1]) strike();
      else breakFpsScenery(mission, 1.2);
      mission.enemies = active;
      p.angle = clear.angle;
      breakFpsScenery(mission, 0.9);
      breakFpsScenery(mission, 1.2, { x: (p.x + item.x) / 2, y: (p.y + item.y) / 2 });
      check(!broken.has(item.id), "dos, portée ou adversaire devant · " + item.id);
      breakFpsScenery(mission, 1.2);
      check(broken.has(item.id), "visée · " + item.id);
      results.fps++;
      await debris(item, true);
      if (SCENERY_BURSTS[SCENERY_MATERIAL[item.file]]) results.bursts++;
    }
  }
  check(broken.size === results.side + results.fps, "identifiants en double");
  await KageGame.start({ continue: true });
  const restored = sceneTest.game.brokenScenery;
  check([...broken.keys()].every(id => restored.get(id) === -1), "reprise sans répéter la détonation");
  results.models = furniture.size;
  return results;
}

// Exercer un vrai coup puis laisser avancer la simulation. Les ennemis sont
// retirés pour mesurer seulement les objets touchés, sans esquive ni butin.
async function chains(dt) {
  await KageGame.start();
  const { game, SCENERY_MATERIAL, SCENERY_BURSTS, setCurrentSideArea, isReactiveDetail, sideSceneryTarget,
    enterFps, currentMission, fpsInteriorFor, currentFpsMaterialScheme, canOccupyFps, lineOfSight,
    nextSceneryFlight } = sceneTest;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  const broken = game.brokenScenery;
  const flights = game.sceneryFlights;
  const counts = { side: 0, fps: 0, max: 0 };
  const materials = new Set();

  function hit(props, mission, id) {
    const field = mission || game.side;
    field.enemies = [];
    const p = field.player;
    const before = broken.size;
    game.settings.reducedMotion = dt > 0.03;
    game.transition = game.attackCooldown = game.attackTimer = 0;
    game.stamina = 100;
    for (const prop of props) {
      const material = SCENERY_MATERIAL[prop.file];
      const burst = SCENERY_BURSTS[material];
      for (let k = 0; k < (mission ? 32 : 2); k++) {
        if (mission) {
          const angle = k * Math.PI / 16;
          const x = prop.x - Math.cos(angle) * 1.1, y = prop.y - Math.sin(angle) * 1.1;
          if (!canOccupyFps(mission, x, y, 0.22) || !lineOfSight(mission, x, y, prop.x, prop.y)) continue;
          Object.assign(p, { x, y, angle });
        } else {
          const facing = k ? -1 : 1;
          Object.assign(p, { facing, x: prop.x + (prop.width - p.w) / 2 - 18 * facing, y: 300 - p.h });
          if (sideSceneryTarget(40)?.id !== prop.id) continue;
        }
        const path = nextSceneryFlight(prop, mission, burst ? material : "impact");
        if (!path) continue;
        check(burst ? KageGame.attack() : KageGame.heavy(), id + " · coup refusé");
        const advance = () => KageGame.debug.step(dt);
        for (let t = 0; t < 1 && !flights.length; t += dt) advance();
        check(broken.size === before + 1 && flights.length === 1 && flights[0].to.id === path.to.id,
          id + " · départ " + prop.id);
        KageGame.pause();
        const age = flights[0].age;
        for (let t = 0; t < 1; t += dt) advance();
        check(flights[0]?.age === age && !broken.has(path.to.id), id + " · pause");
        KageGame.pause();
        for (let t = 0; t < 3 && flights.length; t += dt) {
          materials.add(flights[0].kind);
          advance();
        }
        const steps = broken.size - before - 1;
        check(!flights.length && broken.has(path.to.id) && steps >= 1 && steps <= 3, id + " · arrivée");
        counts.max = Math.max(counts.max, steps);
        counts[mission ? "fps" : "side"]++;
        return;
      }
    }
    throw Error("Aucun départ accessible · " + id);
  }

  for (const id of KageLevels.campaignRuntime.linearRoute) {
    const area = KageLevels.areas[id];
    setCurrentSideArea(id, null, true);
    hit(area.props.filter(p => isReactiveDetail(p, area)), null, id);
  }
  for (const [i, m] of game.fps.missions.entries()) {
    enterFps(i, false);
    check(m === currentMission(), m.id);
    const room = fpsInteriorFor(m, currentFpsMaterialScheme());
    hit(room.props.filter(p => SCENERY_MATERIAL[p.file]), m, m.id);
  }
  check(!game.openedSupplyIds.size && !game.score, "réserve ouverte ou points ajoutés");
  await KageGame.start({ continue: true });
  const restored = sceneTest.game;
  check(!restored.sceneryFlights.length && [...broken.keys()].every(id => restored.brokenScenery.get(id) === -1),
    "sauvegarde des relais");
  return { ...counts, materials: [...materials].sort(), total: broken.size };
}

async function fires() {
  const { setCurrentSideArea, breakScenery, updateSceneryFires, updateSceneryFlights, enterFps,
    currentMission, fpsInteriorFor, currentFpsMaterialScheme, persistRunProgress } = sceneTest;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  await KageGame.start();
  const g = sceneTest.game;
  const area = KageLevels.areas["castle-donjon"];
  setCurrentSideArea(area.id, null, true);
  g.transition = 0;
  g.settings.reducedMotion = true;
  g.side.enemies = [];
  const src = area.props.find(p => p.x === 592);
  const x = src.x + src.width / 2;
  breakScenery(src);
  const end = g.sceneryFires.get(src.id).end;
  check(end === g.elapsed + 8, "durée à sec");
  KageGame.pause();
  KageGame.debug.step(0.2);
  check(end === g.elapsed + 8, "temps arrêté");
  KageGame.pause();
  for (let i = 0; i < 120; i++) KageGame.debug.step(1 / 60);
  check(g.sceneryFires.size === 4, "incendie du tonneau, du banc et du saké");
  const guard = { x: x - 6, y: 265, w: 16, h: 35, hp: 100, attack: 1 };
  const boss = { ...guard, boss: true }, high = { ...guard, y: 200 }, blocked = { ...guard, x: x + 12 };
  g.side.enemies = [guard, boss, high, blocked];
  area.portals.push({ type: "side", collision: "solidDoor", x: x + 11, blockWidth: 6 });
  updateSceneryFires();
  area.portals.pop();
  check(!guard.attack && guard.hurtTimer > 0 && guard.knockbackVx > 0 && guard.hp === 100
    && boss.attack && high.attack && blocked.attack, "traversée en 2D");
  guard.attack = 1;
  guard.hurtTimer = 0;
  updateSceneryFires();
  check(guard.attack && !blocked.attack, "pas de blocage en boucle et porte rouverte");
  persistRunProgress();
  await KageGame.start({ continue: true });
  const next = sceneTest.game;
  check(next.sceneryFires.size === 4 && next.sceneryFires.get(src.id).end === end
    && Math.abs(next.elapsed + 6 - end) < 0.001 && !next.sceneryFlights.length, "reprise du temps restant");
  const wet = KageLevels.areas["bamboo-hollow-path"];
  setCurrentSideArea(wet.id, null, true);
  const lamp = wet.props.find(p => p.file === "votive-lanterns" && p.x === 1053);
  breakScenery(lamp);
  check(next.sceneryFires.get(lamp.id).end === next.elapsed + 4, "pluie");
  next.elapsed += 4;
  updateSceneryFires();
  check(!next.sceneryFires.has(lamp.id) && next.sceneryFires.size === 4, "fin sous la pluie");

  function room(index) {
    enterFps(index, false);
    const m = currentMission();
    next.transition = 0;
    m.enemies = [];
    return [m, fpsInteriorFor(m, currentFpsMaterialScheme()).props];
  }
  const [lab, props] = room(10);
  const generator = props.find(p => p.x === 4.5 && p.y === 14.24);
  breakScenery(generator, lab);
  check(next.sceneryFires.has(generator.id), "surchauffe");
  breakScenery(props.find(p => p.x === 2.24 && p.y === 12.76), lab);
  check(next.sceneryFires.has(generator.id), "jet bloqué par le mur");
  updateSceneryFlights(0.7);
  check(!next.sceneryFires.has(generator.id), "refroidissement par la pompe");
  const [vault, inside] = room(8);
  const brazier = inside.find(p => p.x === 2.5 && p.y === 11.76);
  breakScenery(brazier, vault);
  const patrol = { x: 2.5, y: 11.4, hp: 100, attack: 1 };
  vault.enemies = [patrol, { ...patrol, boss: true }];
  updateSceneryFires();
  check(!patrol.attack && patrol.knockbackY < 0 && vault.enemies[1].attack, "traversée FPS");
  next.elapsed += 8;
  updateSceneryFires();
  check(!next.sceneryFires.size, "expiration même après le changement de lieu");
  const save = KageSave.setProgress({ elapsed: next.elapsed,
    sceneryFireEnds: { [src.id]: next.elapsed + 9, [generator.id]: next.elapsed, inconnu: next.elapsed + 2 } });
  check(!Object.keys(save.sceneryFireEnds).length, "durées ou identifiants invalides");
}

async function barriers() {
  await KageGame.start();
  const { game, setCurrentSideArea, breakScenery, updateSceneryFlights, enterFps } = sceneTest;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  const area = KageLevels.areas["kurokawa-main-street"];
  setCurrentSideArea(area.id, null, true);
  const cask = area.props.find(p => p.x === 1720);
  const { brokenScenery: broken, sceneryFlights: flights, side } = game;
  side.player.facing = -1;
  const roll = () => breakScenery(cask, null, true);
  roll();
  check(flights.length === 1 && flights[0].rolling, "couvercle");
  area.portals.push({ type: "side", collision: "solidDoor", x: 1620, blockWidth: 8 });
  updateSceneryFlights(0.01);
  check(!flights.length && broken.size === 1, "porte refermée pendant le trajet");
  area.portals.pop();
  broken.clear();
  side.player.facing = 1;
  roll();
  check(!flights.length, "projection en arrière");
  broken.clear();
  side.player.facing = -1;
  roll();
  const witness = { x: 1635, w: 16, y: 265, h: 35, hp: 100, attack: 1 };
  const boss = { ...witness, boss: true }, high = { ...witness, y: 196 };
  side.enemies = [witness, boss, high];
  // Le bord du couvercle dépasse complètement le témoin entre deux pas.
  updateSceneryFlights(0.13);
  updateSceneryFlights(0.22);
  check(!witness.attack && witness.knockbackVx < 0 && witness.hp === 100 && boss.attack && high.attack,
    "le couvercle doit bousculer uniquement le garde au sol");
  enterFps(0, false);
  check(!flights.length && broken.size === 1, "trajet annulé au seuil");

  // Même trajectoire, mur déplacé devant puis derrière les particules.
  const { ctx, sceneryTrail, drawSceneryMote } = sceneTest;
  const { width, height } = ctx.canvas;
  game.fps.zBuffer = new Float64Array(320);
  for (const kind of ["fire", "arc", "mist", "spores", "impact"]) {
    const visible = [];
    sceneryTrail({ from: { x: 2, y: -0.5 }, to: { x: 4, y: 1 }, mission: {}, kind, age: 0.3, duration: 0.4 },
      { x: 0, y: 0, angle: 0 }, visible);
    check(visible.length > 1 && visible[0].depth < visible.at(-1).depth, kind + " · perspective");
    const pixels = distance => {
      ctx.clearRect(0, 0, width, height);
      game.fps.zBuffer.fill(distance);
      for (const { trail } of visible) drawSceneryMote(trail);
      return ctx.getImageData(0, 0, width, height).data.some((value, i) => i % 4 !== 3 && value > 0);
    };
    check(!pixels(1) && pixels(5), kind + " · occultation");
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.sceneTest = { get game(){return game}, SCENERY_MATERIAL, SCENERY_BURSTS,
          setCurrentSideArea, currentWorldProps, isReactiveDetail, sideSceneryTarget, breakScenery,
          updateSideProjectiles, enterFps, currentMission, fpsInteriorFor, currentFpsMaterialScheme,
          fpsAtlasBitmap, requestBitmap, isFpsWalkableCell, breakFpsScenery, lineOfSight,
          beginPlayerAttack, resolvePlayerAttack, canOccupyFps, nextSceneryFlight, updateSceneryFlights,
          ctx, sceneryTrail, drawSceneryMote, drawSceneryDebris, updateSceneryFires, persistRunProgress };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual([report.areas, report.side, report.missions, report.fps, report.bursts], [28, 183, 17, 244, 233]);
    assert.ok(report.walls >= 215);
    assert.deepEqual([report.models, report.fragments, report.fires], [20, 281, 108]);
    console.log("Décors réactifs OK", report);
    const fast = await page.evaluate(chains, 1 / 60);
    assert.deepEqual(await page.evaluate(chains, 0.033), fast);
    assert.deepEqual([fast.side, fast.fps, fast.max], [28, 17, 3]);
    assert.deepEqual(fast.materials, ["arc", "fire", "impact", "mist", "spores"]);
    await page.evaluate(barriers);
    await page.evaluate(fires);
    assert.deepEqual(errors, []);
    console.log("Chaînes à 60 Hz et à 33 ms avec mouvement réduit", fast);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
