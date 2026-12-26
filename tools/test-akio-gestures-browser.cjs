"use strict";

// Le même moteur sélectionne la planche, le poignet et l'arme. Observer le
// résultat dans les deux vues sans exposer de commandes au jeu distribué.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap, playerComponentBitmap,
    bitmapReady, flexibleComponentParts, playerCombatPose, drawSamurai2d, drawFpsWeapon,
    currentMission, performInteraction, updateSidePickups, WEAPON_PHASE_DURATION,
    PLAYER_HURT_DURATION, PLAYER_ATTACK_ACTIVE_AT } = probe;
  const { debug } = KageGame;
  const check = (v, label) => { if (!v) throw Error(label); };
  await KageGame.start();
  const g = probe.game;
  const weapons = KageArsenal.weapons.filter(w => w.slots.some(s => s !== "ranged"));
  const images = new Set([...Object.values(bitmapAssets.akioModular), ...Object.values(ensureFpsPlayerAssets())]);
  for (const w of weapons) {
    for (const view of ["side", "fps"]) images.add(playerWeaponBitmap(w, view));
    for (const part of Object.values(flexibleComponentParts(w, "side") || {})) images.add(playerComponentBitmap(part));
  }
  images.forEach(bitmapReady);
  await Promise.all([...images].map(i => i.decode()));
  const sequences = {};
  let strikes = 0, swaps = 0, contacts = 0, reactions = 0;
  let transform, body, palm;
  const draw = ctx.drawImage.bind(ctx);
  ctx.drawImage = (image, ...args) => {
    if (image === body && !transform) {
      transform = ctx.getTransform();
      if (palm) {
        const [x, y, radius] = palm;
        const pixels = ctx.getImageData(x - radius, y - radius, 2 * radius, 2 * radius).data;
        check(pixels.some((v, i) => i % 4 !== 3 && v > 30), g.interaction.kind + " · paume vide");
      }
    }
    draw(image, ...args);
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  debug.clearSide();
  const p = g.side.player;
  Object.assign(p, { x: 320 - p.w / 2, y: 240 - p.h, grounded: true });
  for (const view of ["side", "fps"]) {
    const fps = view === "fps";
    if (fps) debug.setMode("fps");
    g.transition = 0;
    const set = fps ? bitmapAssets.akioFpsBody : bitmapAssets.akioModular;
    const render = label => {
      const pose = fps ? playerCombatPose() : probe.sidePlayerPose(p);
      body = set[pose.animation];
      probe.articulated = null;
      transform = null;
      palm = null;
      if (pose.animation === "interact" && pose.frame === 3) {
        // À la fermeture de la paume, lire les pixels avant que les doigts
        // ne recouvrent le talisman, le levier ou le butin.
        palm = fps ? [270, 215, 30] : [341, 221, 12];
      }
      ctx.clearRect(0, 0, 640, 360);
      if (fps) drawFpsWeapon();
      else drawSamurai2d(p);
      check(transform || (probe.articulated?.animation === pose.animation && probe.articulated.frame === pose.frame),
        label + " · geste absent");
      if (!fps) {
        const pixels = ctx.getImageData(198, 240, 244, 30).data;
        check(!pixels.some((v, i) => i % 4 !== 3 && v > 10), label + " · sous le sol");
      }
      return pose;
    };
    for (const w of weapons) {
      Object.assign(g, { activeWeaponId: w.id, comboTimer: 0, stamina: 100, attackCooldown: 0 });
      const poses = [];
      for (let step = 1; step <= 3; step++) {
        g.stamina = 100; // Chaque frappe est isolée du coût de la précédente.
        check(KageGame.attack() && g.comboStep === step, w.id + " · frappe " + step);
        const t = PLAYER_ATTACK_ACTIVE_AT;
        g.attackTimer = (1 - t - 0.00001) * g.attackDuration;
        const { animation, frame } = playerCombatPose();
        check(frame === (animation === "attack" ? 2 : 3), w.id + " · synchronisation de l’impact");
        poses.push(animation);
        const frames = new Set();
        for (let i = 0; i < 30; i++) {
          g.attackTimer = g.attackDuration * (1 - i / 30);
          const f = playerCombatPose().frame;
          if (!frames.has(f)) render(w.id + " " + animation + "/" + f);
          frames.add(f);
        }
        check(frames.size === 6, w.id + " · six poses par frappe");
        strikes += frames.size;
        g.attackTimer = g.attackCooldown = 0;
      }
      const name = g.attackSpec.family;
      const seq = poses.join(" ");
      check(!sequences[name] || sequences[name] === seq, name + " · enchaînement incohérent");
      sequences[name] = seq;
      for (const phase of ["stow", "draw"]) {
        for (let i = 0; i < 6; i++) {
          g.weaponSwap = { from: w, phase, remaining: WEAPON_PHASE_DURATION * (1 - (i + 0.5) / 6) };
          const pose = render(w.id + " " + phase + "/" + i);
          check(pose.animation === phase && pose.frame === i, w.id + " · transition");
          if (!fps) {
            p.vx = 142;
            p.walkDistance = (i + 0.5) * probe.SIDE_WALK_DISTANCE_PER_FRAME;
            const run = render(w.id + " · course");
            check(run.animation === "sprint" && run.frame === i, "foulée interrompue");
            p.vx = 0;
          }
          swaps++;
        }
      }
      g.weaponSwap = null;
    }
    const kinds = fps ? ["cache", "lantern", "echo"] : [...new Set(Object.values(probe.OBJECTIVE_CUES)),
      "fragment", "tamahagane", "yomiAsh", "ammo", "health"];
    for (const kind of kinds) {
      performInteraction(kind, 360, probe.PICKUP_COLORS[kind] ? p.y : 240);
      const duration = g.interactionTimer;
      const frames = new Set();
      for (let i = 0; i < 30; i++) {
        g.interactionTimer = duration * (1 - i / 30);
        const { animation, frame } = playerCombatPose();
        check(animation === "interact", kind);
        if (!frames.has(frame)) render(kind);
        frames.add(frame);
      }
      check(frames.size === 6, kind + " · fermeture de la paume");
      contacts += frames.size;
    }
    if (!fps) {
      p.vx = 142;
      g.ammo = 0;
      g.side.pickups = [{ kind: "ammo", x: 330, y: p.y, sourceId: "test-gesture" }];
      updateSidePickups();
      check(g.interaction.carry && g.side.pickups[0].taken && !playerCombatPose(), "pas interrompu");
      drawSamurai2d(p);
      p.vx = 0;
    }
    for (const direction of [-1, 1]) for (const reducedMotion of [false, true]) {
      Object.assign(g, { health: 100, invulnerable: 0, playerStagger: 0 });
      g.settings.reducedMotion = reducedMotion;
      const source = { mode: view, direction, material: "spirit" };
      if (fps) {
        const player = currentMission().player;
        Object.assign(source, { sourceX: player.x + direction * Math.sin(player.angle),
          sourceY: player.y - direction * Math.cos(player.angle) });
      }
      check(debug.damagePlayer(18, source) && g.interactionTimer === 0, "blessure pendant le geste");
      g.hurtTimer = PLAYER_HURT_DURATION * 0.75;
      render("hurt");
      check(reducedMotion ? transform.b === 0 : transform.b * direction > 0, view + " · direction du recul");
      if (fps) for (const x of [180, 460]) {
        check(transform.transformPoint({ x, y: 360 }).y >= 360, "bas des manches FPS");
      }
      reactions++;
    }
    Object.assign(g, { playerStagger: 0, invulnerable: 0, hurtTimer: 0 });
    g.settings.reducedMotion = false;
  }
  // Vérifier également l'appel du geste depuis chaque cible de campagne.
  debug.setMode("side");
  let objectives = 0, caches = 0, lanterns = 0;
  for (const area of Object.values(KageLevels.areas)) {
    const targets = area.portals?.filter(portal => portal.objectiveTargetId);
    if (!targets?.length) continue;
    debug.setSideArea(area.id, "campaignWest");
    debug.clearSide();
    g.transition = 0;
    for (const portal of targets) {
      g.interactionTimer = 0;
      debug.warpToPortal(portal.id);
      KageGame.interact();
      const target = area.objectiveTargets.find(item => item.id === portal.objectiveTargetId);
      check(g.interactionTimer && g.interaction.kind === probe.OBJECTIVE_CUES[target.propFile], portal.id);
      objectives++;
    }
  }
  for (const [index, mission] of g.fps.missions.entries()) {
    if (!mission.lanterns.length && !mission.detour) continue;
    probe.enterFps(index, false);
    for (const item of [...mission.lanterns, mission.detour].filter(Boolean)) {
      g.interactionTimer = 0;
      Object.assign(mission.player, { x: item.x, y: item.y });
      if (item === mission.detour) {
        probe.collectFpsCache(mission);
        check(g.interactionTimer && g.interaction.kind === "cache", item.id);
        caches++;
      } else {
        probe.collectLanterns(mission);
        check(g.interactionTimer && g.interaction.kind === "lantern", item.id);
        lanterns++;
      }
    }
  }
  return { weapons: weapons.length, sequences, strikes, swaps, contacts, reactions, objectives, caches, lanterns };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    await require("./original-sheets.cjs")(page);
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame = {", `
        window.probe = { get game() { return game; }, ctx, bitmapAssets, ensureFpsPlayerAssets,
          playerWeaponBitmap, playerComponentBitmap, bitmapReady, flexibleComponentParts,
          playerCombatPose, sidePlayerPose, SIDE_WALK_DISTANCE_PER_FRAME,
          drawSamurai2d, drawFpsWeapon, currentMission, performInteraction, enterFps, collectFpsCache, collectLanterns,
          updateSidePickups, WEAPON_PHASE_DURATION, PLAYER_HURT_DURATION, PLAYER_ATTACK_ACTIVE_AT, PICKUP_COLORS, OBJECTIVE_CUES };
        const paint = drawAkioTechnique;
        drawAkioTechnique = (fps, weapon, image, rig) => {
          if (!paint(fps, weapon, image, rig)) return false;
          probe.articulated = rig.pose;
          return true;
        };
        window.KageGame = {`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    const result = await page.evaluate(audit);
    assert.equal(new Set(Object.values(result.sequences)).size, 8);
    assert.equal(result.strikes, result.weapons * 36);
    assert.equal(result.swaps, result.weapons * 24);
    assert.equal(result.contacts, 108);
    assert.equal(result.reactions, 8);
    assert.deepEqual([result.objectives, result.caches, result.lanterns], [25, 7, 10]);
    console.log("Gestes spécialisés 2D et FPS", result);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
