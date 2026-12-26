"use strict";

// Avec Playwright et Chromium, depuis la racine servie en HTTP, exécuter
// node tools/test-controls-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function run() {
  const executablePath = process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(60000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.pad = {
        index: 0, mapping: "standard", axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      };
      Object.defineProperty(navigator, "getGamepads", { value: () => [window.pad] });
    });
    const state = () => page.evaluate(() => KageGame.getState());
    const focus = () => page.evaluate(() => document.activeElement.id);
    const tick = () => page.evaluate(() => new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
    }));
    async function hold(index, pressed) {
      await page.evaluate(([i, value]) => { pad.buttons[i].pressed = value; }, [index, pressed]);
      await tick();
    }
    async function tap(index) {
      await hold(index, true);
      await hold(index, false);
    }
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame && window.KageControls);
    await tap(13);
    assert.equal(await focus(), "start-button");
    await tap(13);
    assert.equal(await focus(), "settings-button");
    await tap(0);
    assert.equal(await focus(), "settings-close");
    await tap(13);
    assert.equal(await focus(), "settings-master-volume");
    const volume = page.locator("#settings-master-volume");
    const before = Number(await volume.inputValue());
    await tap(14);
    assert.equal(Number(await volume.inputValue()), before - 5);

    await page.locator(".control-bindings summary").click();
    await page.selectOption("#binding-keyboard-d", "z");
    await page.selectOption("#binding-keyboard-e", "j");
    assert.equal(await page.inputValue("#binding-keyboard-j"), "e");
    await page.selectOption("#binding-pad-e", "4");
    assert.equal(await page.inputValue("#binding-pad-q"), "5");
    await page.reload();
    assert.equal(await page.evaluate(() => KageControls.translate("z")), "d");

    // Du titre au dōjō sans souris, puis jusqu'au premier contrôle.
    await tap(13);
    await tap(0);
    await page.waitForSelector("#prologue-screen.active");
    await tap(1);
    await page.waitForSelector("#briefing-screen.active");
    assert.equal(await page.textContent("#mode-toggle kbd"), "LB");
    await tap(0);
    await page.waitForSelector("#dojo-screen.active");
    await tap(0);
    assert.ok(await page.evaluate(() => document.activeElement.hasAttribute("data-loadout-slot")));
    await tap(9);
    await page.waitForFunction(() => KageGame.getState().status === "playing");
    const x = (await state()).player2d.x;
    await page.keyboard.down("d");
    await tick();
    await page.keyboard.up("d");
    assert.equal((await state()).player2d.x, x);
    await page.keyboard.down("z");
    await page.waitForFunction((from) => KageGame.getState().player2d.x > from + 4, x);
    await page.keyboard.up("z");
    assert.equal(await page.textContent("#mode-toggle kbd"), "J");
    assert.equal(await page.evaluate(() => KageControls.prompt("J · RIPOSTE")), "E · RIPOSTE");
    assert.equal(await page.evaluate(() => KageControls.prompt("J · Briser le sceau")), "E · Briser le sceau");
    const start = (await state()).player2d.x;
    await page.evaluate(() => { pad.axes[0] = 1; });
    await page.waitForFunction((from) => KageGame.getState().player2d.x > from + 24, start);
    await page.evaluate(() => { pad.axes[0] = 0; });
    await hold(5, true);
    assert.equal((await state()).activeWeaponSlot, "secondary");
    await tick();
    assert.equal((await state()).activeWeaponSlot, "secondary");
    await hold(5, false);
    // Produire l'impact sur la première image de garde. Les allers-retours
    // Playwright ne doivent pas consommer les 180 ms de parade parfaite.
    const parry = await page.evaluate(async () => {
      pad.buttons[6].pressed = true;
      await new Promise(requestAnimationFrame);
      const { guarding, parryTimer } = KageGame.getState();
      KageGame.debug.setPlayerCombat({ invulnerable: 0 });
      KageGame.debug.damagePlayer(12, { mode: "side" });
      KageGame.debug.step(0);
      return { guarding, parryTimer, slot: document.getElementById("hud-weapon-slot").textContent };
    });
    assert.ok(parry.guarding && parry.parryTimer > 0);
    assert.equal(parry.slot, "X · RIPOSTE");
    assert.equal(await page.evaluate(() => KageControls.prompt("J · Étourdir les ennemis")), "X · Étourdir les ennemis");
    assert.equal(await page.evaluate(() => KageControls.prompt("L · Projeter les débris")), "Y · Projeter les débris");
    await hold(2, true);
    assert.equal((await state()).counterTimer, 0);
    await hold(2, false);
    await hold(6, false);
    await page.waitForFunction(() => !KageGame.getState().guarding);
    await tap(8);
    assert.equal((await state()).status, "campaign");
    await tap(1);
    assert.equal((await state()).status, "playing");
    await tap(9);
    assert.equal((await state()).status, "paused");
    await page.click("#pause-settings-button");
    await page.keyboard.press("p");
    assert.equal((await state()).status, "paused", "Les paramètres doivent conserver la pause");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    assert.equal((await state()).status, "playing");

    // Téléportation de test pour isoler les axes de caméra du parcours 2D.
    await page.evaluate(() => KageGame.debug.setMode("fps"));
    const angle = (await state()).playerFps.angle;
    await page.evaluate(() => { pad.axes[2] = 0.1; });
    await tick();
    assert.equal((await state()).playerFps.angle, angle);
    await page.evaluate(() => { pad.axes[2] = 0.8; });
    await page.waitForFunction((from) => KageGame.getState().playerFps.angle !== from, angle);
    await page.evaluate(() => { window.pad = null; });
    await tick();
    assert.equal((await state()).status, "paused");
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    assert.equal((await state()).status, "paused");
    await page.reload();
    await testResupply(page, tap);
    assert.deepEqual(errors, []);
    console.log("OK — manette standard simulée, menus, remappage, 2D, rotation FPS, déconnexion et mise en veille.");
    const url = page.url();
    await page.close();
    await testTouch(browser, url);
  } finally {
    await browser.close();
  }
}

async function testResupply(page, tap) {
  await page.evaluate(async () => {
    const profile = KageSave.load();
    profile.ammo.kunai = 3;
    profile.currencies.mon = 75;
    KageSave.save(profile);
    await KageGame.start();
    KageGame.debug.setActiveCheckpoint();
    KageGame.debug.setHealth(80);
    KageGame.openCampaign();
  });
  const buy = page.locator('[data-campaign-action="resupply"]');
  assert.equal(await buy.innerText(), "MUNITIONS +5 · 75 MON");
  for (const [width, height] of [[320, 568], [568, 320], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await buy.scrollIntoViewIfNeeded();
    assert.ok(await buy.evaluate(button => {
      const box = button.getBoundingClientRect();
      const label = document.createRange();
      label.selectNodeContents(button);
      const text = label.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
        && box.height >= 44 && text.left >= box.left && text.right <= box.right
        && text.top >= box.top && text.bottom <= box.bottom
        && button === document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    }), `Ravitaillement masqué en ${width} × ${height}`);
  }
  await page.focus('[data-campaign-action="rest"]');
  await tap(13);
  assert.ok(await buy.evaluate(button => document.activeElement === button));
  await tap(0);
  assert.equal(await buy.isDisabled(), true);
  assert.ok(await page.evaluate(() => Boolean(document.activeElement.closest(".campaign-hub"))),
    "La manette doit rester dans la colonne du refuge après l’achat");
  assert.match(await page.innerText("#campaign-status"), /Munitions \+5 pour 75 mon/);
  await page.reload();
  assert.deepEqual(await page.evaluate(() => {
    const saved = KageSave.load();
    return [saved.ammo.kunai, saved.currencies.mon];
  }), [8, 0]);
  console.log("Ravitaillement à la manette, trois formats et reprise après achat OK");
}

async function testTouch(browser, url) {
  const page = await browser.newPage({ hasTouch: true, isMobile: true });
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  const formats = [
    [320, 240], [320, 256], [352, 264], [320, 280], [320, 320], [360, 360],
    [375, 300], [480, 320], [320, 400], [320, 600], [375, 812], [390, 844], [568, 320], [640, 360], [812, 375], [960, 540],
  ];
  for (const mirrored of [false, true]) {
    if (mirrored) {
      await page.tap("#pause-button");
      await page.tap("#pause-settings-button");
      await page.tap(".control-bindings summary");
      await page.tap("#leftHanded");
      await page.tap("#largeTouch");
      await page.reload();
      assert.equal(await page.isChecked("#leftHanded"), true);
      assert.equal(await page.isChecked("#largeTouch"), true);
    }
    await page.evaluate(() => KageGame.start());
    for (const mode of ["side", "fps"]) {
      if (mode === "fps") await page.evaluate(() => KageGame.debug.setMode("fps"));
      for (const [width, height] of formats) {
        await page.setViewportSize({ width, height });
        const label = `${mode} ${width} × ${height}, gaucher ${mirrored}`;
        const checkWeapons = mode === "side" && !mirrored && [240, 540, 600].includes(height);
        const result = await page.evaluate(inspectTouch, checkWeapons);
        assert.equal(result.count, mode === "fps" ? 16 : 15, label);
        assert.deepEqual(result.blocked, [], `Zone tactile inaccessible · ${label}`);
        assert.deepEqual(result.overlap, [], `Scène masquée · ${label}`);
        assert.ok(result.visibleWidth >= 120, `Scène trop étroite · ${label}`);
        assert.deepEqual(result.small, [], `Cible inférieure à 44 px · ${label}`);
        assert.deepEqual(result.clipped, [], `Arme ou combo tronqué · ${label}`);
        assert.equal(result.mirrored, mirrored, label);
        if (width >= 480 && width > height) assert.equal(result.heavy, mirrored ? 52 : 44, label);
        if ((width === 568 || height === 240) && !mirrored) await testMultiTouch(page, mode);
        if (height > 240 && height < 600 && width < 568) continue;
        await page.tap("#pause-button");
        assert.equal(await page.evaluate(() => KageGame.getState().status), "paused");
        await page.tap("#resume-button");
        if (mode === "side") await page.waitForSelector('#touch-down[aria-pressed="false"]');
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log(`OK — commandes tactiles, armes, combos et scène dégagée en 2D et FPS sur ${formats.length} formats, configuration classique et inversée agrandie.`);
}

// Un click synthétique ne reproduit pas l'absence de click du second doigt.
async function testMultiTouch(page, mode) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const [guard, attack, right, swap] = await page.evaluate(mode => {
    const { debug } = KageGame;
    if (mode === "side") debug.clearSide();
    else debug.clearFps();
    for (let i = 0; i < 6; i++) debug.step(0.25);
    document.getElementById("touch-guard").addEventListener("pointerdown", () => {
      debug.setPlayerCombat({ invulnerable: 0 });
      debug.damagePlayer(12, { mode });
      debug.step(0);
    }, { once: true });
    return ["#touch-guard", "#touch-attack", ".movement .right", "#touch-weapon-swap"].map((selector, i) => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, id: i + 1 };
    });
  }, mode);
  await touch("touchStart", guard);
  assert.ok(await page.evaluate(() => ["touch-attack", "hud-weapon-slot"].every(id => {
    const el = document.getElementById(id);
    return el.innerText === "RIPOSTE" && el.clientWidth > 0 && el.scrollWidth <= el.clientWidth;
  })), "Riposte entièrement lisible");
  await touch("touchStart", guard, attack);
  const state = await page.evaluate(() => KageGame.getState());
  assert.ok(!state.counterTimer && state.attackTimer > 0, "Riposte à deux doigts en " + mode);
  await touch("touchEnd");
  if (mode === "side") {
    await page.tap("#touch-down");
    await page.waitForSelector('#touch-down[aria-pressed="true"]');
    await touch("touchStart", right);
    assert.ok(await page.evaluate(() => KageGame.debug.step(0.25).player2d.vx > 120), "Course tactile");
    await touch("touchStart", right, swap);
    await touch("touchEnd");
    assert.equal(await page.evaluate(() => KageGame.getState().activeWeaponSlot), "secondary");
    await assertWeaponSlot(page, "secondary", "Wakizashi", "Kurokage");
    await page.tap("#touch-weapon-swap");
    assert.equal(await page.evaluate(() => KageGame.getState().activeWeaponSlot), "primary", "Permutation unique");
    await assertWeaponSlot(page, "primary", "Kurokage", "Wakizashi");
  } else {
    assert.equal(await page.getAttribute("#touch-down", "aria-pressed"), null);
    assert.match(await page.innerText("#touch-down"), /ARRIÈRE/);
  }
  await cdp.detach();
}

async function assertWeaponSlot(page, slot, active, next) {
  await page.waitForSelector(`#hud-weapon[data-slot="${slot}"]`);
  assert.equal(await page.innerText("#hud-weapon-name"), active);
  assert.equal(await page.getAttribute("#touch-weapon-swap", "aria-label"), `Arme active : ${active}. Changer pour ${next}`);
  const lit = await page.locator(".weapon-slots i").evaluateAll(markers =>
    markers.map(el => el.clientWidth > 0 && getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)"));
  assert.deepEqual(lit, [slot === "primary", slot === "secondary"]);
}

function inspectTouch(checkWeapons) {
  const controls = [...document.querySelectorAll(".touch-button,.icon-button")];
  const area = (name) => document.querySelector(name).getBoundingClientRect();
  const name = (el) => el.id || el.dataset.action || el.dataset.input || el.className;
  const scene = area("#game-canvas");
  const small = controls.filter(el => {
    const { width, height } = el.getBoundingClientRect();
    return Math.min(width, height) < 44;
  });
  const clipped = [];
  if (checkWeapons) {
    const slot = document.getElementById("hud-weapon-slot");
    const weapon = document.getElementById("hud-weapon-name");
    const initial = [slot.textContent, weapon.textContent];
    slot.textContent = "COMBO 2/3 +";
    for (const item of KageArsenal.weapons.filter(item => item.playable)) {
      weapon.textContent = item.name;
      const box = area("#hud-weapon");
      if ([slot, weapon].some(el => !el.clientWidth || el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
        || box.y < 0 || box.bottom > Math.max(scene.top, area("#pause-button").bottom)) clipped.push(item.name);
    }
    [slot.textContent, weapon.textContent] = initial;
  }
  const overlap = [...controls, ...document.querySelectorAll(".hud-top,.hud-weapon,.hud-bottom")].filter((el) => {
    const box = el.getBoundingClientRect();
    return box.bottom > scene.top && box.top < scene.bottom && box.left < scene.right && box.right > scene.left;
  });
  if (area("#touch-look").width) controls.push(document.querySelector("#touch-look"));
  const blocked = controls.filter((el) => {
    const { x, y, width, height, bottom, right } = el.getBoundingClientRect();
    return x < 0 || y < 0 || right > innerWidth || bottom > innerHeight
      || !el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  return {
    count: controls.length,
    blocked: blocked.map(name),
    overlap: overlap.map(name),
    visibleWidth: Math.min(scene.width, scene.height * 16 / 9),
    mirrored: area(".movement .left").left > area("#touch-attack").left,
    small: small.map(name),
    clipped,
    heavy: area("#touch-heavy").width,
  };
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
