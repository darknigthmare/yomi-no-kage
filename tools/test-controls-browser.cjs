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
    const start = (await state()).player2d.x;
    await page.evaluate(() => { pad.axes[0] = 1; });
    await page.waitForFunction((from) => KageGame.getState().player2d.x > from + 24, start);
    await page.evaluate(() => { pad.axes[0] = 0; });
    await hold(5, true);
    assert.equal((await state()).activeWeaponSlot, "secondary");
    await tick();
    assert.equal((await state()).activeWeaponSlot, "secondary");
    await hold(5, false);
    await hold(6, true);
    assert.equal((await state()).guarding, true);
    await page.evaluate(() => {
      KageGame.debug.setPlayerCombat({ invulnerable: 0 });
      KageGame.debug.damagePlayer(12, { mode: "side" });
      KageGame.debug.step(0);
    });
    assert.equal(await page.textContent("#hud-weapon-slot"), "X · RIPOSTE");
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
    assert.deepEqual(errors, []);
    console.log("OK — manette standard simulée, menus, remappage, 2D, rotation FPS, déconnexion et mise en veille.");
    const url = page.url();
    await page.close();
    await testTouch(browser, url);
  } finally {
    await browser.close();
  }
}

async function testTouch(browser, url) {
  const page = await browser.newPage({ hasTouch: true, isMobile: true });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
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
      for (const [width, height] of [[320, 600], [375, 812], [390, 844], [568, 320], [640, 360], [812, 375]]) {
        await page.setViewportSize({ width, height });
        const label = `${mode} ${width} × ${height}, gaucher ${mirrored}`;
        const result = await page.evaluate(inspectTouch);
        assert.equal(result.count, mode === "fps" ? 16 : 15, label);
        assert.deepEqual(result.blocked, [], `Zone tactile inaccessible · ${label}`);
        assert.deepEqual(result.overlap, [], `Scène masquée · ${label}`);
        assert.equal(result.mirrored, mirrored, label);
        assert.ok(result.heavy >= 44, label);
        if (width > height) assert.equal(result.heavy, mirrored ? 52 : 44, label);
        if (width === 568 && !mirrored) await testMultiTouch(page, mode);
        await page.tap("#pause-button");
        assert.equal(await page.evaluate(() => KageGame.getState().status), "paused");
        await page.tap("#resume-button");
        if (mode === "side") await page.waitForSelector('#touch-down[aria-pressed="false"]');
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("OK — commandes tactiles et scène dégagée en 2D et FPS sur six formats, configuration classique et inversée agrandie.");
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
    await page.tap("#touch-weapon-swap");
    assert.equal(await page.evaluate(() => KageGame.getState().activeWeaponSlot), "primary", "Permutation unique");
  } else {
    assert.equal(await page.getAttribute("#touch-down", "aria-pressed"), null);
    assert.match(await page.innerText("#touch-down"), /ARRIÈRE/);
  }
  await cdp.detach();
}

function inspectTouch() {
  const controls = [...document.querySelectorAll(".touch-button,.icon-button")];
  const area = (name) => document.querySelector(name).getBoundingClientRect();
  const name = (el) => el.id || el.dataset.action || el.dataset.input || el.className;
  const scene = area("#game-canvas");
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
    mirrored: area(".movement").left > area(".actions").left,
    heavy: area("#touch-heavy").width,
  };
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
