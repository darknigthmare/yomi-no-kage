(function createAssetGallery() {
  "use strict";

  const grid = document.getElementById("asset-grid");
  const filters = document.getElementById("filters");
  const resultCount = document.getElementById("result-count");
  const emptyState = document.getElementById("empty-state");
  const stats = document.getElementById("collection-stats");
  const dialog = document.getElementById("asset-dialog");
  let catalog = [];
  let catalogCounts = {};
  let activeType = "all";
  const assetUrl = (path) => window.KageAssets?.resolve?.(path) || path;

  const directionLabels = {
    fps: "Vue subjective",
    side: "2D", front: "Face", "front-left": "Avant G", left: "Gauche",
    "back-left": "Dos G", back: "Dos", "back-right": "Dos D", right: "Droite", "front-right": "Avant D",
  };
  const views = ["front", "front-left", "back-left", "back", "back-right", "front-right"];
  const drawn = asset => views.filter(id => asset?.fpsDirections?.[id]?.authoredDirection === true).length;
  const hasOriginalViews = asset => drawn(asset) === views.length;
  const labels = {
    original: "6 VUES DESSINÉES",
    all: "TOUT",
    character: "PERSONNAGES",
    weapon: "ARMES",
    enemy: "ENNEMIS",
    player: "JOUEUR",
    legacy: "ENNEMIS ORIGINAUX",
    regular: "ENNEMIS",
    special: "SPÉCIAUX",
    miniboss: "SOUS-BOSS",
    boss: "BOSS",
    giant: "BOSS MASSIFS",
    environment: "DÉCORS",
    "environment-layer": "FONDS PARALLAXE",
    platform: "PLATEFORMES",
    prop: "ACCESSOIRES",
  };

  const animationLabels = {
    idle: "REPOS",
    move: "DÉPLACEMENT",
    attack: "ATTAQUE",
    combo2: "COMBO II",
    combo3: "COMBO III",
    stagger: "GARDE BRISÉE",
    interact: "INTERACTION",
    stow: "RANGEMENT",
    draw: "DÉGAINAGE",
    hurt: "DÉGÂTS",
    death: "MORT",
    guard: "GARDE",
    parry: "PARADE",
    counter: "RIPOSTE",
    dodge: "ESQUIVE",
    heavy: "FRAPPE LOURDE",
    jump: "SAUT",
    sprint: "SPRINT",
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function typeLabel(type) {
    return labels[type] || type.toUpperCase();
  }

  function previewFile(asset) {
    return asset.animations?.idle || asset.file;
  }

  let frameRequest = 0;
  function showSheetFrame(imageElement, sheetPath, frameIndex, alt) {
    const request = ++frameRequest;
    const sheet = new Image();
    const source = assetUrl(sheetPath);
    if (/^https?:\/\//i.test(source)) sheet.crossOrigin = "anonymous";
    sheet.onload = () => {
      if (request !== frameRequest) return;
      const sourceX = Math.round(frameIndex * sheet.naturalWidth / 6);
      const sourceRight = Math.round((frameIndex + 1) * sheet.naturalWidth / 6);
      const canvas = document.createElement("canvas");
      canvas.width = sourceRight - sourceX;
      canvas.height = sheet.naturalHeight;
      const context = canvas.getContext("2d");
      context.imageSmoothingEnabled = false;
      context.drawImage(
        sheet,
        sourceX,
        0,
        canvas.width,
        sheet.naturalHeight,
        0,
        0,
        canvas.width,
        sheet.naturalHeight,
      );
      imageElement.src = canvas.toDataURL("image/png");
      imageElement.alt = alt;
    };
    sheet.onerror = () => {
      if (request !== frameRequest) return;
      imageElement.src = source;
      imageElement.alt = alt;
    };
    sheet.src = source;
  }

  function renderFilters() {
    const types = ["all", "original", ...new Set(catalog.map((asset) => asset.type))];
    filters.innerHTML = types.map((type) => `
      <button class="filter" type="button" data-filter="${escapeHtml(type)}"
        aria-pressed="${type === activeType}">${escapeHtml(typeLabel(type))}</button>
    `).join("");
    filters.querySelectorAll("[data-filter]").forEach((button) => {
      button.addEventListener("click", () => {
        activeType = button.dataset.filter;
        renderFilters();
        renderGrid();
      });
    });
  }

  function renderStats() {
    const characters = catalogCounts.characters ?? catalog.filter((asset) =>
      ["player", "legacy", "regular", "special", "miniboss", "boss", "giant"].includes(asset.type)).length;
    const actions = catalog.flatMap(asset => Object.values(asset.actions?.side || {}));
    const sheets = (catalogCounts.animationSheets ?? characters * 5) + actions.length;
    const frames = (catalogCounts.framePngs ?? characters * 30)
      + actions.reduce((sum, action) => sum + action.frames.length, 0);
    const weapons = catalogCounts.weapons ?? catalog.filter((asset) => asset.type === "weapon").length;
    const decor = catalogCounts.environmentSprites ?? catalog.filter((asset) =>
      ["environment-layer", "platform", "prop"].includes(asset.type)).length;
    stats.innerHTML = `
      <span><b>${characters}</b><small>PERSONNAGES</small></span>
      <span><b>${sheets}</b><small>PLANCHES 2D</small></span>
      <span><b>${frames}</b><small>POSES 2D</small></span>
      <span><b>${weapons}</b><small>ARMES</small></span>
      <span><b>${catalog.filter(hasOriginalViews).length}/${catalogCounts.enemies}</b><small>ENNEMIS À 6 VUES DESSINÉES</small></span>
      <span><b>${decor}</b><small>SPRITES DÉCOR</small></span>
    `;
  }

  function renderCampaignAudit() {
    const levels = window.KageLevels;
    const audit = document.getElementById("campaign-audit");
    if (!levels?.campaignFpsMissions?.length || !audit) return;
    const byId = new Map(catalog.map(asset => [asset.id, asset]));
    const missions = levels.campaignFpsMissions;
    const count = ids => {
      const unique = [...new Set(ids)];
      const done = unique.reduce((n, id) => n + drawn(byId.get(id)), 0);
      const total = unique.length * views.length;
      const percent = (total ? done * 100 / total : 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
      return { done, total, ratio: `${done}/${total} (${percent} %)` };
    };
    const annexes = levels.annexFpsMissions || [];
    const distribution = m => m.bossRosterId ? [...m.rosterIds, m.bossRosterId] : m.rosterIds;
    const campaign = count(missions.flatMap(distribution));
    const additional = count(annexes.flatMap(distribution));
    const rescues = levels.rescueFpsMissions || [];
    const bonus = count(rescues.flatMap(distribution));
    const encounters = count([...missions, ...annexes, ...rescues].flatMap(distribution));
    const duelists = levels.duelists || [];
    const duelCoverage = count(duelists.map(d => d.id));
    const procession = levels.bossRush || [];
    const processionCoverage = count(procession.map(boss => boss.id));
    const oaths = levels.oaths || [];
    const oathCoverage = count(oaths.map(boss => boss.id));
    const alliances = levels.alliances || [];
    const pairCoverage = count(alliances.flatMap(a => a.fighters.map(f => f.id)));
    const hunts = levels.hunts || [];
    const huntCoverage = count(hunts.map(h => h.id));
    const bestiary = count(catalog.filter(c => c.fpsDirections).map(c => c.id));
    audit.querySelector("summary").textContent =
      `Vues FPS dessinées · Campagne ${campaign.ratio} · Bestiaire ${bestiary.ratio}`;
    const container = document.getElementById("coverage-acts");
    function group(label, ids, info) {
      const { done, total, ratio } = count(ids);
      const characters = [...new Set(ids)].map(id => {
        const asset = byId.get(id);
        if (!asset) return `<span>${escapeHtml(id)} indisponible</span>`;
        return `<button type="button" data-character="${escapeHtml(id)}">
          ${escapeHtml(asset.name)} · ${drawn(asset)}/${views.length}</button>`;
      }).join("");
      return `<details><summary><span>${escapeHtml(label)}</span>
        <progress max="${total}" value="${done}" aria-label="Vues FPS dessinées"></progress>
        <b>${ratio}</b></summary>
        <p>${info} · ${done === total ? "Toutes les vues sont dessinées" : (total - done) + " vues à dessiner"}</p>
        <div>${characters}</div></details>`;
    }
    const acts = Object.values(levels.campaignActs).sort((a, b) => a.order - b.order)
      .map(act => {
        const ids = missions.filter(m => m.actId === act.id).flatMap(distribution);
        const areas = act.areaIds.map(id => levels.areas[id]);
        const objectives = areas.reduce((n, a) => n + a.objectives.length, 0);
        const fragments = areas.flatMap(a => a.pickups).filter(p => p.kind === "fragment").length;
        return group(act.label, ids, `${areas.length} zones · ${objectives} objectifs · ${fragments} fragments`);
      }).join("");
    const extra = list => list.map(m => group(m.label, distribution(m),
      `${m.enemies.length + Number(Boolean(m.boss))} apparitions`)).join("");
    const courts = (levels.duelArenas || []).map(({ label }, arena) => {
      const ids = duelists.filter(d => d.arena === arena).map(d => d.id);
      return group(label, ids, `${ids.length} duels`);
    }).join("");
    const stages = procession.map(({ id, court }, i) =>
      group(court.label, [id], `Étape ${i + 1} sur ${procession.length}`)).join("");
    container.innerHTML = `<p id="mission-coverage">Toutes les missions · ${encounters.ratio}</p>
      ${acts}<h3>Intérieurs annexes · ${additional.ratio}</h3>${extra(annexes)}
      <h3>Sauvetages · ${bonus.ratio}</h3>${extra(rescues)}
      <h3>Défi des treize · ${duelCoverage.ratio}</h3>${courts}
      <h3>La procession des six · ${processionCoverage.ratio}</h3>${stages}
      <h3>Serments de minuit · ${oathCoverage.ratio}</h3>
      ${oaths.map(({ id, court, goal }) => group(court.label, [id], escapeHtml(goal))).join("")}
      <h3>Les cinq alliances · ${pairCoverage.ratio}</h3>
      ${alliances.map(({ fighters, court }) => group(court.label, fighters.map(f => f.id), "Deux boss simultanés")).join("")}
      <h3>Chasse aux géants · ${huntCoverage.ratio}</h3>
      ${hunts.map(({ id, court }) => group(court.label, [id], escapeHtml(byId.get(id)?.name || id))).join("")}`;
    container.onclick = event => {
      const id = event.target.closest("[data-character]")?.dataset.character;
      if (id) openAsset(id, "front");
    };
    audit.hidden = false;
  }

  function renderGrid() {
    const visible = activeType === "original" ? catalog.filter(hasOriginalViews)
      : activeType === "all" ? catalog : catalog.filter((asset) => asset.type === activeType);
    resultCount.textContent = `${visible.length} ASSET${visible.length > 1 ? "S" : ""}`;
    emptyState.hidden = visible.length !== 0;
    grid.innerHTML = visible.map((asset, index) => `
      <article class="asset-card" data-id="${escapeHtml(asset.id)}" data-type="${escapeHtml(asset.type)}"
        tabindex="0" role="button" aria-label="Voir ${escapeHtml(asset.name)}">
        <div class="asset-visual">
          <span class="asset-index">${String(index + 1).padStart(2, "0")}</span>
          <img src="${escapeHtml(assetUrl(previewFile(asset)))}" alt="${escapeHtml(asset.name)}" loading="lazy" crossorigin="anonymous" />
        </div>
        <div class="asset-copy">
          <p class="eyebrow">${escapeHtml(typeLabel(asset.type))}</p>
          <h2>${escapeHtml(asset.name)}</h2>
          <p class="subtitle">${escapeHtml(asset.subtitle || "")}</p>
          <p>${escapeHtml(asset.lore || "")}</p>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll(".asset-card").forEach((card) => {
      card.addEventListener("click", () => openAsset(card.dataset.id));
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openAsset(card.dataset.id);
        }
      });
    });
  }

  function openAsset(id, initialDirection = "side") {
    const asset = catalog.find((entry) => entry.id === id);
    if (!asset) return;
    frameRequest++;
    const dialogImage = document.getElementById("dialog-image");
    const animationPicker = document.getElementById("dialog-animations");
    const framePicker = document.getElementById("dialog-frames");
    const preview = document.getElementById("dialog-preview");
    const playback = document.getElementById("playback");
    const play = playback.querySelector("button");
    const slow = playback.querySelector("input");
    let timer;
    function stopPlayback() {
      clearTimeout(timer);
      preview.hidden = true;
      play.textContent = "Lire les six poses";
      play.disabled = false;
    }
    dialog.onclose = () => {
      frameRequest++;
      stopPlayback();
    };
    dialogImage.crossOrigin = "anonymous";
    dialogImage.style.transform = "";
    dialogImage.src = assetUrl(previewFile(asset));
    dialogImage.alt = asset.name;
    document.getElementById("dialog-type").textContent = typeLabel(asset.type);
    document.getElementById("dialog-title").textContent = asset.name;
    document.getElementById("dialog-subtitle").textContent = asset.subtitle || "";
    document.getElementById("dialog-lore").textContent = asset.lore || "";
    document.getElementById("dialog-gameplay").textContent = asset.gameplay || "Référence visuelle";
    const weaponLabel = document.getElementById("dialog-weapon-label");
    const weaponValue = document.getElementById("dialog-weapon");
    if (asset.type === "weapon") {
      weaponLabel.textContent = "POINT DE PRISE";
      weaponValue.textContent = Array.isArray(asset.anchor)
        ? `${asset.anchor[0].toFixed(2)} × ${asset.anchor[1].toFixed(2)} · ${asset.family || "arsenal modulaire"}`
        : "Ancrage indépendant";
    } else if (asset.animations) {
      weaponLabel.textContent = "ARME SÉPARÉE";
      weaponValue.textContent = asset.weaponId || "Aucune arme fusionnée au corps";
    } else {
      weaponLabel.textContent = "MODULARITÉ";
      weaponValue.textContent = "Sprite autonome et repositionnable";
    }
    document.getElementById("dialog-generation").textContent = asset.generationTool || "OpenAI ImageGen built-in";
    const directions = document.getElementById("dialog-directions");
    const comparison = document.getElementById("dialog-comparison");
    let compare = false;
    comparison.hidden = true;
    comparison.replaceChildren();
    dialogImage.hidden = false;
    const sourceLabel = document.getElementById("direction-source");
    const fileLabel = document.getElementById("dialog-file");
    fileLabel.textContent = previewFile(asset);
    let direction = asset.fpsDirections?.[initialDirection] ? initialDirection : "side";
    let animation = Object.keys(asset.animations || {})[0];
    let frame = asset.actions ? 0 : null;
    const choices = asset.actions ? ["side", "fps"]
      : ["side", ...Object.keys(directionLabels).filter(id => asset.fpsDirections?.[id])];
    directions.hidden = choices.length === 1;
    sourceLabel.hidden = directions.hidden;
    directions.innerHTML = directions.hidden ? "" : choices.map(id =>
      `<button type="button" data-view="${id}">${directionLabels[id]}</button>`).join("")
      + (choices.length === 9 ? '<button type="button" data-compare aria-controls="dialog-comparison">Comparer les 8 vues</button>' : "");
    animationPicker.hidden = !animation;
    framePicker.hidden = !animation;
    playback.hidden = !animation;
    const names = [...Object.keys(asset.animations || {}), ...Object.keys(asset.actions?.side || {})];
    animationPicker.innerHTML = names.map(name =>
      `<button type="button" data-animation="${escapeHtml(name)}">${escapeHtml(animationLabels[name] || name)}</button>`).join("");

    const bankForView = id => asset.fpsDirections?.[window.KageLevels.fpsArtDirection(asset.id, id)];
    const mirror = id => window.KageLevels.enemyProfileMirror(asset.id, id, animation) ? "scaleX(-1)" : "";
    function renderComparison() {
      const pose = frame ?? 0;
      const cards = choices.slice(1).map(id => {
        const bank = bankForView(id);
        const lateral = id === "left" || id === "right";
        const scale = lateral ? asset.fpsWeaponRig?.lateralRenderScales?.[animation]?.[pose] ?? 1 : 1;
        const label = lateral ? "Profil" : bank.authoredDirection ? "Dessin" : "Projection";
        const card = document.createElement("button");
        card.type = "button";
        card.dataset.angle = id;
        card.innerHTML = `<i aria-hidden="true"></i><b>${directionLabels[id]}</b><small>${label}</small>`;
        const sprite = card.firstElementChild;
        sprite.style.backgroundImage = `url("${assetUrl(bank.animations[animation])}")`;
        sprite.style.backgroundPosition = `${pose * 20}% center`;
        sprite.style.transform = `scale(${scale}) ${mirror(id)}`;
        return card;
      });
      comparison.replaceChildren(...cards);
      sourceLabel.textContent = `${animationLabels[animation]} · Pose ${pose + 1} · ${drawn(asset)}/6 vues dessinées`;
      fileLabel.textContent = "Choisissez un angle pour afficher sa planche.";
    }

    function renderSheet() {
      stopPlayback();
      playback.hidden = compare;
      const bank = bankForView(direction);
      const base = direction === "fps" ? asset.fpsAnimations : bank?.animations || asset.animations;
      const actions = asset.actions?.[direction];
      if (!base[animation] && !actions?.[animation]) animation = "idle";
      const sheet = actions?.[animation]?.sheet || base[animation];
      // Garder la planche source dans son ordre de lecture. Les poses
      // isolées et la lecture animée ont la même orientation qu'en jeu.
      preview.style.transform = mirror(direction);
      dialogImage.style.transform = frame === null ? "" : mirror(direction);
      const description = `${asset.name} — ${directionLabels[direction]} · ${animationLabels[animation] || animation}`;
      play.onclick = () => {
        if (!preview.hidden) return renderSheet();
        const request = ++frameRequest;
        const strip = new Image();
        play.disabled = true;
        strip.onerror = () => {
          if (request === frameRequest) renderSheet();
        };
        strip.onload = () => {
          if (request !== frameRequest || !dialog.open) return;
          play.disabled = false;
          play.textContent = "Pause";
          dialogImage.hidden = true;
          preview.hidden = false;
          preview.setAttribute("aria-label", description);
          preview.width = strip.naturalWidth / 6;
          preview.height = strip.naturalHeight;
          const ctx = preview.getContext("2d");
          function drawPose(index) {
            frame = index;
            const { width, height } = preview;
            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(strip, index * width, 0, width, height, 0, 0, width, height);
            for (const button of framePicker.children) {
              button.setAttribute("aria-pressed", String(Number(button.dataset.frameIndex) === index));
            }
            timer = setTimeout(() => drawPose((index + 1) % 6), slow.checked ? 300 : 100);
          }
          drawPose(frame ?? 0);
        };
        strip.src = assetUrl(sheet);
      };
      sourceLabel.textContent = actions ? `${directionLabels[direction]} · ${Object.keys(base).length + Object.keys(actions).length} animations · Arme séparée`
        : direction === "side" ? "Planche de profil 2D"
        : ["left", "right"].includes(direction) ? "Profil latéral FPS"
        : bank.authoredDirection ? "Vue FPS dessinée" : "Projection FPS du profil";
      fileLabel.textContent = sheet;
      for (const button of directions.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", String(compare ? button.hasAttribute("data-compare") : button.dataset.view === direction));
      }
      for (const button of animationPicker.querySelectorAll("button")) {
        button.hidden = !base[button.dataset.animation] && !actions?.[button.dataset.animation];
        button.setAttribute("aria-pressed", String(button.dataset.animation === animation));
      }
      framePicker.style.setProperty("--pose-ratio", actions ? direction === "fps" ? "3/2" : "6/5" : "3/4");
      framePicker.innerHTML = Array.from({ length: 6 }, (_, i) => `
        <button type="button" data-frame-index="${i}" aria-label="Pose ${i + 1}" aria-pressed="${frame === i}">
          <i class="frame-slice" aria-hidden="true" style="background-position:${i * 20}% center"></i>
          <span>${String(i + 1).padStart(2, "0")}</span>
        </button>
      `).join("");
      for (const icon of framePicker.querySelectorAll("i")) {
        icon.style.transform = mirror(direction);
        icon.style.backgroundImage = `url("${assetUrl(sheet)}")`;
      }
      dialogImage.hidden = compare;
      comparison.hidden = !compare;
      if (compare) {
        frameRequest++;
        renderComparison();
      } else if (frame === null) {
        frameRequest++;
        dialogImage.src = assetUrl(sheet);
        dialogImage.alt = description;
      } else {
        showSheetFrame(dialogImage, sheet, frame, description + " · Pose " + (frame + 1));
      }
    }

    comparison.onclick = (event) => {
      const angle = event.target.closest("[data-angle]")?.dataset.angle;
      if (!angle) return;
      compare = false;
      direction = angle;
      renderSheet();
      directions.querySelector(`[data-view="${angle}"]`).focus({ preventScroll: true });
    };
    directions.onclick = (event) => {
      const button = event.target.closest("[data-view], [data-compare]");
      if (!button) return;
      compare = button.hasAttribute("data-compare") && !compare;
      if (button.dataset.view) direction = button.dataset.view;
      if (compare) {
        if (direction === "side") direction = "front";
        frame ??= 0;
      }
      renderSheet();
    };
    animationPicker.onclick = (event) => {
      const button = event.target.closest("[data-animation]");
      if (!button) return;
      animation = button.dataset.animation;
      renderSheet();
    };
    framePicker.onclick = (event) => {
      const button = event.target.closest("[data-frame-index]");
      if (!button) return;
      const index = Number(button.dataset.frameIndex);
      frame = !compare && frame === index ? null : index;
      renderSheet();
      framePicker.children[index].focus({ preventScroll: true });
    };
    if (animation) renderSheet();
    dialog.querySelector(".dialog-copy").scrollTop = 0;
    dialog.showModal();
  }

  document.getElementById("dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  fetch(assetUrl("assets/modular/catalog.json?v=decors-v6"))
    .then((response) => {
      if (!response.ok) throw new Error(`Catalogue indisponible (${response.status})`);
      return response.json();
    })
    .then((data) => {
      catalog = Array.isArray(data.assets) ? data.assets : [];
      catalogCounts = data.counts || {};
      renderStats();
      renderCampaignAudit();
      renderFilters();
      renderGrid();
    })
    .catch((error) => {
      grid.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
    });
})();
