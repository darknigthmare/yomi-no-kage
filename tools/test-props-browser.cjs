"use strict";
// Mesurer les rectangles et les pixels réellement envoyés au Canvas, après
// recadrage des marges transparentes et application de la perspective.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    // Les extrémités de certaines enceintes se prolongent hors du trajet
    // jouable. Déplacer la caméra du test sans ajouter de commande au jeu.
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.probe = { get game() { return game; }, ctx, currentWorldProps, requestBitmap,
          bitmapAssets, currentSideEnvironmentIndex, drawModularWorldProp, drawBackProps, drawSideDepthScene,
          currentSidePortals, sideDoorArt, shortcutGateWidth, drawPlatform };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const result = await page.evaluate(async () => {
      await KageGame.start();
      KageGame.pause();
      const { game, ctx, currentWorldProps, requestBitmap, drawModularWorldProp } = window.probe;
      const check = (condition, msg) => { if (!condition) throw Error(msg); };
      const canvas = document.createElement("canvas");
      const sample = canvas.getContext("2d", { willReadFrequently: true });
      const heights = {
        "tonneau-provisions": [40, 46], "bound-rice-sheaf": [56, 68],
        "armure-vide": [63, 74], "brasero-fer": [46, 58], "puits-pierre": [50, 60],
      };
      const files = new Set();
      const contours = new Set();
      const packs = new Set();
      let correctedPixels = 0;
      function checkContours(image, label) {
        const source = image.kageScenerySource;
        if (!source || contours.has(source.src)) return;
        contours.add(source.src);
        const pack = source.src.split("/environments/")[1].split("/")[0];
        packs.add(pack);
        const green = ["contemporary-japan", "cyberpunk-japan"].includes(pack);
        const w = canvas.width = source.naturalWidth;
        const h = canvas.height = source.naturalHeight;
        check(image.width === w && image.height === h, label + " taille du détourage");
        sample.drawImage(source, 0, 0);
        const before = sample.getImageData(0, 0, w, h).data;
        const after = image.getContext("2d").getImageData(0, 0, w, h).data;
        const excess = (a, i) => green
          ? a[i + 1] - Math.max(a[i], a[i + 2])
          : Math.min(a[i], a[i + 2]) - a[i + 1];
        for (let i = 0; i < before.length; i += 4) {
          if (before[i + 3] !== after[i + 3]) throw Error(label + " silhouette modifiée");
          if (before[i + 3] < 128 || excess(before, i) < 28) continue;
          if (excess(before, i) - excess(after, i) >= 16) correctedPixels++;
        }
      }
      let joins = 0, wallsChecked = 0;
      let count = 0, near = 0, targets = 0, details = 0;
      let routePixels = 0, legacyHidden = 0;
      const current = { free: 0, longest: 0, longGaps: 0 };
      const legacy = { ...current };
      // Union des largeurs dessinées, portes comprises. Les raccourcis
      // modifient à la fois les entrées visibles et les accessoires masqués.
      function measure(stats, spans, start, end) {
        let right = start;
        spans.push([end, 0]);
        for (const [x, width] of spans.sort(([a], [b]) => a - b)) {
          const gap = Math.max(0, x - right);
          if (gap >= 128) stats.longGaps++;
          stats.longest = Math.max(stats.longest, gap);
          stats.free += gap;
          right = Math.max(right, x + width);
          if (right >= end) break;
        }
      }
      const doorSpans = () => window.probe.currentSidePortals()
        .filter(p => !p.hideWorldPortal && !p.rescue)
        .map((p, index, doors) => {
          const width = window.probe.shortcutGateWidth(p, doors) || window.probe.sideDoorArt(p).width;
          return [p.x - width / 2, width];
        });
      for (const id of KageLevels.campaignRuntime.linearRoute) {
        const area = KageLevels.areas[id];
        KageGame.debug.setSideArea(id);
        const props = currentWorldProps();
        check(props.length === area.props.length, id + " décor manquant");
        const doors = doorSpans();
        const rescues = window.probe.currentSidePortals().filter(p => !p.hideWorldPortal && p.rescue);
        const spans = [...doors];
        KageGame.debug.setCampaignCompatibility(true);
        const legacyDoors = doorSpans();
        const legacySpans = [...legacyDoors];
        const legacyIds = new Set(currentWorldProps().map(prop => prop.id));
        if (area.supply) check(legacyIds.has(area.supply.propId), id + " réserve masquée en compatibilité");
        KageGame.debug.setCampaignCompatibility(false);
        check(props.some(p => p.compositionRole === "roadside-detail"), id + " sans décor de proximité");
        const images = new Set(props.map(prop => prop.image));
        const tiles = window.probe.bitmapAssets.platformTiles[window.probe.currentSideEnvironmentIndex()];
        await Promise.all([...images, ...Object.values(tiles)].map(image => requestBitmap(image).decode()));
        const side = game.side;
        const walls = document.createElement("canvas");
        walls.width = area.width;
        walls.height = 300;
        const wallCtx = walls.getContext("2d");
        wallCtx.imageSmoothingEnabled = false;
        let panels = 0;
        for (const prop of props) {
          const label = id + "/" + prop.id;
          files.add(prop.file);
          count++;
          const x = prop.x + prop.width / 2;
          side.cameraX = Math.max(0, x - 320);
          side.player.x = x - side.player.w / 2;
          side.player.y = 300 - side.player.h;
          const original = ctx.drawImage;
          let rect, opacity, surface;
          ctx.drawImage = function(image, ...args) {
            if ((image.kageScenerySource || image) === prop.image) {
              rect = args;
              opacity = this.globalAlpha;
              surface = image;
            }
            return original.call(this, image, ...args);
          };
          drawModularWorldProp(prop);
          ctx.drawImage = original;
          check(rect?.length === 8, label + " image absente");
          checkContours(surface, label);
          const [sx, sy, sw, sh, dx, dy, w, h] = rect;
          // Les façades continues couvriraient à elles seules toute la rue.
          if (prop.depthBias > -35) {
            spans.push([dx, w]);
            if (legacyIds.has(prop.id)) legacySpans.push([dx, w]);
          }
          if (prop.compositionRole === "roadside-detail") {
            details++;
            check(prop.baselineY === 300 && prop.depthBias < 0
              && prop.colliderProfile.type === "visualOnly", label + " gêne le passage");
            // Tester l'encombrement réel du sprite après détourage. Les façades
            // sont en retrait et peuvent servir de fond aux petits accessoires.
            const overlaps = (x, width) => dx < x + width && dx + w > x;
            check(!props.some(q => q !== prop && q.depthBias > -35 && overlaps(q.x, q.width)), label + " superposé");
            check(!doors.some(([x, width]) => overlaps(x, width)), label + " devant une porte");
            check(!rescues.some(p => dy < p.floorY && overlaps(p.x - 47, 94)), label + " sur un seuil de secours");
            const hidden = legacyDoors.some(([x, width]) => overlaps(x, width));
            check(legacyIds.has(prop.id) === !hidden, label + " mal filtré en compatibilité");
            if (hidden) legacyHidden++;
            check(!Object.values(area.spawns).some(q => overlaps(q.x, side.player.w)), label + " sur Akio");
            check(!area.checkpoints.some(q => overlaps(q.x - 30, 60)), label + " sur un foyer");
            for (const q of area.enemies) {
              if (q.y + (q.h || 24) <= dy || !overlaps(q.x, q.w || 20)) continue;
              // Le fond d’une arène doit être peint avant toute la scène de combat.
              check(q.boss && prop.layer === "back" && window.probe.drawBackProps([prop]), label + " sur un ennemi");
            }
            check(!area.pickups.some(q => q.y + 12 > dy && overlaps(q.x - 12, 24)), label + " sur un objet");
          }
          check(dy + h === prop.bottomY && Math.abs(dx + w / 2 - x) <= 0.75, label + " ancrage");
          check(Math.abs(w - prop.width * prop.perspectiveScale) <= 0.5
            && Math.abs(h - w * sh / sw) <= 0.5, label + " déformation");
          const range = heights[prop.file];
          if (range) check(h >= range[0] && h <= range[1], label + " hauteur " + h);
          if (prop.baselineY > 300) {
            check(opacity <= 0.4, label + " masque le joueur");
            near++;
          }
          // Rejouer le même dessin à la résolution interne, sur fond transparent.
          canvas.width = w * 2;
          canvas.height = h * 2;
          sample.imageSmoothingEnabled = false;
          sample.drawImage(surface, sx, sy, sw, sh, 0, 0, w * 2, h * 2);
          const base = sample.getImageData(0, h * 2 - 3, w * 2, 3).data;
          check(base.some((v, i) => i % 4 === 3 && v >= 128), label + " flotte");
          if (prop.objectiveTargetId || prop.compositionRole === "roadside-detail") {
            const opaque = () => {
              const pixels = sample.getImageData(0, 0, canvas.width, canvas.height).data;
              let n = 0;
              for (let i = 3; i < pixels.length; i += 4) if (pixels[i] >= 128) n++;
              return n;
            };
            const total = opaque();
            sample.setTransform(2, 0, 0, 2, -dx * 2, -dy * 2);
            sample.globalCompositeOperation = "destination-out";
            if (!prop.objectiveTargetId) {
              // L’escalier dépasse le palier de collision. Retirer du masque
              // les pixels peints des marches, en plus des pieds de pilotis.
              const fill = ctx.fillRect;
              ctx.fillRect = (x, y, width, height) => {
                check(y + height <= dy || dx >= x + width || dx + w <= x, label + " sous un appui en " + x);
              };
              ctx.drawImage = (...args) => sample.drawImage(...args);
              for (const platform of area.platforms) window.probe.drawPlatform(platform);
              ctx.drawImage = original;
              ctx.fillRect = fill;
              check(opaque() === total, label + " masqué par une plateforme");
              continue;
            }
            // Effacer du masque chaque décor peint après la cible par le vrai
            // tri de la scène, dans la position défavorable (opacité pleine).
            let found = false;
            ctx.drawImage = function(image, ...args) {
              const source = image.kageScenerySource || image;
              if (!images.has(source)) return;
              if (source === prop.image && args[4] === dx) found = true;
              else if (found) sample.drawImage(image, ...args);
            };
            window.probe.drawSideDepthScene(side);
            ctx.drawImage = original;
            check(found && opaque() >= total * 0.99, label + " objectif masqué");
            targets++;
          }
          if (prop.depthBand === "back-architecture" && prop.depthBias <= -35) {
            wallCtx.drawImage(prop.image, ...rect);
            panels++;
          }
        }
        const start = Math.max(0, area.minX);
        const end = Math.min(area.width, area.maxX);
        routePixels += end - start;
        measure(current, spans, start, end);
        measure(legacy, legacySpans, start, end);
        if (!panels) continue;
        wallsChecked++;
        const band = wallCtx.getImageData(0, 268, area.width, 30).data;
        joins += panels - 1;
        // Même les bords biseautés et les chaînes de pluie doivent laisser
        // au moins un appui opaque sur chaque colonne du bas de la façade.
        for (let x = 0; x < area.width; x++) {
          let solid = false;
          for (let y = 0; y < 30 && !solid; y++) {
            solid = band[(y * area.width + x) * 4 + 3] >= 128;
          }
          check(solid, id + " façade ouverte en " + x);
        }
      }
      for (const file of Object.keys(KageLevels.roadsideSprites)) check(files.has(file), file + " inutilisé");
      const coverage = stats => Math.round((1 - stats.free / routePixels) * 10000) / 100;
      return { count, sources: files.size, near, targets, details, joins, wallsChecked,
        longGaps: current.longGaps, longest: current.longest, coveredPercent: coverage(current), legacyHidden,
        legacyLongGaps: legacy.longGaps, legacyLongest: legacy.longest, legacyCoveredPercent: coverage(legacy),
        contours: contours.size, packs: [...packs].sort(), correctedPixels };
    });
    assert.deepEqual(errors, []);
    assert.ok(result.count >= 830 && result.sources >= 120 && result.targets >= 25 && result.details >= 278);
    assert.equal(result.longGaps, 0, "Vide de 128 px ou plus sur la campagne");
    assert.equal(result.legacyLongGaps, 0, "Vide de 128 px ou plus avec les anciens accès");
    assert.ok(result.legacyHidden > 0, "Les anciens raccourcis ne sont pas testés");
    // 187 panneaux sur neuf façades. Les deux autres shōji sont autonomes.
    assert.ok(result.near >= 19 && result.wallsChecked >= 9);
    assert.ok(result.joins + result.wallsChecked >= 187);
    assert.deepEqual(result.packs, ["contemporary-japan", "cyberpunk-japan", "kai-forest", "tsuru-fields"]);
    assert.ok(result.correctedPixels > 0);
    console.log("OK — ancrages, échelles, premiers plans, objectifs et murs", result);
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
