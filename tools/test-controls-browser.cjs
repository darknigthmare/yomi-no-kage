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
    await testTouch(browser, page.url());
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
    await page.evaluate(() => KageGame.debug.setMode("fps"));
    for (const [width, height] of [[320, 600], [375, 812], [568, 320], [812, 375]]) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(() => {
        const controls = [...document.querySelectorAll(".touch-button,.icon-button,#touch-look")];
        const blocked = controls.filter((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        });
        const area = (name) => document.querySelector(name).getBoundingClientRect();
        return {
          count: controls.length,
          blocked: blocked.map((el) => el.id || el.dataset.action || el.dataset.input),
          mirrored: area(".movement").left > area(".actions").left,
          heavy: area("#touch-heavy").width,
        };
      });
      assert.ok(result.count >= 16);
      assert.deepEqual(result.blocked, [], `Zone tactile inaccessible à ${width} × ${height}`);
      assert.equal(result.mirrored, mirrored);
      if (width > 500) assert.equal(result.heavy, mirrored ? 52 : 44);
      await page.tap("#pause-button");
      assert.equal(await page.evaluate(() => KageGame.getState().status), "paused");
      await page.tap("#resume-button");
    }
  }
  assert.deepEqual(errors, []);
  console.log("OK — commandes tactiles en FPS sur quatre formats simulés, configuration classique et inversée agrandie.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
