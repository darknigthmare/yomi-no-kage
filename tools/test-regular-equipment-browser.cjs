"use strict";

// Servir le jeu puis lancer node tools/test-regular-equipment-browser.cjs URL [--elites]
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function audit(elites) {
  const { ctx, game, currentMission, modularRoster, equipRosterEntry, weaponBitmapForEnemy,
    requestBitmap, fpsAnimationSetForRosterEntry, animationSetForRosterEntry, drawZombie2d,
    drawFpsEnemy, enemyWeaponRig, ENEMY_HURT_DURATION } = window.regularProbe;
  const player = currentMission().player;
  const rows = modularRoster.characters.filter(c => elites
    ? ["special", "miniboss", "boss", "legacy"].includes(c.category) && c.id !== "new-modern-metro-colossus"
    : c.category === "regular");
  // Centres des paumes relevés sur les profils de repos. Un pivot au
  // coude passe le test alpha mais ne doit pas passer ce contrôle.
  const profileContacts = {
    "01-shibito-villager": [65, 74],
    "02-ashigaru-revenant": [57, 73],
    "03-kegare-sohei": [38, 43],
    "04-onryo-miko": [70, 59],
    "05-kabuto-brute": [66, 81],
    "06-daimyo-corrupted": [73, 72],
    "new-cyber-drone-corpse": [52, 76],
    "new-cyber-oni-frame": [66, 73],
    "new-modern-response-officer": [54, 76],
    "new-modern-riot-host": [53, 70],
    "s01-kusa-shinobi": [55, 89],
    "s02-doku-kunoichi": [55, 87],
    "s03-bakusai-runner": [60, 71],
    "s04-onibi-adept": [57, 74],
    "s05-raimei-yamabushi": [38, 74],
    "s06-oni-men-executioner": [66, 81],
    "s07-tessen-courtier": [58, 76],
    "s08-gomon-jailer": [63, 76],
    "s09-kuro-yakushi": [48, 76],
    "s10-hatamoto-fallen": [55, 77],
    "s11-biwa-revenant": [63, 79],
    "s12-shikigami-scribe": [58, 80],
    "s13-kegare-sumotori": [67, 89],
    "s14-mizuchi-diver": [67, 111],
    "s15-teppo-corpsman": [60, 67],
    "s16-kage-mai-dancer": [49, 72],
    "s17-kurohata-bearer": [52, 72],
    "s18-yomi-herald": [52, 74],
    "s19-wana-trapper": [49, 106],
    "s20-mekura-oracle": [40, 64],
    "mb-01-gunso-croc-fer": [55, 87],
    "mb-02-ronin-kurogane": [66, 70],
    "mb-03-sohei-cent-prieres": [53, 77],
    "mb-04-miko-tsukikage": [46, 80],
    "mb-05-yamabushi-akaoni": [48, 81],
    "mb-06-shinobi-brumes": [67, 71],
    "mb-07-arquebusier-jigoku": [52, 77],
    "mb-08-archer-os": [56, 78],
    "mb-09-pisteur-kegare": [14, 111],
    "mb-10-forgeron-hibana": [70, 84],
    "mb-11-hatamoto-inazuma": [56, 58],
    "mb-12-gardien-masque-fer": [71, 82],
    "mb-13-komuso-grue-noire": [51, 66],
    "mb-14-pirate-shioyake": [12, 85],
    "mb-15-kunoichi-veuve": [69, 67],
    "mb-16-yoriki-gashadokuro": [57, 75],
    "mb-17-sumotori-namazu": [60, 87],
    "mb-18-onmyoji-renard": [53, 84],
    "mb-19-faucon-orage": [60, 69],
    "mb-20-capitaine-byakko": [63, 77],
    "new-cyber-yomi-hacker": [42, 80],
    "boss-01-geoliere-sekimon": [67, 71],
    "boss-02-abbe-kurotaki": [35, 59],
    "boss-03-chatelain-ibushi": [56, 81],
    "boss-04-prince-marchand-kane": [54, 87],
    "boss-05-matriarche-beni-tsuru": [56, 75],
    "boss-06-amiral-shiranui": [62, 69],
    "boss-07-bourreau-lune-rouge": [63, 77],
    "boss-08-medecin-shirohebi": [58, 80],
    "boss-09-maitre-noh-utsuro": [36, 68],
    "boss-10-seigneur-riz-noir": [63, 93],
    "boss-11-brigadier-engeki": [64, 81],
    "boss-12-generale-murasaki": [55, 71],
    "boss-13-prieur-lotus-noir": [26, 47],
    "boss-14-maitre-shinobi-kumo": [42, 70],
    "boss-15-cavalier-kurogoma": [59, 70],
    "boss-16-emissaire-kagemori": [54, 80],
    "boss-17-yokozuna-ganryu": [68, 94],
    "boss-18-pretresse-cendres-suzaku": [59, 88],
    "boss-19-apothicaire-midori": [64, 73],
    "new-cyber-shogun-zero": [57, 81],
    "boss-20-vaisseau-yomi": [51, 71],
    "new-cyber-neon-shinobi": [63, 77], "new-modern-commuter": [62, 77],
    "r01-nureta-fisher": [67, 77], "r02-sekisho-messenger": [61, 77],
    "r03-kurokawa-miner": [64, 78], "r04-chaya-servant": [57, 77],
    "r05-kome-porter": [54, 92], "r06-yama-woodcutter": [54, 94],
    "r07-shio-worker": [54, 77], "r08-kawara-roofer": [61, 77],
    "r09-haka-digger": [33, 77], "r10-hikeshi-watchman": [59, 77],
    "r11-nohara-ronin": [62, 77], "r12-miya-porter": [62, 74],
    "r13-yakushi-apprentice": [59, 77], "r14-kaido-bandit": [66, 81],
    "r15-oku-servant": [57, 81], "r16-kusari-prisoner": [53, 76],
    "r17-umaya-groom": [59, 72], "r18-washi-maker": [51, 81],
    "r19-kago-bearer": [62, 73], "r20-komuso-wanderer": [58, 80],
  };
  // Les mains jointes des religieux et les attaques tendues ont un
  // contour trompeur. Vérifier les poignets indépendamment du masque.
  const gestureContacts = {
    "03-kegare-sohei front idle 0": [45, 72],
    "s05-raimei-yamabushi front idle 0": [44, 73],
    "boss-02-abbe-kurotaki front idle 0": [43, 80],
    "boss-13-prieur-lotus-noir front idle 0": [44, 76],
    "s14-mizuchi-diver front idle 0": [29, 118],
    "new-modern-response-officer left attack 2": [10, 56],
    "s15-teppo-corpsman left attack 3": [25, 82],
    "new-cyber-shogun-zero front attack 0": [27, 60],
    "new-cyber-shogun-zero front-left attack 2": [13, 71],
    "new-cyber-shogun-zero back attack 3": [84, 103],
    "new-cyber-shogun-zero front-right attack 5": [77, 78],
  };
  // Paumes de soutien relevées sur les planches, indépendamment des
  // calculs de portée et d'angle du moteur. Coordonnées locales 96 × 128.
  const supportContacts = {
    "02-ashigaru-revenant left move 0": [12, 46],
    "02-ashigaru-revenant right move 1": [75, 51],
    "r01-nureta-fisher front move 1": [63, 92],
    "r09-haka-digger left attack 2": [25, 83],
    "r12-miya-porter front-left move 0": [67, 88],
    "r19-kago-bearer left move 1": [15, 70],
    "s06-oni-men-executioner front attack 2": [53, 50],
    "s15-teppo-corpsman left move 3": [26, 73],
    "s15-teppo-corpsman left attack 1": [10, 75],
    "mb-03-sohei-cent-prieres left attack 0": [10, 75],
    "mb-04-miko-tsukikage left attack 3": [10, 60],
    "mb-10-forgeron-hibana left attack 1": [44, 23],
    "mb-12-gardien-masque-fer left attack 0": [12, 63],
    "boss-20-vaisseau-yomi left attack 1": [18, 25],
  };
  const defects = [], mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const imageMasks = new WeakMap();
  function bitmap(image) {
    if (imageMasks.has(image)) return imageMasks.get(image);
    const w = mask.canvas.width = image.naturalWidth;
    const h = mask.canvas.height = image.naturalHeight;
    mask.drawImage(image, 0, 0);
    const pixels = mask.getImageData(0, 0, w, h).data;
    const visible = (x, y) => pixels[4 * (y * w + x) + 3] > 28;
    imageMasks.set(image, visible);
    return visible;
  }
  let poses = 0, profiles = 0, gestures = 0, body, weapon, part, behind;
  // Observer les deux trous de la découpe réellement appliquée sur le
  // Canvas. Une simple intersection au niveau de la main ne suffit pas.
  const clip = ctx.clip.bind(ctx), ellipse = ctx.ellipse.bind(ctx);
  let fingers = [], clipping;
  ctx.ellipse = (x, y, ...args) => {
    fingers.push(ctx.getTransform().transformPoint({ x, y }));
    ellipse(x, y, ...args);
  };
  ctx.clip = (...args) => {
    if (args[0] === "evenodd") clipping = fingers.filter(p => !ctx.isPointInPath(p.x, p.y, "evenodd"));
    clip(...args);
  };
  const supported = { side: 0, fps: 0, idle: 0, move: 0, attack: 0 };
  const draw = ctx.drawImage.bind(ctx);
  ctx.resetTransform();
  ctx.drawImage = (image, sx, sy, sw, sh, dx, dy, dw, dh) => {
    const command = { image, matrix: ctx.getTransform(), sx, sy, sw, sh, dx, dy, dw, dh };
    if (image === weapon) {
      if (part) throw Error(image.src + " arme en double");
      part = command;
      behind = !body;
    } else body = command;
    draw(image, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  for (const row of rows) {
    const enemy = { seed: 0, spriteIndex: 0, w: 20, h: 50, hp: 10, ai: {}, attackDuration: 1 };
    equipRosterEntry(enemy, row, 0);
    weapon = weaponBitmapForEnemy(enemy);
    await requestBitmap(weapon).decode();
    const outlines = new Map();
    function outline({ sx, sy, sw, sh }) {
      if (outlines.has(sx)) return outlines.get(sx);
      // Enveloppe des pixels visibles, y compris les armes dessinées en biais.
      const points = [], visible = bitmap(weapon);
      for (let x = 0; x < sw; x++) {
        let low = sh - 1, high = 0;
        while (low >= 0 && !visible(x + sx, low + sy)) low--;
        if (low < 0) continue;
        while (high < low && !visible(x + sx, high + sy)) high++;
        points.push([(x + 0.5) / sw, (high + 0.5) / sh], [(x + 0.5) / sw, (low + 0.5) / sh]);
      }
      outlines.set(sx, points);
      return points;
    }
    const views = ["front", "front-left", "left", "back-left", "back", "back-right", "right", "front-right"];
    for (const view of ["side", "mirror", ...views]) {
      const fps = views.includes(view);
      const source = window.KageLevels.fpsArtDirection(row.id, view);
      const bank = fps ? fpsAnimationSetForRosterEntry(row, source) : animationSetForRosterEntry(row);
      enemy.facing = view === "mirror" ? 1 : -1;
      enemy.x = fps ? player.x - 2 : 310;
      enemy.y = fps ? player.y : 250;
      enemy.ai.heading = views.indexOf(view) * Math.PI / 4;
      let restingSign;
      const actions = ["idle", "move", "attack", "hurt"];
      await Promise.all(actions.map(a => requestBitmap(bank[a]).decode()));
      for (const action of actions) {
        enemy.ai.moveVelocity = action === "move" ? 1 : 0;
        for (let frame = 0; frame < 6; frame++) {
          const rest = 1 - (frame + 0.5) / 6;
          enemy.hurtTimer = action === "hurt" ? rest * ENEMY_HURT_DURATION : 0;
          enemy.attack = action === "attack" ? rest : 0;
          game.elapsed = (frame + 0.5) * (action === "move" ? fps ? 0.105 : 0.110 : fps ? 0.155 : 0.175);
          fingers = [];
          clipping = [];
          body = null;
          part = null;
          if (fps) drawFpsEnemy(enemy, 2, 0);
          else drawZombie2d(enemy);
          const tag = [row.id, view, action, frame].join(" ");
          if (body?.image !== bank[action] || !part ||
              Math.floor((body.sx + body.sw / 2) * 6 / body.image.naturalWidth) !== frame) {
            throw Error(tag + " image ou équipement absent");
          }
          if (behind !== view.startsWith("back")) defects.push(tag + " ordre des plans");
          poses++;
          const ground = fps ? 270 : 300;
          const m = part.matrix;
          const pivot = body.matrix.inverse().transformPoint({ x: m.e, y: m.f });
          const px = Math.floor((pivot.x - body.dx) * body.sw / body.dw);
          const py = Math.floor((pivot.y - body.dy) * body.sh / body.dh);
          if (action === "idle" && !frame && ["left", "right"].includes(view)) {
            profiles++;
            const [x, y] = profileContacts[row.id];
            if (Math.hypot(body.sx + px - (source === "left" ? x : 95 - x), body.sy + py - y) > 3) {
              defects.push(tag + " point de contact déplacé");
            }
          }
          if (gestureContacts[tag]) {
            gestures++;
            const [x, y] = gestureContacts[tag];
            if (Math.hypot(px - x, py - y) > 3) defects.push(tag + " poignet déplacé");
          }
          if (["side", "mirror", "left", "right"].includes(view)) {
            // Le signe de la matrice du corps est indépendant du sens
            // du manche. Le profil de la miko est déjà échangé en FPS.
            const flipped = (row.id === "04-onryo-miko" && !fps)
              || row.id === "06-daimyo-corrupted"
              || (row.id === "05-kabuto-brute" && action !== "idle")
              || (row.id === "s13-kegare-sumotori" && action === "idle");
            if ((body.matrix.a < 0) !== (flipped !== (view === "mirror"))) {
              defects.push(tag + " corps inversé");
            }
          }
          if (px < 0 || px >= body.sw || py < 0 || py >= body.sh || !bitmap(body.image)(px + body.sx, py + body.sy)) {
            defects.push(tag + " pivot hors du corps");
          }
          if (row.id === "r17-umaya-groom" && view === "front" && action === "attack" && !frame &&
              Math.hypot(px - 17, py - 72) > 4) defects.push(tag + " fléau au genou");
          const support = enemyWeaponRig(enemy, action, frame, fps)?.supportHand;
          if (supportContacts[tag]) {
            const [x, y] = supportContacts[tag];
            if (!support || Math.hypot(support[0] * 96 - 0.5 - x, support[1] * 128 - 0.5 - y) > 2) {
              defects.push(tag + " poignet d’appui déplacé");
            }
          }
          if (support) {
            supported[fps ? "fps" : "side"]++;
            supported[action]++;
            const [u, v] = support;
            const hand = body.matrix.transformPoint({ x: body.dx + body.dw * u, y: body.dy + body.dh * v });
            const point = m.inverse().transformPoint(hand);
            const sx = Math.floor(part.sx + (point.x - part.dx) * part.sw / part.dw);
            const sy = Math.floor(part.sy + (point.y - part.dy) * part.sh / part.dh);
            const mainX = Math.floor(part.sx - part.dx * part.sw / part.dw);
            const mainY = Math.floor(part.sy - part.dy * part.sh / part.dh);
            if (!bitmap(weapon)(mainX, mainY)) defects.push(tag + " prise principale transparente");
            if (!bitmap(body.image)(body.sx + Math.floor(body.sw * u), body.sy + Math.floor(body.sh * v))) {
              defects.push(tag + " appui hors de la silhouette");
            }
            if (sx < 0 || sx >= weapon.naturalWidth || sy < 0 || sy >= weapon.naturalHeight || !bitmap(weapon)(sx, sy)) {
              defects.push(tag + " manche hors du gant");
            }
            for (const target of [hand, { x: m.e, y: m.f }]) {
              if (!clipping.some(p => Math.hypot(p.x - target.x, p.y - target.y) < 0.01)) {
                defects.push(tag + " doigts recouverts");
              }
            }
          }
          const points = outline(part);
          let bottom = -Infinity;
          for (const [x, y] of points) {
            bottom = Math.max(bottom, m.f + m.b * (part.dx + part.dw * x) + m.d * (part.dy + part.dh * y));
          }
          if (bottom > ground + 1) defects.push(tag + " sol +" + (bottom - ground).toFixed(1));
          // De face et de dos, conserver le côté choisi au repos même
          // quand le poing passe de l'autre côté du buste.
          const determinant = m.a * m.d - m.b * m.c;
          restingSign ??= Math.sign(determinant);
          const axial = view === "front" || view === "back";
          // Quelques PNG ont la poignée à droite de la lame.
          const reversed = ["phase-nodachi", "holo-shakujo", "nodachi-geant-yomi", "fleau-cloche-enjin",
            "chaines-menottes-nuno", "encensoir-spores-kinoko"].includes(row.weaponId);
          const facing = fps ? (view.endsWith("left") ? -1 : 1) : enemy.facing;
          const expected = axial ? restingSign : reversed ? -facing : facing;
          const hanging = ["manrikigusari", "encensoir-spores-kinoko"].includes(row.weaponId);
          if (!determinant || Math.sign(determinant) !== expected) defects.push(tag + " inversion");
          if (hanging && part.dy < -0.1 * part.dh) {
            defects.push(tag + " chaîne au-dessus du poing");
          }
          if (axial && Math.abs(determinant) > 0.75 && !hanging) defects.push(tag + " perspective axiale");
        }
      }
    }
  }
  return { fighters: rows.length, poses, profiles, gestures, supported, defects };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    await require("./original-sheets.cjs")(page);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.regularProbe = { ctx, game, currentMission, modularRoster, equipRosterEntry,
          weaponBitmapForEnemy, requestBitmap, fpsAnimationSetForRosterEntry, animationSetForRosterEntry,
          drawZombie2d, drawFpsEnemy, enemyWeaponRig, ENEMY_HURT_DURATION };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv.slice(2).find(arg => !arg.startsWith("--")) || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.regularProbe?.modularRoster.ready, null, { polling: 100, timeout: 90000 });
    const elites = process.argv.includes("--elites");
    const output = await page.evaluate(audit, elites);
    assert.deepEqual(errors, []);
    assert.deepEqual(output.defects, []);
    assert.equal(output.fighters, elites ? 72 : 22);
    assert.equal(output.profiles, output.fighters * 2);
    assert.equal(output.gestures, elites ? 11 : 0);
    assert.deepEqual(output.supported, elites
      ? { side: 486, fps: 1046, idle: 536, move: 544, attack: 452 }
      : { side: 210, fps: 562, idle: 275, move: 281, attack: 216 });
    assert.equal(output.poses, output.fighters * 10 * 4 * 6);
    console.log(elites ? "Équipements des élites et boss 2D et FPS OK" : "Équipements des ordinaires 2D et FPS OK", output);
  } finally {
    await browser.close();
  }
})();
