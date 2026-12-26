(function defineKageCampaignUi(global) {
  "use strict";

  const screen = document.getElementById("campaign-screen");
  const game = global.KageGame;
  if (!screen || !game?.campaignSnapshot) {
    global.KageCampaignUI = Object.freeze({ render: () => false });
    return;
  }

  const FALLBACK_ACTS = [
    "La forêt qui murmure",
    "Les lames de Shigure",
    "La moisson noire",
    "Kurokawa, ville des cendres",
    "Le trône du Yomi",
    "Tokyo, année zéro",
    "Les ombres de Neo-Edo",
  ];
  const residentLabels = {
    "chiyo-apothicaire": "Chiyo, apothicaire",
    "masanori-forgeron": "Masanori, forgeron",
    "suzu-eclaireuse": "Suzu, éclaireuse",
    "rei-archiviste": "Rei, archiviste temporelle",
  };
  const statusLabels = {
    available: "DISPONIBLE",
    active: "EN COURS",
    ready: "RÉCOMPENSE PRÊTE",
    completed: "ACCOMPLI",
  };
  const dom = {
    actLabel: document.getElementById("campaign-act-label"),
    zoneLabel: document.getElementById("campaign-zone-label"),
    completion: document.getElementById("campaign-completion"),
    trialCount: document.getElementById("trial-count"),
    trialProgress: document.getElementById("trial-progress"),
    trialNext: document.getElementById("trial-next"),
    duelHall: document.getElementById("duel-hall"),
    duelCount: document.getElementById("duel-count"),
    duelHelp: document.getElementById("duel-help"),
    duelResult: document.getElementById("duel-result"),
    duelList: document.getElementById("duel-list"),
    oathHall: document.getElementById("oath-hall"),
    oathCount: document.getElementById("oath-count"),
    oathHelp: document.getElementById("oath-help"),
    oathResult: document.getElementById("oath-result"),
    oathList: document.getElementById("oath-list"),
    allianceHall: document.getElementById("alliance-hall"),
    allianceCount: document.getElementById("alliance-count"),
    allianceHelp: document.getElementById("alliance-help"),
    allianceResult: document.getElementById("alliance-result"),
    allianceList: document.getElementById("alliance-list"),
    huntHall: document.getElementById("hunt-hall"),
    huntCount: document.getElementById("hunt-count"),
    huntHelp: document.getElementById("hunt-help"),
    huntResult: document.getElementById("hunt-result"),
    huntList: document.getElementById("hunt-list"),
    processionHall: document.getElementById("procession-hall"),
    processionCount: document.getElementById("procession-count"),
    processionFaces: document.getElementById("procession-faces"),
    processionBest: document.getElementById("procession-best"),
    processionResult: document.getElementById("procession-result"),
    processionStart: document.getElementById("procession-start"),
    chronicle: document.getElementById("campaign-chronicle"),
    errandCount: document.getElementById("errand-count"),
    errandList: document.getElementById("errand-list"),
    streetCount: document.getElementById("street-count"),
    streetList: document.getElementById("street-list"),
    escortCount: document.getElementById("escort-count"),
    escortList: document.getElementById("escort-list"),
    villageCount: document.getElementById("village-count"),
    interiorCount: document.getElementById("interior-count"),
    villageList: document.getElementById("village-list"),
    passageCount: document.getElementById("passage-count"),
    heightCount: document.getElementById("height-count"),
    heightList: document.getElementById("height-list"),
    passageList: document.getElementById("passage-list"),
    fragmentCount: document.getElementById("fragment-count"),
    fragmentList: document.getElementById("fragment-list"),
    saveTitle: document.getElementById("campaign-save-title"),
    actList: document.getElementById("campaign-act-list"),
    objectiveList: document.getElementById("campaign-objective-list"),
    questList: document.getElementById("campaign-quest-list"),
    facilityList: document.getElementById("campaign-facility-list"),
    residents: document.getElementById("campaign-residents"),
    hubLevel: document.getElementById("campaign-hub-level"),
    mon: document.getElementById("campaign-mon"),
    tamahagane: document.getElementById("campaign-tamahagane"),
    yomiAsh: document.getElementById("campaign-yomi-ash"),
    supplies: document.getElementById("campaign-supplies"),
    contamination: document.getElementById("campaign-contamination"),
    activeWeapon: document.getElementById("campaign-active-weapon"),
    weaponRank: document.getElementById("campaign-weapon-rank"),
    saveIndicator: document.getElementById("campaign-save-indicator"),
    saveLabel: document.getElementById("campaign-save-label"),
    status: document.getElementById("campaign-status"),
    rest: screen.querySelector('[data-campaign-action="rest"]'),
    resupply: screen.querySelector('[data-campaign-action="resupply"]'),
    weaponUpgrade: screen.querySelector('[data-campaign-action="upgrade-weapon"]'),
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function roman(value) {
    return ["I", "II", "III", "IV", "V", "VI", "VII"][Number(value) - 1]
      || String(value || 1);
  }

  function currentActs(snapshot) {
    if (snapshot.acts?.length) return snapshot.acts;
    return FALLBACK_ACTS.map((label, index) => ({
      id: `act-0${index + 1}`,
      order: index + 1,
      label: `Acte ${roman(index + 1)} — ${label}`,
      unlocked: index === 0,
      completed: false,
      areaIds: [],
    }));
  }

  const journal = [
    [
      "La patrouille du shogun a laissé ses marques sur les arbres de Kai. Remonte sa piste avant que la brume ne les efface.",
      "Sous les racines de Take-Mori, Akio retrouve une sandale d’éclaireur. Le même nœud de paille marque le sentier de Shigure.",
    ],
    [
      "Les bambous rendent chaque bruit deux fois. Cherche les liens de papier sur les tiges et retrouve la patrouille.",
      "L’éclaireur trace dans la boue le trajet des convois. Tous descendent vers les greniers de Tsuru.",
    ],
    [
      "Les digues retiennent une eau chargée de cendres. Rouvre les vannes et protège ceux qui travaillent encore aux champs.",
      "Du riz noirci coule de la carapace de Shiro-Kabuto. Les sacs du grenier portent le sceau de Kurokawa.",
    ],
    [
      "La quarantaine a coupé la ville en deux. Ouvre un refuge près des puits et donne aux habitants le signal de la cloche.",
      "À chaque coup de cloche, une lampe s’allume près des puits. De l’autre côté du rempart, le château reste noir.",
    ],
    [
      "Retrouve les registres du daimyō et suis la trace des livraisons jusque dans le donjon.",
      "L’armure du daimyō s’effondre avec le Kanrei. Dans la faille, une voix annonce le départ d’un train.",
    ],
    [
      "Tokyo a consigné les premières heures de la quarantaine. Rétablis le courant du métro et retrouve le prélèvement de l’hôpital.",
      "Sur la fiche de l’échantillon, Rei reconnaît le sceau du grenier. Une copie de la souillure circule déjà dans le réseau.",
    ],
    [
      "À Neo-Edo, le Yomi emprunte la mémoire des vivants. Libère les moines et suis le signal jusqu’au cœur du réseau.",
      "Le signal du Shogun Zéro se tait. Parmi les souvenirs libérés, Akio entend la cloche de Kurokawa.",
    ],
  ];

  function ratio({ done, total }) {
    return `${done}/${total}`;
  }

  function duration(seconds) {
    const whole = Math.floor(seconds || 0);
    return [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
      .map(part => String(part).padStart(2, "0")).join(":");
  }

  function renderCompletion(snapshot) {
    const progress = snapshot.completion;
    if (!progress) return;
    const { story, overall } = progress;
    const counters = [
      ["Zones sécurisées", progress.zones], ["Sceaux", progress.seals],
      ["Foyers activés", progress.checkpoints], ["Fragments", progress.fragments],
      ["Caches FPS", progress.caches], ["Sceaux anciens", progress.legacy],
      ["Intérieurs secrets", progress.optional], ["Contrats remis", progress.contracts],
    ];
    const notesOpen = dom.completion.querySelector("details")?.open;
    dom.completion.innerHTML = `
      <div><b>Chronique complète</b><strong data-total>${overall.percent} %</strong></div>
      <progress max="${overall.total || 1}" value="${overall.done}" aria-label="Chronique avec exploration et contrats"></progress>
      ${overall.percent === 100 ? '<p class="chronicle-finished">Tous les sceaux sont purifiés. Le refuge garde le souvenir de ton voyage.</p>' : ""}
      <div><b>Route principale</b><strong>${story.percent} %</strong></div>
      <progress max="${story.total || 1}" value="${story.done}" aria-label="Zones sécurisées et sceaux de campagne"></progress>
      ${counters.map(([label, counter]) => `<div>${label}<b>${ratio(counter)}</b></div>`).join("")}
      <details class="progress-notes" ${notesOpen ? "open" : ""}><summary>Calcul des pourcentages</summary>
        <p>Chaque étape vaut un point sur ${overall.total}. La route en compte ${story.total}.
          Chaque zone inclut son objectif. Les contrats comptent pour la chronique entière.
          Les réserves, les sauvetages, les épreuves du refuge et l’arsenal sont suivis séparément.</p>
        <div>Objectifs<b>${ratio(progress.objectives)}</b></div>
      </details>
      <div>Sauvetages bonus<b>${ratio(progress.rescues)}</b></div>
      <div>Lanternes recueillies<b>${ratio(progress.lanterns)}</b></div>
      <div>Réserves ouvertes<b>${ratio(progress.supplies)}</b></div>
      <div><button type="button" data-refuge-dojo aria-controls="dojo-screen">Arsenal · Dōjō ›</button><b>${ratio(progress.weapons)}</b></div>
      ${progress.pendingRewards ? `<small>À retirer au dōjō · ${progress.pendingRewards}</small>` : ""}
      <div>Temps de jeu<b>${duration(progress.elapsed)}</b></div>
    `;
    const fragments = progress.fragments;
    dom.fragmentCount.textContent = `Fragments du Yomi · ${ratio(fragments)}`;
    dom.fragmentList.innerHTML = "<p>Explore les hauteurs. Chaque acte cache trois écrits marqués d’un sceau rouge.</p>"
      + snapshot.acts.filter((act) => act.unlocked || act.completed || act.id === snapshot.area.actId)
        .map((act) => {
          const pages = fragments.entries.filter((page) => page.act === act.order);
          const found = pages.filter((page) => page.found);
          const report = progress.route.find((entry) => entry.id === act.id);
          const heading = `<h4 tabindex="-1" id="journal-act-${Number(act.order)}">Acte ${roman(act.order)} · ${report.completion.percent} %</h4>
            <small>Étapes ${ratio(report.completion)} · Fragments ${found.length}/${pages.length} · Réserves ${ratio(report.supplies)}</small>`;
          const resolved = act.completed && report && report.seals.done === report.seals.total;
          const archive = resolved && act.id !== snapshot.area.actId
            ? `<p><b>Bilan</b> — ${escapeHtml(journal[act.order - 1]?.[1])}</p>` : "";
          const timing = report?.time
            ? `<small>2D · ${duration(report.time.side)} — FPS · ${duration(report.time.fps)}</small>` : "";
          const cache = report?.cache;
          const clue = cache ? (cache.found
            ? `<p><b>Cache FPS trouvée</b> — ${escapeHtml(cache.label)}</p>`
            : `<p><b>Cache FPS</b> — ${escapeHtml(cache.hint)}</p>`) : "";
          const missing = report.missedFires.map(name =>
            `<small>Foyer à activer · ${escapeHtml(name)}</small>`).join("");
          const interiors = report.interiors.map(place =>
            `<small>${place.found ? "Purifié" : "À purifier"} · ${escapeHtml(place.label)} (${escapeHtml(place.area)})</small>`).join("");
          const rescue = report.rescue;
          const bonus = rescue ? `<p><b>${escapeHtml(rescue.label)} · ${ratio(rescue.lanterns)}</b> — ${rescue.found
            ? escapeHtml(rescue.memory)
            : "Sauvetage bonus · " + escapeHtml(rescue.area) + " · Rejoins les lanternes en hauteur."}</p>` : "";
          return heading + timing + archive + clue + bonus + missing + interiors + pages.map((page) => page.found
            ? `<p><b>${escapeHtml(page.title)}</b> — ${escapeHtml(page.text)}</p>`
            : `<small class="missing-fragment">À trouver · ${escapeHtml(page.area)}</small>`).join("");
        }).join("");
    const act = snapshot.acts.find((entry) => entry.id === snapshot.area.actId);
    if (!act) return;
    const detail = progress.route.find((entry) => entry.id === act.id);
    const sealed = detail.seals.done === detail.seals.total;
    const resolved = act.completed && sealed;
    const entry = journal[act.order - 1];
    const bonus = act.completed ? `<small>Prime reçue · ${rewardLabel(snapshot.actBonus)}</small>` : "";
    const note = act.completed && !sealed
      ? "La route est dégagée. Il reste à purifier l’autel de cet acte."
      : entry?.[Number(resolved)];
    dom.chronicle.innerHTML = `
      <h4>${resolved ? "Bilan" : "Carnet"} · Acte ${roman(act.order)}</h4>
      <p>${escapeHtml(note)}</p>${bonus}
    `;
  }

  function renderTravel({ area, travel }) {
    if (!travel) return;
    document.getElementById("checkpoint-count").textContent =
      `Chemin des foyers · ${travel.destinations.length}`;
    document.getElementById("checkpoint-hint").textContent = !travel.available
      ? "En 2D, active le foyer, sécurise la zone et purifie son éventuel sceau pour voyager."
      : travel.destinations.length < 2 ? "Sécurise un autre foyer pour le relier à celui-ci."
      : "Rejoins un foyer déjà sécurisé. Le voyage est gratuit.";
    const list = document.getElementById("checkpoint-destinations");
    list.innerHTML = travel.destinations.map(target => {
      const here = area.id === target.areaId;
      const hints = [here && "Ici", target.fragment && "Fragment", target.cache && "Cache FPS", target.rescue && "Sauvetage"].filter(Boolean);
      return `<button type="button" data-campaign-action="travel" data-campaign-id="${escapeHtml(target.areaId)}"
        ${here || !travel.available ? "disabled" : ""}>
        ${roman(target.order)} · ${escapeHtml(target.label)}
        ${hints.length ? `<small>${hints.join(" · ")}</small>` : ""}
      </button>`;
    }).join("");
  }

  function focusTrial(id) {
    const button = screen.querySelector(`.duel-hall [data-campaign-id="${id}"]`);
    const hall = button?.closest(".duel-hall");
    if (!hall) return;
    hall.open = true;
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: "nearest" });
    return hall;
  }
  dom.trialNext?.addEventListener("click", () => focusTrial(dom.trialNext.dataset.target));

  function renderDuels(duels) {
    if (!duels || !dom.duelHall) return;
    const { entries, done, available, last, rush, oaths, kept, alliances, defeatedPairs, hunts, hunted } = duels;
    const format = ms => (ms / 1000).toFixed(3).replace(".", ",") + " s";
    const counter = (n, total) => `${n}/${total} · ${total ? Math.floor(100 * n / total) : 0} %`;
    const { cleared, total, next } = duels.progress;
    dom.trialCount.textContent = counter(cleared, total);
    dom.trialProgress.max = total || 1;
    dom.trialProgress.value = cleared;
    dom.trialNext.hidden = !available || !next?.name;
    if (next?.name) {
      dom.trialNext.dataset.target = next.id;
      dom.trialNext.textContent = "Prochain défi · " + next.name;
    }
    dom.duelCount.textContent = counter(done, entries.length);
    dom.duelHelp.textContent = available
      ? "Choisis un adversaire. Tes ressources et ta position seront restaurées. Seul ton meilleur temps compte."
      : "Retourne en 2D avant de choisir un adversaire.";
    const opponent = last && [...entries, ...rush.entries, ...oaths, ...alliances, ...hunts].find(d => d.id === last.id);
    let result = "";
    if (opponent) {
      const outcome = last.outcome === "won"
        ? (last.oath ? "Serment tenu · " : "") + (last.record ? "Record" : "Victoire") + " · " + format(last.ms)
        : last.outcome === "broken" ? "Boss vaincu · Serment rompu"
        : last.outcome === "lost" ? "Défaite" : "Duel interrompu";
      result = opponent.name + " · " + outcome;
    }
    dom.duelResult.textContent = last?.rush || last?.oath || last?.pair || last?.hunt ? "" : result;
    if (dom.processionHall && rush?.entries.length) {
      const total = rush.entries.length;
      dom.processionCount.textContent = counter(rush.cleared, total);
      dom.processionBest.textContent = rush.bestMs ? "Record · " + format(rush.bestMs)
        : "Départ à 100 PV. Retour au refuge avec tes ressources de campagne.";
      dom.processionResult.textContent = last?.rush ? result + " · " + last.cleared + "/" + total : "";
      dom.processionFaces.innerHTML = rush.entries.map((entry, index) => {
        const portrait = entry.portrait && (global.KageAssets?.resolve?.(entry.portrait) || entry.portrait);
        const description = escapeHtml((entry.name || "Chargement…") + " · " + entry.court);
        return `<span class="duel-portrait${index < rush.cleared ? " won" : ""}" title="${description}">${portrait
          ? `<img loading="lazy" src="${escapeHtml(portrait)}" width="216" height="48" alt="${description}">` : ""}</span>`;
      }).join("");
      const ready = rush.entries.every(entry => entry.name);
      dom.processionStart.disabled = !available || !ready;
      dom.processionStart.textContent = !available ? "Reviens en 2D" : ready ? "Entrer en lice" : "Chargement…";
    }
    const row = (entry, index) => {
      const label = entry.bestMs ? format(entry.bestMs) : "Défier";
      const portraits = [entry.portrait, entry.partner].filter(Boolean).map(path => {
        const url = global.KageAssets?.resolve?.(path) || path;
        return `<img loading="lazy" src="${escapeHtml(url)}" width="216" height="48" alt="">`;
      }).join("");
      return `<button type="button" class="duel-row${entry.bestMs ? " won" : ""}"
        data-campaign-action="duel" data-campaign-id="${escapeHtml(entry.id)}"
        ${available && entry.ready ? "" : "disabled"}>
        <span class="duel-portrait" aria-hidden="true">${portraits}</span>
        <span><b>${escapeHtml(entry.name || "Chargement…")}</b><small>${String(index + 1).padStart(2, "0")} · ${escapeHtml(entry.court)}</small>
        ${entry.goal ? `<small class="oath-goal">${escapeHtml(entry.goal)}</small>` : ""}
        <em>${entry.bestMs ? "✓ " : ""}${label}</em></span>
      </button>`;
    };
    dom.duelList.innerHTML = entries.map(row).join("");
    if (dom.oathHall && oaths?.length) {
      dom.oathCount.textContent = counter(kept, oaths.length);
      dom.oathHelp.textContent = available
        ? "Vaincs chaque boss en respectant son serment pour inscrire ton temps. Tes ressources sont rendues au retour."
        : "Retourne en 2D avant de choisir un serment.";
      dom.oathResult.textContent = last?.oath ? result : "";
      dom.oathList.innerHTML = oaths.map(row).join("");
    }
    if (dom.allianceHall && alliances?.length) {
      dom.allianceCount.textContent = counter(defeatedPairs, alliances.length);
      dom.allianceHelp.textContent = available
        ? "Affronte les deux boss en même temps. Sépare-les derrière un pilier et bats-les tous les deux pour inscrire ton temps."
        : "Retourne en 2D avant de choisir une alliance.";
      dom.allianceResult.textContent = last?.pair ? result : "";
      dom.allianceList.innerHTML = alliances.map(row).join("");
    }
    if (dom.huntHall && hunts?.length) {
      dom.huntCount.textContent = counter(hunted, hunts.length);
      dom.huntHelp.textContent = available
        ? "Choisis un géant. Surveille ses changements de phase et profite du moment où il change d’arme pour attaquer."
        : "Retourne en 2D avant de choisir un géant.";
      dom.huntResult.textContent = last?.hunt ? result : "";
      dom.huntList.innerHTML = hunts.map(row).join("");
    }
  }

  function renderActs(snapshot) {
    const currentActId = snapshot.area?.actId || snapshot.campaign?.currentActId;
    const currentOrder = Number(snapshot.area?.actOrder || snapshot.campaign?.currentActOrder || 1);
    const acts = currentActs(snapshot);
    dom.actList.innerHTML = acts.map((act) => {
      const active = currentActId ? act.id === currentActId : Number(act.order) === currentOrder;
      const detail = snapshot.completion?.route.find((entry) => entry.id === act.id);
      const cleared = act.completed && detail && detail.seals.done === detail.seals.total;
      const state = cleared ? "completed" : (act.unlocked || active ? "unlocked" : "locked");
      const title = escapeHtml(FALLBACK_ACTS[act.order - 1] || String(act.label || act.id).replace(/^Acte\s+[IVX]+\s*[—-]\s*/i, ""));
      const complete = detail?.completion.percent === 100;
      return `
        <li class="${state}${active ? " active" : ""}${complete ? " explored" : ""}" aria-current="${active ? "step" : "false"}">
          <span>${roman(act.order)}</span>
          <p>
            ${state === "locked" ? `<b>${title}</b>` : `<button type="button" data-journal-act="${Number(act.order)}"
              aria-controls="fragment-list" aria-label="Journal de l’acte ${roman(act.order)} · ${title}"><b>${title}</b></button>`}
            <small>${detail ? `${detail.completion.percent} % · Zones ${ratio(detail.zones)} · Sceau ${ratio(detail.seals)}` : ""}</small>
          </p>
          <i aria-hidden="true">${complete ? "★" : cleared ? "✓" : state === "locked" ? "鎖" : "›"}</i>
        </li>
      `;
    }).join("");
  }

  function objectiveHint(objective) {
    if (objective.completed) return "Objectif accompli";
    if (objective.completionMethod === "manual-targets") {
      return `Cibles activées · ${objective.progress || 0}/${objective.targetCount}`;
    }
    return ({
      "checkpoint-reach": "Rejoindre le foyer",
      "enemy-death": "Vaincre le gardien",
      "area-clear": "Sécuriser la zone",
    })[objective.completionMethod] || "En cours";
  }

  function renderObjectives(snapshot) {
    if (!snapshot.objectives?.length) {
      dom.objectiveList.innerHTML = `
        <article class="campaign-objective current">
          <span aria-hidden="true">命</span>
          <p><b>${escapeHtml(snapshot.area?.label || "Zone actuelle")}</b><small>Suivez l’ordre affiché dans le HUD et sécurisez le prochain foyer.</small></p>
        </article>
      `;
      return;
    }
    dom.objectiveList.innerHTML = snapshot.objectives.map((objective) => `
      <article class="campaign-objective${objective.completed ? " completed" : " current"}">
        <span aria-hidden="true">${objective.completed ? "✓" : "命"}</span>
        <p>
          <b>${escapeHtml(objective.label || objective.id)}</b>
          <small>${escapeHtml(objectiveHint(objective))}</small>
        </p>
      </article>
    `).join("");
  }

  function rewardLabel(reward = {}) {
    const parts = [];
    if (reward.mon) parts.push(`${reward.mon} mon`);
    if (reward.tamahagane) parts.push(`${reward.tamahagane} tamahagane`);
    if (reward.yomiAsh) parts.push(`${reward.yomiAsh} cendre${reward.yomiAsh > 1 ? "s" : ""}`);
    if (reward.supplies) parts.push(`${reward.supplies} provision${reward.supplies > 1 ? "s" : ""}`);
    if (reward.reputation) parts.push(`${reward.reputation} réputation`);
    if (reward.unlockWeapon) parts.push("arme");
    return parts.join(" · ") || "réputation";
  }

  function renderQuests(snapshot) {
    if (dom.villageCount && dom.villageList) {
      const route = snapshot.completion.route;
      const villages = route.flatMap(a => a.villages);
      const open = villages.filter(v => v.stage === 2).length;
      const total = field => villages.filter(v => v.room?.[field]).length;
      if (dom.interiorCount) {
        dom.interiorCount.textContent = "Visites · " + total("visited") + "/28 Passages · "
          + total("open") + "/28 Souvenirs · " + total("prize") + "/28";
      }
      dom.villageCount.textContent = `Relais ouverts · ${open}/${villages.length}`;
      dom.villageList.innerHTML = "<p>Sur la carte, repère les toits. Un foyer allumé attire une ronde. Sécurise la zone ou ramène les rescapés pour rouvrir le relais.</p>"
        + "<p>Entre au comptoir pendant une accalmie. Saute entre les paliers et active les mécanismes de l’étage pour accéder à la réserve de droite.</p>"
        + '<p id="wing-count">Plans · ' + total("mapped") + "/28 Ailes ouest · "
        + total("revealed") + "/28 Caches · " + total("bonus") + "/28</p>"
        + "<p>Lis le plan sur le pupitre. Il révèle un loquet rose à l’étage. Tire-le pour ouvrir la galerie à gauche de la porte de rue.</p>"
        + '<p id="underground-count">Souterrains · ' + total("below") + "/28 Grilles · "
        + total("unlocked") + "/28 Gravures · " + total("vault") + "/28</p>"
        + "<p>La trappe bleue du rez-de-chaussée mène aux souterrains. Saute sur les corniches, ouvre la grille et cherche le reliquaire à droite. Chaque puits ramène au relais.</p>"
        + route.map((act, i) => `<h4>Acte ${roman(i + 1)}</h4>` + act.villages.map(v => {
          const label = ["Fermé", "En veille", "Ouvert"][v.stage];
          const banners = v.banners.length ? "Fanions · " + v.banners.join(" et ") : "";
          const r = v.room;
          const progress = r?.prize ? "Souvenir · " + r.token : r?.open ? "Passage ouvert" : r?.visited ? "Visité" : "";
          const details = [r?.title, progress, r?.service && "Comptoir utilisé", v.reunion, banners];
          if (r?.mapped) details.push(r.wingName, r.bonus ? "Cache · " + r.payout : r.revealed ? "Passage ouvert" : "Plan relevé");
          if (r?.below) details.push(r.cellar, r.vault ? "« " + r.engraving + " »" : r.unlocked ? "Grille ouverte" : "Grille fermée");
          return `<p>${escapeHtml(v.area)} · <b>${label}</b></p><small>${escapeHtml(details.filter(Boolean).join(" · "))}</small>`;
        }).join("") + (act.villages.some(v => v.room?.vault)
          ? "<p>« " + escapeHtml(act.villages.find(v => v.room?.vault).room.inscription) + " »</p>" : "")).join("");
    }
    const escorts = snapshot.escorts || [];
    if (dom.escortCount && dom.escortList) {
      const safe = escorts.filter(r => r.state === "safe").length;
      const gifts = escorts.filter(r => r.received).length;
      dom.escortCount.textContent = `Escortes · ${safe}/${escorts.length} à l’abri · Héritages ${gifts}/${escorts.length}`;
      const hint = safe === escorts.length ? "" : "<p>Guide chaque voyageur au fanion. En cas de séparation, retourne au départ. Les embuscades déjà repoussées ne se répètent pas.</p>";
      dom.escortList.innerHTML = hint + escorts.map((r, i) => {
        const clue = r.state === "safe" ? "À l’abri" : r.state === "clear" ? "Passage sécurisé"
          : r.state === "started" ? "En route" : "Parler à";
        const echo = r.state === "safe"
          ? (r.received ? "Héritage reçu" : "Retrouver " + r.heir + " · " + r.next) + " · " + r.gift
          : r.state === "clear" ? "Reprendre la route jusqu’au fanion." : "";
        return `<h4>${roman(i + 1)} · ${escapeHtml(r.title)}</h4><p>${clue} · ${escapeHtml(r.name)} · ${escapeHtml(r.area)}</p>
          <small>${escapeHtml(echo)}</small>`;
      }).join("");
    }
    if (dom.heightCount && dom.heightList && snapshot.heights) {
      const entries = snapshot.heights;
      dom.heightCount.textContent = "Galeries FPS · " + entries.filter(x => x.state === "found").length + "/" + entries.length
        + " · Reliques " + entries.filter(x => x.route === "found").length + "/" + entries.length;
      dom.heightList.innerHTML = "<p>Monte aux échelles cyan. Résous les mécanismes sur les balcons roses pour ouvrir la grille dorée.</p>"
        + "<p>Au sud de l’échelle, soulève le sceau violet. Le treuil de la voie basse déploie un pont. Si un piège te touche, tu reviens au fanion sans perdre de vie.</p>"
        + entries.map(e => "<h4>" + escapeHtml(e.title) + " · " + escapeHtml(e.state === "found" ? e.token
          : e.state === "open" ? "Grille ouverte" : e.state ? "En cours" : "À trouver") + "</h4><small>"
          + escapeHtml(e.passage) + " · " + escapeHtml(e.route === "found" ? e.relic : e.route === "bridge"
            ? "Pont déployé" : e.route ? "Passage ouvert" : "Sceau violet") + "</small>").join("");
    }
    if (dom.passageCount && dom.passageList && snapshot.passages) {
      const { bridges, walls } = snapshot.passages;
      const count = items => items.filter(item => item.open).length;
      const total = bridges.length + walls.length;
      const opened = count(bridges) + count(walls);
      dom.passageCount.textContent = `Passages cachés · ${opened}/${total} · ${Math.floor(opened * 100 / Math.max(1, total))} %`;
      const group = (name, hint, items) => {
        const remaining = items.filter(item => !item.open).map(item => item.name);
        return `<h4>${name} · ${count(items)}/${items.length}</h4>
          <p>${remaining.length ? hint : "Tous les passages sont ouverts."}</p>
          <small>${escapeHtml(remaining.join(" · "))}</small>`;
      };
      dom.passageList.innerHTML = group("Passerelles", "Allume les foyers de ces lieux.", bridges)
        + group("Cloisons", "Vise les fissures lumineuses de près et porte un coup lourd.", walls);
    }
    if (dom.streetCount && dom.streetList && snapshot.streets) {
      const streets = snapshot.streets;
      const jobs = streets.reduce((n, s) => n + Number(s.day) + Number(s.night), 0);
      const safe = streets.filter(s => s.protected).length;
      const carts = Object.values(snapshot.convoys || {});
      const departed = carts.filter(c => c.state === "safe").length;
      const shipped = carts.filter(c => c.trade?.sent).length;
      const fairs = new Set(carts.map(c => c.trade?.fair).filter(Boolean));
      const load = carts.find(c => c.trade?.action === "return")?.trade;
      dom.streetCount.textContent = `Vie des rues · Services ${jobs}/${streets.length * 2} · Abris ${safe}/${streets.length}`;
      const explain = "<p>Aide les équipes de jour (5 h – 17 h) et de nuit (17 h – 5 h). Préviens ensuite le responsable. Lors des intempéries, rejoins le losange orange et fixe chaque attache depuis le sol.</p>";
      const guide = snapshot.convoys ? `<p>Convois repartis · ${departed}/${streets.length}. Au repère rose, aide le voyageur puis suis le marquage au sol. La prime est de 20 mon.</p>` : "";
      const contracts = carts.some(c => c.trade) ? `
        <p><strong>Commerce · ${shipped}/${carts.length} · Foires · ${fairs.size}/7</strong></p>
        ${load ? `<p>En transit · ${escapeHtml(load.goods)} → ${escapeHtml(load.buyer)}, ${escapeHtml(load.place)} · ${load.price} mon. Retour possible chez ${escapeHtml(load.name)} pour ${load.cost} mon.</p>` : ""}
        <p>Un lot à la fois. Après le dépannage, rejoins le chariot doré. Vérifie le prix puis confirme ou éloigne-toi. Livre au chariot turquoise. Aide d’abord son conducteur si nécessaire.</p>
        <small>Chaque livraison réduit le prochain prix d’achat de 3 mon chez le destinataire. Expédie tous les lots d’un acte pour ouvrir sa foire et gagner 30 mon de plus.</small>
        ${[...fairs].map(fair => {
          const item = carts.find(c => c.trade.fair === fair).trade.special;
          return `<p>${escapeHtml(fair)} · ${item ? escapeHtml(item.label) + " · " + item.fee + " mon · Un lot partagé par tous les convois de l’acte" : "Stock épuisé"}</p>`;
        }).join("")}` : "";
      dom.streetList.innerHTML = explain + guide + contracts + streets.map(s => {
        const status = s.protected ? "Abri consolidé" : s.ready ? "Prévenir " + s.host
          : s.step ? s.hazard + " · Attache " + s.step + "/" + s.anchors
          : s.day || s.night ? "Risque local · " + s.hazard : "Aider une équipe";
        const team = s.day && s.night ? "Jour et nuit" : s.day ? "Jour" : s.night ? "Nuit" : "Aucune relève";
        const c = snapshot.convoys?.[s.id];
        const convoy = c ? `<p>${escapeHtml(c.name)} · ${escapeHtml(c.goods)} · ${c.state === "safe"
          ? "En route" : c.state === "waiting" ? "Halte" : "Aide en cours"}</p>` : "";
        const q = c?.contract;
        const job = q && (c.trade.sent ? "Livré à " + q.buyer
          : c.trade.action === "return" ? "En route vers " + q.buyer
          : `${q.purchase} mon → ${q.buyer} · ${q.place} · ${q.price} mon`);
        const trade = q ? `<small>${escapeHtml(job)}${c.trade.incoming ? " · Reçu de " + escapeHtml(q.supply) : ""}</small>` : "";
        return `<h4>${roman(s.act)} · ${escapeHtml(s.name)}</h4><p>${escapeHtml(s.title)} · ${escapeHtml(s.host)}</p>
          <small>${team} · ${escapeHtml(status)}</small>${convoy}${trade}`;
      }).join("");
    }
    const mail = snapshot.mail || [];
    if (dom.errandCount && dom.errandList) {
      const done = mail.filter(m => m.state === "delivered").length;
      const active = mail.filter(m => m.state === "carrying").length;
      dom.errandCount.textContent = `Courrier des voyageurs · ${done}/${mail.length} livré${done > 1 ? "s" : ""} · ${active} en route`;
      dom.errandList.innerHTML = mail.map((m, i) => {
        const status = m.state === "delivered" ? "Livré à " + m.to
          : m.state === "carrying" ? "En route vers " + m.to : "Parler à " + m.from;
        return `<h4>${roman(i + 1)} · ${escapeHtml(m.item)} · ${m.fee} mon</h4>
          <p>${escapeHtml(status)}</p>
          <small>${m.sold ? "Stock épuisé" : "Marché"} · ${escapeHtml(m.market)}</small>`;
      }).join("");
    }
    dom.questList.innerHTML = snapshot.quests.map((quest) => {
      const state = quest.state || {};
      const status = state.status || "available";
      const target = Math.max(1, Number(state.target || quest.target) || 1);
      const progress = Math.min(target, Math.max(0, Number(state.progress) || 0));
      let action = "";
      if (status === "available") {
        action = `<button class="pixel-button compact" data-campaign-action="accept-quest" data-campaign-id="${escapeHtml(quest.id)}" type="button">ACCEPTER</button>`;
      } else if (status === "ready") {
        action = `<button class="pixel-button primary compact" data-campaign-action="claim-quest" data-campaign-id="${escapeHtml(quest.id)}" type="button">RÉCUPÉRER</button>`;
      }
      return `
        <article class="campaign-quest" data-status="${escapeHtml(status)}">
          <header><b>${escapeHtml(quest.title)}</b><span>${escapeHtml(statusLabels[status] || status)}</span></header>
          <p>${escapeHtml(quest.description)}</p>
          <div class="campaign-quest-progress" role="progressbar" aria-label="${escapeHtml(quest.title)}" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${progress}">
            <i style="width:${progress / target * 100}%"></i>
          </div>
          <footer><small>${progress}/${target} · ${escapeHtml(rewardLabel(quest.reward))}</small>${action}</footer>
        </article>
      `;
    }).join("");
  }

  function renderFacilities(snapshot) {
    const definitions = game.hubFacilities?.() || {};
    const effects = snapshot.contaminationEffects;
    const benefits = effects && snapshot.hub?.facilities?.forge ? {
      forge: `Rang maximal +${snapshot.hub.facilities.forge.level}`,
      dojo: `Maîtrise ×${effects.masteryGainMultiplier.toLocaleString("fr-FR")}`,
      infirmary: `Foyer +${effects.checkpointHealing} PV · Repos −${effects.restPurification} de souillure`,
      shrine: `Foyer −${effects.checkpointPurification} de souillure · Contamination −${(100 * (1 - effects.contaminationGainMultiplier)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`,
    } : {};
    dom.facilityList.innerHTML = Object.entries(definitions).map(([id, facility]) => {
      const state = snapshot.hub?.facilities?.[id] || { level: 1 };
      const level = Number(state.level) || 1;
      const maxed = level >= 5;
      const cost = facility.baseCost * level;
      return `
        <article class="campaign-facility">
          <p><b>${escapeHtml(facility.label)}</b><small>${escapeHtml(benefits[id] || facility.description)}</small></p>
          <span>NIV. ${level}</span>
          <button
            class="pixel-button compact"
            data-campaign-action="upgrade-facility"
            data-campaign-id="${escapeHtml(id)}"
            type="button"
            ${maxed || !snapshot.refugeServicesAvailable ? "disabled" : ""}
          >${maxed ? "MAX" : `${cost} ${facility.currencyId === "yomiAsh" ? "CENDRES" : escapeHtml(facility.currencyId).toUpperCase()}`}</button>
        </article>
      `;
    }).join("");
  }

  function setStatus(message, tone = "neutral") {
    dom.status.textContent = message;
    dom.status.dataset.tone = tone;
  }

  function render(snapshot = game.campaignSnapshot()) {
    if (!snapshot) return false;
    dom.actLabel.textContent = `ACTE ${roman(snapshot.area?.actOrder || 1)}`;
    dom.zoneLabel.textContent = snapshot.area?.label || snapshot.area?.zoneId || "Route de Kai";
    dom.mon.textContent = Number(snapshot.currencies?.mon) || 0;
    dom.tamahagane.textContent = Number(snapshot.currencies?.tamahagane) || 0;
    dom.yomiAsh.textContent = Number(snapshot.currencies?.yomiAsh) || 0;
    dom.supplies.textContent = Number(snapshot.hub?.supplies) || 0;
    dom.contamination.textContent = `${Math.round(Number(snapshot.contamination) || 0)} %`;
    dom.hubLevel.textContent = Number(snapshot.hub?.level) || 1;
    const residents = (snapshot.hub?.residents || []).map((id) => residentLabels[id] || id);
    const rescues = [
      ["obj-bamboo-rescue-scout", "Éclaireur de Shigure"],
      ["obj-fields-defend-farmers", "Familles de Tsuru"],
      ["obj-cyber-free-memory-monks", "Moines-mémoires"],
    ];
    for (const [id, label] of rescues) {
      if (snapshot.campaign?.completedObjectiveIds?.includes(id)) residents.push(label);
    }
    dom.residents.textContent = residents.join(" · ");
    dom.activeWeapon.textContent = snapshot.activeWeapon?.name || snapshot.activeWeapon?.id || "Kurokage";
    dom.weaponRank.textContent = `RANG +${Number(snapshot.activeWeapon?.upgradeLevel) || 0}`;
    if (dom.rest) dom.rest.disabled = !snapshot.refugeServicesAvailable || !snapshot.restUseful || !snapshot.hub.supplies;
    if (dom.resupply) {
      const { quantity, cost } = snapshot.resupply;
      dom.resupply.disabled = !snapshot.refugeServicesAvailable || !quantity || snapshot.currencies.mon < cost;
      dom.resupply.textContent = quantity ? `MUNITIONS +${quantity} · ${cost} MON` : "MUNITIONS AU MAXIMUM";
    }
    if (dom.weaponUpgrade) {
      const rank = snapshot.activeWeapon?.upgradeLevel || 0;
      const limited = rank >= (snapshot.hub?.facilities?.forge?.level || 1);
      dom.weaponUpgrade.disabled = !snapshot.refugeServicesAvailable || limited;
      dom.weaponUpgrade.textContent = rank >= 5 ? "RANG MAXIMAL"
        : limited ? `FORGE NIV. ${rank + 1} REQUISE`
        : `AMÉLIORER · ${1 + rank * 2} TAMAHAGANE`;
    }
    dom.saveTitle.textContent = snapshot.save?.persistent ? "CHRONIQUE SAUVEGARDÉE" : "SESSION TEMPORAIRE";
    dom.saveIndicator.dataset.state = snapshot.save?.persistent ? "persistent" : "memory";
    dom.saveLabel.textContent = snapshot.save?.recoverySource === "backup"
      ? "Copie de secours restaurée"
      : (snapshot.save?.persistent ? "Sauvegarde locale principale + secours" : "Session mémoire uniquement");
    renderCompletion(snapshot);
    renderTravel(snapshot);
    renderDuels(snapshot.duels);
    renderActs(snapshot);
    renderObjectives(snapshot);
    renderQuests(snapshot);
    renderFacilities(snapshot);
    return true;
  }

  function resultMessage(action, result) {
    if (result?.ok) {
      if (action === "rest") return "Akio est soigné. La souillure recule et une provision a été consommée.";
      if (action === "resupply") return `Munitions +${result.quantity} pour ${result.cost} mon. L’arme de tir est chargée.`;
      if (action === "upgrade-weapon") return `Arme renforcée au rang +${result.level}. Les dégâts et la posture progressent.`;
      if (action === "upgrade-facility") return "Le refuge s’agrandit. Le service amélioré est actif immédiatement.";
      if (action === "accept-quest") return "Contrat accepté et ajouté au journal actif.";
      if (action === "claim-quest") return "Récompense versée au refuge et déblocage appliqué.";
      return "Chronique mise à jour.";
    }
    const reasons = {
      route: "Voyage indisponible. Vérifiez que les deux foyers sont sécurisés.",
      supplies: "Il manque une provision pour se reposer.",
      duel: "Le défi se lance depuis une zone 2D, une fois les personnages chargés.",
      funds: "Ressources insuffisantes pour cet achat.",
      full: "Réserve déjà pleine. Aucune ressource dépensée.",
      forge: "Améliorez d’abord la forge pour dépasser ce rang.",
      max: "Cette amélioration a atteint son rang maximal.",
      state: "Cette action n’est pas disponible dans l’état actuel du contrat.",
      storage: "La sauvegarde persistante est indisponible ; aucune ressource n’a été consommée.",
      combat: "Les services du refuge sont disponibles après avoir sécurisé un foyer, hors combat.",
    };
    return reasons[result?.reason] || "Action impossible pour le moment.";
  }

  screen.addEventListener("click", (event) => {
    if (event.target.closest("[data-refuge-dojo]")) {
      game.openLoadout();
      return;
    }
    const order = event.target.closest("[data-journal-act]")?.dataset.journalAct;
    if (order) {
      const heading = document.getElementById("journal-act-" + order);
      if (!heading) return;
      dom.fragmentList.closest("details").open = true;
      heading.focus({ preventScroll: true });
      // Sur téléphone le panneau entier défile. Sur bureau, seule la
      // colonne du journal défile. Tenir compte du changement de format.
      const showHeading = () => {
        if (document.activeElement !== heading) return;
        const column = heading.closest(".campaign-quests");
        const pane = column.scrollHeight > column.clientHeight ? column : column.closest(".campaign-layout");
        pane.scrollTop += heading.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
      };
      showHeading();
      requestAnimationFrame(showHeading);
      return;
    }
    const button = event.target.closest("[data-campaign-action]");
    if (!button || button.disabled) return;
    const action = button.dataset.campaignAction;
    const id = button.dataset.campaignId || "";
    const result = game.campaignAction(action, id);
    if (action === "duel" && result?.ok) return;
    setStatus(resultMessage(action, result), result?.ok ? "success" : "error");
  });

  screen.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focusable = [...screen.querySelectorAll(
      'summary, button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    )].filter((element) => !element.hidden && element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  global.addEventListener("yomi:campaign-updated", (event) => {
    render(event.detail?.snapshot);
    if (event.detail?.action === "duel-result") {
      const { id, rush } = event.detail.result;
      const hall = focusTrial(rush ? "procession" : id);
      if (!hall) return;
      const label = hall.querySelector('[role="status"]');
      setStatus(label.textContent, event.detail.result.outcome === "won" ? "success" : "neutral");
    }
  });
  global.addEventListener("yomi:save-updated", () => {
    if (screen.classList.contains("active")) render();
  });

  global.KageCampaignUI = Object.freeze({
    render,
    snapshot: () => game.campaignSnapshot(),
  });
})(window);
