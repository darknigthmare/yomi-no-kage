"use strict";

// Serveur local et Playwright. Exécuter les gestes avec l'horloge du jeu,
// puis enregistrer les images effectivement envoyées au Canvas.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

async function scenario(view) {
  const { ctx, game, currentMission, drawSamurai2d, drawFpsWeapon, updateHud } = window.actionProbe;
  const { debug } = KageGame;
  const fps = view === "fps";
  const check = (v, label) => { if (!v) throw new Error(view + " · " + label); };
  const stills = {};
  const frames = {};
  const state = game();
  const [main, second] = [state.loadout.primary, state.loadout.secondary].map(id =>
    actionProbe.playerWeaponBitmap(KageArsenal.weaponById(id), view));
  KageGame.pause();
  if (fps) {
    debug.setMode("fps");
    debug.clearFps();
  } else debug.clearSide();
  const advance = (n, dt = 1 / 120) => { for (let i = 0; i < n; i++) debug.step(dt); };
  const key = (type, key, code) => window.dispatchEvent(new KeyboardEvent(type, { key, code }));
  advance(15, 0.2);
  check(state.status === "playing", "simulation en pause");
  let p = state.side.player;
  const draw = ctx.drawImage.bind(ctx);
  // Observer les deux chemins de rendu, planche ou corps articulé.
  const scale = fps ? 1 : 2;
  const w = fps ? 640 : 156;
  const h = fps ? 360 : 126;
  const sheet = document.createElement("canvas");
  sheet.width = w * 6 * scale;
  sheet.height = h * scale;
  const out = sheet.getContext("2d");
  out.imageSmoothingEnabled = false;
  function observe(action, length, expectedWeapon = null) {
    out.clearRect(0, 0, sheet.width, sheet.height);
    const seen = new Set();
    for (let i = 0; i < length; i++) {
      let cell = -1;
      actionProbe.articulated = null;
      const weapons = [];
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = "#14151e";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage = (image, ...args) => {
        if (image === main || image === second) weapons.push(image);
        if (image.src?.includes("/akio/") && image.src.includes("/sheets/" + action + ".png")) {
          cell = args[0] / args[2];
        }
        draw(image, ...args);
      };
      if (fps) drawFpsWeapon();
      else {
        ctx.translate(w / 2 - Math.round(p.x) - p.w / 2, h - 9 - Math.round(p.y) - p.h);
        drawSamurai2d(p);
      }
      ctx.drawImage = draw;
      ctx.restore();
      const pose = actionProbe.articulated;
      if (pose?.animation === action) cell = pose.frame;
      if (cell >= 0 && !seen.has(cell)) {
        if (expectedWeapon) {
          check(weapons.length === 1 && weapons[0] === expectedWeapon,
            action + " changement prématuré à la pose " + cell);
        }
        if (action === "stow" || action === "draw") {
          const stow = action === "stow";
          const hidden = cell === (stow ? 5 : 0);
          check(hidden ? weapons.length === 0 : weapons.length === 1 && weapons[0] === (stow ? main : second),
            action + " arme incorrecte à la pose " + cell);
        }
        seen.add(cell);
        out.drawImage(ctx.canvas, 0, 0, w * scale, h * scale, cell * w * scale, 0, w * scale, h * scale);
      }
      if (seen.size === 6) break;
      advance(1);
    }
    frames[action] = [...seen];
    check(seen.size === 6, action + " poses " + [...seen]);
    stills[action] = sheet.toDataURL("image/png").split(",")[1];
  }

  const cues = [];
  const sound = gameAudio.playWeaponSwap;
  gameAudio.playWeaponSwap = (phase, { weaponId }) => cues.push(phase + "/" + weaponId);
  const swap = () => {
    key("keydown", "q", "KeyQ");
    key("keyup", "q", "KeyQ");
  };
  swap();
  check(state.activeWeaponSlot === "secondary", "changement immédiat");
  observe("stow", 40);
  const remaining = state.weaponSwap.remaining;
  KageGame.pause();
  advance(6, 0.1);
  check(state.weaponSwap.remaining === remaining && cues.length === 1, "pause pendant le rangement");
  KageGame.pause();
  observe("draw", 40);
  advance(8);
  check(!state.weaponSwap && cues.join(" ") === "stow/" + state.loadout.primary + " draw/" + state.loadout.secondary,
    "sons de la permutation " + cues.join(" "));
  gameAudio.playWeaponSwap = sound;
  swap();
  advance(8);
  swap();
  check(state.weaponSwap.phase === "draw" && state.weaponSwap.remaining < 0.08, "inversion en cours de geste");
  advance(10);
  check(!state.weaponSwap, "fin de l'inversion");
  swap();
  key("keydown", "u", "KeyU");
  check(!state.weaponSwap, "interruption immédiate par la garde");
  check(KageGame.getState().guarding, "garde au clavier");
  observe("guard", 28);
  const parry = () => {
    debug.setPlayerCombat({ invulnerable: 0 });
    const hp = state.health;
    debug.damagePlayer(12, { mode: view });
    updateHud();
    check(state.health === hp && state.counterTimer === 0.72, "parade parfaite");
    check(document.getElementById("touch-attack").textContent === "RIPOSTE", "indication tactile");
    check(document.getElementById("hud-weapon-slot").textContent.includes("RIPOSTE"), "indication HUD");
  };
  parry();
  observe("parry", 40);
  const ki = state.stamina;
  const light = actionProbe.playerAttackSpec();
  key("keydown", "j", "KeyJ");
  key("keyup", "j", "KeyJ");
  const spec = state.attackSpec;
  check(spec?.counter && state.guardHeld, "riposte en maintenant la garde");
  check(state.stamina === ki - light.staminaCost && spec.damage === light.damage + 1,
    "coût et dégâts de la riposte");
  check(Math.abs(spec.postureDamage - light.postureDamage * 1.5) < 1e-6
    && Math.abs(spec.duration - light.duration * 0.85) < 1e-6, "posture et durée de riposte");
  check(!state.counterTimer && !KageGame.getState().guarding, "riposte unique et exposée");
  updateHud();
  check(document.getElementById("touch-attack").textContent === "COUP", "retour au coup normal");
  observe("counter", 80);
  advance(7, 0.1);
  check(KageGame.getState().guarding && state.parryTimer === 0, "retour en garde");
  key("keyup", "u", "KeyU");
  check(KageGame.heavy(), "frappe lourde");
  observe("heavy", 125);
  advance(12, 0.1);
  check(KageGame.dodge(), "esquive");
  observe("dodge", 52);
  advance(11, 0.1);
  if (!fps) {
    key("keydown", " ", "Space");
    key("keyup", " ", "Space");
    observe("jump", 155);
    advance(22);
    key("keydown", "Shift", "ShiftLeft");
    key("keydown", "d", "KeyD");
    swap();
    observe("sprint", 108);
    check(state.activeWeaponSlot === "secondary" && state.side.player.vx > 120, "permutation en course");
    key("keyup", "d", "KeyD");
    key("keyup", "Shift", "ShiftLeft");
    swap();
  } else {
    check(!currentMission().walking, "pas de marche à l'arrêt");
  }
  advance(6, 0.1);
  check(KageGame.guard(), "seconde garde");
  parry();
  const windowLeft = state.counterTimer;
  KageGame.pause();
  advance(12, 0.1);
  check(state.counterTimer === windowLeft, "pause");
  KageGame.pause();
  KageGame.releaseGuard();
  advance(8, 0.1);
  check(KageGame.attack() && !state.attackSpec.counter, "expiration");
  advance(8, 0.1);
  check(KageGame.guard(), "troisième garde");
  parry();
  check(KageGame.dodge() && !state.counterTimer, "annulation par esquive");
  advance(8, 0.1);
  check(KageGame.guard(), "quatrième garde");
  parry();
  KageGame.releaseGuard();
  advance(5, 0.1);
  check(state.counterTimer > 0 && !KageGame.getState().guarding, "fenêtre après la garde");
  const hp = state.health;
  debug.damagePlayer(2, { mode: view });
  check(state.health < hp && !state.counterTimer, "annulation sur blessure");
  advance(10, 0.1);

  // Les trois frappes partent au clavier. Une pression trop tôt est ignorée,
  // deux pressions dans la fenêtre d'anticipation ne coûtent qu'un coup.
  const tap = () => {
    key("keydown", "j", "KeyJ");
    key("keyup", "j", "KeyJ");
  };
  const queueNext = () => {
    const ki = state.stamina;
    tap();
    tap();
    check(state.comboQueued && state.stamina === ki, "pression en attente sans coût");
    advance(1, state.attackCooldown + 0.001);
    check(!state.comboQueued && state.stamina < ki, "coût au départ de la frappe");
  };
  debug.setPlayerCombat({ stamina: 100 });
  tap();
  tap();
  check(state.comboStep === 1 && !state.comboQueued, "pas de deuxième coup instantané");
  for (const [i, name] of ["attack", "combo2", "combo3"].entries()) {
    check(state.comboStep === i + 1, "ordre des frappes " + name);
    observe(name, 80);
    if (i < 2) {
      advance(1, state.attackCooldown - 0.08);
      queueNext();
    }
  }
  advance(10, 0.1);
  check(!state.comboStep, "fin du combo");
  tap();
  swap();
  check(!state.comboTimer && state.attackTimer > 0 && !state.weaponSwap.phase,
    "la sélection interrompt le combo après la frappe en cours");
  observe("attack", 80, main);
  advance(10);
  check(state.weaponSwap.phase === "stow", "rangement après impact");
  advance(8, 0.1);
  check(!state.weaponSwap && state.activeWeaponSlot === "secondary", "nouvelle arme sortie");
  swap();
  tap();
  check(!state.weaponSwap && state.attackSpec.weapon.id === state.loadout.primary,
    "une attaque prend la main dès la sélection");
  advance(2, (state.attackCooldown - 0.08) / 2);
  tap();
  check(state.comboQueued && KageGame.guard(), "interrompre le combo");
  check(!state.comboQueued && !state.comboTimer, "annulation par garde");
  advance(3, 0.1);
  debug.setPlayerCombat({ playerPosture: 84, invulnerable: 0 });
  updateHud();
  const pressure = document.getElementById("hud-posture");
  check(pressure.classList.contains("danger") && pressure.getAttribute("aria-valuenow") === "84",
    "alerte de posture");
  debug.damagePlayer(9, { mode: view, postureDamage: 24 });
  check(state.guardBroken && !KageGame.attack() && !KageGame.dodge(), "rupture de garde");
  observe("stagger", 90);
  advance(3, 0.1);
  check(!state.guardBroken && !state.attackTimer && pressure.style.width === "0%", "récupération");

  if (fps) {
    const mission = currentMission();
    const altar = mission.altar;
    debug.setFpsPlayer({ x: altar.x, y: altar.y });
    // Au moins un infecté restant, l'autel doit révéler ses échos.
    const enemy = mission.enemies[0];
    Object.assign(enemy, { hp: 10, dead: false, dying: false });
    KageGame.interact();
    check(mission.echoes.some(e => e.enemy === enemy), "écho de l'autel");
    debug.clearFps();
  } else {
    const area = Object.values(KageLevels.areas).find(a =>
      a.portals?.some(portal => portal.type === "objective" && portal.requiresAreaClear));
    const target = area.portals.find(portal => portal.type === "objective" && portal.requiresAreaClear);
    debug.setSideArea(area.id, "campaignWest");
    p = state.side.player;
    debug.warpToPortal(target.id);
    KageGame.interact();
    check(!state.interactionTimer, "pas de geste sur un objectif bloqué");
    debug.clearSide();
    KageGame.interact();
  }
  check(state.interactionTimer > 0, "geste d’interaction");
  observe("interact", 75);
  advance(3, 0.1);
  check(!state.interactionTimer, "fin de l’interaction");
  KageGame.pause();
  return { frames, stills };
}

(async () => {
  const tmp = path.join(__dirname, "..", "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  const dir = fs.mkdtempSync(path.join(tmp, "akio-actions-"));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    await require("./original-sheets.cjs")(page);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame = {", `
        window.actionProbe = { game: () => game, ctx, currentMission, drawSamurai2d, drawFpsWeapon,
          updateHud, bitmapAssets, ensureFpsPlayerAssets, playerWeaponBitmap, playerAttackSpec,
          currentPlayerWeapon, requestBitmap };
        const paint = drawAkioTechnique;
        drawAkioTechnique = (fps, weapon, image, rig) => {
          if (!paint(fps, weapon, image, rig)) return false;
          actionProbe.articulated = rig.pose;
          return true;
        };
        window.KageGame = {`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    await page.evaluate(async () => {
      await KageGame.start();
      KageGame.pause();
      const { bitmapAssets, ensureFpsPlayerAssets, currentPlayerWeapon, playerWeaponBitmap, requestBitmap } = actionProbe;
      const images = [...Object.values(bitmapAssets.akioModular), ...Object.values(ensureFpsPlayerAssets()),
        ...["side", "fps"].flatMap(view => [currentPlayerWeapon(),
          KageArsenal.weaponById(actionProbe.game().loadout.secondary)].map(weapon => playerWeaponBitmap(weapon, view)))];
      await Promise.all(images.map(image => requestBitmap(image).decode()));
    });
    for (const view of ["side", "fps"]) {
      const { frames, stills } = await page.evaluate(scenario, view);
      for (const [action, image] of Object.entries(stills)) {
        fs.writeFileSync(path.join(dir, view + "-" + action + ".png"), Buffer.from(image, "base64"));
      }
      assert.equal(Object.keys(frames).length, view === "side" ? 14 : 12);
      console.log(view, frames);
    }
    await page.goto(new URL("assets.html", page.url()).href);
    await page.locator('.asset-card[data-id="akio"]').click();
    const stats = await page.locator("#collection-stats").innerText();
    assert.match(stats, /543\s*PLANCHES 2D/);
    assert.match(stats, /3258\s*POSES 2D/);
    for (const [view, width, count] of [["side", 192, 18], ["fps", 960, 16]]) {
      await page.click('[data-view="' + view + '"]');
      const actions = page.locator("#dialog-animations button:visible");
      assert.equal(await actions.count(), count);
      for (const name of ["guard", "parry", "counter", "dodge", "heavy", "combo2", "combo3",
        "interact", "stagger", "stow", "draw", ...(view === "side" ? ["jump", "sprint"] : [])]) {
        await page.click('[data-animation="' + name + '"]');
        await page.waitForFunction(([name, width]) => {
          const image = document.getElementById("dialog-image");
          return image.complete && image.naturalWidth === width && image.alt.endsWith("Pose 1")
            && document.getElementById("dialog-file").textContent.endsWith("/" + name + ".png");
        }, [name, width]);
      }
      const play = page.locator("#playback button");
      await page.locator("#playback input").setChecked(view === "fps");
      await play.click();
      await page.waitForFunction(w => {
        const preview = document.getElementById("dialog-preview");
        return preview.width === w && !preview.hidden
          && document.querySelector("[data-frame-index='0']").getAttribute("aria-pressed") === "false";
      }, width);
      await play.click();
      assert.equal(await page.locator("#dialog-preview").isVisible(), false);
      await page.click("[data-frame-index='0']");
      // Repartir explicitement de la première pose, même si la lecture vient de boucler.
      if (await page.getAttribute("[data-frame-index='0']", "aria-pressed") !== "true") {
        await page.click("[data-frame-index='0']");
      }
    }
    await page.click("#playback button");
    await page.waitForSelector("#dialog-preview:visible");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#dialog-preview[hidden]", { state: "attached" });
    assert.deepEqual(errors, []);
    console.log("156 poses de combat, de déplacement et d'interaction vérifiées", dir);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
