(function defineKageLoadout(global) {
  "use strict";

  const arsenal = global.KageArsenal;
  const save = global.KageSave;
  const screen = document.getElementById("dojo-screen");

  if (!arsenal || !save || !screen) {
    global.KageLoadout = Object.freeze({
      open: () => false,
      close: () => false,
      render: () => false,
      getPending: () => null,
    });
    return;
  }

  const dom = {
    panel: screen.querySelector(".dojo-panel"),
    close: document.getElementById("dojo-close"),
    cancel: document.getElementById("dojo-cancel"),
    confirm: document.getElementById("dojo-confirm"),
    slots: document.getElementById("dojo-slots"),
    categories: document.getElementById("dojo-categories"),
    weapons: document.getElementById("dojo-weapons"),
    resultCount: document.getElementById("dojo-result-count"),
    status: document.getElementById("dojo-status"),
    preview: document.getElementById("dojo-preview"),
    previewFallback: document.getElementById("dojo-preview-fallback"),
    weaponName: document.getElementById("dojo-weapon-name"),
    weaponSubtitle: document.getElementById("dojo-weapon-subtitle"),
    weaponFamily: document.getElementById("dojo-weapon-family"),
    rarity: document.getElementById("dojo-rarity"),
    gameplay: document.getElementById("dojo-gameplay"),
    lore: document.getElementById("dojo-lore"),
    passiveName: document.getElementById("dojo-passive-name"),
    passiveDescription: document.getElementById("dojo-passive-description"),
    unlock: document.getElementById("dojo-unlock"),
    stats: document.getElementById("dojo-stats"),
    wardrobe: document.getElementById("dojo-wardrobe"),
    look: document.getElementById("dojo-look"),
    outfits: document.getElementById("dojo-outfits"),
    finishes: document.getElementById("dojo-finishes"),
    outfitName: document.getElementById("dojo-outfit-name"),
    finishName: document.getElementById("dojo-finish-name"),
    lookLore: document.getElementById("dojo-look-lore"),
    unlockedCount: document.getElementById("dojo-unlocked-count"),
    totalCount: document.getElementById("dojo-total-count"),
    hudWeapon: document.getElementById("hud-weapon"),
    hudWeaponIcon: document.getElementById("hud-weapon-icon"),
    hudWeaponName: document.getElementById("hud-weapon-name"),
    hudWeaponSlot: document.getElementById("hud-weapon-slot"),
  };

  let active = false;
  let previousBodyState = "briefing";
  let previousFocus = null;
  let sourceContext = "briefing";
  let requestedContextHint = null;
  let profile = save.load();
  let pendingLoadout = clone(profile.loadout);
  let selectedSlot = "primary";
  let selectedCategory = "all";
  let selectedWeaponId = pendingLoadout.primary;
  let rewards = new Map();
  let newlyUnlocked = new Set();

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function categoryById(id) {
    return arsenal.categories.find((entry) => entry.id === id) || arsenal.categories[0];
  }

  function slotById(id) {
    return arsenal.slots.find((entry) => entry.id === id) || arsenal.slots[0];
  }

  function selectedWeapon() {
    return arsenal.weaponById(selectedWeaponId)
      || arsenal.weaponById(pendingLoadout[selectedSlot])
      || arsenal.weaponById(arsenal.defaultLoadout[selectedSlot]);
  }

  function isUnlocked(weaponId) {
    return profile.unlocks.weapons.includes(String(weaponId || ""));
  }

  function collectRewards() {
    rewards = new Map(arsenal.dojoRewards(profile).map((reward) => [reward.id, reward]));
    newlyUnlocked = new Set();
    for (const { id, earned } of rewards.values()) {
      if (earned && !isUnlocked(id)) newlyUnlocked.add(id);
    }
    if (newlyUnlocked.size) {
      // Les droits gagnés restent acquis même si l’on annule la configuration.
      profile.unlocks.weapons.push(...newlyUnlocked);
      profile = save.save(profile);
    }
  }

  // Tenues et finitions : apparence seule, déduite de la campagne accomplie.
  const wardrobe = global.KageWardrobe;
  const looks = wardrobe && [
    { key: "outfit", list: wardrobe.outfits, find: wardrobe.outfit, box: dom.outfits, name: dom.outfitName },
    { key: "finish", list: wardrobe.finishes, find: wardrobe.finish, box: dom.finishes, name: dom.finishName },
  ];
  const sheetPath = "assets/modular/characters/player/akio/sheets/idle.png";
  let sheet = null;
  let lookFrame = 0;

  function swatch({ cloth, cord, metal, grip }) {
    const [a, b, c] = cloth ? [cloth[1], cord[1], metal[1]] : metal ? [grip[1], metal[1], metal[2]] : ["#24365f", "#a5281f", "#2a262a"];
    return `linear-gradient(135deg, ${a} 0 40%, ${b} 40% 62%, ${c} 62%)`;
  }

  function renderLook() {
    if (!looks || !dom.wardrobe) return;
    dom.wardrobe.hidden = false;
    for (const { key, list, find, box, name } of looks) {
      const chosen = find(pendingLoadout[key]);
      name.textContent = chosen.name;
      box.innerHTML = list.map((entry) => {
        const open = wardrobe.earned(profile, entry);
        const label = open ? entry.name : `${entry.name}, verrouillée, ${wardrobe.condition(entry)}`;
        return `<button type="button" data-look="${key}" data-look-id="${escapeHtml(entry.id)}" data-locked="${!open}"
          aria-pressed="${entry === chosen}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"
          style="--look:${swatch(entry)}">${open ? "" : "封"}</button>`;
      }).join("");
    }
    dom.lookLore.textContent = wardrobe.outfit(pendingLoadout.outfit).lore;
    animateLook();
  }

  function selectLook(key, id) {
    const look = looks?.find((entry) => entry.key === key);
    const entry = look?.list.find((item) => item.id === id);
    if (!entry) return false;
    const open = wardrobe.earned(profile, entry);
    if (open) {
      pendingLoadout[key] = id;
      renderLook();
      setStatus(`${entry.name} : apparence prête, sans effet sur le combat.`, "success");
    } else setStatus(`VERROUILLÉE — ${wardrobe.condition(entry)}`, "locked");
    dom.lookLore.textContent = open ? entry.lore : `${entry.name}. ${wardrobe.condition(entry)}`;
    look.box.querySelector(`[data-look-id="${id}"]`)?.focus({ preventScroll: true });
    return open;
  }

  // L'aperçu ne tourne que lorsque le dōjō est ouvert.
  function animateLook() {
    cancelAnimationFrame(lookFrame);
    if (!active || !dom.look) return;
    if (!sheet) {
      sheet = new Image();
      const source = global.KageAssets?.resolve(sheetPath) || sheetPath;
      if (/^https?:\/\//i.test(source)) sheet.crossOrigin = "anonymous";
      sheet.onload = animateLook;
      sheet.src = source;
    }
    if (!sheet.naturalWidth) return;
    const still = global.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    wardrobe.preview(dom.look.getContext("2d"), sheet, wardrobe.outfit(pendingLoadout.outfit), still ? 0.4 : performance.now() / 1000);
    if (!still) lookFrame = requestAnimationFrame(animateLook);
  }

  function unlockCondition(entry) {
    return rewards.get(entry.id)?.label || entry.unlock.label;
  }

  function previewUrl(entry) {
    const path = entry.sprites.preview;
    return global.KageAssets?.resolve(path) || path;
  }

  function setStatus(message, tone = "neutral") {
    if (!dom.status) return;
    dom.status.textContent = message || "";
    dom.status.dataset.tone = tone;
  }

  function compatibleWeapons() {
    return arsenal.weaponsForSlot(selectedSlot);
  }

  function visibleWeapons() {
    return compatibleWeapons().filter((entry) =>
      selectedCategory === "all" || entry.category === selectedCategory);
  }

  function renderSlots() {
    if (!dom.slots) return;
    dom.slots.innerHTML = arsenal.slots.map((slot) => {
      const entry = arsenal.weaponById(pendingLoadout[slot.id]);
      const selected = slot.id === selectedSlot;
      return `
        <button
          class="loadout-slot${selected ? " selected" : ""}"
          type="button"
          role="tab"
          data-loadout-slot="${escapeHtml(slot.id)}"
          aria-selected="${selected}"
        >
          <span>${escapeHtml(slot.shortLabel)}</span>
          <b>${escapeHtml(entry?.name || "EMPLACEMENT VIDE")}</b>
          <small>${escapeHtml(entry?.rarityLabel || "AUCUNE ARME")}</small>
        </button>
      `;
    }).join("");
  }

  function renderCategories() {
    if (!dom.categories) return;
    const available = compatibleWeapons();
    dom.categories.innerHTML = arsenal.categories.map((category) => {
      const count = category.id === "all"
        ? available.length
        : available.filter((entry) => entry.category === category.id).length;
      const selected = selectedCategory === category.id;
      return `
        <button
          type="button"
          data-loadout-category="${escapeHtml(category.id)}"
          aria-pressed="${selected}"
          ${count ? "" : "disabled"}
        >
          ${escapeHtml(category.label)} <span>${count}</span>
        </button>
      `;
    }).join("");
  }

  function renderWeapons() {
    if (!dom.weapons) return;
    const entries = visibleWeapons();
    if (dom.resultCount) {
      dom.resultCount.textContent = `${entries.length} ARME${entries.length > 1 ? "S" : ""} COMPATIBLE${entries.length > 1 ? "S" : ""}`;
    }
    dom.weapons.innerHTML = entries.map((entry) => {
      const unlocked = isUnlocked(entry.id);
      const reward = rewards.get(entry.id);
      const recent = newlyUnlocked.has(entry.id);
      let caption = categoryById(entry.category).label;
      let description = entry.name;
      if (!unlocked) {
        if (reward) caption = `ACTE ${reward.actOrder}`;
        description += `, verrouillée, ${unlockCondition(entry)}`;
      } else if (recent) {
        caption = "NOUVEAUTÉ";
        description += ", nouveauté";
      }
      const equipped = pendingLoadout[selectedSlot] === entry.id;
      const selected = selectedWeaponId === entry.id;
      return `
        <button
          class="dojo-weapon-card${equipped ? " equipped" : ""}${selected ? " selected" : ""}${unlocked ? "" : " locked"}"
          type="button"
          data-loadout-weapon="${escapeHtml(entry.id)}"
          aria-pressed="${equipped}"
          aria-label="${escapeHtml(description)}"
        >
          <span class="dojo-card-visual">
            <img src="${escapeHtml(previewUrl(entry))}" alt="" loading="lazy" />
            <i aria-hidden="true">${unlocked ? "" : "封"}</i>
          </span>
          <span class="dojo-card-copy">
            <small>${escapeHtml(entry.rarityLabel)}</small>
            <b>${escapeHtml(entry.name)}</b>
            <em>${escapeHtml(caption)}</em>
          </span>
        </button>
      `;
    }).join("");

    dom.weapons.querySelectorAll("img").forEach((image) => {
      image.addEventListener("error", () => {
        image.hidden = true;
        image.closest(".dojo-card-visual")?.classList.add("missing");
      }, { once: true });
    });
  }

  function statDelta(entry, comparison, stat) {
    if (!comparison || comparison.id === entry.id) return "";
    const delta = Number(entry.stats[stat.id]) - Number(comparison.stats[stat.id]);
    if (!delta) return "±0";
    const beneficial = stat.higherIsBetter ? delta > 0 : delta < 0;
    const sign = delta > 0 ? "+" : "";
    return `<span class="${beneficial ? "better" : "worse"}">${sign}${delta}</span>`;
  }

  function renderDetail() {
    const entry = selectedWeapon();
    if (!entry) return;
    const comparison = arsenal.weaponById(pendingLoadout[selectedSlot]);
    const unlocked = isUnlocked(entry.id);

    if (dom.preview) {
      dom.preview.hidden = false;
      dom.preview.src = previewUrl(entry);
      dom.preview.alt = entry.name;
      dom.preview.onerror = () => {
        dom.preview.hidden = true;
        if (dom.previewFallback) dom.previewFallback.hidden = false;
      };
      if (dom.previewFallback) dom.previewFallback.hidden = true;
    }
    if (dom.weaponName) dom.weaponName.textContent = entry.name;
    if (dom.weaponSubtitle) dom.weaponSubtitle.textContent = entry.subtitle;
    if (dom.weaponFamily) {
      dom.weaponFamily.textContent = `${categoryById(entry.category).label} · ${slotById(selectedSlot).shortLabel}`;
    }
    if (dom.rarity) {
      dom.rarity.textContent = entry.rarityLabel;
      dom.rarity.dataset.rarity = entry.rarity;
    }
    if (dom.gameplay) dom.gameplay.textContent = entry.gameplay;
    if (dom.lore) dom.lore.textContent = entry.lore;
    if (dom.passiveName) dom.passiveName.textContent = entry.passive.name;
    if (dom.passiveDescription) dom.passiveDescription.textContent = entry.passive.description;
    if (dom.unlock) {
      dom.unlock.textContent = unlocked ? "ARME DÉBLOQUÉE" : unlockCondition(entry);
      dom.unlock.dataset.unlocked = String(unlocked);
    }
    if (dom.stats) {
      dom.stats.innerHTML = arsenal.stats.map((stat) => `
        <div class="dojo-stat">
          <span>${escapeHtml(stat.label)}</span>
          <div><i style="width:${Math.max(2, Math.min(100, entry.stats[stat.id]))}%"></i></div>
          <b>${entry.stats[stat.id]}</b>
          <em>${statDelta(entry, comparison, stat)}</em>
        </div>
      `).join("");
    }
  }

  function renderCollectionStatus() {
    const unlocked = arsenal.weapons.filter((entry) => isUnlocked(entry.id)).length;
    if (dom.unlockedCount) dom.unlockedCount.textContent = String(unlocked);
    if (dom.totalCount) dom.totalCount.textContent = String(arsenal.weapons.length);
  }

  function render() {
    renderSlots();
    renderCategories();
    renderWeapons();
    renderDetail();
    renderLook();
    renderCollectionStatus();
    return true;
  }

  function normalizePending(currentLoadout) {
    const saved = save.getLoadout();
    const source = currentLoadout && typeof currentLoadout === "object"
      ? { ...saved, ...currentLoadout }
      : saved;
    const weaponSlots = arsenal.normalizeLoadout(source);
    return { ...source, ...weaponSlots };
  }

  function open(currentLoadout, options = {}) {
    if (active) return false;
    profile = save.load();
    collectRewards();
    pendingLoadout = normalizePending(currentLoadout);
    previousBodyState = document.body.dataset.state || "briefing";
    sourceContext = String(
      options.source
      || options.context
      || requestedContextHint
      || "engine",
    );
    selectedSlot = arsenal.slots.some((slot) => slot.id === options.slot)
      ? options.slot
      : "primary";
    selectedCategory = "all";
    selectedWeaponId = pendingLoadout[selectedSlot];
    previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    active = true;

    document.body.dataset.state = "loadout";
    document.body.classList.add("dojo-open");
    screen.classList.add("active");
    screen.setAttribute("aria-hidden", "false");
    if (newlyUnlocked.size) {
      const count = newlyUnlocked.size;
      setStatus(`${count} ${count === 1 ? "nouvelle arme débloquée" : "nouvelles armes débloquées"} au dōjō.`, "success");
    } else {
      setStatus("Choisissez un emplacement, puis une arme. La configuration n’est appliquée qu’après validation.");
    }
    render();
    requestAnimationFrame(() => {
      dom.slots?.querySelector(`[data-loadout-slot="${selectedSlot}"]`)?.focus({ preventScroll: true });
    });
    global.dispatchEvent(new CustomEvent("yomi:loadout-opened", {
      detail: {
        context: sourceContext,
        loadout: clone(pendingLoadout),
      },
    }));
    return true;
  }

  function close(options = {}) {
    if (!active) return false;
    const context = sourceContext;
    active = false;
    screen.classList.remove("active");
    screen.setAttribute("aria-hidden", "true");
    document.body.classList.remove("dojo-open");
    document.body.dataset.state = previousBodyState;
    if (options.restoreFocus !== false) {
      previousFocus?.focus?.({ preventScroll: true });
    }
    if (options.applied !== true) {
      global.dispatchEvent(new CustomEvent("yomi:loadout-closed", {
        detail: {
          context,
          applied: false,
        },
      }));
    }
    return true;
  }

  function validatePending() {
    for (const slot of arsenal.slots) {
      const weaponId = pendingLoadout[slot.id];
      if (!arsenal.isWeaponCompatibleWithSlot(weaponId, slot.id)) {
        return { valid: false, message: `${slot.label} : arme incompatible.` };
      }
      if (!isUnlocked(weaponId)) {
        return { valid: false, message: `${slot.label} : cette arme n’est pas débloquée.` };
      }
    }
    return { valid: true };
  }

  function applyPending() {
    const validation = validatePending();
    if (!validation.valid) {
      setStatus(validation.message, "error");
      return false;
    }

    // Une sauvegarde importée ne peut pas porter une apparence non gagnée.
    for (const { key, list, find } of looks || []) {
      if (!wardrobe.earned(profile, find(pendingLoadout[key]))) pendingLoadout[key] = list[0].id;
    }
    const appliedLoadout = save.setLoadout(pendingLoadout);
    const context = sourceContext;
    updateHud(appliedLoadout, appliedLoadout.primary, "primary");
    close({ restoreFocus: false, applied: true });
    global.dispatchEvent(new CustomEvent("yomi:loadout-applied", {
      detail: {
        loadout: clone(appliedLoadout),
        context,
      },
    }));
    return true;
  }

  function selectSlot(slotId) {
    if (!arsenal.slots.some((slot) => slot.id === slotId)) return false;
    selectedSlot = slotId;
    selectedCategory = "all";
    selectedWeaponId = pendingLoadout[selectedSlot];
    setStatus(`${slotById(selectedSlot).label} sélectionnée.`);
    render();
    return true;
  }

  function selectCategory(categoryId) {
    const available = compatibleWeapons();
    const hasEntries = categoryId === "all"
      || available.some((entry) => entry.category === categoryId);
    if (!hasEntries) return false;
    selectedCategory = categoryId;
    const entries = visibleWeapons();
    if (!entries.some((entry) => entry.id === selectedWeaponId)) {
      selectedWeaponId = entries[0]?.id || pendingLoadout[selectedSlot];
    }
    render();
    return true;
  }

  function selectWeapon(weaponId) {
    const entry = arsenal.weaponById(weaponId);
    if (!entry || !entry.slots.includes(selectedSlot)) return false;
    selectedWeaponId = entry.id;
    if (isUnlocked(entry.id)) {
      pendingLoadout[selectedSlot] = entry.id;
      setStatus(`${entry.name} préparée comme ${slotById(selectedSlot).shortLabel.toLowerCase()}.`, "success");
    } else {
      setStatus(`VERROUILLÉE — ${unlockCondition(entry)}`, "locked");
    }
    render();
    return true;
  }

  function updateHud(loadout = save.getLoadout(), activeWeaponId = null, activeSlot = "primary") {
    const normalized = arsenal.normalizeLoadout(loadout);
    const weaponId = arsenal.weaponById(activeWeaponId)
      ? activeWeaponId
      : normalized[activeSlot] || normalized.primary;
    const entry = arsenal.weaponById(weaponId);
    const slot = slotById(activeSlot);
    if (!entry) return false;

    if (dom.hudWeaponName) dom.hudWeaponName.textContent = entry.name.toUpperCase();
    if (dom.hudWeaponSlot) dom.hudWeaponSlot.textContent = slot.shortLabel;
    if (dom.hudWeapon) dom.hudWeapon.dataset.weapon = entry.id;
    if (dom.hudWeaponIcon) {
      dom.hudWeaponIcon.hidden = false;
      dom.hudWeaponIcon.src = previewUrl(entry);
      dom.hudWeaponIcon.alt = "";
      dom.hudWeaponIcon.onerror = () => { dom.hudWeaponIcon.hidden = true; };
    }
    return true;
  }

  dom.slots?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-loadout-slot]");
    if (button) selectSlot(button.dataset.loadoutSlot);
  });
  dom.categories?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-loadout-category]");
    if (button && !button.disabled) selectCategory(button.dataset.loadoutCategory);
  });
  dom.weapons?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-loadout-weapon]");
    if (button) selectWeapon(button.dataset.loadoutWeapon);
  });
  dom.wardrobe?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-look]");
    if (button) selectLook(button.dataset.look, button.dataset.lookId);
  });
  dom.close?.addEventListener("click", () => close());
  dom.cancel?.addEventListener("click", () => close());
  dom.confirm?.addEventListener("click", applyPending);

  document.querySelectorAll("[data-loadout-open]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const context = button.dataset.loadoutOpen || "manual";
      if (typeof global.KageGame?.openLoadout === "function") {
        requestedContextHint = context;
        try {
          global.KageGame.openLoadout(context);
        } finally {
          requestedContextHint = null;
        }
      } else {
        open(null, { source: context });
      }
    });
  });

  global.addEventListener("keydown", (event) => {
    if (!active) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    }
  }, { capture: true });

  global.addEventListener("yomi:loadout-request", (event) => {
    open(event.detail?.loadout, {
      source: event.detail?.context || "engine",
      slot: event.detail?.slot,
    });
  });
  global.addEventListener("yomi:weapon-changed", (event) => {
    updateHud(
      event.detail?.loadout || save.getLoadout(),
      event.detail?.weaponId,
      event.detail?.slot || "primary",
    );
  });
  global.addEventListener("yomi:save-updated", () => {
    if (!active) return;
    profile = save.load();
    render();
  });

  updateHud();

  global.KageLoadout = Object.freeze({
    open,
    close,
    render,
    apply: applyPending,
    selectSlot,
    selectCategory,
    selectWeapon,
    selectLook,
    updateHud,
    isOpen: () => active,
    getPending: () => clone(pendingLoadout),
    getCurrentLoadout: () => clone(save.getLoadout()),
  });
})(window);
