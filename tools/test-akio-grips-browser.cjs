"use strict";

// Avec Playwright et Chromium, servir le dépôt puis lancer
// node tools/test-akio-grips-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const {
    ctx, game, bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap, playerComponentBitmap,
    bitmapReady, flexibleComponentParts, playerFrameWeaponRig, weaponFamilyKey, FPS_VIEWMODEL_RECT,
    drawPlayerWeapon, drawFpsWeaponSprite, drawFpsRangedProjectile, playerShotPose,
    AKIO_TWO_HANDED, drawSamurai2d, drawFpsSelectedWeapon, drawAnimationSprite,
  } = window.gripProbe;
  await KageGame.start();
  KageGame.pause();
  ensureFpsPlayerAssets();
  const weapons = KageArsenal.weapons;
  const images = new Set([...Object.values(bitmapAssets.akioModular), ...Object.values(bitmapAssets.akioFpsBody)]);
  for (const weapon of weapons) {
    images.add(playerWeaponBitmap(weapon, "side"));
    images.add(playerWeaponBitmap(weapon, "fps"));
    for (const part of Object.values(flexibleComponentParts(weapon, "side") || {})) {
      images.add(playerComponentBitmap(part));
    }
  }
  images.forEach(bitmapReady);
  await Promise.all([...images].map(image => image.decode()));

  const check = (ok, label) => { if (!ok) throw Error(label); };
  const mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  mask.imageSmoothingEnabled = false;
  function opaque(image, [u, v]) {
    mask.clearRect(0, 0, 1, 1);
    mask.drawImage(image, Math.round(u * image.width), Math.round(v * image.height), 1, 1, 0, 0, 1, 1);
    return mask.getImageData(0, 0, 1, 1).data[3] > 100;
  }
  for (const weapon of weapons) {
    const parts = flexibleComponentParts(weapon, "side");
    if (parts) {
      check(opaque(playerComponentBitmap(parts.main), parts.main.anchor), weapon.id + " poignée");
      check(opaque(playerComponentBitmap(parts.main), parts.main.socket), weapon.id + " attache");
      check(opaque(playerComponentBitmap(parts.terminal), parts.terminal.anchor), weapon.id + " œillet");
    } else {
      check(opaque(playerWeaponBitmap(weapon, "side"), weapon.anchor), weapon.id + " prise");
    }
  }

  // Transformer chaque point depuis le PNG entier jusqu'au canevas, en
  // tenant compte du recadrage des marges transparentes et du miroir.
  const draws = [];
  const hands = new Set(Object.values(bitmapAssets.akioFpsBody));
  let overlays = 0;
  const drawImage = ctx.drawImage.bind(ctx);
  ctx.drawImage = (image, sx, sy, sw, sh, x, y, w, h) => {
    if (hands.has(image)) {
      check(y + h === 360, "Manches coupées en bas de l’écran");
      check(draws.length > 0, "Les doigts doivent recouvrir le manche");
      overlays++;
      return drawImage(image, sx, sy, sw, sh, x, y, w, h);
    }
    const matrix = ctx.getTransform();
    draws.push({
      image,
      // Rejouer le véritable recadrage et la rotation du manche autour de
      // la deuxième paume, avant que les doigts ne le recouvrent.
      supportDistance(hold, fps) {
        const scale = fps ? 1 : 4;
        mask.save();
        mask.clearRect(0, 0, 31, 31);
        mask.translate(15.5 - hold.x * scale, 15.5 - hold.y * scale);
        mask.scale(scale, scale);
        mask.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
        mask.drawImage(image, sx, sy, sw, sh, x, y, w, h);
        mask.restore();
        const rgba = mask.getImageData(0, 0, 31, 31).data;
        let nearest = Infinity;
        for (let i = 0; i < rgba.length; i += 4) {
          if (rgba[i + 3] < 100) continue;
          const pixel = i / 4;
          const dx = pixel % 31 - 15, dy = Math.floor(pixel / 31) - 15;
          nearest = Math.min(nearest, Math.hypot(dx, dy) / scale);
        }
        return nearest;
      },
      point: ([u, v]) => matrix.transformPoint({
        x: x + (u * image.width - sx) * w / sw,
        y: y + (v * image.height - sy) * h / sh,
      }),
    });
    drawImage(image, sx, sy, sw, sh, x, y, w, h);
  };
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const state = game();
  state.attackDuration = 1;
  let poses = 0, contacts = 0, chains = 0, shots = 0, hidden = 0;
  let maxError = 0, supports = 0, deathHidden = 0;
  const maxSupportGap = { side: 0, fps: 0 };
  for (const view of ["side", "fps"]) {
    const fps = view === "fps";
    const rect = fps ? FPS_VIEWMODEL_RECT : { x: 272, y: 100, width: 96, height: 80 };
    for (let frame = 0; frame < 6; frame++) {
      for (const action of fps ? ["interact"] : ["sprint", "move", "interact", "hurt"]) {
        check(!playerFrameWeaponRig(action, frame, view).secondaryHand, view + " · main libre pendant " + action);
      }
      const rig = playerFrameWeaponRig("death", frame, view);
      check(rig.layer === "hidden" && !rig.secondaryHand, view + " · prise après la chute");
      for (const weapon of weapons) {
        state.activeWeaponId = weapon.id;
        draws.length = 0;
        if (fps) drawFpsWeaponSprite(playerWeaponBitmap(weapon, view), "death", frame, weapon);
        else drawPlayerWeapon("death", frame);
        check(!draws.length, weapon.id + " visible après la chute");
        deathHidden++;
      }
    }
    const actions = ["guard", "parry", "counter", "dodge", "heavy", "combo2", "combo3", "stagger", "interact", "stow", "draw"];
    if (!fps) actions.push("jump", "sprint");
    for (const animation of ["idle", "move", "attack", "hurt", ...actions]) {
      const body = (fps ? bitmapAssets.akioFpsBody : bitmapAssets.akioModular)[animation];
      check(body?.naturalWidth === (fps ? 5760 : 1152) && body.naturalHeight === (fps ? 640 : 160),
        view + " · planche invalide " + animation);
      for (let frame = 0; frame < 6; frame++) {
        const { primaryHand: [u, v], secondaryHand } = playerFrameWeaponRig(animation, frame, view);
        const label = [view, animation, frame].join(" ");
        check(opaque(body, [(frame + u) / 6, v]), label + " main dans le vide");
        if (secondaryHand) {
          const [sx, sy] = secondaryHand;
          check(opaque(body, [(frame + sx) / 6, sy]), label + " appui hors de la main");
        }
        poses++;
        state.attackTimer = ["attack", "counter", "heavy", "combo2", "combo3"].includes(animation) ? 1 - (frame + 0.5) / 6 : 0;
        for (const facing of fps ? [1] : [1, -1]) {
          ctx.setTransform(facing, 0, 0, 1, fps ? 0 : 320, fps ? 0 : 180);
          const hand = { x: rect.x + rect.width * (facing > 0 ? u : 1 - u), y: rect.y + rect.height * v };
          for (const weapon of weapons) {
            state.activeWeaponId = weapon.id;
            const parts = flexibleComponentParts(weapon, view);
            const image = playerWeaponBitmap(weapon, view);
            draws.length = 0;
            if (fps) drawFpsWeaponSprite(image, animation, frame, weapon);
            else drawPlayerWeapon(animation, frame);
            if ((animation === "stow" && frame === 5) || (animation === "draw" && frame === 0)) {
              check(!draws.length, label + " " + weapon.id + " encore visible");
              hidden++;
              continue;
            }
            const main = parts ? draws.at(-2) : draws[0];
            check(main?.image === (parts ? playerComponentBitmap(parts.main) : image), weapon.id + " absente");
            const error = distance(main.point(parts?.main.anchor || weapon.anchor), hand);
            check(error < 0.75, label + " " + weapon.id + " prise décalée de " + error);
            maxError = Math.max(error, maxError);
            contacts++;
            if (secondaryHand && AKIO_TWO_HANDED.has(weaponFamilyKey(weapon))) {
              const [sx, sy] = secondaryHand;
              const hold = { x: rect.x + rect.width * (facing > 0 ? sx : 1 - sx), y: rect.y + rect.height * sy };
              const gap = main.supportDistance(hold, fps);
              check(gap <= (fps ? 5 : 2), label + " " + weapon.id + " appui décalé de " + gap);
              maxSupportGap[view] = Math.max(maxSupportGap[view], gap);
              supports++;
            }
            if (parts) {
              const links = draws.slice(0, -2);
              check(links.length && links.every(link => link.image === playerComponentBitmap(parts.link)), weapon.id);
              const points = [main.point(parts.main.socket), ...links.map(link => link.point([0.5, 0.5])),
                draws.at(-1).point(parts.terminal.anchor)];
              const size = distance(links[0].point([0.5, 0.05]), links[0].point([0.5, 0.95]));
              for (let i = 1; i < points.length; i++) {
                check(distance(points[i - 1], points[i]) < size, label + " rupture " + weapon.id);
              }
              chains++;
            }
            if (animation !== "attack" || !weapon.slots.includes("ranged")) continue;
            state.activeWeaponId = weapons[0].id;
            state.lastRangedWeaponId = weapon.id;
            state.rangedViewTimer = state.attackTimer * 0.2;
            draws.length = 0;
            const pose = playerShotPose(weapon, view);
            if (fps) drawFpsRangedProjectile(weapon, pose);
            else drawPlayerWeapon(pose.animation, pose.frame);
            const held = ["bow", "firearm"].includes(weaponFamilyKey(weapon));
            check(draws.length === Number(fps || held), label + " tir " + weapon.id);
            if (draws.length) check(draws[0].image === image, label + " arme de mêlée pendant le tir");
            if (held) {
              const [x, y] = playerFrameWeaponRig(pose.animation, pose.frame, view).primaryHand;
              const aim = { x: rect.x + rect.width * (facing > 0 ? x : 1 - x), y: rect.y + rect.height * y };
              check(distance(draws[0].point(weapon.anchor), aim) < 0.75, label + " visée " + weapon.id);
            }
            state.rangedViewTimer = 0;
            shots++;
          }
        }
      }
    }
  }
  check(overlays > 0, "Aucune prise FPS au premier plan");
  // Relire la couleur du poing après le dessin complet du joueur, depuis
  // le moteur de poses, y compris les deux orientations du profil.
  ctx.drawImage = drawImage;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  state.attackKind = "light";
  state.attackSpec = null;
  const longWeapons = weapons.filter(w => AKIO_TWO_HANDED.has(weaponFamilyKey(w)));
  let fingers = 0;
  for (const view of ["side", "fps"]) {
    const fps = view === "fps";
    const set = fps ? bitmapAssets.akioFpsBody : bitmapAssets.akioModular;
    const rect = fps ? FPS_VIEWMODEL_RECT : { x: 272, y: 100, width: 96, height: 80 };
    for (let frame = 0; frame < 6; frame++) {
      const rig = playerFrameWeaponRig("attack", frame, view);
      state.attackTimer = 1 - (frame + 0.5) / 6;
      for (const facing of fps ? [1] : [1, -1]) {
        const sample = ([u, v]) => {
          const x = rect.x + rect.width * (facing > 0 ? u : 1 - u), y = rect.y + rect.height * v;
          return ctx.getImageData(Math.round(x * 2) - 2, Math.round(y * 2) - 2, 4, 4).data;
        };
        ctx.clearRect(0, 0, 640, 360);
        ctx.save();
        if (facing < 0) { ctx.translate(640, 0); ctx.scale(-1, 1); }
        drawAnimationSprite(set, "attack", frame, rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
        const hands = [rig.primaryHand, rig.secondaryHand].filter(Boolean);
        const reference = hands.map(sample);
        for (const weapon of longWeapons) {
          state.activeWeaponId = weapon.id;
          ctx.clearRect(0, 0, 640, 360);
          if (fps) drawFpsSelectedWeapon();
          else drawSamurai2d({ x: 310, y: 100, w: 20, h: 80, facing });
          hands.forEach((point, index) => {
            const pixels = sample(point);
            check(pixels.every((c, i) => c === reference[index][i]),
              [view, weapon.id, frame, index, "doigts masqués"].join(" "));
            fingers++;
          });
        }
      }
    }
  }
  return { weapons: weapons.length, poses, contacts, chains, shots, overlays, hidden, maxError,
    supports, maxSupportGap, fingers, deathHidden, longWeapons: longWeapons.length };
}

async function run() {
  const executablePath = process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    await require("./original-sheets.cjs")(page);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // Exposer les fonctions privées uniquement dans cette page de test.
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame = {", `
        window.gripProbe = {
          ctx, game: () => game, bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap, playerComponentBitmap,
          bitmapReady, flexibleComponentParts, playerFrameWeaponRig, weaponFamilyKey, FPS_VIEWMODEL_RECT,
          drawPlayerWeapon, drawFpsWeaponSprite, drawFpsRangedProjectile, playerShotPose,
          AKIO_TWO_HANDED, drawSamurai2d, drawFpsSelectedWeapon, drawAnimationSprite,
        };
        window.KageGame = {`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const result = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    // Six poses par geste équipé, les deux orientations du profil et une vue FPS.
    const side = 17 * 6, fps = 15 * 6;
    // Deux poses à main vide par orientation entre les deux armes.
    const projections = 2 * (side - 2) + (fps - 2);
    assert.equal(result.poses, side + fps);
    assert.equal(result.hidden, result.weapons * 3 * 2);
    assert.equal(result.deathHidden, result.weapons * 2 * 6);
    assert.equal(result.contacts, result.weapons * projections);
    assert.ok(result.weapons >= 61 && result.chains >= 6 * projections && result.shots >= 10 * 18);
    assert.ok(result.longWeapons >= 30 && result.supports >= 5070, "Prises à deux mains manquantes");
    assert.equal(result.fingers, result.longWeapons * (11 * 2 + 12), "Doigts visibles pendant la taille");
    console.log(JSON.stringify(result));
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
