"use strict";

// Retouche des planches, tenues au dōjō et rendu avancé dans un vrai navigateur.
// node tools/test-wardrobe-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => {
      if (["error", "warning"].includes(m.type()) && !m.text().includes("GL Driver Message")) errors.push(m.text());
    });
    await page.addInitScript(() => {
      localStorage.setItem("yomi-no-kage-ui-settings-v1", JSON.stringify({ quality: "high" }));
      window.testGl = [];
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        const context = getContext.call(this, type, ...args);
        if (type === "webgl2" && context && !window.testGl.includes(context)) window.testGl.push(context);
        return context;
      };
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);

    // Une case retouchée garde sa taille, sa place et sa silhouette.
    const sheets = await page.evaluate(async () => {
      const root = "assets/modular/characters/player/akio/sheets/";
      const pixels = (source, x, w, h) => {
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const context = c.getContext("2d");
        context.drawImage(source, x, 0, w, h, 0, 0, w, h);
        return context.getImageData(0, 0, w, h).data;
      };
      const out = { cells: 0, moved: 0, unchanged: 0, magenta: 0, doubled: 0 };
      for (const name of ["idle", "move", "attack", "death"]) {
        const image = new Image();
        image.src = root + name + ".png";
        await image.decode();
        const w = image.width / 6, h = image.height;
        for (const id of ["kintsugi", "zero", "yurei"]) for (let frame = 0; frame < 6; frame++) {
          const before = pixels(image, frame * w, w, h);
          const cell = KageWardrobe.frame(image, frame, KageWardrobe.outfit(id));
          const after = pixels(cell, 0, w, h);
          let tinted = 0;
          for (let i = 0; i < before.length; i += 4) {
            if (before[i + 3] !== after[i + 3]) out.moved++;
            if (after[i + 3] && before[i] !== after[i]) tinted++;
          }
          if (tinted < 500) out.unchanged++;
          const large = KageWardrobe.frame(image, frame, KageWardrobe.outfit(id), 2);
          if (large.width === 2 * w && large.height === 2 * h) out.doubled++;
          out.cells++;
        }
      }
      return out;
    });
    assert.deepEqual(sheets, { cells: 72, moved: 0, unchanged: 0, magenta: 0, doubled: 72 });

    // Dōjō : une tenue verrouillée se consulte, une tenue gagnée s'applique.
    await page.evaluate(() => KageGame.start());
    const dojo = await page.evaluate(() => {
      const locked = (KageLoadout.open(), KageLoadout.selectLook("outfit", "aka-oni"));
      const message = document.getElementById("dojo-status").textContent;
      const pending = KageLoadout.getPending().outfit;
      KageLoadout.close();
      const profile = KageSave.load();
      profile.campaign.completedObjectiveIds.push("obj-forest-defeat-take-mori");
      KageSave.save(profile);
      KageLoadout.open();
      const open = KageLoadout.selectLook("outfit", "aka-oni");
      const finish = KageLoadout.selectLook("finish", "phase");
      const swatches = document.querySelectorAll("#dojo-outfits button").length;
      KageLoadout.apply();
      return { locked, message, pending, open, finish, swatches, saved: KageSave.getLoadout() };
    });
    assert.equal(dojo.locked, false);
    assert.match(dojo.message, /VERROUILLÉE — Acte 1/);
    assert.equal(dojo.pending, "voyage");
    assert.deepEqual([dojo.open, dojo.finish, dojo.saved.outfit, dojo.saved.finish], [true, false, "aka-oni", "origine"]);
    assert.equal(dojo.swatches, 14);

    // Même image, avec et sans rendu avancé : relief présent, luminosité tenue.
    const light = await page.evaluate(async () => {
      const wait = async n => { while (n--) await new Promise(requestAnimationFrame); };
      const settle = async () => {
        const end = performance.now() + 15000;
        for (let still = 0; still < 6 && performance.now() < end;) {
          await wait(1);
          still = KageGame.debug.assetLoadMetrics().inFlight ? 0 : still + 1;
        }
      };
      const quality = value => {
        const select = document.getElementById("settings-quality");
        select.value = value;
        select.dispatchEvent(new Event("change"));
      };
      const mean = async () => {
        await wait(3);
        const c = document.createElement("canvas");
        c.width = 160; c.height = 90;
        const context = c.getContext("2d");
        context.drawImage(document.getElementById("game-canvas"), 0, 0, 160, 90);
        const data = context.getImageData(0, 0, 160, 90).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
        return sum / 14400;
      };
      const reduced = document.getElementById("settings-reduced-motion");
      reduced.checked = true;
      reduced.dispatchEvent(new Event("change"));
      const out = {};
      const compare = async name => {
        quality("low");
        const plain = await mean();
        out[name + "Off"] = KageGame.debug.renderStatus().postfx;
        quality("high");
        const lit = await mean();
        out[name + "On"] = KageGame.debug.renderStatus().postfx;
        out[name] = lit / plain;
      };
      for (const id of ["shigure-bamboo-grove", "castle-residence", "cyber-neon-market"]) {
        KageGame.debug.setSideArea(id);
        KageGame.debug.clearSide();
        await settle();
        await compare(id);
      }
      KageGame.debug.setMode("fps");
      KageGame.debug.clearFps();
      await settle();
      // Finir l'ouverture de scène, puis figer la partie : les deux mesures
      // doivent porter sur la même image.
      for (let i = 0; i < 240; i++) KageGame.debug.step(1 / 30);
      KageGame.pause();
      await compare("fps");
      // Perte du contexte : retour au rendu Canvas sans image noire.
      for (const gl of testGl) gl.getExtension("WEBGL_lose_context")?.loseContext();
      await wait(10);
      out.lost = KageGame.debug.renderStatus().postfx;
      out.fallback = await mean();
      return out;
    });
    for (const id of ["shigure-bamboo-grove", "castle-residence", "cyber-neon-market", "fps"]) {
      assert.equal(light[id + "Off"], false, id);
      assert.equal(light[id + "On"], true, id);
      // Le palier élevé ajoute aussi des nuages, qui assombrissent le ciel.
      assert.ok(light[id] > 0.65 && light[id] < 1.45, `${id} : luminosité ×${light[id].toFixed(2)}`);
    }
    assert.equal(light.lost, false, "Repli après perte de contexte");
    assert.ok(light.fallback > 5, "Image noire après la perte de contexte");
    assert.deepEqual(errors, []);
    console.log("Garde-robe et rendu avancé OK", JSON.stringify(light));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
