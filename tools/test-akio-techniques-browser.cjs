"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, game: g, akioProfilePose, akioClimbPose, drawSamurai2d, drawFpsSelectedWeapon, drawFps,
    bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap, flexibleComponentParts,
    playerComponentBitmap, bitmapReady, playerAttackSpec, AKIO_TWO_HANDED,
    climbableLedge, advanceClimb } = techniqueTest;
  const check = (v, label) => { if (!v) throw Error(label); };
  const weapons = KageArsenal.weapons.filter(w => w.slots.some(s => s !== "ranged"));
  const images = new Set([...Object.values(bitmapAssets.akioModular), ...Object.values(ensureFpsPlayerAssets())]);
  const ranged = KageArsenal.weapons.filter(w => w.slots.includes("ranged"));
  for (const w of KageArsenal.weapons) for (const view of ["side", "fps"]) {
    images.add(playerWeaponBitmap(w, view));
    for (const part of Object.values(flexibleComponentParts(w, view) || {})) images.add(playerComponentBitmap(part));
  }
  images.forEach(bitmapReady);
  await Promise.all([...images].map(i => i.decode()));
  const p = g.side.player;
  const stats = { weapons: weapons.length, ranged: ranged.length, poses: 0, shots: 0, climbs: 0,
    grips: 0, hidden: 0, muzzles: 0, maxGap: { side: 0, fps: 0 } };
  KageGame.debug.setSideArea("kai-forest-pass");
  const deck = KageLevels.areas["kai-forest-pass"].platforms.find(d => d.id === "forest-shelter-roof");
  g.transition = g.invulnerable = 0;
  for (const facing of [-1, 1]) {
    const edge = facing > 0 ? deck.x : deck.x + deck.w;
    Object.assign(p, { x: edge - 22 * facing - p.w / 2, y: deck.y + 26 - p.h, grounded: false, facing, vy: 0 });
    p.climb = climbableLedge(p);
    for (let i = 1; i < 36; i++) {
      advanceClimb(p, 0.01);
      const { fist, support, front } = akioClimbPose(p);
      const x = Math.round(p.x) + p.w / 2;
      const y = Math.round(p.y) + p.h;
      if (i >= 9 && i <= 26) check(x + facing * fist[0] === edge && Math.abs(y + fist[1] - deck.y) < 0.001,
        "glissement du poing sur le bord " + [i, x, y, ...fist, edge, deck.y]);
      if (i >= 9 && i <= 28) check(x + facing * support[0] === edge + 5 * facing && Math.abs(y + support[1] - deck.y) < 0.001,
        "glissement de la seconde main");
      if (i >= 30) check(y + front[1] + 3 === deck.y, "pied en suspension");
      ctx.setTransform(1, 0, 0, 1, 320 - edge, 0);
      drawSamurai2d(p);
      stats.climbs++;
    }
    advanceClimb(p, 0.02);
  }

  // Rejouer l'image de l'arme seule, avec le même miroir et le même
  // recadrage qu'en jeu. Vérifier l'axe du manche sous les deux mains.
  const mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  mask.imageSmoothingEnabled = false;
  const draw = ctx.drawImage.bind(ctx);
  let expected, mount, matrix;
  ctx.drawImage = (image, ...args) => {
    if (image === expected && !mount) {
      matrix = ctx.getTransform();
      mount = args;
    }
    draw(image, ...args);
  };
  function gap(point, scale) {
    mask.save();
    mask.clearRect(0, 0, 31, 31);
    mask.translate(15.5 - point[0] * scale, 15.5 - point[1] * scale);
    mask.scale(scale, scale);
    mask.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
    mask.drawImage(expected, ...mount);
    mask.restore();
    const rgba = mask.getImageData(0, 0, 31, 31).data;
    let distance = Infinity;
    for (let i = 0; i < 961; i++) if (rgba[i * 4 + 3] > 100) {
      distance = Math.min(distance, Math.hypot(i % 31 - 15, Math.floor(i / 31) - 15) / scale);
    }
    return distance;
  }
  for (const view of ["side", "fps"]) {
    const fps = view === "fps";
    if (fps) KageGame.debug.setMode(view);
    Object.assign(g, { attackDuration: 1, attackKind: "heavy", transition: 0, invulnerable: 0 });
    Object.assign(p, { x: 320 - p.w / 2, y: 240 - p.h, grounded: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const action of ["charged", "finisher", 1, 2, 3, "heavy", "counter", "guard", "parry", "stow", "draw", "shot"]) {
      const windups = new Set();
      const shot = action === "shot";
      const swapping = action === "stow" || action === "draw";
      for (const w of shot ? ranged : weapons) {
        g.activeWeaponId = w.id;
        const light = Number.isInteger(action) || action === "counter";
        const kind = light ? "light" : "heavy";
        const spec = playerAttackSpec(w, { kind, comboStep: light ? action : 1, counter: action === "counter" });
        g.attackKind = kind;
        g.attackSpec = { ...spec, charged: action === "charged", finisher: action === "finisher" };
        const parts = flexibleComponentParts(w, view) || flexibleComponentParts(w, "side");
        expected = parts ? playerComponentBitmap(parts.main) : playerWeaponBitmap(w, view);
        for (const facing of fps ? [1] : [-1, 1]) for (const t of [0.04, 0.19, 0.28, 0.38, 0.62, 0.89]) {
          const label = [view, w.id, action, facing, t].join(" ");
          p.facing = facing;
          g.attackTimer = shot || swapping || action === "guard" || action === "parry" ? 0 : 1 - t;
          g.weaponSwap = swapping ? { phase: action, from: w, remaining: 0.24 * (1 - t) } : null;
          g.guardHeld = action === "guard";
          g.parryTimer = g.guardHeld ? 0.18 * (1 - t) : 0;
          g.counterTimer = action === "parry" ? 0.72 - 0.26 * t : 0;
          g.rangedViewTimer = 0;
          if (shot) {
            g.loadout.ranged = w.id;
            g.attackCooldown = 0;
            g.ammo = 10;
            KageGame.ranged();
            check(g.rangedViewTimer && g.lastRangedWeaponId === w.id, label + " · tir refusé");
            const [mx, my] = akioProfilePose(p, fps).muzzle;
            if (!fps) {
              const projectile = g.side.projectiles.pop();
              check(Math.hypot(projectile.x - 320 - facing * mx, projectile.y - 240 - my) < 0.01,
                label + " · départ du projectile");
            } else if (spec.family === "firearm") {
              check(Math.hypot(mx - 320, my - 180) < 0.01, label + " · ligne de mire");
            }
            g.rangedViewTimer *= 1 - t;
          }
          g.settings.reducedMotion = facing < 0;
          mount = null;
          ctx.clearRect(0, 0, 640, 360);
          if (fps && shot) drawFps();
          else if (fps) drawFpsSelectedWeapon();
          else drawSamurai2d(p);
          const rig = akioProfilePose(p, fps);
          check(rig && rig.weapon.id === w.id, label + " · mauvaise arme");
          check(Boolean(mount) === (!rig.hidden || (fps && shot)), label + " · visibilité de l'arme");
          if (rig.hidden) stats.hidden++;
          if (t === 0.19) windups.add(rig.fist.join());
          // La simulation garde les sous-pixels. Le profil de 15 px arrondit
          // la position du corps avant de placer le miroir en son milieu.
          const abs = ([x, y]) => fps ? [x, y] : [Math.round(p.x) + p.w / 2 + facing * x, Math.round(p.y) + p.h + y];
          if (rig.shot === "firearm") {
            const [sx, sy, sw, sh, x, y, width, height] = mount;
            const [u, v] = w.id === "bajozutsu" ? [210.5, 29]
              : w.id === "tanegashima-cavalerie" ? [273.5, 28.5] : [445.5, 27];
            const tip = matrix.transformPoint({ x: x + (u - sx) * width / sw, y: y + (v - sy) * height / sh });
            const [mx, my] = abs(rig.muzzle);
            check(Math.hypot(mx - tip.x, my - tip.y) < 0.01, label + " · flash décalé");
            stats.muzzles++;
          }
          const points = rig.hidden ? [] : [rig.fist];
          if (!rig.free && (AKIO_TWO_HANDED.has(spec.family) || rig.shot === "firearm")) points.push(rig.support);
          for (const hand of points) {
            const point = abs(hand);
            const d = gap(point, fps ? 1 : 4);
            check(d <= (fps ? 7 : 2), label + " · distance au manche " + d);
            stats.maxGap[view] = Math.max(stats.maxGap[view], d);
            stats.grips++;
          }
          if (!fps) {
            const floor = ctx.getImageData(180, 240, 280, 12).data;
            check(!floor.some((v, i) => i % 4 !== 3 && v > 8), label + " · sol traversé");
          } else if (!shot) {
            const edge = ctx.getImageData(0, 359, 640, 1).data;
            for (const start of [0, 320]) {
              check(edge.slice(start * 4, (start + 320) * 4).some((v, i) => i % 4 !== 3 && v > 20),
                label + " · manche coupée");
            }
          }
          if (shot) stats.shots++;
          else stats.poses++;
        }
      }
      if (action === "charged" || action === "finisher" || action === "guard" || action === "parry") {
        check(windups.size === 8, view + " · gestes trop similaires " + action);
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
    await require("./original-sheets.cjs")(page);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
    });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.techniqueTest = { get game() { return game; }, ctx, akioProfilePose, akioClimbPose, drawFps,
          drawSamurai2d, drawFpsSelectedWeapon, bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap,
          flexibleComponentParts, playerComponentBitmap, bitmapReady, playerAttackSpec, AKIO_TWO_HANDED,
          climbableLedge, advanceClimb };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.equal(report.poses, 10296);
    assert.equal(report.shots, 180);
    assert.equal(report.hidden, 402);
    assert.equal(report.muzzles, 54);
    assert.equal(report.climbs, 70);
    console.log("Techniques articulées", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
