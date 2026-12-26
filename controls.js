/* Le moteur reçoit toujours les mêmes commandes logiques. Les préférences de
 * l'appareil restent indépendantes de la chronique et de ses sauvegardes. */
(() => {
  "use strict";

  const storageKey = "yomi.controls.v1";
  const actions = [
    ["a", "Vers la gauche"], ["d", "Vers la droite"],
    ["w", "Avancer en FPS"], ["s", "Reculer en FPS"],
    [" ", "Sauter / s’agripper", 0], ["shift", "Courir", 10],
    ["j", "Combo léger / riposte", 2], ["l", "Attaque lourde / charge / finition", 3],
    ["u", "Maintenir la garde", 6], ["h", "Esquiver", 1],
    ["k", "Projectile", 7], ["3", "Projectile alternatif"],
    ["1", "Arme principale", 14], ["2", "Arme secondaire", 15],
    ["q", "Permuter les armes", 4], ["e", "Interagir", 5],
    ["v", "Franchir un seuil", 12], ["i", "Dōjō", 11],
    ["c", "Refuge", 8], ["m", "Son", 13], ["p", "Pause", 9],
  ];
  // Ordre « standard » de la Gamepad API. Les quatre premiers boutons
  // sont respectivement en bas, à droite, à gauche et en haut.
  const buttons = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "SEL", "START", "L3", "R3", "↑", "↓", "←", "→"];
  const touchLabels = {
    a: "GAUCHE", d: "DROITE", w: "AVANT", s: "ARRIÈRE", " ": "SAUT", shift: "COURSE",
    j: "COUP", l: "LOURD", u: "GARDE", h: "ESQ.", k: "TIR", q: "ARME",
    e: "E", v: "VUE", p: "Ⅱ", i: "REFUGE",
  };
  const keys = [..."abcdefghijklmnopqrstuvwxyz0123456789&é\"'(-è_çà,;:!", " ", "shift"];
  const keyLabel = (key) => ({ " ": "ESPACE", shift: "MAJ" })[key] || key.toUpperCase();
  const defaults = {
    keyboard: Object.fromEntries(actions.map(([id]) => [id, id])),
    pad: Object.fromEntries(actions.filter(([, , index]) => index !== undefined)
      .map(([id, , index]) => [id, index])),
  };

  function readBindings() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved) {
        for (const device of ["keyboard", "pad"]) {
          const ids = Object.keys(defaults[device]);
          const allowed = device === "keyboard" ? keys : buttons.map((_, index) => index);
          if (Object.keys(saved[device]).length !== ids.length
              || new Set(ids.map((id) => saved[device][id])).size !== ids.length
              || !ids.every((id) => allowed.includes(saved[device][id]))) return defaults;
        }
        return saved;
      }
    } catch (_) { /* Stockage indisponible ou préférences invalides. */ }
    return defaults;
  }

  let bindings = readBindings();
  let device = "keyboard";
  const padActions = Object.keys(defaults.pad);
  const selects = [];
  const feedback = document.getElementById("settings-status");
  const glyphs = [...document.querySelectorAll(".controls-card kbd, #mode-toggle kbd, #campaign-screen kbd")]
    .map((element) => {
      const text = element.textContent.trim();
      const id = ({ ESPACE: " ", ÉCHAP: "p" })[text] || text.toLowerCase();
      return { element, id };
    });

  function glyph(id) {
    if (device === "touch" && touchLabels[id]) return touchLabels[id];
    if (device === "pad") {
      if (["a", "d", "w", "s"].includes(id)) return "L" + ({ a: "←", d: "→", w: "↑", s: "↓" })[id];
      return buttons[bindings.pad[id]];
    }
    if (id === "clic") return "CLIC";
    return keyLabel(bindings.keyboard[id]);
  }

  function refreshLabels() {
    document.body.dataset.controls = device;
    for (const { element, id } of glyphs) {
      if (id !== "clic" && !Object.hasOwn(defaults.keyboard, id)) continue;
      if (id === "1" || id === "2" || id === "c") element.hidden = device === "touch";
      if (id === "clic" || id === "3") {
        element.hidden = device !== "keyboard";
        element.previousSibling.textContent = element.hidden ? "" : " / ";
        if (element.hidden) continue;
      }
      element.textContent = device === "pad" && id === "c" ? "B" : glyph(id);
    }
    document.querySelector("#prologue-pause kbd").textContent = device === "pad" ? "START" : "P";
    document.querySelector("#prologue-skip kbd").textContent = device === "pad" ? "B" : "ÉCHAP";
    document.querySelector("#dojo-confirm kbd").hidden = device !== "pad";
    if (window.KageCinematic) {
      const help = document.getElementById("prologue-help");
      const manual = !window.KageCinematic.getState().autoAdvance;
      help.textContent = device === "pad"
        ? "A · CONTINUER   B · PASSER   START · PAUSE"
        : (manual ? "DÉFILEMENT MANUEL · ESPACE OU ENTRÉE POUR CONTINUER" : "CLIC · ESPACE · ENTRÉE POUR CONTINUER");
    }
  }

  function useDevice(next) {
    if (next === device) return;
    device = next;
    refreshLabels();
  }

  function touchPreferences() {
    for (const id of ["largeTouch", "leftHanded"]) {
      const enabled = bindings[id] === true;
      document.getElementById(id).checked = enabled;
      document.body.classList.toggle(id, enabled);
    }
  }

  function applyBindings(next, message) {
    bindings = next;
    touchPreferences();
    for (const { element, type, id } of selects) element.value = bindings[type][id];
    refreshLabels();
    try {
      localStorage.setItem(storageKey, JSON.stringify(bindings));
    } catch (_) {
      message += " Modification valable pour cette session uniquement.";
    }
    feedback.textContent = message;
  }

  function mappingSelect(type, id, label) {
    const keyboard = type === "keyboard";
    const element = document.createElement("select");
    element.id = "binding-" + type + "-" + (id === " " ? "space" : id);
    element.setAttribute("aria-label", label + (keyboard ? " au clavier" : " à la manette"));
    (keyboard ? keys : buttons).forEach((value, index) => {
      element.add(new Option(keyboard ? keyLabel(value) : value, keyboard ? value : index));
    });
    element.value = bindings[type][id];
    element.addEventListener("change", () => {
      const value = keyboard ? element.value : Number(element.value);
      const mapping = { ...bindings[type] };
      const other = actions.find(([name]) => mapping[name] === value);
      if (other) mapping[other[0]] = mapping[id];
      mapping[id] = value;
      applyBindings({ ...bindings, [type]: mapping }, other
        ? `Commandes permutées entre « ${label} » et « ${other[1]} ».`
        : `Commande « ${label} » modifiée.`);
    });
    selects.push({ element, type, id });
    return element;
  }

  function installSettings() {
    const details = document.createElement("details");
    details.className = "control-bindings";
    details.innerHTML = `
      <summary>Commandes · clavier, manette et tactile</summary>
      <label class="settings-check"><input id="largeTouch" type="checkbox" />
        <span>Agrandir les touches tactiles selon la place disponible</span></label>
      <label class="settings-check"><input id="leftHanded" type="checkbox" />
        <span>Actions à gauche et déplacements à droite sur écran tactile</span></label>
      <p>Les touches déjà attribuées sont permutées. Les flèches et Échap restent disponibles.</p>
      <p>Manette standard · stick gauche pour marcher, stick droit pour tourner en FPS et faire défiler les menus.
      Dans les menus, utilisez ↑ ↓ pour naviguer, ← → pour régler, A pour valider et B pour revenir. START valide le dōjō.</p>
      <div class="binding-row" aria-hidden="true"><b>Action</b><b>Clavier</b><b>Manette</b></div>`;
    // Créer les listes de touches uniquement à la première ouverture.
    details.addEventListener("toggle", () => buildRows(details), { once: true });
    document.querySelector(".settings-grid").append(details);
    for (const input of details.querySelectorAll('input[type="checkbox"]')) {
      input.addEventListener("change", () => {
        applyBindings({ ...bindings, [input.id]: input.checked }, "Commandes tactiles mises à jour.");
      });
    }
    const confirm = document.createElement("kbd");
    confirm.textContent = "START";
    document.getElementById("dojo-confirm").append(confirm);
    touchPreferences();
  }

  function buildRows(details) {
    for (const [id, label, index] of actions) {
      const row = document.createElement("div");
      row.className = "binding-row";
      const text = document.createElement("span");
      text.textContent = label;
      row.append(text, mappingSelect("keyboard", id, label));
      if (index !== undefined) row.append(mappingSelect("pad", id, label));
      else if (id !== "3") row.append("Stick G");
      details.append(row);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "pixel-button ghost compact";
    reset.textContent = "Rétablir les commandes";
    reset.addEventListener("click", () => applyBindings(defaults, "Commandes d’origine rétablies."));
    details.append(reset);
  }

  // Les boîtes de dialogue conservent leurs raccourcis natifs, même après
  // permutation des boutons de combat. Un seul plan est interactif à la fois.
  function activeMenu() {
    return document.querySelector('.screen-overlay.active:not([aria-hidden="true"]):not([inert])');
  }

  function focusables(menu) {
    return [...menu.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href], summary, [tabindex="0"]')]
      .filter((el) => el.getClientRects().length);
  }

  function stepFocus(menu, direction) {
    const choices = focusables(menu);
    const current = choices.indexOf(document.activeElement);
    const next = current < 0 ? (direction < 0 ? choices.length - 1 : 0)
      : (current + direction + choices.length) % choices.length;
    choices[next]?.focus();
    choices[next]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function scrollMenu(menu, delta) {
    const layout = menu.querySelector(".campaign-layout");
    const pane = layout && layout.scrollHeight > layout.clientHeight ? layout
      : document.activeElement?.closest(".campaign-acts, .campaign-quests, .campaign-hub, .dojo-weapons")
        || menu.querySelector(".briefing-grid, .settings-panel, .dojo-panel, .campaign-acts, .title-content, .end-card");
    if (pane) pane.scrollTop += delta;
  }

  function adjust(el, direction) {
    if (el.type === "range") {
      el.value = Number(el.value) + 5 * direction;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (el.tagName === "SELECT") {
      el.selectedIndex = (el.selectedIndex + direction + el.length) % el.length;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else return false;
    return true;
  }

  function menuAction(menu, index) {
    const target = document.activeElement;
    const focused = menu.contains(target) && target !== menu;
    if (index === 1 || (menu.id === "campaign-screen" && index === 8)) {
      const back = {
        "settings-screen": "settings-close",
        "prologue-screen": "prologue-skip",
        "new-game-confirm-screen": "new-game-confirm-cancel",
        "campaign-screen": "campaign-close",
        "encounter-screen": "encounter-close",
        "dojo-screen": "dojo-cancel",
        "pause-screen": "resume-button",
      };
      document.getElementById(back[menu.id])?.click();
    } else if (index === 9) {
      const start = {
        "prologue-screen": "prologue-pause",
        "briefing-screen": "briefing-start-button",
        "dojo-screen": "dojo-confirm",
        "pause-screen": "resume-button",
        "settings-screen": "settings-done",
      };
      document.getElementById(start[menu.id])?.click();
    } else if (index === 0) {
      if (!focused && menu.id === "prologue-screen") document.getElementById("prologue-next").click();
      else if (!focused) stepFocus(menu, 1);
      else if (target.tagName === "SELECT") adjust(target, 1);
      else target.click();
    } else if (index >= 12 && index <= 15) {
      const direction = index === 12 || index === 14 ? -1 : 1;
      if (index >= 14 && focused && adjust(target, direction)) return;
      stepFocus(menu, direction);
    }
  }

  // Le dōjō et le refuge régénèrent les cartes après sélection.
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    const menu = button?.closest("#dojo-screen, #campaign-screen");
    if (!menu || !Object.keys(button.dataset).length) return;
    const index = focusables(menu).indexOf(button);
    requestAnimationFrame(() => {
      if ((button.isConnected && !button.disabled)
        || !menu.classList.contains("active") || document.activeElement !== document.body) return;
      const choices = focusables(menu);
      const matching = choices.find((el) => Object.entries(button.dataset)
        .every(([key, value]) => el.dataset[key] === value));
      (matching || choices[Math.min(index, choices.length - 1)])?.focus();
    });
  }, true);

  window.addEventListener("keydown", (event) => {
    useDevice("keyboard");
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!["ArrowUp", "ArrowDown", "Tab", "PageUp", "PageDown"].includes(event.key)) return;
    const menu = activeMenu();
    if (!menu) return;
    if (event.key.startsWith("Page") && !event.target.matches?.("input, select")) {
      event.preventDefault();
      scrollMenu(menu, event.key === "PageUp" ? -120 : 120);
      return;
    }
    if (event.key === "Tab") {
      if (menu.id !== "dojo-screen") return;
    } else if (event.target.matches?.("input, select")) return;
    event.preventDefault();
    const direction = event.shiftKey || event.key === "ArrowUp" ? -1 : 1;
    if (menu.id === "briefing-screen") menu.querySelector(".briefing-grid").scrollTop += direction * 56;
    else stepFocus(menu, direction);
  });
  window.addEventListener("pointerdown", (event) => {
    useDevice(event.pointerType === "touch" ? "touch" : "keyboard");
  }, true);

  // Les directions maintenues ne sont pas injectées dans les touches clavier.
  // Le relâchement d'un périphérique ne doit pas annuler l'autre.
  const held = new Set();
  let previous = [];
  let moving = false;
  let selected = null;
  let repeatIn = 0;
  let lastPoll = 0;
  let turn = 0;
  let suspended = false;
  let supported = typeof navigator.getGamepads === "function";

  function reset() {
    held.clear();
    turn = 0;
    previous = [];
    moving = false;
    repeatIn = 0;
    suspended ||= selected !== null;
  }

  function disconnect(playing, pause) {
    const active = device === "pad" || held.size > 0;
    reset();
    selected = null;
    if (device === "pad") useDevice("keyboard");
    if (active && playing) pause();
  }

  function poll(now, playing, press, release, pause) {
    if (!supported || document.hidden || !document.hasFocus()) return;
    let pads;
    try {
      pads = navigator.getGamepads();
    } catch (_) {
      // Une iframe peut interdire l'API par sa politique de permissions.
      supported = false;
      disconnect(playing, pause);
      return;
    }
    const pad = selected !== null ? pads[selected]
      : Array.prototype.find.call(pads, (item) => item?.mapping === "standard");
    if (pad?.mapping !== "standard") {
      if (selected !== null) disconnect(playing, pause);
      return;
    }
    selected = pad.index;
    const frameSeconds = Math.min(0.05, (now - lastPoll) / 1000);
    lastPoll = now;
    const [x = 0, y = 0, rx = 0, ry = 0] = pad.axes;
    const pressed = pad.buttons.map((b) => b.pressed || b.value > 0.55);
    const old = previous;
    previous = pressed;
    if (suspended) {
      if (!pressed.some(Boolean) && Math.abs(rx) <= 0.2
          && Math.max(Math.abs(x), Math.abs(y), Math.abs(ry)) <= 0.25) suspended = false;
      return;
    }
    const guarding = held.has("u");
    held.clear();
    turn = 0;
    if (!playing) {
      moving = false;
      pressed[12] ||= y < -0.55;
      pressed[13] ||= y > 0.55;
      pressed[14] ||= x < -0.55;
      pressed[15] ||= x > 0.55;
    }
    const fresh = pressed.findIndex((down, i) => down && !old[i]);
    if (fresh >= 0 || Math.max(Math.abs(x), Math.abs(y), Math.abs(rx), Math.abs(ry)) > 0.25) useDevice("pad");
    if (!playing) {
      // Une image lente au chargement du menu ne vaut pas un appui prolongé.
      repeatIn = Math.max(0, repeatIn - frameSeconds);
      const repeat = !repeatIn ? pressed.findIndex((down, i) => down && i >= 12 && i <= 15) : -1;
      if (fresh < 0 && repeat < 0 && Math.abs(ry) <= 0.25) return;
      const menu = activeMenu();
      if (!menu) return;
      if (fresh >= 0 || repeat >= 0) {
        menuAction(menu, fresh >= 0 ? fresh : repeat);
        repeatIn = fresh >= 0 ? 0.4 : 0.115;
      }
      if (Math.abs(ry) > 0.25) scrollMenu(menu, ry * frameSeconds * 560);
      return;
    }
    const wasMoving = moving;
    moving = Math.abs(x) > 0.25 || Math.abs(y) > 0.25;
    if (moving && !wasMoving) press("move");
    if (x < -0.25) held.add("a");
    if (x > 0.25) held.add("d");
    if (y < -0.25) held.add("w");
    if (y > 0.25) held.add("s");
    if (Math.abs(rx) > 0.2) turn = Math.sign(rx) * ((Math.abs(rx) - 0.2) / 0.8) ** 2;
    for (const id of padActions) {
      if (pressed[bindings.pad[id]]) held.add(id);
    }
    if (guarding && !held.has("u")) release();
    for (const id of padActions) {
      if (held.has(id) && !old[bindings.pad[id]]) press(id);
    }
  }

  // Les pages de chronique doivent rester consultables sans souris, même
  // lorsqu'elles ne contiennent aucune action disponible.
  document.querySelectorAll(".campaign-layout > [aria-labelledby]").forEach((column) => {
    column.tabIndex = 0;
  });
  installSettings();
  refreshLabels();
  window.KageControls = Object.freeze({
    poll, reset,
    held: (id) => held.has(id),
    turn: () => turn,
    translate(key, code) {
      const value = key.toLowerCase();
      const id = actions.find(([name]) => bindings.keyboard[name] === value)?.[0];
      if (id) return id;
      // Sur AZERTY, la rangée numérique produit & é " sans Maj. Une
      // affectation explicite du caractère reste prioritaire.
      if (/^Digit[0-9]$/.test(code)) {
        return actions.find(([name]) => bindings.keyboard[name] === code.slice(5))?.[0] ?? null;
      }
      return Object.hasOwn(defaults.keyboard, value) ? null : value;
    },
    prompt(text) {
      if (text === "ESPACE · Rebord") return glyph(" ") + " · Rebord";
      if (device === "touch" && text === "J · RIPOSTE") return "RIPOSTE";
      return String(text || "").replace(/(^| )(E(?= |$)|[JL](?= · )|V(?= (?:pour|POUR)\b))/g,
        (_, space, id) => space + glyph(id.toLowerCase()));
    },
    hint(mode, nearby) {
      const side = mode === "side";
      const move = device === "pad" ? "Stick G avancer" : side
        ? glyph("a") + "/" + glyph("d") + " avancer"
        : glyph("w") + "/" + glyph("s") + " avancer · " + glyph("a") + "/" + glyph("d") + " esquiver";
      const motion = side ? glyph(" ") + " sauter" : (device === "pad" ? "Stick D" : "Souris") + " tourner";
      const action = nearby ? this.prompt(nearby) : move + " · " + motion;
      const interact = nearby ? "" : " · " + glyph("e") + (side ? " porte" : " sceller");
      return action + " · " + glyph("j") + " attaquer · " + glyph("k") + " projectile" + interact;
    },
  });
})();
