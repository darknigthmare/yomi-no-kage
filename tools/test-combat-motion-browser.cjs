"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

// node tools/test-combat-motion-browser.cjs http://127.0.0.1:8765/
async function audit(dt) {
  const { ctx, game: g, akioProfilePose, drawSamurai2d, drawFpsSelectedWeapon,
    bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap, flexibleComponentParts,
    playerComponentBitmap, bitmapReady, playerAttackSpec, AKIO_TWO_HANDED,
    beginPlayerAttack, advanceHeavyCharge, startProjection, reactionPose, footMargin,
    opaqueAnimationFrameBounds, animationSetForRosterEntry, requestBitmap } = motionTest;
  const check = (v, label) => { if (!v) throw Error(label); };
  const approx = (x, y, label) => check(Math.abs(x - y) < 1e-6, label + " " + x + " / " + y);
  const stats = { dt, planted: 0, maxSlide: 0, frames: 0, grips: 0,
    contacts: 0, counters: 0, releases: 0, rebounds: 0, margins: 0, reactions: 0 };
  const weapons = KageArsenal.weapons.filter(w => w.slots.some(s => s !== "ranged"));
  const images = new Set([...Object.values(bitmapAssets.akioModular), ...Object.values(ensureFpsPlayerAssets())]);
  for (const w of KageArsenal.weapons) for (const view of ["side", "fps"]) {
    images.add(playerWeaponBitmap(w, view));
    for (const part of Object.values(flexibleComponentParts(w, view) || {})) images.add(playerComponentBitmap(part));
  }
  images.forEach(bitmapReady);
  await Promise.all([...images].map(i => i.decode()));

  KageGame.debug.setSideArea("kai-forest-pass");
  const p = g.side.player;
  const origin = { x: 320 - p.w / 2, y: 240 - p.h, grounded: true, facing: 1, vy: 0, vx: 0 };
  const families = new Set(weapons.map(w => playerAttackSpec(w).family));
  check(families.size === 8, "huit écoles attendues");
  Object.assign(p, origin);
  Object.assign(g, { attackDuration: 1, attackKind: "heavy", attackTimer: 0.62,
    attackSpec: playerAttackSpec(weapons[0], { kind: "heavy" }), transition: 0, invulnerable: 0 });
  for (const vx of [-178, -112, -54, 54, 112, 178]) for (const facing of [-1, 1]) {
    for (const guard of [false, true]) {
      g.guardHeld = guard;
      g.attackTimer = guard ? 0 : 0.62;
      let previous, anchor;
      for (let d = 0; d < 192; d += Math.abs(vx) * dt) {
        Object.assign(p, { vx, facing, walkDistance: d, x: origin.x + d * Math.sign(vx) });
        const r = akioProfilePose(p);
        const step = Math.floor(d / 32);
        const foot = (step % 2 === 0) === (vx * facing > 0) ? r.front : r.back;
        if (!d) check(r.front[0] > 0 && r.back[0] < 0, "départ jambes croisées");
        check(foot[1] === -3 && r.back[1] <= -3 && r.front[1] <= -3, "semelle");
        const worldX = p.x + facing * foot[0];
        if (previous !== step) anchor = worldX;
        previous = step;
        stats.maxSlide = Math.max(stats.maxSlide, Math.abs(worldX - anchor));
        approx(worldX, anchor, "pied glissant");
        stats.planted++;
      }
    }
  }
  g.guardHeld = false;
  Object.assign(p, origin);
  // L'alignement ne doit laisser aucun écart supérieur à un demi-pixel
  // après arrondi, y compris si le gabarit change pendant la réaction.
  const entry = g.side.enemies.find(e => e.modularEntry)?.modularEntry;
  const set = animationSetForRosterEntry(entry);
  for (const animation of ["idle", "move", "hurt", "attack"]) {
    const sheet = requestBitmap(set[animation]);
    await sheet.decode();
    for (let frame = 0; frame < 6; frame++) {
      const bounds = opaqueAnimationFrameBounds(set, animation, frame);
      for (const h of [56.1, 66, 144, 226]) {
        const y = footMargin(sheet, bounds, h) + (bounds.y + bounds.h) * h / sheet.naturalHeight;
        check(Math.abs(y - h) <= 0.50001, animation + " pied décalé");
        stats.margins++;
      }
    }
  }
  for (const fps of [false, true]) {
    if (fps) KageGame.debug.setMode("fps");
    g.transition = 0;
    for (const reducedMotion of [false, true]) {
      g.settings.reducedMotion = reducedMotion;
      const enemy = { x: p.x + 10, y: p.y, legGuard: 2, hp: 12 };
      const mission = fps ? { player: { x: p.x, y: p.y, angle: 0 } } : null;
      for (const part of [null, "legGuard"]) {
        startProjection(enemy, { heavy: !!part }, part, mission);
        const duration = enemy.reaction.duration;
        for (let t = 0; t <= duration; t += dt) {
          ctx.resetTransform();
          g.elapsed = enemy.reaction.time + t;
          reactionPose(enemy, 200, 300, 100, fps);
          const m = ctx.getTransform();
          const left = m.transformPoint({ x: 178, y: 300 });
          const right = m.transformPoint({ x: 220, y: 300 });
          approx(left.x, 178, "appui gauche");
          approx(left.y, 300, "hauteur gauche");
          approx(right.x, 220, "appui droit");
          approx(right.y, 300, "hauteur droite");
          if (reducedMotion) check(m.isIdentity, "inclinaison en mouvement réduit");
          else if (t > 0 && t < duration - 1e-6) check(m.d < 1 && m.c !== 0, "réaction absente");
          stats.reactions++;
        }
      }
    }
    ctx.resetTransform();
    g.settings.reducedMotion = false;
    for (const w of weapons) {
      Object.assign(g, { activeWeaponId: w.id, attackTimer: 0, guardHeld: true, stamina: 100,
        attackCooldown: 0, guardTimer: 0.12, counterTimer: 0.64, playerStagger: 0, comboTimer: 0 });
      const block = akioProfilePose(p, fps);
      check(beginPlayerAttack("light") && g.attackSpec.counter, "riposte refusée " + w.id);
      const riposte = akioProfilePose(p, fps);
      for (const joint of ["fist", "support", "shoulder", "hip"]) {
        for (const i of [0, 1]) approx(riposte[joint][i], block[joint][i], "rupture de parade " + joint);
      }
      approx(riposte.angle, block.angle, "pivot de parade");
      stats.counters++;
      g.guardHeld = false;
      const spec = playerAttackSpec(w, { kind: "heavy" });
      Object.assign(g, { attackDuration: spec.duration, attackKind: "heavy", attackSpec: spec });
      spec.heldFor = 0.31;
      g.attackTimer = spec.duration * 0.72;
      const before = akioProfilePose(p, fps);
      advanceHeavyCharge(dt);
      const release = akioProfilePose(p, fps);
      approx(before.angle, release.angle, "relâchement avant la charge");
      approx(before.fist[1], release.fist[1], "saut de main");
      stats.releases++;
      spec.charged = true;
      for (const t of [0.28, 0.38, 0.49, 0.7, 0.94]) {
        g.attackTimer = spec.duration * (1 - t);
        spec.connected = false;
        const miss = akioProfilePose(p, fps);
        spec.connected = true;
        const r = akioProfilePose(p, fps);
        if (t === 0.49) {
          check(Math.abs(miss.fist[1] - r.fist[1]) > 1, "recul absent");
          g.settings.reducedMotion = true;
          approx(akioProfilePose(p, fps).fist[1], miss.fist[1], "recul en mouvement réduit");
          g.settings.reducedMotion = false;
          stats.rebounds++;
        } else approx(miss.fist[1], r.fist[1], "recul hors impact");
        if (!fps && t === 0.38) {
          approx(r.front[1], -3, "contact en l'air");
          stats.contacts++;
        }
        ctx.clearRect(0, 0, 640, 360);
        if (fps) {
          drawFpsSelectedWeapon();
          const row = ctx.getImageData(0, 359, 640, 1).data;
          for (const x of [0, 320]) check(row.slice(x * 4, (x + 320) * 4).some((v, i) => i % 4 !== 3 && v > 20),
            "avant-bras hors cadre " + w.id + " " + t);
        } else {
          drawSamurai2d(p);
          const row = ctx.getImageData(180, 240, 280, 8).data;
          check(!row.some((v, i) => i % 4 !== 3 && v > 8), "sol traversé " + w.id + " " + t);
        }
        stats.frames++;
      }
      for (let t = 0; t < 1; t += dt / spec.duration) {
        g.attackTimer = spec.duration * (1 - t);
        const r = akioProfilePose(p, fps);
        if (!fps) {
          approx(r.back[0], -14, "talon arrière");
          approx(r.back[1], -3, "semelle arrière");
          check(r.front[1] <= -3, "pied sous le sol");
        }
        if (AKIO_TWO_HANDED.has(spec.family)) {
          const [dx, dy] = r.support.map((v, i) => v - r.fist[i]);
          approx(dx * Math.sin(r.angle), dy * Math.cos(r.angle), "main désaxée");
          stats.grips++;
        }
      }
    }
  }
  return stats;
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
    });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.motionTest = { get game() { return game; }, ctx, akioProfilePose,
          drawSamurai2d, drawFpsSelectedWeapon, bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap,
          flexibleComponentParts, playerComponentBitmap, bitmapReady, playerAttackSpec, AKIO_TWO_HANDED,
          beginPlayerAttack, advanceHeavyCharge, startProjection, reactionPose, footMargin,
          opaqueAnimationFrameBounds, animationSetForRosterEntry, requestBitmap };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    for (const dt of [0.033, 1 / 60]) {
      if (dt < 0.03) {
        await page.reload();
        await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
        await page.evaluate(() => KageGame.start());
      }
      const result = await page.evaluate(audit, dt);
      assert.deepEqual(errors, []);
      assert.equal(result.frames, 520);
      assert.equal(result.rebounds, 104);
      assert.equal(result.contacts, 52);
      assert.equal(result.counters, 104);
      assert.equal(result.releases, 104);
      assert.equal(result.margins, 96);
      console.log("Appuis et mouvements de combat", result);
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
