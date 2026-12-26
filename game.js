/*
 * YOMI NO KAGE — moteur Canvas sans dépendance.
 * Les deux perspectives partagent les mêmes statistiques de mission. La vue
 * latérale gère gravité/plateformes, la vue subjective utilise un raycaster.
 */
(function bootYomiNoKage() {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  // Le gameplay reste en coordonnées logiques 640x360. Le backing store est
  // deux fois plus grand afin que les nouvelles planches d'Akio soient
  // affichées pixel pour pixel, sans réduction suivie d'un agrandissement CSS.
  const W = 640;
  const H = 360;
  const RENDER_SCALE_X = Math.max(1, canvas.width / W);
  const RENDER_SCALE_Y = Math.max(1, canvas.height / H);
  ctx.setTransform(RENDER_SCALE_X, 0, 0, RENDER_SCALE_Y, 0, 0);
  const TAU = Math.PI * 2;
  const FOV = Math.PI / 3;
  const ASSET_VERSION = "decors-v6";
  const REQUIRED_LEVEL_SCHEMA = 2;
  const REQUIRED_LEVEL_BUILD_ID = "20260719-complete-campaign-v2";
  const ALLOW_LEGACY_LAYOUT = typeof location !== "undefined"
    && new URLSearchParams(location.search).get("legacy-layout") === "1";
  const ENVIRONMENT_PREVIEW_INDICES = Object.freeze({
    contemporary: 3,
    cyberpunk: 4,
    forest: 5,
    fields: 6,
  });
  let previewEnvironmentIndex = null;
  const levelContract = typeof window !== "undefined" ? window.KageLevels : null;
  const levelContractValid = Boolean(
    levelContract
    && levelContract.schema === REQUIRED_LEVEL_SCHEMA
    && levelContract.buildId === REQUIRED_LEVEL_BUILD_ID
    && levelContract.areas?.[levelContract.startAreaId],
  );
  if (!levelContractValid && !ALLOW_LEGACY_LAYOUT) {
    document.body.dataset.levelDataError = "incompatible";
    const panel = document.createElement("div");
    panel.id = "level-data-error";
    panel.textContent = "DONNÉES DE NIVEAU INCOMPATIBLES — rechargez Yomi no Kage";
    Object.assign(panel.style, {
      position: "fixed",
      inset: "0",
      zIndex: "99999",
      display: "grid",
      placeItems: "center",
      padding: "24px",
      color: "#f2d6a2",
      background: "#090a0f",
      font: "700 16px monospace",
      textAlign: "center",
    });
    document.body.appendChild(panel);
    throw new Error(
      `KageLevels ${REQUIRED_LEVEL_BUILD_ID} requis; `
      + `reçu ${levelContract?.buildId || "absent"}`,
    );
  }
  document.body.dataset.levelBuildId = levelContract?.buildId || "legacy-explicit";
  const PLAYER_ATTACK_DURATION = 0.34;
  const PLAYER_ATTACK_ACTIVE_AT = 0.38;
  const PLAYER_HURT_DURATION = 0.72;
  const PLAYER_DEATH_DURATION = 0.9;
  const ENEMY_HURT_DURATION = 0.34;
  const ENEMY_DEATH_DURATION = 0.78;
  const PLAYER_COMBO_WINDOW = 0.72;
  const PLAYER_COMBO_BUFFER = 0.13;
  const WEAPON_PHASE_DURATION = 0.24;
  const PLAYER_GUARD_BREAK_DURATION = 0.62;
  const PLAYER_INTERACTION_DURATION = 0.48;
  const LIGHT_ATTACK_POSES = ["attack", "combo2", "combo3"];
  const ATTACK_POSES = [...LIGHT_ATTACK_POSES, "counter", "heavy"];
  // Taille, remontée, estoc et frappe verticale. L'ordre des gestes
  // dépend du maniement, les dégâts et l'instant de contact restent ceux du coup.
  const COMBO_POSES = {
    katana: LIGHT_ATTACK_POSES,
    shortBlade: ["combo2", "attack", "combo3"],
    polearm: ["combo3", "combo2", "heavy"],
    staff: ["combo2", "combo3", "heavy"],
    heavy: ["heavy", "attack", "combo2"],
    flexible: ["attack", "combo2", "heavy"],
    fan: ["combo2", "combo3", "attack"],
    throwing: ["combo3", "attack", "combo2"],
  };
  const DIFFICULTIES = {
    story:    { damage: 0.70, recovery: 1.20, parry: 0.25 },
    standard: { damage: 1,    recovery: 1,    parry: 0.18 },
    veteran:  { damage: 1.25, recovery: 0.90, parry: 0.13 },
  };
  let campaignDifficulty = "standard";

  // Les records du refuge sont comparables quel que soit le profil choisi.
  function combatRules() {
    return game.duel ? DIFFICULTIES.standard : DIFFICULTIES[campaignDifficulty];
  }
  const PLAYER_GUARD_DURATION = 0.48;
  const PLAYER_PARRY_REACTION = 0.26;
  const PLAYER_COUNTER_WINDOW = 0.72;
  const PLAYER_LANDING_DURATION = 0.14;
  const CLIMB_DURATION = 0.36;
  const CHARGE_TIME = 0.65;
  const CHARGE_KI = 8;
  const PLAYER_DODGE_DURATION = 0.32;
  const PLAYER_DODGE_COOLDOWN = 0.72;
  const PLAYER_GUARD_POSTURE_MAX = 100;
  const CAMPAIGN_RANK_S_MAX_SECONDS = 3 * 60 * 60;
  const SIDE_ANIMATION_CACHE_LIMIT = 24;
  const FPS_ANIMATION_CACHE_LIMIT = 18;
  const FPS_WEAPON_ANIMATION_CACHE_LIMIT = 10;
  const FPS_ENEMY_DIRECTIONS = Object.freeze([
    "front",
    "front-left",
    "left",
    "back-left",
    "back",
    "back-right",
    "right",
    "front-right",
  ]);
  const ENEMY_HURT_RENDER_SCALE = 0.92;
  const SIDE_ENEMY_BASELINE_OFFSET = 4;
  const SIDE_GROUND_Y = 300;
  const SIDE_GROUND_DEPTH = 60;
  const SIDE_GROUND_VISUAL_OVERLAP = 1;
  const SIDE_WALK_DISTANCE_PER_FRAME = 64 / 6;
  const FPS_TOUCH_LOOK_SENSITIVITY = 0.0045;
  // Les lames sources vont de la tsuka vers la pointe, de gauche à droite.
  // Cette correction les fait monter légèrement vers la droite depuis les
  // mains, au lieu de les faire repartir derrière l'avant-bras gauche.
  const FPS_KATANA_HAND_ALIGNMENT = 1.06;
  const KATANA_IDS = [
    "01-kurokage", "02-shogun-no-in", "03-hinezumi", "04-shirogane", "05-yomibane",
    "06-kegare-kiri", "07-takekaze", "08-raijin-no-tsume", "09-akatsuki", "10-mujo",
  ];
  const ALLEY_WALL_IDS = Object.freeze([
    "mur-platre-intact",
    "mur-platre-fume",
    "mur-platre-lattis",
    "mur-cedre-brule",
    "mur-planches-pluie",
    "mur-kura-bas",
    "mur-kura-haut",
    "mur-porte-service",
    "mur-fenetre-barreaux",
    "mur-volets-pluie",
    "angle-ruelle-rentrant",
    "angle-ruelle-sortant",
    "mur-gouttiere-chaine",
    "mur-auvent-brise",
    "mur-alcove-vide",
    "mur-quarantaine",
    "mur-racines-yomi",
    "mur-breche-effondree",
    "mur-pierre-jokamachi",
    "mur-echoppe-brulee",
  ]);
  // Recadrages de secours calculés sur la composante opaque principale des
  // vingt modules. Ils rendent l'ancrage identique sous file://, où Chrome
  // peut interdire getImageData() sur un bitmap local.
  const ALLEY_WALL_GROUND_BOUNDS = Object.freeze({
    "angle-ruelle-rentrant": [3, 3, 221, 188],
    "angle-ruelle-sortant": [5, 4, 222, 188],
    "mur-alcove-vide": [0, 3, 244, 183],
    "mur-auvent-brise": [3, 3, 256, 189],
    "mur-breche-effondree": [3, 0, 244, 176],
    "mur-cedre-brule": [3, 3, 246, 179],
    "mur-echoppe-brulee": [0, 0, 246, 176],
    "mur-fenetre-barreaux": [3, 3, 247, 179],
    "mur-gouttiere-chaine": [5, 3, 241, 189],
    "mur-kura-bas": [3, 3, 237, 150],
    "mur-kura-haut": [3, 3, 253, 201],
    "mur-pierre-jokamachi": [3, 0, 256, 175],
    "mur-planches-pluie": [0, 3, 244, 179],
    "mur-platre-fume": [3, 3, 250, 179],
    "mur-platre-intact": [3, 3, 226, 180],
    "mur-platre-lattis": [3, 3, 236, 179],
    "mur-porte-service": [3, 3, 238, 180],
    "mur-quarantaine": [3, 0, 226, 176],
    "mur-racines-yomi": [3, 0, 242, 178],
    "mur-volets-pluie": [0, 3, 244, 179],
  });
  const KATANA_NAMES = [
    "KUROKAGE", "SHOGUN NO IN", "HINEZUMI", "SHIROGANE", "YOMIBANE",
    "KEGARE-KIRI", "TAKEKAZE", "RAIJIN NO TSUME", "AKATSUKI", "MUJO",
  ];
  const KATANA_WEAPON_META = [
    { anchor: [0.26, 0.52], sideRotation: -0.58, fpsRotation: -0.86 },
    { anchor: [0.26, 0.52], sideRotation: -0.54, fpsRotation: -0.82 },
    { anchor: [0.26, 0.52], sideRotation: -0.52, fpsRotation: -0.8 },
    { anchor: [0.26, 0.52], sideRotation: -0.56, fpsRotation: -0.84 },
    { anchor: [0.26, 0.52], sideRotation: -0.56, fpsRotation: -0.84 },
    { anchor: [0.26, 0.52], sideRotation: -0.6, fpsRotation: -0.88 },
    { anchor: [0.26, 0.52], sideRotation: -0.55, fpsRotation: -0.83 },
    { anchor: [0.26, 0.52], sideRotation: -0.54, fpsRotation: -0.82 },
    { anchor: [0.26, 0.52], sideRotation: -0.62, fpsRotation: -0.9 },
    { anchor: [0.26, 0.52], sideRotation: -0.55, fpsRotation: -0.83 },
  ];
  const FALLBACK_LOADOUT = Object.freeze({
    primary: KATANA_IDS[0],
    secondary: KATANA_IDS[1],
    ranged: "ofuda-purification",
    armor: "do-maru-voyage",
    charm: "omamori-ombre",
    technique: "iai-kage",
  });
  const PLAYER_WEAPON_RENDER_PROFILES = {
    katana: { sideScale: 1, sideRotation: 0, fpsScale: 1, fpsRotation: 0 },
    blade: { sideScale: 0.96, sideRotation: 0.03, fpsScale: 0.96, fpsRotation: 0.02 },
    shortBlade: { sideScale: 0.76, sideRotation: 0.08, fpsScale: 0.78, fpsRotation: 0.08 },
    polearm: { sideScale: 1.34, sideRotation: -0.14, fpsScale: 1.2, fpsRotation: -0.18 },
    heavy: { sideScale: 1.12, sideRotation: 0.08, fpsScale: 1.08, fpsRotation: 0.1 },
    staff: { sideScale: 1.24, sideRotation: -0.12, fpsScale: 1.12, fpsRotation: -0.12 },
    flexible: { sideScale: 0.94, sideRotation: 0.04, fpsScale: 0.92, fpsRotation: 0.06 },
    bow: { sideScale: 1.18, sideRotation: -0.38, fpsScale: 1.08, fpsRotation: -0.34 },
    firearm: { sideScale: 1.16, sideRotation: -0.26, fpsScale: 1.12, fpsRotation: -0.22 },
    throwing: { sideScale: 0.7, sideRotation: 0.12, fpsScale: 0.74, fpsRotation: 0.12 },
    fan: { sideScale: 0.74, sideRotation: 0.04, fpsScale: 0.78, fpsRotation: 0.05 },
    capture: { sideScale: 1.26, sideRotation: -0.12, fpsScale: 1.12, fpsRotation: -0.12 },
  };
  const PLAYER_WEAPON_POSE_OFFSETS = Object.freeze({
    side: Object.freeze({
      katana: 0,
      blade: 0,
      shortBlade: 0.12,
      polearm: -0.08,
      heavy: 0.08,
      staff: -0.04,
      flexible: 0,
      bow: -0.78,
      firearm: 0.44,
      throwing: 0.38,
      fan: 0.22,
      capture: -0.08,
    }),
    fps: Object.freeze({
      katana: 0,
      blade: 0,
      shortBlade: 0.18,
      polearm: 0.08,
      heavy: 0.3,
      staff: 0.08,
      flexible: 0,
      bow: -0.16,
      firearm: 1.02,
      throwing: 0.88,
      fan: 0.82,
      capture: 0.08,
    }),
  });
  const ENEMY_WEAPON_PRESENTATION = Object.freeze({
    blade: Object.freeze({ anchor: [0.13, 0.84], rotation: 0, scale: 1 }),
    short: Object.freeze({ anchor: [0.16, 0.8], rotation: 0.12, scale: 0.76 }),
    pole: Object.freeze({ anchor: [0.1, 0.88], rotation: -0.08, scale: 1.18 }),
    heavy: Object.freeze({ anchor: [0.12, 0.88], rotation: 0.08, scale: 1.05 }),
    chain: Object.freeze({ anchor: [0.18, 0.72], rotation: 0, scale: 0.94 }),
    guard: Object.freeze({ anchor: [0.5, 0.86], rotation: 0.18, scale: 0.82 }),
    fan: Object.freeze({ anchor: [0.5, 0.9], rotation: 0.2, scale: 0.82 }),
  });
  const ENEMY_FPS_DIRECTIONAL_WEAPON = Object.freeze({
    front: Object.freeze({ x: 0.2, y: 0.08, rotation: 0, scale: 0.84 }),
    back: Object.freeze({ x: 0.16, y: 0.04, rotation: 0.1, scale: 0.82 }),
    left: Object.freeze({ x: 0, y: 0, rotation: 0, scale: 1 }),
    right: Object.freeze({ x: 0, y: 0, rotation: 0, scale: 1 }),
  });
  const AKA_USHI_YOKE = "joug-tranchant-aka-ushi";

  function fallbackWeaponEntry(id) {
    const katanaIndex = KATANA_IDS.indexOf(String(id));
    if (katanaIndex >= 0) {
      return {
        id: KATANA_IDS[katanaIndex],
        name: KATANA_NAMES[katanaIndex],
        family: "katana",
        animationProfile: "katana",
        sprite: `assets/modular/fps/player/akio/weapons/${KATANA_IDS[katanaIndex]}/weapon.png`,
        stats: {
          power: 58,
          speed: 62,
          reach: 58,
          kiCost: 12,
          posture: 52,
          armorPenetration: 18,
        },
      };
    }
    return null;
  }

  function arsenalWeapons() {
    return Array.isArray(window.KageArsenal?.weapons)
      ? window.KageArsenal.weapons
      : KATANA_IDS.map(fallbackWeaponEntry);
  }

  function arsenalWeaponById(id) {
    if (typeof window.KageArsenal?.weaponById === "function") {
      const result = window.KageArsenal.weaponById(id);
      if (result) return result;
    }
    return arsenalWeapons().find((weapon) => weapon.id === id)
      || fallbackWeaponEntry(id)
      || null;
  }

  function normalizePlayerLoadout(candidate = {}) {
    const defaults = window.KageArsenal?.defaultLoadout
      || window.KageArsenal?.defaults?.loadout
      || FALLBACK_LOADOUT;
    const requested = { ...FALLBACK_LOADOUT, ...defaults, ...(candidate || {}) };
    const meleeFallback = arsenalWeaponById(FALLBACK_LOADOUT.primary)?.id || KATANA_IDS[0];
    const normalizeWeaponSlot = (id, fallback) =>
      arsenalWeaponById(id)?.id || arsenalWeaponById(fallback)?.id || meleeFallback;
    return {
      primary: normalizeWeaponSlot(requested.primary, meleeFallback),
      secondary: normalizeWeaponSlot(requested.secondary, requested.primary),
      ranged: arsenalWeaponById(requested.ranged)?.id || requested.ranged || "ofuda-purification",
      armor: requested.armor || FALLBACK_LOADOUT.armor,
      charm: requested.charm || requested.omamori?.[0] || FALLBACK_LOADOUT.charm,
      omamori: Array.isArray(requested.omamori)
        ? requested.omamori.slice(0, 2)
        : [requested.charm || FALLBACK_LOADOUT.charm],
      technique: requested.technique || FALLBACK_LOADOUT.technique,
      quickItems: Array.isArray(requested.quickItems)
        ? requested.quickItems.slice(0, 2)
        : ["ofuda-purification", "yomogi"],
    };
  }

  function persistedPlayerLoadout() {
    try {
      if (typeof window.KageSave?.getLoadout === "function") {
        return normalizePlayerLoadout(window.KageSave.getLoadout());
      }
      if (typeof window.KageSave?.load === "function") {
        return normalizePlayerLoadout(window.KageSave.load()?.loadout);
      }
    } catch (_) {
      // Une partie locale ou un navigateur privé restent jouables sans save.
    }
    return normalizePlayerLoadout();
  }

  function persistedGameSettings() {
    try {
      const settings = window.KageSave?.load?.()?.settings || {};
      return {
        reducedMotion: Boolean(settings.reducedMotion),
        screenShake: settings.screenShake !== false,
      };
    } catch (_) {
      return { reducedMotion: false, screenShake: true };
    }
  }

  function persistedCampaignCompatibilityMode() {
    try {
      if (typeof window.KageSave?.load !== "function") return true;
      return window.KageSave?.load?.()?.campaign?.compatibilityMode === true;
    } catch (_) {
      return false;
    }
  }

  function persistedAmmoMap() {
    try {
      const ammo = window.KageSave?.load?.()?.ammo;
      if (ammo && typeof ammo === "object") return { ...ammo };
    } catch (_) {
      // La réserve locale reste facultative.
    }
    return {
      ofuda: 8,
      kunai: 8,
      shuriken: 16,
      boShuriken: 12,
      makibishi: 5,
      uchine: 5,
      ya: 28,
      tamade: 10,
    };
  }

  function rangedAmmoType(weapon) {
    return String(weapon?.ammoType || "ofuda");
  }

  function rangedAmmoCapacity(weapon) {
    return Math.max(1, Number(weapon?.maxAmmo || 12));
  }

  // Les deux arcs partagent leurs flèches et les armes à feu leurs balles.
  // Une arme de moindre capacité ne détruit pas le surplus déjà acquis.
  function changeAmmo(amount, weapon = currentRangedWeapon()) {
    const type = rangedAmmoType(weapon);
    const capacity = rangedAmmoCapacity(weapon);
    const stock = game.ammoByType[type] ?? game.ammo;
    if (!amount || (amount > 0 && stock >= capacity)) return 0;
    game.ammoByType[type] = clamp(stock + amount, 0, Math.max(stock, capacity));
    game.ammo = Math.min(capacity, game.ammoByType[type]);
    return game.ammoByType[type] - stock;
  }

  function persistAmmoMap() {
    if (game.duel) return;
    try {
      const profile = window.KageSave?.load?.();
      if (!profile || !game?.ammoByType) return;
      profile.ammo = { ...profile.ammo, ...game.ammoByType };
      window.KageSave.save(profile);
    } catch (_) {
      // Une session privée conserve la réserve uniquement en mémoire de jeu.
    }
  }

  const QUEST_DEFINITIONS = Object.freeze([
    Object.freeze({
      id: "contract-road-cleansing",
      title: "Nettoyer la route des cendres",
      description: "Abattez 8 infectés sur les routes de Kai.",
      event: "kill",
      target: 8,
      reward: Object.freeze({ mon: 180, tamahagane: 2, reputation: 25 }),
    }),
    Object.freeze({
      id: "contract-cartographer",
      title: "Cartographier les passages",
      description: "Découvrez 4 zones distinctes et revenez au refuge.",
      event: "visit",
      target: 4,
      reward: Object.freeze({
        mon: 180,
        yomiAsh: 1,
        supplies: 3,
        unlockWeapon: "hira-shuriken",
      }),
    }),
    Object.freeze({
      id: "contract-broken-yoke",
      title: "Le joug du bœuf rouge",
      description: "Brisez l’équipement d’Aka-Ushi puis terrassez-le.",
      event: "boss",
      target: 1,
      targetId: "giant-02-aka-ushi",
      reward: Object.freeze({
        tamahagane: 4,
        yomiAsh: 3,
        unlockWeapon: "naginata-lourde",
      }),
    }),
    Object.freeze({
      id: "contract-across-time",
      title: "Échos à travers les siècles",
      description: "Atteignez une zone du Japon contemporain ou de Neo-Edo.",
      event: "era",
      target: 1,
      reward: Object.freeze({
        mon: 420,
        tamahagane: 2,
        yomiAsh: 5,
        supplies: 2,
        reputation: 75,
      }),
    }),
  ]);

  const HUB_FACILITIES = Object.freeze({
    forge: Object.freeze({
      label: "Forge de Masanori",
      description: "Augmente le rang maximal d’amélioration des armes.",
      currencyId: "tamahagane",
      baseCost: 2,
    }),
    infirmary: Object.freeze({
      label: "Infirmerie de Chiyo",
      description: "Renforce les soins et réduit la contamination au repos.",
      currencyId: "mon",
      baseCost: 70,
    }),
    dojo: Object.freeze({
      label: "Dōjō des éclaireurs",
      description: "Accélère la maîtrise gagnée avec les armes équipées.",
      currencyId: "mon",
      baseCost: 95,
    }),
    shrine: Object.freeze({
      label: "Sanctuaire des sceaux",
      description: "Améliore la purification de la souillure du Yomi.",
      currencyId: "yomiAsh",
      baseCost: 2,
    }),
  });
  const CAMPAIGN_INTERACTION_OBJECTIVE_TYPES = Object.freeze([
    "breach",
    "defense",
    "destroy-nodes",
    "investigate",
    "purify",
    "refuge",
    "rescue",
    "retrieval",
    "upgrade",
    "world-state",
    "interact",
    "activate",
    "open",
  ]);

  function persistedWeaponUpgradeLevel(weaponId) {
    try {
      return clamp(
        Number(window.KageSave?.load?.()?.mastery?.upgradeLevels?.[weaponId]) || 0,
        0,
        5,
      );
    } catch (_) {
      return 0;
    }
  }

  function persistedContamination() {
    try {
      return clamp(Number(window.KageSave?.load?.()?.contamination) || 0, 0, 100);
    } catch (_) {
      return 0;
    }
  }

  function hubFacilityLevel(facilityId, profile = null) {
    const source = profile || (() => {
      try { return window.KageSave?.load?.() || {}; } catch (_) { return {}; }
    })();
    return clamp(
      Math.round(Number(source.hub?.facilities?.[facilityId]?.level) || 1),
      1,
      5,
    );
  }

  function progressionServiceEffects(profile = null) {
    const source = profile || (() => {
      try { return window.KageSave?.load?.() || {}; } catch (_) { return {}; }
    })();
    const infirmaryLevel = hubFacilityLevel("infirmary", source);
    const dojoLevel = hubFacilityLevel("dojo", source);
    const shrineLevel = hubFacilityLevel("shrine", source);
    return {
      infirmaryLevel,
      dojoLevel,
      shrineLevel,
      checkpointHealing: 12 + infirmaryLevel * 8,
      checkpointPurification: 1 + shrineLevel * 2,
      restPurification: 4 + infirmaryLevel * 4 + shrineLevel * 3,
      contaminationGainMultiplier: clamp(1 - shrineLevel * 0.075, 0.55, 0.925),
      masteryGainMultiplier: 1 + (dojoLevel - 1) * 0.25,
    };
  }

  function masteryGainForKill(baseXp, profile = null) {
    const effects = progressionServiceEffects(profile);
    return Math.max(
      1,
      Math.round(Math.max(0, Number(baseXp) || 0) * effects.masteryGainMultiplier),
    );
  }

  function applyContaminationFromHit(damage, source = {}) {
    if (game.duel) return 0;
    const isContaminatingHit = Boolean(
      source.attacker
      || source.source === "detached-equipment"
      || source.material === "spirit"
      || source.contaminating === true,
    );
    if (!isContaminatingHit || source.contaminating === false) return 0;
    try {
      const profile = window.KageSave?.load?.();
      if (!profile) return 0;
      const effects = progressionServiceEffects(profile);
      const actOrder = clamp(Number(currentSideArea()?.actOrder) || 1, 1, 7);
      const eraMultiplier = 1 + (actOrder - 1) * 0.035;
      const materialBonus = source.material === "spirit" ? 0.55 : 0;
      const gain = (0.6 + Math.max(0, Number(damage) || 0) * 0.055 + materialBonus)
        * effects.contaminationGainMultiplier
        * eraMultiplier;
      const previous = clamp(Number(profile.contamination) || 0, 0, 100);
      profile.contamination = clamp(previous + gain, 0, 100);
      game.contamination = profile.contamination;
      window.KageSave.save(profile);
      return profile.contamination - previous;
    } catch (_) {
      return 0;
    }
  }

  function contaminationStaminaRegenMultiplier() {
    return clamp(1 - clamp(Number(game?.contamination) || 0, 0, 100) * 0.004, 0.6, 1);
  }
  const SIDE_ENTRANCES = [
    {
      x: 900,
      approachX: 852,
      interactionRange: 58,
      collision: "passThrough",
      mission: 0,
      label: "SANCTUAIRE CONTAMINÉ",
      prompt: "E — FRANCHIR LE TORII",
    },
    {
      x: 2190,
      approachX: 2138,
      blockX: 2148,
      interactionRange: 66,
      collision: "solidDoor",
      mission: 1,
      label: "DONJON DE KUROKAWA",
      prompt: "E — OUVRIR LA PORTE",
    },
  ];
  const SIDE_PLATFORM_LAYOUTS = [
    [
      { x: 49, y: 254, w: 158, h: 8, visualHeight: 24, visual: false, owner: "minka-chaume-brulee", surface: "toit-maison-brulee" },
      { x: 226, y: 272, w: 58, h: 8, visualHeight: 24, visual: false, owner: "barriere-village", surface: "barriere" },
      { x: 318, y: 238, w: 64, h: 8, visualHeight: 24, visual: false, owner: "tour-guet-ouest", surface: "balcon-tour" },
      { x: 506, y: 258, w: 24, h: 8, visualHeight: 24, visual: false, owner: "tonneau-acces", surface: "tonneau" },
      { x: 541, y: 239, w: 164, h: 8, visualHeight: 24, visual: false, owner: "minka-tuiles-intacte", surface: "auvent-minka" },
      { x: 552, y: 210, w: 142, h: 8, visualHeight: 24, visual: false, owner: "minka-tuiles-intacte", surface: "toit-minka" },
      { x: 1013, y: 270, w: 52, h: 8, visualHeight: 24, visual: false, owner: "charrette-cassee", surface: "charrette" },
      { x: 1068, y: 231, w: 62, h: 8, visualHeight: 24, visual: false, owner: "kura-entrepot-riz", surface: "auvent-grange" },
      { x: 1072, y: 190, w: 126, h: 8, visualHeight: 24, visual: false, owner: "kura-entrepot-riz", surface: "toit-grange" },
      { x: 1385, y: 258, w: 48, h: 8, visualHeight: 24, visual: false, owner: "tas-paille", surface: "paille-basse" },
      { x: 1395, y: 225, w: 28, h: 8, visualHeight: 24, visual: false, owner: "tas-paille", surface: "paille-haute" },
      { x: 1775, y: 258, w: 28, h: 8, visualHeight: 24, visual: false, owner: "tonneau-quartier-brule", surface: "tonneau" },
      { x: 1820, y: 225, w: 150, h: 8, visualHeight: 24, visual: false, owner: "minka-est", surface: "toit-maison-brulee" },
      { x: 2178, y: 264, w: 82, h: 8, visualHeight: 32, tile: "step", surface: "marche-tour" },
      { x: 2258, y: 228, w: 68, h: 8, visualHeight: 24, visual: false, owner: "tour-guet-est", surface: "balcon-tour" },
    ],
    [
      { x: 1000, y: 222, w: 170, h: 8, visualHeight: 24, visual: false, owner: "tour-chateau", surface: "toit-tour-bas" },
      { x: 1015, y: 178, w: 145, h: 8, visualHeight: 24, visual: false, owner: "tour-chateau", surface: "toit-tour-milieu" },
      { x: 1030, y: 135, w: 115, h: 8, visualHeight: 24, visual: false, owner: "tour-chateau", surface: "toit-tour-haut" },
      { x: 1140, y: 286, w: 78, h: 8, visualHeight: 24, visual: false, owner: "escalier-bois", surface: "escalier-1" },
      { x: 1146, y: 270, w: 66, h: 8, visualHeight: 24, visual: false, owner: "escalier-bois", surface: "escalier-2" },
      { x: 1152, y: 254, w: 54, h: 8, visualHeight: 24, visual: false, owner: "escalier-bois", surface: "escalier-3" },
      { x: 1158, y: 238, w: 42, h: 8, visualHeight: 24, visual: false, owner: "escalier-bois", surface: "escalier-4" },
      { x: 1164, y: 222, w: 30, h: 8, visualHeight: 24, visual: false, owner: "escalier-bois", surface: "escalier-5" },
      { x: 1225, y: 264, w: 170, h: 8, visualHeight: 24, visual: false, owner: "mur-shoji", surface: "coursive-shoji" },
      { x: 1460, y: 258, w: 150, h: 8, visualHeight: 24, visual: false, owner: "alcove-tatami", surface: "estrade-tatami" },
      { x: 1715, y: 242, w: 145, h: 8, visualHeight: 30, tile: "roof", surface: "toit-porte-laquee" },
      { x: 1914, y: 234, w: 46, h: 8, visualHeight: 28, tile: "beam", surface: "poutre-cedre" },
      { x: 2048, y: 264, w: 78, h: 8, visualHeight: 24, visual: false, owner: "racines-donjon", surface: "racines" },
      { x: 2130, y: 274, w: 72, h: 8, visualHeight: 30, tile: "short", surface: "marche-porte" },
      { x: 2320, y: 264, w: 90, h: 8, visualHeight: 30, tile: "ledge", surface: "coursive-finale" },
    ],
  ];
  const SIDE_CHAPTER_RULES = [
    {
      minX: 6,
      maxX: 2479,
      cameraMinX: 0,
      enemyXs: [296, 430, 735, 845, 925, 1260, 1500, 1680, 2070, 2430],
      pickups: [
        { x: 600, kind: "ammo" },
        { x: 1280, kind: "health" },
        { x: 1850, kind: "ammo" },
      ],
    },
    {
      minX: 960,
      maxX: 2479,
      cameraMinX: 900,
      enemyXs: [970, 1398, 1695, 1880, 1980, 2220, 2420, 2450],
      pickups: [
        { x: 1240, kind: "ammo" },
        { x: 1570, kind: "health" },
        { x: 2260, kind: "ammo" },
      ],
    },
  ];
  const SIDE_MIDGROUND_SOURCE_Y = [696, 792, 791, 880, 848, 815, 765];
  const SIDE_FAR_SOURCE_Y = [809, 936, 936, 791, 868, 936, 936];
  const SPIRIT_IMPACT_IDS = new Set([
    "04-onryo-miko",
    "s04-onibi-adept",
    "s11-biwa-revenant",
    "s12-shikigami-scribe",
    "s16-kage-mai-dancer",
    "s18-yomi-herald",
    "s20-mekura-oracle",
    "mb-04-miko-tsukikage",
    "mb-18-onmyoji-renard",
    "boss-09-maitre-noh-utsuro",
    "boss-18-pretresse-cendres-suzaku",
    "giant-10-yomi-no-kanrei",
  ]);
  const ARMOR_IMPACT_IDS = new Set([
    "02-ashigaru-revenant",
    "03-kegare-sohei",
    "05-kabuto-brute",
    "06-daimyo-corrupted",
    "s06-oni-men-executioner",
    "s08-gomon-jailer",
    "s10-hatamoto-fallen",
    "s15-teppo-corpsman",
    "s17-kurohata-bearer",
  ]);
  const FPS_WALL_TILES = [
    [26, 82, 344, 344],
    [406, 82, 344, 344],
    [786, 82, 344, 344],
    [1166, 82, 344, 344],
    [26, 560, 344, 344],
    [406, 560, 344, 344],
    [786, 560, 344, 344],
    [1166, 560, 344, 344],
  ];
  const FPS_ERA_TILES = Array.from({ length: 8 }, (_, index) => [
    (index % 4) * 384,
    Math.floor(index / 4) * 384,
    384,
    384,
  ]);
  const FPS_ATLAS_TILES = {
    feudal: FPS_WALL_TILES,
    contemporary: FPS_ERA_TILES,
    cyber: FPS_ERA_TILES,
  };
  const FPS_MATERIAL_SCHEMES = [
    {
      id: "sanctuaire-pierre-et-bois",
      atlasId: "feudal",
      floorTile: 2,
      floorScale: 1,
      boundaryWall: 2,
      coreWall: 0,
      chamberWall: 1,
      altarWall: 7,
      fog: [17, 13, 17],
    },
    {
      id: "donjon-tatami-et-cedre",
      atlasId: "feudal",
      floorTile: 3,
      floorScale: 1,
      boundaryWall: 4,
      coreWall: 6,
      chamberWall: 5,
      altarWall: 7,
      fog: [12, 10, 14],
    },
  ];
  // Le corps FPS doit rester un repère périphérique, pas masquer l'arène.
  // Un cadrage bas et resserré conserve les mains/arme lisibles tout en
  // libérant le centre de l'écran pour les ennemis, portes et autels.
  const FPS_VIEWMODEL_RECT = { x: 180, y: H - 188, width: 280, height: 188 };
  const FPS_PLAYER_WEAPON_MOUNTS = {
    idle: [
      [0.4677, 0.4724, -1.78, 1.00, 1], [0.4818, 0.3374, -1.76, 1.00, 1],
      [0.4787, 0.3352, -1.79, 1.00, 1], [0.4720, 0.3660, -1.81, 1.00, 1],
      [0.4759, 0.4031, -1.77, 1.00, 1], [0.4696, 0.3764, -1.80, 1.00, 1],
    ],
    move: [
      [0.4935, 0.2981, -1.82, 1.00, 1], [0.4809, 0.4836, -1.76, 1.00, 1],
      [0.4843, 0.6125, -1.70, 1.00, 1], [0.4848, 0.6061, -1.70, 1.00, 1],
      [0.5002, 0.3143, -1.78, 1.00, 1], [0.4834, 0.5164, -1.82, 1.00, 1],
    ],
    attack: [
      [0.5016, 0.4992, -1.96, 1.00, 1], [0.5396, 0.3282, -1.70, 1.00, 1],
      [0.6141, 0.3062, -1.38, 1.00, 1], [0.2584, 0.3002, -0.95, 1.00, 1],
      [0.2358, 0.5277, -0.43, 1.00, 1], [0.5025, 0.4642, 0.08, 1.00, 1],
    ],
    hurt: [
      [0.5059, 0.4310, -2.04, 1.00, 1], [0.3541, 0.4222, -2.25, 1.00, 0.95],
      [0.4734, 0.3448, -2.48, 1.00, 0.82], [0.4781, 0.3851, -2.24, 1.00, 0.72],
      [0.4680, 0.3759, -2.02, 1.00, 0.88], [0.4752, 0.3825, -1.80, 1.00, 1],
    ],
    death: [
      [0.5002, 0.1861, -1.78, 1.00, 0], [0.4965, 0.2033, -1.28, 1.00, 0],
      [0.5248, 0.3670, -0.82, 1.00, 0], [0.5322, 0.4581, -0.34, 1.00, 0],
      [0.5120, 0.5591, 0.10, 1.00, 0], [0.4830, 0.6300, 0.32, 1.00, 0],
    ],
  };
  const SIDE_PLAYER_WEAPON_MOUNTS = {
    idle: [
      [0, -43, -0.62, 1], [0, -44, -0.62, 1], [1, -45, -0.62, 1],
      [0, -44, -0.62, 1], [0, -43, -0.62, 1], [0, -43, -0.62, 1],
    ],
    move: [
      [10, -42, -0.52, 0.92], [8, -41, -0.46, 0.92], [6, -40, -0.40, 0.92],
      [8, -42, -0.48, 0.92], [11, -43, -0.56, 0.92], [9, -41, -0.48, 0.92],
    ],
    attack: [
      [-13, -43, -1.42, 1.06], [-7, -47, -1.20, 1.08], [7, -48, -0.82, 1.10],
      [17, -45, -0.28, 1.12], [19, -36, 0.18, 1.10], [6, -34, 0.52, 1.04],
    ],
    hurt: [
      [-8, -40, -0.22, 0.92], [-5, -42, -0.10, 0.90], [-2, -39, 0.06, 0.88],
      [1, -37, 0.12, 0.88], [3, -39, -0.08, 0.90], [4, -41, -0.30, 0.94],
    ],
  };
  const WEAPON_MOUNTS = {
    side: {
      idle: { x: -0.18, y: -0.5, scale: 0.6, rotation: -0.38 },
      move: { x: -0.16, y: -0.48, scale: 0.58, rotation: -0.32 },
      attack: { x: -0.1, y: -0.5, scale: 0.66, rotation: -1.08, arc: 1.68 },
      hurt: { x: -0.22, y: -0.43, scale: 0.54, rotation: 0.12 },
    },
    fps: {
      idle: { x: -0.18, y: -0.4, scale: 0.34, rotation: -0.28 },
      move: { x: -0.16, y: -0.39, scale: 0.32, rotation: -0.22 },
      attack: { x: -0.22, y: -0.42, scale: 0.44, rotation: -0.9, arc: 1.55 },
      hurt: { x: -0.08, y: -0.36, scale: 0.3, rotation: 0.16 },
    },
  };
  ctx.imageSmoothingEnabled = false;

  // Les bitmaps OpenAI sont optionnels et réellement différés. Construire un
  // objet `Image` avec `src` déclenchait auparavant plus de 250 requêtes dès
  // l'écran-titre, y compris pour les six biomes encore invisibles. Le chemin
  // est maintenant conservé sur l'objet et n'est demandé qu'au premier rendu.
  // Les diagnostics doivent rester passifs, même en cas d'erreur réseau.
  const BITMAP_RETRY_DELAYS = [500, 2000];
  const bitmapLoadMetrics = {
    declared: 0,
    requested: 0,
    inFlight: 0,
    loaded: 0,
    retries: 0,
    failed: 0,
    animationSetEvictions: 0,
  };

  function resolveAssetPath(path) {
    return window.KageAssets?.resolve?.(path) || path;
  }

  function loadBitmap(path) {
    if (typeof Image !== "function") return null;
    const image = new Image();
    image.decoding = "async";
    const resolvedPath = resolveAssetPath(path);
    if (/^https?:\/\//i.test(resolvedPath)) image.crossOrigin = "anonymous";
    image.__kageDeferredSrc = resolvedPath.includes("?")
      ? `${resolvedPath}&v=${ASSET_VERSION}`
      : `${resolvedPath}?v=${ASSET_VERSION}`;
    bitmapLoadMetrics.declared += 1;
    return image;
  }

  function requestBitmap(image) {
    if (!image?.__kageDeferredSrc) return image;
    if (image.__kageRetryAt && image.__kageRetryAt > performance.now()) return image;
    const source = image.__kageDeferredSrc;
    image.__kageDeferredSrc = "";
    if (image.__kageRetries) bitmapLoadMetrics.retries += 1;
    bitmapLoadMetrics.inFlight += 1;
    image.onload = () => {
      bitmapLoadMetrics.inFlight -= 1;
      bitmapLoadMetrics.loaded += 1;
    };
    image.onerror = () => {
      bitmapLoadMetrics.inFlight -= 1;
      const attempt = image.__kageRetries || 0;
      if (attempt >= BITMAP_RETRY_DELAYS.length) {
        image.__kageFailed = true;
        bitmapLoadMetrics.failed += 1;
        return;
      }
      // Le prochain rendu visible relance le chargement. Aucun minuteur ne
      // retient une planche évincée ou une direction désormais hors champ.
      image.__kageRetries = attempt + 1;
      image.__kageRetryAt = performance.now() + BITMAP_RETRY_DELAYS[attempt];
      image.__kageDeferredSrc = source;
    };
    image.src = source;
    bitmapLoadMetrics.requested += 1;
    if (typeof document !== "undefined" && document.body?.dataset) {
      document.body.dataset.bitmapRequests = String(bitmapLoadMetrics.requested);
    }
    return image;
  }

  function bitmapLoaded(image) {
    return Boolean(image && image.complete && image.naturalWidth > 0);
  }

  function bitmapReady(image) {
    return bitmapLoaded(requestBitmap(image));
  }

  const playerWeaponBitmapCache = new Map();
  const playerComponentBitmapCache = new Map();

  function weaponFamilyKey(weapon = {}) {
    // La catégorie et la famille sont plus précises que le profil générique
    // d'animation (`blade`, par exemple). Ce dernier reste un repli legacy.
    const raw = [
      weapon.category,
      weapon.family,
      weapon.moveset,
      weapon.animationProfile,
      "blade",
    ].filter(Boolean).join(" ").toLowerCase();
    if (/katana|sword-two|sword-one/.test(raw)) return "katana";
    if (/short|tanto|wakizashi|jitte|hachiwari/.test(raw)) return "shortBlade";
    if (/pole|yari|naginata|nagamaki/.test(raw)) return "polearm";
    if (/heavy|kanabo|tetsubo|hammer|axe|otsuchi|masakari|ono/.test(raw)) return "heavy";
    if (/staff|bo\b|jo\b|shakujo/.test(raw)) return "staff";
    if (/flex|chain|kusari|nunchaku|kyoketsu|chigiriki|manriki/.test(raw)) return "flexible";
    if (/bow|yumi/.test(raw)) return "bow";
    if (/firearm|tanegashima|teppo|bajo|ozutsu/.test(raw)) return "firearm";
    if (/throw|shuriken|kunai|makibishi|uchine/.test(raw)) return "throwing";
    if (/fan|tessen/.test(raw)) return "fan";
    if (/capture|sasumata|sodegarami|tsukubo/.test(raw)) return "capture";
    return "blade";
  }

  function weaponRenderProfile(weapon) {
    return PLAYER_WEAPON_RENDER_PROFILES[weaponFamilyKey(weapon)]
      || PLAYER_WEAPON_RENDER_PROFILES.blade;
  }

  function weaponSpritePath(weapon, view = "side") {
    if (!weapon) return null;
    const declared = weapon.sprites?.[view]
      || weapon.views?.[view]?.sprite
      || weapon.views?.[view]?.file;
    if (declared) return declared;
    if (view === "fps" && weapon.fpsSprite) return weapon.fpsSprite;
    return weapon.sprite || weapon.file || null;
  }

  function playerWeaponBitmapByPath(path) {
    if (!path) return null;
    if (!playerWeaponBitmapCache.has(path)) {
      playerWeaponBitmapCache.set(path, loadBitmap(path));
    }
    return playerWeaponBitmapCache.get(path);
  }

  function playerWeaponBitmap(weapon, view = "side") {
    return playerWeaponBitmapByPath(
      weaponSpritePath(weapon, view) || weaponSpritePath(weapon, "side"),
    );
  }

  function componentEntriesForWeapon(weapon, view = "side") {
    const declared = weapon?.views?.[view]?.components
      || weapon?.components?.[view]
      || weapon?.components
      || [];
    if (Array.isArray(declared)) {
      return declared.map((component, index) =>
        typeof component === "string"
          ? { role: `component-${index}`, file: component }
          : { role: component.role || component.id || `component-${index}`, ...component });
    }
    if (declared && typeof declared === "object") {
      return Object.entries(declared)
        .filter(([role]) => role !== "root")
        .map(([role, component]) =>
          typeof component === "string"
            ? { role, file: component }
            : { role, ...component });
    }
    return [];
  }

  function playerComponentBitmap(component) {
    const path = component?.file || component?.sprite;
    if (!path) return null;
    if (!playerComponentBitmapCache.has(path)) {
      playerComponentBitmapCache.set(path, loadBitmap(path));
    }
    return playerComponentBitmapCache.get(path);
  }

  function currentPlayerWeapon() {
    const id = game?.activeWeaponId
      || game?.loadout?.[game?.activeWeaponSlot || "primary"]
      || KATANA_IDS[0];
    return arsenalWeaponById(id) || fallbackWeaponEntry(KATANA_IDS[0]);
  }

  function currentRangedWeapon() {
    return arsenalWeaponById(game?.loadout?.ranged) || null;
  }

  function normalizedWeaponStats(weapon) {
    const stats = weapon?.stats || {};
    const number = (key, fallback) => {
      const value = Number(stats[key]);
      return Number.isFinite(value) ? value : fallback;
    };
    return {
      power: clamp(number("power", number("damage", 58)), 0, 100),
      speed: clamp(number("speed", 62), 0, 100),
      reach: clamp(number("reach", 58), 0, 100),
      kiCost: clamp(number("kiCost", number("stamina", 12)), 0, 100),
      posture: clamp(number("posture", 52), 0, 100),
      armorPenetration: clamp(
        number("armorPenetration", number("armor", 18)),
        0,
        100,
      ),
      control: clamp(number("control", 50), 0, 100),
      flesh: clamp(number("flesh", 1), 0.25, 2.5),
      armor: clamp(number("armor", 1), 0.25, 2.5),
      spirit: clamp(number("spirit", 1), 0.25, 2.5),
      boss: clamp(number("boss", 1), 0.25, 2.5),
    };
  }

  function baseSideReach(stats) {
    return 30 + stats.reach * 0.38;
  }

  function playerAttackSpec(weapon = currentPlayerWeapon(), options = {}) {
    const stats = normalizedWeaponStats(weapon);
    const upgradeLevel = persistedWeaponUpgradeLevel(weapon?.id);
    const family = weaponFamilyKey(weapon);
    const attackKind = options.kind === "heavy" ? "heavy" : "light";
    const comboStep = clamp(Math.round(options.comboStep || 1), 1, 3);
    const passiveEffect = String(weapon?.passive?.effect || "");
    const passiveTrigger = String(weapon?.passive?.trigger || "");
    let duration = clamp(0.54 - stats.speed * 0.0032, 0.22, 0.52);
    let damage = clamp(Math.round(1 + stats.power / 42), 1, 4);
    let staminaCost = Math.max(4, stats.kiCost * 0.72);
    let sideReach = baseSideReach(stats);
    let fpsReach = 1.02 + stats.reach * 0.012;
    let postureDamage = 12 + stats.posture * 0.34;
    let targets = ["polearm", "flexible", "staff", "capture"].includes(family)
      ? 3
      : (family === "shortBlade" ? 1 : 2);

    if (attackKind === "heavy") {
      duration *= 1.58;
      damage = Math.max(2, Math.round(damage * 1.75));
      staminaCost *= 1.55;
      postureDamage *= 2.25;
      sideReach *= 1.12;
      fpsReach *= 1.1;
      targets = Math.max(1, targets - 1);
    } else {
      const comboDamage = [1, 1.16, 1.42][comboStep - 1];
      damage = Math.max(1, Math.round(damage * comboDamage));
      postureDamage *= [1, 1.12, 1.38][comboStep - 1];
      duration *= [1, 0.94, 1.12][comboStep - 1];
      if (game?.loadout?.technique === "iai-kage" && comboStep === 3) {
        damage += 1;
        postureDamage *= 1.2;
      }
    }

    if (passiveEffect === "attackSpeed" || passiveEffect === "indoorAttackSpeed") duration *= 0.88;
    if (passiveEffect === "reach") {
      sideReach *= 1.14;
      fpsReach *= 1.14;
    }
    if (passiveEffect === "extraTarget") targets += 1;
    if (options.counter) {
      duration *= 0.85;
      damage += 1;
      postureDamage *= 1.5;
    }
    if (passiveEffect === "lightAttackKiCost" && attackKind === "light") staminaCost *= 0.78;
    if (passiveEffect === "postureDamage" || passiveTrigger === "onHeavyHit") postureDamage *= 1.25;
    if (passiveEffect === "highHealthDamage" && game?.health >= 80) damage += 1;
    if (upgradeLevel > 0) {
      damage += Math.ceil(upgradeLevel / 2);
      postureDamage *= 1 + upgradeLevel * 0.1;
      staminaCost *= 1 - upgradeLevel * 0.025;
      sideReach *= 1 + upgradeLevel * 0.012;
      fpsReach *= 1 + upgradeLevel * 0.012;
    }

    return {
      weapon,
      stats,
      upgradeLevel,
      family,
      attackKind,
      counter: Boolean(options.counter),
      comboStep,
      duration,
      cooldown: duration + clamp(0.25 - stats.speed * 0.0014, 0.1, 0.24),
      damage,
      sideReach,
      fpsReach,
      targets,
      staminaCost: Math.max(3, staminaCost),
      postureDamage,
      armorBonus: stats.armorPenetration >= 62 ? 1 : 0,
      armorIgnore: passiveEffect === "armorIgnore",
    };
  }

  function rangedAttackSpec(weapon = currentRangedWeapon()) {
    const stats = normalizedWeaponStats(weapon || {
      stats: { power: 72, speed: 55, reach: 80, control: 72, posture: 52 },
    });
    const upgradeLevel = persistedWeaponUpgradeLevel(weapon?.id);
    return {
      weapon,
      stats,
      upgradeLevel,
      damage: clamp(
        Math.round(1 + stats.power / 32) + Math.ceil(upgradeLevel / 2),
        2,
        8,
      ),
      cooldown: clamp(
        (0.72 - stats.speed * 0.0045) * (1 - upgradeLevel * 0.02),
        0.24,
        0.68,
      ),
      maxDistance: 6 + stats.reach * 0.1 + upgradeLevel * 0.25,
      maxAngle: 0.09 + stats.control * 0.0011 + upgradeLevel * 0.006,
      postureDamage: (9 + stats.posture * 0.18) * (1 + upgradeLevel * 0.1),
    };
  }

  const MODULAR_ANIMATIONS = ["idle", "move", "attack", "hurt", "death"];

  function loadAnimationSet(basePath) {
    return Object.fromEntries(
      MODULAR_ANIMATIONS.map((animation) => [
        animation,
        loadBitmap(`${basePath}/sheets/${animation}.png`),
      ]),
    );
  }

  function loadParallaxSet(basePath) {
    return {
      sky: loadBitmap(`${basePath}/layers/sky.png`),
      far: loadBitmap(`${basePath}/layers/far.png`),
      mid: loadBitmap(`${basePath}/layers/mid.png`),
      near: loadBitmap(`${basePath}/layers/near.png`),
    };
  }

  function loadPropSet(basePath, definitions) {
    return definitions.map((definition) => ({
      ...definition,
      image: loadBitmap(`${basePath}/props/${definition.file}.png`),
    }));
  }

  const bitmapAssets = {
    akioModular: loadAnimationSet("assets/modular/characters/player/akio"),
    // Les cinq planches FPS 5760x640 sont volontairement differees jusqu'a
    // la premiere entree en vue subjective afin d'epargner la memoire mobile.
    akioFpsBody: null,
    // Les mêmes lames détourées servent aux deux perspectives. Les anciennes
    // sources générées contenaient encore, pour sept sabres, un morceau de
    // fourreau dans le crop 2D.
    weapons: KATANA_IDS.map((id) =>
      playerWeaponBitmapByPath(`assets/modular/fps/player/akio/weapons/${id}/weapon.png`)),
    fpsPlayerWeapons: [],
    sideBackgrounds: [
      loadBitmap("assets/generated/environments/01-kurokawa-burning-village.png"),
      loadBitmap("assets/generated/environments/02-bamboo-shrine.png"),
      // L'ancien panorama frontal FPS ne doit ni charger ni apparaître dans
      // les pièces latérales du château.
      null,
      null,
      null,
      null,
      null,
    ],
    parallaxBackgrounds: [
      loadParallaxSet("assets/modular/environments/kurokawa"),
      loadParallaxSet("assets/modular/environments/bamboo-shrine"),
      loadParallaxSet("assets/modular/environments/daimyo-castle"),
      loadParallaxSet("assets/modular/environments/contemporary-japan"),
      loadParallaxSet("assets/modular/environments/cyberpunk-japan"),
      loadParallaxSet("assets/modular/environments/kai-forest"),
      loadParallaxSet("assets/modular/environments/tsuru-fields"),
    ],
    panoramas: Object.fromEntries(["donjon", "station", "archive", "clinic"]
      .map(id => [id, loadBitmap(`assets/scenery/${id}.png`)])),
    platformTiles: [
      {
        ground: loadBitmap("assets/modular/environments/kurokawa/platforms/sol-terre-centre.png"),
        ledge: loadBitmap("assets/modular/environments/kurokawa/platforms/plateforme-bois-longue.png"),
        short: loadBitmap("assets/modular/environments/kurokawa/platforms/plateforme-bois-courte.png"),
        step: loadBitmap("assets/modular/environments/kurokawa/platforms/marche-bois.png"),
        thatch: loadBitmap("assets/modular/environments/kurokawa/platforms/plateforme-chaume.png"),
        roof: loadBitmap("assets/modular/environments/kurokawa/platforms/plateforme-toit-tuile.png"),
      },
      {
        ground: loadBitmap("assets/modular/environments/bamboo-shrine/platforms/sol-pierre-centre.png"),
        ledge: loadBitmap("assets/modular/environments/bamboo-shrine/platforms/plateforme-bambou-longue.png"),
        beam: loadBitmap("assets/modular/environments/bamboo-shrine/platforms/plateforme-torii.png"),
        step: loadBitmap("assets/modular/environments/bamboo-shrine/platforms/marche-pierre.png"),
      },
      {
        ground: loadBitmap("assets/modular/environments/daimyo-castle/platforms/sol-tatami-centre.png"),
        ledge: loadBitmap("assets/modular/environments/daimyo-castle/platforms/plateforme-cedre-longue.png"),
        short: loadBitmap("assets/modular/environments/daimyo-castle/platforms/plateforme-cedre-courte.png"),
        step: loadBitmap("assets/modular/environments/daimyo-castle/platforms/marche-chateau.png"),
        beam: loadBitmap("assets/modular/environments/daimyo-castle/platforms/plateforme-poutre.png"),
        roof: loadBitmap("assets/modular/environments/daimyo-castle/platforms/plateforme-toit-tuile.png"),
      },
      {
        ground: loadBitmap("assets/modular/environments/contemporary-japan/platforms/asphalt-center.png"),
        ledge: loadBitmap("assets/modular/environments/contemporary-japan/platforms/concrete-curb-long.png"),
        short: loadBitmap("assets/modular/environments/contemporary-japan/platforms/concrete-curb-short.png"),
        step: loadBitmap("assets/modular/environments/contemporary-japan/platforms/concrete-step.png"),
        beam: loadBitmap("assets/modular/environments/contemporary-japan/platforms/footbridge-platform.png"),
        roof: loadBitmap("assets/modular/environments/contemporary-japan/platforms/station-canopy.png"),
        scaffold: loadBitmap("assets/modular/environments/contemporary-japan/platforms/scaffold-platform.png"),
        ramp: loadBitmap("assets/modular/environments/contemporary-japan/platforms/rubble-ramp.png"),
        hazard: loadBitmap("assets/modular/environments/contemporary-japan/platforms/drainage-hazard.png"),
      },
      {
        ground: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/tech-street-center.png"),
        ledge: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/service-platform-long.png"),
        short: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/service-platform-short.png"),
        step: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/illuminated-step.png"),
        beam: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/transit-platform.png"),
        roof: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/shrine-tech-roof.png"),
        scaffold: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/coolant-catwalk.png"),
        ramp: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/debris-ramp.png"),
        hazard: loadBitmap("assets/modular/environments/cyberpunk-japan/platforms/energy-trench.png"),
      },
      {
        ground: loadBitmap("assets/modular/environments/kai-forest/platforms/forest-earth-center.png"),
        ledge: loadBitmap("assets/modular/environments/kai-forest/platforms/long-fallen-log.png"),
        short: loadBitmap("assets/modular/environments/kai-forest/platforms/short-fallen-log.png"),
        step: loadBitmap("assets/modular/environments/kai-forest/platforms/moss-stone-steps.png"),
        beam: loadBitmap("assets/modular/environments/kai-forest/platforms/thick-root-platform.png"),
        roof: loadBitmap("assets/modular/environments/kai-forest/platforms/moss-stone-platform.png"),
        scaffold: loadBitmap("assets/modular/environments/kai-forest/platforms/stream-stone-ledge.png"),
        ramp: loadBitmap("assets/modular/environments/kai-forest/platforms/root-earth-slope.png"),
        hazard: loadBitmap("assets/modular/environments/kai-forest/platforms/fungus-pit.png"),
      },
      {
        ground: loadBitmap("assets/modular/environments/tsuru-fields/platforms/paddy-dike-center.png"),
        ledge: loadBitmap("assets/modular/environments/tsuru-fields/platforms/long-plank.png"),
        short: loadBitmap("assets/modular/environments/tsuru-fields/platforms/short-plank.png"),
        step: loadBitmap("assets/modular/environments/tsuru-fields/platforms/irrigation-stone-steps.png"),
        beam: loadBitmap("assets/modular/environments/tsuru-fields/platforms/straw-bale-platform.png"),
        roof: loadBitmap("assets/modular/environments/tsuru-fields/platforms/field-hut-roof.png"),
        scaffold: loadBitmap("assets/modular/environments/tsuru-fields/platforms/drainage-stone-ledge.png"),
        ramp: loadBitmap("assets/modular/environments/tsuru-fields/platforms/muddy-dike-slope.png"),
        hazard: loadBitmap("assets/modular/environments/tsuru-fields/platforms/flooded-plague-ditch.png"),
      },
    ],
    groundVisuals: {
      "castle-stone": loadBitmap(
        "assets/modular/environments/daimyo-castle/platforms/bord-pierre.png",
      ),
      "tatami-clean": loadBitmap(
        "assets/modular/environments/daimyo-castle/platforms/sol-tatami-centre.png",
      ),
      "tatami-tainted": loadBitmap(
        "assets/modular/environments/daimyo-castle/platforms/sol-tatami-souille.png",
      ),
    },
    depthPortals: {
      "passage-ruelle": loadBitmap("assets/modular/environments/depth-portals/sprites/ruelle-laterale.png"),
      "porte-minka": loadBitmap("assets/modular/environments/depth-portals/sprites/porte-minka.png"),
      "entree-machiya-noren": loadBitmap("assets/modular/environments/depth-portals/sprites/entree-machiya-noren.png"),
      "porte-kura": loadBitmap("assets/modular/environments/depth-portals/sprites/porte-kura.png"),
      "porte-palissade": loadBitmap("assets/modular/environments/depth-portals/sprites/breche-palissade.png"),
      "escalier-etage": loadBitmap("assets/modular/environments/depth-portals/sprites/escalier-etage.png"),
      "trappe-cave": loadBitmap("assets/modular/environments/depth-portals/sprites/trappe-cave.png"),
      "porte-laquee": loadBitmap("assets/modular/environments/daimyo-castle/props/porte-laquee.png"),
      "porte-chateau": loadBitmap("assets/modular/environments/daimyo-castle/props/porte-chateau.png"),
      "porte-sanctuaire": loadBitmap("assets/modular/environments/depth-portals/sprites/porte-cour-interieure.png"),
      "route-torii": loadBitmap("assets/modular/environments/bamboo-shrine/props/grand-torii.png"),
      "route-rizieres": loadBitmap("assets/modular/environments/tsuru-fields/props/yomi-warp-torii.png"),
      "faille-moderne": loadBitmap("assets/modular/environments/contemporary-japan/props/yomi-warp-arch.png"),
      "faille-cyber": loadBitmap("assets/modular/environments/cyberpunk-japan/props/temporal-torii.png"),
    },
    alleyWalls: Object.fromEntries(
      ALLEY_WALL_IDS.map((id) => [
        id,
        loadBitmap(`assets/modular/environments/kurokawa/alley-walls/sprites/${id}.png`),
      ]),
    ),
    fpsWallAtlas: loadBitmap("assets/generated/props/fps-wall-texture-atlas.png"),
    fpsWallAtlases: {
      contemporary: loadBitmap("assets/generated/props/fps-modern-texture-atlas.png"),
      cyber: loadBitmap("assets/generated/props/fps-cyber-texture-atlas.png"),
    },
    fpsAltars: [
      loadBitmap("assets/modular/environments/bamboo-shrine/props/autel-purification.png"),
      loadBitmap("assets/modular/environments/daimyo-castle/props/racines-donjon.png"),
    ],
    worldProps: [
      loadPropSet("assets/modular/environments/kurokawa", [
        { file: "minka-chaume-brulee", x: 42, width: 175 },
        { file: "barriere-village", x: 220, width: 68, layer: "world" },
        { file: "tour-guet-kurokawa", x: 305, width: 82 },
        { file: "tonneau-provisions", x: 500, width: 36, layer: "world" },
        { file: "minka-tuiles-intacte", x: 535, width: 175 },
        { file: "foyer-incendie", x: 760, width: 54, bottomY: 294 },
        { file: "charrette-cassee", x: 990, width: 78, layer: "world" },
        { file: "kura-entrepot-riz", x: 1060, width: 150 },
        { file: "tas-paille", x: 1374, width: 70, layer: "world" },
        { file: "puits-pierre", x: 1570, width: 48, bottomY: 294 },
        { file: "tonneau-provisions", x: 1770, width: 36, layer: "world" },
        { file: "minka-chaume-brulee", x: 1810, width: 175 },
        { file: "autel-route", x: 2040, width: 48, bottomY: 294 },
        { file: "tour-guet-kurokawa", x: 2250, width: 82 },
        {
          file: "tour-guet-kurokawa-3q-arriere-plan",
          x: 2380,
          width: 74,
          layer: "back",
          bottomY: 290,
        },
        {
          file: "foyer-incendie-3q-arriere-plan",
          x: 2160,
          width: 48,
          layer: "back",
          bottomY: 290,
        },
      ]),
      loadPropSet("assets/modular/environments/bamboo-shrine", [
        { file: "bambous-hauts", x: 75, width: 80 },
        { file: "sanctuaire-rural", x: 425, width: 190 },
        { file: "grand-torii", x: 840, width: 150 },
        { file: "petit-torii", x: 1085, width: 86 },
        { file: "pont-bois", x: 1210, width: 175, layer: "front" },
        { file: "bassin-purification", x: 1485, width: 65, layer: "front" },
        { file: "lanterne-pierre", x: 1660, width: 36, layer: "front" },
        { file: "barriere-rituelle", x: 1740, width: 96, layer: "front" },
        { file: "bambous-coupes", x: 1870, width: 92, layer: "front" },
        { file: "autel-purification", x: 2050, width: 78, layer: "front" },
        { file: "racines-contaminees", x: 2110, width: 196, layer: "world" },
        { file: "cloche-sanctuaire", x: 2390, width: 84, layer: "world" },
      ]),
      loadPropSet("assets/modular/environments/daimyo-castle", [
        { file: "tour-chateau", x: 990, width: 180 },
        { file: "escalier-bois", x: 1140, width: 80, layer: "world" },
        { file: "mur-shoji", x: 1215, width: 190 },
        { file: "alcove-tatami", x: 1450, width: 175 },
        { file: "porte-laquee", x: 1705, width: 170 },
        { file: "pilier-cedre", x: 1910, width: 48 },
        { file: "brasero-fer", x: 1270, width: 32, bottomY: 294 },
        { file: "armure-vide", x: 1515, width: 38, layer: "world" },
        { file: "paravent-dechire", x: 1612, width: 80, layer: "front", bottomY: 304 },
        { file: "ratelier-vide", x: 1960, width: 78, layer: "world" },
        { file: "racines-donjon", x: 2045, width: 80, layer: "world" },
      ]),
      loadPropSet("assets/modular/environments/contemporary-japan", [
        { file: "metro-entrance", x: 72, width: 148, layer: "back" },
        { file: "koban", x: 340, width: 128, layer: "back" },
        { file: "vending-machine", x: 565, width: 50, layer: "world" },
        { file: "utility-pole", x: 720, width: 44, layer: "back" },
        { file: "quarantine-barrier", x: 865, width: 104, layer: "world" },
        { file: "city-bicycle", x: 1065, width: 82, layer: "world" },
        { file: "emergency-car", x: 1240, width: 136, layer: "world" },
        { file: "neighborhood-shrine", x: 1495, width: 122, layer: "back" },
        { file: "construction-scaffold", x: 1735, width: 148, layer: "back" },
        { file: "emergency-generator", x: 1970, width: 92, layer: "world" },
        { file: "rainwater-pump", x: 2160, width: 74, layer: "world" },
        { file: "yomi-warp-arch", x: 2325, width: 132, layer: "back" },
      ]),
      loadPropSet("assets/modular/environments/cyberpunk-japan", [
        { file: "temporal-torii", x: 60, width: 142, layer: "back" },
        { file: "shrine-tech-altar", x: 340, width: 104, layer: "world" },
        { file: "ventilation-tower", x: 565, width: 72, layer: "back" },
        { file: "energy-barrier-post", x: 760, width: 38, layer: "world" },
        { file: "maglev-maintenance-car", x: 925, width: 184, layer: "back" },
        { file: "drone-charging-dock", x: 1215, width: 92, layer: "world" },
        { file: "sealed-cargo-crate", x: 1395, width: 62, layer: "world" },
        { file: "vending-terminal", x: 1515, width: 54, layer: "world" },
        { file: "coolant-pipe", x: 1665, width: 112, layer: "back" },
        { file: "cyber-shrine-lantern", x: 1890, width: 42, layer: "world" },
        { file: "transit-access-gate", x: 2050, width: 124, layer: "back" },
        { file: "damaged-power-relay", x: 2305, width: 76, layer: "world" },
      ]),
      loadPropSet("assets/modular/environments/kai-forest", [
        { file: "ancient-cedar-trunk", x: 42, width: 154, layer: "back" },
        { file: "hollow-fallen-log", x: 285, width: 126, layer: "world" },
        { file: "charcoal-burner-shelter", x: 500, width: 152, layer: "back" },
        { file: "moss-stone-lantern", x: 755, width: 42, layer: "world" },
        { file: "woodcutter-cart", x: 905, width: 118, layer: "world" },
        { file: "stacked-logs", x: 1115, width: 105, layer: "world" },
        { file: "rope-ward-gate", x: 1315, width: 126, layer: "back" },
        { file: "forest-spring-basin", x: 1535, width: 108, layer: "world" },
        { file: "collapsed-quarantine-tent", x: 1745, width: 122, layer: "back" },
        { file: "infected-root-cluster", x: 1945, width: 96, layer: "front" },
        { file: "campfire-ring", x: 2140, width: 78, layer: "world" },
        { file: "yomi-cave-arch", x: 2320, width: 142, layer: "back" },
      ]),
      loadPropSet("assets/modular/environments/tsuru-fields", [
        { file: "field-hut", x: 48, width: 142, layer: "back" },
        { file: "irrigation-water-wheel", x: 295, width: 128, layer: "back" },
        { file: "farm-cart", x: 520, width: 132, layer: "world" },
        { file: "bound-rice-sheaf", x: 755, width: 58, layer: "world" },
        { file: "irrigation-sluice", x: 910, width: 112, layer: "back" },
        { file: "field-footbridge", x: 1125, width: 142, layer: "world" },
        { file: "scarecrow", x: 1370, width: 60, layer: "world" },
        { file: "wooden-granary", x: 1530, width: 132, layer: "back" },
        { file: "straw-bales", x: 1760, width: 102, layer: "world" },
        { file: "field-marker", x: 1940, width: 62, layer: "world" },
        { file: "burning-crop-pile", x: 2090, width: 104, layer: "front" },
        { file: "yomi-warp-torii", x: 2315, width: 132, layer: "back" },
      ]),
    ],
    enemies: [
      loadBitmap("assets/generated/enemies/01-shibito-villager.png"),
      loadBitmap("assets/generated/enemies/02-ashigaru-revenant.png"),
      loadBitmap("assets/generated/enemies/03-kegare-sohei.png"),
      loadBitmap("assets/generated/enemies/04-onryo-miko.png"),
      loadBitmap("assets/generated/enemies/05-kabuto-brute.png"),
      loadBitmap("assets/generated/enemies/06-daimyo-corrupted.png"),
    ],
    modularEnemies: [
      loadAnimationSet("assets/modular/characters/legacy/01-shibito-villager"),
      loadAnimationSet("assets/modular/characters/legacy/02-ashigaru-revenant"),
      loadAnimationSet("assets/modular/characters/legacy/03-kegare-sohei"),
      loadAnimationSet("assets/modular/characters/legacy/04-onryo-miko"),
      loadAnimationSet("assets/modular/characters/legacy/05-kabuto-brute"),
      loadAnimationSet("assets/modular/characters/legacy/06-daimyo-corrupted"),
    ],
  };

  function registerPlayerActions(set, view) {
    // loadBitmap ne lance aucune requête. Le dessin et sa prise arrivent
    // du même registre, même si le premier écran précède sa réception.
    for (const [name, action] of Object.entries(playerRosterEntry()?.actions?.[view] || {})) {
      set[name] = loadBitmap(action.sheet);
    }
  }

  function ensureFpsPlayerAssets() {
    if (!bitmapAssets.akioFpsBody) {
      bitmapAssets.akioFpsBody = loadAnimationSet("assets/modular/fps/player/akio/body");
      registerPlayerActions(bitmapAssets.akioFpsBody, "fps");
    }
    if (!bitmapAssets.fpsPlayerWeapons.length) {
      bitmapAssets.fpsPlayerWeapons = bitmapAssets.weapons;
    }
    return bitmapAssets.akioFpsBody;
  }

  function prepareWeaponSwap() {
    // Au premier changement, 240 ms ne suffisent pas toujours à charger la
    // planche suivante. Donner la priorité au décor et au personnage actif.
    if (window.navigator?.connection?.saveData || game.loadout.primary === game.loadout.secondary) return;
    const body = game.mode === "fps" ? ensureFpsPlayerAssets() : bitmapAssets.akioModular;
    const slot = game.activeWeaponSlot === "secondary" ? "primary" : "secondary";
    const other = arsenalWeaponById(game.loadout[slot]);
    for (const image of [body.stow, body.draw, other && playerWeaponBitmap(other, game.mode)]) {
      if (!image?.__kageDeferredSrc) continue;
      image.fetchPriority = "low";
      requestBitmap(image);
    }
  }

  // Le registre complet reste charge a la demande : seuls les adversaires
  // visibles instancient leurs cinq planches, ce qui evite de charger les
  // centaines de PNG du bestiaire en une seule fois.
  const modularRoster = {
    ready: false,
    characters: [],
    weapons: [],
    environments: [],
    animationSets: new Map(),
    fpsAnimationSets: new Map(),
    weaponBitmaps: new Map(),
    fpsWeaponAnimationSets: new Map(),
  };

  function cacheAnimationSet(cache, cacheId, factory, limit) {
    if (cache.has(cacheId)) {
      const cached = cache.get(cacheId);
      cache.delete(cacheId);
      cache.set(cacheId, cached);
      return cached;
    }
    const created = factory();
    cache.set(cacheId, created);
    while (cache.size > limit) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
      bitmapLoadMetrics.animationSetEvictions += 1;
    }
    return created;
  }

  function getRosterCategory(category) {
    return modularRoster.characters.filter((entry) => entry.category === category);
  }

  function animationSetForRosterEntry(entry) {
    if (!entry) return null;
    return cacheAnimationSet(
      modularRoster.animationSets,
      entry.id,
      () => loadAnimationSet(`assets/modular/characters/${entry.category}/${entry.id}`),
      SIDE_ANIMATION_CACHE_LIMIT,
    );
  }

  function animationSetFromPaths(paths, cache, cacheId, limit = FPS_ANIMATION_CACHE_LIMIT) {
    if (!paths || !cacheId) return null;
    return cacheAnimationSet(
      cache,
      cacheId,
      () => Object.fromEntries(
          MODULAR_ANIMATIONS.map((animation) => [
            animation,
            paths[animation] ? loadBitmap(paths[animation]) : null,
          ]),
        ),
      limit,
    );
  }

  function fpsAnimationSetForRosterEntry(entry, direction = null) {
    if (!entry) return null;
    const directionalAnimations = direction
      ? entry.fpsDirections?.[direction]?.animations
      : null;
    if (directionalAnimations) {
      return animationSetFromPaths(
        directionalAnimations,
        modularRoster.fpsAnimationSets,
        `${entry.id}:${direction}`,
      );
    }
    return animationSetFromPaths(
      entry.fpsAnimations,
      modularRoster.fpsAnimationSets,
      `${entry.id}:legacy`,
    );
  }

  function fpsWeaponSetForWeapon(weapon) {
    if (!weapon) return null;
    return animationSetFromPaths(
      weapon.fpsAnimations,
      modularRoster.fpsWeaponAnimationSets,
      weapon.id,
      FPS_WEAPON_ANIMATION_CACHE_LIMIT,
    );
  }

  function weaponBitmapForEnemy(enemy) {
    if (!enemy?.weaponFile) return null;
    if (!modularRoster.weaponBitmaps.has(enemy.weaponFile)) {
      modularRoster.weaponBitmaps.set(enemy.weaponFile, loadBitmap(enemy.weaponFile));
    }
    return modularRoster.weaponBitmaps.get(enemy.weaponFile);
  }

  function weaponEntryForCurrentKatana() {
    const selectedId = game.activeWeaponId || KATANA_IDS[game.weaponIndex];
    return modularRoster.weapons.find((weapon) => weapon.id === selectedId) || null;
  }

  function buildRegistryWorldProps(environments) {
    // Le registre décrit les assets disponibles, pas leur mise en scène.
    // L'ancien code prenait les douze premiers fichiers alphabétiques et
    // appliquait les mêmes tailles à une maison, un puits et un autel. Les
    // layouts ci-dessus restent donc la source de vérité spatiale.
    document.body.dataset.rosterProps = String(
      environments.filter((entry) => entry.type === "prop").length,
    );
  }

  function impactMaterialForEntry(entry, enemy = null) {
    const id = String(entry?.id || "");
    if (SPIRIT_IMPACT_IDS.has(id)) return "spirit";
    if (
      ARMOR_IMPACT_IDS.has(id)
      || entry?.category === "miniboss"
      || entry?.category === "boss"
      || entry?.category === "giant"
      || enemy?.boss
    ) return "armor";
    return "flesh";
  }

  function enemyBehaviorFamily(enemy, entry = enemy?.modularEntry) {
    if (isMassiveEnemy(enemy)) return "charger";
    const text = [
      entry?.id,
      entry?.name,
      entry?.subtitle,
      entry?.gameplay,
      entry?.weaponId,
      enemy?.weaponAsset?.id,
    ].filter(Boolean).join(" ").toLowerCase();
    if (/teppo|tanegashima|arqueb|archer|yumi|arc\b|tireur|projectile|shuriken|kunai/.test(text)) {
      return "ranged";
    }
    if (/onibi|onryo|oracle|shikigami|miko|yomi|esprit|spirit|spectr|biwa/.test(text)) {
      return "spirit";
    }
    if (/bouclier|pavois|shield|gardien|kabuto|carapace|jailer|geoli/.test(text)) {
      return "shield";
    }
    if (/charge|runner|sumotori|oni|taureau|ushi|brute|cavalier/.test(text)) {
      return "charger";
    }
    return "melee";
  }

  function massiveBossProfileFor(entry) {
    const profiles = window.KageMassiveBossProfiles || {};
    const declared = profiles[entry?.id];
    if (declared) {
      return {
        ...declared,
        renderProfile: declared.renderProfile || declared.render,
      };
    }
    return entry?.category === "giant"
        ? {
            presentationClass: "massive",
            displayLabel: "Boss massif",
            renderProfile: {
              targetWidthRatio: 0.48,
              targetHeightRatio: 0.52,
              maxHeightRatio: 0.62,
              maxWidthRatio: 0.56,
            },
            phases: [
              { id: "assaut", threshold: 1 },
              { id: "furie", threshold: 0.5 },
            ],
          }
        : null;
  }

  function isMassiveEnemy(enemy) {
    return Boolean(
      enemy?.presentationClass === "massive"
      || enemy?.massiveProfile?.presentationClass === "massive"
      || enemy?.modularEntry?.presentationClass === "massive"
      || enemy?.modularEntry?.category === "giant",
    );
  }

  function equipRosterEntry(enemy, entry, weaponIndex) {
    if (!entry) return;
    enemy.modularEntry = entry;
    enemy.impactMaterial = impactMaterialForEntry(entry, enemy);
    const massiveProfile = massiveBossProfileFor(entry);
    const detachablePart = massiveProfile?.detachableParts
      ?.find((part) => part.separateSprite);
    if (massiveProfile) {
      enemy.presentationClass = "massive";
      enemy.massiveProfile = massiveProfile;
      if (!Number.isFinite(enemy.massivePhase)) enemy.massivePhase = 1;
      const initialPhaseId = massiveProfile.phases?.[0]?.id;
      if (typeof enemy.detachablePartAttached !== "boolean") {
        enemy.detachablePartAttached = !detachablePart?.attachPhase
          || detachablePart.attachPhase === initialPhaseId;
      }
    }
    const modularWeapons = modularRoster.weapons.filter((weapon) =>
      String(weapon.file || "").startsWith("assets/modular/weapons/"),
    );
    const detachableWeaponId = detachablePart?.weaponId;
    const requestedWeapon = modularWeapons.find((weapon) =>
      weapon.id === entry.weaponId
      || weapon.id === entry.weapon
      || weapon.id === detachableWeaponId,
    );
    const fallbackWeapon = modularWeapons.length
      ? modularWeapons[Math.abs(weaponIndex) % modularWeapons.length]
      : null;
    enemy.weaponAsset = requestedWeapon || fallbackWeapon || null;
    enemy.weaponFile = enemy.weaponAsset?.file || null;
    enemy.behaviorFamily = enemyBehaviorFamily(enemy, entry);
    const stats = entry.stats || null;
    if (stats) {
      enemy.authoredStats = {
        hp: Number(stats.hp) || null,
        damage: Number(stats.damage) || null,
        speed: Number(stats.speed) || null,
        posture: Number(stats.posture) || null,
      };
      if (
        !enemy.authoredHp
        && !isMassiveEnemy(enemy)
        && enemy.authoredStats.hp
      ) {
        const scaledHp = clamp(Math.ceil(enemy.authoredStats.hp / 24), 1, 75);
        const healthRatio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
        enemy.maxHp = scaledHp;
        enemy.hp = healthRatio > 0 ? Math.max(1, Math.round(scaledHp * healthRatio)) : 0;
      }
      if (enemy.authoredStats.posture) {
        enemy.maxPosture = clamp(Math.round(enemy.authoredStats.posture), 16, 520);
        enemy.posture = Math.min(enemy.posture || 0, enemy.maxPosture);
      }
    }
  }

  function applyRosterToGame(state) {
    if (!modularRoster.ready || !state) return;
    const regular = getRosterCategory("regular");
    const special = getRosterCategory("special");
    const miniboss = getRosterCategory("miniboss");
    const bosses = getRosterCategory("boss");
    const giants = getRosterCategory("giant");
    const isCrossEraEntry = (entry) => /^(new-modern|new-cyber)-/.test(entry?.id || "");
    const feudalSpecial = special.filter((entry) => !isCrossEraEntry(entry));
    const feudalMiniboss = miniboss.filter((entry) => !isCrossEraEntry(entry));
    const activeArea = sideAreaById(state.side?.areaId);
    const rosterPoolId = activeArea?.rosterPoolId || null;
    const declaredPool = window.KageLevels?.rosterPools?.[rosterPoolId] || null;
    const entriesForIds = (ids, fallback) => {
      if (!Array.isArray(ids) || !ids.length) return fallback;
      const allowList = new Set(ids);
      const regional = modularRoster.characters.filter((entry) => allowList.has(entry.id));
      return regional.length ? regional : fallback;
    };
    const regionalRegular = entriesForIds(declaredPool?.regular, regular);
    const regionalSpecial = entriesForIds(declaredPool?.special, special);
    const regionalMiniboss = entriesForIds(declaredPool?.miniboss, miniboss);
    const sidePool = [...regionalRegular, ...regionalSpecial];
    state.side.enemies.forEach((enemy, index) => {
      const rosterIndex = state.chapter * state.side.enemies.length + index;
      const explicitId = enemy.rosterId || enemy.profileId;
      const explicitEntry = explicitId
        ? modularRoster.characters.find((entry) => entry.id === explicitId)
        : null;
      const hintedPool = enemy.rosterHint === "miniboss"
        ? regionalMiniboss
        : (enemy.rosterHint === "special"
          ? regionalSpecial
          : (enemy.rosterHint === "boss" ? bosses : sidePool));
      const entry = explicitEntry
        || (hintedPool.length ? hintedPool[rosterIndex % hintedPool.length] : null);
      if (entry) {
        equipRosterEntry(enemy, entry, rosterIndex);
        enemy.rosterPoolId = rosterPoolId;
      }
    });
    state.fps.missions.forEach((mission, missionIndex) => {
      const missionDef = FPS_DEFS[missionIndex] || {};
      const explicitCombatPool = (missionDef.rosterIds || [])
        .map((rosterId) => modularRoster.characters.find((entry) => entry.id === rosterId))
        .filter(Boolean);
      const combatPool = explicitCombatPool.length
        ? explicitCombatPool
        : (
          missionIndex === 0
            ? feudalSpecial
            : [...feudalSpecial.slice(10), ...feudalMiniboss]
        );
      let combatIndex = 0;
      mission.enemies.forEach((enemy) => {
        if (enemy.boss) {
          // Aka-Ushi domine une arène de route en 2D. Le donjon conserve son
          // daimyō FPS : les deux formats ont ainsi une vraie arène dédiée.
          const explicitBossEntry = missionDef.bossRosterId
            ? modularRoster.characters.find((entry) => entry.id === missionDef.bossRosterId)
            : null;
          const bossEntry = explicitBossEntry || (missionIndex === 1
            ? modularRoster.characters.find((entry) => entry.id === "06-daimyo-corrupted")
              || bosses[missionIndex % bosses.length]
              || giants[missionIndex % giants.length]
            : bosses[missionIndex % bosses.length]
              || giants[missionIndex % giants.length]);
          if (bossEntry) {
            equipRosterEntry(enemy, bossEntry, 40 + missionIndex);
          }
        } else if (combatPool.length) {
          equipRosterEntry(enemy, combatPool[combatIndex % combatPool.length], 20 + combatIndex);
          combatIndex += 1;
        }
      });
    });
  }

  async function fetchModularRegistry() {
    // Une ancienne publication peut ne disposer que du registre JSON.
    const compactAvailable = window.KageAssets?.remoteAssets === false || window.KageAssets?.compressedRegistry;
    if (compactAvailable && typeof DecompressionStream === "function") {
      try {
        const compact = await fetch(
          resolveAssetPath(`assets/modular/registry.json.gz?v=${ASSET_VERSION}`),
          { cache: "no-cache" },
        );
        if (compact.ok) {
          // Certains serveurs décodent déjà le .gz via Content-Encoding.
          const bytes = new Uint8Array(await compact.arrayBuffer());
          const body = bytes[0] === 0x1f && bytes[1] === 0x8b
            ? new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"))
            : bytes;
          const registry = await new Response(body).json();
          if (registry?.schema === 1 && Array.isArray(registry.characters) && registry.characters.length
            && Array.isArray(registry.weapons) && Array.isArray(registry.environments)) {
            return registry;
          }
        }
      } catch (_) {
        // Cache absent, tronqué ou API de décompression indisponible.
      }
    }
    const response = await fetch(
      resolveAssetPath(`assets/modular/registry.json?v=${ASSET_VERSION}`),
      { cache: "default" },
    );
    if (!response.ok) throw new Error(`registre HTTP ${response.status}`);
    return response.json();
  }

  async function loadModularRoster() {
    if (typeof fetch !== "function") return;
    try {
      const registry = await fetchModularRegistry();
      modularRoster.characters = Array.isArray(registry.characters) ? registry.characters : [];
      registerPlayerActions(bitmapAssets.akioModular, "side");
      if (bitmapAssets.akioFpsBody) registerPlayerActions(bitmapAssets.akioFpsBody, "fps");
      modularRoster.weapons = Array.isArray(registry.weapons) ? registry.weapons : [];
      modularRoster.environments = Array.isArray(registry.environments) ? registry.environments : [];
      buildRegistryWorldProps(modularRoster.environments);
      modularRoster.ready = modularRoster.characters.length > 0;
      document.body.dataset.rosterCharacters = String(modularRoster.characters.length);
      document.body.dataset.rosterWeapons = String(modularRoster.weapons.length);
      applyRosterToGame(game);
      if (game.status === "playing") prepareWeaponSwap();
      if (game.status === "campaign") dispatchCampaignUpdated("roster");
    } catch (_) {
      // Le bestiaire historique reste un secours jouable hors serveur HTTP.
    }
  }

  const dom = {
    title: document.getElementById("title-screen"),
    briefing: document.getElementById("briefing-screen"),
    dojo: document.getElementById("dojo-screen"),
    campaign: document.getElementById("campaign-screen"),
    encounter: document.getElementById("encounter-screen"),
    pause: document.getElementById("pause-screen"),
    end: document.getElementById("end-screen"),
    startButton: document.getElementById("start-button"),
    continueButton: document.getElementById("continue-button")
      || document.getElementById("continue-game"),
    continueNote: document.getElementById("continue-note"),
    settingsButton: document.getElementById("settings-button")
      || document.getElementById("settings-toggle"),
    health: document.getElementById("hud-health"),
    healthText: document.getElementById("hud-health-text"),
    stamina: document.getElementById("hud-stamina"),
    staminaText: document.getElementById("hud-stamina-text"),
    posture: document.getElementById("hud-posture"),
    ammo: document.getElementById("hud-ammo"),
    seals: document.getElementById("hud-seals"),
    score: document.getElementById("hud-score"),
    objective: document.getElementById("hud-objective"),
    hudWeapon: document.getElementById("hud-weapon"),
    hudWeaponIcon: document.getElementById("hud-weapon-icon"),
    activeWeaponName: document.getElementById("hud-weapon-name"),
    activeWeaponFamily: document.getElementById("hud-weapon-slot"),
    touchAttack: document.getElementById("touch-attack"),
    touchDown: document.getElementById("touch-down"),
    touchSwap: document.getElementById("touch-weapon-swap"),
    mode: document.getElementById("view-mode-label"),
    hint: document.getElementById("context-hint"),
    bossBar: document.getElementById("boss-bar"),
    bossHealth: document.getElementById("boss-health"),
    partnerName: document.getElementById("partner-name"),
    partnerHealth: document.getElementById("partner-health"),
    bossName: document.getElementById("boss-name"),
    announce: document.getElementById("announcement"),
    damage: document.getElementById("damage-flash"),
    audioButton: document.getElementById("audio-button"),
    endTitle: document.getElementById("end-title"),
    endKicker: document.getElementById("end-kicker"),
    endMessage: document.getElementById("end-message"),
    endGlyph: document.getElementById("end-glyph"),
    endKills: document.getElementById("end-kills"),
    endTime: document.getElementById("end-time"),
    endRank: document.getElementById("end-rank"),
    endRestart: document.getElementById("restart-button"),
  };

  const controls = window.KageControls;
  const controlPrompt = (text) => controls?.prompt(text) ?? text;
  const input = {
    keys: new Set(),
    physicalKeys: new Map(),
    touches: new Map(),
    touchSprint: false,
    jumpQueued: false,
    lookPointerId: null,
    lookLastX: 0,
  };

  const MAPS = [
    [
      "111111111111111",
      "100000100000001",
      "101110101111101",
      "101000100000101",
      "101011111010101",
      "100010000010001",
      "111010111011101",
      "100010100000001",
      "101110101111101",
      "100000000100001",
      "101111110101101",
      "100000000100301",
      "101111111110001",
      "100000000000001",
      "111111111111111",
    ],
    [
      "111111111111111",
      "100000000000001",
      "101111011111101",
      "101000010000101",
      "101011110110101",
      "100010000010001",
      "111010111010111",
      "100000100000001",
      "101110101111101",
      "100010000010001",
      "101011111010101",
      "101000000010301",
      "101111011110001",
      "100000000000001",
      "111111111111111",
    ],
    // Maison des malades : neuf pièces de tatami reliées par des portes
    // étroites. Les cloisons forcent à fouiller les chambres sans produire
    // un labyrinthe arbitraire.
    [
      "11111111111111111",
      "10000100000100031",
      "10000100000000001",
      "10000000000100001",
      "10000100000100001",
      "11101111011111011",
      "10000100000100001",
      "10000100000000001",
      "10000000000100001",
      "10000100000100001",
      "10000100000100001",
      "11011110111110111",
      "10000100000100001",
      "10000100000000001",
      "10000000000100001",
      "10000100000100001",
      "11111111111111111",
    ],
    // Chapelle de route : cour carrée, pavillons latéraux et massif rituel
    // central. Le joueur peut contourner la cour par deux itinéraires.
    [
      "11111111111111111",
      "10001000000010001",
      "10000000000010001",
      "10001000000000001",
      "11011111011111011",
      "10001000000010001",
      "10001000000010001",
      "10001001110010001",
      "10000001110010001",
      "10001001110000001",
      "10001000000010001",
      "10001000000010001",
      "11101111101111011",
      "10001000000010001",
      "10000000000000001",
      "10001000000010031",
      "11111111111111111",
    ],
    // Archives du daimyō : salles de consultation et rayonnages réguliers,
    // avec une voie centrale qui conduit au registre contaminé.
    [
      "1111111111111111111",
      "1000001000001000031",
      "1000000000001000001",
      "1011101011100011001",
      "1011101011101011001",
      "1000001000001000001",
      "1110111110111110111",
      "1000001000001000001",
      "1011101011101011001",
      "1011100011100011001",
      "1000001000001000001",
      "1000001000001000001",
      "1101111110111111011",
      "1000001000001000001",
      "1011101011101011001",
      "1011101011100011001",
      "1000000000001000001",
      "1000001000001000001",
      "1111111111111111111",
    ],
    // 5. Kai — trois veines contournent la racine centrale et se rejoignent dans la grotte est.
    [
      "111111111111111111111",
      "111110000111111111111",
      "111000000000110001111",
      "110001111000110001111",
      "110011111100000000011",
      "111001000100111100011",
      "111000000000111110111",
      "100001100111100000011",
      "100001100000000003001",
      "100011100000100000001",
      "111001000110110000111",
      "110000001110010000011",
      "100001100110000000011",
      "101111110000111100011",
      "100001111111111100111",
      "100001111111111111111",
      "111111111111111111111",
    ],
    // 6. Shigure — le jardin en croissant sépare les deux galeries de la cloche.
    [
      "111111111111111111111",
      "100000100000001000001",
      "100000001030101000001",
      "100000100000001000001",
      "110011111000111110011",
      "110000100000001110011",
      "100000100000001000001",
      "100000100111001000001",
      "100100001111100001001",
      "100000100111001000001",
      "100000100000001000001",
      "110011111000111110011",
      "100000100000001000001",
      "100000100000001000001",
      "100000100000001000001",
      "110000000000000000011",
      "111111001101100111111",
      "111111000000000111111",
      "111111110000011111111",
      "111111111111111111111",
    ],
    // 7. Tsuru — les silos percent trois grandes allées et masquent la réserve sud-ouest.
    [
      "111111111111111111111111",
      "100000100000000001000001",
      "100000100110011001003001",
      "100000100000000001000001",
      "111001110000000111000001",
      "100000100110011001001001",
      "100000100110011000001001",
      "100000100110011001001001",
      "100100100110011001000001",
      "100100000110011001001001",
      "100100100000000001001001",
      "100000100000000001000001",
      "101111110011110011100011",
      "100000100000000001000001",
      "100000100000000101000001",
      "100000100010010001001001",
      "111111100010010000001001",
      "111111111111111111111111",
    ],
    // 8. Kurokawa — le chemin de ronde enveloppe la tour et la chambre du brasero.
    [
      "11111111111111111111111",
      "10000000000001000000001",
      "10000000100001000000001",
      "10000100100000000000001",
      "11100100111111111100111",
      "10000100000000000100001",
      "10000101100111000100001",
      "10000100100001000000001",
      "11100100103001000000101",
      "10000100100001000100101",
      "10000000100001000100001",
      "10000100111111000100001",
      "11100111111111001110011",
      "10000100000000000100001",
      "10000001000000000100001",
      "10000100000000000100001",
      "11111111111111111111111",
    ],
    // 9. Château — deux passages derrière les paravents mènent à la salle du trône.
    [
      "11111111111111111111111",
      "11000000000000000000011",
      "10001100000300000110001",
      "10001100100000100110001",
      "10000000100000100000001",
      "11010111100000111101011",
      "11000100000000000100011",
      "10000100110001100100001",
      "10000100110001100100001",
      "10100000000000000000101",
      "10001100110001100110001",
      "10111100111111100110111",
      "10001100011111000110001",
      "10001110010001001110001",
      "10001000000000000010001",
      "11111001000000010010001",
      "10000001000000010000001",
      "10000001110001110000001",
      "10000001000000010000001",
      "11111111000000011111111",
      "11111111111111111111111",
    ],
    // 10. Tokyo — deux circuits de quarantaine encadrent les sas et la chambre stérile.
    [
      "1111111111111111111111111",
      "1000000100000010000000001",
      "1000000100000010010003001",
      "1001100100000010010000001",
      "1001100000110010010000101",
      "1000000100000010000000001",
      "1110011111111110111001111",
      "1000001000000000100000001",
      "1000001001000000100110001",
      "1000001001000000100110001",
      "1110111001111001100000001",
      "1000000001000000100000001",
      "1000010001000000111110011",
      "1100111001000000100000011",
      "1000001001100111101111111",
      "1000001000000010001000001",
      "1000001001000000000000001",
      "1110111001000010001000001",
      "1000000001111111111111111",
      "1000000001111111111111111",
      "1111111111111111111111111",
    ],
    // 11. Neo-Edo — anneaux de serveurs et ouvertures décalées autour du noyau.
    [
      "1111111111111111111111111",
      "1000000000000000000000001",
      "1000000100000000010000001",
      "1000000100000000010000001",
      "1110011111100111111100111",
      "1000010000000000000100001",
      "1000010011000000100100001",
      "1000010010010000100100001",
      "1000000010001110100100001",
      "1110010010000000100100001",
      "1000010011003001100000001",
      "1000010010000000100100001",
      "1000010010110100100100001",
      "1000010010000100100100001",
      "1110010010000001100100111",
      "1000010000000000000100001",
      "1000011111110011111100001",
      "1000000000000000000100001",
      "1000000000000100000100001",
      "1000011100000100000000001",
      "1111110001111100000111111",
      "1111100110000111111111111",
      "1111100000000111111111111",
      "1111111111111111111111111",
    ],
  ];

  // Cloisons entre deux couloirs déjà accessibles, hors des traverses des caches.
  const FPS_BREACHES = {
    "contaminated-sanctuary": [6, 1], "kurokawa-donjon": [10, 11],
    "kurokawa-sick-house": [11, 10], "market-road-shrine": [5, 4], "daimyo-archive": [5, 12],
    "forest-root-heart": [10, 7], "bamboo-moon-sanctum": [13, 11],
    "fields-granary-cellar": [17, 10], "city-firewatch-vault": [5, 6],
    "castle-yomi-threshold": [7, 5], "modern-lab-containment": [6, 15],
    "cyber-yomi-mainframe": [7, 16], "rescue-watchfire": [5, 7],
    "rescue-wind": [9, 11], "rescue-mill": [11, 7], "rescue-platform": [18, 7],
    "rescue-relay": [12, 15],
  };
  const FPS_DEFS = [
    ...(window.KageLevels?.annexFpsMissions || []),
    ...(window.KageLevels?.campaignFpsMissions || []),
    ...(window.KageLevels?.rescueFpsMissions || []),
  ].map((definition) => ({
    ...definition,
    start: [...definition.start],
    altar: [...definition.altar],
    enemies: definition.enemies.map((position) => [...position]),
    rosterIds: [...(definition.rosterIds || [])],
    reward: definition.reward ? { ...definition.reward } : null,
  }));
  MAPS.push(...(window.KageLevels?.rescueFpsMissions || []).map(def => def.map));
  const FPS_ENGAGEMENT_ANGLES = [
    0,
    Math.PI,
    Math.PI / 2,
    -Math.PI / 2,
    Math.PI / 4,
    -3 * Math.PI / 4,
    3 * Math.PI / 4,
    -Math.PI / 4,
  ];
  const SIDE_AI_PROFILES = Object.freeze({
    walker: Object.freeze({
      sight: 220,
      hearing: 118,
      memory: 2.3,
      leash: 330,
      patrolRadius: 92,
      patrolWait: 0.72,
    }),
    sentinel: Object.freeze({
      sight: 255,
      hearing: 105,
      memory: 3,
      leash: 235,
      patrolRadius: 54,
      patrolWait: 1.15,
    }),
    brute: Object.freeze({
      sight: 185,
      hearing: 145,
      memory: 3.4,
      leash: 280,
      patrolRadius: 68,
      patrolWait: 1.05,
    }),
    boss: Object.freeze({
      sight: 420,
      hearing: 360,
      memory: 6,
      leash: 760,
      patrolRadius: 0,
      patrolWait: 0,
    }),
  });
  const FPS_AI_DEFAULTS = Object.freeze({
    sight: 8.5,
    hearing: 2.6,
    memory: 3.25,
    fov: Math.PI * 0.72,
    patrolRadius: 1.35,
    patrolWait: 0.8,
  });

  // Couloirs du second plan, entre les accessoires et à l'écart des seuils.
  // Les bornes portent sur le centre du corps, même quand il fait demi-tour.
  const ROADSIDE_ROUTES = {
    "kai-forest-pass": [["fox", 233, 345], ["raven", 1550, 1696], ["pilgrim", 2560, 2700]],
    "forest-abandoned-camp": [["raven", 158, 272], ["watch", 1568, 1702], ["fox", 2560, 2744]],
    "forest-root-sanctuary": [["moth", 156, 268], ["fox", 1330, 1570], ["pilgrim", 2615, 2673]],
    "shigure-bamboo-grove": [["raven", 728, 750], ["pilgrim", 1232, 1293], ["fox", 1666, 1776], ["watch", 2724, 2774]],
    "bamboo-hollow-path": [["umbrella", 150, 265], ["fox", 1550, 1650], ["raven", 2340, 2458]],
    "bamboo-moon-clearing": [["moth", 222, 336], ["pilgrim", 1150, 1282], ["fox", 1750, 1864], ["raven", 2266, 2340]],
    "tsuru-rice-fields": [["egret", 284, 324], ["farmer", 1700, 1854], ["fox", 2840, 2965]],
    "fields-drowned-paddies": [["umbrella", 162, 274], ["egret", 1420, 1650], ["watch", 2614, 2740]],
    "fields-mill-road": [["farmer", 330, 358], ["cat", 914, 1030], ["egret", 1722, 1733], ["watch", 2110, 2248]],
    "fields-burning-granary": [["raven", 266, 347], ["farmer", 1170, 1308], ["cat", 1550, 1640], ["watch", 2634, 2733]],
    "kurokawa-main-street": [["cat", 444, 478], ["pilgrim", 1158, 1260], ["raven", 1854, 1958, 254], ["watch", 1645, 1693]],
    "kurokawa-back-street": [["umbrella", 704, 757], ["cat", 872, 934], ["raven", 1430, 1484]],
    "kurokawa-market-east": [["cat", 1045, 1092], ["watch", 636, 680, 226], ["raven", 2263, 2296]],
    "city-castle-approach": [["raven", 154, 168], ["pilgrim", 600, 756], ["watch", 1318, 1508], ["cat", 2310, 2406]],
    "castle-lower-court": [["watch", 1250, 1361, 264], ["raven", 1527, 1578], ["cat", 1661, 1683]],
    "castle-residence": [["watch", 476, 584], ["moth", 1290, 1330], ["cat", 1987, 2012]],
    "castle-armory": [["watch", 222, 321], ["cat", 1530, 1624, 258], ["moth", 2240, 2323]],
    "castle-donjon": [["moth", 902, 928], ["watch", 1458, 1496], ["cat", 1750, 1798]],
    "castle-yomi-rift": [["moth", 155, 270], ["watch", 946, 1080], ["raven", 1611, 1741]],
    "tokyo-contemporary-rift": [["umbrella", 326, 486], ["cat", 1082, 1186], ["watch", 1565, 1690], ["raven", 2056, 2120]],
    "modern-subway-station": [["cat", 223, 345], ["commuter", 829, 857], ["watch", 2385, 2576]],
    "modern-quarantine-hospital": [["commuter", 1214, 1358], ["moth", 970, 1138], ["watch", 2197, 2398], ["cat", 2584, 2760]],
    "modern-metropolitan-lab": [["watch", 228, 357], ["commuter", 1655, 1820], ["drone", 2260, 2560]],
    "neo-edo-cyber-rift": [["drone", 746, 994], ["commuter", 1272, 1398], ["cat", 2140, 2336]],
    "cyber-neon-market": [["umbrella", 172, 212], ["drone", 640, 826], ["cat", 1597, 1812]],
    "cyber-maglev-ruins": [["cat", 178, 318], ["commuter", 1150, 1356], ["drone", 2692, 2930]],
    "cyber-yomi-datacenter": [["drone", 188, 307], ["watch", 942, 1095], ["drone", 2396, 2622]],
    "cyber-shogun-core": [["drone", 181, 288], ["drone", 949, 1108], ["moth", 1822, 1950]],
  };

  // Les identifiants de sauvegarde dépendent du lieu et du rôle. Les noms
  // et les répliques peuvent ainsi changer sans perdre une livraison.
  const TRAVELLERS = {
    "kai-forest-pass": {
      pilgrim: ["Nao", "Pèlerine", "Mon frère dort au sanctuaire. Porte-lui cette sandale. Je l’ai retrouvée au bord du torrent.", "Il reconnaîtra la tresse. Nous avons appris à la nouer ensemble."],
    },
    "forest-abandoned-camp": {
      watch: ["Gen", "Intendant du camp", "Les bûcherons ont laissé deux ballots. J’en garde un pour le chemin du retour.", "Ne marche pas sur les cendres. Sous la croûte, le bois brûle encore."],
    },
    "forest-root-sanctuary": {
      pilgrim: ["Sōta", "Bûcheron blessé", "J’ai traversé le torrent sur un pied. Ma sœur n’aurait jamais dû remonter la rive.", "Le torrent a baissé. Je peux presque voir le sentier de Nao."],
    },
    "shigure-bamboo-grove": {
      pilgrim: ["Ichi", "Facteur de flûtes", "Dans le dernier bambou coupé, j’ai trouvé ce billet. La dame à l’ombrelle doit le lire.", "J’ai taillé une flûte pour ma fille. Depuis le départ des soldats, j’ose à peine en jouer."],
      watch: ["Bun", "Éclaireur", "Une tige casse à droite et l’écho répond à gauche. Regarde les ombres.", "La pluie étouffe enfin le bruit des pas."],
    },
    "bamboo-hollow-path": {
      umbrella: ["Kaede", "Messagère", "J’attends un signal du bois de Shigure. J’ai déjà compté trois fausses alertes.", "Le papier huilé tient mieux la pluie que la soie."],
    },
    "bamboo-moon-clearing": {
      pilgrim: ["Kiyo", "Colporteuse", "Je vends ce que mon dos peut porter. Choisis bien, je reprends la route ce soir.", "Sous cette lune fendue, j’ai vu deux ombres suivre un seul homme."],
    },
    "tsuru-rice-fields": {
      farmer: ["Chika", "Rizicultrice", "Le moulin manque de semences saines. Confie ces grains à Minoru. Garde le sachet au sec.", "Les aigrettes ne se posent que dans les parcelles épargnées."],
    },
    "fields-drowned-paddies": {
      umbrella: ["Mio", "Passeuse", "La crue m’a pris ma barque. Mes réserves, elles, sont restées sur la digue.", "Au prochain éclair, regarde la ligne des piquets. L’ancien chemin passe là."],
      watch: ["Jirō", "Garde des digues", "Sur les passerelles, on voit venir les porteurs de peste bien avant le gué.", "Encore un orage comme celui-là et les vannes céderont."],
    },
    "fields-mill-road": {
      farmer: ["Minoru", "Meunier", "J’ai arrêté la roue. Un seul sac de riz noir et tout le village tombe malade.", "La farine colle aux doigts quand la pluie vient des rizières."],
      watch: ["Yori", "Veilleur", "Nous avons abrité les enfants au moulin. Marche doucement.", "Écoute. Ils recommencent à chanter."],
    },
    "fields-burning-granary": {
      farmer: ["Tae", "Glaneuse", "Les sacs portent tous la même marque. Le grenier livrait le château.", "J’ai gardé un peu de paille pour couvrir le puits."],
      watch: ["Isao", "Porte-feu", "Le vent pousse les flammes vers le nord. Reste à l’écart des braseros.", "Ton passage a soulevé une nuée d’étincelles."],
    },
    "kurokawa-main-street": {
      pilgrim: ["Fumi", "Sœur du temple", "Le puits de l’est est souillé. Apporte ce ruban rouge à Rin pour qu’elle en ferme l’accès.", "Que la cloche sonne assez fort pour couvrir les cris."],
      watch: ["Dai", "Sonneur", "Une corde neuve attend sous la cloche. Tire dessus pour réveiller la rue.", "J’entends la cloche même quand elle se tait."],
    },
    "kurokawa-back-street": {
      umbrella: ["Rin", "Puisatière", "J’ai noué le seau du couchant. Je ne sais rien du puits de l’est.", "Les toits donnent de l’eau claire quand il pleut."],
    },
    "kurokawa-market-east": {
      watch: ["Tora", "Garde du marché", "D’ici je vois les cornes du bœuf avant qu’il charge. Attire-le vers les palissades.", "Je descendrai quand le pavé cessera de trembler."],
    },
    "city-castle-approach": {
      pilgrim: ["Yae", "Marchande du rempart", "Je liquide le dernier paquet de l’échoppe. Au château, les prix doubleront.", "Mon échoppe ouvrira de nouveau au printemps."],
      watch: ["Ken", "Sentinelle", "Les meurtrières surveillent la route. Fais passer un garde devant le tireur.", "La relève ne viendra plus. Je reste."],
    },
    "castle-lower-court": {
      watch: ["Hiko", "Guetteur des coursives", "Le registre a quitté la cour. Demande à Ume dans la résidence.", "Les scribes ont laissé de l’encre sur les marches."],
    },
    "castle-residence": {
      watch: ["Ume", "Scribe du clan", "J’ai copié la dernière page du registre. Porte-la à Jin dans le donjon avant qu’on brûle les preuves.", "Le nom du Kanrei revient sur chaque commande de riz."],
    },
    "castle-armory": {
      watch: ["Hana", "Quartier-maître", "Le magasin ferme au coucher du soleil. J’ai droit à un seul retrait par voyageur.", "Huile ta lame avant que la brume ne la pique."],
    },
    "castle-donjon": {
      watch: ["Jin", "Archiviste", "Quelqu’un a arraché la dernière page du registre. Le sceau de la commande a disparu avec elle.", "Cette cire rouge vient du bureau du Kanrei."],
    },
    "castle-yomi-rift": {
      watch: ["Gorō", "Garde de la faille", "J’ai entendu un train au fond du puits. Qu’est-ce qu’un train, Akio ?", "La voix répète que les portes vont se fermer."],
    },
    "tokyo-contemporary-rift": {
      umbrella: ["Maki", "Infirmière", "Mon badge a encore du courant. Donne-le à Aoi, à l’hôpital. Elle pourra ouvrir la chambre froide.", "La ligne de secours passe sous le métro."],
      watch: ["Ren", "Agent de quarantaine", "Les lignes blanches au sol marquent la dernière zone propre.", "Le courant saute chaque fois que l’orage approche."],
    },
    "modern-subway-station": {
      commuter: ["Saki", "Responsable du kiosque", "Le dernier train est parti. Il reste un colis à retirer au guichet.", "Je garde les portes du quai fermées. Quelque chose rôde dans le tunnel."],
      watch: ["Jun", "Chef de quai", "Le quai fantôme apparaît sur les anciens plans. Cherche un accès au-dessus des voies.", "Même l’horloge de la gare a pris du retard."],
    },
    "modern-quarantine-hospital": {
      commuter: ["Aoi", "Biologiste", "Sans le badge de Maki, les poches de sang resteront sous clé.", "Le voyant vert s’allume encore une fois par heure."],
      watch: ["Kō", "Vigile", "La neige s’infiltre par les verrières. Garde ton souffle pour le labo.", "Le silence est revenu dans l’aile nord."],
    },
    "modern-metropolitan-lab": {
      watch: ["Ena", "Technicienne de garde", "Au sous-sol, le jet de la pompe peut refroidir un générateur en feu.", "J’ai isolé le circuit du laboratoire."],
      commuter: ["Kiri", "Interne", "Une copie des analyses a traversé la faille. Le fichier porte une date dans mille ans.", "J’ai coupé le réseau. La copie continue de répondre."],
    },
    "neo-edo-cyber-rift": {
      commuter: ["Nagi", "Moine-mémoire", "Le réseau efface nos noms. Livre cette clef à Sen au centre de données avant la prochaine purge.", "Ce sont les noms de ceux qui n’ont pas pu franchir la faille."],
    },
    "cyber-neon-market": {
      umbrella: ["Aya", "Courtière", "Le terminal accepte encore tes pièces anciennes. Tu peux réserver un lot.", "Le néon tient grâce aux batteries du maglev."],
    },
    "cyber-maglev-ruins": {
      commuter: ["Toki", "Conducteur", "Le dernier wagon transportait des souvenirs. Le train roulait à vide.", "Les rails vibrent quand le Shōgun rêve."],
    },
    "cyber-yomi-datacenter": {
      watch: ["Sen", "Gardienne des archives", "La purge a emporté tous les noms. Il reste une prise de secours sur le serveur.", "Je surveille la copie hors réseau."],
    },
    "cyber-shogun-core": {
      drone: ["K-07", "Relais de maintenance", "Accès local. Une surcharge des relais allume les dalles au pied des machines.", "Identifiant Akio reconnu. Liaison locale rétablie."],
    },
  };
  const ROAD_MAIL = [
    { from: "kai-forest-pass", to: "forest-root-sanctuary", item: "La sandale tressée", reply: "La tresse de Nao ! Elle a noué un brin de jonc pour chaque jour où je lui ai manqué.",
      thanks: "Sōta a repris la route. J’ai reconnu sa façon de siffler de l’autre côté du torrent." },
    { from: "shigure-bamboo-grove", to: "bamboo-hollow-path", item: "Le billet du flûtiste", reply: "Trois traits bleus… La patrouille a retrouvé la piste des convois. Je pars prévenir Tsuru.",
      thanks: "Kaede a fait porter la nouvelle à Tsuru. Les convois pourront passer cette nuit." },
    { from: "tsuru-rice-fields", to: "fields-mill-road", item: "Les grains de Tsuru", reply: "Des grains blancs, enfin ! Je les garde pour les semis. Nous mangerons les racines cet hiver.",
      thanks: "Minoru a mis les grains de côté. Au printemps, la première botte de riz sera pour lui." },
    { from: "kurokawa-main-street", to: "kurokawa-back-street", item: "Le ruban rouge", reply: "Je ferme le puits de l’est. Préviens Fumi que la réserve de pluie suffira.",
      thanks: "Rin a fermé le puits à temps. J’ai rempli les jarres du temple avec l’eau de pluie." },
    { from: "castle-residence", to: "castle-donjon", item: "La page dérobée", reply: "Voilà le sceau ! La commande venait du Kanrei lui-même. Je vais mettre la copie à l’abri.",
      thanks: "Jin a caché la page. Que le Kanrei brûle le registre, il restera un témoin." },
    { from: "tokyo-contemporary-rift", to: "modern-quarantine-hospital", item: "Le badge de Maki", reply: "La serrure répond. Dis à Maki que le sang pourra partir avec le prochain convoi.",
      thanks: "Le convoi de sang est arrivé. Aoi avait glissé mon badge dans la poche du chauffeur." },
    { from: "neo-edo-cyber-rift", to: "cyber-yomi-datacenter", item: "La clef des noms", reply: "Les noms reviennent, un par un. J’en vois un que j’avais oublié. Celui de ma mère.",
      thanks: "Sen a sauvé nos noms. Je les récite chaque matin, au cas où la machine oublierait encore." },
  ];
  const ROAD_SHOPS = ["forest-abandoned-camp", "bamboo-moon-clearing", "fields-drowned-paddies",
    "city-castle-approach", "castle-armory", "modern-subway-station", "cyber-neon-market"];

  function roadsideLife(areaId) {
    return (ROADSIDE_ROUTES[areaId] || []).map(([kind, left, right, y = SIDE_GROUND_Y], i) => ({
      kind, left, right, y, x: (left + right) / 2, facing: i % 2 ? -1 : 1,
      person: kind === "drone" && i > 0 ? null : TRAVELLERS[areaId]?.[kind],
      wait: 0, alarm: 0, time: left % 11, stride: 0, lift: 0, walking: false,
    }));
  }

  let game = createGameState();
  let lastTime = performance.now();
  let rafId = 0;

  function createGameState(loadoutOverride = persistedPlayerLoadout(), duelDefinition = null) {
    const loadout = normalizePlayerLoadout(loadoutOverride);
    const defeated = new Set(savedProgress()?.defeatedEnemyIds || []);
    const ammoByType = persistedAmmoMap();
    const rangedWeapon = arsenalWeaponById(loadout.ranged);
    const ammoType = rangedAmmoType(rangedWeapon);
    const ammoCapacity = rangedAmmoCapacity(rangedWeapon);
    return {
      status: "title",
      mode: "side",
      chapter: 0,
      health: 100,
      stamina: 100,
      ammo: clamp(Number(ammoByType[ammoType] ?? ammoCapacity), 0, ammoCapacity),
      ammoByType,
      seals: 0,
      contamination: persistedContamination(),
      kills: 0,
      score: 0,
      elapsed: 0,
      timeByAct: {},
      invulnerable: 0,
      engagementGrace: 0,
      hurtTimer: 0,
      deathTimer: 0,
      attackTimer: 0,
      attackDuration: PLAYER_ATTACK_DURATION,
      attackCooldown: 0,
      attackHitApplied: false,
      attackKind: "light",
      attackSpec: null,
      comboStep: 0,
      comboTimer: 0,
      comboQueued: false,
      interactionTimer: 0,
      interaction: null,
      recoil: null,
      weaponSwap: null,
      guardBroken: false,
      guardHeld: false,
      guardTimer: 0,
      parryTimer: 0,
      counterTimer: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      playerPosture: 0,
      playerPostureDelay: 0,
      perfectParries: 0,
      settings: persistedGameSettings(),
      rangedViewTimer: 0,
      lastRangedWeaponId: null,
      playerStagger: 0,
      shake: 0,
      hitStop: 0,
      hitConfirm: 0,
      hitConfirmMaterial: "flesh",
      hitConfirmPoint: { x: W / 2, y: H / 2 },
      transition: 0,
      transitionLabel: "",
      pendingTravel: null,
      portalConfirmation: null,
      activeCheckpointId: null,
      consumedCheckpointIds: new Set(),
      takenPickupIds: new Set(),
      openedSupplyIds: new Set(),
      brokenScenery: new Map(),
      sceneryFires: new Map(),
      sceneryFlights: [],
      looseArmor: [],
      restoringProgress: false,
      loadout,
      activeWeaponSlot: "primary",
      activeWeaponId: loadout.primary,
      weaponIndex: Math.max(0, KATANA_IDS.indexOf(loadout.primary)),
      loadoutReturnStatus: "briefing",
      campaignReturnStatus: "playing",
      campaignEventCache: new Set(),
      campaignCompatibilityMode: persistedCampaignCompatibilityMode(),
      side: makeSideState(),
      fps: {
        current: 0,
        missions: duelDefinition ? [makeFpsMission(0, new Set(), duelDefinition)]
          : FPS_DEFS.map((_, index) => makeFpsMission(index, defeated)),
        zBuffer: new Array(320).fill(20),
      },
    };
  }

  function savedProgress() {
    try {
      return window.KageSave?.getProgress?.()
        || window.KageSave?.load?.()?.progress
        || null;
    } catch (_) {
      return null;
    }
  }

  function campaignActs() {
    return Object.values(window.KageLevels?.campaignActs || {})
      .filter((act) => act && typeof act === "object")
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  }

  function campaignMetaForArea(area = currentSideArea()) {
    const saved = (() => {
      try { return window.KageSave?.load?.()?.campaign || {}; } catch (_) { return {}; }
    })();
    const zoneId = area?.campaignZoneId
      || window.KageLevels?.campaignRuntime?.areaToZoneId?.[area?.id]
      || area?.id
      || game?.side?.areaId
      || saved.currentZoneId
      || "forest-kaido-trail";
    const actOrder = clamp(Number(area?.actOrder || saved.currentActOrder || 1), 1, 7);
    const actId = area?.actId
      || campaignActs().find((act) => Number(act.order) === actOrder)?.id
      || saved.currentActId
      || "act-01-forest";
    return { zoneId, actId, actOrder };
  }

  function syncCampaignVisit(area = currentSideArea()) {
    const meta = campaignMetaForArea(area);
    try {
      window.KageSave?.visitCampaignZone?.(meta.zoneId, meta.actId, meta.actOrder);
    } catch (_) {
      // La campagne reste jouable en mémoire si le stockage est indisponible.
    }
    const zoneVisitKey = `visit:${meta.zoneId}`;
    if (!game?.campaignEventCache?.has(zoneVisitKey)) {
      game?.campaignEventCache?.add(zoneVisitKey);
      advanceQuestProgress("visit", { id: meta.zoneId, unique: true });
    }
    const environmentIndex = Number(area?.environmentIndex);
    if (environmentIndex === 3 || environmentIndex === 4) {
      advanceQuestProgress("era", { id: meta.zoneId, unique: true });
    }
    return meta;
  }

  function questDefinition(questId) {
    return QUEST_DEFINITIONS.find((entry) => entry.id === questId) || null;
  }

  function ensureQuestStates() {
    try {
      const profile = window.KageSave?.load?.();
      if (!profile?.campaign?.quests) return [];
      let changed = false;
      for (const definition of QUEST_DEFINITIONS) {
        if (profile.campaign.quests[definition.id]) continue;
        profile.campaign.quests[definition.id] = {
          status: definition.id === QUEST_DEFINITIONS[0].id ? "active" : "available",
          progress: 0,
          target: definition.target,
          updatedAt: Date.now(),
        };
        if (
          definition.id === QUEST_DEFINITIONS[0].id
          && !profile.campaign.acceptedQuestIds.includes(definition.id)
        ) {
          profile.campaign.acceptedQuestIds.push(definition.id);
        }
        changed = true;
      }
      if (changed) window.KageSave.save(profile);
      return QUEST_DEFINITIONS;
    } catch (_) {
      return QUEST_DEFINITIONS;
    }
  }

  function advanceQuestProgress(eventName, context = {}) {
    try {
      const profile = window.KageSave?.load?.();
      if (!profile?.campaign?.quests) return [];
      const changed = [];
      for (const definition of QUEST_DEFINITIONS) {
        if (definition.event !== eventName) continue;
        if (
          definition.targetId
          && ![
            context.id,
            ...(Array.isArray(context.aliases) ? context.aliases : []),
          ].includes(definition.targetId)
        ) continue;
        const state = profile.campaign.quests[definition.id];
        if (!state || state.status !== "active") continue;
        const eventKey = context.unique
          ? `quest:${definition.id}:${eventName}:${String(context.id || "")}`
          : "";
        if (eventKey && game?.campaignEventCache?.has(eventKey)) continue;
        if (eventKey) game?.campaignEventCache?.add(eventKey);
        const previousProgress = Math.max(0, Number(state.progress) || 0);
        const derivedProgress = eventName === "visit"
          ? profile.campaign.visitedZoneIds.length
          : previousProgress + Math.max(1, Number(context.amount) || 1);
        state.progress = Math.min(definition.target, Math.max(previousProgress, derivedProgress));
        state.status = state.progress >= definition.target ? "ready" : "active";
        state.updatedAt = Date.now();
        changed.push({ id: definition.id, status: state.status, progress: state.progress });
      }
      if (changed.length) window.KageSave.save(profile);
      return changed;
    } catch (_) {
      return [];
    }
  }

  function acceptQuest(questId) {
    const definition = questDefinition(questId);
    if (!definition) return { ok: false, reason: "unknown" };
    try {
      const profile = window.KageSave.load();
      const state = profile.campaign.quests[definition.id];
      if (!state || state.status !== "available") return { ok: false, reason: "state" };
      state.status = "active";
      state.acceptedAt = Date.now();
      /*
       * Un contrat reste solvable lorsqu'il est accepté après l'événement.
       * C'est indispensable pour les boss persistants : Aka-Ushi ne réapparaît
       * pas seulement pour permettre de réclamer une mission oubliée.
       */
      if (definition.event === "boss" && definition.targetId) {
        const bossAlreadyDefeated = profile.bosses?.[definition.targetId] === true;
        if (bossAlreadyDefeated) state.progress = definition.target;
      } else if (definition.event === "visit") {
        state.progress = Math.min(
          definition.target,
          Math.max(Number(state.progress) || 0, profile.campaign.visitedZoneIds.length),
        );
      } else if (definition.event === "kill") {
        state.progress = Math.min(
          definition.target,
          Math.max(
            Number(state.progress) || 0,
            Number(profile.progress?.kills) || 0,
            Number(game?.kills) || 0,
          ),
        );
      } else if (definition.event === "era") {
        const visitedFutureEra = profile.campaign.visitedZoneIds.some((zoneId) => {
          const areaId = window.KageLevels?.campaignRuntime?.zoneToAreaId?.[zoneId];
          return Number(window.KageLevels?.areas?.[areaId]?.actOrder) >= 6;
        });
        if (visitedFutureEra) state.progress = definition.target;
      }
      if ((Number(state.progress) || 0) >= definition.target) {
        state.progress = definition.target;
        state.status = "ready";
      }
      if (!profile.campaign.acceptedQuestIds.includes(definition.id)) {
        profile.campaign.acceptedQuestIds.push(definition.id);
      }
      window.KageSave.save(profile);
      return { ok: true, quest: { ...state } };
    } catch (_) {
      return { ok: false, reason: "storage" };
    }
  }

  function claimQuest(questId) {
    const definition = questDefinition(questId);
    if (!definition) return { ok: false, reason: "unknown" };
    try {
      const profile = window.KageSave.load();
      const state = profile.campaign.quests[definition.id];
      if (!state || state.status !== "ready") return { ok: false, reason: "state" };
      const reward = definition.reward || {};
      for (const currencyId of ["mon", "tamahagane", "yomiAsh"]) {
        profile.currencies[currencyId] = Math.max(
          0,
          Number(profile.currencies[currencyId] || 0) + Math.max(0, Number(reward[currencyId]) || 0),
        );
      }
      profile.hub.supplies += Math.max(0, Number(reward.supplies) || 0);
      profile.hub.reputation += Math.max(0, Number(reward.reputation) || 0);
      if (
        reward.unlockWeapon
        && arsenalWeaponById(reward.unlockWeapon)
        && !profile.unlocks.weapons.includes(reward.unlockWeapon)
      ) {
        profile.unlocks.weapons.push(reward.unlockWeapon);
      }
      state.status = "completed";
      state.claimedAt = Date.now();
      if (!profile.campaign.completedQuestIds.includes(definition.id)) {
        profile.campaign.completedQuestIds.push(definition.id);
      }
      const saved = window.KageSave.save(profile);
      announce(`CONTRAT ACCOMPLI — ${definition.title.toUpperCase()}`);
      return { ok: true, quest: { ...saved.campaign.quests[definition.id] }, reward: { ...reward } };
    } catch (_) {
      return { ok: false, reason: "storage" };
    }
  }

  function campaignObjectiveReward(objective, meta, completeAct) {
    const actOrder = clamp(Math.round(Number(meta?.actOrder) || 1), 1, 7);
    const bossObjective = Boolean(objective?.targetEnemyId)
      || ["boss", "defeat-boss"].includes(String(objective?.type || "").toLowerCase());
    const authored = objective?.reward && typeof objective.reward === "object"
      ? objective.reward
      : {};
    return {
      mon: 55 + actOrder * 15
        + (bossObjective ? 55 : 0)
        + (completeAct ? 90 : 0)
        + Math.max(0, Number(authored.mon) || 0),
      tamahagane: 1
        + (bossObjective ? 1 : 0)
        + (completeAct ? 1 : 0)
        + Math.max(0, Number(authored.tamahagane) || 0),
      yomiAsh: (bossObjective ? 1 : 0)
        + (completeAct ? 1 : 0)
        + Math.max(0, Number(authored.yomiAsh) || 0),
      supplies: (completeAct ? 1 : 0)
        + Math.max(0, Number(authored.supplies) || 0),
      reputation: 8 + actOrder * 2
        + (completeAct ? 20 : 0)
        + Math.max(0, Number(authored.reputation) || 0),
    };
  }

  function campaignObjectiveState(objectiveOrId) {
    const objectiveId = typeof objectiveOrId === "string"
      ? objectiveOrId
      : objectiveOrId?.id;
    if (!objectiveId) return null;
    try {
      const save = window.KageSave;
      if (save?.getCampaignObjectiveState) return save.getCampaignObjectiveState(objectiveId);
      return save?.load?.()?.campaign?.objectiveStates?.[objectiveId] || null;
    } catch (_) {
      return null;
    }
  }

  function campaignObjectiveCompleted(objectiveOrId) {
    const objectiveId = typeof objectiveOrId === "string"
      ? objectiveOrId
      : objectiveOrId?.id;
    if (!objectiveId) return false;
    try {
      if (window.KageSave?.isCampaignObjectiveComplete) {
        return window.KageSave.isCampaignObjectiveComplete(objectiveId);
      }
      const campaign = window.KageSave?.load?.()?.campaign;
      return Boolean(
        campaign?.completedObjectiveIds?.includes(objectiveId)
        || campaign?.objectiveStates?.[objectiveId]?.completed,
      );
    } catch (_) {
      return false;
    }
  }

  function campaignObjectiveProgress(objective) {
    const state = campaignObjectiveState(objective) || {};
    const target = Math.max(
      1,
      Number(objective?.targetCount)
        || Number(state.target)
        || (Array.isArray(objective?.targetIds) ? objective.targetIds.length : 1),
    );
    const interactedTargetIds = Array.isArray(state.interactedTargetIds)
      ? [...new Set(state.interactedTargetIds.filter(Boolean))]
      : [];
    const completed = campaignObjectiveCompleted(objective);
    const progress = completed
      ? target
      : clamp(
          Math.max(Number(state.progress) || 0, interactedTargetIds.length),
          0,
          target,
        );
    return {
      completed,
      progress,
      target,
      interactedTargetIds,
      lastTargetId: state.lastTargetId || null,
    };
  }

  function campaignActCompletionReward() {
    return {
      mon: 90,
      tamahagane: 1,
      yomiAsh: 1,
      supplies: 1,
      reputation: 20,
    };
  }

  function finalizeCurrentCampaignZoneIfReady(reason = "area-secured") {
    const area = currentSideArea();
    const objectives = Array.isArray(area?.objectives) ? area.objectives : [];
    if (
      !area?.campaignZoneId
      || !objectives.length
      || game.side.enemies.some(isEnemyAlive)
      || objectives.some((objective) => !campaignObjectiveCompleted(objective))
    ) return false;
    try {
      const before = window.KageSave.load();
      const meta = campaignMetaForArea(area);
      const acts = campaignActs();
      const act = window.KageLevels?.campaignActs?.[meta.actId]
        || acts.find((entry) => entry.id === meta.actId);
      const actAreaIds = Array.isArray(act?.areaIds) ? act.areaIds : [];
      const allActZonesComplete = actAreaIds.length > 0
        && actAreaIds.every((areaId) => {
          if (areaId === area.id) return true;
          const candidate = sideAreaById(areaId);
          const zoneId = candidate?.campaignZoneId
            || window.KageLevels?.campaignRuntime?.areaToZoneId?.[areaId]
            || areaId;
          return before.campaign.completedZoneIds.includes(zoneId);
        });
      const zoneAlreadyCompleted = before.campaign.completedZoneIds.includes(meta.zoneId);
      const actAlreadyCompleted = before.campaign.completedActs.includes(meta.actId);
      if (zoneAlreadyCompleted && (!allActZonesComplete || actAlreadyCompleted)) return false;
      const nextAct = acts.find((entry) => Number(entry.order) === meta.actOrder + 1);
      window.KageSave.completeCampaignObjective(objectives.at(-1).id, {
        reason,
        actId: meta.actId,
        zoneId: meta.zoneId,
        completeZone: true,
        completeAct: allActZonesComplete,
        nextActId: allActZonesComplete ? nextAct?.id : "",
        actCompletionReward: campaignActCompletionReward(),
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  function progressionBudgetPreview() {
    const empty = () => ({
      mon: 0,
      tamahagane: 0,
      yomiAsh: 0,
      supplies: 0,
      reputation: 0,
    });
    const add = (target, reward = {}) => {
      for (const key of Object.keys(target)) {
        target[key] += Math.max(0, Number(reward[key]) || 0);
      }
      return target;
    };
    const objectives = empty();
    for (const act of campaignActs()) {
      const areaIds = Array.isArray(act.areaIds) ? act.areaIds : [];
      areaIds.forEach((areaId, index) => {
        const area = sideAreaById(areaId);
        for (const objective of area?.objectives || []) {
          add(
            objectives,
            campaignObjectiveReward(
              objective,
              { actOrder: Number(act.order) || 1 },
              index === areaIds.length - 1,
            ),
          );
        }
      });
    }
    const requiredFps = empty();
    for (const mission of window.KageLevels?.campaignFpsMissions || []) {
      add(requiredFps, mission.reward?.currencies);
    }
    const contracts = empty();
    for (const definition of QUEST_DEFINITIONS) add(contracts, definition.reward);
    const facilityCosts = {
      mon: ["infirmary", "dojo"].reduce((sum, facilityId) => {
        const definition = HUB_FACILITIES[facilityId];
        return sum + [1, 2, 3, 4].reduce(
          (facilitySum, level) => facilitySum + definition.baseCost * level,
          0,
        );
      }, 0),
      tamahagane: [1, 2, 3, 4].reduce(
        (sum, level) => sum + HUB_FACILITIES.forge.baseCost * level,
        0,
      ),
      yomiAsh: [1, 2, 3, 4].reduce(
        (sum, level) => sum + HUB_FACILITIES.shrine.baseCost * level,
        0,
      ),
      weaponRankFiveTamahagane: [0, 1, 2, 3, 4].reduce(
        (sum, level) => sum + 1 + level * 2,
        0,
      ),
    };
    const guaranteed = empty();
    add(guaranteed, objectives);
    add(guaranteed, requiredFps);
    return {
      objectives,
      requiredFps,
      contracts,
      guaranteed,
      facilityCosts,
    };
  }

  function markCampaignObjectiveCompleted(objective, reason = "runtime") {
    if (!objective?.id) return false;
    const area = currentSideArea();
    const meta = campaignMetaForArea(area);
    try {
      const before = window.KageSave.load();
      if (before.campaign.completedObjectiveIds.includes(objective.id)) return false;
      const areaObjectives = Array.isArray(area?.objectives) ? area.objectives : [];
      const completedAfter = new Set([
        ...before.campaign.completedObjectiveIds,
        objective.id,
      ]);
      const completeZone = areaObjectives.length > 0
        && areaObjectives.every((entry) => completedAfter.has(entry.id))
        && game.side.enemies.every((enemy) => !isEnemyAlive(enemy));
      const acts = campaignActs();
      const act = window.KageLevels?.campaignActs?.[meta.actId]
        || acts.find((entry) => entry.id === meta.actId);
      const actAreaIds = Array.isArray(act?.areaIds) ? act.areaIds : [];
      const allActZonesComplete = completeZone
        && actAreaIds.length > 0
        && actAreaIds.every((areaId) => {
          if (areaId === game.side.areaId) return true;
          const actArea = sideAreaById(areaId);
          const zoneId = actArea?.campaignZoneId
            || window.KageLevels?.campaignRuntime?.areaToZoneId?.[areaId]
            || areaId;
          return before.campaign.completedZoneIds.includes(zoneId);
        });
      const nextAct = acts.find((entry) => Number(entry.order) === meta.actOrder + 1);
      window.KageSave.completeCampaignObjective(objective.id, {
        reason,
        actId: meta.actId,
        zoneId: meta.zoneId,
        completeZone,
        completeAct: allActZonesComplete,
        nextActId: allActZonesComplete ? nextAct?.id : "",
        progress: Math.max(1, Number(objective.targetCount) || 1),
        target: Math.max(1, Number(objective.targetCount) || 1),
        reward: campaignObjectiveReward(objective, meta, allActZonesComplete),
        actCompletionReward: campaignActCompletionReward(),
      });
      announce(`OBJECTIF ACCOMPLI — ${String(objective.label || objective.id).toUpperCase()}`);
      return true;
    } catch (_) {
      return false;
    }
  }

  function evaluateCampaignObjectives(reason, context = {}) {
    const area = currentSideArea();
    const objectives = Array.isArray(area?.objectives) ? area.objectives : [];
    const aliases = new Set([
      context.id,
      ...(Array.isArray(context.aliases) ? context.aliases : []),
    ].filter(Boolean));
    let completed = 0;
    for (const objective of objectives) {
      const type = String(objective.type || "").toLowerCase();
      const method = String(objective.completionMethod || "").toLowerCase();
      let matches = false;
      if (reason === "boss") {
        matches = (method === "enemy-death" || ["boss", "defeat-boss"].includes(type))
          && (!objective.targetEnemyId || aliases.has(objective.targetEnemyId));
      } else if (reason === "clear") {
        matches = (method === "area-clear" || type === "defense")
          && game.side.enemies.every((enemy) => !isEnemyAlive(enemy));
      } else if (reason === "checkpoint") {
        const targetIds = Array.isArray(objective.targetIds)
          ? objective.targetIds.filter(Boolean)
          : [];
        matches = method === "checkpoint-reach"
          && (!targetIds.length || aliases.has(targetIds[0]));
      }
      if (matches && markCampaignObjectiveCompleted(objective, reason)) completed += 1;
    }
    if (game.side.enemies.every((enemy) => !isEnemyAlive(enemy))) {
      finalizeCurrentCampaignZoneIfReady(reason);
    }
    return completed;
  }

  function interactCampaignObjectiveTarget(portal) {
    const area = currentSideArea();
    const objective = (area?.objectives || []).find(
      (entry) => entry.id === portal?.objectiveId,
    );
    if (!objective || portal?.type !== "objective" || !portal.objectiveTargetId) {
      announce("CETTE CIBLE N'EST LIEE A AUCUN OBJECTIF");
      return false;
    }
    const current = campaignObjectiveProgress(objective);
    if (current.completed) {
      announce("OBJECTIF DEJA ACCOMPLI");
      return true;
    }
    if (
      portal.requiresAreaClear
      && game.side.enemies.some(isEnemyAlive)
    ) {
      const remaining = game.side.enemies.filter(isEnemyAlive).length;
      announce(`SECURISEZ D'ABORD LA ZONE - ${remaining} INFECTE${remaining > 1 ? "S" : ""}`);
      return false;
    }
    if (current.interactedTargetIds.includes(portal.objectiveTargetId)) {
      announce(`${String(portal.actionLabel || "CIBLE TRAITEE").toUpperCase()} - DEJA FAIT`);
      return true;
    }
    const interactedTargetIds = [
      ...current.interactedTargetIds,
      portal.objectiveTargetId,
    ];
    const progress = Math.min(current.target, interactedTargetIds.length);
    window.KageSave?.setCampaignObjectiveState?.(objective.id, {
      areaId: area.id,
      zoneId: area.campaignZoneId || area.id,
      completionMethod: objective.completionMethod,
      progress,
      target: current.target,
      interactedTargetIds,
      lastTargetId: portal.objectiveTargetId,
      lastReason: "manual-target",
    });
    const target = area.objectiveTargets?.find((entry) => entry.id === portal.objectiveTargetId);
    const cue = OBJECTIVE_CUES[target?.propFile];
    performInteraction(cue, portal.x, portal.floorY ?? SIDE_GROUND_Y);
    signalAt("objective", portal.x, portal.floorY ?? SIDE_GROUND_Y);
    if (cue && window.gameAudio?.playObjectiveCue) playAudio("playObjectiveCue", cue);
    else playAudio("playPickup");
    game.shake = Math.max(game.shake, 2.4);
    if (progress >= current.target) {
      markCampaignObjectiveCompleted(objective, "manual-targets");
    } else {
      announce(
        `${String(portal.actionLabel || "CIBLE TRAITEE").toUpperCase()} - ${progress}/${current.target}`,
      );
    }
    persistRunProgress({
      areaId: area.id,
      health: game.health,
    });
    return true;
  }

  function persistRunProgress(patch = {}) {
    if (!window.KageSave?.setProgress || !game || game.duel || game.restoringProgress) return null;
    const previous = savedProgress();
    const areaId = patch.areaId || game.side?.areaId || sideAreaIdForChapter(game.chapter);
    const area = sideAreaById(areaId);
    const chapter = area?.chapterId === "castle" ? 1 : game.chapter;
    try {
      return window.KageSave.setProgress({
        chapter,
        highestChapter: chapter,
        areaId,
        spawnId: patch.spawnId || previous?.spawnId || "prologue",
        checkpoint: patch.checkpoint || game.activeCheckpointId || "",
        health: clamp(Number(patch.health ?? game.health), 1, 100),
        seals: Math.max(0, Number(patch.seals ?? game.seals) || 0),
        legacySealIds: game.fps.missions
          .filter((mission) => !mission.campaignMission && !mission.optional && mission.purified)
          .map((mission) => mission.id),
        kills: Math.max(0, Number(patch.kills ?? game.kills) || 0),
        score: Math.max(0, Number(patch.score ?? game.score) || 0),
        elapsed: Math.max(0, Number(patch.elapsed ?? game.elapsed) || 0),
        timeByAct: game.timeByAct,
        visitedAreas: [...new Set(game.side?.visitedAreas || [])],
        takenPickupIds: [...game.takenPickupIds],
        openedSupplyIds: [...game.openedSupplyIds],
        brokenSceneryIds: [...game.brokenScenery.keys()],
        sceneryFireEnds: Object.fromEntries(Array.from(game.sceneryFires, ([id, fire]) => [id, fire.end])),
        consumedCheckpointIds: [...game.consumedCheckpointIds],
        started: patch.started !== false,
        completed: Boolean(game.epilogue || patch.completed),
      });
    } catch (_) {
      return null;
    }
  }

  // En quittant le jeu actif, garder le chrono sans déplacer le point de
  // reprise ni remplacer les PV sauvegardés par ceux du combat en cours.
  function persistRunTime(profile = null) {
    if (game.duel || !game.elapsed) return;
    const progress = profile?.progress || savedProgress();
    if (!progress?.started || progress.elapsed >= game.elapsed) return;
    const clock = { elapsed: game.elapsed, timeByAct: game.timeByAct };
    if (profile) Object.assign(progress, clock); // Le refuge écrit déjà le profil.
    else window.KageSave?.setProgress?.(clock);
  }

  function restoreRunProgress() {
    const progress = savedProgress();
    if (!progress?.started || (progress.completed && !window.KageSave?.hasContinue?.())) return false;
    game.epilogue = Boolean(progress.completed);
    game.restoringProgress = true;
    game.chapter = clamp(Number(progress.chapter) || 0, 0, 1);
    game.health = clamp(Number(progress.health) || 100, 1, 100);
    const legacyMissions = game.fps.missions.filter((mission) =>
      !mission.campaignMission && !mission.optional);
    // Les anciennes chroniques ne connaissaient que le nombre de sceaux.
    const seals = progress.legacySealIds?.length
      ? legacyMissions.filter((mission) => progress.legacySealIds.includes(mission.id))
      : legacyMissions.slice(0, Math.max(0, Number(progress.seals) || 0));
    game.seals = seals.length;
    for (const mission of seals) {
      mission.purified = true;
      for (const enemy of mission.enemies) {
        enemy.dead = true;
        enemy.hp = 0;
      }
    }
    game.kills = Math.max(0, Number(progress.kills) || 0);
    game.score = Math.max(0, Number(progress.score) || 0);
    game.elapsed = Math.max(0, Number(progress.elapsed) || 0);
    game.timeByAct = progress.timeByAct || {};
    game.takenPickupIds = new Set(progress.takenPickupIds || []);
    game.openedSupplyIds = new Set(progress.openedSupplyIds || []);
    game.brokenScenery = new Map((progress.brokenSceneryIds || []).map(id => [id, -1]));
    game.sceneryFires = new Map(Object.entries(progress.sceneryFireEnds || {}).map(([id, end]) => [id, { end }]));
    for (const mission of game.fps.missions) {
      if (mission.detour && game.takenPickupIds.has(mission.detour.id)) openFpsShortcut(mission);
      if (mission.breach && game.brokenScenery.has(mission.breach.id)) openFpsCell(mission, mission.breach);
    }
    game.consumedCheckpointIds = new Set(
      (progress.consumedCheckpointIds || []).filter(id => id !== "kai-forest-entry"),
    );
    game.side.visitedAreas = [...new Set([
      ...(progress.visitedAreas || []),
      game.side.areaId,
    ])];
    const areas = window.KageLevels?.areas || {};
    let areaId = progress.areaId;
    if (!Object.hasOwn(areas, areaId)) {
      // Une ancienne chronique peut ne connaître que l'identifiant de zone.
      const campaign = window.KageSave?.load?.()?.campaign;
      const byZone = window.KageLevels?.campaignRuntime?.zoneToAreaId || {};
      const lastVisit = campaign?.visitedZoneIds?.includes(campaign.currentZoneId)
        ? byZone[campaign.currentZoneId] : null;
      areaId = [byZone[areaId], lastVisit, sideAreaIdForChapter(game.chapter)]
        .find(id => typeof id === "string" && Object.hasOwn(areas, id));
    }
    const area = sideAreaById(areaId);
    const checkpoint = area?.checkpoints?.find(point => point.id === progress.checkpoint);
    game.activeCheckpointId = checkpoint?.id || null;
    if (checkpoint) game.consumedCheckpointIds.add(checkpoint.id);
    const spawns = area?.spawns || {};
    const spawnId = Object.hasOwn(spawns, progress.spawnId)
      ? progress.spawnId
      : checkpoint?.spawnId || Object.keys(spawns)[0];
    const restored = setCurrentSideArea(areaId, spawnId, true);
    game.restoringProgress = false;
    return restored;
  }

  function sideAreaById(areaId) {
    return window.KageLevels?.areas?.[areaId] || null;
  }

  function sideAreaIdForChapter(chapter) {
    if (chapter === 0) {
      return window.KageLevels?.chapters?.village?.entryAreaId
        || window.KageLevels?.startAreaId
        || "legacy-village";
    }
    return window.KageLevels?.chapters?.castle?.entryAreaId
      || "legacy-castle";
  }

  function sidePlatformById(area, platformId) {
    if (!platformId || !Array.isArray(area?.platforms)) return null;
    return area.platforms.find((platform) => platform.id === platformId) || null;
  }

  function sideEnemyAiProfileName(definition, massive) {
    if (massive || definition.boss) return "boss";
    if (definition.ai?.profile) return definition.ai.profile;
    if (definition.platformId) return "sentinel";
    if (definition.roster === "special") return "brute";
    return "walker";
  }

  function persistedBossDefeated(...ids) {
    try {
      const bosses = window.KageSave?.load?.()?.bosses || {};
      return ids.filter(Boolean).some((id) => bosses[id] === true);
    } catch (_) {
      return false;
    }
  }

  function persistedBossRuntime(...ids) {
    try {
      return window.KageSave?.getBossRuntime?.(...ids.filter(Boolean)) || null;
    } catch (_) {
      return null;
    }
  }

  function persistedCampaignAreaCleared(areaId, area = sideAreaById(areaId)) {
    if (!area?.checkpointPolicy?.preserveEnemies) return false;
    const zoneId = area.campaignZoneId
      || window.KageLevels?.campaignRuntime?.areaToZoneId?.[areaId]
      || areaId;
    try {
      const completedZoneIds = window.KageSave?.load?.()?.campaign?.completedZoneIds;
      return Array.isArray(completedZoneIds) && completedZoneIds.includes(zoneId);
    } catch (_) {
      return false;
    }
  }

  function bossRuntimeSnapshot(enemy) {
    if (!enemy?.boss) return null;
    return {
      areaId: game?.side?.areaId || "",
      hp: Math.max(0, Number(enemy.hp) || 0),
      maxHp: Math.max(1, Number(enemy.maxHp) || 1),
      phase: Math.max(1, Number(enemy.massivePhase) || 1),
      dead: Boolean(enemy.dead || enemy.dying || enemy.hp <= 0),
      detachablePartAttached: enemy.detachablePartAttached !== false,
      brokenPropIds: enemy.brokenPropIds || [],
      armGuard: enemy.armGuard || 0,
      legGuard: enemy.legGuard || 0,
      detachedEquipment: enemy.detachedEquipment
        ? {
            weaponId: String(enemy.detachedEquipment.weaponId || ""),
            x: Number(enemy.detachedEquipment.x) || 0,
            bottomY: Number(enemy.detachedEquipment.bottomY) || SIDE_GROUND_Y,
            width: Math.max(1, Number(enemy.detachedEquipment.width) || 112),
            damage: Math.max(0, Number(enemy.detachedEquipment.damage) || 14),
            cooldown: Math.max(0, Number(enemy.detachedEquipment.cooldown) || 0),
            active: enemy.detachedEquipment.active !== false,
          }
        : null,
    };
  }

  function persistBossRuntime(enemy, aliases = []) {
    const snapshot = bossRuntimeSnapshot(enemy);
    if (!snapshot) return false;
    const ids = [...new Set([
      enemy.sourceId,
      enemy.rosterId,
      enemy.profileId,
      enemy.encounterId,
      enemy.modularEntry?.id,
      ...aliases,
    ].filter(Boolean))];
    try {
      const canonicalId = ids[0];
      if (!canonicalId) return false;
      window.KageSave?.setBossRuntime?.(canonicalId, {
        ...snapshot,
        aliases: ids.slice(1),
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  function createSideEnemyAi(definition, area, width, height, index, massive) {
    const profileName = sideEnemyAiProfileName(definition, massive);
    const defaults = SIDE_AI_PROFILES[profileName] || SIDE_AI_PROFILES.walker;
    const authored = definition.ai || {};
    const platform = sidePlatformById(area, definition.platformId);
    const patrol = authored.patrol || {};
    const homeX = Number(definition.x) || 0;
    const homeY = Number.isFinite(definition.y)
      ? definition.y
      : SIDE_GROUND_Y - height;
    const radius = Number.isFinite(patrol.radius)
      ? patrol.radius
      : defaults.patrolRadius;
    const areaMin = Number.isFinite(area?.minX) ? area.minX : 6;
    const areaMax = Number.isFinite(area?.maxX)
      ? area.maxX
      : Math.max(areaMin + width, (area?.width || 2500) - width - 6);
    const platformMin = platform ? platform.x + 2 : areaMin;
    const platformMax = platform
      ? platform.x + platform.w - width - 2
      : areaMax - width;
    const patrolMinX = clamp(
      Number.isFinite(patrol.minX) ? patrol.minX : homeX - radius,
      platformMin,
      Math.max(platformMin, platformMax),
    );
    const patrolMaxX = clamp(
      Number.isFinite(patrol.maxX) ? patrol.maxX : homeX + radius,
      patrolMinX,
      Math.max(patrolMinX, platformMax),
    );
    return {
      profile: profileName,
      state: massive ? "idle" : "patrol",
      previousState: null,
      stateTime: index * 0.11,
      reason: "spawn",
      homeX,
      homeY,
      homeFacing: definition.facing || -1,
      platformId: definition.platformId || null,
      patrolMinX,
      patrolMaxX,
      patrolDirection: definition.facing || (index % 2 ? -1 : 1),
      waitTime: index % 3 * 0.18,
      sight: Number(authored.perception?.sight ?? defaults.sight),
      hearing: Number(authored.perception?.hearing ?? defaults.hearing),
      memoryDuration: Number(authored.perception?.memory ?? defaults.memory),
      memoryTime: 0,
      leash: Number(authored.leash ?? defaults.leash),
      lastKnownX: null,
      targetVisible: false,
      targetAudible: false,
      moveVelocity: 0,
      stuckTime: 0,
      lastX: homeX,
    };
  }

  function makeSideEnemiesForArea(areaId, chapter = 0) {
    const area = sideAreaById(areaId);
    const areaAlreadyCleared = persistedCampaignAreaCleared(areaId, area);
    const defeated = new Set(savedProgress()?.defeatedEnemyIds || []);
    const definitions = area?.enemies;
    const rules = SIDE_CHAPTER_RULES[chapter] || SIDE_CHAPTER_RULES[0];
    const entries = Array.isArray(definitions) && definitions.length
      ? definitions
      : rules.enemyXs.map((x) => ({ x }));
    return entries.map((definition, i) => {
      const massive = definition.presentationClass === "massive"
        || Boolean(definition.profileId);
      const width = definition.w || (massive ? 128 : 16);
      const height = definition.h || (massive ? 82 : 24);
      const hp = definition.hp
        || (massive
          ? 42
          : (definition.roster === "miniboss"
            ? 9
            : (definition.roster === "special" || i > 6 ? 3 : 2)));
      const enemy = {
        sourceId: definition.id || `${areaId}-enemy-${i + 1}`,
        authoredHp: Number.isFinite(Number(definition.hp)),
        rosterHint: definition.roster || null,
        rosterId: definition.rosterId || null,
        profileId: definition.profileId || null,
        encounterId: definition.encounterId || null,
        presentationClass: massive ? "massive" : null,
        boss: Boolean(definition.boss || massive),
        x: definition.x,
        y: Number.isFinite(definition.y) ? definition.y : SIDE_GROUND_Y - height,
        w: width,
        h: height,
        hp,
        maxHp: hp,
        dead: false,
        dying: false,
        facing: definition.facing || -1,
        attack: 0,
        attackDuration: 0.56,
        attackCooldown: i * 0.1,
        attackHitApplied: false,
        hurtTimer: 0,
        deathTimer: 0,
        knockbackVx: 0,
        flash: 0,
        impactMaterial: massive ? "armor" : "flesh",
        behaviorFamily: massive ? "charger" : (definition.roster === "miniboss" ? "shield" : "melee"),
        posture: 0,
        maxPosture: massive ? 120 : (definition.roster === "miniboss" ? 72 : 36),
        postureDelay: 0,
        postureBrokenTimer: 0,
        massivePhase: massive ? 1 : null,
        detachablePartAttached: massive ? true : null,
        seed: chapter * 101 + i * 13.7,
        platformId: definition.platformId || null,
      };
      enemy.placementId = `side:${areaId}:${enemy.sourceId}`;
      if (areaAlreadyCleared || defeated.has(enemy.placementId)) {
        enemy.hp = 0;
        enemy.dead = true;
        enemy.dying = false;
      } else if (
        enemy.boss
        && persistedBossDefeated(
          enemy.sourceId,
          enemy.rosterId,
          enemy.profileId,
          enemy.encounterId,
        )
      ) {
        enemy.hp = 0;
        enemy.dead = true;
        enemy.dying = false;
      }
      if (enemy.boss && !enemy.dead) {
        const runtime = persistedBossRuntime(
          enemy.sourceId,
          enemy.rosterId,
          enemy.profileId,
          enemy.encounterId,
        );
        if (runtime) {
          enemy.maxHp = Math.max(enemy.maxHp, Number(runtime.maxHp) || enemy.maxHp);
          enemy.hp = clamp(Number(runtime.hp), 0, enemy.maxHp);
          enemy.massivePhase = massive
            ? clamp(Number(runtime.phase) || 1, 1, 12)
            : enemy.massivePhase;
          enemy.detachablePartAttached = runtime.detachablePartAttached !== false;
          enemy.brokenPropIds = runtime.brokenPropIds || [];
          enemy.armGuard = runtime.armGuard;
          enemy.legGuard = runtime.legGuard;
          enemy.detachedEquipment = runtime.detachedEquipment
            ? {
                ...runtime.detachedEquipment,
                cooldown: Math.max(0, Number(runtime.detachedEquipment.cooldown) || 0),
              }
            : null;
          if (runtime.dead || enemy.hp <= 0) {
            enemy.hp = 0;
            enemy.dead = true;
            enemy.dying = false;
          }
        }
      }
      enemy.ai = createSideEnemyAi(definition, area, width, height, i, massive);
      return enemy;
    });
  }

  function makeSideEnemies(chapter) {
    return makeSideEnemiesForArea(sideAreaIdForChapter(chapter), chapter);
  }

  function makeSidePickupsForArea(areaId, chapter = 0) {
    const area = sideAreaById(areaId);
    const definitions = area?.pickups;
    const rules = SIDE_CHAPTER_RULES[chapter] || SIDE_CHAPTER_RULES[0];
    const entries = Array.isArray(definitions) && definitions.length
      ? definitions
      : rules.pickups;
    return entries.map((pickup, index) => ({
      sourceId: pickup.id || `${areaId}-pickup-${index + 1}`,
      x: pickup.x,
      y: Number.isFinite(pickup.y) ? pickup.y : SIDE_GROUND_Y - 34,
      kind: pickup.kind,
      title: pickup.title,
      amount: pickup.amount,
      taken: false,
    }));
  }

  function legacyMakeSideEnemies(chapter) {
    const rules = SIDE_CHAPTER_RULES[chapter] || SIDE_CHAPTER_RULES[0];
    return rules.enemyXs.map((x, i) => ({
        x,
        y: SIDE_GROUND_Y - 24,
        w: 16,
        h: 24,
        hp: i > 6 ? 3 : 2,
        maxHp: i > 6 ? 3 : 2,
        dead: false,
        dying: false,
        facing: -1,
        attack: 0,
        attackDuration: 0.56,
        attackCooldown: i * 0.1,
        attackHitApplied: false,
        hurtTimer: 0,
        deathTimer: 0,
        knockbackVx: 0,
        flash: 0,
        impactMaterial: "flesh",
        seed: chapter * 101 + i * 13.7,
      }));
  }

  function makeSidePickups(chapter) {
    return makeSidePickupsForArea(sideAreaIdForChapter(chapter), chapter);
  }

  function makeSideState() {
    const areaId = sideAreaIdForChapter(0);
    const area = sideAreaById(areaId);
    const enemies = makeSideEnemiesForArea(areaId, 0);
    const pickups = makeSidePickupsForArea(areaId, 0);
    return {
      areaId,
      roadside: roadsideLife(areaId),
      width: area?.width || 2500,
      cameraX: 0,
      player: {
        x: 56,
        y: SIDE_GROUND_Y - 27,
        vx: 0,
        vy: 0,
        w: 15,
        h: 27,
        facing: 1,
        grounded: true,
        walkDistance: 0,
      },
      enemies,
      projectiles: [],
      particles: [],
      pickups,
      areaStates: {
        [areaId]: { enemies, pickups },
      },
      visitedAreas: [areaId],
      activeEncounterId: null,
    };
  }

  function prepareSideChapter(chapter) {
    const areaId = sideAreaIdForChapter(chapter);
    if (!setCurrentSideArea(areaId, chapter === 0 ? "prologue" : "legacyFpsReturn", true)) {
      game.side.enemies = makeSideEnemiesForArea(areaId, chapter);
      game.side.pickups = makeSidePickupsForArea(areaId, chapter);
      game.side.projectiles.length = 0;
      game.side.particles.length = 0;
      game.side.width = 2500;
    }
  }

  function createFpsEnemyAi(x, y, index, boss = false) {
    const patrolAngle = index * 2.399963 + (boss ? Math.PI : 0);
    return {
      state: boss ? "idle" : "patrol",
      previousState: null,
      stateTime: index * 0.09,
      reason: "spawn",
      homeX: x,
      homeY: y,
      heading: normalizeAngle(patrolAngle),
      patrolAngle,
      patrolDirection: index % 2 ? -1 : 1,
      patrolRadius: boss ? 0.55 : FPS_AI_DEFAULTS.patrolRadius,
      patrolWait: (index % 3) * 0.2,
      sight: boss ? 11.5 : FPS_AI_DEFAULTS.sight,
      hearing: boss ? 4.2 : FPS_AI_DEFAULTS.hearing,
      fov: boss ? Math.PI * 1.25 : FPS_AI_DEFAULTS.fov,
      memoryDuration: boss ? 5.2 : FPS_AI_DEFAULTS.memory,
      memoryTime: 0,
      lastKnownX: null,
      lastKnownY: null,
      targetVisible: false,
      targetAudible: false,
      stuckTime: 0,
      movedDistance: 0,
    };
  }

  function persistedFpsMission(secretId) {
    if (!secretId) return false;
    try {
      return window.KageSave?.load?.()?.secrets?.[secretId] === true;
    } catch (_) {
      return false;
    }
  }

  function makeFpsMission(index, defeated, def = FPS_DEFS[index]) {
    const persistedPurification = persistedFpsMission(def.secretId);
    const mapIndex = clamp(
      Math.floor(Number(def.mapIndex ?? index) || 0),
      0,
      MAPS.length - 1,
    );
    const bosses = [def.boss, def.partner].filter(Boolean);
    const formationCount = def.enemies.length + bosses.length;
    const formationPhase = index * Math.PI / 7;
    const enemies = def.enemies.map((entry, i) => ({
      x: entry[0], y: entry[1], hp: persistedPurification ? 0 : 4, maxHp: 4,
      dead: persistedPurification, dying: false,
      attack: 0, attackDuration: 0.68, attackCooldown: i * 0.12, attackHitApplied: false,
      hurtTimer: 0, deathTimer: 0, knockbackX: 0, knockbackY: 0,
      flash: 0, boss: false, impactMaterial: "flesh",
      behaviorFamily: "melee", posture: 0, maxPosture: 42,
      postureDelay: 0, postureBrokenTimer: 0,
      spriteIndex: i % 5,
      engagementSlot: i,
      engagementAngle: formationPhase + i * Math.PI * 2 / formationCount,
      ai: createFpsEnemyAi(entry[0], entry[1], i, false),
    }));
    for (const [x, y] of bosses) {
      const bossHp = Math.max(1, Number(def.bossHp) || 26);
      enemies.push({
        x, y,
        hp: persistedPurification ? 0 : bossHp,
        maxHp: bossHp,
        dead: persistedPurification,
        dying: false,
        attack: 0, attackDuration: 0.92, attackCooldown: 0.4, attackHitApplied: false,
        hurtTimer: 0, deathTimer: 0, knockbackX: 0, knockbackY: 0,
        flash: 0, boss: true, spriteIndex: 5, impactMaterial: "armor",
        behaviorFamily: "shield", posture: 0, maxPosture: 110,
        postureDelay: 0, postureBrokenTimer: 0,
        engagementSlot: enemies.length,
        engagementAngle: formationPhase + enemies.length * Math.PI * 2 / formationCount,
        ai: createFpsEnemyAi(x, y, enemies.length, true),
      });
    }
    const missionId = def.id || `fps-mission-${index}`;
    const weakWall = !def.crest && FPS_BREACHES[missionId];
    enemies.forEach((enemy, slot) => {
      // Les ennemis FPS sont des emplacements d'une formation, pas des
      // identités du bestiaire (le même dessin peut revenir dans une salle).
      enemy.placementId = `fps:${missionId}:${slot}`;
      if (defeated.has(enemy.placementId)) {
        enemy.dead = true;
        enemy.hp = 0;
      }
    });
    return {
      id: missionId,
      label: def.label || "FOYER CONTAMINÉ",
      objective: def.objective || "Purifier le foyer",
      altarObjective: def.altarObjective || "Rejoindre l'autel",
      completionAnnouncement: def.completionAnnouncement || "",
      alreadyPurifiedAnnouncement: def.alreadyPurifiedAnnouncement || "",
      optional: Boolean(def.optional),
      rescue: Boolean(def.rescue),
      lanterns: def.lanterns || [],
      campaignMission: Boolean(def.campaignMission),
      required: Boolean(def.required),
      actId: def.actId || null,
      sourceAreaId: def.sourceAreaId || null,
      returnAreaId: def.sourceAreaId || null,
      returnSpawnId: def.returnSpawnId || "campaignFpsReturn",
      mapIndex,
      secretId: def.secretId || null,
      reward: def.reward ? { ...def.reward } : null,
      sealReward: Math.max(0, Number(def.sealReward) || 0),
      definition: def,
      map: def.map || MAPS[mapIndex],
      player: { x: def.start[0], y: def.start[1], angle: def.start[2] },
      altar: { x: def.altar[0], y: def.altar[1] },
      detour: def.detour ? { ...def.detour } : null,
      breach: weakWall ? { id: "breach-" + missionId, x: weakWall[0], y: weakWall[1] } : null,
      enemies,
      particles: [],
      purified: persistedPurification,
    };
  }

  function key(name) {
    const id = name.toLowerCase();
    return input.keys.has(id) || input.touches.has(id) || Boolean(controls?.held(id));
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function approach(value, target, amount) {
    return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
  }

  function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= TAU;
    while (angle < -Math.PI) angle += TAU;
    return angle;
  }

  function currentSideEnvironmentIndex() {
    return previewEnvironmentIndex
      ?? currentSideArea()?.environmentIndex
      ?? (game.chapter === 0 ? 0 : 2);
  }

  function currentSideArea() {
    return sideAreaById(game.side.areaId);
  }

  function currentSideRules() {
    const area = currentSideArea();
    if (area) {
      return {
        minX: area.minX ?? 6,
        maxX: area.maxX ?? area.width - 21,
        cameraMinX: area.cameraMinX ?? 0,
        enemyXs: (area.enemies || []).map((enemy) => enemy.x),
        pickups: area.pickups || [],
      };
    }
    return SIDE_CHAPTER_RULES[game.chapter] || SIDE_CHAPTER_RULES[0];
  }

  // Les deux abscisses sont des arêtes de plateformes existantes. Les
  // traverses du foyer restent au-dessus de la rue et ne ferment aucun accès.
  const HEARTH_SPANS = {
    "kai-forest-pass": [2352, 2790], "forest-abandoned-camp": [501, 637],
    "shigure-bamboo-grove": [687, 930], "bamboo-hollow-path": [562, 631],
    "bamboo-moon-clearing": [748, 861], "tsuru-rice-fields": [642, 1050],
    "fields-mill-road": [308, 628], "fields-burning-granary": [551, 876],
    "kurokawa-main-street": [422, 541], "kurokawa-back-street": [420, 548],
    "castle-yomi-rift": [563, 889], "modern-subway-station": [788, 880],
    "modern-quarantine-hospital": [312, 412], "cyber-yomi-datacenter": [1236, 1384],
  };

  function wakeHearth(area, point) {
    const side = game.side;
    side.guide = { x: point.x, y: SIDE_GROUND_Y - 15, time: 0 };
    const span = HEARTH_SPANS[area.id];
    if (!span) return;
    const [x, end] = span;
    const a = area.platforms.find(p => p.x + p.w === x);
    const b = area.platforms.find(p => p.x === end);
    if (!a || !b || Math.abs(a.y - b.y) > 4) return;
    const beam = {
      id: "hearth-" + area.id, x, w: end - x, y: Math.round((a.y + b.y) / 2), h: 5,
      surface: "tech", collision: "oneWay", hearth: true, visual: true,
      baselineY: SIDE_GROUND_Y, depthBias: -0.5,
    };
    side.litPlatforms = [...area.platforms, beam];
  }

  function updateHearthGuide(side, dt) {
    const guide = side.guide;
    if (!guide) return;
    const area = currentSideArea();
    const fragment = side.pickups.find(item => item.kind === "fragment" && !item.taken);
    const supply = area.supply;
    const target = fragment || (supply && !game.takenPickupIds.has(supply.id) ? supply : null);
    guide.target = target;
    if (!target) return;
    const center = side.player.x + side.player.w / 2;
    const still = game.settings?.reducedMotion;
    if (!still) guide.time += dt;
    // L'oiseau attend Akio et revient le chercher s'il fait demi-tour.
    const x = clamp(target.x, center - 122, center + 122);
    const y = Math.min(196, (fragment?.y ?? SIDE_GROUND_Y) - 30);
    if (Math.abs(x - guide.x) > 1) guide.facing = Math.sign(x - guide.x);
    guide.x = still ? target.x : approach(guide.x, x, 203 * dt);
    guide.y = still ? y : approach(guide.y, y, 122 * dt);
  }

  function currentSidePlatforms() {
    const area = currentSideArea();
    if (game.side.litPlatforms && previewEnvironmentIndex == null) return game.side.litPlatforms;
    if (area) return area.platforms || [];
    return SIDE_PLATFORM_LAYOUTS[game.chapter] || SIDE_PLATFORM_LAYOUTS[0];
  }

  function currentSideSurfaces() {
    const area = currentSideArea();
    const groundSegments = area?.groundSegments?.length
      ? area.groundSegments
      : [{ x: 0, y: SIDE_GROUND_Y, w: game.side.width, h: SIDE_GROUND_DEPTH, ground: true }];
    return [
      ...currentSidePlatforms(),
      ...groundSegments.map((ground) => ({ ...ground, ground: true })),
    ].sort((a, b) => a.y - b.y);
  }

  function fpsMissionIndexForPortal(portal) {
    const candidate = portal?.missionIndex ?? portal?.mission;
    const index = Number(candidate);
    return Number.isFinite(index) ? index : null;
  }

  function fpsMissionById(missionId) {
    if (!missionId) return null;
    return game?.fps?.missions?.find((mission) => mission.id === missionId)
      || null;
  }

  function fpsMissionPurified(missionId) {
    const mission = fpsMissionById(missionId);
    if (mission?.purified) return true;
    const definition = FPS_DEFS.find((candidate) => candidate.id === missionId);
    return persistedFpsMission(definition?.secretId);
  }

  function campaignSealState() {
    const requiredIds = Array.isArray(window.KageLevels?.campaignRuntime?.fpsMissionIds)
      ? window.KageLevels.campaignRuntime.fpsMissionIds
      : [];
    const campaignState = game?.duel?.campaign || game;
    const campaignMissions = (campaignState?.fps?.missions || []).filter((mission) =>
      mission.campaignMission
      && (!requiredIds.length || requiredIds.includes(mission.id)));
    const total = Math.max(
      0,
      Number(window.KageLevels?.campaignRuntime?.requiredFpsMissions)
        || requiredIds.length
        || campaignMissions.length,
    );
    const completed = campaignMissions.reduce(
      (sum, mission) => sum + (mission.purified ? 1 : 0),
      0,
    );
    return {
      completed: Math.min(total || completed, completed),
      total,
      complete: total > 0 && completed >= total,
    };
  }

  function isCampaignEndingPortal(portal) {
    const runtime = window.KageLevels?.campaignRuntime;
    return Boolean(
      portal?.type === "ending"
      && (
        portal.id === runtime?.finalEndingPortalId
        || game?.side?.areaId === runtime?.finalAreaId
        || game?.side?.areaId === "cyber-shogun-core"
      )
    );
  }

  function isLegacyCampaignShortcut(portal) {
    const legacyIds = window.KageLevels?.campaignRuntime?.legacyShortcutPortalIds || [];
    return Boolean(
      portal?.excludedFromCampaignRoute
      || portal?.campaignCompatibility === "legacy-shortcut"
      || legacyIds.includes(portal?.id),
    );
  }

  function authoredSidePortals(area = currentSideArea(), options = {}) {
    const includeLegacy = options.includeLegacy === true
      || game?.campaignCompatibilityMode === true;
    return (area?.portals || [])
      .filter((portal) => !["disabled", "legacyOnly"].includes(portal.state))
      .filter((portal) => includeLegacy || !isLegacyCampaignShortcut(portal));
  }

  function currentSideEntrance() {
    const area = currentSideArea();
    const portals = authoredSidePortals(area);
    if (portals.length) {
      return portals.find((portal) =>
        portal.type === "fps"
        && fpsMissionIndexForPortal(portal) === game.chapter)
        || portals.find((portal) => portal.type === "side")
        || portals.find((portal) =>
          portal.type === "fps" && fpsMissionIndexForPortal(portal) !== null)
        || portals[0];
    }
    return SIDE_ENTRANCES[game.chapter] || SIDE_ENTRANCES[0];
  }

  function currentSideObjectivePortal() {
    const area = currentSideArea();
    const portals = authoredSidePortals(area);
    const activeObjective = (area?.objectives || []).find(
      (objective) => !campaignObjectiveCompleted(objective),
    );
    if (activeObjective?.completionMethod === "manual-targets") {
      const progress = campaignObjectiveProgress(activeObjective);
      const nextTarget = portals.find((portal) =>
        portal.type === "objective"
        && portal.objectiveId === activeObjective.id
        && !progress.interactedTargetIds.includes(portal.objectiveTargetId));
      if (nextTarget) return nextTarget;
    }
    if (game.side.areaId === "castle-donjon" && game.seals >= 2) {
      const temporalWarp = portals.find(
        (portal) => portal.id === "castle-to-contemporary-warp",
      );
      if (temporalWarp) return temporalWarp;
    }
    const activeMissionPortal = game.campaignCompatibilityMode && portals.find((portal) =>
      portal.type === "fps"
      && !game.fps.missions[game.chapter]?.purified
      && fpsMissionIndexForPortal(portal) === game.chapter);
    if (activeMissionPortal) return activeMissionPortal;
    const requiredCampaignMission = portals.find((portal) =>
      portal.type === "fps"
      && portal.campaignMission
      && !fpsMissionPurified(portal.mission));
    if (requiredCampaignMission) return requiredCampaignMission;
    const authoredObjective = portals.find(
      (portal) => portal.id === area?.objectivePortalId,
    );
    if (authoredObjective) return authoredObjective;
    return currentSideEntrance();
  }

  function currentSidePortals(options = {}) {
    const authored = authoredSidePortals(currentSideArea(), options);
    return authored.length ? authored : [currentSideEntrance()];
  }

  function sideEncounterComplete(encounterId) {
    if (!encounterId) return true;
    for (const [areaId, area] of Object.entries(window.KageLevels?.areas || {})) {
      const definesEncounter = area.encounters?.some((entry) => entry.id === encounterId)
        || area.enemies?.some((enemy) => enemy.encounterId === encounterId);
      if (!definesEncounter) continue;
      const runtime = game.side.areaStates?.[areaId];
      const enemy = runtime?.enemies?.find((entry) =>
        entry.encounterId === encounterId || entry.sourceId === encounterId);
      return Boolean(enemy && (enemy.dead || enemy.dying || enemy.hp <= 0));
    }
    return false;
  }

  function sidePortalLockMessage(portal) {
    if (
      portal.id === "castle-to-contemporary-warp"
      && game.seals < 2
    ) {
      return "LA FAILLE RESTE FERMÉE — ABATTEZ LE DAIMYŌ ET POSEZ LE SECOND SCEAU";
    }
    if (portal.type === "ending") {
      if (isCampaignEndingPortal(portal)) {
        const campaignSeals = campaignSealState();
        if (!campaignSeals.complete) {
          return `LE CŒUR DE LA FAILLE EXIGE LES ${campaignSeals.total} SCEAUX DE CAMPAGNE (${campaignSeals.completed}/${campaignSeals.total})`;
        }
      } else if (game.seals < 2) {
        return "LE CŒUR DE LA FAILLE REFUSE LES DEUX SCEAUX HISTORIQUES INCOMPLETS";
      }
    }
    if (
      portal.requiresFpsMissionId
      && !fpsMissionPurified(portal.requiresFpsMissionId)
    ) {
      const mission = fpsMissionById(portal.requiresFpsMissionId);
      return `${mission?.label || "LE FOYER INTERIEUR"} RESTE A PURIFIER`;
    }
    if (
      portal.requiresObjectiveId
      && !campaignObjectiveCompleted(portal.requiresObjectiveId)
    ) {
      const objective = (currentSideArea()?.objectives || []).find(
        (entry) => entry.id === portal.requiresObjectiveId,
      );
      const state = campaignObjectiveProgress(objective || {
        id: portal.requiresObjectiveId,
        targetCount: 1,
      });
      return `OBJECTIF INACHEVE - ${String(objective?.label || portal.requiresObjectiveId).toUpperCase()} (${state.progress}/${state.target})`;
    }
    if (
      portal.requiresAreaClear
      && game.side.enemies.some(isEnemyAlive)
    ) {
      const remaining = game.side.enemies.filter(isEnemyAlive).length;
      return `LA FAILLE RESTE INSTABLE — ${remaining} INFECTÉ${remaining > 1 ? "S" : ""} À ÉLIMINER`;
    }
    if (
      portal.destination?.areaId === "castle-lower-court"
      && !portal.requiresObjectiveId
      && !portal.id?.startsWith("campaign-route-")
      && game.seals < 1
    ) {
      return "LA ROUTE DU CHÂTEAU EST SCELLÉE PAR LE PREMIER FOYER";
    }
    if (portal.unlockEncounterId && !sideEncounterComplete(portal.unlockEncounterId)) {
      return "AKA-USHI GARDE LA ROUTE — ABATTEZ LE BOSS MASSIF";
    }
    return "";
  }

  function confirmSidePortal(portal) {
    if (!portal?.requiresConfirmation) return true;
    const confirmationId = `${game.side.areaId}:${portal.id}`;
    const now = performance.now();
    if (
      game.portalConfirmation?.id === confirmationId
      && game.portalConfirmation.expiresAt >= now
    ) {
      game.portalConfirmation = null;
      return true;
    }
    game.portalConfirmation = {
      id: confirmationId,
      expiresAt: now + 4500,
    };
    announce(
      portal.type === "ending"
        ? "CONFIRMEZ AVEC E — SCELLER LA FAILLE METTRA FIN À LA CAMPAGNE"
        : "CONFIRMEZ AVEC E — FRANCHIR LA FAILLE TEMPORELLE",
    );
    return false;
  }

  function currentSideMassiveEncounter() {
    return currentSideArea()?.encounters?.find((entry) => entry.kind === "massiveBoss")
      || null;
  }

  function currentSideMassiveBoss(encounter = currentSideMassiveEncounter()) {
    if (!encounter) return null;
    return game.side.enemies.find((enemy) =>
      enemy.encounterId === encounter.id || enemy.profileId === encounter.profileId)
      || null;
  }

  function updateSideEncounterLock() {
    const encounter = currentSideMassiveEncounter();
    const boss = currentSideMassiveBoss(encounter);
    if (!encounter || !boss || !isEnemyAlive(boss)) {
      const encounterEnded = Boolean(game.side.activeEncounterId);
      game.side.activeEncounterId = null;
      if (encounterEnded) {
        const music = sideMusicState();
        setMusicState(music.state, music.intensity);
      }
      return null;
    }
    const playerCenter = game.side.player.x + game.side.player.w / 2;
    if (
      game.side.activeEncounterId === encounter.id
      || playerCenter >= (encounter.activationX ?? encounter.bounds?.x ?? Infinity)
    ) {
      const encounterStarted = game.side.activeEncounterId !== encounter.id;
      game.side.activeEncounterId = encounter.id;
      if (encounterStarted) {
        setMusicState("boss", 0.95);
        playAudio("playCombatCue", "boss-intro");
      }
      const bounds = encounter.bounds;
      if (bounds) {
        game.side.player.x = clamp(
          game.side.player.x,
          bounds.x + 14,
          bounds.x + bounds.w - game.side.player.w - 14,
        );
      }
      return encounter;
    }
    return null;
  }

  function sidePortalBlocksMovement(portal) {
    if (portal?.collision !== "solidDoor") return false;
    if (
      portal.persistentEncounterId === "daimyo-donjon"
      && game.seals >= 2
    ) {
      return false;
    }
    const portalType = portal.type
      || (fpsMissionIndexForPortal(portal) !== null ? "fps" : "side");
    if (
      portalType === "fps"
      && fpsMissionIndexForPortal(portal) === null
    ) {
      // Les intérieurs secondaires encore non jouables restent des points
      // d'interaction manuels, mais ne coupent jamais la rue principale.
      return false;
    }
    if (sidePortalLockMessage(portal)) return true;
    if (
      portal.unlockEncounterId
      && sideEncounterComplete(portal.unlockEncounterId)
    ) return false;
    return portal.state !== "open";
  }

  function sidePortalBarrier(portal) {
    const width = Math.max(8, Number(portal.blockWidth) || 18);
    const left = Number.isFinite(portal.blockX)
      ? Number(portal.blockX)
      : Number(portal.x) - width / 2;
    return {
      left,
      right: left + width,
    };
  }

  function sideBlockedPortals() {
    return currentSidePortals().filter(sidePortalBlocksMovement);
  }

  function sideStrikeBlocked(fromX, toX) {
    return sideBlockedPortals().some(portal => {
      const { left, right } = sidePortalBarrier(portal);
      return Math.min(fromX, toX) < right && Math.max(fromX, toX) > left;
    });
  }

  function resolveSideDoorCollision(previousX, candidateX, width) {
    let resolvedX = candidateX;
    for (const portal of sideBlockedPortals()) {
      const isChapterObjective = portal === currentSideEntrance()
        && (portal.type || "fps") === "fps"
        && fpsMissionIndexForPortal(portal) !== null;
      if (
        isChapterObjective
        && Number.isFinite(portal.blockX)
        && resolvedX > portal.blockX
      ) {
        resolvedX = portal.blockX;
        continue;
      }
      const barrier = sidePortalBarrier(portal);
      const previousRight = previousX + width;
      const candidateRight = resolvedX + width;
      const collisionPlane = Number(portal.x);
      const previousCenter = previousX + width / 2;
      const candidateCenter = resolvedX + width / 2;
      if (previousCenter <= collisionPlane && candidateCenter > collisionPlane) {
        resolvedX = collisionPlane - width;
      } else if (previousCenter >= collisionPlane && candidateCenter < collisionPlane) {
        resolvedX = collisionPlane;
      } else if (previousRight <= barrier.left + 1 && candidateRight > barrier.left) {
        resolvedX = barrier.left - width;
      } else if (previousX >= barrier.right - 1 && resolvedX < barrier.right) {
        resolvedX = barrier.right;
      } else if (
        resolvedX < barrier.right
        && candidateRight > barrier.left
      ) {
        resolvedX = resolvedX + width / 2 < (barrier.left + barrier.right) / 2
          ? barrier.left - width
          : barrier.right;
      }
    }
    return resolvedX;
  }

  function sidePortalDistance(portal) {
    const p = game.side.player;
    return Math.abs(p.x + p.w / 2 - portal.x);
  }

  function nearestSidePortal(rangeScale = 1) {
    if (game.mode !== "side") return null;
    const p = game.side.player;
    const feetY = p.y + p.h;
    return currentSidePortals()
      .filter((portal) =>
        Math.abs(feetY - (portal.floorY ?? SIDE_GROUND_Y)) <= 12
        && (!portal.rescue || p.grounded)
        && sidePortalDistance(portal) <= (portal.interactionRange || 52) * rangeScale)
      .sort((a, b) => sidePortalDistance(a) - sidePortalDistance(b))[0]
      || null;
  }

  function isNearSideEntrance(rangeScale = 1) {
    if (game.mode !== "side") return false;
    const entrance = currentSideEntrance();
    const p = game.side.player;
    const centerX = p.x + p.w / 2;
    const feetY = p.y + p.h;
    return Math.abs(centerX - entrance.x) <= entrance.interactionRange * rangeScale
      && Math.abs(feetY - SIDE_GROUND_Y) <= 12;
  }

  function setCurrentSideArea(areaId, spawnId, resetProjectiles = false) {
    const targetArea = sideAreaById(areaId);
    if (!targetArea) return false;
    if (game.side.areaId !== areaId || resetProjectiles) {
      game.sceneryFlights.length = game.looseArmor.length = 0;
    }
    const side = game.side;
    if (side.areaId && side.enemies && side.pickups) {
      side.areaStates[side.areaId] = {
        enemies: side.enemies,
        pickups: side.pickups,
      };
    }
    if (!side.areaStates[areaId]) {
      side.areaStates[areaId] = {
        enemies: makeSideEnemiesForArea(areaId, targetArea.chapterId === "castle" ? 1 : 0),
        pickups: makeSidePickupsForArea(areaId, targetArea.chapterId === "castle" ? 1 : 0),
      };
    }
    const runtime = side.areaStates[areaId];
    runtime.pickups.forEach((pickup) => {
      if (game.takenPickupIds.has(pickup.sourceId)) pickup.taken = true;
    });
    if (side.areaId !== areaId && !game.restoringProgress) game.activeCheckpointId = null;
    side.areaId = areaId;
    side.roadside = roadsideLife(areaId);
    side.guide = side.litPlatforms = null;
    const hearth = targetArea.checkpoints?.[0];
    if (hearth && game.consumedCheckpointIds.has(hearth.id)) wakeHearth(targetArea, hearth);
    side.width = targetArea.width || 2500;
    side.enemies = runtime.enemies;
    side.pickups = runtime.pickups;
    restoreSupplyDrop(targetArea.supply);
    side.activeEncounterId = null;
    if (!side.visitedAreas.includes(areaId)) side.visitedAreas.push(areaId);
    const spawn = targetArea.spawns?.[spawnId]
      || Object.values(targetArea.spawns || {})[0]
      || { x: 56, y: SIDE_GROUND_Y - side.player.h, facing: 1 };
    Object.assign(side.player, {
      x: spawn.x,
      y: Number.isFinite(spawn.y) ? spawn.y : SIDE_GROUND_Y - side.player.h,
      vx: 0,
      vy: 0,
      facing: spawn.facing || 1,
      grounded: true,
      walkDistance: 0,
      climb: null,
      brake: 0,
    });
    side.cameraAnchor = W * (side.player.facing < 0 ? 0.65 : 0.32);
    side.cameraX = clamp(
      side.player.x - side.cameraAnchor,
      targetArea.cameraMinX || 0,
      Math.max(targetArea.cameraMinX || 0, side.width - W),
    );
    if (resetProjectiles) {
      side.projectiles.length = 0;
      side.particles.length = 0;
    }
    if (targetArea.chapterId === "castle") game.chapter = Math.max(game.chapter, 1);
    applyRosterToGame(game);
    syncCampaignVisit(targetArea);
    // Rattraper une partie interrompue entre le coup fatal et la validation,
    // ou une chronique où le boss a été tué avant l'ajout de son objectif.
    for (const enemy of side.enemies) {
      if (enemy.boss && enemy.dead) {
        evaluateCampaignObjectives("boss", {
          id: enemy.sourceId,
          aliases: [enemy.rosterId, enemy.profileId, enemy.encounterId, enemy.modularEntry?.id],
        });
      }
    }
    if (side.enemies.every((enemy) => !isEnemyAlive(enemy))) {
      evaluateCampaignObjectives("clear", { id: areaId });
    }
    if (game.status === "playing" && !game.restoringProgress) {
      persistRunProgress({ areaId, spawnId: spawnId || Object.keys(targetArea.spawns || {})[0] });
      const music = sideMusicState(targetArea);
      setMusicState(music.state, music.intensity);
    }
    return true;
  }

  function queueSideTravel(destination, label = "PASSAGE VERS UN AUTRE PLAN") {
    if (!destination?.areaId || !sideAreaById(destination.areaId)) return false;
    game.portalConfirmation = null;
    stopActionsForTravel();
    game.side.player.vx = 0;
    game.side.player.vy = 0;
    game.pendingTravel = {
      type: "side",
      areaId: destination.areaId,
      spawnId: destination.spawnId,
      swapped: false,
    };
    game.transition = 0.85;
    game.transitionLabel = label;
    game.invulnerable = Math.max(game.invulnerable, 1);
    playAudio("playTransition", "2d");
    return true;
  }

  function updateSideCheckpoint() {
    const checkpoints = currentSideArea()?.checkpoints || [];
    if (!checkpoints.length || game.mode !== "side" || game.status !== "playing") return false;
    const playerCenter = game.side.player.x + game.side.player.w / 2;
    const checkpoint = checkpoints.find((entry) => Math.abs(playerCenter - entry.x) <= 34);
    if (!checkpoint || checkpoint.id === game.activeCheckpointId) return false;
    game.activeCheckpointId = checkpoint.id;
    if (!game.side.guide) wakeHearth(currentSideArea(), checkpoint);
    if (game.consumedCheckpointIds.has(checkpoint.id)) {
      /*
       * Une sauvegarde antérieure peut déjà connaître ce foyer sans connaître
       * l'objectif de campagne ajouté ensuite. Réévaluer est idempotent et
       * évite de condamner définitivement une enquête ou une brèche.
       */
      persistRunProgress({ checkpoint: checkpoint.id, spawnId: checkpoint.spawnId });
      evaluateCampaignObjectives("checkpoint", { id: checkpoint.id });
      return true;
    }
    game.consumedCheckpointIds.add(checkpoint.id);
    let checkpointHealing = 20;
    try {
      const profile = window.KageSave?.load?.();
      if (profile) {
        const effects = progressionServiceEffects(profile);
        checkpointHealing = effects.checkpointHealing;
        profile.contamination = Math.max(
          0,
          Number(profile.contamination || 0) - effects.checkpointPurification,
        );
        profile.hub.facilities.infirmary.lastUsedAt = Date.now();
        profile.hub.facilities.shrine.lastUsedAt = Date.now();
        game.contamination = profile.contamination;
        window.KageSave.save(profile);
      }
    } catch (_) {
      // Le checkpoint soigne toujours la session, même sans stockage local.
    }
    game.health = Math.min(100, game.health + checkpointHealing);
    game.playerPosture = 0;
    persistRunProgress({
      checkpoint: checkpoint.id,
      areaId: game.side.areaId,
      spawnId: checkpoint.spawnId,
      health: game.health,
    });
    evaluateCampaignObjectives("checkpoint", { id: checkpoint.id });
    signalAt("hearth", checkpoint.x, SIDE_GROUND_Y);
    announce(window.KageSave?.storageStatus?.().fallback
      ? "FOYER SÉCURISÉ — PROGRESSION EN MÉMOIRE POUR CETTE SESSION"
      : "FOYER SÉCURISÉ — PROGRESSION SAUVEGARDÉE");
    playAudio("playPickup");
    return true;
  }

  function applyPendingTravel() {
    if (!game.pendingTravel || game.pendingTravel.swapped) return false;
    const travel = game.pendingTravel;
    travel.swapped = true;
    if (travel.type === "side") {
      setCurrentSideArea(travel.areaId, travel.spawnId, true);
      const area = currentSideArea();
      announce(`${String(area?.label || "NOUVELLE ZONE").toUpperCase()} — PLAN PROFOND`);
    }
    return true;
  }

  function isEnemyAlive(enemy) {
    return Boolean(enemy && !enemy.dead && !enemy.dying && enemy.hp > 0);
  }

  function isEnemyVisible(enemy) {
    return Boolean(enemy && !enemy.dead);
  }

  function playAudio(method, ...args) {
    const audio = window.gameAudio;
    if (audio && typeof audio[method] === "function") {
      try { audio[method](...args); } catch (_) { /* Le jeu reste jouable sans Web Audio. */ }
    }
  }

  function setMusicState(state, intensity = 0.45) {
    const normalizedIntensity = clamp(intensity, 0, 1);
    const area = state === "title" || state === "prologue" ? null : currentSideArea();
    const actOrder = Number(area?.actOrder) || 0;
    const bossId = state === "boss" && game.mode === "side" ? area?.completionGate?.targetEnemyId : null;
    const signature = `${state}:${Math.round(normalizedIntensity * 20)}:${actOrder}:${game.mode}:${bossId || ""}`;
    if (document.body.dataset.musicState === signature) return;
    document.body.dataset.musicState = signature;
    playAudio("setMusicState", state, { intensity: normalizedIntensity, actOrder, mode: game.mode, bossId });
  }

  function sideMusicState(area = currentSideArea()) {
    if (game.side?.activeEncounterId) return { state: "boss", intensity: 0.95 };
    if (area?.environmentIndex === 3) return { state: "modern", intensity: 0.72 };
    if (area?.environmentIndex === 4) return { state: "cyber", intensity: 0.78 };
    if ([1, 5, 6].includes(area?.environmentIndex)) {
      return { state: "travel", intensity: 0.5 };
    }
    if (["building", "castle"].includes(area?.zoneKind)) {
      return { state: "interior", intensity: area?.zoneKind === "castle" ? 0.7 : 0.52 };
    }
    return { state: "village", intensity: game.chapter > 0 ? 0.62 : 0.42 };
  }

  function sideFootstepSurface(surface = null) {
    // Le matériau d'appui prime sur le nom du décor (ex. tuile de « tour-chateau »).
    const token = (surface?.surface || surface?.surfaceProfile
      || [surface?.owner, surface?.ownerPropId].join(" ")).toLowerCase();
    if (/\beau\b|water|flaque|ruisseau/.test(token)) return "water";
    if (/tatami|natte/.test(token)) return "tatami";
    if (/tech|néon|neon|cyber/.test(token)) return "tech";
    if (/asphalt|asphalte|concrete|béton|beton/.test(token)) return "asphalt";
    if (/metal|métal|acier|catwalk|échafaud|echafaud/.test(token)) return "metal";
    if (/earth|thatch|root/.test(token)) return "earth";
    if (/bois|wood|cèdre|cedre|cedar|bamboo|toit|charrette|grange|poutre|balcon|coursive/.test(token)) return "wood";
    if (/pierre|stone|tuile|rooftile|ceramicroof|castle|cour|marche/.test(token)) return "stone";
    if (["building", "castle"].includes(currentSideArea()?.zoneKind)) return "wood";
    return "earth";
  }

  function showOnly(screen) {
    if (screen) clearHeldControls();
    [dom.title, dom.briefing, dom.dojo, dom.campaign, dom.encounter, dom.pause, dom.end]
      .filter(Boolean)
      .forEach((el) => {
        const active = el === screen;
        el.classList.toggle("active", active);
        el.setAttribute?.("aria-hidden", String(!active));
      });
  }

  function refreshContinueState() {
    const canContinue = Boolean(window.KageSave?.hasContinue?.());
    const progress = savedProgress();
    const epilogue = canContinue && progress?.completed;
    if (dom.continueButton) {
      dom.continueButton.textContent = epilogue ? "EXPLORATION LIBRE" : "CONTINUER";
      dom.continueButton.disabled = !canContinue;
      dom.continueButton.dataset.saveAvailable = String(canContinue);
      dom.continueButton.setAttribute?.("aria-disabled", String(!canContinue));
    }
    if (dom.continueNote) {
      const area = sideAreaById(progress?.areaId);
      dom.continueNote.textContent = epilogue
        ? "Victoire conservée · Termine ta chronique depuis le dernier foyer."
        : canContinue
        ? `Acte ${area?.actOrder || 1} — ${area?.label || "Dernier foyer disponible"}`
        : "Aucune chronique sauvegardée.";
    }
    return canContinue;
  }

  function showBriefing() {
    showOnly(dom.briefing);
    game.status = "briefing";
    document.body.dataset.state = "briefing";
    setMusicState("prologue", 0.25);
  }

  async function startGame(options = {}) {
    const continueRequested = options === true || options?.continue === true;
    const selectedLoadout = normalizePlayerLoadout(
      window.KageLoadout?.getCurrentLoadout?.()
      || window.KageSave?.getLoadout?.()
      || game?.loadout,
    );
    game = createGameState(selectedLoadout);
    applyRosterToGame(game);
    if (continueRequested) restoreRunProgress();
    game.status = "playing";
    ensureQuestStates();
    syncCampaignVisit(currentSideArea());
    if (continueRequested && game.activeCheckpointId) {
      evaluateCampaignObjectives("checkpoint", { id: game.activeCheckpointId });
    }
    // Laisse au joueur le temps de reprendre la main après la fermeture du
    // briefing ou le chargement d'un foyer. La première commande écourte
    // cette grâce sans permettre un coup instantané hors champ.
    game.engagementGrace = continueRequested ? 1.8 : 8;
    prepareWeaponSwap();
    lastTime = performance.now();
    document.body.classList.remove("fps-mode");
    document.body.dataset.state = "playing";
    showOnly(null);
    canvas.focus();
    if (window.gameAudio?.begin) {
      try { await window.gameAudio.begin(); } catch (_) { /* Autorisation navigateur facultative. */ }
    }
    const music = sideMusicState();
    setMusicState(music.state, music.intensity);
    if (!continueRequested) {
      persistRunProgress({
        checkpoint: "kai-forest-entry",
        areaId: game.side.areaId,
        spawnId: "prologue",
        started: true,
      });
    }
    announce(game.epilogue ? "EXPLORATION LIBRE — RETROUVE LES SECRETS OUBLIÉS" : continueRequested
      ? "CHRONIQUE REPRISE AU DERNIER FOYER"
      : "FORÊT DE KAI — LA ROUTE DES CENDRES");
    updateHud();
  }

  function restartGame() {
    if (game.duel) return finishDuel("left");
    document.exitPointerLock?.();
    const canContinue = window.KageSave?.hasContinue?.() || false;
    startGame(canContinue ? { continue: true } : {});
  }

  function continueGame() {
    if (window.KageSave?.hasContinue?.()) return startGame({ continue: true });
    showBriefing();
    announce("AUCUNE CHRONIQUE EN COURS");
    return false;
  }

  function newGame() {
    if (typeof dom.startButton?.click === "function") dom.startButton.click();
    else prepareNewGameBriefing();
    return true;
  }

  function prepareNewGameBriefing() {
    try { window.KageSave?.reset?.({ preserveSettings: true }); } catch (_) { /* sauvegarde facultative */ }
    game = createGameState();
    applyRosterToGame(game);
    refreshContinueState();
    showBriefing();
    return true;
  }

  function returnToTitle() {
    if (game.duel) finishDuel("left");
    document.exitPointerLock?.();
    game.status = "title";
    document.body.dataset.state = "title";
    showOnly(dom.title);
    setMusicState("title", 0.22);
  }

  // Count only canonical IDs. Old saves can contain shortcuts and retired missions.
  function chronicleProgress(profile, acts) {
    const campaign = profile.campaign || {};
    const secured = new Set(campaign.completedZoneIds);
    const objectives = new Set(campaign.completedObjectiveIds);
    const unlocked = new Set(profile.unlocks?.weapons);
    const weapons = window.KageArsenal?.weapons || [];
    const pendingRewards = (window.KageArsenal?.dojoRewards?.(profile) || [])
      .filter(reward => reward.earned && !unlocked.has(reward.id));
    const tally = (entries, done) => ({ done: entries.filter(done).length, total: entries.length });
    const combine = (...parts) => {
      const total = parts.reduce((n, part) => n + part.total, 0);
      const done = parts.reduce((n, part) => n + part.done, 0);
      return { done, total, percent: total ? Math.floor(100 * done / total) : 0 };
    };
    const fragments = acts.flatMap((act) => (act.areaIds || []).flatMap((id) => {
      const area = window.KageLevels?.areas?.[id];
      return (area?.pickups || []).filter((p) => p.kind === "fragment").map((p) => ({
        id: p.id, act: act.order, area: area.label, title: p.title, text: p.text,
        found: game.takenPickupIds.has(p.id),
      }));
    }));
    const route = acts.map((act) => {
      const missions = act.fpsMissionIds || [];
      const cache = missions.map(id => fpsMissionById(id)?.detour).find(Boolean);
      const areas = (act.areaIds || []).map(sideAreaById).filter(Boolean);
      const checkpoints = areas.flatMap(a => a.checkpoints.map(point => ({
        area: a.label, found: game.consumedCheckpointIds.has(point.id),
      })));
      const rescue = (window.KageLevels?.rescueFpsMissions || []).find(m => m.actId === act.id);
      const interiors = areas.flatMap(a => a.portals.filter(p => p.type === "fps" && !p.campaignMission && !p.rescue)
        .flatMap(p => {
          const mission = game.fps.missions[fpsMissionIndexForPortal(p)];
          return mission ? [{ area: a.label, label: p.label, found: mission.purified }] : [];
        }));
      const detail = {
        id: act.id,
        rescue: rescue ? {
          area: sideAreaById(rescue.sourceAreaId).label, label: rescue.label,
          found: fpsMissionPurified(rescue.id), memory: rescue.memory,
          lanterns: tally(rescue.lanterns, p => game.takenPickupIds.has(p.id)),
        } : null,
        missedFires: checkpoints.filter(p => !p.found).map(p => p.area),
        interiors,
        checkpoints: tally(checkpoints, p => p.found),
        supplies: tally(areas.filter(a => a.supply), a => game.openedSupplyIds.has(a.supply.id)),
        cache: cache ? { label: cache.label, hint: cache.hint, found: game.takenPickupIds.has(cache.id) } : null,
        time: { side: 0, fps: 0, ...game.timeByAct[act.id] },
        zones: tally(act.zoneIds || [], (id) => secured.has(id)),
        objectives: tally(act.objectiveIds || [], (id) => objectives.has(id)),
        seals: tally(missions, (id) => fpsMissionById(id)?.purified),
      };
      detail.completion = combine(detail.zones, detail.seals, detail.checkpoints,
        tally(fragments.filter(p => p.act === act.order), p => p.found),
        tally(detail.cache ? [detail.cache] : [], p => p.found), tally(interiors, p => p.found));
      return detail;
    });
    const sum = (key) => route.reduce((acc, act) => ({
      done: acc.done + act[key].done, total: acc.total + act[key].total,
    }), { done: 0, total: 0 });
    const zones = sum("zones");
    const seals = sum("seals");
    // A secured zone already includes its objective. Do not count it twice.
    const contracts = tally(QUEST_DEFINITIONS, ({ id }) => campaign.quests?.[id]?.status === "completed");
    // Les quatre contrats sont communs aux actes. Les déblocages automatiques
    // du dōjō et les objectifs déjà inclus dans les zones restent séparés.
    const overall = combine(...route.map(act => act.completion), contracts);
    return {
      route, zones, seals, overall, contracts, checkpoints: sum("checkpoints"),
      supplies: sum("supplies"),
      story: combine(zones, seals), objectives: sum("objectives"), elapsed: game.elapsed,
      legacy: tally(game.fps.missions.filter(m => !m.campaignMission && !m.optional), m => m.purified),
      caches: tally(route.filter(act => act.cache), act => act.cache.found),
      fragments: { ...tally(fragments, (p) => p.found), entries: fragments },
      weapons: tally(weapons, ({ id }) => unlocked.has(id)),
      pendingRewards: pendingRewards.length,
      optional: tally(game.fps.missions.filter((m) => m.optional && !m.campaignMission && !m.rescue), (m) => m.purified),
      rescues: tally(route.filter(a => a.rescue), a => a.rescue.found),
      lanterns: tally(game.fps.missions.flatMap(m => m.lanterns), p => game.takenPickupIds.has(p.id)),
    };
  }

  // Les raccourcis s'appuient sur les mêmes identifiants que les foyers.
  // Une ancienne sauvegarde bénéficie ainsi des chemins déjà parcourus.
  function linkedCheckpoints(profile) {
    const secured = new Set(profile.campaign?.completedZoneIds || []);
    const destinations = [];
    for (const id of window.KageLevels?.campaignRuntime?.linearRoute || []) {
      const area = sideAreaById(id);
      const point = area?.checkpoints?.[0];
      if (!point || !game.consumedCheckpointIds.has(point.id)
          || !secured.has(area.campaignZoneId) || !area.spawns?.[point.spawnId]
          || (area.requiredFpsMissionId && !fpsMissionPurified(area.requiredFpsMissionId))) continue;
      const mission = area.requiredFpsMissionId && fpsMissionById(area.requiredFpsMissionId);
      const fragment = area.pickups.some(p => p.kind === "fragment" && !game.takenPickupIds.has(p.id));
      destinations.push({
        areaId: id, spawnId: point.spawnId, order: area.actOrder, label: area.label,
        rescue: area.portals.some(p => p.rescue && !fpsMissionPurified(p.mission)),
        fragment, cache: Boolean(mission?.detour && !game.takenPickupIds.has(mission.detour.id)),
      });
    }
    const available = game.mode === "side" && !game.pendingTravel && game.transition <= 0.05
      && !game.side.activeEncounterId && !game.side.enemies.some(isEnemyAlive)
      && destinations.some(entry => entry.areaId === game.side.areaId);
    return { destinations, available };
  }

  function travelBetweenCheckpoints(areaId) {
    if (game.status !== "campaign" || areaId === game.side.areaId) return { ok: false, reason: "route" };
    const { destinations, available } = linkedCheckpoints(window.KageSave?.load?.() || {});
    const target = destinations.find(entry => entry.areaId === areaId);
    if (!available || !target) return { ok: false, reason: "route" };
    if (!queueSideTravel(target, "CHEMIN DES FOYERS")) return { ok: false, reason: "route" };
    game.campaignReturnStatus = "playing";
    closeCampaignScreen();
    return { ok: true };
  }

  function campaignSnapshot() {
    ensureQuestStates();
    const profile = (() => {
      try { return window.KageSave?.load?.() || {}; } catch (_) { return {}; }
    })();
    const area = currentSideArea();
    const meta = campaignMetaForArea(area);
    const acts = campaignActs();
    return {
      completion: chronicleProgress(profile, acts),
      duels: duelRoster(profile),
      travel: linkedCheckpoints(profile),
      mail: travelJournal(profile.decisions || {}),
      // Le suivi des chemins facultatifs ne modifie pas les points de la chronique.
      passages: {
        bridges: acts.flatMap(act => (act.areaIds || []).filter(id => HEARTH_SPANS[id]).map(id => {
          const zone = sideAreaById(id);
          return { name: zone.label, open: game.consumedCheckpointIds.has(zone.checkpoints[0].id) };
        })),
        walls: game.fps.missions.filter(m => m.breach).map(m => ({
          name: m.label, open: game.brokenScenery.has(m.breach.id),
        })),
      },
      actBonus: campaignActCompletionReward(),
      area: {
        id: game.side.areaId,
        label: area?.label || game.side.areaId,
        ...meta,
      },
      acts: acts.map((act) => ({
        id: act.id,
        order: Number(act.order) || 1,
        label: act.label || act.id,
        areaIds: [...(act.areaIds || [])],
        unlocked: profile.campaign?.unlockedActs?.includes(act.id) || false,
        completed: profile.campaign?.completedActs?.includes(act.id) || false,
      })),
      objectives: (area?.objectives || []).map((objective) => ({
        ...objective,
        ...(profile.campaign?.objectiveStates?.[objective.id] || {}),
        completed: profile.campaign?.completedObjectiveIds?.includes(objective.id) || false,
      })),
      quests: QUEST_DEFINITIONS.map((definition) => ({
        ...definition,
        state: {
          status: "available",
          progress: 0,
          target: definition.target,
          ...(profile.campaign?.quests?.[definition.id] || {}),
        },
      })),
      campaign: profile.campaign || {},
      hub: profile.hub || {},
      mastery: profile.mastery || {},
      currencies: profile.currencies || {},
      contamination: Number(profile.contamination) || 0,
      contaminationEffects: progressionServiceEffects(profile),
      seals: {
        campaign: campaignSealState().completed,
        campaignRequired: campaignSealState().total,
        legacy: game.seals,
      },
      activeWeapon: {
        id: game.activeWeaponId,
        name: currentPlayerWeapon()?.name || game.activeWeaponId,
        upgradeLevel: Number(profile.mastery?.upgradeLevels?.[game.activeWeaponId]) || 0,
      },
      save: window.KageSave?.storageStatus?.() || {},
      refugeServicesAvailable: refugeServicesAvailable(),
      restUseful: restUseful(profile),
      resupply: refugeAmmoOffer(),
    };
  }

  function refugeServicesAvailable() {
    if (game.mode !== "side" || !game.activeCheckpointId) return false;
    if (game.side.activeEncounterId) return false;
    return !game.side.enemies.some((enemy) =>
      isEnemyAlive(enemy)
      && ["pursue", "attack", "hurt"].includes(enemy.ai?.state));
  }

  function dispatchCampaignUpdated(action = "refresh", result = null) {
    if (typeof CustomEvent !== "function" || typeof window.dispatchEvent !== "function") return;
    window.dispatchEvent(new CustomEvent("yomi:campaign-updated", {
      detail: {
        action,
        result,
        snapshot: campaignSnapshot(),
      },
    }));
  }

  function registerHubVisit() {
    try {
      const profile = window.KageSave.load();
      persistRunTime(profile);
      profile.hub.visitCount += 1;
      profile.hub.lastVisitedAt = Date.now();
      const actOrder = Number(profile.campaign.currentActOrder) || 1;
      if (actOrder >= 2 && !profile.hub.residents.includes("masanori-forgeron")) {
        profile.hub.residents.push("masanori-forgeron");
      }
      if (actOrder >= 4 && !profile.hub.residents.includes("suzu-eclaireuse")) {
        profile.hub.residents.push("suzu-eclaireuse");
      }
      if (actOrder >= 6 && !profile.hub.residents.includes("rei-archiviste")) {
        profile.hub.residents.push("rei-archiviste");
      }
      window.KageSave.save(profile);
      return true;
    } catch (_) {
      return false;
    }
  }

  function openCampaignScreen() {
    if (game.duel) return finishDuel("left");
    if (!dom.campaign || !["playing", "paused"].includes(game.status)) return false;
    game.campaignReturnStatus = game.status;
    game.status = "campaign";
    document.body.dataset.state = "campaign";
    document.exitPointerLock?.();
    registerHubVisit();
    showOnly(dom.campaign);
    dom.campaign.querySelector?.("button:not([disabled])")?.focus?.({ preventScroll: true });
    dispatchCampaignUpdated("open");
    return true;
  }

  function closeCampaignScreen() {
    if (game.status !== "campaign") return false;
    const returnStatus = game.campaignReturnStatus === "paused" ? "paused" : "playing";
    game.status = returnStatus;
    lastTime = performance.now();
    document.body.dataset.state = returnStatus;
    if (returnStatus === "paused") {
      showOnly(dom.pause);
      dom.pause.querySelector?.("button:not([disabled])")?.focus?.({ preventScroll: true });
    } else {
      showOnly(null);
      canvas.focus?.({ preventScroll: true });
    }
    return true;
  }

  function refugeAmmoOffer() {
    const weapon = currentRangedWeapon();
    const capacity = rangedAmmoCapacity(weapon);
    const quantity = Math.max(0, capacity - game.ammo);
    return { quantity, cost: Math.ceil(120 * quantity / capacity), capacity, type: rangedAmmoType(weapon) };
  }

  function resupplyAtRefuge() {
    if (!refugeServicesAvailable()) return { ok: false, reason: "combat" };
    const { quantity, cost, capacity, type } = refugeAmmoOffer();
    if (!quantity) return { ok: false, reason: "full" };
    try {
      const profile = window.KageSave.load();
      if (profile.currencies.mon < cost) return { ok: false, reason: "funds" };
      profile.currencies.mon -= cost;
      profile.ammo[type] = capacity;
      window.KageSave.save(profile);
      game.ammoByType[type] = game.ammo = capacity;
      return { ok: true, cost, quantity };
    } catch (_) {
      return { ok: false, reason: "storage" };
    }
  }

  function restUseful(profile) {
    return game.health < 100 || game.stamina < 100 || game.playerPosture > 0 || profile.contamination > 0;
  }

  function restAtRefuge() {
    if (!refugeServicesAvailable()) return { ok: false, reason: "combat" };
    try {
      const profile = window.KageSave.load();
      if (!restUseful(profile)) return { ok: false, reason: "full" };
      if (profile.hub.supplies < 1) return { ok: false, reason: "supplies" };
      profile.hub.supplies -= 1;
      const effects = progressionServiceEffects(profile);
      profile.contamination = Math.max(
        0,
        Number(profile.contamination || 0) - effects.restPurification,
      );
      profile.hub.facilities.infirmary.lastUsedAt = Date.now();
      profile.hub.facilities.shrine.lastUsedAt = Date.now();
      window.KageSave.save(profile);
      game.contamination = profile.contamination;
      game.health = 100;
      game.stamina = 100;
      game.playerPosture = 0;
      persistRunProgress({ health: game.health });
      announce("REPOS AU REFUGE — VIE ET KI RESTAURÉS");
      return { ok: true, reason: "" };
    } catch (_) {
      return { ok: false, reason: "storage" };
    }
  }

  function upgradeHubFacility(facilityId) {
    if (!refugeServicesAvailable()) return { ok: false, reason: "combat" };
    const definition = HUB_FACILITIES[facilityId];
    if (!definition) return { ok: false, reason: "unknown" };
    const snapshot = campaignSnapshot();
    const level = Number(snapshot.hub?.facilities?.[facilityId]?.level) || 1;
    const result = window.KageSave?.upgradeFacility?.(facilityId, {
      currencyId: definition.currencyId,
      cost: definition.baseCost * level,
    }) || { ok: false, reason: "storage" };
    if (result.ok) announce(`${definition.label.toUpperCase()} — NIVEAU ${level + 1}`);
    return result;
  }

  function upgradeActiveWeapon() {
    if (!refugeServicesAvailable()) return { ok: false, reason: "combat" };
    try {
      const profile = window.KageSave.load();
      const weaponId = game.activeWeaponId;
      const forgeLevel = Number(profile.hub.facilities?.forge?.level) || 1;
      const currentLevel = Number(profile.mastery.upgradeLevels[weaponId]) || 0;
      if (currentLevel >= 5 || currentLevel >= forgeLevel) {
        return { ok: false, reason: currentLevel >= 5 ? "max" : "forge" };
      }
      const cost = 1 + currentLevel * 2;
      if (profile.currencies.tamahagane < cost) {
        return { ok: false, reason: "funds", cost };
      }
      profile.currencies.tamahagane -= cost;
      profile.mastery.upgradeLevels[weaponId] = currentLevel + 1;
      profile.hub.facilities.forge.lastUsedAt = Date.now();
      window.KageSave.save(profile);
      announce(`${String(currentPlayerWeapon()?.name || weaponId).toUpperCase()} — RANG +${currentLevel + 1}`);
      return { ok: true, reason: "", weaponId, level: currentLevel + 1 };
    } catch (_) {
      return { ok: false, reason: "storage" };
    }
  }

  function duelRoster(profile) {
    const levels = window.KageLevels;
    function describe({ id, court, arena, goal, hunt }) {
      const character = modularRoster.characters.find(c => c.id === id);
      const times = hunt ? profile.progress?.huntTimes : goal ? profile.progress?.oathTimes : profile.progress?.duelTimes;
      return {
        id, name: character?.name, goal, bestMs: times?.[id] || 0,
        court: (court || levels.duelArenas[arena]).label, ready: Boolean(character),
        portrait: character?.fpsDirections?.front?.animations?.idle,
      };
    }
    const entries = (levels?.duelists || []).map(describe);
    const oaths = (levels?.oaths || []).map(describe);
    const hunts = (levels?.hunts || []).map(describe);
    const alliances = (levels?.alliances || []).map(({ id, fighters, court }) => {
      const members = fighters.map(f => describe({ ...f, court }));
      return {
        id, name: court.label, court: members.map(f => f.name).join(" · "),
        portrait: members[0].portrait, partner: members[1].portrait, ready: members.every(f => f.ready),
        bestMs: profile.progress?.allianceTimes?.[id] || 0,
      };
    });
    const rush = { entries: (levels?.bossRush || []).map(describe), cleared: profile.progress?.bossRush?.cleared || 0,
      bestMs: profile.progress?.bossRush?.bestMs || 0 };
    const individual = [...entries, ...oaths, ...alliances, ...hunts];
    const total = individual.length + rush.entries.length;
    const wins = list => list.filter(d => d.bestMs).length;
    const cleared = wins(individual) + rush.cleared;
    // Une alliance vaut un défi, une salle franchie de la procession aussi.
    // Rejouer un record ou battre le premier membre d'un duo ne donne aucun point.
    const next = entries.find(d => !d.bestMs) || (rush.cleared < rush.entries.length
      ? { id: "procession", name: "La procession des six" }
      : individual.find(d => !d.bestMs));
    return {
      entries, done: wins(entries), oaths, kept: wins(oaths),
      alliances, defeatedPairs: wins(alliances), hunts, hunted: wins(hunts), rush,
      progress: { total, cleared, percent: total ? Math.floor(100 * cleared / total) : 0, next },
      available: game.mode === "side" && !game.pendingTravel && !game.duel,
      last: game.lastDuel || null,
    };
  }

  document.getElementById("duel-hall")?.addEventListener?.("toggle", event => {
    if (!event.currentTarget.open) return;
    requestBitmap(bitmapAssets.fpsWallAtlas);
    requestBitmap(ensureFpsPlayerAssets().idle);
  });

  function startDuel(id) {
    const levels = window.KageLevels;
    const rush = id === "procession";
    const lineup = rush ? levels?.bossRush
      : [levels?.duelists?.find(d => d.id === id) || levels?.oaths?.find(d => d.id === id)
        || levels?.alliances?.find(d => d.id === id) || levels?.hunts?.find(d => d.id === id)];
    if (!lineup?.length || game.duel || game.mode !== "side" || game.status !== "campaign"
        || game.pendingTravel || !lineup.every(d => d && (d.fighters || [d]).every(f =>
          modularRoster.characters.some(c => c.id === f.id)))) {
      return { ok: false, reason: "duel" };
    }
    startRound({ campaign: game, lineup, rush, round: 0, elapsed: 0 });
    return { ok: true };
  }

  function startRound({ campaign, lineup, rush, round, elapsed }) {
    const opponent = lineup[round];
    const { id } = opponent;
    const fighters = opponent.fighters || [opponent];
    const entries = fighters.map(f => modularRoster.characters.find(c => c.id === f.id));
    const arena = opponent.court || window.KageLevels.duelArenas[opponent.arena];
    const label = opponent.fighters ? fighters.map(f => f.alias).join(" & ") : entries[0].name;
    const definition = {
      ...arena, id: "duel-" + id, label, enemies: [], bossHp: fighters[0].hp || 18,
      altar: arena.boss, bossRosterId: fighters[0].id, musicState: "boss", musicIntensity: 0.84,
      announcement: arena.label.toUpperCase() + " · " + label.toUpperCase(),
    };
    // Le duel possède sa propre simulation. Le monde de campagne reste
    // suspendu, même si le joueur arrive en plein combat ou depuis la pause.
    const trial = createGameState(campaign.loadout, definition);
    trial.duel = { campaign, id, lineup, rush, round, elapsed, victoryMs: 0,
      pair: Boolean(opponent.fighters), hunt: opponent.hunt,
      oath: opponent.oath, goal: opponent.goal, fired: false, brokePosture: false };
    trial.settings = game.settings;
    if (round) trial.health = Math.min(100, game.health + 12);
    trial.kills = campaign.kills;
    trial.seals = campaign.seals;
    const ranged = arsenalWeaponById(trial.loadout.ranged);
    trial.ammo = round ? game.ammo : rangedAmmoCapacity(ranged);
    trial.ammoByType[rangedAmmoType(ranged)] = trial.ammo;
    const { enemies, player } = trial.fps.missions[0];
    enemies.forEach((enemy, i) => {
      const fighter = fighters[i];
      if (fighter.hp) {
        enemy.authoredHp = true;
        enemy.hp = enemy.maxHp = fighter.hp;
      }
      equipRosterEntry(enemy, entries[i], 40 + (opponent.arena ?? round) + i);
      enemy.duelist = true;
      if (opponent.fighters) enemy.engagementAngle = i === 0 ? Math.PI : 0;
      enemy.behaviorFamily = fighter.family;
      if (fighter.attack) {
        enemy.duelAttack = isMassiveEnemy(enemy) ? fighter.attack : { ...fpsEnemyCombatProfile(enemy), ...fighter.attack };
      }
      enemy.ai.heading = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    });
    clearHeldControls();
    game = trial;
    game.status = "playing";
    document.body.dataset.state = "playing";
    showOnly(null);
    lastTime = performance.now();
    enterFps(0, false);
    // Les duellistes à distance laissent à Akio le temps d’entrer avant d’armer leur premier tir.
    for (const enemy of enemies) {
      if (enemy.duelAttack?.ranged) enemy.attackCooldown = game.invulnerable;
    }
    updateHud();
    canvas.focus?.({ preventScroll: true });
  }

  // Figer la condition au coup décisif. Les actions pendant l'animation
  // de mort ne peuvent ni valider ni annuler un serment.
  function oathMet(hit) {
    const duel = game.duel;
    switch (duel.oath) {
      case "parry": return game.perfectParries > 0;
      case "untouched": return game.health === 100;
      case "shot": return Boolean(hit?.ranged);
      case "break": return duel.brokePosture;
      case "blade": return !duel.fired;
      case "heavy": return Boolean(hit?.heavy);
      default: return false;
    }
  }

  function finishDuel(outcome) {
    const duel = game.duel;
    if (!duel) return false;
    const { campaign, id, victoryMs, lineup, round, rush } = duel;
    const result = { id, outcome, ms: victoryMs, record: false, rush, oath: duel.oath, pair: duel.pair, hunt: duel.hunt };
    if (rush) {
      // Un repli pendant l'animation de mort valide uniquement cette salle.
      const cleared = round + Number(Boolean(victoryMs));
      const best = savedProgress()?.bossRush || { cleared: 0, bestMs: 0 };
      result.cleared = cleared;
      if (cleared === lineup.length) {
        result.outcome = "won";
        result.record = !best.bestMs || victoryMs < best.bestMs;
      }
      if (result.record || cleared > best.cleared) {
        window.KageSave?.setProgress?.({ bossRush: { cleared, bestMs: result.record ? victoryMs : best.bestMs } });
      }
    } else if (victoryMs && duel.oath && !duel.kept) {
      result.outcome = "broken";
    } else if (victoryMs) {
      result.outcome = "won";
      const key = duel.hunt ? "huntTimes" : duel.pair ? "allianceTimes" : duel.oath ? "oathTimes" : "duelTimes";
      const times = savedProgress()?.[key] || {};
      result.record = !times[id] || victoryMs < times[id];
      if (result.record) window.KageSave?.setProgress?.({ [key]: { ...times, [id]: victoryMs } });
    }
    clearHeldControls();
    document.exitPointerLock?.();
    document.body.classList.remove("fps-mode");
    campaign.settings = game.settings;
    game = campaign;
    game.lastDuel = result;
    if (result.outcome === "lost") playAudio("playDuel", "lost");
    lastTime = performance.now();
    document.body.dataset.state = "campaign";
    const music = sideMusicState();
    setMusicState(music.state, music.intensity);
    showOnly(dom.campaign);
    updateHud();
    dispatchCampaignUpdated("duel-result", result);
    return true;
  }

  function handleCampaignAction(action, id = "") {
    if (action === "duel") return startDuel(id);
    let result;
    if (action === "travel") return travelBetweenCheckpoints(id);
    if (action === "close") {
      return { ok: closeCampaignScreen(), reason: "" };
    }
    if (action === "rest") result = restAtRefuge();
    else if (action === "resupply") result = resupplyAtRefuge();
    else if (action === "upgrade-facility") result = upgradeHubFacility(id);
    else if (action === "upgrade-weapon") result = upgradeActiveWeapon();
    else if (action === "accept-quest") result = acceptQuest(id);
    else if (action === "claim-quest") result = claimQuest(id);
    else result = { ok: false, reason: "unknown" };
    dispatchCampaignUpdated(action, result);
    return result;
  }

  function togglePause() {
    if (game.status === "playing") {
      persistRunTime();
      clearHeldControls();
      game.status = "paused";
      document.body.dataset.state = "paused";
      dom.pause.classList.add("active");
      dom.pause.setAttribute?.("aria-hidden", "false");
      dom.pause.querySelector?.("button:not([disabled])")?.focus?.({ preventScroll: true });
      document.exitPointerLock?.();
    } else if (game.status === "paused") {
      game.status = "playing";
      document.body.dataset.state = "playing";
      dom.pause.classList.remove("active");
      dom.pause.setAttribute?.("aria-hidden", "true");
      lastTime = performance.now();
      canvas.focus();
    }
  }

  function openLoadout() {
    if (game.duel) return false;
    if (!dom.dojo || game.status === "dying" || game.status === "ended") return false;
    if (game.status === "loadout") return true;
    if (game.status === "playing") persistRunTime();
    game.loadoutReturnStatus = ["playing", "paused", "campaign"].includes(game.status)
      ? game.status : "briefing";
    game.status = "loadout";
    document.body.dataset.state = "loadout";
    showOnly(dom.dojo);
    document.exitPointerLock?.();
    try { window.KageLoadout?.open?.(game.loadout); } catch (_) { /* UI facultative */ }
    return true;
  }

  function closeLoadout() {
    if (game.status !== "loadout") return false;
    const returnStatus = game.loadoutReturnStatus || "briefing";
    if (returnStatus === "campaign") {
      game.status = "campaign";
      document.body.dataset.state = "campaign";
      showOnly(dom.campaign);
      dispatchCampaignUpdated("loadout");
      dom.campaign.querySelector?.("[data-refuge-dojo]")?.focus?.({ preventScroll: true });
    } else if (returnStatus === "playing") {
      game.status = "playing";
      document.body.dataset.state = "playing";
      showOnly(null);
      lastTime = performance.now();
      canvas.focus();
    } else if (returnStatus === "paused") {
      game.status = "paused";
      document.body.dataset.state = "paused";
      showOnly(dom.pause);
    } else {
      game.status = "briefing";
      document.body.dataset.state = "briefing";
      showOnly(dom.briefing);
    }
    return true;
  }

  function announce(text) {
    dom.announce.textContent = controlPrompt(text);
    dom.announce.classList.remove("show");
    void dom.announce.offsetWidth;
    dom.announce.classList.add("show");
  }

  // Les sons différés restent attachés au lieu qui les a produits.
  function currentAtmosphere() {
    if (!window.KageAtmosphere) return null;
    const side = game.mode === "side";
    const place = side ? currentSideArea() : currentMission();
    if (!place || (side && !place.scenery)) return null;
    if (game.atmospherePlace !== place) {
      game.atmospherePlace = place;
      game.atmosphere = window.KageAtmosphere.create(
        side ? place : null, SIDE_GROUND_Y, W, side ? null : fpsAmbienceCue(place),
      );
    }
    return game.atmosphere;
  }

  function playAtmosphereSound(cue, strength) {
    playAudio("playWeather", cue, strength);
  }

  function signalAt(kind, x, y, power) {
    if (!game.settings?.reducedMotion) currentAtmosphere()?.signal(kind, x, y, power);
  }

  function update(dt, activeSeconds = dt) {
    // Seule la simulation est plafonnée à 33 ms. Le chrono mesure le temps
    // actif réel, même sur un écran lent. Les menus arrêtent les deux.
    game.elapsed += activeSeconds;
    currentAtmosphere()?.advance(dt, playAtmosphereSound);
    if (game.duel && game.transition <= 0.05 && !game.duel.victoryMs) {
      game.duel.elapsed += activeSeconds;
    }
    const actId = currentSideArea()?.actId;
    if (actId) {
      const time = game.timeByAct[actId] ||= { side: 0, fps: 0 };
      time[game.mode === "fps" ? "fps" : "side"] += activeSeconds;
    }
    game.invulnerable = Math.max(0, game.invulnerable - dt);
    game.engagementGrace = Math.max(0, game.engagementGrace - dt);
    game.hurtTimer = Math.max(0, game.hurtTimer - dt);
    game.playerStagger = Math.max(0, game.playerStagger - dt);
    if (game.playerStagger <= 0) game.guardBroken = false;
    game.interactionTimer = Math.max(0, game.interactionTimer - dt);
    game.hitConfirm = Math.max(0, game.hitConfirm - dt);
    const previousAttackTimer = game.attackTimer;
    const attackDelta = previousAttackTimer && game.attackSpec?.heldFor != null
      ? advanceHeavyCharge(dt) : dt;
    game.attackTimer = Math.max(0, game.attackTimer - attackDelta);
    game.attackCooldown = Math.max(0, game.attackCooldown - attackDelta);
    game.comboTimer = Math.max(0, game.comboTimer - dt);
    if (game.comboTimer <= 0 && game.attackTimer <= 0) game.comboStep = 0;
    game.guardTimer = Math.max(0, game.guardTimer - dt);
    // Un coup et la fin de la parade peuvent tomber entre les deux mêmes
    // images. Comparer les instants d'impact au lieu de perdre une image.
    game.parryExpiredAgo = game.parryTimer > 0 && game.parryTimer <= dt
      ? dt - game.parryTimer : Infinity;
    game.parryTimer = Math.max(0, game.parryTimer - dt);
    game.counterTimer = Math.max(0, game.counterTimer - dt);
    game.dodgeTimer = Math.max(0, game.dodgeTimer - dt);
    game.dodgeCooldown = Math.max(0, game.dodgeCooldown - dt);
    game.playerPostureDelay = Math.max(0, game.playerPostureDelay - dt);
    if (game.playerPostureDelay <= 0 && !game.guardHeld && game.guardTimer <= 0) {
      game.playerPosture = Math.max(0, game.playerPosture - 32 * dt);
    }
    game.rangedViewTimer = Math.max(0, game.rangedViewTimer - dt);
    if (game.weaponSwap) updateWeaponSwap(dt);
    game.shake = Math.max(0, game.shake - dt * 22);
    const previousTransition = game.transition;
    game.transition = Math.max(0, game.transition - dt);
    if (
      game.pendingTravel
      && !game.pendingTravel.swapped
      && previousTransition > 0.425
      && game.transition <= 0.425
    ) {
      applyPendingTravel();
    }
    if (game.pendingTravel?.swapped && game.transition <= 0) {
      game.pendingTravel = null;
    }
    if (game.hitStop > 0) {
      game.hitStop -= dt;
      return;
    }
    if (game.sceneryFlights.length) updateSceneryFlights(dt);
    if (game.sceneryFires.size) updateSceneryFires();
    while (game.looseArmor.length && game.elapsed - game.looseArmor[0].time > 4) game.looseArmor.shift();

    if (
      previousAttackTimer > 0
      && !game.attackHitApplied
      && 1 - game.attackTimer / Math.max(0.01, game.attackDuration) >= PLAYER_ATTACK_ACTIVE_AT
    ) {
      resolvePlayerAttack();
    }

    if (game.comboQueued && game.attackCooldown <= 0) {
      game.comboQueued = false;
      if (game.comboTimer > 0) beginPlayerAttack("light");
    }
    if (game.mode === "side") updateSide(dt);
    else updateFps(dt);
    if (game.duel?.victoryMs && currentMission().enemies.every(e => e.dead)) {
      const { round, lineup } = game.duel;
      if (round + 1 < lineup.length) startRound({ ...game.duel, round: round + 1 });
      else finishDuel("won");
      return;
    }
    updateHud();
  }

  // La foule réagit au monde mais n'entre ni dans les collisions, ni dans les cibles.
  function updateRoadsideLife(side, dt) {
    if (game.settings?.reducedMotion || previewEnvironmentIndex != null) return;
    const px = side.player.x + side.player.w / 2;
    const fighting = game.attackTimer > 0 || game.rangedViewTimer > 0 || game.hurtTimer > 0;
    const storm = currentSideArea()?.scenery?.weather === "storm" && sideClimate()?.flash > 0.1;
    for (const actor of side.roadside) {
      const { x, left, right, kind } = actor;
      const pet = kind === "fox" || kind === "cat";
      const guard = kind === "watch" || kind === "drone";
      const bird = kind === "egret" || kind === "raven";
      const range = fighting ? 195 : bird ? 100 : pet || kind === "drone" ? 75 : 0;
      let danger = Math.abs(px - x) < range && !sideStrikeBlocked(px, x) ? px : null;
      if (danger === null) {
        const foe = side.enemies.find(e => isEnemyAlive(e) && (e.attack > 0 || e.hurtTimer > 0)
          && Math.abs(e.x - x) < 144 && !sideStrikeBlocked(e.x, x));
        if (foe) danger = foe.x;
      }
      if (game.sceneryFires.size) {
        const fire = currentSideArea()?.props.find(p => game.sceneryFires.has(p.id)
          && Math.abs(sceneryX(p) - x) < 132 && !sideStrikeBlocked(sceneryX(p), x));
        if (fire) danger = sceneryX(fire);
      }
      actor.time += dt;
      if (storm || danger !== null) {
        if (!actor.alarm) actor.wait = 0;
        // Une volée déjà en l'air garde son cap quand Akio passe dessous.
        if (danger !== null && (!bird || !actor.lift)) actor.facing = (danger < x ? -1 : 1) * (guard ? 1 : -1);
        actor.alarm = 1.65;
      } else actor.alarm = Math.max(0, actor.alarm - dt);
      const alarm = actor.alarm > 0;
      actor.lift = approach(actor.lift, alarm ? 1 : 0, (alarm ? 2 : 0.65) * dt);
      actor.walking = false;
      if (bird || kind === "moth" || (alarm && guard)) continue;
      if (actor.wait > 0) {
        actor.wait = Math.max(0, actor.wait - dt);
        continue;
      }
      const speed = alarm ? (pet ? 85 : 46) : pet ? 23 : kind === "drone" ? 36 : 17;
      actor.x = approach(x, actor.facing > 0 ? right : left, speed * dt);
      actor.stride += Math.abs(actor.x - x);
      actor.walking = actor.x !== x;
      if (!alarm && (actor.x === left || actor.x === right)) {
        actor.facing *= -1;
        actor.wait = guard ? 1.25 : 2.4;
      }
    }
  }

  // Une deuxième pression de saut vise le rebord devant la main libre.
  // La trajectoire reste du côté autorisé de chaque porte et de l'arène.
  function climbableLedge(p) {
    if (p.grounded || p.climb || p.vy < -140 || p.vy > 190 || game.attackTimer || game.weaponSwap
        || game.dodgeTimer || game.hurtTimer || game.rangedViewTimer || isPlayerGuarding()
        || game.transition > 0.05 || game.playerStagger || game.side.activeEncounterId) return;
    const center = p.x + p.w / 2;
    for (const deck of currentSidePlatforms()) {
      const rise = p.y + p.h - deck.y;
      const edge = p.facing > 0 ? deck.x : deck.x + deck.w;
      const gap = (edge - center) * p.facing;
      if (rise < 10 || rise > 40 || gap < 6 || gap > 32 || deck.w < p.w || deck.y + 26 > SIDE_GROUND_Y) continue;
      const endX = edge + p.facing * Math.min(deck.w / 2, 15) - p.w / 2;
      const limit = currentSideRules();
      if (endX < limit.minX || endX > limit.maxX || sideStrikeBlocked(center, endX + p.w / 2)
          || resolveSideDoorCollision(p.x, endX, p.w) !== endX) continue;
      return { edge, deck, endX, startX: p.x, startY: p.y, age: 0 };
    }
  }

  function advanceClimb(p, dt) {
    const c = p.climb;
    c.age = Math.min(CLIMB_DURATION, c.age + dt);
    const edgeX = c.edge - p.w / 2;
    const y = c.deck.y - p.h;
    const grab = Math.min(1, c.age / 0.085);
    const pull = clamp((c.age - 0.11) / 0.08, 0, 1);
    const vault = clamp((c.age - 0.19) / (CLIMB_DURATION - 0.19), 0, 1);
    // Paume des images 2 et 3 de la prise, puis passage du bassin au-dessus du bord.
    const gripX = edgeX - p.facing * (24 - 3 * pull);
    const gripY = y + 26 - 7 * pull;
    const x = c.startX + (gripX - c.startX) * grab + (c.endX - gripX) * vault;
    if (sideStrikeBlocked(p.x + p.w / 2, x + p.w / 2) || resolveSideDoorCollision(p.x, x, p.w) !== x
        || !currentSidePlatforms().includes(c.deck) || game.side.activeEncounterId) {
      p.climb = null;
      return;
    }
    p.x = x;
    p.y = c.startY + (gripY - c.startY) * grab + (y - gripY) * vault - 52 * vault * (1 - vault);
    p.vx = p.vy = 0;
    if (c.age === CLIMB_DURATION) p.climb = null;
  }

  function updateSide(dt) {
    const side = game.side;
    const p = side.player;
    const left = key("a") || key("ArrowLeft");
    const right = key("d") || key("ArrowRight");
    const guarding = isPlayerGuarding();
    const dodging = game.dodgeTimer > 0;
    if (input.jumpQueued && !p.grounded && !p.climb) {
      p.climb = climbableLedge(p);
      if (p.climb) {
        requestBitmap(bitmapAssets.akioModular.interact);
        requestBitmap(bitmapAssets.akioModular.jump);
        playAudio("playFootstep", sideFootstepSurface(p.climb.deck));
      }
    }
    const winding = game.attackTimer > 0 && game.attackSpec?.heldFor != null;
    const controlsLocked = game.transition > 0.05 || game.playerStagger > 0 || dodging || p.climb;
    const sprint = !controlsLocked && !guarding && !winding && (key("Shift") || input.touchSprint)
      && game.stamina > 1 && (left || right);
    const speed = guarding || winding ? 54 : (sprint ? 178 : 112);
    const dir = controlsLocked ? 0 : (right ? 1 : 0) - (left ? 1 : 0);
    if (controlsLocked || !p.grounded || input.jumpQueued || guarding || game.attackTimer) {
      p.brake = 0;
    } else if (Math.abs(p.vx) > 135 && p.vx * dir <= 0 && !p.brake) {
      p.brake = 0.18;
      signalAt("step", p.x + p.w / 2, p.y + p.h, 0.95);
      playAudio("playLanding", p.footstepSurface, 0.38);
    } else p.brake = Math.max(0, (p.brake || 0) - dt);
    if (dir || input.jumpQueued || !p.grounded) {
      if (game.interactionTimer && PICKUP_COLORS[game.interaction.kind]) game.interaction.carry = true;
      else game.interactionTimer = 0;
    }

    if (sprint) game.stamina = Math.max(0, game.stamina - 28 * dt);
    else if (!winding) {
      game.stamina = Math.min(
        100,
        game.stamina
          + (guarding ? 6 : 19) * contaminationStaminaRegenMultiplier() * combatRules().recovery * dt,
      );
    }

    if (!dodging) {
      p.vx = approach(
        p.vx,
        dir * speed,
        (game.playerStagger > 0 ? 240 : (dir ? 760 : 980)) * dt,
      );
    }
    if (dir && !(p.brake && p.vx * dir < 0)) p.facing = dir;
    if (!controlsLocked && input.jumpQueued && p.grounded) {
      p.vy = -235;
      p.grounded = false;
    }
    input.jumpQueued = false;

    // Les arches de route restent traversables. Une vraie porte de bâtiment
    // conserve en revanche un plan solide jusqu'à l'action E.
    const chapterRules = currentSideRules();
    const previousX = p.x;
    p.x = clamp(
      p.x + p.vx * dt,
      chapterRules.minX,
      Math.min(chapterRules.maxX, side.width - p.w - 6),
    );
    const resolvedDoorX = resolveSideDoorCollision(previousX, p.x, p.w);
    if (resolvedDoorX !== p.x) {
      p.x = resolvedDoorX;
      p.vx = 0;
    }
    const activeEncounter = updateSideEncounterLock();
    const climbing = p.climb;
    if (climbing) advanceClimb(p, dt);
    const previousBottom = p.y + p.h;
    // Les dalles reliées par le foyer ont jusqu'à deux pixels de dénivelé
    // par raccord. Garder l'appui à la descente permet de sauter sur le joint.
    const bridge = side.litPlatforms?.at(-1);
    const stepDown = p.grounded && bridge && Math.abs(bridge.y - previousBottom) <= 2
      && p.x + p.w >= bridge.x - 12 && p.x <= bridge.x + bridge.w + 12 ? 2 : 0;
    const fallingSpeed = climbing && !p.climb ? 90 : p.grounded ? 0 : p.vy;
    if (!p.climb) p.vy += 590 * dt;
    p.y += p.vy * dt;
    p.grounded = false;

    // Les surfaces sont triées du haut vers le bas afin qu'un grand pas de
    // simulation ne traverse pas une plateforme pour finir sur le sol.
    let landedSurface = null;
    for (const platform of p.climb ? [] : currentSideSurfaces()) {
      const overlapsX = p.x + p.w > platform.x && p.x < platform.x + platform.w;
      const crossedTop = previousBottom <= platform.y + 3 && p.y + p.h + stepDown >= platform.y;
      if (p.vy >= 0 && overlapsX && crossedTop) {
        p.y = platform.y - p.h;
        p.vy = 0;
        p.grounded = true;
        landedSurface = platform;
        break;
      }
    }
    const horizontalTravel = Math.abs(p.x - previousX);
    const landing = p.grounded && fallingSpeed > 75;
    p.landingTimer = landing ? PLAYER_LANDING_DURATION
      : p.grounded ? Math.max(0, (p.landingTimer || 0) - dt) : 0;
    if (landing || (p.grounded && horizontalTravel > 0.01)) {
      p.footstepSurface = landedSurface?.ground && currentAtmosphere()?.wet
        ? "water" : sideFootstepSurface(landedSurface);
    }
    if (landing) {
      const power = clamp(fallingSpeed / 280, 0.32, 1);
      playAudio("playLanding", p.footstepSurface, power);
      signalAt("landing", p.x + p.w / 2, p.y + p.h, power);
    }
    if (p.grounded && horizontalTravel > 0.01) {
      const previousDistance = p.walkDistance || 0;
      p.walkDistance = previousDistance + horizontalTravel;
      // Deux appuis par cycle de six poses. La vitesse modifie déjà la distance.
      const stride = 3 * SIDE_WALK_DISTANCE_PER_FRAME;
      if (!previousDistance || Math.floor(previousDistance / stride) !== Math.floor(p.walkDistance / stride)) {
        if (!landing) {
          playAudio("playFootstep", p.footstepSurface);
          if (sprint || p.footstepSurface === "water") {
            signalAt("step", p.x + p.w / 2 - p.facing * 4, p.y + p.h, sprint ? 0.45 : 0.32);
          }
        }
      }
    } else if (p.grounded && Math.abs(p.vx) <= 8) {
      // Un nouveau départ commence toujours sur une pose de contact franche.
      p.walkDistance = 0;
    }
    if (p.y > H + 30) damagePlayer(100);

    updateSideEnemies(dt);
    updateDetachedEquipmentHazards(dt);
    updateSideProjectiles(dt);
    updateSidePickups();
    updateSideCheckpoint();
    updateHearthGuide(side, dt);
    updateRoadsideLife(side, dt);
    updateParticles(side.particles, dt);
    const cameraMin = activeEncounter?.bounds
      ? Math.max(chapterRules.cameraMinX, activeEncounter.bounds.x)
      : chapterRules.cameraMinX;
    const cameraMax = activeEncounter?.bounds
      ? Math.min(side.width - W, activeEncounter.bounds.x + activeEncounter.bounds.w - W)
      : side.width - W;
    // La caméra s'ouvre vers la marche, sans pivoter sur un simple coup
    // vers l'arrière. Le cadrage reste stable à l'arrêt ou contre une porte.
    if (dir && !game.settings?.reducedMotion && !activeEncounter && !guarding && p.vx * dir > 0) {
      const target = W * (dir < 0 ? 0.65 : 0.32);
      side.cameraAnchor = approach(side.cameraAnchor ?? W * 0.32, target, horizontalTravel * 0.97);
    }
    side.cameraX = clamp(
      approach(side.cameraX, p.x - (side.cameraAnchor ?? W * 0.32), 520 * dt),
      cameraMin,
      Math.max(cameraMin, cameraMax),
    );
  }

  function updateMassiveEnemyPhase(enemy, particles, mode) {
    if (
      !isMassiveEnemy(enemy)
      || enemy.dead
      || enemy.dying
      || enemy.hp <= 0
      || enemy.maxHp <= 0
    ) return false;
    const phases = enemy.massiveProfile?.phases || [];
    const ratio = enemy.hp / enemy.maxHp;
    let targetPhase = 1;
    for (let index = 0; index < phases.length; index += 1) {
      const phase = phases[index];
      if (Array.isArray(phase.healthRange)) {
        const high = Number(phase.healthRange[0]);
        const low = Number(phase.healthRange[1]);
        if (ratio <= high && ratio > low) targetPhase = index + 1;
      } else if (
        Number.isFinite(Number(phase.threshold))
        && ratio <= Number(phase.threshold)
      ) {
        targetPhase = index + 1;
      }
    }
    const previousPhase = enemy.massivePhase || 1;
    if (targetPhase <= previousPhase) return false;
    enemy.massivePhase = targetPhase;
    enemy.weakPointTimer = 0;
    const detachablePart = enemy.massiveProfile?.detachableParts
      ?.find((part) => part.separateSprite);
    const wasAttached = enemy.detachablePartAttached !== false;
    // Un coup lourd peut franchir deux seuils de vie. Le nodachi du
    // Kanrei reste déployé même si sa phase intermédiaire est sautée.
    if (detachablePart?.attachPhase && phases.slice(previousPhase, targetPhase)
      .some(phase => phase.id === detachablePart.attachPhase)) {
      enemy.detachablePartAttached = true;
    }
    if (detachablePart?.detachTransition === `phase-${targetPhase}`) {
      enemy.detachablePartAttached = false;
      if (
        mode === "side"
        && detachablePart.detachedCollision === "hazard"
        && detachablePart.persistsAfterDetach
      ) {
        // Le joug tombe de l'autre côté d'Aka-Ushi, avec un délai pour
        // quitter le piège si la limite de l'arène dévie sa chute.
        const band = sideEnemyNavigationBand(enemy);
        const center = enemy.x + enemy.w / 2;
        const away = center < game.side.player.x + game.side.player.w / 2 ? -1 : 1;
        const width = Math.max(112, enemy.w * 0.92);
        enemy.detachedEquipment = {
          weaponId: detachablePart.weaponId,
          x: clamp(center + away * enemy.w * 0.9, band.minX + width / 2, band.maxX + enemy.w - width / 2),
          bottomY: SIDE_GROUND_Y,
          width,
          damage: 14,
          cooldown: 0.75,
          active: true,
        };
      }
    }
    enemy.attack = 0;
    enemy.attackCooldown = 0.45;
    if (mode === "side") {
      enemy.strikeIndex = 0;
      enemy.bossStrike = null;
      // Une phase peut couper l'attaque avant sa sortie normale vers la poursuite.
      if (enemy.ai?.state === "attack") transitionEnemyAi(enemy, "pursue", "phase-change");
    }
    game.shake = Math.max(game.shake, 12);
    const bossName = String(
      enemy.massiveProfile?.name
      || enemy.modularEntry?.name
      || "BOSS MASSIF",
    ).toUpperCase();
    if (!wasAttached && enemy.detachablePartAttached) {
      announce(`${bossName} DÉPLOIE SON ARME — PHASE ${targetPhase}`);
    } else if (wasAttached && enemy.detachablePartAttached === false) {
      announce(`${bossName} BRISE SON ÉQUIPEMENT — PHASE ${targetPhase}`);
    } else {
      announce(`${bossName} ENTRE EN FURIE — PHASE ${targetPhase}`);
    }
    const screen = mode === "fps";
    const originX = screen ? W / 2 : enemy.x + enemy.w / 2;
    const originY = screen ? H * 0.46 : enemy.y + enemy.h * 0.42;
    for (let index = 0; index < 18; index += 1) {
      particles.push({
        x: originX + (index % 6 - 2.5) * (screen ? 12 : 5),
        y: originY + Math.floor(index / 6) * (screen ? 8 : 4),
        vx: (index % 6 - 2.5) * (screen ? 18 : 12),
        vy: -35 - Math.floor(index / 6) * 12,
        gravity: 120,
        drag: 0.96,
        life: 0.45 + index % 3 * 0.08,
        max: 0.62,
        color: index % 2 ? "#d6b66b" : "#817268",
        screen,
        kind: "spark",
      });
    }
    if (mode === "side") persistBossRuntime(enemy);
    return true;
  }

  function activeMassivePhase(enemy) {
    const phases = enemy.massiveProfile?.phases || [];
    return phases[Math.max(0, (enemy.massivePhase || 1) - 1)] || null;
  }

  // Le premier coup change à chaque phase. Un coup interrompu par une
  // rupture de posture ne consomme pas le suivant.
  const SIDE_BOSS_SEQUENCES = {
    "palms-and-forearms": ["palm", "smash"],
    "horizontal-ram-charge": ["ram", "palm"],
    "guard-and-low-charge": ["lowRush", "smash"],
    "fast-lateral-rushes": ["rush", "lowRush"],
    "telegraphed-horizontal-charge": ["ram", "sweep", "smash"],
    "short-charge-and-back-kick": ["rush", "kick"],
    "four-arm-unarmed-combos": ["palm", "palm", "smash"],
    "nodachi-sweeps": ["sweep", "smash"],
    "desperate-mixed-combos": ["palm", "sweep", "rush"],
    "door-sweeps-and-heavy-charge": ["sweep", "ram"],
    "shockwave-combos-and-rail-rush": ["rush", "sweep", "smash"],
  };
  // Portée depuis le flanc, durée totale du geste et temps de reprise.
  const SIDE_BOSS_STRIKES = {
    palm:    { range: 14, duration: 0.72, recovery: 0.53 },
    smash:   { range: 18, duration: 1.08, recovery: 0.90 },
    sweep:   { range: 42, duration: 0.9, recovery: 0.72, low: true },
    kick:    { range: 25, duration: 0.77, recovery: 0.86, low: true },
    lowRush: { range: 36, duration: 0.88, recovery: 0.65, travel: 32, low: true },
    rush:    { range: 42, duration: 0.72, recovery: 0.60, travel: 42 },
    ram:     { range: 52, duration: 1.08, recovery: 0.95, travel: 55 },
  };

  function sideEnemyCombatProfile(enemy) {
    const family = enemy.behaviorFamily || enemyBehaviorFamily(enemy);
    if (isMassiveEnemy(enemy)) {
      const phase = activeMassivePhase(enemy);
      const enraged = (enemy.massivePhase || 1) >= 2;
      const phaseSpeed = Number(phase?.speedMultiplier) || 1;
      const pattern = String(phase?.pattern || "");
      const sequence = SIDE_BOSS_SEQUENCES[pattern];
      const kind = sequence ? sequence[(enemy.strikeIndex || 0) % sequence.length]
        : /charge|rush|advance/.test(pattern) ? "ram" : "smash";
      const move = SIDE_BOSS_STRIKES[kind];
      return {
        family: "charger",
        speed: (enraged ? 45 : 32) * phaseSpeed,
        damage: enraged ? 25 : 21,
        postureDamage: enraged ? 44 : 36,
        attackDuration: move.duration,
        activeAt: 0.58,
        recovery: move.recovery,
        reach: enemy.w / 2 + move.range,
        minRange: 0,
        ranged: false,
        charge: Boolean(move.travel),
        travel: move.travel || 0,
        low: move.low,
        attackKind: move.travel ? "charge" : kind,
        pattern,
      };
    }
    const elite = enemy.maxHp >= 3;
    if (family === "ranged") {
      return {
        family, speed: 18, damage: elite ? 14 : 10, postureDamage: 18,
        attackDuration: 0.96, activeAt: 0.64, recovery: 1.2,
        reach: 178, minRange: 72, ranged: true, attackKind: "ranged",
      };
    }
    if (family === "spirit") {
      return {
        family, speed: 25, damage: elite ? 16 : 12, postureDamage: 24,
        attackDuration: 0.82, activeAt: 0.58, recovery: 0.96,
        reach: 132, minRange: 48, ranged: true, attackKind: "spirit",
      };
    }
    if (family === "shield") {
      return {
        family, speed: 17, damage: elite ? 19 : 15, postureDamage: 34,
        attackDuration: 0.78, activeAt: 0.6, recovery: 0.86,
        reach: 27, minRange: 0, ranged: false, attackKind: "shield-bash",
      };
    }
    if (family === "charger") {
      return {
        family, speed: elite ? 38 : 35, damage: elite ? 19 : 14, postureDamage: 30,
        attackDuration: 0.74, activeAt: 0.55, recovery: 0.92,
        reach: elite ? 52 : 43, minRange: 0, ranged: false,
        charge: true, attackKind: "charge",
      };
    }
    return {
      family, speed: elite ? 22 : 29, damage: elite ? 16 : 11,
      postureDamage: elite ? 28 : 20,
      attackDuration: enemy.boss ? 0.8 : elite ? 0.64 : 0.56,
      activeAt: elite ? 0.54 : 0.48,
      recovery: elite ? 0.68 : 0.82,
      reach: enemy.boss ? enemy.w / 2 + 12 : elite ? 22 : 18,
      minRange: 0,
      ranged: false,
      attackKind: "melee",
    };
  }

  // Les chefs humains alternent leur ouverture habituelle avec une technique
  // qui se lit au sol. Ne pas changer le coup armé lors du passage à mi-vie.
  const SIDE_SIGNATURES = {
    "06-daimyo-corrupted": { label: "IAÏ", reach: 58, charge: true, travel: 30,
      attackDuration: 0.92, activeAt: 0.68, recovery: 0.94 },
    "boss-14-maitre-shinobi-kumo": { label: "FAUCHAGE", low: true, reach: 66, charge: true, travel: 51,
      attackDuration: 0.74, activeAt: 0.59, recovery: 0.65 },
    "boss-11-brigadier-engeki": { label: "PILON", reach: 48, postureDamage: 47,
      attackDuration: 1.14, activeAt: 0.64, recovery: 1.05, charge: false, attackKind: "smash" },
    "new-cyber-yomi-hacker": { label: "SURTENSION", reach: 145, low: true, safe: 40,
      attackDuration: 1.08, activeAt: 0.62, recovery: 0.98, minRange: 0 },
    "new-cyber-shogun-zero": { label: "ÉCLAIR", reach: 106, charge: true, travel: 78,
      attackDuration: 0.96, activeAt: 0.6, recovery: 0.82, minRange: 0, ranged: false },
  };

  function applyAuthoredCombatStats(enemy, profile) {
    const stats = enemy.authoredStats;
    if (enemy.boss && !game.duel && !isMassiveEnemy(enemy)
        && (enemy.attack > 0 ? enemy.signature : enemy.strikeIndex % 2 === 1)) {
      const id = enemy.modularEntry?.id;
      const technique = game.mode === "side" ? SIDE_SIGNATURES[id]
        : id === "06-daimyo-corrupted" ? { label: "IAÏ", charge: true, reach: 1.52,
          attackDuration: 1.04, activeAt: 0.65, aimWidth: 0.32, sound: "katana" }
        : id === "mb-18-onmyoji-renard" ? { label: "SCEAU", family: "spirit", ranged: true, reach: 3.8,
          attackDuration: 1.16, activeAt: 0.68, aimWidth: 0.38, sound: "fan" } : null;
      if (technique) profile = { ...profile, ...technique, attackKind: technique.charge ? "charge" : profile.attackKind };
    }
    if (!stats && !enemy.armGuard && !enemy.legGuard) return profile;
    const limp = enemy.legGuard === 2 ? 0.72 : 1;
    return {
      ...profile,
      speed: profile.speed * (stats?.speed ? clamp(stats.speed, 0.55, 1.65) : 1) * limp,
      travel: profile.charge ? (profile.travel || 18) * limp : 0,
      damage: stats?.damage ? clamp(Math.round(stats.damage), 6, 60) : profile.damage,
      postureDamage: enemy.armGuard === 2 ? Math.round(profile.postureDamage * 0.65) : profile.postureDamage,
      recovery: profile.recovery + (enemy.armGuard === 2 ? 0.16 : 0),
    };
  }

  function legacyCanOccupySideEnemy(enemy, candidateX) {
    const rules = currentSideRules();
    if (candidateX < rules.minX || candidateX + enemy.w > rules.maxX) return false;
    const candidateTop = enemy.y;
    const candidateBottom = enemy.y + enemy.h;
    const overlapsOwnedGroundObstacle = currentSidePlatforms().some((platform) =>
      platform.ownerPropId
      && candidateX + enemy.w > platform.x
      && candidateX < platform.x + platform.w
      && candidateBottom > platform.y - 2
      && candidateTop < platform.y + platform.h + 2);
    if (overlapsOwnedGroundObstacle) return false;
    // Les plateformes sont à sens unique et les props de premier plan sont
    // décoratifs : Akio comme ses adversaires les traversent horizontalement.
    // Les bloquer pour les ennemis seulement créait des zones de combat mortes.
    const candidateCenter = candidateX + enemy.w / 2;
    return game.side.enemies.every((other) => {
      if (other === enemy || !isEnemyVisible(other)) return true;
      const otherCenter = other.x + other.w / 2;
      const spacing = (enemy.w + other.w) / 2 + 5;
      return Math.abs(candidateCenter - otherCenter) >= spacing;
    });
  }

  function legacyUpdateSideEnemies(dt) {
    const p = game.side.player;
    for (const enemy of game.side.enemies) {
      if (enemy.dead) continue;
      enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
      enemy.postureDelay = Math.max(0, (enemy.postureDelay || 0) - dt);
      enemy.postureBrokenTimer = Math.max(0, (enemy.postureBrokenTimer || 0) - dt);
      if (enemy.postureDelay <= 0 && enemy.posture > 0) {
        enemy.posture = Math.max(0, enemy.posture - (enemy.boss ? 12 : 24) * dt);
      }
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      updateMassiveEnemyPhase(enemy, game.side.particles, "side");
      enemy.knockbackVx = approach(enemy.knockbackVx, 0, 420 * dt);
      if (Math.abs(enemy.knockbackVx) > 0.1) {
        const rules = currentSideRules();
        const candidateX = clamp(
          enemy.x + enemy.knockbackVx * dt,
          rules.minX,
          Math.min(rules.maxX - enemy.w, game.side.width - enemy.w - 8),
        );
        if (canOccupySideEnemy(enemy, candidateX)) enemy.x = candidateX;
      }

      if (enemy.dying) {
        enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
        if (enemy.deathTimer <= 0) enemy.dead = true;
        continue;
      }
      if (enemy.hurtTimer > 0) {
        enemy.attack = 0;
        continue;
      }

      const profile = applyAuthoredCombatStats(enemy, sideEnemyCombatProfile(enemy));
      if (enemy.attack > 0) {
        enemy.attack = Math.max(0, enemy.attack - dt);
        const progress = 1 - enemy.attack / enemy.attackDuration;
        if (!enemy.attackHitApplied && progress >= profile.activeAt) {
          enemy.attackHitApplied = true;
          const dx = p.x + p.w / 2 - (enemy.x + enemy.w / 2);
          const feetGap = Math.abs((p.y + p.h) - (enemy.y + enemy.h));
          if (Math.abs(dx) <= profile.reach + 6 && feetGap < 55) {
            const damaged = damagePlayer(profile.damage, {
              attacker: enemy,
              material: profile.family === "spirit" ? "spirit" : enemy.impactMaterial,
              mode: "side",
              direction: Math.sign(dx) || enemy.facing,
            });
            if (damaged) playAudio("playZombie");
          }
        }
        continue;
      }

      const dx = p.x + p.w / 2 - (enemy.x + enemy.w / 2);
      const feetGap = Math.abs((p.y + p.h) - (enemy.y + enemy.h));
      if (Math.abs(dx) < (isMassiveEnemy(enemy) ? 260 : 190) && feetGap < 55) {
        enemy.facing = Math.sign(dx) || enemy.facing;
        if (Math.abs(dx) > profile.reach) {
          const candidateX = enemy.x + enemy.facing * profile.speed * dt;
          if (canOccupySideEnemy(enemy, candidateX)) enemy.x = candidateX;
        } else if (enemy.attackCooldown <= 0 && game.transition <= 0.05) {
          enemy.attackDuration = profile.attackDuration;
          enemy.attack = profile.attackDuration;
          enemy.attackHitApplied = false;
          enemy.attackCooldown = profile.attackDuration + profile.recovery;
        }
      }
    }
  }

  function ensureSideEnemyAi(enemy) {
    if (enemy.ai) return enemy.ai;
    const definition = {
      x: enemy.x,
      y: enemy.y,
      facing: enemy.facing,
      boss: enemy.boss,
      platformId: enemy.platformId,
    };
    enemy.ai = createSideEnemyAi(
      definition,
      currentSideArea(),
      enemy.w,
      enemy.h,
      Math.round(Math.abs(enemy.seed || 0)),
      isMassiveEnemy(enemy),
    );
    return enemy.ai;
  }

  function transitionEnemyAi(enemy, nextState, reason = "") {
    const ai = ensureSideEnemyAi(enemy);
    if (ai.state === nextState) return false;
    ai.previousState = ai.state;
    ai.state = nextState;
    ai.stateTime = 0;
    ai.reason = reason;
    return true;
  }

  function sideEnemyCanSeePlayer(enemy, player, ai) {
    const enemyCenter = enemy.x + enemy.w / 2;
    const playerCenter = player.x + player.w / 2;
    const dx = playerCenter - enemyCenter;
    const feetGap = Math.abs((player.y + player.h) - (enemy.y + enemy.h));
    const inFront = Math.sign(dx) === enemy.facing
      || Math.abs(dx) <= Math.max(28, enemy.w * 0.7);
    return feetGap < 55 && inFront && Math.abs(dx) <= ai.sight
      && !sideStrikeBlocked(enemyCenter, playerCenter);
  }

  function sideEnemyCanHearPlayer(enemy, player, ai) {
    const distance = Math.abs(
      player.x + player.w / 2 - (enemy.x + enemy.w / 2),
    );
    const noisy = Math.abs(player.vx) > 92
      || game.attackTimer > 0
      || game.rangedViewTimer > 0;
    return noisy && distance <= ai.hearing
      && !sideStrikeBlocked(enemy.x + enemy.w / 2, player.x + player.w / 2);
  }

  // Seul le témoin direct alerte son voisin le plus proche. Celui-ci rejoint
  // le dernier point aperçu, sans acquérir de vision à travers les obstacles.
  function alertNearbyAlly(source, mission = null) {
    if (source.boss || game.duel || source.ai.memoryTime > 0) return;
    const { player, enemies } = mission || game.side;
    let nearest = null;
    let radius = mission ? 3 : 144;
    for (const other of enemies) {
      if (other === source || other.boss || !isEnemyAlive(other) || !other.ai
        || other.ai.memoryTime > 0 || !["idle", "patrol", "investigate"].includes(other.ai.state)) continue;
      const gap = mission ? Math.hypot(source.x - other.x, source.y - other.y) : Math.abs(source.x - other.x);
      if (gap > radius) continue;
      if (mission) {
        if (!lineOfSight(mission, source.x, source.y, other.x, other.y)) continue;
      } else if (source.ai.platformId !== other.ai.platformId
        || sideStrikeBlocked(source.x + source.w / 2, other.x + other.w / 2)) continue;
      nearest = other;
      radius = gap;
    }
    if (!nearest) return;
    if (mission) {
      nearest.ai.lastKnownX = player.x;
      nearest.ai.lastKnownY = player.y;
      transitionFpsEnemyAi(nearest, "pursue", "ally");
    } else {
      recordEnemyStimulus(nearest, player.x + player.w / 2, "ally");
    }
    nearest.ai.memoryTime = Math.min(1.5, nearest.ai.memoryDuration);
  }

  // Une seule préparation de frappe à lire. La relève peut armer son coup
  // dès l'impact, pendant la récupération du premier combattant.
  function allyWindingUp(enemy, enemies) {
    return !enemy.boss && !game.duel && enemies.some(other => other !== enemy
      && isEnemyAlive(other) && other.attack > 0 && !other.attackHitApplied);
  }

  function sideAllyAhead(enemy, player) {
    if (enemy.boss) return null;
    const from = enemy.x + enemy.w / 2;
    const dx = player.x + player.w / 2 - from;
    if (!dx) return null;
    let first = null;
    let fraction = 1;
    for (const ally of game.side.enemies) {
      if (ally === enemy || !isEnemyAlive(ally)) continue;
      const t = (ally.x + ally.w / 2 - from) / dx;
      if (t <= 0 || t >= fraction) continue;
      const y = (enemy.y + enemy.h / 2) * (1 - t) + (player.y + player.h / 2) * t;
      if (y < ally.y || y > ally.y + ally.h) continue;
      first = ally;
      fraction = t;
    }
    return first;
  }

  function recordEnemyStimulus(enemy, targetX, reason = "perception") {
    const ai = ensureSideEnemyAi(enemy);
    ai.lastKnownX = Number(targetX);
    ai.memoryTime = ai.memoryDuration;
    if (!["attack", "hurt", "dying"].includes(ai.state)) {
      transitionEnemyAi(enemy, "pursue", reason);
    }
  }

  function sideEnemyNavigationBand(enemy) {
    const ai = ensureSideEnemyAi(enemy);
    const rules = currentSideRules();
    const platform = sidePlatformById(currentSideArea(), ai.platformId);
    let minX = rules.minX;
    let maxX = Math.min(rules.maxX - enemy.w, game.side.width - enemy.w - 8);
    if (platform) {
      minX = Math.max(minX, platform.x + 2);
      maxX = Math.min(maxX, platform.x + platform.w - enemy.w - 2);
    }
    const encounter = currentSideMassiveEncounter();
    if (
      encounter?.bounds
      && (
        enemy.encounterId === encounter.id
        || game.side.activeEncounterId === encounter.id
      )
    ) {
      minX = Math.max(minX, encounter.bounds.x + 12);
      maxX = Math.min(maxX, encounter.bounds.x + encounter.bounds.w - enemy.w - 12);
    }
    return { minX, maxX: Math.max(minX, maxX) };
  }

  function canOccupySideEnemy(enemy, candidateX) {
    const band = sideEnemyNavigationBand(enemy);
    if (candidateX < band.minX || candidateX > band.maxX) return false;
    const candidateRight = candidateX + enemy.w;
    const crossesClosedSolidDoor = currentSidePortals()
      .filter((portal) =>
        portal.collision === "solidDoor"
        && sidePortalBlocksMovement(portal))
      .some((portal) => {
        const barrier = sidePortalBarrier(portal);
        return candidateX < barrier.right && candidateRight > barrier.left;
      });
    if (crossesClosedSolidDoor) return false;
    const candidateTop = enemy.y;
    const candidateBottom = enemy.y + enemy.h;
    const crossesOwnedGroundObstacle = currentSidePlatforms().some((platform) =>
      platform.ownerPropId
      && candidateX < platform.x + platform.w
      && candidateRight > platform.x
      && candidateBottom > platform.y - 2
      && candidateTop < platform.y + platform.h + 2);
    if (crossesOwnedGroundObstacle) return false;
    const candidateCenter = candidateX + enemy.w / 2;
    return game.side.enemies.every((other) => {
      if (other === enemy || !isEnemyVisible(other)) return true;
      if (candidateBottom <= other.y || candidateTop >= other.y + other.h) return true;
      const otherCenter = other.x + other.w / 2;
      const spacing = (enemy.w + other.w) / 2 + 5;
      return Math.abs(candidateCenter - otherCenter) >= spacing;
    });
  }

  function moveSideEnemyToward(enemy, targetX, speed, dt) {
    const ai = ensureSideEnemyAi(enemy);
    const center = enemy.x + enemy.w / 2;
    const direction = Math.sign(targetX - center);
    if (!direction) {
      ai.moveVelocity = 0;
      return false;
    }
    enemy.facing = direction;
    const previousX = enemy.x;
    const candidateX = enemy.x + direction * speed * dt;
    if (canOccupySideEnemy(enemy, candidateX)) {
      enemy.x = candidateX;
      ai.moveVelocity = (enemy.x - previousX) / Math.max(dt, 0.001);
      ai.stuckTime = 0;
      return true;
    }
    ai.moveVelocity = 0;
    ai.stuckTime += dt;
    return false;
  }

  function updateSideEnemyPatrol(enemy, profile, dt) {
    const ai = ensureSideEnemyAi(enemy);
    if (ai.waitTime > 0) {
      ai.waitTime = Math.max(0, ai.waitTime - dt);
      ai.moveVelocity = 0;
      return;
    }
    const targetX = ai.patrolDirection > 0 ? ai.patrolMaxX : ai.patrolMinX;
    if (Math.abs(enemy.x - targetX) <= 3) {
      ai.patrolDirection *= -1;
      enemy.facing = ai.patrolDirection;
      ai.waitTime = (SIDE_AI_PROFILES[ai.profile]?.patrolWait || 0.75)
        + (Math.abs(enemy.seed || 0) % 3) * 0.12;
      ai.moveVelocity = 0;
      return;
    }
    moveSideEnemyToward(enemy, targetX + enemy.w / 2, profile.speed * 0.62, dt);
  }

  function prepareSideBossStrike(enemy, profile, dx) {
    const center = enemy.x + enemy.w / 2;
    const direction = enemy.facing;
    let reach = profile.reach + 6;
    // Une porte fermée interrompt aussi le marquage du danger au sol.
    for (const portal of sideBlockedPortals()) {
      const barrier = sidePortalBarrier(portal);
      const gap = direction > 0 ? barrier.left - center : center - barrier.right;
      if (gap > 0) reach = Math.min(reach, gap);
    }
    if (profile.attackKind === "kick") enemy.facing = -direction;
    enemy.signature = profile.label;
    enemy.bossStrike = {
      direction, center, end: center + direction * reach,
      safe: profile.safe || 0,
      travel: profile.charge ? clamp(Math.abs(dx) - (profile.label ? 15 : enemy.w / 2), 0, profile.travel || 18) : 0,
      low: Boolean(profile.low), activeAt: profile.activeAt,
    };
  }

  function sweepArenaProps(enemy, strike, previousCenter) {
    const arena = enemy.massiveProfile?.arena;
    if (!arena || arena.zoneId !== game.side.areaId) return;
    // Balayer le flanc avant entre deux images. Pas de casse pendant l'armé,
    // ni quand la bête s'éloigne d'une palissade déjà dans son dos.
    const start = previousCenter + strike.direction * enemy.w / 2;
    const end = enemy.x + enemy.w / 2 + strike.direction * enemy.w / 2;
    if (start === end) return;
    for (const prop of currentSideArea().props) {
      if (!prop.destructible || Math.min(start, end) > prop.x + prop.width
          || Math.max(start, end) < prop.x) continue;
      if (arena.visibleClosingProps.includes(prop.id)) {
        if ((prop.x + prop.width / 2 - previousCenter) * strike.direction > 0) strike.barrier = true;
      } else if (arena.destructibleProps.includes(prop.id) && !enemy.brokenPropIds?.includes(prop.id)) {
        (enemy.brokenPropIds ||= []).push(prop.id);
        shatterProp(prop.x + prop.width / 2, prop.file === "tas-paille" ? "straw" : "wood");
        persistBossRuntime(enemy);
      }
    }
  }

  function exposeBossWeakPoint(enemy, strike, missed) {
    const phase = activeMassivePhase(enemy);
    if (!phase || !enemy.massiveProfile?.weakPoints) return;
    const crash = missed && strike.barrier && phase.stunCondition === "charge-collides-with-arena-barrier";
    if (!crash && enemy.attackKind !== "kick") return;
    const windowId = crash ? "after-failed-charge" : "during-back-kick-recovery";
    const point = enemy.massiveProfile.weakPoints.find(p => p.activeWindow === windowId && p.phaseIds.includes(phase.id));
    if (!point) return;
    enemy.weakPoint = point;
    enemy.weakPointTimer = crash ? 1.15 : 0.82;
    if (crash) {
      enemy.hurtTimer = enemy.weakPointTimer;
      enemy.attack = 0;
      enemy.attackCooldown = Math.max(enemy.attackCooldown, enemy.weakPointTimer);
      playGuardSound("guard-break", "armor");
      if (!game.settings?.reducedMotion) game.shake = Math.max(game.shake, 6);
    }
  }

  function updateSideEnemies(dt) {
    const player = game.side.player;
    for (const enemy of game.side.enemies) {
      if (enemy.dead) continue;
      const ai = ensureSideEnemyAi(enemy);
      ai.stateTime += dt;
      ai.moveVelocity = 0;
      enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
      enemy.postureDelay = Math.max(0, (enemy.postureDelay || 0) - dt);
      enemy.postureBrokenTimer = Math.max(0, (enemy.postureBrokenTimer || 0) - dt);
      if (enemy.postureDelay <= 0 && enemy.posture > 0) {
        enemy.posture = Math.max(0, enemy.posture - (enemy.boss ? 12 : 24) * dt);
      }
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      updateMassiveEnemyPhase(enemy, game.side.particles, "side");
      enemy.knockbackVx = approach(enemy.knockbackVx, 0, 420 * dt);
      if (enemy.weakPointTimer > 0) enemy.weakPointTimer = Math.max(0, enemy.weakPointTimer - dt);
      if (Math.abs(enemy.knockbackVx) > 0.1) {
        const band = sideEnemyNavigationBand(enemy);
        const candidateX = clamp(
          enemy.x + enemy.knockbackVx * dt,
          band.minX,
          band.maxX,
        );
        if (canOccupySideEnemy(enemy, candidateX)) enemy.x = candidateX;
      }

      if (enemy.dying) {
        transitionEnemyAi(enemy, "dying", "fatal-hit");
        enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
        if (enemy.deathTimer <= 0) {
          enemy.dead = true;
          transitionEnemyAi(enemy, "dead", "death-animation-complete");
        }
        continue;
      }
      if (enemy.hurtTimer > 0) {
        transitionEnemyAi(enemy, "hurt", "impact");
        if (!enemy.boss || enemy.postureBrokenTimer > 0) enemy.attack = 0;
        continue;
      }
      if (ai.state === "hurt") {
        transitionEnemyAi(
          enemy,
          Number.isFinite(ai.lastKnownX) ? "pursue" : "returnHome",
          "recovered",
        );
      }

      // Garder le flanc exposé à la fin de la ruade, même si une parade
      // a raccourci l'animation. Sinon le demi-tour annule le bonus affiché.
      if (enemy.weakPointTimer > 0 && enemy.weakPoint.attachTo === "rearLegs" && enemy.attack <= 0) continue;

      const profile = applyAuthoredCombatStats(enemy, sideEnemyCombatProfile(enemy));
      const playerCenter = player.x + player.w / 2;
      const enemyCenter = enemy.x + enemy.w / 2;
      const dx = playerCenter - enemyCenter;
      const feetGap = Math.abs((player.y + player.h) - (enemy.y + enemy.h));
      const playerCanBeEngaged = game.engagementGrace <= 0;
      ai.targetVisible = playerCanBeEngaged && sideEnemyCanSeePlayer(enemy, player, ai);
      ai.targetAudible = playerCanBeEngaged && sideEnemyCanHearPlayer(enemy, player, ai);
      if (ai.targetVisible) alertNearbyAlly(enemy);
      if (ai.targetVisible || ai.targetAudible) {
        recordEnemyStimulus(
          enemy,
          playerCenter,
          ai.targetVisible ? "sight" : "hearing",
        );
      } else if (ai.memoryTime > 0) {
        ai.memoryTime = Math.max(0, ai.memoryTime - dt);
      }

      if (enemy.attack > 0) {
        transitionEnemyAi(enemy, "attack", "attack-active");
        enemy.attack = Math.max(0, enemy.attack - dt);
        const progress = 1 - enemy.attack / enemy.attackDuration;
        const strike = enemy.boss && enemy.bossStrike;
        if (strike?.travel && !enemy.attackHitApplied) {
          // La course ne commence qu'après l'armé. Ni demi-tour si Akio
          // passe derrière, ni déplacement supplémentaire au-delà de la cible.
          const t = clamp((progress / strike.activeAt - 0.48) / 0.52, 0, 1);
          const destination = strike.center + strike.direction * strike.travel * t * t;
          const distance = (destination - enemyCenter) * strike.direction;
          if (t > 0 && distance > 0 && dt > 0 && moveSideEnemyToward(enemy, destination, distance / dt, dt)) {
            sweepArenaProps(enemy, strike, enemyCenter);
          }
        } else if (!strike && profile.charge && progress < profile.activeAt) {
          moveSideEnemyToward(enemy, playerCenter, profile.speed * 2.25, dt);
        }
        if (!enemy.attackHitApplied && progress >= profile.activeAt) {
          enemy.attackHitApplied = true;
          if (strike) enemy.strikeIndex = (enemy.strikeIndex || 0) + 1;
          const center = enemy.x + enemy.w / 2;
          const inReach = strike
            ? (playerCenter - center) * strike.direction >= (strike.safe || 0)
              && (playerCenter - strike.end) * strike.direction <= 0
            : (Math.sign(dx) === enemy.facing || Math.abs(dx) < Math.max(10, enemy.w * 0.7))
              && Math.abs(dx) <= profile.reach + 6;
          const connects = inReach && feetGap < (strike?.low ? 24 : 55)
            && !sideStrikeBlocked(center, playerCenter) && !sideAllyAhead(enemy, player);
          if (strike) {
            const missed = !connects || game.invulnerable > 0;
            exposeBossWeakPoint(enemy, strike, missed);
            if (missed && enemy.signature) enemy.attackCooldown = Math.max(enemy.attackCooldown, enemy.attack + 1);
          }
          if (connects) {
            const damaged = damagePlayer(profile.damage, {
              attacker: enemy,
              material: profile.family === "spirit" ? "spirit" : enemy.impactMaterial,
              mode: "side",
              direction: Math.sign(dx) || enemy.facing,
              impactAge: (progress - profile.activeAt) * enemy.attackDuration,
              postureDamage: profile.postureDamage,
              attackKind: profile.attackKind,
            });
            if (damaged) playAudio("playZombie");
          }
        }
        if (enemy.attack <= 0) {
          transitionEnemyAi(enemy, "pursue", "attack-recovery");
        }
        continue;
      }

      if (
        ai.state === "pursue"
        && !ai.targetVisible
        && !ai.targetAudible
        && ai.memoryTime <= 0
      ) {
        transitionEnemyAi(enemy, "investigate", "lost-target");
        ai.waitTime = 1.15;
      }

      if (ai.state === "pursue") {
        const targetX = ai.targetVisible || ai.targetAudible
          ? playerCenter
          : ai.lastKnownX;
        const beyondLeash = !isMassiveEnemy(enemy)
          && Math.abs(enemy.x - ai.homeX) > ai.leash
          && !ai.targetVisible;
        if (beyondLeash || !Number.isFinite(targetX)) {
          transitionEnemyAi(enemy, "returnHome", "leash");
        } else {
          enemy.facing = Math.sign(targetX - enemyCenter) || enemy.facing;
          const distance = Math.abs(dx);
          const front = ai.targetVisible && sideAllyAhead(enemy, player);
          if (front) {
            // Conserver un pas entre deux gardes, et du recul pour les archers.
            const spacing = (front.w + enemy.w) / 2 + (profile.ranged ? profile.minRange : 16);
            const position = front.x + front.w / 2 - enemy.facing * spacing;
            if (Math.abs(position - enemyCenter) > 3) moveSideEnemyToward(enemy, position, profile.speed, dt);
            enemy.facing = Math.sign(dx) || enemy.facing;
            continue;
          }
          if (profile.ranged && distance < profile.minRange && feetGap < 55 && ai.targetVisible) {
            const facing = enemy.facing;
            const moved = moveSideEnemyToward(enemy, enemyCenter - facing * 84, profile.speed * 1.18, dt);
            enemy.facing = facing;
            if (moved) continue;
          }
          if (distance <= profile.reach && feetGap < 55 && ai.targetVisible) {
            if (enemy.attackCooldown <= 0 && game.transition <= 0.05 && !allyWindingUp(enemy, game.side.enemies)) {
              enemy.attackDuration = profile.attackDuration;
              enemy.attack = profile.attackDuration;
              enemy.attackKind = profile.attackKind;
              enemy.attackHitApplied = false;
              enemy.attackCooldown = profile.attackDuration + profile.recovery;
              if (enemy.boss) prepareSideBossStrike(enemy, profile, dx);
              transitionEnemyAi(enemy, "attack", "in-range");
            }
          } else {
            moveSideEnemyToward(enemy, targetX, profile.speed, dt);
          }
        }
      } else if (ai.state === "investigate") {
        if (Number.isFinite(ai.lastKnownX) && Math.abs(enemyCenter - ai.lastKnownX) > 7) {
          moveSideEnemyToward(enemy, ai.lastKnownX, profile.speed * 0.74, dt);
        } else {
          ai.waitTime = Math.max(0, ai.waitTime - dt);
          if (ai.waitTime <= 0) {
            transitionEnemyAi(enemy, "returnHome", "investigation-complete");
          }
        }
      } else if (ai.state === "returnHome") {
        const homeCenter = ai.homeX + enemy.w / 2;
        if (Math.abs(enemy.x - ai.homeX) <= 3) {
          enemy.x = ai.homeX;
          enemy.facing = ai.homeFacing;
          ai.lastKnownX = null;
          transitionEnemyAi(enemy, "patrol", "home");
        } else {
          moveSideEnemyToward(enemy, homeCenter, profile.speed * 0.7, dt);
        }
      } else if (ai.state === "idle") {
        if (!isMassiveEnemy(enemy) && ai.stateTime > 0.65) {
          transitionEnemyAi(enemy, "patrol", "idle-complete");
        }
      } else {
        updateSideEnemyPatrol(enemy, profile, dt);
      }

      if (ai.stuckTime > 0.72 && ai.state === "patrol") {
        ai.patrolDirection *= -1;
        ai.stuckTime = 0;
        ai.waitTime = 0.4;
      }
      ai.lastX = enemy.x;
    }
    if (game.status === "playing" && game.mode === "side") {
      const activeBoss = game.side.enemies.some((enemy) =>
        isEnemyAlive(enemy) && (enemy.boss || isMassiveEnemy(enemy))
        && ["pursue", "attack", "hurt"].includes(enemy.ai?.state));
      const alerted = game.side.enemies.some((enemy) =>
        isEnemyAlive(enemy)
        && ["pursue", "attack", "hurt"].includes(enemy.ai?.state));
      if (activeBoss) setMusicState("boss", 0.94);
      else if (alerted) setMusicState("combat", 0.7);
      else {
        const music = sideMusicState();
        setMusicState(music.state, music.intensity);
      }
    }
  }

  function sealedSupply() {
    const supply = currentSideArea()?.supply;
    return supply && !game.openedSupplyIds.has(supply.id) ? supply : null;
  }

  function canStrikeSideProp(player, x, reach) {
    const center = player.x + player.w / 2;
    const dx = x - center;
    return Math.abs(dx) < reach + 4 && (Math.sign(dx) === player.facing || Math.abs(dx) < 12)
      && Math.abs(player.y + player.h - SIDE_GROUND_Y) < 30 && !sideStrikeBlocked(center, x);
  }

  // Les objets de décor n'absorbent aucun coup destiné à un adversaire.
  // Seuls le feu, la vapeur, les spores et les arcs interrompent une attaque.
  const SCENERY_MATERIAL = {
    "wicker-baskets": "wood", "tonneau-provisions": "wood", "sake-casks": "wood",
    "bound-rice-sheaf": "straw", "straw-bales": "straw", "tas-paille": "straw",
    "bambous-coupes": "wood", "tea-bench": "wood", "brasero-fer": "fire", "courier-bot": "arc",
    "battery-bank": "arc", "damaged-power-relay": "arc", "emergency-generator": "arc",
    "coolant-pipe": "mist", "rainwater-pump": "mist",
    "infected-root-cluster": "spores", "racines-contaminees": "spores",
    "mushroom-stump": "spores", "traffic-cones": "cones",
    "stacked-logs": "wood", "votive-lanterns": "fire", "racines-donjon": "spores",
    "recycling-bins": "metal", "vending-machine": "arc", "neon-kiosk": "arc",
    "ratelier-vide": "wood", "bassin-purification": "mist", "holo-planter": "arc",
    "campfire-ring": "fire",
  };
  const SCENERY_BURSTS = {
    fire:   { color: "#ff9135", core: "#fff2a1", stun: 0.8,  cue: "brazier" },
    arc:    { color: "#41cdff", core: "#efffff", stun: 1.15, cue: "arc" },
    spores: { color: "#cda4ff", core: "#fae5ff", stun: 0.9,  cue: "spores" },
    mist:   { color: "#8fc7e5", core: "#f5ffff", stun: 1,    cue: "steam" },
  };

  function isReactiveDetail(prop, area) {
    if (prop.layer !== "world" || prop.id === area?.supply?.propId || !SCENERY_MATERIAL[prop.file]
        || prop.objectiveTargetId || prop.destructible) return false;
    if (prop.compositionRole === "roadside-detail") return true;
    return (prop.file === "campfire-ring" || prop.file === "brasero-fer")
      && prop.colliderProfile?.type === "visualOnly" && !area.platforms.some(p => p.ownerPropId === prop.id);
  }

  // Un seul relais par choc. Les trois sauts au maximum restent lisibles,
  // même dans une réserve de paille ou entre plusieurs générateurs.
  const SCENERY_SPREAD = {
    fire:   { to: ["wood", "straw", "fire", "spores"], side: 200, fps: 3.6, duration: 0.48 },
    spores: { to: ["wood", "straw", "spores"], side: 175, fps: 4.4, duration: 0.62 },
    arc:    { to: ["arc", "mist"], side: 250, fps: 4.2, duration: 0.24 },
    mist:   { to: ["arc", "mist", "wood"], side: 0, fps: 4.5, duration: 0.45 },
    impact: { side: 176, fps: 4, duration: 0.42 },
  };

  function sceneryX(prop, mission) {
    return mission ? prop.x : prop.x + prop.width / 2;
  }

  function sceneryPathClear(mission, from, to) {
    return mission ? lineOfSight(mission, from.x, from.y, to.x, to.y)
      : !sideStrikeBlocked(sceneryX(from), sceneryX(to));
  }

  function nextSceneryFlight(from, mission, kind, previous) {
    const rule = SCENERY_SPREAD[kind];
    const remaining = previous ? previous.remaining - 1 : 3;
    if (!rule || !remaining || game.duel || (mission && fpsInterior?.mission !== mission)) return;
    const area = mission ? null : currentSideArea();
    const props = mission ? fpsInterior.props : area?.props;
    if (!props?.length) return;
    const shortcuts = area && game.campaignCompatibilityMode ? legacyDoorFootprints() : null;
    const rolling = !mission && kind === "impact"
      && ["recycling-bins", "tonneau-provisions", "sake-casks"].includes(from.file);
    const range = mission ? rule.fps : rolling ? 245 : rule.side;
    const x = sceneryX(from, mission);
    const axis = previous?.heading ?? (mission ? mission.player.angle : game.side.player.facing < 0 ? Math.PI : 0);
    let best = Infinity, target;
    for (const prop of props) {
      const material = SCENERY_MATERIAL[prop.file];
      if (!material || prop.id === from.id || game.brokenScenery.has(prop.id)
          || (rule.to && !rule.to.includes(material))
          || (area && (!isReactiveDetail(prop, area) || !worldPropIsVisible(prop, shortcuts)))) continue;
      const dx = sceneryX(prop, mission) - x, dy = mission ? prop.y - from.y : 0;
      const d = Math.hypot(dx, dy);
      if (!d || d > range || d >= best) continue;
      // Les éclats lourds poursuivent le mouvement du coup. Les autres
      // effets suivent le matériau compatible le plus proche.
      if (kind === "impact" && dx * Math.cos(axis) + dy * Math.sin(axis) < d * Math.SQRT1_2) continue;
      if (!sceneryPathClear(mission, from, prop)
          || game.sceneryFlights.some(f => f.to.id === prop.id)) continue;
      target = prop;
      best = d;
    }
    if (!target) return;
    const heading = Math.atan2(mission ? target.y - from.y : 0, sceneryX(target, mission) - x);
    return { from, to: target, mission, kind, remaining, heading, rolling,
      age: 0, duration: (rolling ? 0.64 : rule.duration) * (0.55 + 0.45 * best / range) };
  }

  function rollingPosition(flight) {
    const t = Math.min(1, flight.age / flight.duration);
    const x = sceneryX(flight.from);
    return x + (sceneryX(flight.to) - x) * t * (1.3 - 0.3 * t);
  }

  function staggerByScenery(e, stun) {
    e.attack = 0;
    e.hurtTimer = Math.max(e.hurtTimer || 0, stun);
    e.attackCooldown = Math.max(e.attackCooldown || 0, stun + 0.25);
    e.flash = 0.16;
  }

  function updateSceneryFlights(dt) {
    for (let i = game.sceneryFlights.length - 1; i >= 0; i--) {
      const flight = game.sceneryFlights[i];
      const { from, to, mission } = flight;
      const start = flight.rolling ? rollingPosition(flight) : 0;
      flight.age += dt;
      const valid = !game.duel && !game.brokenScenery.has(to.id)
        && (mission ? game.mode === "fps" && fpsInterior?.mission === mission && currentMission() === mission
          : game.mode === "side" && currentSideArea()?.props.includes(to))
        && sceneryPathClear(mission, from, to);
      if (valid && flight.rolling) {
        const x = rollingPosition(flight);
        const left = Math.min(start, x) - 10, right = Math.max(start, x) + 10;
        const struck = flight.struck ||= new Set();
        for (const e of game.side.enemies) {
          if (!isEnemyAlive(e) || e.boss || isMassiveEnemy(e) || struck.has(e)
              || e.y + e.h < SIDE_GROUND_Y - 20 || e.x > right || e.x + e.w < left
              || sideStrikeBlocked(x, e.x + e.w / 2)) continue;
          struck.add(e);
          staggerByScenery(e, 0.42);
          e.knockbackVx = Math.sign(sceneryX(to) - sceneryX(from)) * 118;
        }
      }
      if (valid && flight.age < flight.duration) continue;
      game.sceneryFlights.splice(i, 1);
      if (!valid) continue;
      breakScenery(to, mission, false, flight);
    }
  }

  function sceneryImpulse(prop, mission, stun, strength) {
    const x = sceneryX(prop, mission);
    const radius = mission ? 2.25 : 112;
    for (const e of (mission || game.side).enemies) {
      if (!isEnemyAlive(e) || e.boss || isMassiveEnemy(e)) continue;
      const ex = mission ? e.x : e.x + e.w / 2;
      const dx = ex - x, dy = mission ? e.y - prop.y : e.y + e.h - SIDE_GROUND_Y;
      const distance = Math.hypot(dx, dy);
      if (distance > radius || (mission ? !lineOfSight(mission, x, prop.y, ex, e.y) : sideStrikeBlocked(x, ex))) continue;
      staggerByScenery(e, stun);
      // Réutiliser la résolution des collisions du combat pour respecter
      // les murs, les autres combattants et les limites de chaque patrouille.
      const force = strength * (1 - distance / radius);
      if (mission && distance > 0) {
        e.knockbackX = dx / distance * force * 1.65;
        e.knockbackY = dy / distance * force * 1.65;
      } else if (!mission) e.knockbackVx = Math.sign(dx) * force * 144;
    }
  }

  function breakScenery(prop, mission = null, heavy = false, previous = null) {
    if (!mission && !isReactiveDetail(prop, currentSideArea())) return;
    const material = SCENERY_MATERIAL[prop.file];
    if (!material || game.duel || game.brokenScenery.has(prop.id)) return;
    const kind = SCENERY_BURSTS[material] ? material : previous?.kind || (heavy ? "impact" : null);
    const burst = SCENERY_BURSTS[kind];
    game.brokenScenery.set(prop.id, game.settings?.reducedMotion ? -1 : { time: game.elapsed, kind });
    // Un jet qui atteint l'alimentation produit toujours un arc, mais
    // le liquide empêche les débris chauds de s'enflammer.
    const overheats = kind === "arc" && previous?.kind !== "mist"
      && ["battery-bank", "damaged-power-relay", "emergency-generator"].includes(prop.file);
    if (kind === "fire" || overheats) {
      const wet = !mission && ["rain", "storm"].includes(currentSideArea()?.scenery?.weather);
      game.sceneryFires.set(prop.id, { end: game.elapsed + (wet ? 4 : 8) });
    } else if (mission && kind === "mist") {
      for (const other of fpsInterior.props) {
        if (game.sceneryFires.has(other.id) && Math.hypot(prop.x - other.x, prop.y - other.y) <= 3.2
            && sceneryPathClear(mission, prop, other)) game.sceneryFires.delete(other.id);
      }
    }
    if (burst) {
      playAudio("playObjectiveCue", burst.cue);
      sceneryImpulse(prop, mission, burst.stun, kind === "spores" ? 0.3 : kind === "mist" ? 1.2 : 0.85);
    } else {
      if (material === "cones" || material === "metal") {
        playAudio("playObjectiveCue", material === "cones" ? "cones" : "supply-metal");
      } else if (mission) playAudio("playObjectiveCue", "supply-wood");
      else shatterProp(sceneryX(prop), material);
      if (previous) sceneryImpulse(prop, mission, 0.45, 0.9);
    }
    const next = nextSceneryFlight(prop, mission, kind, previous);
    if (next) {
      game.sceneryFlights.push(next);
      const pan = mission ? Math.sin(next.heading - mission.player.angle) : Math.cos(next.heading);
      playAudio("playObjectiveCue", "link-" + kind, { pan: pan * 0.65 });
    }
    if (mission && (kind === "fire" || kind === "mist" || FPS_PROP_LIGHTS[prop.file])) {
      fpsInterior.light = bakeFpsLight(fpsInterior);
    }
    persistRunProgress();
  }

  function updateSceneryFires() {
    let relight = false;
    for (const [id, fire] of game.sceneryFires) {
      if (fire.end > game.elapsed) continue;
      game.sceneryFires.delete(id);
      if (fpsInterior?.props.some(p => p.id === id)) relight = true;
    }
    if (relight) fpsInterior.light = bakeFpsLight(fpsInterior);
    if (!game.sceneryFires.size || game.duel || game.transition > 0) return;
    const mission = game.mode === "fps" ? currentMission() : null;
    if (mission && mission !== fpsInterior?.mission) return;
    const area = mission ? null : currentSideArea();
    const field = mission || game.side;
    const player = field.player;
    let volume = 0;
    for (const prop of (mission ? fpsInterior.props : area?.props || [])) {
      const fire = game.sceneryFires.get(prop.id);
      if (!fire || (area && !isReactiveDetail(prop, area))) continue;
      const x = sceneryX(prop, mission);
      const px = mission ? player.x : player.x + player.w / 2;
      const distance = Math.hypot(px - x, mission ? player.y - prop.y : 0);
      const strength = (1 - distance / (mission ? 4 : 280)) * Math.min(1, fire.end - game.elapsed);
      if (strength > volume && (mission ? lineOfSight(mission, x, prop.y, px, player.y) : !sideStrikeBlocked(x, px))) {
        volume = strength;
      }
      // Une seule interruption par garde et par foyer, sans cumul avec la détonation.
      const radius = mission ? 0.78 : prop.width * 0.5 + 9;
      for (const e of field.enemies) {
        if (!isEnemyAlive(e) || e.boss || isMassiveEnemy(e) || fire.struck?.has(e)) continue;
        const ex = mission ? e.x : e.x + e.w / 2;
        if (mission ? Math.hypot(ex - x, e.y - prop.y) > radius || !lineOfSight(mission, x, prop.y, ex, e.y)
            : Math.abs(ex - x) > radius || Math.abs(e.y + e.h - SIDE_GROUND_Y) > 16 || sideStrikeBlocked(x, ex)) continue;
        (fire.struck ||= new WeakSet()).add(e);
        if (e.hurtTimer > 0) continue;
        staggerByScenery(e, 0.55);
        if (mission) {
          e.knockbackX = Math.sign(ex - x) * 0.85;
          e.knockbackY = Math.sign(e.y - prop.y) * 0.85;
        } else e.knockbackVx = Math.sign(ex - x) * 96;
      }
    }
    if (volume > 0) playAtmosphereSound("fire", volume * 0.72);
  }

  function sideSceneryTarget(reach, projectile = null) {
    const area = currentSideArea();
    if (!area) return;
    const p = game.side.player;
    const shortcuts = game.campaignCompatibilityMode ? legacyDoorFootprints() : null;
    let best = projectile ? projectile.firstHit : Infinity;
    let target;
    for (const prop of area.props) {
      if (!isReactiveDetail(prop, area) || game.brokenScenery.has(prop.id)
          || !worldPropIsVisible(prop, shortcuts)) continue;
      const x = prop.x + prop.width / 2;
      if (projectile) {
        const { start, startY, travel, rise } = projectile;
        const t = sideHitTime(start, startY, travel, rise, prop.x + 2, prop.x + prop.width - 2,
          SIDE_GROUND_Y - 32, SIDE_GROUND_Y);
        if (t >= best || sideStrikeBlocked(start, x)) continue;
        best = t;
      } else {
        const distance = Math.abs(x - p.x - p.w / 2);
        if (distance >= best || !canStrikeSideProp(p, x, reach + prop.width * 0.24)) continue;
        best = distance;
      }
      target = prop;
    }
    return target;
  }

  function breakFpsScenery(mission, reach, victim, heavy = false) {
    if (game.duel) return;
    const p = mission.player;
    const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
    let best = victim ? (victim.x - p.x) * cos + (victim.y - p.y) * sin : Infinity;
    let target;
    for (const prop of fpsInterior?.mission === mission ? fpsInterior.props : []) {
      if (!SCENERY_MATERIAL[prop.file] || game.brokenScenery.has(prop.id)) continue;
      const dx = prop.x - p.x, dy = prop.y - p.y;
      const depth = dx * cos + dy * sin;
      if (depth <= 0.6 || depth >= 9 || depth > reach || depth >= best) continue;
      // Même largeur à l'écran que drawFpsSceneObjects, hors marge transparente.
      const offset = Math.abs(dy * cos - dx * sin);
      if (offset > prop.width * H * Math.tan(FOV / 2) / W || !lineOfSight(mission, p.x, p.y, prop.x, prop.y)) continue;
      best = depth;
      target = prop;
    }
    if (target) breakScenery(target, mission, heavy);
    else if (heavy && !victim && aimedAtBreach(mission, reach)) {
      const breach = mission.breach;
      if (!openFpsCell(mission, breach)) return;
      game.brokenScenery.set(breach.id, -1);
      persistRunProgress();
      playAudio("playObjectiveCue", "breach");
      announce("PASSAGE OUVERT · CLOISON BRISÉE");
      if (!game.settings?.reducedMotion) {
        game.shake = Math.max(game.shake, 4);
        for (let i = 0; i < 24; i++) {
          const life = 0.34 + (i % 5) * 0.053;
          mission.particles.push({ kind: "splinter", screen: true, x: W / 2, y: H / 2,
            vx: (i % 2 ? -1 : 1) * (48 + i * 14), vy: (i * 43 % 290) - 205,
            spin: 3 + i, gravity: 720, color: i % 3 ? "#bd9276" : "#ffdd82", size: i % 9 + 3, life, max: life });
        }
      }
    }
  }

  function restoreSupplyDrop(supply) {
    if (!supply || !game.openedSupplyIds.has(supply.id) || game.takenPickupIds.has(supply.id)
        || game.side.pickups.some(item => item.sourceId === supply.id)) return;
    game.side.pickups.push({
      sourceId: supply.id, x: supply.x, y: SIDE_GROUND_Y - 19, kind: supply.kind,
      amount: supply.amount, supply: true, taken: false,
    });
  }

  function openSupply(supply) {
    game.openedSupplyIds.add(supply.id);
    restoreSupplyDrop(supply);
    shatterProp(supply.x, supply.material, supply.id);
    persistRunProgress();
  }

  function shatterProp(x, material, supplyId = null) {
    const sealed = Boolean(supplyId);
    playAudio("playObjectiveCue", "supply-" + (material === "straw" ? "wood" : material));
    if (!game.settings?.reducedMotion) {
      const palette = material === "wood" ? ["#f3c07d", "#975832", "#603822"]
        : material === "straw" ? ["#d9b560", "#f7e394", "#977238"]
        : material === "tech" ? ["#78fff8", "#fbbe49", "#7284a1"]
        : ["#e6f4ff", "#83a8bd", "#ffa352"];
      const count = sealed ? 13 : 24;
      for (let i = 0; i < count; i++) {
        const life = (sealed ? 0.25 : 0.45) + Math.random() * 0.38;
        game.side.particles.push({
          kind: "splinter", supplyId, x: sealed ? x : x + (Math.random() - 0.5) * 50,
          y: SIDE_GROUND_Y - (sealed ? 16 : 28), life, max: life,
          vx: (Math.random() - 0.5) * (sealed ? 156 : 300), vy: -42 - Math.random() * (sealed ? 95 : 175),
          color: sealed && i < 3 ? "#eb4935" : palette[i % 3], size: (sealed ? 2 : 5) + i % 4,
          gravity: 480, spin: (i % 2 ? 1 : -1) * (9 + i),
        });
      }
    }
  }

  // Première intersection du segment et du rectangle, de 0 à 1.
  function sideHitTime(x, y, dx, dy, left, right, top, bottom) {
    if (!dx && (x < left || x > right)) return Infinity;
    if (!dy && (y < top || y > bottom)) return Infinity;
    const tx1 = dx ? (left - x) / dx : 0;
    const tx2 = dx ? (right - x) / dx : 1;
    const ty1 = dy ? (top - y) / dy : 0;
    const ty2 = dy ? (bottom - y) / dy : 1;
    const entry = Math.max(0, Math.min(tx1, tx2), Math.min(ty1, ty2));
    return entry <= Math.min(1, Math.max(tx1, tx2), Math.max(ty1, ty2)) ? entry : Infinity;
  }

  function updateSideProjectiles(dt) {
    const side = game.side;
    for (const projectile of side.projectiles) {
      const start = projectile.fromX ?? projectile.x;
      const startY = projectile.y;
      const step = Math.min(dt, projectile.life);
      projectile.x += projectile.vx * step;
      projectile.y = approach(startY, projectile.targetY, 90 * step);
      projectile.fromX = projectile.x;
      projectile.life -= dt;
      // Balayer tout le trajet, y compris le segment main-canon au départ.
      // Une image lente ne doit ni sauter la cible ni favoriser l'ordre du tableau.
      const travel = projectile.x - start;
      const rise = projectile.y - startY;
      let victim = null;
      let firstHit = Infinity;
      for (const enemy of side.enemies) {
        if (!isEnemyAlive(enemy)) continue;
        const t = sideHitTime(start, startY, travel, rise, enemy.x - 13,
          enemy.x + enemy.w + 13, enemy.y - 16, enemy.y + enemy.h + 10);
        if (t >= firstHit) continue;
        if (sideStrikeBlocked(start, enemy.x + enemy.w / 2)) continue;
        victim = enemy;
        firstHit = t;
      }
      // Le sceau se déchire sans absorber un tir destiné à l'ennemi.
      const supply = sealedSupply();
      if (supply && sideHitTime(start, startY, travel, rise, supply.x - 12, supply.x + 12,
        SIDE_GROUND_Y - 34, SIDE_GROUND_Y) < firstHit && !sideStrikeBlocked(start, supply.x)) {
        openSupply(supply);
      }
      const prop = sideSceneryTarget(0, { start, startY, travel, rise, firstHit });
      if (prop) breakScenery(prop);
      if (victim) {
        hitEnemy(victim, projectile.damage, {
          mode: "side",
          ranged: true,
          weaponId: projectile.weaponId,
          direction: Math.sign(projectile.vx),
          postureDamage: projectile.postureDamage,
        });
      }
      projectile.dead = Boolean(victim) || sideStrikeBlocked(start, projectile.x);
    }
    side.projectiles = side.projectiles.filter((p) => p.life > 0 && !p.dead);
  }

  function updateDetachedEquipmentHazards(dt) {
    const player = game.side.player;
    const playerCenter = player.x + player.w / 2;
    for (const enemy of game.side.enemies) {
      const hazard = enemy.detachedEquipment;
      if (!hazard?.active) continue;
      hazard.cooldown = Math.max(0, Number(hazard.cooldown) - dt);
      const halfWidth = Math.max(30, Number(hazard.width) * 0.38);
      const grounded = Math.abs(player.y + player.h - hazard.bottomY) <= 16;
      if (
        grounded
        && hazard.cooldown <= 0
        && Math.abs(playerCenter - hazard.x) <= halfWidth
      ) {
        const damaged = damagePlayer(hazard.damage || 14, {
          mode: "side",
          postureDamage: 22,
          knockback: playerCenter < hazard.x ? -62 : 62,
          source: "detached-equipment",
        });
        if (damaged) {
          hazard.cooldown = 0.9;
          announce("LE JOUG BRISÉ LACÈRE LE SOL");
        }
      }
    }
  }

  function updateSidePickups() {
    const p = game.side.player;
    for (const item of game.side.pickups) {
      if (!item.taken && Math.abs(item.x - (p.x + p.w / 2)) < 20 && Math.abs(item.y - p.y) < 36) {
        if (item.supply && sideStrikeBlocked(p.x + p.w / 2, item.x)) continue;
        if (item.kind === "health" && game.health >= 100) continue;
        if (item.kind === "ammo" && game.ammo >= rangedAmmoCapacity(currentRangedWeapon())) continue;
        item.taken = true;
        game.takenPickupIds.add(item.sourceId);
        let pickupMessage;
        if (!game.weaponSwap) performInteraction(item.kind, item.x, item.y);
        if (item.kind === "fragment") {
          pickupMessage = `FRAGMENT · ${item.title.toUpperCase()} — JOURNAL DU REFUGE`;
        } else if (item.kind === "ammo") {
          const added = changeAmmo(item.amount || 4);
          persistAmmoMap();
          pickupMessage = `PROJECTILES +${added}`;
        } else if (["tamahagane", "yomiAsh"].includes(item.kind)) {
          const profile = window.KageSave?.load?.();
          if (profile?.currencies) {
            profile.currencies[item.kind] = Math.max(
              0,
              Number(profile.currencies[item.kind] || 0) + (item.amount || 1),
            );
            window.KageSave.save(profile);
          }
          pickupMessage = item.kind === "tamahagane"
            ? "TAMAHAGANE RÉCUPÉRÉ"
            : "CENDRE DE YOMI RÉCUPÉRÉE";
        } else {
          const before = game.health;
          game.health = Math.min(100, game.health + (item.amount || 28));
          pickupMessage = `DÉCOCTION DE YOMOGI +${Math.ceil(game.health) - Math.ceil(before)}`;
        }
        game.score += 100;
        if (item.kind === "fragment") signalAt("fragment", item.x, item.y + 8);
        playAudio("playPickup");
        announce(pickupMessage);
        persistRunProgress();
      }
    }
  }

  function lanternCount(mission) {
    return mission.lanterns.filter(item => game.takenPickupIds.has(item.id)).length;
  }

  function collectLanterns(mission) {
    const p = mission.player;
    for (const item of mission.lanterns) {
      if (game.takenPickupIds.has(item.id) || Math.hypot(p.x - item.x, p.y - item.y) >= 0.62
          || !lineOfSight(mission, p.x, p.y, item.x, item.y)) continue;
      game.takenPickupIds.add(item.id);
      // Conserver le dernier point de reprise en 2D, même en cas de défaite.
      const profile = window.KageSave?.load?.();
      if (profile) {
        profile.progress.takenPickupIds = [...game.takenPickupIds];
        window.KageSave.save(profile);
      }
      performInteraction("lantern");
      playAudio("playObjectiveCue", "lantern");
      announce(lanternCount(mission) === mission.lanterns.length
        ? "DEUX LANTERNES · REJOIGNEZ L’AUTEL" : "PREMIÈRE LANTERNE RECUEILLIE");
    }
  }

  function aimedAtBreach(mission, reach) {
    const gate = mission.breach;
    if (!gate || game.duel || mission.map[gate.y]?.[gate.x] !== "1") return false;
    const p = mission.player;
    if (Math.hypot(p.x - gate.x - 0.5, p.y - gate.y - 0.5) > reach + 0.71) return false;
    const hit = castRay(mission, p.angle);
    return hit.mapX === gate.x && hit.mapY === gate.y && hit.rawDistance <= reach;
  }

  function openFpsShortcut(mission) {
    return openFpsCell(mission, mission.detour.shortcut);
  }

  function openFpsCell(mission, gate) {
    if (!gate || mission.map[gate.y][gate.x] !== "1") return false;
    // MAPS est partagé entre les parties. Ne modifier que le plan de cette mission.
    const { x, y } = gate;
    const row = mission.map[y];
    mission.map = mission.map.slice();
    mission.map[y] = row.slice(0, x) + "0" + row.slice(x + 1);
    if (fpsInterior?.mission === mission) fpsInterior = null;
    return true;
  }

  function collectFpsCache(mission) {
    const item = mission.detour;
    if (!item || game.takenPickupIds.has(item.id)) return;
    const p = mission.player;
    if (Math.hypot(p.x - item.x, p.y - item.y) >= 0.62
        || !lineOfSight(mission, p.x, p.y, item.x, item.y)) return;
    game.takenPickupIds.add(item.id);
    const opened = openFpsShortcut(mission);
    const profile = window.KageSave?.load?.();
    if (profile?.progress?.takenPickupIds?.includes(item.id)) return;
    game.score += 250;
    game.health = Math.min(100, game.health + 12);
    if (profile) {
      // Même écriture pour le butin et sa marque. Garder le dernier point
      // de reprise 2D, même si le joueur meurt avant de rejoindre l'autel.
      profile.currencies.yomiAsh += 1;
      Object.assign(profile.progress, {
        takenPickupIds: [...game.takenPickupIds], health: game.health, score: game.score,
        elapsed: game.elapsed, timeByAct: game.timeByAct,
      });
      window.KageSave.save(profile);
    }
    performInteraction("cache");
    if (opened) playAudio("playObjectiveCue", "shortcut", { surface: fpsFootstepSurface() });
    else playAudio("playPickup");
    announce(`${item.label.toUpperCase()} · +1 CENDRE DU YOMI${opened ? " · RACCOURCI OUVERT" : ""}`);
  }

  function fpsForwardInput() {
    return (key("w") || key("ArrowUp") ? 1 : 0) - (key("s") || key("ArrowDown") ? 1 : 0);
  }

  function updateFps(dt) {
    const mission = currentMission();
    const p = mission.player;
    const controlsLocked = game.transition > 0.05 || game.playerStagger > 0;
    const forward = controlsLocked ? 0 : fpsForwardInput();
    const strafe = controlsLocked ? 0 : (key("d") ? 1 : 0) - (key("a") ? 1 : 0);
    const turnKeys = (key("ArrowRight") ? 1 : 0) - (key("ArrowLeft") ? 1 : 0);
    const turning = controlsLocked ? 0 : (turnKeys || controls?.turn() || 0);
    const guarding = isPlayerGuarding();
    const winding = game.attackTimer > 0 && game.attackSpec?.heldFor != null;
    const sprint = !guarding && !winding && key("Shift") && game.stamina > 1 && (forward || strafe);
    const speed = (winding ? 1.1 : sprint ? 3.55 : 2.25) * dt;

    p.angle = normalizeAngle(p.angle + turning * 1.9 * dt);
    if (sprint) game.stamina = Math.max(0, game.stamina - 30 * dt);
    else if (!winding) {
      game.stamina = Math.min(
        100,
        game.stamina
          + (guarding ? 5 : 17) * contaminationStaminaRegenMultiplier() * combatRules().recovery * dt,
      );
    }

    const startX = p.x, startY = p.y;
    moveFpsPlayer(mission, forward, strafe, speed);
    // Compter le déplacement réel. Ni tourner ni pousser un mur ne crée de pas.
    const distance = Math.hypot(p.x - startX, p.y - startY);
    mission.walking = distance > 0.0001;
    if (mission.running && !forward && !strafe && !controlsLocked) {
      mission.brake = 0.18;
      playAudio("playLanding", fpsFootstepSurface(), 0.38);
    } else mission.brake = mission.walking ? 0 : Math.max(0, (mission.brake || 0) - dt);
    mission.running = Boolean(sprint && mission.walking);
    if (mission.walking) {
      mission.walkDistance = ((mission.walkDistance || 0) + distance) % 1.68;
      mission.stride = (mission.stride || 0) + distance;
      if (mission.stride >= 0.84) {
        mission.stride %= 0.84;
        playAudio("playFootstep", fpsFootstepSurface());
      }
    }
    // La courte transition sert de sas visuel : aucun ennemi ne peut frapper
    // avant que le joueur ait réellement récupéré le contrôle de la caméra.
    if (game.transition <= 0.05) {
      collectFpsCache(mission);
      if (mission.rescue && !mission.purified) collectLanterns(mission);
      updateFpsEnemies(mission, dt);
    }
    updateLampWings(mission, dt);
    updateParticles(mission.particles, dt);
  }

  function applyFpsLookDelta(deltaX, viewportWidth = W) {
    if (
      game.status !== "playing"
      || game.mode !== "fps"
      || game.transition > 0.05
      || game.playerStagger > 0
    ) return false;
    const responsiveScale = clamp(W / Math.max(320, Number(viewportWidth) || W), 0.55, 1.35);
    const turn = clamp(Number(deltaX) || 0, -64, 64)
      * FPS_TOUCH_LOOK_SENSITIVITY
      * responsiveScale;
    currentMission().player.angle = normalizeAngle(currentMission().player.angle + turn);
    return Math.abs(turn) > 0;
  }

  function moveFpsPlayer(mission, forward, strafe, distance) {
    if (!forward && !strafe) return;
    const p = mission.player;
    const step = distance / Math.hypot(forward, strafe);
    const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
    const dx = (cos * forward - sin * strafe) * step;
    const dy = (sin * forward + cos * strafe) * step;
    if (canOccupyFps(mission, p.x + dx, p.y, 0.19, null)) p.x += dx;
    if (canOccupyFps(mission, p.x, p.y + dy, 0.19, null)) p.y += dy;
  }

  function isWalkable(map, x, y, radius = 0) {
    const pts = [[x - radius, y - radius], [x + radius, y - radius], [x - radius, y + radius], [x + radius, y + radius]];
    return pts.every(([px, py]) => {
      const row = map[Math.floor(py)];
      const cell = row?.[Math.floor(px)];
      return isFpsWalkableCell(cell);
    });
  }

  function fpsEnemyRadius(enemy) {
    if (isMassiveEnemy(enemy)) return 0.62;
    return enemy?.boss ? 0.4 : 0.28;
  }

  function canOccupyFps(mission, x, y, radius, movingEnemy) {
    if (!isWalkable(mission.map, x, y, radius)) return false;
    if (
      movingEnemy
      && Math.hypot(x - mission.player.x, y - mission.player.y) < radius + 0.24
    ) return false;
    return mission.enemies.every((other) => {
      if (other === movingEnemy || !isEnemyAlive(other)) return true;
      const minimum = radius + fpsEnemyRadius(other);
      return Math.hypot(x - other.x, y - other.y) >= minimum;
    });
  }

  // Tester tout le segment de tir, y compris un allié qui traverse la
  // trajectoire pendant la préparation. Les rayons sont ceux des collisions.
  function fpsAllyInLine(mission, enemy, x = enemy.x, y = enemy.y) {
    const dx = mission.player.x - x;
    const dy = mission.player.y - y;
    const lengthSq = dx * dx + dy * dy;
    if (!lengthSq) return false;
    return mission.enemies.some(ally => {
      if (ally === enemy || !isEnemyAlive(ally)) return false;
      const ax = ally.x - x, ay = ally.y - y;
      const along = ax * dx + ay * dy;
      if (along <= 0 || along >= lengthSq) return false;
      const cross = ax * dy - ay * dx;
      return cross * cross < lengthSq * fpsEnemyRadius(ally) ** 2;
    });
  }

  function fpsEngagementGoal(mission, enemy, profile, seekOpening = false) {
    const slot = Math.abs(Math.round(enemy.engagementSlot ?? enemy.spriteIndex ?? 0));
    const angle = Number.isFinite(enemy.engagementAngle)
      ? enemy.engagementAngle
      : FPS_ENGAGEMENT_ANGLES[slot % FPS_ENGAGEMENT_ANGLES.length];
    const radius = profile.ranged
      ? clamp(profile.minRange * 0.82, 1.3, 2.2)
      : profile.reach * 0.92;
    const enemyRadius = fpsEnemyRadius(enemy);
    const angleOffsets = [0, 0.42, -0.42, 0.82, -0.82, 1.24, -1.24];
    const radiusScales = [1, 0.78, 1.18];
    for (const radiusScale of radiusScales) {
      for (const angleOffset of angleOffsets) {
        const candidateAngle = angle + angleOffset;
        const x = mission.player.x + Math.cos(candidateAngle) * radius * radiusScale;
        const y = mission.player.y + Math.sin(candidateAngle) * radius * radiusScale;
        if (seekOpening) {
          if (!canOccupyFps(mission, x, y, enemyRadius, enemy)
            || fpsAllyInLine(mission, enemy, x, y)
            || !lineOfSight(mission, x, y, mission.player.x, mission.player.y)) continue;
        } else if (!isWalkable(mission.map, x, y, enemyRadius)) continue;
        return { x, y };
      }
    }
    return null;
  }

  function fpsEnemySpacing(enemy, other) {
    return fpsEnemyRadius(enemy) + fpsEnemyRadius(other) + 0.16;
  }

  function moveFpsEnemyWithSteering(mission, enemy, goalDx, goalDy, pace) {
    const goalLength = Math.max(0.001, Math.hypot(goalDx, goalDy));
    const baseX = goalDx / goalLength;
    const baseY = goalDy / goalLength;
    const radius = fpsEnemyRadius(enemy);
    let repelX = 0;
    let repelY = 0;
    for (const other of mission.enemies) {
      if (other === enemy || !isEnemyAlive(other)) continue;
      const awayX = enemy.x - other.x;
      const awayY = enemy.y - other.y;
      const separation = Math.hypot(awayX, awayY);
      const comfort = fpsEnemySpacing(enemy, other);
      if (separation <= 0.001 || separation >= comfort) continue;
      const strength = (comfort - separation) / comfort;
      repelX += awayX / separation * strength;
      repelY += awayY / separation * strength;
    }

    const combinedLength = Math.max(0.001, Math.hypot(baseX + repelX * 1.35, baseY + repelY * 1.35));
    const combined = {
      x: (baseX + repelX * 1.35) / combinedLength,
      y: (baseY + repelY * 1.35) / combinedLength,
    };
    const flankSign = (Math.abs(Math.round(enemy.engagementSlot ?? 0)) % 2) * 2 - 1;
    const flankAngle = flankSign * 0.55;
    const alternateAngle = -flankAngle;
    const candidates = [
      combined,
      {
        x: baseX * Math.cos(flankAngle) - baseY * Math.sin(flankAngle),
        y: baseX * Math.sin(flankAngle) + baseY * Math.cos(flankAngle),
      },
      {
        x: baseX * Math.cos(alternateAngle) - baseY * Math.sin(alternateAngle),
        y: baseX * Math.sin(alternateAngle) + baseY * Math.cos(alternateAngle),
      },
      { x: baseX, y: baseY },
    ];

    for (const candidate of candidates) {
      const nx = enemy.x + candidate.x * pace;
      const ny = enemy.y + candidate.y * pace;
      if (canOccupyFps(mission, nx, ny, radius, enemy)) {
        enemy.x = nx;
        enemy.y = ny;
        return true;
      }
      let slid = false;
      if (canOccupyFps(mission, nx, enemy.y, radius, enemy)) {
        enemy.x = nx;
        slid = true;
      }
      if (canOccupyFps(mission, enemy.x, ny, radius, enemy)) {
        enemy.y = ny;
        slid = true;
      }
      if (slid) return true;
    }
    return false;
  }

  function fpsFrontlineBlocked(mission, enemy) {
    const p = mission.player;
    const enemyDx = enemy.x - p.x;
    const enemyDy = enemy.y - p.y;
    const enemyDistance = Math.hypot(enemyDx, enemyDy);
    const enemyBearing = Math.atan2(enemyDy, enemyDx);
    return mission.enemies.some((other) => {
      if (other === enemy || !isEnemyAlive(other)) return false;
      const otherDx = other.x - p.x;
      const otherDy = other.y - p.y;
      const otherDistance = Math.hypot(otherDx, otherDy);
      if (otherDistance >= enemyDistance - 0.04) return false;
      const bearingGap = Math.abs(normalizeAngle(Math.atan2(otherDy, otherDx) - enemyBearing));
      return bearingGap < 0.24 && enemyDistance - otherDistance < 1.08;
    });
  }

  function fpsEnemyCombatProfile(enemy) {
    const family = enemy.behaviorFamily || enemyBehaviorFamily(enemy);
    if (isMassiveEnemy(enemy)) {
      const phase = activeMassivePhase(enemy);
      const enraged = (enemy.massivePhase || 1) >= 2;
      const phaseSpeed = Number(phase?.speedMultiplier) || 1;
      const pattern = String(phase?.pattern || "");
      const charge = /charge|rush|advance/.test(pattern);
      return {
        family: "charger",
        speed: (enraged ? 0.84 : 0.58) * phaseSpeed,
        damage: enraged ? 25 : 21,
        postureDamage: enraged ? 46 : 38,
        attackDuration: enraged ? 0.76 : 1.04,
        activeAt: enraged ? 0.5 : 0.62,
        recovery: enraged ? 0.54 : 0.9,
        reach: charge ? (enraged ? 1.46 : 1.32) : (enraged ? 1.14 : 1.06),
        minRange: 0,
        ranged: false,
        charge,
        attackKind: charge ? "charge" : "smash",
        pattern,
        // À chaque phase, recalculer la charge et la vitesse du colosse.
        // Seule la première phase conserve la durée d'attaque de son arène.
        sound: enemy.duelAttack?.sound,
        ...(!enraged && enemy.duelAttack),
      };
    }
    if (enemy.duelAttack) return enemy.duelAttack;
    if (enemy.boss && (!enemy.duelist || family === "melee")) {
      return {
        family,
        speed: 0.7,
        damage: 19,
        postureDamage: 38,
        attackDuration: 0.92,
        activeAt: 0.58,
        recovery: 0.72,
        reach: 0.96,
        minRange: 0,
        ranged: false,
        attackKind: family === "shield" ? "shield-bash" : "boss-strike",
      };
    }
    if (family === "ranged") {
      return {
        family, speed: 0.56, damage: 11, postureDamage: 18,
        attackDuration: 1.02, activeAt: 0.66, recovery: 1.25,
        reach: 5.8, minRange: 2.45, ranged: true, attackKind: "ranged",
      };
    }
    if (family === "spirit") {
      return {
        family, speed: 0.7, damage: 13, postureDamage: 24,
        attackDuration: 0.86, activeAt: 0.58, recovery: 1.02,
        reach: 4.25, minRange: 1.65, ranged: true, attackKind: "spirit",
      };
    }
    if (family === "shield") {
      return {
        family, speed: 0.58, damage: 16, postureDamage: 34,
        attackDuration: 0.82, activeAt: 0.61, recovery: 0.88,
        reach: 0.82, minRange: 0, ranged: false, attackKind: "shield-bash",
      };
    }
    if (family === "charger") {
      return {
        family, speed: 1.12, damage: 15, postureDamage: 31,
        attackDuration: 0.76, activeAt: 0.56, recovery: 0.94,
        reach: 1.08, minRange: 0, ranged: false, charge: true, attackKind: "charge",
      };
    }
    return {
      family,
      speed: 0.92,
      damage: 10,
      postureDamage: 20,
      attackDuration: 0.68,
      activeAt: 0.5,
      recovery: 0.86,
      reach: 0.72,
      minRange: 0,
      ranged: false,
      attackKind: "melee",
    };
  }

  function legacyUpdateFpsEnemies(mission, dt) {
    const p = mission.player;
    for (const enemy of mission.enemies) {
      if (enemy.dead) continue;
      enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
      enemy.postureDelay = Math.max(0, (enemy.postureDelay || 0) - dt);
      enemy.postureBrokenTimer = Math.max(0, (enemy.postureBrokenTimer || 0) - dt);
      if (enemy.postureDelay <= 0 && enemy.posture > 0) {
        enemy.posture = Math.max(0, enemy.posture - (enemy.boss ? 12 : 24) * dt);
      }
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.knockbackX = approach(enemy.knockbackX, 0, 2.8 * dt);
      enemy.knockbackY = approach(enemy.knockbackY, 0, 2.8 * dt);
      updateMassiveEnemyPhase(enemy, mission.particles, "fps");
      if (Math.hypot(enemy.knockbackX, enemy.knockbackY) > 0.01) {
        const nx = enemy.x + enemy.knockbackX * dt;
        const ny = enemy.y + enemy.knockbackY * dt;
        const radius = fpsEnemyRadius(enemy);
        if (canOccupyFps(mission, nx, enemy.y, radius, enemy)) enemy.x = nx;
        if (canOccupyFps(mission, enemy.x, ny, radius, enemy)) enemy.y = ny;
      }

      if (enemy.dying) {
        enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
        if (enemy.deathTimer <= 0) enemy.dead = true;
        continue;
      }
      if (enemy.hurtTimer > 0) {
        enemy.attack = 0;
        continue;
      }

      const profile = applyAuthoredCombatStats(enemy, fpsEnemyCombatProfile(enemy));
      const dx = p.x - enemy.x;
      const dy = p.y - enemy.y;
      const dist = Math.hypot(dx, dy);
      const frontlineBlocked = fpsFrontlineBlocked(mission, enemy);
      enemy.frontlineBlocked = frontlineBlocked;
      if (enemy.attack > 0) {
        enemy.attack = Math.max(0, enemy.attack - dt);
        const progress = 1 - enemy.attack / enemy.attackDuration;
        if (!enemy.attackHitApplied && progress >= profile.activeAt) {
          enemy.attackHitApplied = true;
          if (dist <= profile.reach + 0.12 && lineOfSight(mission, enemy.x, enemy.y, p.x, p.y)) {
            const damaged = damagePlayer(profile.damage, {
              attacker: enemy,
              material: profile.family === "spirit" ? "spirit" : enemy.impactMaterial,
              mode: "fps",
              sourceX: enemy.x,
              sourceY: enemy.y,
            });
            if (damaged) playAudio("playZombie");
          }
        }
        continue;
      }

      if (dist < (enemy.boss ? 11 : 8) && lineOfSight(mission, enemy.x, enemy.y, p.x, p.y)) {
        const engagementGoal = dist < profile.reach + 2
          ? fpsEngagementGoal(mission, enemy, profile)
          : null;
        const goalDx = engagementGoal ? engagementGoal.x - enemy.x : dx;
        const goalDy = engagementGoal ? engagementGoal.y - enemy.y : dy;
        const goalDistance = Math.hypot(goalDx, goalDy);
        const shouldReposition = Boolean(engagementGoal && goalDistance > 0.16);
        let moved = false;
        if (
          (dist > profile.reach || shouldReposition)
          && (!frontlineBlocked || engagementGoal)
        ) {
          const pace = profile.speed * dt;
          moved = moveFpsEnemyWithSteering(mission, enemy, goalDx, goalDy, pace);
        }
        if (
          dist <= profile.reach + 0.12
          && !frontlineBlocked
          && (!shouldReposition || !moved)
          && enemy.attackCooldown <= 0
        ) {
          enemy.attackDuration = profile.attackDuration;
          enemy.attack = profile.attackDuration;
          enemy.attackHitApplied = false;
          enemy.attackCooldown = profile.attackDuration + profile.recovery;
        }
      }
    }
  }

  function ensureFpsEnemyAi(enemy) {
    if (enemy.ai) return enemy.ai;
    enemy.ai = createFpsEnemyAi(
      enemy.x,
      enemy.y,
      enemy.engagementSlot || enemy.spriteIndex || 0,
      Boolean(enemy.boss),
    );
    return enemy.ai;
  }

  function transitionFpsEnemyAi(enemy, nextState, reason = "") {
    const ai = ensureFpsEnemyAi(enemy);
    if (ai.state === nextState) return false;
    ai.previousState = ai.state;
    ai.state = nextState;
    ai.stateTime = 0;
    ai.reason = reason;
    return true;
  }

  function fpsCanSeePlayer(mission, enemy, ai) {
    const dx = mission.player.x - enemy.x;
    const dy = mission.player.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    if (distance > ai.sight) return false;
    const targetHeading = Math.atan2(dy, dx);
    if (Math.abs(normalizeAngle(targetHeading - ai.heading)) > ai.fov / 2) {
      return false;
    }
    return lineOfSight(
      mission,
      enemy.x,
      enemy.y,
      mission.player.x,
      mission.player.y,
    );
  }

  function fpsCanHearPlayer(mission, enemy, ai) {
    const distance = Math.hypot(
      mission.player.x - enemy.x,
      mission.player.y - enemy.y,
    );
    const playerMoving = key("w")
      || key("s")
      || key("a")
      || key("d")
      || key("ArrowUp")
      || key("ArrowDown");
    return distance <= ai.hearing
      && (playerMoving || game.attackTimer > 0 || game.rangedViewTimer > 0);
  }

  function moveFpsEnemyToward(mission, enemy, targetX, targetY, pace, dt) {
    const ai = ensureFpsEnemyAi(enemy);
    const dx = targetX - enemy.x;
    const dy = targetY - enemy.y;
    const beforeX = enemy.x;
    const beforeY = enemy.y;
    const moved = moveFpsEnemyWithSteering(mission, enemy, dx, dy, pace);
    const movementX = enemy.x - beforeX;
    const movementY = enemy.y - beforeY;
    const movedDistance = Math.hypot(movementX, movementY);
    if (moved && movedDistance > 0.0001) {
      ai.heading = Math.atan2(movementY, movementX);
      ai.movedDistance += movedDistance;
      ai.moveVelocity = movedDistance / Math.max(dt, 0.001);
      ai.stuckTime = 0;
    } else {
      ai.moveVelocity = 0;
      ai.stuckTime += dt;
    }
    return moved;
  }

  function updateFpsEnemyPatrol(mission, enemy, profile, dt) {
    const ai = ensureFpsEnemyAi(enemy);
    if (ai.patrolWait > 0) {
      ai.patrolWait = Math.max(0, ai.patrolWait - dt);
      return;
    }
    const targetX = ai.homeX + Math.cos(ai.patrolAngle) * ai.patrolRadius;
    const targetY = ai.homeY + Math.sin(ai.patrolAngle) * ai.patrolRadius;
    if (Math.hypot(targetX - enemy.x, targetY - enemy.y) <= 0.18) {
      ai.patrolAngle = normalizeAngle(
        ai.patrolAngle + ai.patrolDirection * (Math.PI * 0.56),
      );
      ai.heading = ai.patrolAngle;
      ai.patrolWait = FPS_AI_DEFAULTS.patrolWait
        + (Math.abs(enemy.spriteIndex || 0) % 3) * 0.15;
      return;
    }
    moveFpsEnemyToward(
      mission,
      enemy,
      targetX,
      targetY,
      profile.speed * 0.38 * dt,
      dt,
    );
    if (ai.stuckTime > 0.75) {
      ai.patrolAngle = normalizeAngle(ai.patrolAngle + Math.PI * 0.72);
      ai.heading = ai.patrolAngle;
      ai.stuckTime = 0;
      ai.patrolWait = 0.28;
    }
  }

  function updateFpsEnemies(mission, dt) {
    const player = mission.player;
    for (const enemy of mission.enemies) {
      if (enemy.dead) continue;
      const ai = ensureFpsEnemyAi(enemy);
      ai.stateTime += dt;
      ai.moveVelocity = 0;
      enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
      enemy.postureDelay = Math.max(0, (enemy.postureDelay || 0) - dt);
      enemy.postureBrokenTimer = Math.max(0, (enemy.postureBrokenTimer || 0) - dt);
      if (enemy.postureDelay <= 0 && enemy.posture > 0) {
        enemy.posture = Math.max(0, enemy.posture - (enemy.boss ? 12 : 24) * dt);
      }
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.knockbackX = approach(enemy.knockbackX, 0, 2.8 * dt);
      enemy.knockbackY = approach(enemy.knockbackY, 0, 2.8 * dt);
      updateMassiveEnemyPhase(enemy, mission.particles, "fps");
      if (Math.hypot(enemy.knockbackX, enemy.knockbackY) > 0.01) {
        const nx = enemy.x + enemy.knockbackX * dt;
        const ny = enemy.y + enemy.knockbackY * dt;
        const radius = fpsEnemyRadius(enemy);
        if (canOccupyFps(mission, nx, enemy.y, radius, enemy)) enemy.x = nx;
        if (canOccupyFps(mission, enemy.x, ny, radius, enemy)) enemy.y = ny;
      }

      if (enemy.dying) {
        transitionFpsEnemyAi(enemy, "dying", "fatal-hit");
        enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
        if (enemy.deathTimer <= 0) {
          enemy.dead = true;
          transitionFpsEnemyAi(enemy, "dead", "death-animation-complete");
        }
        continue;
      }
      if (enemy.hurtTimer > 0) {
        transitionFpsEnemyAi(enemy, "hurt", "impact");
        if (!enemy.boss || enemy.postureBrokenTimer > 0) enemy.attack = 0;
        continue;
      }
      if (ai.state === "hurt") {
        transitionFpsEnemyAi(enemy, "pursue", "recovered");
      }

      const profile = applyAuthoredCombatStats(enemy, fpsEnemyCombatProfile(enemy));
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      const targetHeading = Math.atan2(dy, dx);
      ai.targetVisible = fpsCanSeePlayer(mission, enemy, ai);
      ai.targetAudible = fpsCanHearPlayer(mission, enemy, ai);
      if (ai.targetVisible) alertNearbyAlly(enemy, mission);
      if (ai.targetVisible || ai.targetAudible) {
        ai.lastKnownX = player.x;
        ai.lastKnownY = player.y;
        ai.memoryTime = ai.memoryDuration;
        if (!["attack", "hurt"].includes(ai.state)) {
          transitionFpsEnemyAi(
            enemy,
            "pursue",
            ai.targetVisible ? "sight" : "hearing",
          );
        }
      } else if (ai.memoryTime > 0) {
        ai.memoryTime = Math.max(0, ai.memoryTime - dt);
      }

      const grouped = !game.duel && !enemy.boss;
      const attackLaneBlocked = grouped
        ? fpsAllyInLine(mission, enemy)
        : !profile.ranged && fpsFrontlineBlocked(mission, enemy);
      enemy.frontlineBlocked = attackLaneBlocked;
      if (enemy.attack > 0) {
        transitionFpsEnemyAi(enemy, "attack", "attack-active");
        enemy.attack = Math.max(0, enemy.attack - dt);
        const progress = 1 - enemy.attack / enemy.attackDuration;
        if (profile.charge && progress < profile.activeAt) {
          // Une charge annoncée suit l'axe initial, même si Akio esquive.
          const pace = profile.speed * 2.15 * dt;
          if (enemy.signature && profile.aimWidth) {
            const heading = ai.heading;
            const ux = Math.cos(heading), uy = Math.sin(heading);
            const gap = dx * ux + dy * uy - 0.48;
            if (gap > 0) {
              moveFpsEnemyToward(mission, enemy, enemy.x + ux, enemy.y + uy, Math.min(gap, pace), dt);
              ai.heading = heading;
            }
          } else {
            moveFpsEnemyToward(mission, enemy, player.x, player.y, pace, dt);
          }
        }
        if (!enemy.attackHitApplied && progress >= profile.activeAt) {
          enemy.attackHitApplied = true;
          // Une flèche suit l’axe pris au début de la tension de l’arc.
          // Une esquive latérale hors du trait doit suffire, même de loin.
          const angle = normalizeAngle(targetHeading - ai.heading);
          const targetInFront = Math.abs(angle) <= Math.PI * 0.38
            && (!profile.aimWidth || Math.abs(Math.sin(angle) * distance) <= profile.aimWidth);
          if (enemy.boss && !game.duel && !isMassiveEnemy(enemy)) enemy.strikeIndex = (enemy.strikeIndex || 0) + 1;
          if (profile.sound) playAudio("playWeapon", profile.sound, profile.ranged ? "ranged" : "swing");
          if (
            targetInFront
            && distance <= profile.reach + 0.12
            && (!grouped || !attackLaneBlocked)
            && lineOfSight(mission, enemy.x, enemy.y, player.x, player.y)
          ) {
            const damaged = damagePlayer(profile.damage, {
              attacker: enemy,
              material: profile.family === "spirit" ? "spirit" : enemy.impactMaterial,
              mode: "fps",
              sourceX: enemy.x,
              sourceY: enemy.y,
              impactAge: (progress - profile.activeAt) * enemy.attackDuration,
              postureDamage: profile.postureDamage,
              attackKind: profile.attackKind,
            });
            if (damaged) playAudio("playZombie");
          }
        }
        if (enemy.attack <= 0) {
          transitionFpsEnemyAi(enemy, "pursue", "attack-recovery");
        }
        continue;
      }

      if (
        ai.state === "pursue"
        && !ai.targetVisible
        && !ai.targetAudible
        && ai.memoryTime <= 0
      ) {
        transitionFpsEnemyAi(enemy, "investigate", "lost-target");
        ai.patrolWait = 1.2;
      }

      if (ai.state === "pursue") {
        const targetX = ai.targetVisible || ai.targetAudible
          ? player.x
          : ai.lastKnownX;
        const targetY = ai.targetVisible || ai.targetAudible
          ? player.y
          : ai.lastKnownY;
        if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) {
          transitionFpsEnemyAi(enemy, "returnHome", "no-target");
        } else {
          // Si son partenaire barre la route, le combattant au contact
          // se décale sur son flanc au lieu de pousser dans son dos.
          const partner = game.duel?.pair && mission.enemies[1 - enemy.engagementSlot];
          const crowded = partner && isEnemyAlive(partner) && distance > profile.reach
            && Math.hypot(enemy.x - partner.x, enemy.y - partner.y) < fpsEnemySpacing(enemy, partner);
          // Une fois à portée et la voie libre, le combattant se tourne
          // vers Akio. Chercher encore un flanc lui ferait perdre sa cible.
          const flank = enemy.duelist
            ? partner && !profile.ranged && (crowded || attackLaneBlocked)
            : (profile.ranged && !profile.label) || distance > profile.reach || attackLaneBlocked;
          // Conserver le flanc dégagé jusqu'au tir. Revenir dès que l'allié
          // sort du viseur ferait osciller l'archer au bord de sa silhouette.
          const seekOpening = grouped && (profile.ranged || attackLaneBlocked);
          const engagementGoal = flank && ai.targetVisible && distance < profile.reach + 2
            ? fpsEngagementGoal(mission, enemy, profile, seekOpening)
            : null;
          const retreating = profile.ranged && distance < profile.minRange;
          const retreatScale = Math.max(0.85, profile.minRange - distance + 0.85);
          const goalX = retreating
            ? (engagementGoal?.x ?? enemy.x - Math.cos(targetHeading) * retreatScale)
            : (engagementGoal?.x ?? targetX);
          const goalY = retreating
            ? (engagementGoal?.y ?? enemy.y - Math.sin(targetHeading) * retreatScale)
            : (engagementGoal?.y ?? targetY);
          const goalDistance = Math.hypot(goalX - enemy.x, goalY - enemy.y);
          const shouldReposition = Boolean(engagementGoal && goalDistance > 0.16);
          let moved = false;
          if (
            (distance > profile.reach || shouldReposition || retreating)
            && (!attackLaneBlocked || engagementGoal || retreating)
          ) {
            moved = moveFpsEnemyToward(
              mission,
              enemy,
              goalX,
              goalY,
              profile.speed * dt,
              dt,
            );
          } else {
            ai.heading = targetHeading;
          }
          if (retreating || (seekOpening && engagementGoal)) ai.heading = targetHeading;
          // Un tireur acculé se défend après une demi-seconde, même si
          // son déplacement latéral ne lui permet pas de reprendre du recul.
          const tooClose = profile.ranged && distance < profile.minRange * 0.72;
          enemy.pressureTime = ai.targetVisible && tooClose
            ? (enemy.pressureTime || 0) + dt : 0;
          if (
            ai.targetVisible
            && distance <= profile.reach + 0.12
            && !attackLaneBlocked
            && (!tooClose || enemy.pressureTime >= 0.5)
            && (!shouldReposition || !moved || enemy.pressureTime >= 0.5)
            && enemy.attackCooldown <= 0
            && !allyWindingUp(enemy, mission.enemies)
          ) {
            ai.heading = targetHeading;
            enemy.pressureTime = 0;
            enemy.signature = profile.label;
            enemy.attackDuration = profile.attackDuration;
            enemy.attack = profile.attackDuration;
            enemy.attackKind = profile.attackKind;
            enemy.attackHitApplied = false;
            enemy.attackCooldown = profile.attackDuration + profile.recovery;
            transitionFpsEnemyAi(enemy, "attack", "in-range");
          }
        }
      } else if (ai.state === "investigate") {
        const targetX = ai.lastKnownX;
        const targetY = ai.lastKnownY;
        if (
          Number.isFinite(targetX)
          && Number.isFinite(targetY)
          && Math.hypot(targetX - enemy.x, targetY - enemy.y) > 0.2
        ) {
          moveFpsEnemyToward(
            mission,
            enemy,
            targetX,
            targetY,
            profile.speed * 0.64 * dt,
            dt,
          );
        } else {
          ai.patrolWait = Math.max(0, ai.patrolWait - dt);
          ai.heading = normalizeAngle(ai.heading + dt * 0.8);
          if (ai.patrolWait <= 0) {
            transitionFpsEnemyAi(enemy, "returnHome", "investigation-complete");
          }
        }
      } else if (ai.state === "returnHome") {
        if (Math.hypot(ai.homeX - enemy.x, ai.homeY - enemy.y) <= 0.18) {
          enemy.x = ai.homeX;
          enemy.y = ai.homeY;
          ai.lastKnownX = null;
          ai.lastKnownY = null;
          transitionFpsEnemyAi(enemy, "patrol", "home");
        } else {
          moveFpsEnemyToward(
            mission,
            enemy,
            ai.homeX,
            ai.homeY,
            profile.speed * 0.55 * dt,
            dt,
          );
        }
      } else if (ai.state === "idle") {
        if (!enemy.boss && ai.stateTime > 0.7) {
          transitionFpsEnemyAi(enemy, "patrol", "idle-complete");
        }
      } else {
        updateFpsEnemyPatrol(mission, enemy, profile, dt);
      }
    }
    if (game.status === "playing" && game.mode === "fps") {
      const activeBoss = mission.enemies.some((enemy) =>
        isEnemyAlive(enemy) && (enemy.boss || isMassiveEnemy(enemy)));
      const alerted = mission.enemies.some((enemy) =>
        isEnemyAlive(enemy)
        && ["pursue", "attack", "hurt"].includes(enemy.ai?.state));
      if (mission.purified) setMusicState("purified", 0.5);
      else if (activeBoss) setMusicState("boss", 0.94);
      else if (alerted) setMusicState("combat", 0.76);
      else setMusicState("yomi", 0.54);
    }
  }

  function lineOfSight(mission, x1, y1, x2, y2) {
    // Même traversée des cellules que pour les murs affichés, sans le
    // plafonnement de distance réservé à la projection.
    const dx = x2 - x1, dy = y2 - y1;
    return Math.hypot(dx, dy) <= castRay(mission, Math.atan2(dy, dx), { x: x1, y: y1 }).rawDistance;
  }

  function fpsFootstepSurface() {
    const { atlasId, semanticProfile } = currentFpsMaterialScheme();
    return atlasId === "cyber" ? "tech" : atlasId === "contemporary" ? "metal"
      : semanticProfile?.floor === "damp-stone" ? "stone"
      : semanticProfile?.floor === "soiled-tatami" ? "tatami" : "wood";
  }

  function isPlayerGuarding() {
    // Maintenir la touche permet de refermer la garde après la riposte,
    // sans obtenir une seconde parade gratuite pendant la frappe.
    return Boolean(game.guardHeld || game.guardTimer > 0)
      && !(game.attackTimer > 0 && (game.attackSpec?.counter || game.attackSpec?.finisher));
  }

  function performInteraction(kind, x, y) {
    // Les objets restent ramassables en plein saut et pendant un combat.
    // Le geste est cosmétique et ne retarde ni la collecte ni la sauvegarde.
    if (game.attackTimer || game.rangedViewTimer || game.playerStagger || game.hurtTimer
        || game.dodgeTimer || isPlayerGuarding() || game.counterTimer) return;
    let carry = false;
    if (game.mode === "side") {
      const p = game.side.player;
      carry = !p.grounded || Math.abs(p.vx) > 8;
      if (carry && !PICKUP_COLORS[kind]) return;
      const dx = x - (p.x + p.w / 2);
      if (!carry && Math.abs(dx) > 3) p.facing = Math.sign(dx);
    }
    game.weaponSwap = null;
    game.interaction = { kind, x, y, carry };
    game.interactionTimer = PLAYER_INTERACTION_DURATION;
    if (carry) return;
    requestBitmap((game.mode === "fps" ? ensureFpsPlayerAssets() : bitmapAssets.akioModular).interact);
  }

  function interruptPlayerAction() {
    game.side.player.climb = null;
    game.side.player.brake = 0;
    game.weaponSwap = null;
    game.interactionTimer = 0;
    game.comboQueued = false;
    game.comboStep = 0;
    game.comboTimer = 0;
  }

  function stopActionsForTravel() {
    game.recoil = null;
    // Une attaque lancée devant une porte ne doit pas toucher dans la salle suivante.
    game.sceneryFlights.length = game.looseArmor.length = 0;
    clearHeldControls();
    interruptPlayerAction();
    game.attackTimer = game.rangedViewTimer = 0;
    game.guardTimer = game.parryTimer = game.counterTimer = 0;
  }

  function playGuardSound(cue, material) {
    const weapon = currentPlayerWeapon();
    playAudio("playCombatCue", cue, {
      family: weaponFamilyKey(weapon || {}), weaponFamily: weapon?.family, material,
    });
  }

  function performGuard(active = true) {
    if (game.status !== "playing" || game.playerStagger > 0 || game.dodgeTimer > 0) return false;
    if (active && game.guardHeld) return true;
    game.guardHeld = Boolean(active);
    if (active) {
      interruptPlayerAction();
      game.guardTimer = PLAYER_GUARD_DURATION;
      game.parryTimer = combatRules().parry;
      game.attackTimer = 0;
      game.rangedViewTimer = 0;
      game.attackCooldown = Math.max(game.attackCooldown, 0.08);
      const set = game.mode === "fps" ? ensureFpsPlayerAssets() : bitmapAssets.akioModular;
      requestBitmap(set.guard);
      requestBitmap(set.parry);
      requestBitmap(set.stagger);
      playGuardSound("guard");
    }
    return true;
  }

  function releaseGuard() {
    game.guardHeld = false;
    return true;
  }

  function performDodge() {
    if (
      game.status !== "playing"
      || game.dodgeCooldown > 0
      || game.transition > 0.05
      || game.playerStagger > 0
      || game.stamina < 18
    ) return false;
    const omamori = game.loadout?.omamori || [];
    const shadowCharm = omamori.includes("ombre") || game.loadout?.charm === "omamori-ombre";
    game.stamina -= 18;
    interruptPlayerAction();
    game.dodgeTimer = PLAYER_DODGE_DURATION;
    game.dodgeCooldown = shadowCharm ? PLAYER_DODGE_COOLDOWN * 0.82 : PLAYER_DODGE_COOLDOWN;
    game.invulnerable = Math.max(game.invulnerable, PLAYER_DODGE_DURATION + (shadowCharm ? 0.08 : 0));
    game.guardHeld = false;
    game.guardTimer = 0;
    game.parryTimer = 0;
    game.counterTimer = 0;
    game.attackTimer = 0;
    game.rangedViewTimer = 0;
    if (game.mode === "side") {
      const p = game.side.player;
      const inputDirection = (key("d") || key("ArrowRight") ? 1 : 0)
        - (key("a") || key("ArrowLeft") ? 1 : 0);
      p.vx = (inputDirection || p.facing || 1) * 285;
      if (p.grounded) signalAt("step", p.x + p.w / 2, p.y + p.h, 0.9);
    } else {
      const strafe = (key("d") ? 1 : 0) - (key("a") ? 1 : 0);
      const forward = fpsForwardInput() || (strafe ? 0 : -1);
      moveFpsPlayer(currentMission(), forward, strafe, 0.76);
    }
    playAudio("playCombatCue", "dodge", {
      surface: game.mode === "side" ? game.side.player.footstepSurface : fpsFootstepSurface(),
    });
    return true;
  }

  function advanceHeavyCharge(dt) {
    const spec = game.attackSpec;
    const held = key("l");
    const before = spec.heldFor;
    if (held) spec.heldFor += dt;
    if (before < CHARGE_TIME && spec.heldFor >= CHARGE_TIME) {
      if (game.stamina >= CHARGE_KI) playAudio("playObjectiveCue", "charge-ready");
      else announce("KI INSUFFISANT POUR CHARGER");
    }
    // Geler ensemble le geste et la récupération avant la zone active.
    if (held && spec.heldFor < 1.3 && (spec.heldFor < CHARGE_TIME || game.stamina >= CHARGE_KI)) {
      return clamp(game.attackTimer - spec.duration * 0.72, 0, dt);
    }
    if (spec.heldFor >= CHARGE_TIME && game.stamina >= CHARGE_KI) {
      spec.charged = true;
      game.stamina -= CHARGE_KI;
      spec.damage = Math.round(spec.damage * 1.5);
      spec.postureDamage *= 1.5;
    }
    spec.heldFor = null;
    playAttackSound(spec);
    return dt;
  }

  function sideMeleeTargets(reach) {
    const p = game.side.player;
    const center = p.x + p.w / 2;
    // Sur une grande silhouette, le flanc reçoit le coup avant le centre du corps.
    const distance = e => Math.max(0,
      Math.abs(e.x + e.w / 2 - center) - Math.max(0, e.w - 16) / 2);
    return game.side.enemies
      .filter(e => isEnemyAlive(e) && distance(e) < reach
        && Math.abs(e.y + e.h - p.y - p.h) < 46
        && (Math.sign(e.x + e.w / 2 - center) === p.facing || distance(e) < 16)
        && !sideStrikeBlocked(center, e.x + e.w / 2))
      .sort((a, b) => distance(a) - distance(b));
  }

  function finishingTarget() {
    if (game.status !== "playing" || game.playerStagger || game.dodgeTimer || game.transition > 0.05
        || (game.attackTimer > 0 && !game.attackHitApplied)) return null;
    const field = game.mode === "side" ? game.side : currentMission();
    const exposed = e => isEnemyAlive(e) && e.postureBrokenTimer > 0
      && !e.boss && !isMassiveEnemy(e) && e.hp <= e.maxHp * 0.4;
    if (!field.enemies.some(exposed)) return null;
    const spec = playerAttackSpec(currentPlayerWeapon(), { kind: "heavy" });
    const target = game.mode === "side" ? sideMeleeTargets(spec.sideReach)[0]
      : nearestFpsTarget(field, spec.fpsReach, 0.5);
    return exposed(target) ? target : null;
  }

  function beginPlayerAttack(kind = "light") {
    const counter = game.counterTimer > 0 && kind === "light";
    const finisher = kind === "heavy" && finishingTarget();
    if (
      game.status !== "playing"
      || game.transition > 0.05
      || game.playerStagger > 0
      || game.dodgeTimer > 0
      || (isPlayerGuarding() && !counter && !finisher)
    ) return;
    if (game.attackCooldown > 0 && !counter && !finisher) {
      // Une seule pression anticipée, sans coût ni dégâts avant le coup.
      if (kind === "light" && game.comboStep > 0 && game.comboStep < 3
          && game.comboTimer > 0 && game.attackCooldown <= PLAYER_COMBO_BUFFER) {
        game.comboQueued = true;
      }
      return;
    }
    const attackKind = kind === "heavy" ? "heavy" : "light";
    const comboStep = attackKind === "light"
      ? (game.comboTimer > 0 ? game.comboStep % 3 + 1 : 1)
      : 1;
    const spec = playerAttackSpec(currentPlayerWeapon(), { kind: attackKind, comboStep, counter });
    if (finisher) {
      spec.finisher = finisher;
      spec.duration = 0.39;
      spec.cooldown = 0.58;
      spec.targets = 1;
    } else if (attackKind === "heavy" && key("l")) spec.heldFor = 0;
    if (game.stamina < spec.staminaCost) {
      announce("KI INSUFFISANT");
      return false;
    }
    game.stamina = Math.max(0, game.stamina - spec.staminaCost);
    interruptPlayerAction();
    game.counterTimer = 0;
    if (counter || finisher) {
      game.guardTimer = 0;
      game.parryTimer = 0;
    }
    game.hurtTimer = 0;
    game.attackKind = attackKind;
    game.attackSpec = spec;
    const set = game.mode === "fps" ? ensureFpsPlayerAssets() : bitmapAssets.akioModular;
    if (attackKind === "light" && !counter) {
      game.comboStep = comboStep;
      // Même une arme lente laisse un battement après sa récupération.
      game.comboTimer = Math.max(PLAYER_COMBO_WINDOW, spec.cooldown + 0.18);
      const poses = COMBO_POSES[spec.family] || LIGHT_ATTACK_POSES;
      requestBitmap(set[poses[comboStep - 1]]);
      if (comboStep < 3) requestBitmap(set[poses[comboStep]]);
    } else {
      requestBitmap(counter || finisher ? set.counter : set.heavy);
    }
    game.attackDuration = spec.duration;
    game.attackCooldown = spec.cooldown;
    game.attackTimer = spec.duration;
    game.attackHitApplied = false;
    if (spec.heldFor == null) playAttackSound(spec);
    return true;
  }

  function playAttackSound(spec) {
    playAudio("playWeapon", spec.family, spec.attackKind, {
      comboStep: spec.comboStep,
      activeAt: Math.max(0, game.attackTimer - spec.duration * (1 - PLAYER_ATTACK_ACTIVE_AT)),
      weaponFamily: spec.weapon?.family,
      riposte: spec.counter,
      heavy: spec.attackKind === "heavy",
    });
    if (!window.gameAudio?.playWeapon) playAudio("playKatana");
  }

  function performAttack() {
    return beginPlayerAttack("light");
  }

  function performHeavyAttack() {
    return beginPlayerAttack("heavy");
  }

  function weaponDamageAgainst(enemy, spec) {
    let damage = spec.damage;
    const material = enemy.impactMaterial || impactMaterialForEntry(enemy.modularEntry, enemy);
    const materialMultiplier = material === "armor"
      ? spec.stats.armor
      : (material === "spirit" ? spec.stats.spirit : spec.stats.flesh);
    damage *= materialMultiplier;
    if (enemy.boss || isMassiveEnemy(enemy)) damage *= spec.stats.boss;
    if (material === "armor") damage += spec.armorBonus;
    if (enemy.behaviorFamily === "shield" && !spec.armorIgnore && spec.attackKind !== "heavy") {
      damage *= 0.48;
    }
    const passiveText = `${spec.weapon?.passive?.id || ""} ${spec.weapon?.passive?.effect || ""}`.toLowerCase();
    if (material === "spirit" && /spirit|yomi|purif/.test(passiveText)) damage += 1;
    return Math.max(1, Math.round(damage));
  }

  function applyPlayerWeaponPassive(enemy, spec) {
    const passiveText = `${spec.weapon?.passive?.id || ""} ${spec.weapon?.passive?.effect || ""}`.toLowerCase();
    if (/stun|étour|posture/.test(passiveText) && enemy.hp > 0) {
      enemy.hurtTimer = Math.max(enemy.hurtTimer, 0.48);
    }
    if (/pull|entrave|capture/.test(passiveText) && enemy.hp > 0 && !isMassiveEnemy(enemy)) {
      if (game.mode === "side") {
        enemy.knockbackVx = -Math.sign(enemy.x - game.side.player.x || 1) * 72;
      } else {
        const player = currentMission().player;
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const length = Math.max(0.01, Math.hypot(dx, dy));
        enemy.knockbackX = dx / length * 0.72;
        enemy.knockbackY = dy / length * 0.72;
      }
    }
  }

  function resolveMeleeHit(enemy, spec) {
    // Le coup engagé ne peut pas transférer la finition à un autre adversaire.
    const finisher = spec.finisher === enemy;
    hitEnemy(enemy, finisher ? enemy.hp : weaponDamageAgainst(enemy, spec), {
      mode: game.mode,
      weaponId: spec.weapon?.id,
      direction: game.mode === "side" ? game.side.player.facing : undefined,
      postureDamage: spec.postureDamage,
      heavy: spec.attackKind === "heavy",
      counter: spec.counter,
      charged: Boolean(spec.charged),
      finisher,
    });
    if (finisher) {
      playAudio("playObjectiveCue", "finisher");
      game.hitStop = Math.max(game.hitStop, 0.09);
    }
    applyPlayerWeaponPassive(enemy, spec);
  }

  function resolvePlayerAttack() {
    if (game.attackHitApplied || game.status !== "playing") return;
    game.attackHitApplied = true;
    const spec = game.attackSpec || playerAttackSpec(currentPlayerWeapon(), {
      kind: game.attackKind,
      comboStep: game.comboStep || 1,
    });
    if (game.mode === "side") {
      const p = game.side.player;
      const supply = sealedSupply();
      if (supply && canStrikeSideProp(p, supply.x, spec.sideReach)) openSupply(supply);
      else {
        const prop = sideSceneryTarget(spec.sideReach);
        if (prop) breakScenery(prop, null, spec.attackKind === "heavy");
      }
      for (const enemy of sideMeleeTargets(spec.sideReach).slice(0, spec.targets)) resolveMeleeHit(enemy, spec);
    } else {
      const mission = currentMission();
      const target = nearestFpsTarget(mission, spec.fpsReach, 0.5);
      breakFpsScenery(mission, spec.fpsReach, target, spec.attackKind === "heavy");
      if (target) resolveMeleeHit(target, spec);
    }
  }

  function performRanged() {
    if (
      game.status !== "playing"
      || game.attackCooldown > 0
      || game.transition > 0.05
      || game.playerStagger > 0
      || game.dodgeTimer > 0
      || isPlayerGuarding()
      || game.ammo <= 0
    ) {
      if (game.ammo <= 0) announce("PLUS DE PROJECTILES");
      return;
    }
    const rangedWeapon = currentRangedWeapon();
    const rangedSpec = rangedAttackSpec(rangedWeapon);
    const rangedStats = rangedSpec.stats;
    const rangedDamage = rangedSpec.damage;
    changeAmmo(-1, rangedWeapon);
    interruptPlayerAction();
    game.counterTimer = 0;
    if (game.duel?.oath) game.duel.fired = true;
    persistAmmoMap();
    game.attackCooldown = rangedSpec.cooldown;
    game.hurtTimer = 0;
    game.rangedViewTimer = 0.2;
    game.lastRangedWeaponId = rangedWeapon?.id || "ofuda-purification";
    playAudio("playWeapon", weaponFamilyKey(rangedWeapon || {}), "ranged", {
      weaponId: rangedWeapon?.id || "ofuda-purification",
    });
    if (!window.gameAudio?.playWeapon) playAudio("playShot");
    if (game.mode === "side") {
      const p = game.side.player;
      const pose = playerShotPose(rangedWeapon, "side");
      const [u, v] = playerFrameWeaponRig(pose.animation, pose.frame)?.primaryHand || [0.5, 0.75];
      const barrel = weaponFamilyKey(rangedWeapon || {}) === "firearm"
        ? (rangedWeapon.id === "bajozutsu" ? 18 : 51) : 0;
      const origin = p.x + p.w / 2;
      const muzzle = Math.max(10, (u - 0.5) * 96 + barrel);
      const offset = sideStrikeBlocked(origin, origin + p.facing * muzzle) ? 0 : muzzle;
      const speed = 300 + rangedStats.speed * 0.8;
      game.side.projectiles.push({
        fromX: origin,
        x: origin + p.facing * offset,
        y: p.y + p.h + (v - 1) * 80,
        targetY: p.y + 9,
        vx: p.facing * speed,
        life: 1.8 - (offset - 10) / speed,
        postureDamage: rangedSpec.postureDamage,
        damage: rangedDamage,
        weaponId: rangedWeapon?.id || "ofuda-purification",
      });
    } else {
      const mission = currentMission();
      const maxDistance = rangedSpec.maxDistance;
      const maxAngle = rangedSpec.maxAngle;
      const target = nearestFpsTarget(mission, maxDistance, maxAngle);
      breakFpsScenery(mission, maxDistance, target);
      if (target) hitEnemy(target, rangedDamage, {
        mode: "fps",
        ranged: true,
        weaponId: rangedWeapon?.id,
        postureDamage: rangedSpec.postureDamage,
      });
      mission.particles.push({
        x: W / 2,
        y: H / 2,
        vx: 0,
        vy: 0,
        gravity: 0,
        life: 0.18,
        max: 0.18,
        color: "#fff1a8",
        screen: true,
        kind: "flash",
      });
    }
  }

  function nearestFpsTarget(mission, maxDistance, maxAngle) {
    const p = mission.player;
    return mission.enemies
      .filter(isEnemyAlive)
      .map((e) => ({ enemy: e, dist: Math.hypot(e.x - p.x, e.y - p.y), angle: Math.abs(normalizeAngle(Math.atan2(e.y - p.y, e.x - p.x) - p.angle)) }))
      .filter((entry) => entry.dist <= maxDistance && entry.angle <= maxAngle && lineOfSight(mission, p.x, p.y, entry.enemy.x, entry.enemy.y))
      .sort((a, b) => a.angle - b.angle || a.dist - b.dist)[0]?.enemy || null;
  }

  function fpsEnemyWorldHeight(enemy) {
    // La plus haute silhouette de boss occupe 102 des 128 px du cadre.
    return isMassiveEnemy(enemy) ? 0.99 : (enemy.boss ? 1.25 : 1.14);
  }

  function fpsImpactPoint(enemy, level = 0.42) {
    const mission = currentMission();
    const p = mission.player;
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    const distance = Math.max(0.2, Math.hypot(dx, dy));
    const relativeAngle = normalizeAngle(Math.atan2(dy, dx) - p.angle);
    const projection = projectFpsEntity(distance, relativeAngle, fpsEnemyWorldHeight(enemy), 1);
    return {
      x: clamp(projection.screenX, 8, W - 8),
      y: clamp(projection.top + projection.height * level, 12, H - 18),
    };
  }

  function spawnImpactParticles(enemy, material, mode, part) {
    const particles = mode === "side" ? game.side.particles : currentMission().particles;
    const level = part === "legGuard" ? 0.7 : 0.42;
    const point = mode === "side"
      ? { x: enemy.x + enemy.w / 2, y: enemy.y + (part ? enemy.h * level : 8) }
      : fpsImpactPoint(enemy, level);
    const palette = material === "armor"
      ? ["#fff4b0", "#e9b84f", "#ffffff"]
      : material === "spirit"
        ? ["#b9e7b0", "#719c76", "#d9d7c5"]
        : ["#8f1d29", "#d73a40", "#5b101c"];
    const count = material === "armor" ? 11 : material === "spirit" ? 12 : 9;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.12 + Math.random() * 0.76);
      const speed = material === "armor" ? 75 + Math.random() * 115 : 35 + Math.random() * 80;
      particles.push({
        x: point.x,
        y: point.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: material === "spirit" ? -18 : material === "armor" ? 95 : 150,
        drag: material === "spirit" ? 0.92 : 0.98,
        life: 0.28 + Math.random() * 0.34,
        max: 0.62,
        color: palette[i % palette.length],
        screen: mode === "fps",
        kind: material === "armor" ? "spark" : material === "spirit" ? "ash" : "blood",
      });
    }
    game.hitConfirm = 0.18;
    game.hitConfirmMaterial = material;
    game.hitConfirmPoint = point;
  }

  // Les géants ont déjà leur équipement de phase. Ne pas recouvrir le
  // joug, les cornes ou les bras surnuméraires d'une armure humaine.
  const PLATED_FIGHTERS = new Set([
    ...ARMOR_IMPACT_IDS, "mb-01-gunso-croc-fer", "mb-10-forgeron-hibana",
    "mb-11-hatamoto-inazuma", "mb-12-gardien-masque-fer", "mb-20-capitaine-byakko",
    "boss-14-maitre-shinobi-kumo", "boss-11-brigadier-engeki",
    "new-modern-riot-host", "new-modern-response-officer", "new-cyber-oni-frame",
    "new-cyber-yomi-hacker", "new-cyber-shogun-zero",
  ]);

  function armorFinish(enemy) {
    const id = enemy.modularEntry?.id;
    if (game.duel || !PLATED_FIGHTERS.has(id)) return null;
    return id.startsWith("new-cyber") ? "neon" : id.startsWith("new-modern") ? "steel" : "lacquer";
  }

  function shedArmor(enemy, leg, finish, mode) {
    const mission = mode === "fps" ? currentMission() : null;
    const x = mission ? enemy.x : enemy.x + enemy.w / 2;
    const y = mission ? enemy.y : enemy.y + enemy.h;
    let dx, dy = 0;
    if (mission) {
      const bearing = Math.atan2(y - mission.player.y, x - mission.player.x) + (leg ? 1 : -1) * 1.15;
      dx = Math.cos(bearing) * 0.34;
      dy = Math.sin(bearing) * 0.34;
      if (!lineOfSight(mission, x, y, x + dx, y + dy)) dx = dy = 0;
    } else {
      const band = sideEnemyNavigationBand(enemy);
      dx = clamp(x - enemy.facing * (leg ? 16 : 26), band.minX, band.maxX + enemy.w) - x;
      if (sideStrikeBlocked(x, x + dx)) dx = 0;
    }
    game.looseArmor.push({ x, y, dx, dy, leg, finish, mission, time: game.elapsed });
    playAudio("playObjectiveCue", "armor-break");
  }

  // 0 = protection intacte, 1 = pièce perdue, 2 = membre affaibli.
  // Les tirs visent les jambes, les coups lourds le bras qui tient l'arme.
  function resolveGuardHit(enemy, hit, mode, postureBroken) {
    if (game.duel || isMassiveEnemy(enemy) || !enemy.modularEntry || hit.finisher) return;
    const finish = armorFinish(enemy);
    const leg = Boolean(hit.ranged);
    const part = leg ? "legGuard" : "armGuard";
    const aimed = leg || hit.heavy || hit.counter || hit.charged;
    if (!aimed && (!finish || enemy[part] || !postureBroken)) return;
    if (enemy[part] === 2) return;
    if (finish && !enemy[part]) shedArmor(enemy, leg, finish, mode);
    const wound = !finish || hit.counter || hit.charged || enemy[part] === 1;
    if (enemy.hp <= 0) return part;
    enemy[part] = wound ? 2 : 1;
    enemy.guardNotice = {
      label: wound ? (leg ? "RALENTI" : "BRAS AFFAIBLI") : leg ? "CUISSARD" : "ÉPAULIÈRE",
      broken: !wound, end: game.elapsed + 0.92,
    };
    return part;
  }

  function hitEnemy(enemy, damage, options = {}) {
    if (!isEnemyAlive(enemy)) return false;
    const normalized = typeof options === "string" ? { mode: options } : options;
    const mode = normalized.mode || game.mode;
    const material = enemy.impactMaterial || impactMaterialForEntry(enemy.modularEntry, enemy);
    const weakPoint = mode === "side" && enemy.weakPointTimer > 0 ? enemy.weakPoint : null;
    const exposed = weakPoint && (weakPoint.attachTo !== "rearLegs" || normalized.direction === enemy.facing);
    if (exposed) damage = Math.round(damage * weakPoint.damageMultiplier);
    enemy.hp = Math.max(0, enemy.hp - damage);
    const postureDamage = Math.max(0, Number(normalized.postureDamage) || 8)
      * (exposed ? weakPoint.postureDamageMultiplier || 1 : 1);
    enemy.maxPosture = Math.max(20, Number(enemy.maxPosture) || (enemy.boss ? 96 : 36));
    enemy.posture = Math.min(enemy.maxPosture, (Number(enemy.posture) || 0) + postureDamage);
    enemy.postureDelay = 1.15;
    const postureBroken = enemy.posture >= enemy.maxPosture;
    const part = resolveGuardHit(enemy, normalized, mode, postureBroken);
    if (postureBroken) {
      if (game.duel?.oath) game.duel.brokePosture = true;
      enemy.posture = 0;
      enemy.postureBrokenTimer = enemy.boss || isMassiveEnemy(enemy) ? 0.72 : 0.5;
    }
    enemy.flash = material === "armor" ? 0.2 : 0.15;
    const hasBossPoise = enemy.boss || isMassiveEnemy(enemy);
    const shouldInterrupt = postureBroken || !hasBossPoise || normalized.heavy;
    enemy.hurtTimer = shouldInterrupt
      ? Math.max(enemy.hurtTimer || 0, postureBroken ? enemy.postureBrokenTimer : ENEMY_HURT_DURATION)
      : Math.max(enemy.hurtTimer || 0, 0.07);
    if (shouldInterrupt) {
      enemy.attack = 0;
      enemy.attackHitApplied = false;
    }
    game.shake = Math.max(game.shake, material === "armor" ? 4.8 : 3.8);
    game.hitStop = material === "armor" ? 0.055 : 0.042;
    game.score += 25;
    playAudio("playImpact", material);
    spawnImpactParticles(enemy, material, mode, part);
    if (mode === "side") {
      const direction = normalized.direction || Math.sign(enemy.x - game.side.player.x) || 1;
      const knockback = isMassiveEnemy(enemy)
        ? 12
        : (material === "armor" ? 75 : 125);
      enemy.knockbackVx = direction * knockback;
    } else {
      const p = currentMission().player;
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const length = Math.max(0.01, Math.hypot(dx, dy));
      const force = isMassiveEnemy(enemy)
        ? 0.12
        : (material === "armor" ? 0.7 : 1.15);
      enemy.knockbackX = dx / length * force;
      enemy.knockbackY = dy / length * force;
    }
    if (mode === "side") {
      recordEnemyStimulus(
        enemy,
        game.side.player.x + game.side.player.w / 2,
        "damage",
      );
    } else if (enemy.ai) {
      const p = currentMission().player;
      enemy.ai.lastKnownX = p.x;
      enemy.ai.lastKnownY = p.y;
      enemy.ai.memoryTime = enemy.ai.memoryDuration;
      enemy.ai.previousState = enemy.ai.state;
      enemy.ai.state = "pursue";
      enemy.ai.reason = "damage";
      enemy.ai.stateTime = 0;
    }
    if (enemy.hp <= 0) {
      enemy.dying = true;
      enemy.deathTimer = ENEMY_DEATH_DURATION;
      enemy.hurtTimer = 0;
      enemy.attack = 0;
      if (game.duel) {
        // La première chute libère la ligne de vue, sans arrêter le chrono
        // ni attribuer de récompense de campagne.
        if (currentMission().enemies.some(isEnemyAlive)) {
          playAudio("playPickup");
          return true;
        }
        game.duel.victoryMs = Math.max(1, Math.round(game.duel.elapsed * 1000));
        if (game.duel.oath) game.duel.kept = oathMet(normalized);
        if (game.duel.round + 1 === game.duel.lineup.length) {
          playAudio("playDuel", game.duel.kept === false ? "lost" : "won");
        }
        else playAudio("playPickup");
        return true;
      }
      game.kills += 1;
      game.score += enemy.boss ? 1500 : 180;
      advanceQuestProgress("kill", {
        id: enemy.sourceId,
        aliases: [enemy.rosterId, enemy.profileId, enemy.modularEntry?.id].filter(Boolean),
      });
      const masteryWeaponId = normalized.weaponId
        || (normalized.ranged && game.loadout?.ranged) || game.activeWeaponId;
      const xp = masteryGainForKill(enemy.boss ? 45 : 6);
      if (window.KageSave?.recordEnemyDefeat) {
        window.KageSave.recordEnemyDefeat(enemy.placementId, {
          weaponId: masteryWeaponId, xp,
          kills: game.kills, score: game.score, elapsed: game.elapsed,
          timeByAct: game.timeByAct,
        });
      } else {
        window.KageSave?.recordWeaponMastery?.(masteryWeaponId, xp);
      }
      if (enemy.boss) {
        const defeatedIds = [
          enemy.sourceId,
          enemy.rosterId,
          enemy.profileId,
          enemy.encounterId,
          enemy.modularEntry?.id,
        ].filter(Boolean);
        if (mode === "side") {
          persistBossRuntime(enemy, defeatedIds);
          defeatedIds.forEach((id) => window.KageSave?.markBossDefeated?.(id, true));
        }
        advanceQuestProgress("boss", {
          id: enemy.modularEntry?.id || enemy.profileId || enemy.sourceId,
          aliases: defeatedIds,
          unique: true,
        });
        if (mode === "side") {
          evaluateCampaignObjectives("boss", {
            id: enemy.modularEntry?.id || enemy.profileId || enemy.sourceId,
            aliases: defeatedIds,
          });
        }
        const rewardWeaponId = defeatedIds.includes("giant-02-aka-ushi")
          ? "naginata-lourde"
          : (defeatedIds.includes("06-daimyo-corrupted") ? "06-kegare-kiri" : null);
        const newlyUnlocked = rewardWeaponId
          && !window.KageSave?.isWeaponUnlocked?.(rewardWeaponId);
        if (newlyUnlocked) window.KageSave?.unlockWeapon?.(rewardWeaponId);
        persistRunProgress({ health: game.health });
        const bossName = String(enemy.modularEntry?.name || "LE GARDIEN").toUpperCase();
        const rewardName = newlyUnlocked
          ? String(arsenalWeaponById(rewardWeaponId)?.name || rewardWeaponId).toUpperCase()
          : "";
        const victoryMessage = mode === "side"
          ? `${bossName} TOMBE`
          : `${bossName} TOMBE — PURIFIEZ L'AUTEL`;
        announce(rewardName ? `${victoryMessage} · ${rewardName} DÉBLOQUÉE` : victoryMessage);
      }
      if (mode === "side" && game.side.enemies.every((entry) => !isEnemyAlive(entry))) {
        evaluateCampaignObjectives("clear", { id: game.side.areaId });
      }
    } else if (enemy.boss && mode === "side") {
      persistBossRuntime(enemy);
    }
    return true;
  }

  function attackInsideGuardArc(source = {}) {
    const attacker = source.attacker;
    if (!attacker) return true;
    if (source.mode === "side") {
      const player = game.side.player;
      const attackerCenter = attacker.x + (attacker.w || 0) / 2;
      const playerCenter = player.x + player.w / 2;
      return Math.sign(attackerCenter - playerCenter) === player.facing
        || Math.abs(attackerCenter - playerCenter) < 18;
    }
    const player = currentMission().player;
    const heading = Math.atan2(attacker.y - player.y, attacker.x - player.x);
    return Math.abs(normalizeAngle(heading - player.angle)) <= Math.PI * 0.58;
  }

  function hitRecoil(source, damage) {
    let direction = source.direction || -game.side.player.facing;
    if (game.mode === "fps") {
      const p = currentMission().player;
      const dx = (source.sourceX ?? source.attacker?.x ?? p.x) - p.x;
      const dy = (source.sourceY ?? source.attacker?.y ?? p.y) - p.y;
      direction = dx || dy ? -Math.sin(Math.atan2(dy, dx) - p.angle) : 0;
    }
    return {
      direction,
      strength: source.attackKind === "charge" ? 1 : clamp(damage / 24, 0.4, 1),
      spirit: source.material === "spirit",
    };
  }

  function damagePlayer(amount, source = {}) {
    if (game.invulnerable > 0 || game.engagementGrace > 0 || game.status !== "playing") return false;
    const material = source.material || "flesh";
    const omamori = game.loadout?.omamori || [];
    const cinderCharm = omamori.includes("cendre") || game.loadout?.charm === "omamori-cendre";
    const armorReduction = game.loadout?.armor === "do-maru-voyage" ? 0.88 : 1;
    let incomingDamage = Math.max(0, Number(amount) || 0) * armorReduction * combatRules().damage;
    if (material === "spirit" && cinderCharm) incomingDamage *= 0.72;

    const guarding = isPlayerGuarding() && attackInsideGuardArc(source);
    if (guarding && (game.parryTimer > 0 || source.impactAge >= game.parryExpiredAgo)) {
      const attacker = source.attacker;
      game.perfectParries += 1;
      game.parryExpiredAgo = Infinity;
      game.parryTimer = 0;
      game.counterTimer = PLAYER_COUNTER_WINDOW;
      requestBitmap((game.mode === "fps" ? ensureFpsPlayerAssets() : bitmapAssets.akioModular).counter);
      game.guardTimer = Math.max(game.guardTimer, 0.22);
      game.stamina = Math.min(100, game.stamina + 12);
      game.invulnerable = 0.16;
      game.shake = Math.max(game.shake, 3.5);
      if (attacker) {
        attacker.attack = 0;
        attacker.attackHitApplied = false;
        attacker.attackCooldown = Math.max(attacker.attackCooldown || 0, 0.9);
        attacker.maxPosture = Math.max(20, Number(attacker.maxPosture) || (attacker.boss ? 96 : 36));
        attacker.posture = Math.min(
          attacker.maxPosture,
          (Number(attacker.posture) || 0) + (attacker.boss ? 42 : 58),
        );
        attacker.postureDelay = 1.3;
        if (attacker.posture >= attacker.maxPosture) {
          if (game.duel?.oath) game.duel.brokePosture = true;
          attacker.posture = 0;
          attacker.postureBrokenTimer = attacker.boss ? 0.82 : 0.62;
          attacker.hurtTimer = Math.max(attacker.hurtTimer || 0, attacker.postureBrokenTimer);
        } else if (!attacker.boss) {
          attacker.hurtTimer = Math.max(attacker.hurtTimer || 0, 0.24);
        }
        const passiveEffect = String(currentPlayerWeapon()?.passive?.effect || "");
        if (passiveEffect === "disarm" && !attacker.boss) {
          attacker.attackCooldown = Math.max(attacker.attackCooldown, 2.2);
        }
        if (passiveEffect === "lowHealthRestoreKi" && game.health < 30) {
          game.stamina = Math.min(100, game.stamina + 10);
        }
      }
      playGuardSound("perfect-parry", material);
      announce("PARADE PARFAITE");
      return false;
    }

    if (guarding) {
      const chargeMultiplier = source.attackKind === "charge" ? 1.35 : 1;
      const guardCost = Math.max(6, incomingDamage * 1.25 * chargeMultiplier);
      game.stamina = Math.max(0, game.stamina - guardCost);
      game.playerPosture = Math.min(
        PLAYER_GUARD_POSTURE_MAX,
        game.playerPosture + Math.max(8, Number(source.postureDamage) || incomingDamage * 1.8),
      );
      game.playerPostureDelay = 1.1;
      const guardBroken = game.stamina <= 0 || game.playerPosture >= PLAYER_GUARD_POSTURE_MAX;
      if (!guardBroken) {
        const chipDamage = material === "spirit" ? incomingDamage * 0.18 : incomingDamage * 0.06;
        game.health = Math.max(1, game.health - chipDamage);
        game.invulnerable = 0.14;
        game.recoil = null;
        game.hurtTimer = Math.max(game.hurtTimer, 0.1);
        game.shake = Math.max(game.shake, 2.4);
        playGuardSound("block", material);
        return false;
      }
      game.guardHeld = false;
      game.guardTimer = 0;
      game.parryTimer = 0;
      game.playerPosture = 0;
      game.guardBroken = true;
      game.playerStagger = PLAYER_GUARD_BREAK_DURATION;
      incomingDamage *= 0.62;
      playGuardSound("guard-break", material);
      announce("GARDE BRISEE");
    }

    game.health = Math.max(0, game.health - incomingDamage);
    applyContaminationFromHit(incomingDamage, {
      ...source,
      material,
    });
    game.invulnerable = PLAYER_HURT_DURATION;
    game.recoil = hitRecoil(source, incomingDamage);
    game.hurtTimer = game.guardBroken ? 0 : PLAYER_HURT_DURATION;
    game.playerStagger = Math.max(game.playerStagger, 0.24);
    interruptPlayerAction();
    game.counterTimer = 0;
    game.attackTimer = 0;
    game.rangedViewTimer = 0;
    game.shake = 8;
    playAudio("playPlayerHurt");
    if (source.mode === "side") {
      const p = game.side.player;
      p.vx = (source.direction || -p.facing || -1) * 125;
      p.vy = -105;
      p.grounded = false;
    }
    dom.damage.classList.remove("hit");
    void dom.damage.offsetWidth;
    dom.damage.classList.add("hit");
    if (game.health <= 0) {
      game.status = "dying";
      game.deathTimer = PLAYER_DEATH_DURATION;
      game.hurtTimer = 0;
      clearHeldControls();
      document.body.dataset.state = "dying";
      document.exitPointerLock?.();
    }
    return true;
  }

  function applyOptionalFpsReward(mission) {
    const reward = mission.reward || {};
    const score = Math.max(0, Number(reward.score) || 0);
    const health = Math.max(0, Number(reward.health) || 0);
    const ammo = Math.max(0, Number(reward.ammo) || 0);
    const rangedWeapon = currentRangedWeapon();
    const ammoType = rangedAmmoType(rangedWeapon);
    game.score += score;
    game.health = Math.min(100, game.health + health);
    changeAmmo(ammo, rangedWeapon);

    try {
      const profile = window.KageSave?.load?.();
      if (profile) {
        profile.secrets = profile.secrets || {};
        profile.secrets[mission.secretId] = true;
        profile.currencies = profile.currencies || {};
        for (const [currencyId, amount] of Object.entries(reward.currencies || {})) {
          profile.currencies[currencyId] = Math.max(
            0,
            Number(profile.currencies[currencyId] || 0) + Math.max(0, Number(amount) || 0),
          );
        }
        profile.ammo = {
          ...profile.ammo,
          [ammoType]: game.ammoByType[ammoType],
        };
        if (reward.unlockWeapon) {
          profile.unlocks = profile.unlocks || {};
          profile.unlocks.weapons = Array.isArray(profile.unlocks.weapons)
            ? profile.unlocks.weapons
            : [];
          if (!profile.unlocks.weapons.includes(reward.unlockWeapon)) {
            profile.unlocks.weapons.push(reward.unlockWeapon);
          }
        }
        window.KageSave.save(profile);
      }
    } catch (_) {
      // Hors stockage persistant, la récompense reste active pour la session.
    }

    persistRunProgress({
      health: game.health,
      seals: game.seals,
      areaId: game.side.areaId,
    });
  }

  // Le premier habitant de chaque lieu tient le courrier ou la boutique.
  // Les autres ont leurs propres souvenirs, y compris après un changement d'acte.
  const MAIL_FEE = 80;
  // Ne jamais débiter un lot que la normalisation du profil écrêterait.
  const MARKET_LOTS = [
    { key: "supplies", label: "1 provision", price: 80, full: p => p.hub.supplies >= 9999 },
    { key: "tamahagane", label: "1 tamahagane", price: 160, full: p => p.currencies.tamahagane >= 999999 },
  ];

  function travelJournal(decisions) {
    function stop(id) {
      const [name] = Object.values(TRAVELLERS[id])[0];
      return name + " · " + (sideAreaById(id)?.label || id);
    }
    return ROAD_MAIL.map(({ from, to, item }, i) => {
      const shop = ROAD_SHOPS[i];
      return {
        item, from: stop(from), to: stop(to), fee: MAIL_FEE,
        state: decisions["mail:" + from], market: stop(shop),
        sold: Boolean(decisions["lot:" + shop]),
      };
    });
  }

  function nearbyTraveller() {
    const side = game.side;
    const p = side.player;
    if (game.mode !== "side" || game.pendingTravel || game.transition > 0.05 || game.duel
        || side.activeEncounterId || !p.grounded || game.attackTimer || game.rangedViewTimer
        || game.hurtTimer || game.dodgeTimer || game.playerStagger) return null;
    const x = p.x + p.w / 2;
    return side.roadside.find(a => a.person && Math.abs(a.x - x) <= 56
      && Math.abs(a.y - (p.y + p.h)) <= 10 && !sideStrikeBlocked(x, a.x));
  }

  function travellerInDanger(actor) {
    return game.side.enemies.some(e => isEnemyAlive(e) && !sideStrikeBlocked(actor.x, e.x + e.w / 2)
      && (Math.abs(e.x + e.w / 2 - actor.x) < 105 || e.attack > 0 || e.ai?.state === "pursue"));
  }

  function travellerPrompt(actor) {
    return travellerInDanger(actor) ? "Hors combat uniquement" : "E · Parler à " + actor.person[0];
  }

  function leaveTraveller() {
    if (game.status !== "encounter") return;
    game.status = "playing";
    game.traveller = null;
    document.body.dataset.state = "playing";
    lastTime = performance.now();
    showOnly(null);
    // Exiger le relâchement du bouton de validation avant de reprendre le combat.
    clearHeldControls();
    canvas.focus();
    updateHud();
  }

  function speakToTraveller(actor) {
    if (travellerInDanger(actor)) {
      announce("REVIENS APRÈS LE COMBAT");
      return;
    }
    const p = game.side.player;
    actor.facing = Math.sign(p.x + p.w / 2 - actor.x) || actor.facing;
    actor.walking = false;
    p.facing = -actor.facing;
    p.vx = 0;
    requestBitmap(bitmapAssets.akioModular.stow);
    game.traveller = actor;
    game.status = "encounter";
    document.body.dataset.state = "encounter";
    showOnly(dom.encounter);
    exchangeWithTraveller();
  }

  // Relire la décision à chaque validation. La remise et son paiement font
  // l'objet d'une seule écriture, même en cas de double clic ou de reprise.
  function exchangeWithTraveller(action) {
    const actor = game.traveller;
    if (game.status !== "encounter" || !actor || !game.side.roadside.includes(actor)) return;
    const area = currentSideArea();
    const id = area.id;
    const [name, role, first, again] = actor.person;
    const main = actor.person === Object.values(TRAVELLERS[id])[0];
    const profile = window.KageSave.load();
    const choices = profile.decisions;
    const metKey = "met:" + id + ":" + actor.kind;
    const met = choices[metKey] === true;
    let line = met ? again : first;
    let note = met ? "Retrouvailles" : "Première rencontre";
    const offers = [];
    let changed = false;
    if (main && ROAD_SHOPS.includes(id)) {
      const key = "lot:" + id;
      const lot = MARKET_LOTS.find(l => l.key === action);
      if (!choices[key] && lot && !lot.full(profile) && profile.currencies.mon >= lot.price) {
        profile.currencies.mon -= lot.price;
        if (lot.key === "supplies") profile.hub.supplies++;
        else profile.currencies.tamahagane++;
        choices[key] = lot.key;
        changed = true;
      }
      if (choices[key]) {
        line = again;
        note = (changed ? "Achat enregistré" : "Stock épuisé") + " · "
          + (MARKET_LOTS.find(l => l.key === choices[key])?.label || "Lot déjà retiré");
      } else {
        note = "Un seul lot au choix pour toute la chronique.";
        for (const offer of MARKET_LOTS) {
          const full = offer.full(profile);
          const label = offer.label + " · " + (full ? "Maximum" : offer.price + " mon");
          offers.push([offer.key, label, full || profile.currencies.mon < offer.price]);
        }
        if (MARKET_LOTS.every(l => l.full(profile))) note = "Réserves pleines. Le lot reste de côté.";
        else if (offers.every(o => o[2])) note = "Pas assez de mon. Reviens avec la paie d’une livraison.";
      }
    } else if (main) {
      const mail = ROAD_MAIL.find(m => m.from === id || m.to === id);
      if (mail) {
        const key = "mail:" + mail.from;
        const sender = id === mail.from;
        if (sender && action === "take" && !choices[key]) {
          choices[key] = "carrying";
          changed = true;
        }
        const fullPurse = profile.currencies.mon > 9999999 - MAIL_FEE;
        if (!sender && action === "give" && choices[key] === "carrying" && !fullPurse) {
          choices[key] = "delivered";
          profile.currencies.mon += MAIL_FEE;
          changed = true;
        }
        if (choices[key] === "delivered") {
          line = sender ? mail.thanks : mail.reply;
          note = mail.item + " · Livraison terminée" + (changed ? " · +" + MAIL_FEE + " mon" : "");
        } else if (sender) {
          const [recipient] = Object.values(TRAVELLERS[mail.to])[0];
          const carried = choices[key] === "carrying";
          line = carried ? again : first;
          note = (carried ? "En route vers " : "Livrer à ") + recipient + " · " + sideAreaById(mail.to).label;
          if (!carried) offers.push(["take", "Accepter · " + MAIL_FEE + " mon à l’arrivée"]);
        } else if (choices[key] === "carrying") {
          line = first;
          note = fullPurse ? "Bourse pleine. Fais de la place pour la récompense." : mail.item + " · Destinataire trouvé";
          offers.push(["give", "Remettre · +" + MAIL_FEE + " mon", fullPurse]);
        }
      }
    }
    if (!changed && game.sceneryFires.size && area.props.some(p => game.sceneryFires.has(p.id)
        && Math.abs(sceneryX(p) - actor.x) < 132 && !sideStrikeBlocked(sceneryX(p), actor.x))) {
      line = "Au feu ! Éloigne-toi des braises ! " + line;
    }
    if (!met || changed) {
      choices[metKey] = true;
      window.KageSave.save(profile);
      if (changed) playAudio("playPickup");
    }
    if (window.KageSave.storageStatus().fallback) note += " · Sauvegarde limitée à cette session";
    const el = key => document.getElementById("encounter-" + key);
    el("place").textContent = area.label;
    el("purse").textContent = profile.currencies.mon + " MON";
    el("name").textContent = name + " · " + role;
    el("line").textContent = "«\u00a0" + line + "\u00a0»";
    el("note").textContent = note;
    const buttons = [el("accept"), el("alt")];
    buttons.forEach((button, i) => {
      const offer = offers[i];
      button.hidden = !offer;
      button.disabled = !offer || Boolean(offer[2]);
      button.textContent = offer?.[1] || "";
      button.onclick = offer ? () => exchangeWithTraveller(offer[0]) : null;
    });
    el("close").onclick = leaveTraveller;
    const focus = buttons.find(b => !b.disabled) || el("close");
    focus.focus({ preventScroll: true });
    dom.encounter.firstElementChild.scrollTop = 0;
  }

  function interact() {
    // Une seconde interaction sur le seuil de départ pourrait charger son
    // intérieur FPS pendant que la sauvegarde bascule sur le foyer d'arrivée.
    if (game.status !== "playing" || (game.pendingTravel && !game.pendingTravel.swapped)) return;
    if (game.duel) return finishDuel("left");
    if (game.mode === "side") {
      const portal = nearestSidePortal();
      if (!portal) {
        const traveller = nearbyTraveller();
        if (traveller) return speakToTraveller(traveller);
        announce("APPROCHEZ-VOUS DE L'ENTRÉE");
        return;
      }
      const portalType = portal.type
        || (fpsMissionIndexForPortal(portal) !== null ? "fps" : "side");
      if (portalType === "objective") {
        interactCampaignObjectiveTarget(portal);
      } else if (["side", "return", "warp"].includes(portalType)) {
        const lockMessage = sidePortalLockMessage(portal);
        if (lockMessage) {
          announce(lockMessage);
          return;
        }
        if (!confirmSidePortal(portal)) return;
        queueSideTravel(
          portal.destination,
          portalType === "return"
            ? "RETOUR AU PLAN PRÉCÉDENT"
            : (portalType === "warp" ? "TRAVERSÉE DE LA FAILLE TEMPORELLE" : "PASSAGE EN PROFONDEUR"),
        );
      } else if (portalType === "ending") {
        const lockMessage = sidePortalLockMessage(portal);
        if (lockMessage) {
          announce(lockMessage);
          return;
        }
        if (!confirmSidePortal(portal)) return;
        finishGame(true);
      } else if (portalType === "fps" && fpsMissionIndexForPortal(portal) !== null) {
        enterFps(fpsMissionIndexForPortal(portal), false);
      } else if (portalType === "fps") {
        announce("CET INTÉRIEUR SERA OUVERT PAR UNE MISSION SECONDAIRE");
      } else {
        announce("CE PASSAGE EST ENCORE CONDAMNÉ");
      }
      return;
    }
    const mission = currentMission();
    const remaining = mission.rescue ? 0 : mission.enemies.filter(isEnemyAlive).length;
    if (mission.rescue) {
      const [x, y] = mission.definition.start;
      if (Math.hypot(mission.player.x - x, mission.player.y - y) < 1 && lineOfSight(mission, mission.player.x, mission.player.y, x, y)) {
        returnToSide(false);
        return;
      }
      if (!mission.purified && lanternCount(mission) < mission.lanterns.length) {
        announce("RETROUVEZ LES DEUX LANTERNES · REPÈRES ROSES");
        return;
      }
    }
    const distance = Math.hypot(mission.player.x - mission.altar.x, mission.player.y - mission.altar.y);
    if (distance > 1.35 || !lineOfSight(mission, mission.player.x, mission.player.y, mission.altar.x, mission.altar.y)) {
      announce(remaining ? `${remaining} INFECTÉ${remaining > 1 ? "S" : ""} RÔDE${remaining > 1 ? "NT" : ""} ENCORE` : "APPROCHEZ L'AUTEL");
      return;
    }
    if (remaining) {
      // L'autel révèle la position à l'instant de l'appel. Les marques ne
      // suivent pas les ennemis qui se déplacent ensuite dans les couloirs.
      mission.echoes = mission.enemies.filter(isEnemyAlive).map(enemy =>
        ({ enemy, x: enemy.x, y: enemy.y }));
      performInteraction("echo");
      playAudio("playObjectiveCue", "echo");
      announce("L’AUTEL RÉSISTE · ÉCHOS ROUGES SUR LE PLAN");
      return;
    }
    if (mission.purified) {
      if (mission.campaignMission) {
        returnFromCampaignFps(false);
        announce(mission.alreadyPurifiedAnnouncement || "FOYER DE CAMPAGNE DEJA PURIFIE");
        return;
      }
      returnToSide(false);
      announce(mission.alreadyPurifiedAnnouncement || "FOYER DÉJÀ PURIFIÉ");
      return;
    }
    if (!mission.purified) {
      mission.purified = true;
      evaluateCampaignObjectives("purify", { id: mission.id });
      if (mission.campaignMission) {
        applyOptionalFpsReward(mission);
        playAudio("playPickup");
        setMusicState("purified", 0.5);
        persistRunProgress({
          areaId: mission.returnAreaId || mission.sourceAreaId || game.side.areaId,
          spawnId: mission.returnSpawnId || "campaignFpsReturn",
          health: game.health,
          seals: game.seals,
        });
        returnFromCampaignFps(true);
        announce(mission.completionAnnouncement || "FOYER DE CAMPAGNE PURIFIE");
        return;
      }
      if (mission.optional) {
        if (mission.rescue) {
          // L’autel dissipe les poursuivants sans attribuer de victoires.
          for (const enemy of mission.enemies) {
            enemy.dead = true;
            enemy.dying = false;
            enemy.hp = 0;
          }
        }
        applyOptionalFpsReward(mission);
        playAudio("playPickup");
        setMusicState("purified", 0.38);
        returnToSide(true);
        announce(mission.completionAnnouncement || "MISSION SECONDAIRE PURIFIÉE");
        return;
      }
      game.seals += 1;
      game.score += 1000;
      playAudio("playPickup");
      setMusicState("purified", 0.38);
      if (game.fps.current === 0) {
        game.chapter = 1;
        if (!setCurrentSideArea("kurokawa-main-street", "fpsReturn", true)) {
          prepareSideChapter(1);
        }
        applyRosterToGame(game);
        changeAmmo(3);
        persistAmmoMap();
        game.health = Math.min(100, game.health + 18);
        persistRunProgress({
          chapter: 1,
          areaId: game.side.areaId,
          spawnId: "fpsReturn",
          health: game.health,
          seals: game.seals,
        });
        returnToSide(true);
        announce("PREMIER SCEAU POSÉ — PASSEZ PAR LES RUELLES ET LE MARCHÉ");
      } else {
        persistRunProgress({
          completed: false,
          started: true,
          chapter: 1,
          areaId: "castle-donjon",
          spawnId: "fpsReturn",
          health: game.health,
          seals: game.seals,
        });
        returnToSide(true);
        announce("DAIMYŌ VAINCU — LA FAILLE DU YOMI S'OUVRE AU-DELÀ DU DONJON");
      }
    }
  }

  function switchMode() {
    if (game.duel && game.status === "playing") return finishDuel("left");
    if (game.status !== "playing" || game.transition > 0.25) return;
    if (game.mode === "side") {
      if (nearestSidePortal()) interact();
      else announce("APPROCHEZ D'UNE ENTRÉE ET APPUYEZ SUR E");
      return;
    }
    if (!currentMission().purified && !currentMission().rescue) {
      announce("SCELLEZ LE FOYER AVANT DE REPARTIR");
      return;
    }
    if (currentMission().campaignMission) {
      returnFromCampaignFps(false);
      return;
    }
    returnToSide(false);
  }

  function enterFps(index, automatic) {
    if (game.status !== "playing") return;
    ensureFpsPlayerAssets();
    stopActionsForTravel();
    game.side.player.vx = 0;
    game.side.player.vy = 0;
    game.fps.current = clamp(
      Math.floor(Number(index) || 0),
      0,
      Math.max(0, game.fps.missions.length - 1),
    );
    const def = currentMission().definition;
    const mission = currentMission();
    mission.stride = 0;
    mission.walking = false;
    mission.walkDistance = 0;
    if (mission.rescue) {
      // Un garde ayant suivi le joueur jusqu’au seuil ne doit pas bloquer
      // le retour. Les ennemis déjà vaincus ne réapparaissent pas.
      mission.enemies.forEach((enemy, slot) => {
        if (!isEnemyAlive(enemy)) return;
        const [x, y] = def.enemies[slot];
        Object.assign(enemy, { x, y, attack: 0, knockbackX: 0, knockbackY: 0,
          ai: createFpsEnemyAi(x, y, slot, false) });
      });
      const [x, y, angle] = def.start;
      Object.assign(mission.player, { x, y, angle });
    }
    if (mission.campaignMission) {
      mission.returnAreaId = game.side.areaId || mission.sourceAreaId;
      mission.returnSpawnId = def.returnSpawnId || mission.returnSpawnId || "campaignFpsReturn";
    }
    game.mode = "fps";
    prepareWeaponSwap();
    game.invulnerable = Math.max(game.invulnerable, 2.2);
    game.transition = 0.85;
    game.transitionLabel = automatic ? "LE VOILE DE YOMI SE DÉCHIRE" : "REGARD DE L'OMBRE";
    document.body.classList.add("fps-mode");
    if (game.duel) playAudio("playDuel", "start");
    else playAudio("playTransition", "fps");
    setMusicState(def.musicState || "yomi", Number(def.musicIntensity) || 0.54);
    const allCollected = mission.rescue && lanternCount(mission) === mission.lanterns.length;
    announce(
      mission.purified
        ? (mission.alreadyPurifiedAnnouncement || `${mission.label} — FOYER DÉJÀ PURIFIÉ`)
        : allCollected ? "DEUX LANTERNES · REJOIGNEZ L’AUTEL"
          : (def.announcement || `${mission.label} — PURIFIEZ LE FOYER`),
    );
    if (canvas.requestPointerLock && matchMedia("(pointer: fine)").matches) {
      canvas.requestPointerLock()?.catch?.(() => {});
    }
  }

  function returnToSide(automatic) {
    stopActionsForTravel();
    game.mode = "side";
    game.invulnerable = Math.max(game.invulnerable, 1);
    game.side.player.vx = 0;
    game.side.player.vy = 0;
    game.transition = 0.85;
    game.transitionLabel = automatic ? "LE MONDE DES VIVANTS VOUS RAPPELLE" : "PAS DE CÔTÉ";
    document.body.classList.remove("fps-mode");
    document.exitPointerLock?.();
    playAudio("playTransition", "2d");
    const music = sideMusicState();
    setMusicState(music.state, music.intensity);
  }

  function returnFromCampaignFps(automatic) {
    const mission = currentMission();
    const areaId = mission.returnAreaId || mission.sourceAreaId || game.side.areaId;
    const spawnId = mission.returnSpawnId || "campaignFpsReturn";
    if (areaId && sideAreaById(areaId)) {
      setCurrentSideArea(areaId, spawnId, true);
    }
    returnToSide(automatic);
  }

  function finishGame(victory) {
    if (game.duel) return finishDuel("lost");
    if (!victory) persistRunTime();
    game.status = "ended";
    document.body.dataset.state = "ended";
    document.exitPointerLock?.();
    dom.end.classList.add("active");
    dom.end.setAttribute?.("aria-hidden", "false");
    const hours = Math.floor(game.elapsed / 3600);
    const minutes = Math.floor(game.elapsed / 60) % 60;
    const seconds = Math.floor(game.elapsed % 60).toString().padStart(2, "0");
    const rank = victory
      ? (
          game.health >= 70
            && game.kills >= 40
            && game.elapsed < CAMPAIGN_RANK_S_MAX_SECONDS
            ? "S"
            : (game.health >= 35 && game.kills >= 24 ? "A" : "B")
        )
      : "—";
    dom.endGlyph.textContent = victory ? "勝" : "滅";
    dom.endKicker.textContent = victory ? "MISSION ACCOMPLIE" : "LE SANG RETOURNE À LA TERRE";
    const finalCampaignAreaId = window.KageLevels?.campaignRuntime?.finalAreaId
      || "cyber-shogun-core";
    const temporalEnding = victory && [
      finalCampaignAreaId,
      "cyber-shogun-core",
      "neo-edo-cyber-rift",
    ].includes(game.side.areaId);
    dom.endTitle.textContent = victory
      ? (temporalEnding ? "LA FAILLE SE REFERME SUR NEO-EDO" : "L'AUBE REVIENT SUR KUROKAWA")
      : "L'OMBRE VOUS A DÉVORÉ";
    dom.endMessage.textContent = victory
      ? (
        temporalEnding
          ? "Akio renvoie l'ombre vers le Yomi. Le Japon respire à travers les siècles."
          : "Les morts reposent. Pour cette nuit."
      )
      : "Le shogun attendra un samouraï qui ne reviendra jamais.";
    dom.endKills.textContent = game.kills;
    dom.endTime.textContent = (hours ? hours + ":" : "") + `${minutes.toString().padStart(2, "0")}:${seconds}`;
    dom.endRank.textContent = rank;
    const summary = document.getElementById("end-completion");
    if (summary) {
      const { overall, story, checkpoints, legacy, zones, seals, contracts,
        optional, fragments, weapons, caches, rescues, lanterns } = chronicleProgress(
        window.KageSave?.load?.() || {}, campaignActs(),
      );
      const ratio = entry => `${entry.done}/${entry.total}`;
      summary.textContent = [
        `Chronique ${overall.percent} % · Foyers ${ratio(checkpoints)} · Sceaux anciens ${ratio(legacy)}`,
        `Route ${story.percent} % · Zones ${ratio(zones)} · Sceaux ${ratio(seals)}`,
        `Contrats ${ratio(contracts)} · Fragments ${ratio(fragments)} · Caches FPS ${ratio(caches)}`,
        `Intérieurs secrets ${ratio(optional)} · Arsenal ${ratio(weapons)}`,
        `Sauvetages bonus ${ratio(rescues)} · Lanternes ${ratio(lanterns)}`,
      ].join("\n");
    }
    if (victory) {
      persistRunProgress({
        completed: true,
        started: true,
        health: game.health,
        seals: game.seals,
      });
      window.KageSave?.markBossDefeated?.("06-daimyo-corrupted", true);
      setMusicState("purified", 1);
    } else {
      setMusicState("title", 0.16);
    }
    const canExplore = refreshContinueState() && victory;
    if (dom.endRestart) {
      dom.endRestart.textContent = canExplore ? "POURSUIVRE L’EXPLORATION"
        : victory ? "NOUVELLE CHRONIQUE" : "REPRENDRE AU DERNIER FOYER";
      dom.endRestart.dataset.action = canExplore ? "continue" : victory ? "new-game" : "restart";
    }
    playAudio(victory ? "playVictory" : "playDefeat");
  }

  function currentMission() {
    return game.fps.missions[game.fps.current];
  }

  function updateParticles(particles, dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= p.drag ?? 1;
      p.vy *= p.drag ?? 1;
      p.vy += (p.gravity ?? (p.screen ? 0 : 150)) * dt;
      if (p.kind === "splinter" && !p.screen && p.y >= SIDE_GROUND_Y - 2) {
        p.y = SIDE_GROUND_Y - 2;
        p.vy *= -0.25;
        p.vx *= 0.58;
      }
      p.life -= dt;
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
  }

  function draw() {
    // Les menus plein écran masquent le monde. Garder la dernière image
    // et éviter de charger une zone avant le choix du joueur.
    if (game.status === "title" || game.status === "briefing"
        || game.status === "campaign" || game.status === "loadout") return;
    ctx.save();
    const effectiveShake = game.status !== "paused" && game.status !== "encounter"
      && game.settings?.screenShake !== false && !game.settings?.reducedMotion
      ? game.shake
      : 0;
    const shakeX = effectiveShake ? Math.round((Math.random() - 0.5) * effectiveShake) : 0;
    const shakeY = effectiveShake ? Math.round((Math.random() - 0.5) * effectiveShake) : 0;
    ctx.translate(shakeX, shakeY);
    if (game.mode === "side") drawSide();
    else drawFps();
    ctx.restore();
    if (game.transition > 0) drawTransition();
  }

  // Marge d'environ 0,7 s au sprint. Tester l'intervalle entier, car les
  // grandes façades peuvent commencer bien avant le bord gauche de la vue.
  function nearSideViewport(left, width) {
    const camera = Math.floor(game.side.cameraX);
    return left + width >= camera - 128 && left <= camera + W + 128;
  }

  function drawSide() {
    const side = game.side;
    const cam = Math.floor(side.cameraX);
    const scene = previewEnvironmentIndex == null ? currentSideArea()?.scenery : null;
    drawSideBackdrop(cam, scene);
    if (scene && !game.settings?.reducedMotion) currentAtmosphere()?.rear(ctx, cam);

    ctx.save();
    ctx.translate(-cam, 0);
    const props = currentWorldProps();
    sideEmitters = scene && activeRenderer() ? [] : null;
    drawVillage(side, props);
    drawRoadsideLife(side);
    drawSideEntranceWorld();
    drawActiveSideEncounterBarriers(props);
    drawSideDepthScene(side, props);
    for (const projectile of side.projectiles) drawPlayerProjectile(projectile);
    if (sideEmitters) {
      // La lumière porte sur le monde. Les repères de jeu restent au-dessus.
      ctx.translate(cam, 0);
      drawPuddles(cam);
      drawSideLight(cam, scene);
      ctx.translate(-cam, 0);
    }
    const rescue = currentSideArea()?.portals?.find(p => p.rescue);
    if (rescue && nearSideViewport(rescue.x - 105, 210)) {
      drawRescueLights(rescue, fpsMissionById(rescue.mission).purified, true);
    }
    drawCheckpointSignal(cam);
    if (scene && side.guide?.target) drawHearthGuide(side.guide);
    // Les indicateurs d'interaction de la cloche du marché recouvraient
    // la charge d'Aka-Ushi, en particulier sur les écrans compacts.
    const bossWarning = side.enemies.some(e => e.boss && isEnemyAlive(e)
      && ((e.attack > 0 && !e.attackHitApplied && e.bossStrike) || e.weakPointTimer > 0)
      && nearSideViewport(e.x, e.w));
    if (!bossWarning) drawSideObjectiveTargetMarkers();
    drawWorldParticles(side.particles);
    for (const enemy of side.enemies) {
      if (enemy.boss && enemy.attack > 0 && !enemy.attackHitApplied && isEnemyAlive(enemy)) {
        drawSideBossWindup(enemy);
      } else if (enemy.weakPointTimer > 0 && isEnemyAlive(enemy)) {
        drawSideWeakPoint(enemy);
      }
    }
    ctx.restore();

    if (scene) sideSceneryStrips(scene).verge?.(cam);
    if (scene && !game.settings?.reducedMotion) currentAtmosphere()?.front(ctx, cam);
    if (!bossWarning) drawSideEntrancePrompt(cam);
    drawSideMiniMap();
    drawHitConfirm(cam);
    if (bossWarning) return;
    const objectivePortal = currentSideObjectivePortal();
    const gateX = objectivePortal.x;
    const sx = gateX - cam;
    const nearObjective = sidePortalDistance(objectivePortal)
      <= (objectivePortal.interactionRange || 52);
    if (sx > 20 && sx < W - 20 && !nearObjective) {
      ctx.fillStyle = "#f0d9a4";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      const labelY = nearestSidePortal() ? 132 : 94;
      const bob = game.settings?.reducedMotion ? 0 : Math.sin(game.elapsed * 5) * 3;
      ctx.fillText("▼ OBJECTIF", clamp(sx, 36, W - 36), labelY + bob);
    }
  }

  const touchDisplay = window.matchMedia?.("(pointer: coarse)");
  const compactMap = window.matchMedia?.("(pointer: coarse), (max-width: 760px), (max-height: 520px)");
  const portraitMap = window.matchMedia?.("(max-width: 520px) and (orientation: portrait)");

  function mapPanel(x, y, width, height) {
    ctx.save();
    // La carte reste lisible pendant les secousses de l'écran.
    ctx.setTransform(RENDER_SCALE_X, 0, 0, RENDER_SCALE_Y, 0, 0);
    ctx.translate(x, y);
    if (portraitMap?.matches) ctx.scale(1.5, 1.5);
    ctx.fillStyle = "rgba(6, 9, 15, .92)";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#897352";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  }

  function mapDiamond(x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 1, y - 3, 2, 6);
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillRect(x - 3, y - 1, 6, 2);
  }

  function drawSideMiniMap() {
    const area = currentSideArea();
    if (!area) return;
    const side = game.side;
    const playerX = side.player.x + side.player.w / 2;
    const route = window.KageLevels.campaignRuntime?.linearRoute || [];
    const ordinal = route.indexOf(area.id) + 1;
    const portals = currentSidePortals();
    const objective = area.objectives?.[0];
    const checkpoint = area.checkpoints?.[0];
    const reached = checkpoint && game.consumedCheckpointIds.has(checkpoint.id);
    const progress = objective?.completionMethod === "manual-targets"
      ? campaignObjectiveProgress(objective) : null;
    const targets = portals.filter((portal) => portal.type === "objective"
      && !progress?.interactedTargetIds.includes(portal.objectiveTargetId));
    const threats = side.enemies.filter(isEnemyAlive);
    const boss = objective?.targetEnemyId && threats.find((enemy) => enemy.rosterId === objective.targetEnemyId);
    const foyer = portals.find((portal) => portal.campaignMission
      && !game.fps.missions[fpsMissionIndexForPortal(portal)]?.purified);
    let target = portals.find((portal) => portal.id === area.objectivePortalId);
    let label = target?.type === "ending" ? "FAILLE" : "SORTIE";
    if (objective?.completionMethod === "checkpoint-reach" && checkpoint && !reached) {
      label = "FOYER";
      target = checkpoint;
    } else if (boss) {
      label = "BOSS";
      target = boss;
    } else if (threats.length && (!targets.length || targets[0].requiresAreaClear)) {
      label = threats.length === 1 ? "1 MENACE" : threats.length + " MENACES";
      target = threats.reduce((near, enemy) =>
        Math.abs(playerX - near.x) < Math.abs(playerX - enemy.x) ? near : enemy);
    } else if (targets.length) {
      target = targets[0];
      label = progress?.target > 1 ? `CIBLE ${progress.progress + 1}/${progress.target}` : "CIBLE";
    } else if (foyer) {
      target = foyer;
      label = "SCEAU FPS";
    }

    // Profil de la zone sous la ligne de sol. Sur téléphone, centrer entre
    // les deux groupes tactiles, en tenant compte de leur largeur différente.
    const width = 176;
    const offset = compactMap?.matches && !portraitMap?.matches
      ? (document.body.classList.contains("leftHanded") ? 29 : -29) : 0;
    const displayedWidth = portraitMap?.matches ? width * 1.5 : width;
    mapPanel((W - displayedWidth) / 2 + offset, SIDE_GROUND_Y + 1, width, 35);
    const mapX = (x) => 7 + Math.round(clamp(x / side.width, 0, 1) * (width - 14));
    const mapY = (y) => 25 - Math.round(clamp((SIDE_GROUND_Y - y) / 11, 0, 8));
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#ebdec7";
    ctx.textAlign = "left";
    ctx.fillText(ordinal ? `ZONE ${ordinal}/${route.length}` : "ZONE", 6, 11);
    if (target) {
      const delta = target.x - playerX;
      const near = Math.abs(delta) <= (target.interactionRange || 34);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffd071";
      ctx.fillText(near ? label : delta < 0 ? "◂ " + label : label + " ▸", width - 6, 11);
    }
    ctx.fillStyle = "#3e4146";
    ctx.fillRect(mapX(side.cameraX), 14, mapX(side.cameraX + W) - mapX(side.cameraX), 13);
    ctx.fillStyle = "#ad9781";
    ctx.fillRect(7, 25, width - 14, 1);
    for (const surface of currentSidePlatforms()) {
      if (surface.hearth) ctx.fillStyle = "#69ebda";
      ctx.fillRect(mapX(surface.x), mapY(surface.y), Math.max(2, mapX(surface.x + surface.w) - mapX(surface.x)), 2);
    }
    if (side.guide?.target) mapDiamond(mapX(side.guide.target.x), 18, "#75efdf");
    for (const portal of portals) {
      if (portal.rescue) {
        mapDiamond(mapX(portal.x), mapY(portal.floorY) - 2, fpsMissionById(portal.mission).purified ? "#78ebcd" : "#ffd071");
        continue;
      }
      if (portal.hideWorldPortal || portal.type === "objective" || portal.optional || portal.secretId) continue;
      const x = mapX(portal.x);
      ctx.fillStyle = portal.type === "fps" ? "#c29aff" : "#e0d6bc";
      ctx.fillRect(x - 3, 20, 6, 1);
      ctx.fillRect(x - 2, 21, 1, 4);
      ctx.fillRect(x + 1, 21, 1, 4);
    }
    if (checkpoint) {
      ctx.fillStyle = reached ? "#80dcc4" : "#f0cf96";
      ctx.fillRect(mapX(checkpoint.x) - 1, 23, 2, 5);
    }
    for (const portal of targets) {
      ctx.fillStyle = "#ffd071";
      ctx.fillRect(mapX(portal.x) - 1, 28, 2, 2);
    }
    if (target) mapDiamond(mapX(target.x), 30, "#ffd071");
    const x = mapX(playerX);
    const y = mapY(side.player.y + side.player.h);
    ctx.fillStyle = "#092027";
    ctx.fillRect(x - 4, y - 6, 8, 6);
    ctx.fillStyle = "#76f7ef";
    ctx.fillRect(x - 3, y - 5, 6, 2);
    ctx.fillRect(x - 2, y - 3, 4, 2);
    ctx.fillRect(x - 1, y - 1, 2, 1);
    ctx.restore();
  }

  // Pixels du sprite visible. Seules les baies transparentes percées dans
  // un mur ont un fond (largeur, hauteur, décalage depuis le centre).
  // Les portiques à cordes et les tourniquets laissent voir la rue.
  const SIDE_DOOR_ART = {
    "passage-ruelle": { width: 104, opening: [38, 84] },
    "porte-minka": { width: 104 },
    "entree-machiya-noren": { width: 108 },
    "porte-kura": { width: 100 },
    "porte-palissade": { width: 100, opening: [44, 80] },
    "porte-laquee": { width: 112 },
    "porte-chateau": { width: 116 },
    "porte-sanctuaire": { width: 112, opening: [50, 78, -5] },
    "yomi-cave-arch": { width: 148 },
    "trappe-cave": { width: 104 },
    "metro-entrance": { width: 138, bar: 114 },
    "transit-access-gate": { width: 144 },
    "route-torii": { width: 116, bar: 72, opening: [62, 68] },
    "rope-ward-gate": { width: 120, bar: 100 },
    "petit-torii": { width: 112, bar: 72, opening: [62, 70] },
    "route-rizieres": { width: 136, opening: [68, 68] },
    "faille-moderne": { width: 136 },
    "faille-cyber": { width: 144 },
  };

  function sideDoorArt(portal) {
    return SIDE_DOOR_ART[portal.visual || "passage-ruelle"] || { width: 88 };
  }

  // Les anciens raccourcis partagent parfois le même pan de mur qu'une
  // porte de la campagne. Conserver les deux axes d'interaction et ne
  // remplacer que le raccourci par un portillon à taille humaine.
  function shortcutGateWidth(portal, portals) {
    if (!game.campaignCompatibilityMode || !isLegacyCampaignShortcut(portal)) return 0;
    const half = sideDoorArt(portal).width / 2;
    let space = half;
    for (const other of portals) {
      if (other === portal || other.hideWorldPortal || other.rescue) continue;
      space = Math.min(space, Math.abs(portal.x - other.x) - sideDoorArt(other).width / 2);
    }
    return space < half ? clamp(2 * Math.floor(space - 4), 30, 64) : 0;
  }

  function drawShortcutGate(portal, width) {
    const metal = currentSideArea().actOrder > 5;
    const cyber = portal.visual === "faille-cyber";
    const torii = portal.visual === "route-torii";
    const ink = "#100d19";
    const frame = metal ? "#33415e" : torii ? "#963428" : "#6b412d";
    const edge = metal ? "#727e99" : torii ? "#e26037" : "#ae7652";
    const light = metal ? (cyber ? "#ff548e" : "#55d5ff") : "#f2bc65";
    const center = width / 2;
    const left = Math.round(portal.x) - center;
    const y = SIDE_GROUND_Y - 88;
    const rect = (color, dx, dy, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(left + dx, y + dy, w, h);
    };
    // Deux montants sur socles et un linteau, sans écraser un sprite large.
    if (metal) ctx.shadowColor = light;
    rect(ink, 0, 0, width, 8);
    ctx.shadowBlur = 0;
    rect(edge, 1, 1, width - 2, 1);
    rect(frame, 2, 4, width - 4, 3);
    rect(ink, 2, 8, width - 4, 8);
    rect(frame, 1, 12, width - 2, 3);
    rect(edge, 1, 12, width - 2, 1);
    if (metal) {
      // Faille verticale dans la baie, au-dessus des marches.
      rect(cyber ? "#260e28" : "#101d31", 7, 16, width - 14, 43);
      for (let i = 0; i < 3; i++) {
        const radius = (center - 8) * (1 - i * 0.26);
        ctx.beginPath();
        ctx.ellipse(left + center, y + 38, radius, 20 - i * 5, 0, 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = light + ["55", "ad", "ff"][i];
        ctx.stroke();
      }
      rect("#fff4d7", center - 1, 32, 2, 12);
      rect(light, 7, 59, width - 14, 1);
    } else {
      rect("#352e35", 2, 1, width - 4, 2);
      for (let i = 3; i < width - 3; i += 5) rect("#615462", i, 0, 2, 3);
      rect("#332021", 7, 16, width - 14, 3);
    }
    for (const dx of [1, width - 7]) {
      rect(ink, dx, 15, 6, 73);
      rect(frame, dx + 1, 15, 4, 62);
      rect(edge, dx + 1, 15, 1, 62);
      rect(ink, dx - 1, 78, 8, 10);
      rect("#4c4652", dx, 79, 6, 6);
      rect(light, dx + 1, 80, 4, 1);
      if (metal) {
        rect(light, dx + 3, 21, 1, 48);
        for (let n = 0; n < 3; n++) rect(ink, dx, 59 + n * 3, 6, 1);
      } else {
        rect(ink, dx - 1, 18, 8, 4);
        rect(light, dx + 2, 19, 2, 2);
        rect(edge, dx - 1, -2, 8, 2);
        rect("#44242a", dx + 1, 62, 4, 15);
        rect("#8c6844", dx + 1, 62, 4, 1);
        for (let i = 0; i < 3; i++) rect("#33191a", dx + 2, 28 + i * 12, 1, 3 + i);
      }
    }
    if (torii) {
      for (const dx of [10, width - 13]) {
        rect("#ba8e58", dx, 19, 1, 4);
        rect("#ccbd9c", dx, 23, 3, 5);
        rect("#f6ebbb", dx + 1, 27, 2, 3);
      }
    }
    // Le même cartouche lumineux distingue les raccourcis entre les époques.
    rect(ink, center - 5, 4, 10, 14);
    rect(light, center - 4, 5, 8, 12);
    rect(ink, center - 3, 6, 6, 10);
    rect(light, center - 1, 8, 2, 6);
    rect(light, center - 2, 10, 4, 2);
    return { width, height: 88 };
  }

  function drawPortalDepthVoid(portal, [voidWidth, voidHeight, offset = 0], objectiveFpsPortal) {
    const centerX = Math.round(portal.x + offset);
    const left = centerX - voidWidth / 2;
    const top = SIDE_GROUND_Y - voidHeight;
    const horizonY = Math.round(top + voidHeight * 0.58);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, voidWidth, voidHeight);
    ctx.clip();
    ctx.fillStyle = objectiveFpsPortal ? "#090b0f" : "#0b090c";
    ctx.fillRect(left, top, voidWidth, voidHeight);
    ctx.fillStyle = objectiveFpsPortal ? "#171522" : "#171116";
    ctx.fillRect(left + 3, top + 4, Math.max(1, voidWidth - 6), 7);
    ctx.fillStyle = objectiveFpsPortal ? "#11131b" : "#120e12";
    ctx.fillRect(
      centerX - Math.max(5, Math.round(voidWidth * 0.11)),
      horizonY - 15,
      Math.max(10, Math.round(voidWidth * 0.22)),
      15,
    );
    ctx.fillStyle = objectiveFpsPortal ? "#1c1b24" : "#21171a";
    ctx.beginPath();
    ctx.moveTo(left + 2, SIDE_GROUND_Y);
    ctx.lineTo(centerX - 5, horizonY);
    ctx.lineTo(centerX + 5, horizonY);
    ctx.lineTo(left + voidWidth - 2, SIDE_GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(3, 4, 7, .72)";
    const depthSteps = [0.2, 0.38, 0.57, 0.77, 0.94];
    for (const depth of depthSteps) {
      const y = Math.round(horizonY + (SIDE_GROUND_Y - horizonY) * depth);
      const halfWidth = Math.max(
        6,
        Math.round((voidWidth * 0.08) + (voidWidth * 0.4 * depth)),
      );
      ctx.fillRect(centerX - halfWidth, y, halfWidth * 2, 2);
    }
    ctx.restore();
  }

  function drawRouteMarker(portal, top, locked) {
    // Les chevrons s'orientent vers la suite ou le retour, même sans couleur.
    const back = portal.type === "return" || portal.id.endsWith("-backward");
    const x = Math.round(portal.x);
    let y = Math.round(top) - 12;
    // Le balcon de la tour passe devant la porte. Garder les chevrons
    // au-dessus du rebord, sans masquer le joueur qui s'y tient.
    for (const deck of currentSidePlatforms()) {
      if (deck.visual === false || x + 11 < deck.x || x - 11 > deck.x + deck.w) continue;
      if (Math.abs(y - deck.y) < 12) y = deck.y - 12;
    }
    const color = locked ? "#f09571" : back ? "#8bcfcf" : "#ffda80";
    ctx.fillStyle = "#120f19";
    ctx.fillRect(x - 11, y - 7, 23, 15);
    ctx.fillStyle = color;
    ctx.fillRect(x - 10, y - 6, 21, 1);
    ctx.fillRect(x - 10, y + 6, 21, 1);
    const direction = back ? -1 : 1;
    for (let row = -3; row <= 3; row++) {
      const pos = direction * (4 - Math.abs(row));
      ctx.fillRect(x + pos - 1, y + row, 3, 1);
      ctx.fillRect(x + pos - 1 - direction * 6, y + row, 3, 1);
    }
  }

  // Le même motif de papier plissé se retrouve sur le seuil et dans le dédale.
  function drawSpiritLantern(saved, rose = false) {
    const rim = saved ? "#1d958d" : rose ? "#b83359" : "#c54926";
    const paper = saved ? "#71fadd" : rose ? "#ff839f" : "#ffb747";
    const light = saved ? "#eaffef" : "#fff3b1";
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
    glow.addColorStop(0, paper + "ad");
    glow.addColorStop(1, paper + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(-20, -20, 40, 40);
    ctx.fillStyle = "#19101e";
    ctx.fillRect(-4, -10, 8, 20);
    ctx.fillRect(-6, -7, 12, 14);
    ctx.fillRect(-7, -5, 14, 10);
    ctx.fillStyle = rim;
    ctx.fillRect(-5, -7, 10, 14);
    ctx.fillRect(-6, -5, 12, 10);
    ctx.fillRect(-1, 10, 2, 5);
    ctx.fillStyle = paper;
    ctx.fillRect(-4, -6, 8, 12);
    ctx.fillRect(-5, -4, 10, 8);
    ctx.fillRect(-3, -9, 6, 1);
    ctx.fillRect(-3, 8, 6, 1);
    ctx.fillRect(-1, 11, 2, 1);
    ctx.fillStyle = rim;
    for (let y = -4; y <= 4; y += 4) ctx.fillRect(-5, y, 10, 1);
    ctx.fillStyle = light;
    ctx.fillRect(-1, -5, 2, 10);
    ctx.fillRect(-2, -2, 4, 4);
  }

  function drawRescueWalkway(area, saved) {
    const metal = area.actOrder > 5;
    const shade = metal ? "#10111d" : "#1d1219";
    const middle = metal ? "#354052" : "#59392a";
    const edge = metal ? "#738598" : "#9c6d45";
    const accent = saved ? "#70e7c7" : area.actOrder === 7 ? "#f771b9" : "#ffc976";
    const decks = area.rescueRoute.slice(1).map(id => area.platforms.find(p => p.id === id));
    for (const deck of decks) {
      const y = deck.y + 3;
      for (const sign of [-1, 1]) {
        const x = Math.round(deck.x + deck.w / 2 + sign * (deck.w / 2 - 16));
        const height = SIDE_GROUND_Y - y;
        ctx.fillStyle = shade;
        ctx.fillRect(x - 5, y, 10, height);
        ctx.fillRect(x - 8, SIDE_GROUND_Y - 9, 16, 9);
        ctx.fillStyle = middle;
        ctx.fillRect(x - 3, y, 6, height - 8);
        ctx.fillRect(x - 6, SIDE_GROUND_Y - 8, 11, 5);
        ctx.fillStyle = edge;
        ctx.fillRect(x - 3, y, 1, height - 12);
        // Jambes de force en pixels entiers, à l’arrière du plan jouable.
        for (let i = 0; i < 29; i++) {
          const left = x - sign * i;
          ctx.fillStyle = shade;
          ctx.fillRect(left - 2, y + 29 - i, 5, 6);
          ctx.fillStyle = middle;
          ctx.fillRect(left - 1, y + 29 - i, 3, 4);
        }
        for (let joint = y + 27; joint < SIDE_GROUND_Y - 10; joint += 32) {
          ctx.fillStyle = shade;
          ctx.fillRect(x - 6, joint, 12, 6);
          ctx.fillStyle = edge;
          ctx.fillRect(x - 4, joint + 1, 8, 1);
          ctx.fillRect(x - 4, joint + 3, metal ? 2 : 8, 1);
          if (metal) ctx.fillRect(x + 2, joint + 3, 2, 1);
        }
        ctx.fillStyle = accent;
        ctx.fillRect(x - 2, y + 8, 4, 2);
      }
    }
    const [lower, upper] = decks;
    const x0 = lower.x + lower.w - 16;
    const span = upper.x + 16 - x0;
    for (let i = 0; i < span; i++) {
      const t = i / span;
      const y = Math.round(lower.y + 12 + (upper.y - lower.y) * t + 79 * t * (1 - t));
      ctx.fillStyle = shade;
      ctx.fillRect(x0 + i, y, 1, 3);
      ctx.fillStyle = i % 4 === 0 ? edge : middle;
      ctx.fillRect(x0 + i, y, 1, 1);
      if (i % 15 === 7) {
        ctx.fillStyle = metal ? accent : "#dcc296";
        ctx.fillRect(x0 + i, y + 2, 2, metal ? 2 : 6);
      }
    }
  }

  // Les lucioles proches passent devant le seuil, les lointaines dérivent
  // plus lentement que le décor jouable. Le signal lumineux reste fixe.
  function drawRescueLights(portal, saved, foreground) {
    if (game.settings?.reducedMotion) return;
    const time = game.elapsed;
    const shift = (portal.x - game.side.cameraX - W / 2) * (foreground ? 0.19 : -0.31);
    const size = foreground ? 2 : 1;
    ctx.save();
    ctx.fillStyle = saved ? "#8affd5b8" : "#ffda8fbc";
    for (let i = 0; i < 11; i++) {
      const phase = (i / 11 + time * (foreground ? 0.11 : 0.07)) % 1;
      const x = portal.x + shift + Math.sin(i * 7.3 + time * 0.53) * 22 + Math.sin(i * 13.4) * 78;
      const y = portal.floorY + 24 - phase * 118;
      ctx.globalAlpha = Math.sin(phase * Math.PI);
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
    }
    ctx.restore();
  }

  function drawRescueEntrance(portal) {
    if (!nearSideViewport(portal.x - 300, 410)) return;
    const mission = fpsMissionById(portal.mission);
    drawRescueLights(portal, mission.purified, false);
    drawRescueWalkway(currentSideArea(), mission.purified);
    const metal = currentSideArea().actOrder > 5;
    const edge = metal ? "#618697" : "#a63726";
    const trim = mission.purified ? "#71fadd" : metal ? "#ff7297" : "#ffc66a";
    ctx.save();
    ctx.translate(Math.round(portal.x), portal.floorY);
    ctx.fillStyle = "#100e19";
    // La traverse laisse 72 px à Akio, les socles restent sur le tablier.
    ctx.fillRect(-44, -88, 88, 8);
    ctx.fillRect(-33, -76, 66, 4);
    ctx.fillStyle = edge;
    ctx.fillRect(-42, -86, 84, 3);
    ctx.fillRect(-31, -75, 62, 2);
    ctx.fillStyle = trim;
    ctx.fillRect(-9, -87, 18, 1);
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.scale(sign, 1);
      ctx.fillStyle = "#14111b";
      ctx.fillRect(22, -82, 8, 82);
      ctx.fillRect(19, -6, 14, 6);
      ctx.fillRect(39, -91, 8, 6);
      ctx.fillRect(37, -80, 2, 13);
      ctx.fillStyle = edge;
      ctx.fillRect(23, -81, 5, 72);
      ctx.fillStyle = trim;
      ctx.fillRect(23, -13, 5, 2);
      ctx.fillRect(39, -89, 6, 1);
      if (metal) {
        ctx.fillRect(24, -71, 1, 50);
        for (let i = 0; i < 3; i++) ctx.fillRect(26, -21 + i * 2, 2, 1);
      }
      ctx.translate(38, -58);
      drawSpiritLantern(mission.purified, !mission.purified && game.takenPickupIds.has(mission.lanterns[sign < 0 ? 0 : 1].id));
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSideEntranceWorld() {
    const objective = currentSideObjectivePortal();
    const portals = currentSidePortals();
    for (const portal of portals) {
      if (portal.hideWorldPortal) continue;
      if (portal.rescue) {
        drawRescueEntrance(portal);
        continue;
      }
      const objectiveFpsPortal = portal === objective
        && portal.type === "fps"
        && fpsMissionIndexForPortal(portal) !== null;
      // Un seuil conserve ses dimensions avant et après la purification.
      const visual = portal.visual || "passage-ruelle";
      const gate = shortcutGateWidth(portal, portals);
      const { width, opening, bar } = gate
        ? { width: gate, opening: [gate - 12, 72] }
        : sideDoorArt(portal);
      if (!nearSideViewport(portal.x - width / 2, width)) continue;
      const near = nearestSidePortal(1.18) === portal;
      const image = worldPropImageByFile(visual);
      if (opening) drawPortalDepthVoid(portal, opening, objectiveFpsPortal);
      ctx.save();
      if (near) {
        ctx.shadowColor = portal.type === "fps"
          ? "rgba(121, 215, 158, .82)"
          : "rgba(222, 174, 93, .82)";
        ctx.shadowBlur = 14;
      }
      const door = gate ? drawShortcutGate(portal, width)
        : drawGroundedWorldSprite(image, portal.x - width / 2, SIDE_GROUND_Y, width);
      if (!door) {
        if (objectiveFpsPortal) {
          drawTorii(portal.x, SIDE_GROUND_Y - 116, visual === "porte-chateau");
        } else {
          ctx.fillStyle = "#171319";
          ctx.fillRect(portal.x - 24, SIDE_GROUND_Y - 58, 48, 58);
          ctx.strokeStyle = "#7e5b3b";
          ctx.strokeRect(portal.x - 23.5, SIDE_GROUND_Y - 57.5, 47, 57);
        }
      }
      const blocked = sidePortalBlocksMovement(portal);
      if (door && portal.id?.startsWith("campaign-route-")) {
        ctx.shadowBlur = 0;
        drawRouteMarker(portal, SIDE_GROUND_Y - door.height, blocked);
      }
      if (blocked) {
        const barrierWidth = bar || Math.round(width * 0.72);
        const barY = SIDE_GROUND_Y - Math.round((door.height || 92) * 0.38);
        const metal = currentSideArea().actOrder > 5;
        ctx.shadowBlur = 0;
        ctx.fillStyle = metal ? "#111927" : "#28191a";
        ctx.fillRect(
          Math.round(portal.x - barrierWidth / 2),
          Math.round(barY),
          barrierWidth,
          7,
        );
        ctx.fillStyle = metal ? "#99415b" : "#8b4932";
        ctx.fillRect(
          Math.round(portal.x - barrierWidth / 2 + 3),
          Math.round(barY + 2),
          barrierWidth - 6,
          3,
        );
        ctx.fillStyle = metal ? "#ff947d" : "#d5a45b";
        ctx.fillRect(Math.round(portal.x - 4), Math.round(barY - 2), 8, 11);
        ctx.fillStyle = "#26171b";
        ctx.fillRect(Math.round(portal.x - 1), Math.round(barY + 2), 2, 4);
      }
      ctx.restore();
    }
  }

  const OBJECTIVE_CUES = {
    "irrigation-sluice": "sluice",
    "rainwater-pump": "sluice",
    "tour-guet-kurokawa": "bell",
    "emergency-generator": "generator",
    "emergency-car": "sample",
    "drone-charging-dock": "overload",
    "sealed-cargo-crate": "memory",
    "shrine-tech-altar": "memory",
    "barriere-rituelle": "snap",
    "racines-donjon": "snap",
    "irrigation-water-wheel": "embers",
    "ratelier-vide": "embers",
    "bassin-purification": "rescue",
    "petit-torii": "rescue",
    "autel-route": "blessing",
    "campfire-ring": "blessing",
    "armure-vide": "blessing",
  };

  // Les ajouts suivent le sprite dans le tri de profondeur. Les mesures sont
  // relatives au centre du pied de chaque accessoire de la campagne.
  function drawSideObjectiveEffect(prop, x, y) {
    const state = campaignObjectiveState(prop.objectiveId);
    const done = state?.completed || state?.interactedTargetIds?.includes(prop.objectiveTargetId)
      || (!state && campaignObjectiveCompleted(prop.objectiveId));
    const frame = game.settings?.reducedMotion ? 0 : Math.floor(game.elapsed * 5) % 4;
    const ink = "#170f19";
    const gold = "#e3ac5d";
    const jade = "#8affcf";
    const cyan = "#83faff";
    const pixel = (color, left, top, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(left, top, w, h);
    };
    const light = (color, left, top, w, h) => {
      ctx.shadowColor = color;
      ctx.shadowBlur = 9;
      pixel(color, left, top, w, h);
      ctx.shadowBlur = 0;
      pixel("#fffad0", left, top, w, 1);
    };
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    switch (prop.file) {
      case "irrigation-sluice":
      case "rainwater-pump": {
        const pump = prop.file === "rainwater-pump";
        if (pump) light(done ? jade : "#f8795a", -34, -76, 4, 3);
        if (!done) break;
        const outlet = pump ? 39 : 0;
        const radius = pump ? 6 : 20;
        const height = pump ? 7 : 18;
        pixel(ink, outlet - radius, -height, radius * 2, height);
        pixel("#185168", outlet - radius, 4 - height, radius * 2, height - 4);
        for (let i = 0; i < radius; i++) {
          const dx = outlet - radius + i * 2;
          const dy = (i * 7 + frame * 2) % (height - 4);
          pixel(i % 3 ? "#266379" : "#32868e", dx, 6 - height, 2, height - 6);
          pixel("#64bdbd", dx, -2 - dy, 1, 2);
        }
        pixel("#459ba2", outlet - radius - 4, -2, radius * 2 + 8, 3);
        for (let i = -radius; i < radius; i += 7) {
          pixel("#adf4e9", outlet + i + frame, -3 + (i + frame) % 2, 5, 1);
        }
        break;
      }
      case "tour-guet-kurokawa":
        pixel(ink, -2, -115, 4, 9);
        pixel(ink, -7, -110, 14, 16);
        pixel(ink, -10, -106, 20, 14);
        pixel("#82502b", -5, -109, 10, 12);
        pixel("#a86934", -8, -105, 16, 11);
        pixel("#774829", 3, -105, 5, 11);
        pixel(gold, -6, -106, 2, 12);
        pixel("#62311c", -8, -101, 16, 1);
        pixel(gold, -8, -100, 16, 1);
        pixel("#e7c182", -2, -103, 3, 1);
        pixel("#d1a054", -2, -98, 3, 2);
        pixel("#b97b38", -11, -95, 22, 3);
        pixel(gold, -11, -95, 22, 1);
        for (const offset of [-48, 48]) {
          pixel(ink, offset - 4, -112, 8, 14);
          if (done) light("#ff762f", offset - 3, -110, 6, 10);
          pixel("#653522", offset - 3, -104, 6, 1);
          pixel("#b06536", offset - 4, -112, 8, 1);
        }
        break;
      case "emergency-generator":
        light(done ? jade : "#f86138", 9, -43, 4, 3);
        if (done) {
          light(jade, 28, -52, 5, 4);
          light("#fee99b", 16, -50, 3, 3);
          light("#fee99b", 32, -42, 3, 3);
        }
        break;
      case "emergency-car":
        if (done) {
          light("#ffedac", -73, -32, 8, 4);
          light("#fa5932", 64, -39, 5, 5);
        } else light("#ff4228", -2, -73, 12, 4);
        break;
      case "shrine-tech-altar":
      case "sealed-cargo-crate": {
        const base = prop.file === "shrine-tech-altar" ? -31 : -36;
        if (done) {
          light(cyan, -5, base, 10, 2);
          for (let i = 0; i < 4; i++) light(cyan, -4 + (i * 5) % 9, base - i * 6 - frame, 2, 2);
        }
        break;
      }
      case "drone-charging-dock":
        if (done) {
          pixel(ink, -14, -75, 28, 4);
          pixel(ink, -35, -61, 4, 20);
          for (let i = -5; i <= 5; i++) {
            pixel("#ff875b", i, -73 + i, 2, 2);
            pixel("#ff875b", i, -73 - i, 2, 2);
          }
        }
        break;
      case "barriere-rituelle":
      case "racines-donjon":
      case "petit-torii": {
        const ropeY = prop.file === "racines-donjon" ? -19 : -37;
        for (const sign of [-1, 1]) {
          for (let i = 0; i < 21; i++) {
            const dy = done ? i : Math.floor(i / 6);
            const dx = sign * (done ? 20 - Math.floor(i / 3) : 20 - i);
            pixel(ink, dx, ropeY + dy, 2, 4);
            pixel(i % 4 < 2 ? gold : "#a53d27", dx, ropeY + dy + 1, 2, 2);
          }
        }
        if (!done) {
          pixel("#f0d99a", -3, ropeY + 1, 6, 13);
          pixel("#972c23", -1, ropeY + 3, 2, 7);
        }
        break;
      }
      case "campfire-ring":
      case "autel-route":
        if (done) {
          const offset = prop.file === "autel-route" ? -12 : 0;
          for (let i = -2; i <= 2; i++) {
            const h = 4 + (2 - Math.abs(i)) * 4 + Math.abs((i + frame) % 3);
            light("#44c7a1", offset + i * 2, -19 - h, 2, h);
            pixel("#a7f3c8", offset + i * 2, -19 - Math.floor(h / 2), 2, Math.floor(h / 2));
          }
        }
        break;
      case "bassin-purification":
        if (done) light(jade, -16, -28, 36, 2);
        break;
      case "armure-vide":
        if (done) {
          pixel("#f4dab1", -4, -58, 8, 19);
          pixel("#b08361", -4, -57, 1, 18);
          pixel("#8e211a", -2, -55, 4, 6);
          pixel("#f4dab1", -1, -54, 2, 3);
          pixel("#8e211a", -1, -48, 2, 2);
          light(jade, -2, -44, 4, 2);
        }
        break;
      case "irrigation-water-wheel":
      case "ratelier-vide":
        if (done) {
          for (let i = -23; i <= 23; i += 4) {
            const h = 5 + Math.abs(i * 7) % 5;
            pixel("#32222b", i, -h, 6, h);
            pixel("#994320", i + 1, 1 - h, 3, 2);
            light("#ff713b", i, -3 - Math.abs(i + frame) % 5, 2, 2);
          }
        }
        break;
    }
    ctx.restore();
  }

  function drawSideObjectiveTargetMarkers() {
    const objective = currentSideArea()?.objectives?.[0];
    if (!objective || objective.completionMethod !== "manual-targets") return;
    const progress = campaignObjectiveProgress(objective);
    const completedIds = new Set(progress.interactedTargetIds);
    const activePortal = progress.completed ? null : currentSideObjectivePortal();
    for (const portal of currentSidePortals().filter(
      (entry) => entry.type === "objective" && entry.objectiveId === objective.id,
    )) {
      if (!nearSideViewport(portal.x - 12, 24)) continue;
      const completed = progress.completed || completedIds.has(portal.objectiveTargetId);
      const active = portal === activePortal && !completed;
      const y = SIDE_GROUND_Y - 84 - (active && !game.settings?.reducedMotion
        ? Math.round(Math.sin(game.elapsed * 5.5) * 3)
        : 0);
      const radius = completed ? 4 : 7;
      ctx.save();
      ctx.translate(Math.round(portal.x), y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = completed ? "#142e28" : (active ? "#653518" : "#301e18");
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.strokeStyle = completed ? "#8fffc8" : "#fff0b5";
      ctx.strokeRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = completed ? "#aeffdc" : "#fff4c5";
      ctx.font = "bold 8px monospace";
      ctx.textAlign = "center";
      ctx.fillText(completed ? "✓" : controlPrompt("E"), Math.round(portal.x), y + 3, 15);
      ctx.restore();
    }
  }

  function drawActiveSideEncounterBarriers(props) {
    const encounter = currentSideMassiveEncounter();
    if (!encounter?.bounds || game.side.activeEncounterId !== encounter.id) return;
    const boss = currentSideMassiveBoss(encounter);
    if (!isEnemyAlive(boss)) return;
    const authoredBarriers = props.some((prop) =>
      prop.destructible
      && /barriere/i.test(String(prop.file || "")));
    if (authoredBarriers) return;
    const positions = [
      encounter.bounds.x + 4,
      encounter.bounds.x + encounter.bounds.w - 18,
    ];
    for (const x of positions) {
      ctx.save();
      ctx.fillStyle = "#25171a";
      ctx.fillRect(x, SIDE_GROUND_Y - 132, 14, 132);
      ctx.fillStyle = "#7b382f";
      for (let y = SIDE_GROUND_Y - 128; y < SIDE_GROUND_Y; y += 20) {
        ctx.fillRect(x - 4, y, 22, 5);
      }
      ctx.fillStyle = "#d58a43";
      ctx.fillRect(x + 5, SIDE_GROUND_Y - 132, 4, 132);
      ctx.restore();
    }
  }

  function drawCheckpointSignal(cam) {
    const point = currentSideArea()?.checkpoints?.[0];
    if (!point || !nearSideViewport(point.x, 20)) return;
    const lit = game.consumedCheckpointIds.has(point.id);
    const x = Math.round(point.x);
    if (x < cam - 35 || x > cam + W + 35) return;
    const y = SIDE_GROUND_Y + 1;
    const pulse = game.settings?.reducedMotion ? 0 : Math.sin(game.elapsed * 2.6);
    const color = lit ? "#79e4ca" : "#ffbf62";
    ctx.save();
    // L'anneau marque le rayon du foyer au ras du terrain, sans couvrir
    // les portes ou les acteurs qui partagent le même emplacement.
    ctx.globalAlpha = (lit ? 0.55 : 0.84) + pulse * 0.12;
    ctx.fillStyle = color;
    for (const sign of [-1, 1]) {
      ctx.fillRect(x + sign * 23 - 9, y, 18, 1);
      ctx.fillRect(x + sign * 32 - 2, y - 2, 4, 2);
      ctx.fillRect(x + sign * 10 - 2, y + 1, 4, 1);
    }
    ctx.fillRect(x - 3, y + 1, 7, 3);
    ctx.fillRect(x - 1, y - 1, 3, 7);
    ctx.fillStyle = "#332234";
    ctx.fillRect(x, y + 2, 1, 1);
    ctx.restore();
  }

  function drawSideEntrancePrompt(cam) {
    const entrance = nearestSidePortal();
    if (!entrance) {
      const actor = game.traveller || nearbyTraveller();
      if (actor) {
        const x = Math.round(actor.x - cam);
        const y = actor.y - (actor.kind === "drone" ? 107 : actor.kind === "umbrella" ? 69 : 58);
        ctx.save();
        ctx.fillStyle = "#ffda8b";
        ctx.beginPath();
        ctx.moveTo(x - 4, y - 4);
        ctx.lineTo(x + 4, y - 4);
        ctx.lineTo(x, y);
        ctx.fill();
        if (!game.traveller) {
          const label = clamp(x, 78, W - 78);
          ctx.fillStyle = "rgba(14, 11, 18, .94)";
          ctx.fillRect(label - 74, y - 24, 148, 18);
          ctx.fillStyle = "#ffda8b";
          ctx.font = "bold 10px monospace";
          ctx.textAlign = "center";
          ctx.fillText(controlPrompt(travellerPrompt(actor)), label, y - 12, 140);
        }
        ctx.restore();
        return;
      }
      const supply = sealedSupply();
      const p = game.side.player;
      if (game.attackTimer > 0 || Math.abs(p.y + p.h - SIDE_GROUND_Y) >= 30) return;
      const reach = baseSideReach(normalizedWeaponStats(currentPlayerWeapon()));
      let center, hint;
      if (supply && canStrikeSideProp(p, supply.x, reach)) {
        center = supply.x;
        hint = "J · Briser le sceau";
      } else {
        const target = sideSceneryTarget(reach);
        if (!target) return;
        const material = SCENERY_MATERIAL[target.file];
        const burst = SCENERY_BURSTS[material];
        const link = nextSceneryFlight(target, null, burst ? material : "impact");
        if (!burst && !link) return;
        center = target.x + target.width / 2;
        hint = link ? (burst ? "J · Réaction en chaîne" : "L · Projeter les débris") : "J · Étourdir les ennemis";
      }
      const x = clamp(center - cam, 78, W - 78);
      ctx.save();
      ctx.fillStyle = "rgba(14, 11, 18, .9)";
      ctx.fillRect(x - 73, 185, 146, 17);
      ctx.fillStyle = "#ffda8b";
      ctx.fillRect(x - 73, 185, 2, 17);
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(controlPrompt(hint), x, 197, 138);
      ctx.restore();
      return;
    }
    const panelWidth = 230;
    // Sur mobile, le HUD occupe le dessus du portique. Laisser aussi les
    // deux groupes de commandes tactiles dégagés sur les côtés.
    const compact = compactMap?.matches;
    const screenX = compact ? W / 2
      : clamp(entrance.x - cam, panelWidth / 2 + 6, W - panelWidth / 2 - 6);
    const panelY = entrance.rescue
      ? (compact ? entrance.floorY + 10 : 42)
      : (compact ? 100 : 80);
    ctx.fillStyle = "rgba(7, 10, 13, .9)";
    ctx.fillRect(Math.round(screenX - panelWidth / 2), panelY, panelWidth, 37);
    ctx.strokeStyle = "#e7cf91";
    ctx.strokeRect(Math.round(screenX - panelWidth / 2) + 0.5, panelY + 0.5, panelWidth - 1, 36);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f0d9a4";
    ctx.font = "bold 9px monospace";
    ctx.fillText(String(entrance.label || "PASSAGE").toUpperCase(), screenX, panelY + 14, panelWidth - 8);
    ctx.fillStyle = "#fff0b5";
    ctx.font = "bold 10px monospace";
    const prompt = entrance.rescue
      ? (fpsMissionById(entrance.mission).purified ? "E · Revisiter le refuge" : "E · Sauvetage facultatif")
      : entrance.prompt;
    ctx.fillText(controlPrompt(prompt), screenX, panelY + 28, panelWidth - 8);
  }

  // Un seul panorama par plan. La marge couvre toute la course de la caméra.
  // Aucun raccord au milieu de l'écran, aucune déformation horizontale.
  // Les contours des quatre décors détourés sur fond uni gardent parfois
  // la couleur du fond. Limiter la correction aux deux pixels du bord,
  // sans toucher à l'alpha qui sert au calage au sol et aux collisions.
  const scenerySurfaces = new Map();
  let sceneryEnvironment = null;
  function scenerySurface(image) {
    const environment = currentSideEnvironmentIndex();
    if (environment !== sceneryEnvironment) {
      sceneryEnvironment = environment;
      scenerySurfaces.clear();
    }
    if (scenerySurfaces.has(image)) return scenerySurfaces.get(image);
    scenerySurfaces.set(image, image);
    const pack = image.src?.match(/\/environments\/(kai-forest|tsuru-fields|contemporary-japan|cyberpunk-japan)\/(?:props|platforms|layers)\/(?!sky\.)/);
    if (!pack) return image;
    const green = pack[1] === "contemporary-japan" || pack[1] === "cyberpunk-japan";
    const surface = document.createElement("canvas");
    const w = surface.width = image.naturalWidth;
    const h = surface.height = image.naturalHeight;
    const c = surface.getContext("2d", { willReadFrequently: true });
    c.drawImage(image, 0, 0);
    let frame;
    try {
      frame = c.getImageData(0, 0, w, h);
    } catch {
      // Les images locales peuvent être lisibles uniquement en dessin.
      return image;
    }
    const data = frame.data;
    let changed = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const excess = green ? g - Math.max(r, b) : Math.min(r, b) - g;
      if (excess < 28) continue;
      const x = (i / 4) % w;
      const y = Math.floor(i / (w * 4));
      if (data[i + 3] >= 240
          && (x < 2 || data[i - 8 + 3] >= 128)
          && (x >= w - 2 || data[i + 8 + 3] >= 128)
          && (y < 2 || data[i - 8 * w + 3] >= 128)
          && (y >= h - 2 || data[i + 8 * w + 3] >= 128)) continue;
      const spill = excess - 8;
      if (green) data[i + 1] -= spill;
      else {
        data[i] -= spill;
        data[i + 2] -= spill;
      }
      changed++;
    }
    if (!changed) return image;
    c.putImageData(frame, 0, 0);
    surface.kageScenerySource = image;
    scenerySurfaces.set(image, surface);
    return surface;
  }

  function parallaxPlacement(image, cam, factor, focus, anchor, baseline, padding = 0) {
    if (!bitmapReady(image)) return false;
    const minimum = currentSideArea()?.cameraMinX || 0;
    const span = Math.max(0, game.side.width - W - minimum);
    const travel = span * factor;
    const minWidth = Math.max(W + travel + padding * 2, H * image.naturalWidth / image.naturalHeight);
    const width = Math.ceil(minWidth);
    const height = Math.ceil(width * image.naturalHeight / image.naturalWidth);
    const baselineY = Math.round(baseline - anchor * height);
    const stationary = game.settings?.reducedMotion;
    const distance = stationary ? span / 2 : clamp(cam - minimum, 0, span);
    const offset = Math.round((width - W - travel) * focus + distance * factor);
    return { image, x: -offset, y: baselineY, width, height };
  }

  function paintLayer(target, placement) {
    if (!placement) return false;
    const { image, x, y, width, height } = placement;
    target.drawImage(scenerySurface(image), x, y, width, height);
    return true;
  }

  function mobileLayer(width) {
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = canvas.height;
    const c = layer.getContext("2d", { alpha: false });
    if (!c) return null;
    c.setTransform(width / W, 0, 0, RENDER_SCALE_Y, 0, 0);
    c.imageSmoothingEnabled = false;
    return { canvas: layer, context: c };
  }

  let distantLayers;

  function drawSideBackdrop(cam, scene) {
    const index = currentSideEnvironmentIndex();
    const layers = bitmapAssets.parallaxBackgrounds[index];
    const { focus = 0.5, depth = 1, mist = "#7983a0", panorama } = scene || {};
    const view = bitmapAssets.panoramas[panorama];
    const weather = scene && !game.settings?.reducedMotion ? currentAtmosphere() : null;
    const mistShift = weather?.mistShift ?? 0;
    const ambient = game.settings?.reducedMotion ? 0 : cam;
    ctx.save();
    if (view || !layers) {
      ctx.fillStyle = "#0d101a";
      ctx.fillRect(0, 0, W, H);
    }
    if (view) {
      // Le fond peint est vu latéralement. L'ossature et la vapeur se
      // déplacent indépendamment des fenêtres et des objets jouables.
      const painted = paintLayer(ctx, parallaxPlacement(view, cam, 0.103 * depth, focus, 0.12, 37, 30));
      if (!painted) {
        ctx.fillStyle = mist + "30";
        ctx.fillRect(0, 75, W, 150);
      }
      ctx.fillStyle = panorama === "archive" ? "#08091964" : "#0b0c1840";
      ctx.fillRect(0, 0, W, H);
      drawSideMist(ctx, mist, mistPhase(mistShift - ambient * 0.17 * depth), 216);
      const { fittings, structure } = sideSceneryStrips(scene);
      if (panorama === "clinic") {
        paintLayer(ctx, parallaxPlacement(layers.near, cam, 0.205 * depth, focus, 0.93, 320, 15));
      } else {
        fittings?.(cam);
      }
      structure?.(cam);
    } else if (layers) {
      // Une fois le ciel prêt, les plans transparents restent ancrés au
      // niveau de leur propre ligne d'horizon, même en bout de parcours.
      const city = index === 3 || index === 4;
      const horizon = city ? 214 : index === 0 ? 232 : 304;
      const fort = index === 0 || index === 2;
      const sky = parallaxPlacement(layers.sky, cam, 0.01 * depth, focus, 0.13, 46, 24);
      const far = parallaxPlacement(layers.far, cam, 0.045 * depth, focus, SIDE_FAR_SOURCE_Y[index] / 936, horizon, 22);
      const mid = parallaxPlacement(layers.mid, cam, 0.094 * depth, 0.22 + 0.56 * focus,
        SIDE_MIDGROUND_SOURCE_Y[index] / 936, fort ? 268 : 300, 48);
      const shift = mistPhase(mistShift - ambient * 0.065 * depth);
      // Tant que les décalages entiers restent identiques, conserver les
      // trois plans lointains. Les branches et le premier plan restent libres.
      const cache = touchDisplay?.matches && scene && sky && far && mid
        && !weather?.climate?.flash && !activeRenderer()
        && (distantLayers ||= mobileLayer(canvas.width));
      const key = cache && [sky.x, far.x, mid.x, shift].join("/");
      if (!cache || cache.scene !== scene || cache.key !== key) {
        const c = cache ? cache.context : ctx;
        c.fillStyle = "#0d101a";
        c.fillRect(0, 0, W, H);
        if (!paintLayer(c, sky) && !paintLayer(c, parallaxPlacement(bitmapAssets.sideBackgrounds[index], cam, 0.02, focus, 0, 0))) {
          const shade = c.createLinearGradient(0, 0, 0, H);
          shade.addColorStop(0, "#090d1d");
          shade.addColorStop(1, mist);
          c.fillStyle = shade;
          c.fillRect(0, 0, W, H);
        }
        if (scene && !cache) drawVolumetricSky(index, sky);
        if (scene?.weather === "storm") weather?.lightning(c, cam);
        paintLayer(c, far);
        if (horizon < SIDE_GROUND_Y) {
          c.fillStyle = "#191829";
          c.fillRect(0, horizon - 1, W, SIDE_GROUND_Y - horizon + 1);
        }
        drawSideMist(c, mist, shift, horizon - (city ? 32 : 74));
        paintLayer(c, mid);
        const veil = c.createLinearGradient(0, 45, 0, SIDE_GROUND_Y);
        veil.addColorStop(0, fort ? "#0b101759" : "#0b10172a");
        veil.addColorStop(0.59, mist + (fort ? "45" : "30"));
        veil.addColorStop(1, "#0c0c1973");
        c.fillStyle = veil;
        c.fillRect(0, 0, W, SIDE_GROUND_Y);
        if (cache) { cache.scene = scene; cache.key = key; }
      }
      if (cache) ctx.drawImage(cache.canvas, 0, 0, W, H);
      paintLayer(ctx, parallaxPlacement(layers.near, cam, 0.205 * depth, focus, 0.925, 322, 20));
    }
    if (scene) sideSceneryStrips(scene).canopy?.(cam);
    ctx.restore();
  }

  // Position de la lune sur chaque ciel peint, en fractions de l'image.
  // Les nuages s'éclairent depuis ce point. Sans lune, la lumière vient de
  // l'horizon et d'un ciel couvert, hors du cadre.
  const SKY_LIGHTS = [
    { color: [0.5, 0.47, 0.52], tint: [0.13, 0.13, 0.2], glow: [0.62, 0.24, 0.1], ambient: "#cdc8d6" },
    { moon: [0.625, 0.33], color: [1, 0.3, 0.36], tint: [0.12, 0.1, 0.27], glow: [0.22, 0.13, 0.4], ambient: "#c9c6e0" },
    { moon: [0.195, 0.16], color: [1, 0.48, 0.38], tint: [0.13, 0.15, 0.27], glow: [0.5, 0.13, 0.12], ambient: "#cbc9da" },
    { moon: [0.3, 0.415], color: [0.6, 0.76, 1], tint: [0.1, 0.16, 0.34], glow: [0.1, 0.17, 0.3], ambient: "#c5cee2" },
    { moon: [0.195, 0.2], color: [1, 0.24, 0.52], tint: [0.15, 0.09, 0.34], glow: [0.06, 0.34, 0.48], ambient: "#c6c2e4" },
    { moon: [0.213, 0.165], color: [0.92, 0.95, 0.86], tint: [0.12, 0.16, 0.24], glow: [0.2, 0.2, 0.24], ambient: "#c6d0de" },
    { color: [0.5, 0.4, 0.58], tint: [0.12, 0.13, 0.28], glow: [0.78, 0.34, 0.22], ambient: "#d0c8d6" },
  ];

  // Le palier « auto » exige un GPU et s'ajuste au temps d'image mesuré.
  // Un choix explicite dans les paramètres n'est jamais modifié.
  const rendering = { module: window.KageRendering, engine: null, quality: "auto", tier: "low", governor: null };

  function applyRenderTier(tier) {
    rendering.tier = tier;
    if (tier !== "low") rendering.engine?.setTier(tier);
  }

  function setRenderQuality(quality) {
    const next = ["high", "medium", "low"].includes(quality) ? quality : "auto";
    if (rendering.quality === next && rendering.governor !== null) return;
    rendering.quality = next;
    const auto = next === "auto";
    if (next !== "low" && (!rendering.engine || rendering.engine.lost)) {
      rendering.engine = rendering.module?.create?.("high", !auto) || null;
    }
    applyRenderTier(!rendering.engine ? "low" : auto ? "high" : next);
    rendering.governor = auto && rendering.engine
      ? rendering.module.createGovernor(applyRenderTier) : false;
  }

  function activeRenderer() {
    if (!rendering.module) return null;
    if (rendering.governor === null) setRenderQuality(rendering.quality);
    if (rendering.tier === "low" || !rendering.engine || rendering.engine.lost) return null;
    rendering.engine.enter(currentSideArea()?.id);
    return rendering.engine;
  }

  // En mouvement réduit, le ciel et les lampes restent éclairés mais figés.
  function sideClimate() {
    const climate = currentAtmosphere()?.climate;
    if (!climate || !game.settings?.reducedMotion) return climate;
    return { ...climate, time: 0, wind: 0, flash: 0 };
  }

  function drawVolumetricSky(index, sky) {
    const renderer = activeRenderer();
    const climate = renderer && sideClimate();
    if (!climate) return;
    const light = SKY_LIGHTS[index] || SKY_LIGHTS[0];
    const moon = light.moon && sky
      ? [Math.round(sky.x + sky.width * light.moon[0]), Math.round(sky.y + sky.height * light.moon[1])]
      : [430, -60];
    renderer.sky(ctx, {
      moon, moonColor: light.color, skyTint: light.tint, glowTint: light.glow,
      cover: climate.cover, flash: climate.flash, strike: climate.strike, time: climate.time,
      // Le vent au sol pousse aussi les nuages, dans le même sens.
      drift: [-climate.wind * 0.0018, climate.time * 0.007],
      horizon: 226,
    });
  }

  // Les sources lumineuses sont les pixels clairs des dessins eux-mêmes.
  // Un masque réduit est calculé une fois par image.
  const EMISSIVE_ART = /lantern|lanterne|foyer|brasero|burning|brulee|campfire|neon|vending|holo|battery|relay|charging|altar|autel|temporal|warp|yomi|koban|emergency|metro|coin|courier|cyber|energy|transit|maglev|coolant|cargo|ventilation|mushroom/;
  const emissiveMasks = new WeakMap();
  function emissiveMaskFor(image) {
    if (emissiveMasks.has(image)) return emissiveMasks.get(image);
    let mask = null;
    const file = image.src?.split("/").pop() || "";
    const bounds = EMISSIVE_ART.test(file) && opaqueGroundBoundsForImage(image);
    if (bounds) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bounds.w / 2));
      c.height = Math.max(1, Math.round(bounds.h / 2));
      const context = c.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, c.width, c.height);
      try {
        const frame = context.getImageData(0, 0, c.width, c.height);
        if (rendering.module.emissiveMask(frame.data)) {
          context.putImageData(frame, 0, 0);
          mask = c;
        }
      } catch { /* Image illisible sous file:// : elle n'éclaire pas. */ }
    }
    emissiveMasks.set(image, mask);
    return mask;
  }

  // Liste remplie pendant le dessin des décors, vidée par drawSideLight().
  let sideEmitters = null;

  function drawSideLightSources({ emission, occlusion }, emitters, cam, climate, flicker) {
    for (const { image, x, y, w, h } of emitters) {
      const mask = emissiveMaskFor(image);
      if (!mask) continue;
      const wave = flicker && /foyer|brasero|burning|brulee|campfire/.test(image.src)
        ? 0.85 + 0.1 * Math.sin(climate.time * 9 + x) + 0.05 * Math.sin(climate.time * 23 + x * 2) : 0.95;
      emission.globalAlpha = wave;
      emission.drawImage(mask, x - cam, y, w, h);
    }
    emission.globalAlpha = 1;
    for (const p of game.side.projectiles) {
      emission.fillStyle = "#ffc56b";
      emission.fillRect(p.x - cam - 4, p.y - 3, 8, 6);
    }
    occlusion.fillStyle = "#fff";
    for (const p of currentSidePlatforms()) {
      if (p.visual !== false) occlusion.fillRect(p.x - cam, p.y, p.w, Math.min(10, p.h));
    }
    occlusion.fillStyle = "#777";
    for (const s of currentSideArea()?.groundSegments || []) occlusion.fillRect(s.x - cam, s.y + 3, s.w, s.h);
    // Une silhouette retient une partie de la lumière et projette une ombre.
    occlusion.fillStyle = "#3c3c3c";
    const actors = [game.side.player, ...game.side.enemies.filter(isEnemyVisible)];
    for (const a of actors) occlusion.fillRect(a.x - cam + a.w * 0.2, a.y + 4, a.w * 0.6, a.h - 6);
  }

  function drawSideLight(cam, scene) {
    const renderer = activeRenderer();
    const climate = renderer && sideClimate();
    const emitters = sideEmitters;
    sideEmitters = null;
    if (!climate || !emitters) return;
    const flicker = !game.settings?.reducedMotion;
    const sky = SKY_LIGHTS[currentSideEnvironmentIndex()] || SKY_LIGHTS[0];
    const indoor = Boolean(scene.panorama && scene.panorama !== "clinic");
    const open = indoor ? 0.3 : 0.52 - climate.cover * 0.16;
    renderer.light(ctx, {
      cam,
      pauseKey: game.status === "paused" ? `${cam}/${bitmapLoadMetrics.loaded}/${flicker}` : null,
      ambient: sky.ambient,
      skyLight: sky.color.map((c, i) => (0.35 + 0.65 * c) * open + climate.flash * [0.5, 0.65, 0.9][i]),
      scatter: 0.05 + (climate.puddle > 0 ? 0.05 * climate.intensity : 0),
    }, layers => drawSideLightSources(layers, emitters, cam, climate, flicker));
  }

  // Une seule copie de l'écran par image, puis des lignes de cette copie.
  let puddleMirror = null;
  function drawPuddles(cam) {
    const atmosphere = currentAtmosphere();
    if (!activeRenderer() || !atmosphere?.climate?.puddle) return;
    if (!puddleMirror) {
      puddleMirror = document.createElement("canvas");
      puddleMirror.width = W;
      puddleMirror.height = 76;
    }
    const c = puddleMirror.getContext("2d");
    c.drawImage(canvas, 0, (SIDE_GROUND_Y - 76) * RENDER_SCALE_Y, canvas.width, 76 * RENDER_SCALE_Y, 0, 0, W, 76);
    atmosphere.reflect(ctx, cam, puddleMirror);
  }

  // Chargement anticipé, hors du dessin. Priorité au décor vers lequel la
  // caméra avance, puis aux plans de la zone derrière la porte la plus proche.
  const STREAM_SLOTS = 6;
  function streamSideWorld() {
    const area = currentSideArea();
    if (!area || game.mode !== "side" || bitmapLoadMetrics.inFlight >= STREAM_SLOTS) return;
    const camera = game.side.cameraX;
    const heading = game.side.player.vx || game.side.player.facing || 1;
    const ahead = W * (Math.abs(heading) > 140 ? 2 : 1.4);
    const from = camera - (heading < 0 ? ahead : W * 0.4);
    const to = camera + W + (heading > 0 ? ahead : W * 0.4);
    const queue = [];
    const add = (image, distance) => {
      if (image?.__kageDeferredSrc) queue.push([distance, image]);
    };
    const center = camera + W / 2;
    for (const prop of area.props || []) {
      if (prop.x + prop.width < from || prop.x > to) continue;
      add(worldPropImageByFile(prop.file), Math.abs(prop.x + prop.width / 2 - center));
    }
    for (const portal of area.portals || []) {
      const gap = Math.abs(portal.x - game.side.player.x);
      const next = gap < 900 && levelArea(portal.destination?.areaId);
      if (!next) continue;
      const set = bitmapAssets.parallaxBackgrounds[next.environmentIndex];
      const panorama = bitmapAssets.panoramas[next.scenery?.panorama];
      if (panorama) add(panorama, 2000 + gap);
      else for (const image of Object.values(set || {})) add(image, 2000 + gap);
      add(bitmapAssets.platformTiles[next.environmentIndex]?.ground, 2000 + gap);
      const spawn = next.spawns?.[portal.destination.spawnId]?.x ?? 0;
      for (const prop of next.props || []) {
        if (Math.abs(prop.x - spawn) < W) add(worldPropImageByFile(prop.file), 3000 + gap);
      }
    }
    queue.sort((a, b) => a[0] - b[0]);
    for (const [, image] of queue.slice(0, STREAM_SLOTS - bitmapLoadMetrics.inFlight)) {
      requestBitmap(image);
      // Décodage hors du fil de rendu : le premier dessin ne bloque pas.
      image.decode?.().catch(() => {});
    }
  }

  function levelArea(id) {
    return id ? window.KageLevels?.areas?.[id] : null;
  }

  const MIST_PERIOD = 305;
  function mistPhase(distance) {
    return Math.round((distance % MIST_PERIOD + MIST_PERIOD) % MIST_PERIOD);
  }

  function drawSideMist(ctx, color, shift, y) {
    // Brume rasante entre deux profondeurs. Les extrémités transparentes
    // d'une nappe sortent entièrement de l'écran avant son retour.
    const haze = ctx.createLinearGradient(0, y - 92, 0, y + 70);
    haze.addColorStop(0, color + "00");
    haze.addColorStop(0.6, color + "4a");
    haze.addColorStop(1, color + "00");
    ctx.fillStyle = haze;
    ctx.fillRect(0, y - 92, W, 162);
    const period = MIST_PERIOD;
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(1, 0.095);
    const ribbon = ctx.createRadialGradient(0, 0, 0, 0, 0, 195);
    ribbon.addColorStop(0, color + "42");
    ribbon.addColorStop(1, color + "00");
    ctx.fillStyle = ribbon;
    for (let x = shift - 2 * period; x < W + 195; x += period) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.fillRect(-195, -195, 390, 390);
      ctx.restore();
    }
    ctx.restore();
  }

  // Bandes indépendantes des objets de jeu. Leur largeur couvre la course
  // entière sans boucler. Seule la zone visible conserve ses bandes en mémoire.
  let sceneryStrips;
  function sideSceneryStrips(scene) {
    if (sceneryStrips?.scene === scene) return sceneryStrips;
    const { width, cameraMinX = 0, environmentIndex: index } = currentSideArea();
    const span = Math.max(0, width - W - cameraMinX);
    let seed = 1 + Math.round(1000 * scene.focus);
    const roll = count => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * count);
    };
    function paint(rate, y, height, render, bend = 0) {
      const strip = document.createElement?.("canvas");
      if (!strip?.getContext) return null;
      strip.width = W + Math.ceil(rate * span) + 2 * Math.abs(bend);
      strip.height = height;
      const c = strip.getContext("2d");
      if (!c) return null;
      const pixel = (color, x, top, w = 1, h = 1) => {
        c.fillStyle = color;
        c.fillRect(Math.round(x), Math.round(top), w, h);
      };
      render(strip.width, pixel, roll, index, scene);
      return cam => {
        const travel = game.settings?.reducedMotion ? span / 2 : clamp(cam - cameraMinX, 0, span);
        const x = -Math.round(travel * rate) - Math.abs(bend);
        // Cisaillement autour de la racine des herbes ou de l'attache
        // haute des branches. La bande en cache reste intacte.
        const sway = bend && !game.settings?.reducedMotion ? currentAtmosphere()?.sway : 0;
        if (sway && ctx.transform) {
          const slope = bend * sway / height;
          ctx.save();
          ctx.transform(1, 0, slope, 1, bend < 0 ? -H * slope : 0, 0);
          ctx.drawImage(strip, x, y);
          ctx.restore();
        } else ctx.drawImage(strip, x, y);
      };
    }
    const vegetation = index === 1 || index === 5 || index === 6;
    sceneryStrips = {
      scene,
      fittings: scene.panorama && scene.panorama !== "clinic"
        ? paint(0.215 * scene.depth, 0, 124, paintCeilingFittings) : null,
      structure: scene.panorama === "clinic"
        ? paint(0.33 * scene.depth, 223, 77, paintClinicFence)
        : scene.panorama && paint(0.33 * scene.depth, 0, SIDE_GROUND_Y, paintInteriorStructure),
      canopy: paint(0.54 * scene.depth, 0, 70, paintCanopy, vegetation ? 6 : 0),
      // Tout le premier plan passe sous les pieds, même au bord de l'écran.
      verge: paint(1.16, H - 45, 45, paintVerge, vegetation ? -10 : 0),
    };
    return sceneryStrips;
  }

  function paintCeilingFittings(width, dot, roll, index, scene) {
    const cloth = scene.panorama === "donjon";
    const station = scene.panorama === "station";
    for (let x = 70 + roll(240); x < width + 60; x += 335 + roll(165)) {
      const y = 44 + roll(24);
      const ink = "#090713";
      if (cloth) {
        // Noren déchiré, ourlet couleur de la salle et losange brodé.
        dot(ink, x - 19, 0, 39, y + 22);
        dot("#351521", x - 17, 0, 35, y + 20);
        for (let i = -17; i <= 17; i++) {
          const hem = roll(9) + Math.abs(i) % 4;
          dot(["#200f1c", "#4c1d2980", "#29101a"][roll(3)], x + i, 0, 1, y + 23 + hem);
          dot(scene.mist + "72", x + i, y + 17 + Math.floor(hem / 4));
        }
        for (const sign of [-1, 1]) {
          dot("#8a4b37", x + 15 * sign, 0, 1, y + 14);
          for (let i = -11; i <= 11; i++) {
            const h = 11 - Math.abs(i);
            dot("#995c42", x + i, y + h * sign);
            if (h > 4) dot("#a8754b", x + i, y + (h - 4) * sign, 1, 2);
          }
        }
        dot("#c28b56", x - 1, y - 1, 3, 3);
      } else {
        const length = station ? 64 : 34;
        const tint = station ? "#93e6e3" : scene.mist;
        for (const side of [-1, 1]) {
          const dx = x + side * (length / 2 - 5);
          dot(ink, dx, 0, 3, y);
          dot("#484458", dx, 0, 1, y);
        }
        dot(ink, x - length / 2, y, length, 11);
        dot("#475160", x - length / 2, y, length, 2);
        dot(tint + "99", x - length / 2 + 2, y + 6, length - 4, 4);
        dot(station ? "#c4f6df" : "#fcabd8", x - length / 2 + 3, y + 7, length - 6, 2);
        if (station) {
          for (let i = 0; i < 44; i++) {
            const inset = Math.round(i / 3);
            dot("rgba(127,212,214," + (44 - i) / 230 + ")", x - 28 - inset, y + 10 + i, 56 + 2 * inset);
          }
        } else {
          for (let i = -14; i < 15; i += 4) {
            const end = 16 + roll(30);
            dot(tint + "42", x + i, y + 10, 2, end);
            for (let j = 0; j < end; j += 5) dot(tint, x + i, y + 10 + j, 1 + roll(3), 2);
          }
        }
      }
    }
  }

  // Sur les deux toits de l'hôpital le ciel reste ouvert.
  function paintClinicFence(width, dot, roll) {
    for (let x = roll(60) - 145; x < width; x += 282 + roll(154)) {
      const w = 99 + roll(105);
      for (let i = 0; i < w; i++) {
        const y = i % 12;
        for (let j = 0; j < 5; j++) {
          dot("#151f32bd", x + i, 16 + 12 * j + y);
          dot("#16213adf", x + i, 27 + 12 * j - y);
        }
      }
      dot("#101629", x, 12, w, 5);
      dot("#546281", x, 12, w);
      for (const dx of [x, x + w]) {
        dot("#111629", dx - 3, 8, 7, 69);
        dot("#3a465c", dx - 2, 8, 2, 69);
        dot("#211629", dx - 4, 2, 9, 8);
        dot("#b23b43", dx - 2, 3, 5, 5);
        dot("#ff9673", dx - 1, 4, 2, 2);
      }
    }
  }

  function paintCanopy(width, dot, roll, index, scene) {
    const grove = index === 1 || index === 5 || index === 6;
    const cable = index === 3 || index === 4;
    const ink = "#080813";
    const rim = scene.mist + "80";
    if (grove) {
      // Quelques branches au bord du champ, plus rares sur les rizières.
      const leaves = index === 1 ? "#183135" : index === 5 ? "#30203e" : "#41243a";
      for (let x = 98 + roll(175); x < width + 100; x += 330 + roll(195) + (index === 6 ? 188 : 0)) {
        const sign = roll(2) ? 1 : -1;
        for (let i = 0; i < 109; i++) {
          const bx = x + i * sign;
          const by = 6 + Math.round(0.51 * i - i * i * 0.0036);
          const size = 10 - Math.floor(i / 12);
          dot(ink, bx, by - size, 1, size);
          dot(leaves, bx, by);
          if (i % 16 !== 0) continue;
          for (let n = 0; n < 7; n++) {
            const dx = roll(55) - 27;
            const dy = roll(48) - 17;
            const shape = 1 + roll(index === 1 ? 2 : 3);
            for (let j = 0; j <= 32; j++) {
              const t = j / 32;
              const thick = Math.round(4 * t * (1 - t) * shape);
              const lx = bx + dx * t;
              const ly = by + dy * t - 17 * t * (1 - t);
              dot(ink, lx - thick, ly - thick, 1 + 2 * thick, 2 + 2 * thick);
              if (n % 3 && t > 0.4) {
                dot(leaves, lx - thick, ly + thick, 1 + 2 * thick, 2);
                if (n % 2 && t > 0.7) dot(rim, lx, ly + thick + 1);
              }
            }
          }
        }
      }
      return;
    }
    // Cordons rituels du village et du château, faisceaux de câbles en ville.
    for (let x = roll(150) - 106; x < width; x += 436 + roll(215)) {
      const w = 198 + roll(180);
      const sag = 24 + roll(19);
      for (let i = 0; i < w; i++) {
        const t = i / w;
        const y = Math.round(4 * t * (1 - t) * sag) - 13;
        dot(ink, x + i, y, 1, 4);
        dot(i % 6 === 0 ? ink : rim, x + i, y + 4);
        if (cable) {
          dot(ink, x + i, y - 9 + Math.round(15 * t), 1, 2);
          if (i % 81 === 0 && y > -6) {
            dot(ink, x + i, y - 9, 4, 18);
            dot(rim, x + i + 1, y + 6, 2);
          }
        } else if (i % 53 === 0 && y > 1) {
          for (let j = 0; j < 4; j++) {
            const fx = x + i + (j % 2) * 4;
            dot(ink, fx - 1, y + 3 + j * 5, 8, 8);
            dot(j % 2 ? "#705653" : "#b79b7c", fx, y + 4 + j * 5, 6, 6);
          }
        }
      }
    }
  }

  function paintVerge(width, dot, roll, index, scene) {
    const ink = "#090913";
    const edge = scene.mist + "94";
    if (index === 1 || index === 5 || index === 6) {
      for (let x = roll(60); x < width + 36; x += 24 + roll(131)) {
        for (let i = 0; i < 18; i++) {
          const dx = roll(71) - 35;
          const h = 10 + roll(35 - Math.floor(Math.abs(dx) / 2));
          const root = x + roll(31) - 15;
          for (let j = 0; j < h; j++) {
            const t = j / h;
            const bx = Math.round(root + t * (0.25 + 0.75 * t) * dx);
            dot(ink, bx, 44 - j, 4 - Math.round(t * 3));
            if (i % 3 === 0) dot(edge, bx, 44 - j);
          }
          if (index === 6 && i % 4 === 0) {
            for (let j = 0; j < 7; j++) {
              dot(ink, root + dx - j * 0.5, 47 - h - j, 4, 2);
              dot("#93633b", root + dx - j * 0.5, 47 - h - j);
            }
          }
        }
      }
      return;
    }
    const steel = index === 3 || index === 4;
    const shade = steel ? "#1c2033" : "#28161b";
    for (let x = roll(120) - 10; x < width; x += 241 + roll(210)) {
      const w = 127 + roll(80);
      dot(ink, x, 31, w, 14);
      dot(edge, x, 31, w);
      dot(shade, x, 32, w, 3);
      for (let i = 0; i < 14; i++) dot(ink, x + roll(w - 12), 31 + roll(4), 3 + roll(10));
      if (steel) {
        dot("#35405d", x, 39, w);
        dot(scene.mist, x + 19, 40, 26, 2);
      }
      for (const dx of [x, x + w]) {
        const y = 9 + roll(16);
        dot(ink, dx - 8, y, 16, 45 - y);
        dot(shade, dx - 6, y, 5, 45 - y);
        dot(ink, dx - 10, y, 20, 6);
        dot(edge, dx - 9, y, 18);
        dot(shade, dx - 9, y + 1, 18, 2);
        dot(edge, dx - 4, y + 6, 1, 12);
        dot(shade, dx + 5, y + 6, 1, 45 - y);
        dot(shade, dx - 6, 39, 12, 2);
        if (steel) {
          dot(scene.mist, dx - 3, y + 3, 6, 2);
          dot(edge, dx + 2, y + 8, 2, 2);
        } else {
          dot("#553131", dx - 8, y + 8, 16, 3);
          dot("#91663e", dx - 6, y + 8, 9);
          dot("#ab7247", dx - 1, y + 9, 2, 2);
        }
      }
    }
  }

  function paintInteriorStructure(width, dot, roll, index, scene) {
    const wood = scene.panorama === "donjon";
    const station = scene.panorama === "station";
    const space = wood ? 368 : station ? 414 : 460;
    const edge = wood ? "#744334" : station ? "#384c59" : "#392950";
    const face = wood ? "#361824" : station ? "#222a36" : "#1d142c";
    const accent = wood ? "#ac7444" : scene.mist;
    const ink = "#090a13";
    dot(ink, 0, 0, width, 12);
    dot(edge, 0, 12, width, 2);
    dot(edge, 0, 7, width);
    for (let x = 46; x <= width + 27; x += space) {
      dot(ink, x - 9, 0, 18, SIDE_GROUND_Y);
      dot(ink, x - 27, 6, 54, 18);
      dot(ink, x - 17, 24, 34, 10);
      dot(edge, x - 7, 35, 2, SIDE_GROUND_Y - 35);
      dot(edge, x + 6, 35, 1, SIDE_GROUND_Y - 35);
      dot(edge, x - 25, 21, 50, 2);
      dot(edge, x - 22, 12, 44);
      dot(edge, x - 15, 30, 30);
      dot(face, x - 5, 35, 7, SIDE_GROUND_Y - 35);
      dot(face, x - 21, 14, 42, 4);
      dot(face, x - 12, 24, 24, 5);
      for (let i = 0; i < 38; i++) {
        dot(roll(2) ? ink + "8d" : edge + "62", x - 7 + roll(10), 36 + roll(250), 1, roll(15) + 1);
      }
      for (const y of [36, 116, 216]) {
        dot("#10101a", x - 11, y, 22, 14);
        dot(edge, x - 10, y, 20, 2);
        dot(accent, x - 2, y + 5, 4, 4);
        dot(accent, x - 8, y + 4, 1, 2);
        dot(accent, x + 7, y + 4, 1, 2);
        if (wood) {
          dot(accent, x - 3, y + 6, 6, 2);
          dot(accent, x - 1, y + 4, 2, 6);
          dot("#351120", x - 1, y + 6, 2, 2);
        }
      }
      if (!wood) dot(station ? "#8cbdc1" : "#bb579d", x + 62, 14, station ? 52 : 21, 2);
    }
  }

  const opaqueBoundsCache = new WeakMap();
  const opaqueGroundBoundsCache = new WeakMap();
  const continuousSurfaceBoundsCache = new WeakMap();
  const opaqueAnimationFrameBoundsCache = new WeakMap();
  const weaponVisualMetricsCache = new WeakMap();

  function opaqueGroundFallbackForImage(image) {
    const source = String(image?.currentSrc || image?.src || "");
    const match = source.match(/([^/?#]+)\.png(?:[?#].*)?$/i);
    const authored = match
      ? ALLEY_WALL_GROUND_BOUNDS[decodeURIComponent(match[1])]
      : null;
    if (authored) {
      return {
        x: authored[0],
        y: authored[1],
        w: authored[2],
        h: authored[3],
      };
    }
    return {
      x: 4,
      y: 4,
      w: Math.max(1, image.naturalWidth - 8),
      h: Math.max(1, image.naturalHeight - 8),
    };
  }

  function opaqueBoundsForImage(image) {
    if (!bitmapReady(image)) return null;
    if (opaqueBoundsCache.has(image)) return opaqueBoundsCache.get(image);

    const fallback = {
      x: 4,
      y: 4,
      w: Math.max(1, image.naturalWidth - 8),
      h: Math.max(1, image.naturalHeight - 8),
    };
    let bounds = fallback;
    try {
      const sampleScale = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight));
      const sampleWidth = Math.max(1, Math.round(image.naturalWidth * sampleScale));
      const sampleHeight = Math.max(1, Math.round(image.naturalHeight * sampleScale));
      const sampler = document.createElement("canvas");
      sampler.width = sampleWidth;
      sampler.height = sampleHeight;
      const samplerCtx = sampler.getContext("2d", { willReadFrequently: true });
      samplerCtx.imageSmoothingEnabled = false;
      samplerCtx.drawImage(image, 0, 0, sampleWidth, sampleHeight);
      const pixels = samplerCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;
      let minX = sampleWidth, minY = sampleHeight, maxX = -1, maxY = -1;
      for (let y = 0; y < sampleHeight; y++) {
        for (let x = 0; x < sampleWidth; x++) {
          if (pixels[(y * sampleWidth + x) * 4 + 3] < 18) continue;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
      if (maxX >= minX && maxY >= minY) {
        const inverseScale = 1 / sampleScale;
        const pad = Math.ceil(inverseScale);
        const x = Math.max(0, Math.floor(minX * inverseScale) - pad);
        const y = Math.max(0, Math.floor(minY * inverseScale) - pad);
        const right = Math.min(image.naturalWidth, Math.ceil((maxX + 1) * inverseScale) + pad);
        const bottom = Math.min(image.naturalHeight, Math.ceil((maxY + 1) * inverseScale) + pad);
        bounds = { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
      }
    } catch (_) {
      // Sous file:// certains navigateurs interdisent la lecture alpha. Le
      // petit crop de secours retire quand même la bordure des exports.
    }
    opaqueBoundsCache.set(image, bounds);
    return bounds;
  }

  function opaqueGroundBoundsForImage(image) {
    if (!bitmapReady(image)) return null;
    if (opaqueGroundBoundsCache.has(image)) {
      return opaqueGroundBoundsCache.get(image);
    }

    const fallback = opaqueGroundFallbackForImage(image);
    let bounds = fallback;
    try {
      const sampleWidth = Math.max(1, image.naturalWidth);
      const sampleHeight = Math.max(1, image.naturalHeight);
      const sampler = document.createElement("canvas");
      sampler.width = sampleWidth;
      sampler.height = sampleHeight;
      const samplerCtx = sampler.getContext("2d", { willReadFrequently: true });
      samplerCtx.imageSmoothingEnabled = false;
      samplerCtx.drawImage(image, 0, 0);
      const pixels = samplerCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;
      const rowOpaque = new Uint32Array(sampleHeight);
      for (let y = 0; y < sampleHeight; y++) {
        for (let x = 0; x < sampleWidth; x++) {
          if (pixels[(y * sampleWidth + x) * 4 + 3] >= 18) {
            rowOpaque[y] += 1;
          }
        }
      }
      const verticalBands = [];
      let bandStart = -1;
      let bandLastOpaque = -1;
      let bandScore = 0;
      for (let y = 0; y <= sampleHeight; y++) {
        const opaqueCount = y < sampleHeight ? rowOpaque[y] : 0;
        if (opaqueCount > 0) {
          if (bandStart < 0) bandStart = y;
          bandLastOpaque = y;
          bandScore += opaqueCount;
        } else if (
          bandStart >= 0
          && (y === sampleHeight || y - bandLastOpaque > 2)
        ) {
          verticalBands.push({
            start: bandStart,
            end: bandLastOpaque + 1,
            score: bandScore,
          });
          bandStart = -1;
          bandLastOpaque = -1;
          bandScore = 0;
        }
      }
      const primaryBand = verticalBands
        .sort((a, b) => b.score - a.score || (b.end - b.start) - (a.end - a.start))[0];
      const columnOpaque = new Uint32Array(sampleWidth);
      if (primaryBand) {
        for (let y = primaryBand.start; y < primaryBand.end; y++) {
          for (let x = 0; x < sampleWidth; x++) {
            if (pixels[(y * sampleWidth + x) * 4 + 3] >= 18) {
              columnOpaque[x] += 1;
            }
          }
        }
      }
      const horizontalBands = [];
      let columnStart = -1;
      let columnLastOpaque = -1;
      let columnScore = 0;
      for (let x = 0; x <= sampleWidth; x++) {
        const opaqueCount = x < sampleWidth ? columnOpaque[x] : 0;
        if (opaqueCount > 0) {
          if (columnStart < 0) columnStart = x;
          columnLastOpaque = x;
          columnScore += opaqueCount;
        } else if (
          columnStart >= 0
          && (x === sampleWidth || x - columnLastOpaque > 2)
        ) {
          horizontalBands.push({
            start: columnStart,
            end: columnLastOpaque + 1,
            score: columnScore,
          });
          columnStart = -1;
          columnLastOpaque = -1;
          columnScore = 0;
        }
      }
      const primaryColumns = horizontalBands
        .sort((a, b) => b.score - a.score || (b.end - b.start) - (a.end - a.start))[0];
      // Le portique de transit est composé de deux vantaux disjoints.
      // Conserver les deux masses sans réintroduire les filets parasites
      // (une colonne en bord d'atlas) des modules de mur.
      for (const band of horizontalBands.slice(1)) {
        if (band.score < primaryColumns.score / 4) continue;
        primaryColumns.start = Math.min(primaryColumns.start, band.start);
        primaryColumns.end = Math.max(primaryColumns.end, band.end);
      }
      let minX = sampleWidth, minY = sampleHeight, maxX = -1, maxY = -1;
      if (primaryBand && primaryColumns) {
        for (let y = primaryBand.start; y < primaryBand.end; y++) {
          for (let x = primaryColumns.start; x < primaryColumns.end; x++) {
            if (pixels[(y * sampleWidth + x) * 4 + 3] < 18) continue;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
      }
      if (maxX >= minX && maxY >= minY) {
        const pad = 1;
        const x = Math.max(0, minX - pad);
        const y = Math.max(0, minY - pad);
        const right = Math.min(image.naturalWidth, maxX + 1 + pad);
        // Aucun padding sous le dernier pixel opaque : ce bord touche groundY.
        const bottom = Math.min(image.naturalHeight, maxY + 1);
        bounds = {
          x,
          y,
          w: Math.max(1, right - x),
          h: Math.max(1, bottom - y),
        };
      }
    } catch (_) {
      // Le crop de secours correspond à la bordure transparente des exports
      // lorsque file:// interdit exceptionnellement la lecture alpha.
    }
    opaqueGroundBoundsCache.set(image, bounds);
    return bounds;
  }

  function continuousSurfaceBoundsForImage(image) {
    if (!bitmapReady(image)) return null;
    if (continuousSurfaceBoundsCache.has(image)) {
      return continuousSurfaceBoundsCache.get(image);
    }
    const groundedBounds = opaqueGroundBoundsForImage(image);
    if (!groundedBounds) return null;
    let bounds = groundedBounds;
    try {
      const sampler = document.createElement("canvas");
      sampler.width = image.naturalWidth;
      sampler.height = image.naturalHeight;
      const samplerCtx = sampler.getContext("2d", { willReadFrequently: true });
      samplerCtx.imageSmoothingEnabled = false;
      samplerCtx.drawImage(image, 0, 0);
      const pixels = samplerCtx.getImageData(
        0,
        0,
        sampler.width,
        sampler.height,
      ).data;
      const inset = Math.max(1, Math.round(groundedBounds.w * 0.24));
      const coreX = groundedBounds.x + inset;
      const coreWidth = Math.max(1, groundedBounds.w - inset * 2);
      const minimumSolidPixels = Math.ceil(coreWidth * 0.72);
      const bottom = groundedBounds.y + groundedBounds.h;
      let surfaceY = groundedBounds.y;
      for (let y = groundedBounds.y; y < bottom; y++) {
        let solidPixels = 0;
        for (let x = coreX; x < coreX + coreWidth; x++) {
          if (pixels[(y * sampler.width + x) * 4 + 3] >= 18) {
            solidPixels += 1;
          }
        }
        if (solidPixels >= minimumSolidPixels) {
          surfaceY = y;
          break;
        }
      }
      bounds = {
        x: groundedBounds.x,
        y: surfaceY,
        w: groundedBounds.w,
        h: Math.max(1, bottom - surfaceY),
      };
    } catch (_) {
      // Le serveur HTTP normal utilise l'analyse alpha. Le fallback conserve
      // les bounds déjà dépourvus de padding sous le contact.
    }
    continuousSurfaceBoundsCache.set(image, bounds);
    return bounds;
  }

  function weaponVisualMetrics(image) {
    if (!bitmapReady(image)) return { sourceRotation: 0, coverage: 0 };
    if (weaponVisualMetricsCache.has(image)) {
      return weaponVisualMetricsCache.get(image);
    }
    let metrics = { sourceRotation: 0, coverage: 0 };
    try {
      const sampleScale = Math.min(1, 160 / Math.max(
        image.naturalWidth,
        image.naturalHeight,
      ));
      const sampleWidth = Math.max(1, Math.round(image.naturalWidth * sampleScale));
      const sampleHeight = Math.max(1, Math.round(image.naturalHeight * sampleScale));
      const sampler = document.createElement("canvas");
      sampler.width = sampleWidth;
      sampler.height = sampleHeight;
      const samplerCtx = sampler.getContext("2d", { willReadFrequently: true });
      samplerCtx.imageSmoothingEnabled = false;
      samplerCtx.drawImage(image, 0, 0, sampleWidth, sampleHeight);
      const pixels = samplerCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;
      let count = 0;
      let sumX = 0;
      let sumY = 0;
      for (let y = 0; y < sampleHeight; y += 1) {
        for (let x = 0; x < sampleWidth; x += 1) {
          if (pixels[(y * sampleWidth + x) * 4 + 3] < 32) continue;
          count += 1;
          sumX += x;
          sumY += y;
        }
      }
      if (count > 4) {
        const centerX = sumX / count;
        const centerY = sumY / count;
        let covarianceXX = 0;
        let covarianceYY = 0;
        let covarianceXY = 0;
        for (let y = 0; y < sampleHeight; y += 1) {
          for (let x = 0; x < sampleWidth; x += 1) {
            if (pixels[(y * sampleWidth + x) * 4 + 3] < 32) continue;
            const dx = x - centerX;
            const dy = y - centerY;
            covarianceXX += dx * dx;
            covarianceYY += dy * dy;
            covarianceXY += dx * dy;
          }
        }
        metrics = {
          sourceRotation: 0.5 * Math.atan2(
            covarianceXY * 2,
            covarianceXX - covarianceYY,
          ),
          coverage: count / (sampleWidth * sampleHeight),
        };
      }
    } catch (_) {
      // Le rendu file:// conserve l'orientation déclarée si la lecture alpha
      // est interdite. Sous HTTP, chaque arme est normalisée une seule fois.
    }
    weaponVisualMetricsCache.set(image, metrics);
    return metrics;
  }

  // Mesurer une bande opaque autour de chaque attache. Une main tendue
  // ou un pan de cape ne doit pas déporter l'armure hors du torse.
  function plateSocket(pixels, width, height, top, bottom, fraction) {
    const span = bottom - top + 1;
    const y = Math.round(top + span * fraction);
    const margin = Math.max(1, Math.round(span * 0.036));
    const opaque = (x, row) => pixels[(row * width + x) * 4 + 3] >= 128;
    let best = 0, end, run = 0;
    for (let x = 0; x < width; x++) {
      if (opaque(x, y) && opaque(x, y - margin) && opaque(x, y + margin)) run++;
      else run = 0;
      if (run > best) {
        best = run;
        end = x + 1;
      }
    }
    if (best < span * 0.06) return null;
    // Garder les rivets à l'intérieur de la silhouette, du côté du bras
    // armé. Recentrer la pièce si le corps est vu de profil.
    const inset = Math.min(best / 2, span * (fraction < 0.5 ? 0.085 : 0.105));
    // Quand le bras se tend ou que la cape s'ouvre, ne pas déplacer la
    // protection jusqu'au poignet ou au bord du tissu.
    const edge = Math.min(best / 2 - inset, span * 0.12);
    const center = end - best / 2;
    return { x: (center - edge) / width, rearX: (center + edge) / width,
      y: (y + 0.5) / height, span: best / width };
  }

  function opaqueAnimationFrameBounds(animationSet, animation, frame) {
    const image = animationSet && animationSet[animation];
    if (!bitmapReady(image)) return null;
    let imageCache = opaqueAnimationFrameBoundsCache.get(image);
    if (!imageCache) {
      imageCache = new Map();
      opaqueAnimationFrameBoundsCache.set(image, imageCache);
    }
    const normalizedFrame = Math.floor(frame % 6);
    if (imageCache.has(normalizedFrame)) return imageCache.get(normalizedFrame);
    const sourceX = Math.round(normalizedFrame * image.naturalWidth / 6);
    const sourceRight = Math.round((normalizedFrame + 1) * image.naturalWidth / 6);
    const frameWidth = Math.max(1, sourceRight - sourceX);
    const fallback = {
      x: sourceX,
      y: 0,
      w: frameWidth,
      h: image.naturalHeight,
    };
    let bounds = fallback;
    try {
      const scale = Math.min(1, 256 / Math.max(frameWidth, image.naturalHeight));
      const sampleWidth = Math.max(1, Math.round(frameWidth * scale));
      const sampleHeight = Math.max(1, Math.round(image.naturalHeight * scale));
      const sampler = document.createElement("canvas");
      sampler.width = sampleWidth;
      sampler.height = sampleHeight;
      const samplerCtx = sampler.getContext("2d", { willReadFrequently: true });
      samplerCtx.imageSmoothingEnabled = false;
      samplerCtx.drawImage(
        image,
        sourceX,
        0,
        frameWidth,
        image.naturalHeight,
        0,
        0,
        sampleWidth,
        sampleHeight,
      );
      const pixels = samplerCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;
      let minX = sampleWidth, minY = sampleHeight, maxX = -1, maxY = -1;
      for (let y = 0; y < sampleHeight; y += 1) {
        for (let x = 0; x < sampleWidth; x += 1) {
          if (pixels[(y * sampleWidth + x) * 4 + 3] < 18) continue;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
      if (maxX >= minX && maxY >= minY) {
        const inverse = 1 / scale;
        const pad = Math.ceil(inverse);
        const x = Math.max(0, Math.floor(minX * inverse) - pad);
        const y = Math.max(0, Math.floor(minY * inverse) - pad);
        const right = Math.min(frameWidth, Math.ceil((maxX + 1) * inverse) + pad);
        // À l'échelle native, la dernière ligne opaque est connue exactement.
        // Une marge transparente sous le sabot le fait flotter une fois agrandi.
        const bottom = Math.min(image.naturalHeight,
          Math.ceil((maxY + 1) * inverse) + (scale < 1 ? pad : 0));
        let leftFoot = maxX, rightFoot = minX;
        const footTop = maxY - Math.floor((maxY - minY) * 0.06);
        for (let row = footTop; row <= maxY; row++) {
          for (let col = minX; col <= maxX; col++) {
            if (pixels[(row * sampleWidth + col) * 4 + 3] < 18) continue;
            leftFoot = Math.min(leftFoot, col);
            rightFoot = Math.max(rightFoot, col);
          }
        }
        bounds = {
          x: sourceX + x,
          y,
          w: Math.max(1, right - x),
          h: Math.max(1, bottom - y),
          footCenter: ((leftFoot + rightFoot + 1) * inverse / 2 - x) / (right - x),
          footSpan: (rightFoot + 1 - leftFoot) * inverse / (right - x),
          shoulder: plateSocket(pixels, sampleWidth, sampleHeight, minY, maxY, 0.33),
          thigh: plateSocket(pixels, sampleWidth, sampleHeight, minY, maxY, 0.65),
        };
      }
    } catch (_) {
      // Les tests sans canvas alpha et certains file:// gardent la cellule
      // entière ; le rendu HTTP utilise automatiquement le crop précis.
    }
    imageCache.set(normalizedFrame, bounds);
    return bounds;
  }

  function drawOpaqueBitmap(image, x, y, width, height, sourceBounds = null) {
    const bounds = sourceBounds || opaqueBoundsForImage(image);
    if (!bounds) return false;
    ctx.drawImage(
      scenerySurface(image),
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      Math.round(x),
      Math.round(y),
      Math.round(width),
      Math.round(height),
    );
    return true;
  }

  function drawGroundedWorldSprite(image, x, groundY, visibleWidth) {
    const bounds = opaqueGroundBoundsForImage(image);
    if (!bounds) return false;
    visibleWidth = Math.max(1, Math.round(visibleWidth));
    const visibleHeight = Math.max(1, Math.round(visibleWidth * bounds.h / bounds.w));
    drawOpaqueBitmap(
      image,
      x,
      groundY - visibleHeight,
      visibleWidth,
      visibleHeight,
      bounds,
    );
    sideEmitters?.push({ image, x: Math.round(x), y: Math.round(groundY - visibleHeight), w: visibleWidth, h: visibleHeight });
    return { width: visibleWidth, height: visibleHeight };
  }

  // Conserver les fixations aux extrémités. Seul le milieu se répète, à
  // l'échelle de la hauteur choisie (même sur les longs étages du château).
  function drawTiledWorldSprite(image, x, y, width, height, bounds) {
    const surface = scenerySurface(image);
    const scale = height / bounds.h;
    const cap = Math.min(Math.round(bounds.w * scale / 4), Math.floor(width / 3));
    const sourceCap = Math.round(cap / scale);
    const middle = bounds.w - 2 * sourceCap;
    const stride = Math.max(1, Math.round(middle * scale));
    const slice = (offset, start, w, sourceW) => ctx.drawImage(
      surface, bounds.x + start, bounds.y, sourceW, bounds.h, x + offset, y, w, height,
    );
    slice(0, 0, cap, sourceCap);
    for (let dx = cap; dx < width - cap; dx += stride) {
      const w = Math.min(stride, width - cap - dx);
      slice(dx, sourceCap, w, w * middle / stride);
    }
    slice(width - cap, bounds.w - sourceCap, cap, sourceCap);
  }

  function drawContinuousGroundSprite(image, x, y, width, height) {
    const bounds = continuousSurfaceBoundsForImage(image);
    if (!bounds) return false;
    // Les exports de terrain possèdent des extrémités arrondies destinées aux
    // bords de niveau. Répéter l'image entière créait un chapelet de blocs
    // disjoints. Seul le cœur du matériau est répété, ancré aux coordonnées du
    // monde pour que les raccords ne glissent pas avec la caméra.
    const inset = Math.max(1, Math.round(bounds.w * 0.24));
    const sourceX = bounds.x + inset;
    const sourceWidth = Math.max(1, bounds.w - inset * 2);
    const tileWidth = Math.max(48, Math.round(height * sourceWidth / bounds.h));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    const camera = Math.floor(game.side.cameraX);
    const firstTile = Math.floor(Math.max(x, camera) / tileWidth) * tileWidth;
    const end = Math.min(x + width, camera + W);
    const surface = scenerySurface(image);
    for (let tileX = firstTile; tileX < end; tileX += tileWidth) {
      ctx.drawImage(
        surface,
        sourceX,
        bounds.y,
        sourceWidth,
        bounds.h,
        Math.round(tileX),
        y,
        tileWidth + 1,
        height,
      );
    }
    ctx.restore();
    return true;
  }

  // Conserver la première occurrence comme dans les listes du décor.
  // Indexer les références d'images ne déclenche aucun téléchargement.
  const worldPropImages = new Map();
  for (const set of bitmapAssets.worldProps) {
    for (const {file, image} of set) {
      if (image && !worldPropImages.has(file)) worldPropImages.set(file, image);
    }
  }
  for (const [file, { pack }] of Object.entries(window.KageLevels?.roadsideSprites || {})) {
    worldPropImages.set(file, loadBitmap(`assets/modular/environments/${pack}/props/${file}.png`));
  }

  function worldPropImageByFile(file) {
    return bitmapAssets.alleyWalls[file] || bitmapAssets.depthPortals[file]
      || worldPropImages.get(file) || null;
  }

  function worldPropIsVisible(prop, shortcuts) {
    // En compatibilité, certaines anciennes portes reprennent la place
    // occupée par les petits décors sur le parcours actuel.
    if (shortcuts && prop.compositionRole === "roadside-detail") {
      for (const { x, half } of shortcuts) {
        if (prop.x < x + half && prop.x + prop.width > x - half) return false;
      }
    }
    if (!prop.destructible) return true;
    const encounter = currentSideMassiveEncounter();
    if (!encounter) return true;
    return isEnemyAlive(currentSideMassiveBoss(encounter));
  }

  const fallbackWorldPropsCache = new Map();

  function coherentFallbackWorldProps(environmentIndex) {
    if (fallbackWorldPropsCache.has(environmentIndex)) {
      return fallbackWorldPropsCache.get(environmentIndex);
    }
    const rawProps = bitmapAssets.worldProps[environmentIndex] || [];
    const worldFiles = new Set([
      "barriere-village",
      "tonneau-provisions",
      "foyer-incendie",
      "charrette-cassee",
      "tas-paille",
      "puits-pierre",
      "autel-route",
      "escalier-bois",
      "armure-vide",
      "ratelier-vide",
      "racines-donjon",
    ]);
    const frontFiles = new Set(["brasero-fer", "paravent-dechire"]);
    const nearFiles = new Set([
      "foyer-incendie",
      "puits-pierre",
      "autel-route",
      "racines-donjon",
    ]);
    const normalized = rawProps.map((prop, index) => {
      const layer = frontFiles.has(prop.file)
        ? "front"
        : (worldFiles.has(prop.file) ? "world" : (prop.layer || "back"));
      const baselineY = layer === "front"
        ? 304
        : (nearFiles.has(prop.file) ? 302 : SIDE_GROUND_Y);
      return {
        ...prop,
        id: `legacy-safe-${environmentIndex}-${prop.file}-${index}`,
        layer,
        bottomY: SIDE_GROUND_Y,
        baselineY,
        depthBias: layer === "front" ? 20 : (layer === "world" ? 0 : -20),
        perspectiveScale: layer === "front" ? 1.05 : 1,
        groundAnchor: [0.5, 1],
        contactMode: "opaque-bottom",
        legacyFallback: true,
      };
    });
    const architecture = [];
    const routeWidth = Math.max(2500, Number(game.side?.width) || 0);
    if (environmentIndex === 0) {
      const sequence = [
        "mur-platre-intact",
        "mur-platre-fume",
        "mur-platre-lattis",
        "mur-porte-service",
        "mur-fenetre-barreaux",
        "mur-volets-pluie",
        "mur-cedre-brule",
        "mur-quarantaine",
        "mur-pierre-jokamachi",
      ];
      for (let x = 0, index = 0; x < routeWidth; x += 126, index += 1) {
        const file = sequence[index % sequence.length];
        architecture.push({
          id: `legacy-safe-wall-${index}`,
          file,
          image: bitmapAssets.alleyWalls[file],
          x,
          width: Math.min(132, routeWidth - x + 6),
          layer: "back",
          bottomY: SIDE_GROUND_Y,
          baselineY: SIDE_GROUND_Y,
          depthBias: -40,
          perspectiveScale: 1,
          groundAnchor: [0.5, 1],
          contactMode: "opaque-bottom",
          legacyFallback: true,
        });
      }
    } else if (environmentIndex === 2) {
      const shoji = rawProps.find((prop) => prop.file === "mur-shoji")?.image;
      for (let x = 0, index = 0; x < routeWidth; x += 166, index += 1) {
        architecture.push({
          id: `legacy-safe-shoji-${index}`,
          file: "mur-shoji",
          image: shoji,
          x,
          width: Math.min(176, routeWidth - x + 10),
          layer: "back",
          bottomY: SIDE_GROUND_Y,
          baselineY: SIDE_GROUND_Y,
          depthBias: -35,
          perspectiveScale: 1,
          groundAnchor: [0.5, 1],
          contactMode: "opaque-bottom",
          legacyFallback: true,
        });
      }
    }
    const fallback = [...architecture, ...normalized];
    fallbackWorldPropsCache.set(environmentIndex, fallback);
    return fallback;
  }

  function legacyDoorFootprints() {
    const portals = authoredSidePortals();
    return portals.filter(p => !p.hideWorldPortal && !p.rescue && isLegacyCampaignShortcut(p))
      .map(p => ({ x: p.x, half: (shortcutGateWidth(p, portals) || sideDoorArt(p).width) / 2 }));
  }

  function currentWorldProps() {
    if (previewEnvironmentIndex !== null) {
      return coherentFallbackWorldProps(previewEnvironmentIndex);
    }
    const areaProps = currentSideArea()?.props;
    if (Array.isArray(areaProps)) {
      const shortcuts = game.campaignCompatibilityMode ? legacyDoorFootprints() : null;
      return areaProps
        .filter(prop => worldPropIsVisible(prop, shortcuts))
        .map((prop) => ({
          ...prop,
          image: worldPropImageByFile(prop.file),
        }));
    }
    return ALLOW_LEGACY_LAYOUT
      ? coherentFallbackWorldProps(currentSideEnvironmentIndex())
      : [];
  }

  // Ancrages sur les surfaces opaques : centre de l'attache puis largeur
  // de la sangle. Les casiers s'ouvrent sur le battant du bas, à gauche.
  const SUPPLY_FACES = {
    "wicker-baskets": [0.49, 0.73, 0.36],
    "sake-casks": [0.50, 0.49, 0.82],
    "tonneau-provisions": [0.50, 0.52, 0.92],
    "coin-lockers": [0.37, 0.80, 0.20],
    "vending-machine": [0.42, 0.82, 0.53],
    "courier-bot": [0.51, 0.56, 0.54],
  };

  function drawSupplySeal(file, x, bottomY, sprite, opened) {
    const [u, v, span] = SUPPLY_FACES[file];
    const r = Math.round(sprite.width * span / 2);
    ctx.save();
    ctx.translate(Math.round(x + sprite.width * u), bottomY - Math.round(sprite.height * (1 - v)));
    if (opened) {
      // Trappe vide. Le châssis reste posé sur ses pieds ou ses chenilles.
      const h = file === "coin-lockers" ? 9 : 5;
      ctx.fillStyle = "#100e19";
      ctx.fillRect(-r, -h, r * 2, h * 2);
      ctx.fillStyle = "#273342";
      ctx.fillRect(-r + 1, -h + 2, r * 2 - 2, h * 2 - 4);
      ctx.fillStyle = "#0e1520";
      ctx.fillRect(-r + 1, -h + 2, r * 2 - 4, h * 2 - 6);
      ctx.fillStyle = "#8097a4";
      ctx.fillRect(-r, h - 1, r * 2, 1);
      ctx.fillStyle = "#b52f24";
      ctx.fillRect(-r + 1, h - 2, 4, 3);
      ctx.fillRect(-r + 2, h + 1, 2, 2);
    } else {
      ctx.fillStyle = "#300f15";
      ctx.fillRect(-r, -2, r * 2, 4);
      ctx.fillRect(-5, -8, 10, 16);
      ctx.fillStyle = "#ffd26e";
      ctx.fillRect(-r, -1, r * 2, 1);
      ctx.fillRect(-4, -7, 8, 14);
      ctx.fillStyle = "#bd271e";
      ctx.fillRect(-3, -6, 6, 12);
      ctx.fillStyle = "#fff3b7";
      ctx.fillRect(-1, -4, 2, 8);
      ctx.fillRect(-2, -2, 4, 1);
      ctx.fillRect(-2, 1, 4, 1);
      if (!game.settings?.reducedMotion) {
        const glint = Math.sin(game.elapsed * 3);
        if (glint > 0.5) {
          ctx.globalAlpha *= (glint - 0.5) * 2;
          ctx.fillRect(0, -7, 9, 1);
          ctx.fillRect(4, -11, 1, 9);
        }
      }
    }
    ctx.restore();
  }

  function drawBrokenProp(image, x, bottomY, width, sealed, material = "wood") {
    // Garder le pied du sprite et sa texture sous la cassure dentelée.
    ctx.save();
    ctx.translate(Math.round(x), bottomY);
    const scale = width / 48;
    const bounds = opaqueGroundBoundsForImage(image);
    const cracked = Boolean(SCENERY_BURSTS[material]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 0; i <= 12; i++) {
      const jag = (i * 13 + Math.round(width)) % 7;
      ctx.lineTo(Math.round(i * width / 12), -Math.max(1, Math.round((4 + jag) * scale)));
    }
    ctx.lineTo(width, 0);
    ctx.clip();
    // Une source détruite ne doit plus alimenter l'éclairage indirect.
    const height = Math.round(width * bounds.h / bounds.w);
    drawOpaqueBitmap(image, 0, -height, width, height, bounds);
    ctx.restore();
    ctx.save();
    ctx.translate(Math.round(x + width / 2), bottomY);
    ctx.scale(scale, scale);
    for (const sign of [1, -1]) {
      ctx.scale(sign, 1);
      ctx.fillStyle = cracked ? "#181727" : "#402125";
      ctx.fillRect(4, -4, 12, 4);
      ctx.fillStyle = cracked ? "#777789" : material === "straw" ? "#d9b560" : "#cf9451";
      ctx.fillRect(5, -4, 10, 1);
      ctx.fillRect(16, -2, 4, 2);
      if (sealed) {
        ctx.fillStyle = "#bd3426";
        ctx.fillRect(2, -3, 5, 2);
      }
    }
    ctx.restore();
  }

  // Le couvercle tourne d'un radian pour un rayon parcouru, y compris
  // lorsque le choc l'envoie vers la gauche ou qu'il ralentit.
  function drawRollingLid(flight) {
    const x = rollingPosition(flight);
    const metal = flight.from.file === "recycling-bins";
    ctx.save();
    ctx.translate(Math.round(x), SIDE_GROUND_Y - 10);
    ctx.fillStyle = "#0e0b15a8";
    ctx.fillRect(-10, 8, 20, 2);
    ctx.rotate((x - sceneryX(flight.from)) / 10);
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#1a1820";
    ctx.fillRect(-10, -10, 20, 20);
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = metal ? "#526876" : "#965631";
    ctx.fillRect(-9, -9, 18, 18);
    for (let i = -6; i <= 6; i += 4) {
      ctx.fillStyle = metal ? "#263449" : "#472821";
      ctx.fillRect(i, -9, 1, 18);
      ctx.fillStyle = metal ? "#9cc4ca" : "#dc995c";
      ctx.fillRect(i + 1, -9, 1, 18);
    }
    ctx.fillStyle = metal ? "#b3dfdb" : "#f2c58a";
    ctx.fillRect(-4, -4, 8, 2);
    ctx.fillRect(-4, 3, 8, 2);
    ctx.restore();
  }

  // Les points du trajet vivent dans le monde. En FPS chacun reçoit sa
  // propre profondeur et repasse derrière les murs et les combattants.
  function sceneryTrail(flight, player, visible) {
    if (flight.rolling) return drawRollingLid(flight);
    const { from, to, mission, kind, age, duration } = flight;
    const arc = kind === "arc";
    const impact = kind === "impact";
    const progress = Math.min(1, age / duration);
    const x0 = sceneryX(from, mission), dx = sceneryX(to, mission) - x0;
    const cos = player && Math.cos(player.angle), sin = player && Math.sin(player.angle);
    const focal = W / (2 * Math.tan(FOV / 2));
    const count = arc ? 17 : 14;
    let tail = null;
    for (let i = count; i >= 0; i--) {
      const t = arc ? progress * (1 - i / count) : progress - i * 0.036;
      if (t < 0) continue;
      const x = x0 + t * dx;
      const jitter = ((i * 19 + Math.floor(age * 24) * 7) % 13) - 6;
      const height = 13 + (arc ? jitter : 4 * t * (1 - t) * (impact ? 27 : 15) + jitter * i / count);
      let center = x, y = SIDE_GROUND_Y - height, scale = 1, depth;
      if (player) {
        const px = x - player.x, py = from.y + t * (to.y - from.y) - player.y;
        depth = px * cos + py * sin;
        if (depth < 0.55 || depth > 9) { tail = null; continue; }
        scale = H / (64 * depth);
        center = W / 2 + (py * cos - px * sin) * focal / depth;
        y = H / 2 + (32 - height) * scale;
      }
      const point = { kind, center, y, depth, scale, i, tail: arc ? tail : null,
        opacity: 1 - 0.85 * i / count, spin: progress * 9 + i };
      if (visible) visible.push({ trail: point, depth });
      else drawSceneryMote(point);
      tail = point;
    }
  }

  function drawSceneryMote({ center, y, scale, depth, kind, i, tail, opacity, spin }) {
    const effect = SCENERY_BURSTS[kind];
    ctx.save();
    if (depth) {
      const left = Math.min(center, tail?.center ?? center) - 6 * scale;
      const width = Math.abs(center - (tail?.center ?? center)) + 12 * scale;
      if (left > W || left + width < 0 || !clipBillboardToDepth(left, width, depth, scale * 9)) {
        ctx.restore();
        return;
      }
    }
    ctx.globalAlpha *= opacity;
    if (effect) {
      ctx.globalCompositeOperation = "screen";
      if (!i || (kind === "arc" && i % 4 === 0)) fpsPropGlow(center, y, scale * (i ? 9 : 18), effect.color);
      if (tail) {
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = scale * 2;
        ctx.beginPath();
        ctx.moveTo(tail.center, tail.y);
        ctx.lineTo(center, y);
        ctx.stroke();
        ctx.strokeStyle = effect.core;
        ctx.lineWidth = scale * 0.7;
        ctx.stroke();
      }
    }
    ctx.translate(Math.round(center), Math.round(y));
    ctx.scale(scale, scale);
    if (kind === "impact") {
      ctx.rotate(spin);
      const size = i ? 2 + i % 3 : 10;
      ctx.fillStyle = "#512f21";
      ctx.fillRect(-size / 2, -2, size, 4);
      ctx.fillStyle = "#ffd08b";
      ctx.fillRect(-size / 2, -2, size - 1, 2);
    } else if (kind === "spores" || kind === "mist") {
      ctx.globalAlpha *= 0.55;
      const r = 3 + i % 4;
      ctx.fillStyle = effect.color;
      ctx.fillRect(-r, -r + 2, r * 2, r * 2 - 4);
      ctx.fillRect(-r + 2, -r, r * 2 - 4, r * 2);
      ctx.fillStyle = effect.core;
      ctx.fillRect(-1, -2, 2, 2);
    } else {
      ctx.fillStyle = effect.color;
      if (kind === "fire") ctx.fillRect(-2, -5 - i % 5, 4, 6);
      ctx.fillStyle = effect.core;
      ctx.fillRect(-1, -1, i ? 2 : 4, i ? 2 : 4);
    }
    ctx.restore();
  }

  // Découper la texture en six éclats. La trajectoire est calculée dans
  // le repère du meuble pour retrouver les mêmes débris après une reprise.
  function drawFurnitureFragments(prop, x, ground, width, material, age) {
    const b = opaqueGroundBoundsForImage(prop.image);
    const surface = scenerySurface(prop.image);
    const height = width * b.h / b.w;
    const metal = material === "arc" || material === "metal" || material === "mist";
    const edge = metal ? "#94b2c3" : material === "straw" ? "#f8d783" : "#c58d50";
    const sway = Math.round(prop.x * 17) % 7;
    ctx.save();
    ctx.translate(x + width / 2, ground);
    ctx.fillStyle = "rgba(14,8,17,.47)";
    ctx.beginPath();
    ctx.ellipse(0, -width * 0.045, width * 0.77, width * 0.074, 0, 0, 2 * Math.PI);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const col = i % 3, row = i < 3 ? 0 : 1;
      const seed = (sway + i * 5) % 7;
      const sign = col === 1 ? (row ? 1 : -1) : col - 1;
      const fall = 0.32 + seed * 0.025;
      const t = Math.min(1, age / fall);
      const bounce = clamp((age - fall) / (metal ? 0.14 : 0.09), 0, 1);
      const lift = t * (1 - t) * (1.45 + seed * 0.19) + bounce * (1 - bounce) * (metal ? 0.46 : 0.24);
      const dx = (col - 1) / 3 + sign * (0.1 + seed * 0.035) * (t + bounce * 0.24);
      const turn = sign * (Math.PI + (seed - 3) * (metal ? 0.29 : 0.14)) * (0.92 * t + 0.08 * bounce);
      const w = width / 3 * (1 - 0.16 * t);
      const h = height * (1 - t) / 2 + Math.min(height / 2, width * 0.16) * t;
      // Même le coin le plus bas reste sur le sol après rotation.
      const foot = (Math.abs(w * Math.sin(turn)) + Math.abs(h * Math.cos(turn))) / 2;
      const up = Math.max(foot, height * (0.75 - row / 2) * (1 - t)) + width * lift;
      ctx.save();
      ctx.translate(width * dx, -up);
      ctx.rotate(turn);
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(w * 0.22, -h * 0.33);
      ctx.lineTo(w / 2, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w * 0.2, h * 0.3);
      ctx.lineTo(-w / 2, h / 2);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = metal ? "#222532" : "#42262a";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.drawImage(surface, b.x + col * b.w / 3, b.y + row * b.h * 0.43,
        b.w / 3, b.h * 0.43, -w / 2, -h / 2, w, h);
      ctx.fillStyle = edge;
      ctx.fillRect(-w / 2, -h / 2, w, Math.max(1, width * 0.027));
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSceneryFire(prop, x, ground, width, remaining) {
    const still = game.settings?.reducedMotion;
    const phase = (still ? 0 : Math.floor(game.elapsed * 12) / 12) + prop.x;
    const heat = Math.min(1, remaining);
    ctx.save();
    ctx.translate(x + width / 2, ground);
    ctx.scale(width / 48, width / 48);
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha *= heat;
    fpsPropGlow(0, -9, 41 + 3 * Math.sin(phase * 9), "#bc3910");
    for (let i = 0; i < 9; i++) {
      const offset = (i - 4) * 4;
      const flicker = phase * 7 + i * 2.4;
      const high = Math.round(heat * (19 - Math.abs(offset) * 0.68 + 5 * Math.sin(flicker)));
      for (let j = 0; j < high; j += 2) {
        const half = Math.max(1, Math.round(4 * (1 - j / high)));
        const drift = Math.round(j * 0.18 * Math.sin(flicker + j * 0.29));
        ctx.fillStyle = j < high * 0.3 ? "#fff294" : j < high * 0.65 ? "#ff8e14" : "#da340d";
        ctx.fillRect(offset + drift - half, -6 - j, 2 * half, 2);
      }
      const spark = (phase * 0.94 + i * 0.36) % 1;
      ctx.fillStyle = spark > 0.62 ? "#ba3b20" : "#ffd871";
      ctx.fillRect(offset + Math.round(5 * Math.sin(flicker)), -5 - Math.round(spark * 38), 1, 2);
    }
    ctx.restore();
  }

  // Origine au pied du décor. Le même effet suit la caméra en vue de côté
  // et la profondeur en FPS, dans le découpage des murs de son support.
  function drawSceneryDebris(prop, x, bottomY, width, fps = false) {
    const material = SCENERY_MATERIAL[prop.file];
    const hit = game.brokenScenery.get(prop.id);
    const burst = SCENERY_BURSTS[hit.kind];
    const age = hit === -1 ? Infinity : game.elapsed - hit.time;
    const moving = !game.settings?.reducedMotion && age >= 0 && age < 0.72;
    if (material === "cones") {
      const bounds = opaqueGroundBoundsForImage(prop.image);
      const height = Math.round(width * bounds.h / bounds.w);
      // Sur la planche de 389 px, les deux socles debout se terminent aux
      // colonnes 121 et 213. Chacun bascule sur le bord extérieur de son pied.
      const first = Math.round(width * (121 - bounds.x) / bounds.w);
      const pair = Math.round(width * (213 - bounds.x) / bounds.w);
      const left = (moving ? Math.min(1, age / 0.27) : 1) * Math.PI / 2;
      const right = (moving ? clamp((age - 0.04) / 0.28, 0, 1) : 1) * Math.PI / 2;
      const surface = scenerySurface(prop.image);
      ctx.save();
      ctx.translate(x, bottomY);
      ctx.rotate(-left);
      ctx.drawImage(surface, bounds.x, bounds.y, 121 - bounds.x, bounds.h, 0, -height, first, height);
      ctx.restore();
      const slide = Math.round(height * Math.sin(right) ** 2 / 2);
      ctx.save();
      ctx.translate(x + pair - slide, bottomY);
      ctx.rotate(right);
      ctx.drawImage(surface, 121, bounds.y, 92, bounds.h, first - pair, -height, pair - first, height);
      ctx.restore();
      // Le troisième est déjà couché. Le choc le fait glisser au sol.
      ctx.drawImage(surface, 213, bounds.y, bounds.x + bounds.w - 213, bounds.h,
        x + pair + slide, bottomY - height, width - pair, height);
      return;
    }
    if (prop.file === "bassin-purification" || prop.file === "campfire-ring") {
      const bounds = opaqueGroundBoundsForImage(prop.image);
      const height = width * bounds.h / bounds.w;
      ctx.save();
      if (prop.file === "bassin-purification") {
        // Le conduit en bambou cède, le rebord et la cuve restent en place.
        ctx.beginPath();
        ctx.rect(x, bottomY - 0.71 * height, width, height);
        ctx.clip();
      } else ctx.filter = "grayscale(1) brightness(0.65)";
      drawOpaqueBitmap(prop.image, x, bottomY - height, width, height, bounds);
      ctx.restore();
    } else {
      drawBrokenProp(prop.image, x, bottomY, width, false, material);
      if (material !== "spores" && material !== "fire") {
        drawFurnitureFragments(prop, x, bottomY, width, material, moving ? age : Infinity);
      }
    }
    const fire = game.sceneryFires.get(prop.id);
    if (fire?.end > game.elapsed) drawSceneryFire(prop, x, bottomY, width, fire.end - game.elapsed);
    if (!moving || (!burst && !fps)) return;
    const t = age / 0.72;
    const mist = hit.kind === "mist" || hit.kind === "spores";
    const arc = hit.kind === "arc";
    const opacity = ctx.globalAlpha;
    const color = burst?.color || (material === "straw" ? "#dfba6a" : "#ae7349");
    ctx.save();
    ctx.translate(x + width / 2, bottomY);
    ctx.scale(width / 48, width / 48);
    if (burst) {
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = opacity * (1 - t) * 0.68;
      fpsPropGlow(0, -18 - 12 * t, 34 + 35 * t, color);
    }
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      const spread = 8 + (i * 11) % 46;
      const px = Math.round(side * (t * spread + i % 7));
      const py = Math.round(-13 - t * (35 + (i * 17) % 66) + (mist ? 0 : t * t * 118));
      if (py > -4) continue;
      ctx.globalAlpha = opacity * (1 - t) * (mist ? 0.48 : 1);
      ctx.fillStyle = i % 3 ? color : (burst?.core || "#fff3b1");
      if (mist) {
        const r = Math.round(2 + t * 7);
        ctx.fillRect(px - r, py - r, r * 2, r + 2);
        ctx.fillRect(px - r + 2, py - r - 2, r * 2 - 4, r + 6);
      } else if (arc && !(i % 3) && t < 0.6) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(px * 0.7, py * 0.6);
        ctx.lineTo(px * 0.2, py * 0.55);
        ctx.lineTo(px, py);
        ctx.stroke();
      } else {
        ctx.fillRect(px, py, burst ? 2 : 5, 2);
      }
    }
    ctx.restore();
  }

  function drawModularWorldProp(prop) {
    const bottomY = prop.bottomY ?? SIDE_GROUND_Y;
    const perspectiveScale = Number(prop.perspectiveScale)
      || clamp(1 + (bottomY - SIDE_GROUND_Y) * 0.012, 0.86, 1.12);
    const width = prop.width * perspectiveScale;
    const centeredX = prop.x - (width - prop.width) / 2;
    if (!nearSideViewport(centeredX, width) || !bitmapReady(prop.image)) return false;
    if (previewEnvironmentIndex == null && game.brokenScenery.has(prop.id) && isReactiveDetail(prop, currentSideArea())) {
      drawSceneryDebris(prop, centeredX, bottomY, width);
      return true;
    }
    const supply = currentSideArea()?.supply;
    const sealedProp = previewEnvironmentIndex == null && supply?.propId === prop.id;
    const opened = sealedProp && game.openedSupplyIds.has(supply.id);
    if ((opened && supply.material === "wood")
        || (prop.destructible && currentSideMassiveBoss()?.brokenPropIds?.includes(prop.id))) {
      drawBrokenProp(prop.image, centeredX, bottomY, width, opened);
      return true;
    }
    // Une silhouette qui passe derrière un paravent ou un brasero doit
    // rester lisible. Fondu spatial indépendant de la cadence des images.
    const alpha = ctx.globalAlpha;
    if (prop.baselineY > SIDE_GROUND_Y) {
      const bounds = opaqueGroundBoundsForImage(prop.image);
      if (bounds) {
        const top = bottomY - width * bounds.h / bounds.w;
        const clearance = actor => Math.max(
          centeredX - actor.x - actor.w, actor.x - centeredX - width,
          top - actor.y - actor.h,
        );
        let gap = clearance(game.side.player);
        for (const enemy of game.side.enemies) {
          if (isEnemyVisible(enemy)) gap = Math.min(gap, clearance(enemy));
        }
        ctx.globalAlpha = alpha * (0.32 + 0.68 * clamp(gap / 20, 0, 1));
      }
    }
    const sprite = drawGroundedWorldSprite(prop.image, centeredX, bottomY, width);
    if (sprite && sealedProp) drawSupplySeal(prop.file, centeredX, bottomY, sprite, opened);
    if (sprite && previewEnvironmentIndex == null && !game.settings?.reducedMotion) {
      currentAtmosphere()?.propEffect(ctx, prop.file, centeredX + width / 2, bottomY, sprite);
    }
    ctx.globalAlpha = alpha;
    if (prop.objectiveTargetId) drawSideObjectiveEffect(prop, centeredX + width / 2, bottomY);
    return true;
  }

  function drawBackProps(worldProps) {
    const props = worldProps
      .filter((prop) => (prop.layer || "back") === "back")
      .sort((a, b) =>
        (a.baselineY ?? a.bottomY ?? SIDE_GROUND_Y)
          - (b.baselineY ?? b.bottomY ?? SIDE_GROUND_Y)
        || (Number(a.depthBias) || 0) - (Number(b.depthBias) || 0)
        || a.x - b.x);
    let drawn = false;
    for (const prop of props) {
      drawn = drawModularWorldProp(prop) || drawn;
    }
    return drawn;
  }

  function drawDetachedEnemyEquipment(enemy) {
    const hazard = enemy.detachedEquipment;
    const image = weaponBitmapForEnemy(enemy);
    if (!hazard?.active || !bitmapReady(image)) return false;
    const width = Math.max(72, Number(hazard.width) || 120);
    if (hazard.weaponId === AKA_USHI_YOKE) {
      // Une fois arraché le joug repose à plat, les pointes vers la route.
      // Conserver toute la largeur du piège et raccourcir son axe de fuite.
      const bounds = opaqueGroundBoundsForImage(image);
      if (!bounds) return false;
      const bottom = hazard.bottomY || SIDE_GROUND_Y;
      const height = Math.round(width * 0.24);
      ctx.save();
      ctx.fillStyle = "rgba(18, 12, 21, .46)";
      ctx.beginPath();
      ctx.ellipse(hazard.x, bottom - height * 0.37, width / 2, height * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      drawOpaqueBitmap(image, hazard.x - width / 2, bottom - height, width, height, bounds);
      ctx.restore();
      return true;
    }
    return drawGroundedWorldSprite(
      image,
      hazard.x - width / 2,
      hazard.bottomY || SIDE_GROUND_Y,
      width,
    );
  }

  function drawSideDepthScene(side, props = currentWorldProps()) {
    const sceneEntries = [];
    if (previewEnvironmentIndex == null) {
      for (const piece of game.looseArmor) {
        if (!piece.mission) sceneEntries.push({ kind: "armor", payload: piece,
          baseline: piece.y, depthBias: 0, tieOrder: 1.5, x: piece.x });
      }
    }
    if (previewEnvironmentIndex == null && !game.settings?.reducedMotion) {
      for (const flight of game.sceneryFlights) {
        if (!flight.mission) sceneEntries.push({ kind: "flight", payload: flight,
          baseline: SIDE_GROUND_Y, depthBias: -1, tieOrder: 0, x: flight.from.x });
      }
    }
    for (const prop of props) {
      const layer = prop.layer || "back";
      if (!["world", "front"].includes(layer)) continue;
      sceneEntries.push({
        kind: "prop",
        payload: prop,
        baseline: prop.baselineY ?? prop.bottomY ?? SIDE_GROUND_Y,
        depthBias: Number(prop.depthBias) || 0,
        tieOrder: -1,
        x: prop.x,
      });
    }
    // Les appuis se dessinent devant leur support. Les objets ramassables
    // restent visibles sur le décor, derrière les acteurs.
    for (const item of side.pickups) {
      if (!item.taken) sceneEntries.push({
        kind: "pickup", payload: item,
        baseline: SIDE_GROUND_Y, depthBias: 0, tieOrder: 0.5, x: item.x,
      });
    }
    for (const platform of currentSidePlatforms()) {
      if (platform.visual === false) continue;
      sceneEntries.push({
        kind: "platform", payload: platform,
        baseline: SIDE_GROUND_Y, depthBias: 0, tieOrder: 0, x: platform.x,
      });
    }
    for (const enemy of side.enemies) {
      if (enemy.detachedEquipment?.active) {
        sceneEntries.push({
          kind: "equipment",
          payload: enemy,
          baseline: enemy.detachedEquipment.bottomY || SIDE_GROUND_Y,
          depthBias: 0.1,
          tieOrder: 1,
          x: enemy.detachedEquipment.x,
        });
      }
      if (!isEnemyVisible(enemy)) continue;
      sceneEntries.push({
        kind: "enemy",
        payload: enemy,
        // Un saut change l'altitude, jamais la profondeur dans la rue.
        baseline: SIDE_GROUND_Y,
        depthBias: 0,
        tieOrder: 1,
        x: enemy.x,
      });
    }
    sceneEntries.push({
      kind: "player",
      payload: side.player,
      baseline: SIDE_GROUND_Y,
      depthBias: 0,
      tieOrder: 2,
      x: side.player.x,
    });

    sceneEntries.sort((a, b) =>
      a.baseline - b.baseline
      || a.depthBias - b.depthBias
      || a.tieOrder - b.tieOrder
      || a.x - b.x);
    for (const entry of sceneEntries) {
      if (entry.kind === "prop") drawModularWorldProp(entry.payload);
      else if (entry.kind === "flight") sceneryTrail(entry.payload);
      else if (entry.kind === "platform") drawPlatform(entry.payload);
      else if (entry.kind === "pickup") drawPickup(entry.payload);
      else if (entry.kind === "equipment") drawDetachedEnemyEquipment(entry.payload);
      else if (entry.kind === "armor") {
        const piece = entry.payload;
        drawLooseArmor(piece, piece.x + piece.dx * armorTravel(piece), piece.y, 52);
      }
      else if (entry.kind === "enemy") drawZombie2d(entry.payload);
      else drawSamurai2d(entry.payload);
    }
  }

  function roadPixel(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(2 * x) / 2, Math.round(2 * y) / 2, w, h);
  }

  function roadsideShadow(x, radius, alpha) {
    ctx.fillStyle = "rgba(12,9,23," + alpha + ")";
    ctx.beginPath();
    ctx.ellipse(x, -0.5, radius, 1.5, 0, 0, TAU);
    ctx.fill();
  }

  // Les deux paires de pattes travaillent en diagonale. Le balancement
  // dépend du chemin parcouru pour conserver les appuis pendant la fuite.
  function drawRoadAnimal({ kind, time, walking, stride, lift }) {
    const fox = kind === "fox";
    const ink = "#171224", fur = fox ? "#bc5b31" : "#59637b";
    const light = fox ? "#fcab50" : "#b3c2ce", cream = "#f4deb2";
    const step = walking ? Math.sin(stride * 0.48) : 0;
    const low = walking ? Math.round(Math.abs(step)) : Math.round(2 * lift);
    roadsideShadow(0, 12, 0.62);
    for (const hip of [-6, 5]) {
      for (const side of [-1, 1]) {
        const paw = hip + (step * 3 + 1) * side * Math.sign(hip);
        const up = walking && Math.cos(stride * 0.48) * side * hip > 0 ? 2 : 0;
        roadPixel(paw - 1, -6, 2, 6 - up, ink);
        roadPixel((hip + paw) / 2 - 1, -7, 3, 4, side > 0 ? fur : ink);
        roadPixel(paw, -1 - up, 2, 1, side > 0 ? cream : ink);
      }
    }
    ctx.translate(0, low);
    for (let i = 9; i >= 0; i--) {
      const x = -6 - i * (fox ? 1.35 : 0.76);
      const y = -8 - (fox ? 0.2 * i + 1.5 * Math.sin(i * 0.48 + time * 3) : i + Math.sin(time * 2 + i * 0.55));
      const size = fox ? Math.round(Math.sin(i / 10 * Math.PI) * 3) + 2 : 1;
      roadPixel(x - 0.5, y - 0.5, 3, size + 1, ink);
      roadPixel(x, y, 2, size, i > 7 ? cream : fur);
      roadPixel(x, y, 2, 1, i > 7 ? cream : light);
    }
    roadPixel(-8, -10, 16, 6, ink);
    roadPixel(-7, -10, 14, 5, fur);
    roadPixel(-7, -11, 5, 2, fur);
    roadPixel(-6, -11, 5, 1, light);
    roadPixel(-3, -10, 7, 0.5, light);
    roadPixel(-8, -8, 2, 3, fur);
    for (let i = 0; i < 4; i++) {
      roadPixel(-6 + i * 2, -10 + (i % 2), 0.5, 2.5, fox ? "#f48d4d" : "#33324e");
      roadPixel(-4 + i * 2, -6.5 + (i % 2), 2, 1, fox ? "#80302b" : "#30344f");
    }
    roadPixel(-2, -6, 9, 2, cream);
    roadPixel(3, -12, 5, 7, fur);
    roadPixel(5, -14, 7, 6, ink);
    for (const x of [5, 9]) {
      roadPixel(x, -16, 1, 4, ink);
      roadPixel(x, -15, 2, 2, fur);
      roadPixel(x + 1, -14, 1, 3, light);
    }
    roadPixel(5, -13, 6, 4, fur);
    roadPixel(5, -13, 6, 1, light);
    roadPixel(4, -11, 3, 1, light);
    roadPixel(11, -12, 1.5, 2, fur);
    roadPixel(9, -12, 2, 2, ink);
    roadPixel(9.5, -12, 1, 1, "#ffe893");
    roadPixel(8, -10, 5, 0.5, light);
    roadPixel(7, -10, fox ? 7 : 5, 2, cream);
    roadPixel(fox ? 13 : 11, -11, 2, 2, ink);
    roadPixel(5, -9, 3, 3, cream);
    if (!fox) {
      roadPixel(4, -10, 3, 1, "#dd5948");
      roadPixel(7, -8, 1, 1, "#ffcb54");
    }
  }

  function drawRoadBirds({ kind, time, lift }) {
    const white = kind === "egret";
    const ink = "#100e1f", wing = white ? "#c4d2e1" : "#364163";
    const edge = white ? "#ffeed0" : "#929ac0";
    for (let i = -1; i <= 1; i++) {
      const rise = clamp(lift * 1.3 - (i + 1) * 0.145, 0, 1);
      const phase = time * 15 + i * 2;
      ctx.save();
      const dx = i * (17 + rise * 27) + rise * (48 + Math.sin(phase * 0.18) * 9);
      if (rise < 0.25) roadsideShadow(dx, 6, 0.5 - rise * 2);
      ctx.translate(Math.round(dx), Math.round(-rise * (116 + 28 * i + Math.sin(phase / 2) * 3)));
      if (i === -1 && !rise) ctx.scale(-1, 1);
      if (!rise) {
        roadPixel(-1, -5, 1, 5, ink);
        roadPixel(2, -5, 1, 5, ink);
      }
      ctx.translate(0, white ? -4 : 0);
      if (!rise && white) for (const x of [-1, 2]) roadPixel(x, -4, 1, 4, "#926139");
      const neck = white && !rise ? 6 : 1;
      const peck = !rise && Math.sin(time * 4 + i * 3) > 0.64;
      roadPixel(-6, -7, 10, 5, ink);
      roadPixel(-5, -7, 9, 4, wing);
      roadPixel(-8, -6, 5, 2, ink);
      roadPixel(-4, -7.5, 6, 1, edge);
      roadPixel(-6, -5, 8, 1, white ? "#8d94b0" : "#222445");
      roadPixel(-6, -4, 3, 0.5, edge);
      roadPixel(3, peck ? -6 : -6 - neck, 2, peck ? 3 : neck + 2, wing);
      const head = peck ? -4 : -9 - neck;
      roadPixel(3, head, 4, 4, ink);
      roadPixel(3, head, 4, 2, edge);
      roadPixel(5, head + 1, 1, 1, ink);
      roadPixel(7, head + 2, white ? 5 : 3, 1, white ? "#ffbf5d" : ink);
      if (rise) {
        const flap = Math.sin(phase);
        for (let j = 0; j < 10; j++) {
          const y = -7 - flap * (j + 1) + Math.max(j - 5, 0) * Math.cos(phase);
          roadPixel(-j, y, 6 - Math.floor(j / 2), 3, wing);
          roadPixel(-j, y - 1, 6 - Math.floor(j / 2), 1, edge);
        }
      }
      ctx.restore();
    }
  }

  const TRAVELLER_ROBES = {
    "Sōta": ["#815037", "#dbaa60"], Kiyo: ["#65375e", "#eb97ab"],
    Fumi: ["#91695c", "#eec598"], Yae: ["#613544", "#ed7764"],
    Minoru: ["#52623c", "#b2be71"], Jin: ["#43345e", "#b39adc"],
    Ume: ["#61354d", "#d38484"], Aoi: ["#547185", "#b9edff"],
    Nagi: ["#533477", "#d792ff"], Sen: ["#196474", "#91e4f6"],
  };

  function drawPasserby({ kind, time, lift, stride, walking, person }, era) {
    const guard = kind === "watch", umbrella = kind === "umbrella";
    const modern = era === 3 || era === 4;
    const neon = era === 4;
    const ink = "#161224", shade = "#242038", skin = "#d09772";
    const robe = TRAVELLER_ROBES[person?.[0]];
    const coat = robe ? robe[0] : guard ? "#34465b" : umbrella ? "#8f4048" : kind === "farmer" ? "#966039" : "#40636c";
    const trim = robe ? robe[1] : guard ? "#c8874e" : umbrella ? "#de765e" : kind === "farmer" ? "#d29c54" : "#79a19d";
    const accent = neon ? "#fb74d4" : modern ? "#80e3ea" : "#f9bf64";
    const phase = stride * 0.27;
    const step = walking ? Math.sin(phase) : 0;
    const duck = !walking && !guard ? Math.round(lift * 9) : 0;
    const bob = duck || (walking ? Math.round(Math.abs(step) * 2) : Math.round(Math.sin(time * 2.2)) / 2);
    roadsideShadow(0, 14, 0.56);
    // Sabots et revers de pantalon, puis ourlet par-dessus le genou en flexion.
    for (const sign of [-1, 1]) {
      const knee = 3 * sign + step * sign * 2 + duck / 2;
      const foot = sign * (2 + step * 6);
      const rise = walking && Math.cos(phase) * sign > 0 ? 2 : 0;
      roadPixel(foot - 2, -8, 4, 8 - rise, ink);
      roadPixel(foot, -5, 1, 4 - rise, sign > 0 ? trim : shade);
      roadPixel(foot - 1, -3 - rise, 6, 3, ink);
      roadPixel(foot, -3 - rise, 4, 1, sign > 0 ? "#ac845d" : "#635369");
      roadPixel(knee - 3, -13 + duck * 0.5, 6, 7, ink);
      roadPixel(knee - 2, -11 + duck * 0.5, 3, 5, sign > 0 ? "#4c4660" : shade);
    }
    ctx.translate(0, bob);
    roadPixel(-7, -31, 14, 21, ink);
    roadPixel(-6, -29, 12, 17, coat);
    roadPixel(-8, -15, 16, 5, ink);
    roadPixel(-7, -15, 14, 4, coat);
    roadPixel(-7, -12, 14, 1, trim);
    for (let i = 0; i < 7; i++) {
      const flare = i / 2 + step;
      roadPixel(-6 - flare, -17 + i, 4 + flare, 1, shade);
      roadPixel(-6 - flare, -17 + i, 0.5, 1, trim);
      roadPixel(-2 - flare * 0.65, -17 + i, 1.5, 1, coat);
      roadPixel(2 + flare, -17 + i, 1, 1, trim);
      roadPixel(1 + flare, -17 + i, 1, 1, shade);
    }
    roadPixel(-6, -21, 12, 3, shade);
    roadPixel(-6, -21, 12, 1, accent);
    roadPixel(3, -22, 3, 3, trim);
    // Bras éloigné puis baluchon ou plaques de la ronde.
    if (!guard) {
      roadPixel(-11, -29, 8, 13, ink);
      roadPixel(-10, -28, 6, 11, modern ? "#383956" : "#835033");
      roadPixel(-10, -28, 6, 2, modern ? "#705a85" : "#c69055");
      roadPixel(-8, -28, 1, 11, trim);
      roadPixel(-10, -24, 6, 1, modern ? accent : "#dcb273");
      roadPixel(-10, -26, 6, 0.5, ink);
      roadPixel(-9, -22, 4, 4, shade);
      roadPixel(-9, -21, 3, 2, modern ? "#60526e" : "#96563d");
      roadPixel(-8.5, -22, 1, 1, accent);
    } else {
      roadPixel(-8, -29, 7, 9, ink);
      for (let j = 0; j < 3; j++) roadPixel(-8, -28 + j * 3, 7, 1, j ? "#76616d" : trim);
      roadPixel(-6, -20, 2, 5, shade);
      roadPixel(-6, -15, 3, 2, skin);
    }
    // Profil, foulard et visage dans l'ombre du chapeau.
    roadPixel(-3, -39, 10, 9, ink);
    roadPixel(2, -36, 5, 5, skin);
    roadPixel(7, -34, 1, 2, skin);
    roadPixel(7.5, -34, 0.5, 1, "#ffca89");
    roadPixel(1, -35, 2, 3, "#854139");
    roadPixel(4, -34, 1, 1, "#fdb27a");
    roadPixel(3, -36, 4, 1, "#834439");
    roadPixel(5, -35, 2, 1, ink);
    roadPixel(-4, -32, 10, 3, "#6a3140");
    roadPixel(-4, -31, 10, 1, neon ? accent : "#bf6250");
    for (let i = 0; i < 11; i++) {
      const flutter = Math.sin(i * 0.43 + time * 4) * i * 0.17;
      roadPixel(-3 - i, -31 + flutter + i * 0.4, 1, i < 8 ? 2 : 1, "#812f43");
      roadPixel(-3 - i, -31 + flutter + i * 0.4, 1, 0.5, neon ? accent : "#d16d52");
    }
    if (modern) {
      roadPixel(-4, -39, 11, 4, ink);
      roadPixel(-3, -40, 8, 2, "#5e6274");
      roadPixel(-1, -40, 5, 0.5, "#a095a5");
      roadPixel(-3, -38, 2, 0.5, "#686075");
      roadPixel(-4, -38, 2, 9, shade);
      roadPixel(2, -34, 6, 3, "#b0bace");
      roadPixel(2, -34, 3, 2.5, "#647698");
      roadPixel(3, -32, 5, 0.5, "#8491aa");
      if (guard || neon) {
        roadPixel(-3, -37, 12, 3, shade);
        roadPixel(3, -36, 6, 1, accent);
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const half = 3 + i * (guard ? 1 : 2);
        roadPixel(1 - half, -43 + i, 2 * half + 2, 2, ink);
        roadPixel(2 - half, -43 + i, 2 * half, 1, guard ? "#4f4a61" : "#a57741");
        roadPixel(half - 2, -43 + i, 4, 1, guard ? "#aba09c" : "#efbf72");
        if (!guard) for (const rib of [-1.6, -1, 0, 0.8, 1.5]) roadPixel(2 + i * rib, -43 + i, 0.5, 1, "#684333");
      }
      roadPixel(guard ? -7 : -11, -38, guard ? 18 : 26, 1, "#ffc874");
      if (guard) {
        roadPixel(3, -44, 2, 6, trim);
        roadPixel(4, -43, 0.5, 4, "#ffe286");
        roadPixel(2, -39, 4, 1, "#e69050");
      }
    }
    if (umbrella) {
      roadPixel(9, -49, 1, 30, "#201328");
      roadPixel(10, -47, 1, 26, "#c67d62");
      for (let i = 0; i < 7; i++) {
        const half = 4 + Math.round(13 * Math.sqrt(i / 6));
        roadPixel(1 - half, -51 + i, 2 * half, 2, ink);
        roadPixel(2 - half, -51 + i, 2 * half - 2, 1, neon ? "#824387" : "#b53c43");
        roadPixel(half - 3, -51 + i, 3, 1, neon ? "#d762cc" : "#e97544");
        for (const side of [-1, 1]) roadPixel(2 + side * i * 1.4, -51 + i, 1, 1, "#68273d");
      }
      roadPixel(-16, -45, 34, 1, accent);
      roadPixel(1, -53, 2, 2, ink);
    }
    const hand = guard ? -22 - Math.round(lift * 8) : umbrella ? -24 : -16 + step * 2;
    const reach = guard ? 12 : umbrella ? 8 : step * 5 + 2;
    roadPixel(0, -29, 7, 11, ink);
    roadPixel(1, -28, 5, 9, coat);
    roadPixel(1, -28, 5, 1, trim);
    roadPixel(2, -27, 1, 7, shade);
    for (let j = 0; j < 7; j++) {
      const x = 4 + (reach - 4) * j / 6;
      const y = -21 + (hand + 21) * j / 6;
      roadPixel(x - 1.5, y - 2.5, 4, 5, ink);
      roadPixel(x - 1, y - 2, 3, 4, j > 4 ? trim : coat);
      roadPixel(x - 1, y - 2, 3, 0.5, j > 4 ? "#f3ce88" : trim);
    }
    roadPixel(1, -26, 5, 0.5, shade);
    roadPixel(1, -24, 4, 0.5, trim);
    roadPixel(5, -27, 0.5, 4, trim);
    roadPixel(reach, hand - 1, 3, 3, skin);
    if (!guard) return;
    roadPixel(14, hand - 4, 1, 9, trim);
    roadPixel(14, hand - 4, 5, 1, ink);
    roadPixel(18, hand - 4, 1, 5, ink);
    roadPixel(14, hand, 9, 11, ink);
    roadPixel(15, hand + 1, 7, 9, modern ? "#3d8fb5" : "#cb4f21");
    roadPixel(16, hand + 1, 5, 9, accent);
    for (let j = 2; j < 10; j += 3) roadPixel(15, hand + j, 7, 1, "#572b44");
    roadPixel(18, hand + 2, 2, 6, "#fff4d5");
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= 0.43 + lift * 0.24;
    fpsPropGlow(18, hand + 5, 16 + lift * 8, accent);
  }

  function drawRoadDrone({ time, lift }) {
    const high = 68 + Math.round(4 * Math.sin(time * 3) + lift * 18);
    const scan = 14 + Math.round(20 * Math.sin(time * 2) * (1 - lift) + 32 * lift);
    const accent = lift > 0.3 ? "#eb74c5" : "#63deeb";
    roadsideShadow(0, 11, 0.29);
    ctx.translate(0, -high);
    ctx.fillStyle = accent + "20";
    ctx.beginPath();
    ctx.moveTo(2, 3);
    ctx.lineTo(scan - 11, high);
    ctx.lineTo(scan + 11, high);
    ctx.fill();
    roadPixel(scan - 10, high - 1, 21, 1, accent + "60");
    roadPixel(-14, -4, 28, 4, "#191932");
    for (const x of [-10, 10]) {
      roadPixel(x - 2, -6, 4, 9, "#403958");
      roadPixel(x - 5, -6, 11, 1, accent);
      roadPixel(x - 1, -3, 2, 2, "#a88295");
      roadPixel(x - 2, 1, 4, 1, "#64b5b7");
      roadPixel(x, -6, 2, 1, "#e0fdff");
    }
    roadPixel(-7, -6, 14, 11, "#180e29");
    roadPixel(-5, -7, 11, 3, "#536689");
    roadPixel(-6, -5, 13, 1, "#bfddeb");
    roadPixel(-3, -7, 4, 1, "#ebf9fc");
    roadPixel(-6, 3, 10, 0.5, "#6f628e");
    roadPixel(-4, -2, 10, 4, "#49365c");
    roadPixel(1, -2, 4, 3, accent);
    roadPixel(3, -1, 2, 2, "#effffc");
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= 0.58;
    fpsPropGlow(3, 0, 10, accent);
  }

  // Papillons autour des lampes, éclaireurs mécaniques dans les salles techniques.
  function drawLampWing(x, y, beat, mechanical) {
    const span = 1 + Math.round(3 * Math.abs(Math.sin(beat)));
    const tint = mechanical ? "#6ee4ed" : "#ffd58a";
    roadPixel(x - 1, y - 1, 2, 4, "#21192b");
    for (const sign of [-1, 1]) {
      const start = x + (sign > 0 ? 1 : -span - 1);
      roadPixel(start, y - 2, span, 2, mechanical ? "#899abd" : "#ca8967");
      roadPixel(start, y - 2, span, 1, mechanical ? "#acf5ff" : "#fff3c0");
      roadPixel(start, y, span, 2, mechanical ? "#3d527c" : "#b7593f");
      roadPixel(start, y, span - 1, 1, tint);
    }
    roadPixel(x - 1, y, 2, 2, tint);
    ctx.save();
    // Un reflet sur les ailes ne doit pas saturer le faisceau qu'elles traversent.
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha *= 0.26;
    fpsPropGlow(x, y, 9, tint);
    ctx.restore();
  }

  function drawRoadsideLife(side) {
    if (previewEnvironmentIndex != null) return;
    const era = currentSideEnvironmentIndex();
    for (const actor of side.roadside) {
      if (!nearSideViewport(actor.x - 110, 220)) continue;
      ctx.save();
      ctx.translate(Math.round(actor.x), actor.y);
      ctx.scale(actor.facing, 1);
      const { kind, time, lift } = actor;
      if (kind === "fox" || kind === "cat") drawRoadAnimal(actor);
      else if (kind === "raven" || kind === "egret") drawRoadBirds(actor);
      else if (kind === "drone") drawRoadDrone(actor);
      else if (kind === "moth") {
        for (let i = 0; i < 4; i++) {
          const t = time * (1 + i * 0.3) + i * 2;
          drawLampWing(Math.cos(t) * (18 + lift * 35), -47 - i * 10 + Math.sin(t * 2) * 10 - lift * 30, t * 9, era === 4);
        }
      } else {
        ctx.scale(1.16, 1.16);
        drawPasserby(actor, era);
      }
      ctx.restore();
    }
  }

  function drawVillage(side, props) {
    const environmentIndex = currentSideEnvironmentIndex();
    const hasGeneratedBackdrop = (previewEnvironmentIndex == null && currentSideArea()?.scenery?.panorama)
      || bitmapReady(bitmapAssets.parallaxBackgrounds[environmentIndex]?.sky)
      || bitmapReady(bitmapAssets.sideBackgrounds[environmentIndex]);
    const tiles = bitmapAssets.platformTiles[environmentIndex];
    const groundTile = bitmapAssets.groundVisuals[
      currentSideArea()?.groundVisual
    ] || tiles?.ground;
    const hasBackProps = drawBackProps(props);
    const visualGroundY = SIDE_GROUND_Y - SIDE_GROUND_VISUAL_OVERLAP;
    const visualGroundDepth = SIDE_GROUND_DEPTH + SIDE_GROUND_VISUAL_OVERLAP;
    ctx.fillStyle = hasGeneratedBackdrop ? "rgba(16, 14, 19, .72)" : "#161219";
    ctx.fillRect(0, visualGroundY, side.width, visualGroundDepth);
    if (!drawContinuousGroundSprite(
      groundTile,
      0,
      visualGroundY,
      side.width,
      visualGroundDepth,
    )) {
      ctx.fillStyle = hasGeneratedBackdrop ? "rgba(72, 49, 40, .78)" : "#2a2020";
      ctx.fillRect(0, visualGroundY, side.width, 7);
      ctx.fillStyle = "#42302a";
      for (let x = 0; x < side.width; x += 18) {
        ctx.fillRect(x, visualGroundY + 7 + (x % 3), 11, 3);
      }
    }

    // Maisons et accessoires restent des sprites indépendants des quatre
    // couches : chaque prop peut être déplacé sans recoller le fond.
    if (hasGeneratedBackdrop || hasBackProps) return;

    const houses = [75, 560, 1030, 1290, 1580, 1860, 2260];
    for (let i = 0; i < houses.length; i++) {
      const x = houses[i];
      const h = 58 + (i % 3) * 12;
      ctx.fillStyle = "#171417";
      ctx.fillRect(x, SIDE_GROUND_Y - h, 105, h);
      ctx.fillStyle = "#30211e";
      ctx.beginPath();
      ctx.moveTo(x - 12, SIDE_GROUND_Y - h);
      ctx.lineTo(x + 52, SIDE_GROUND_Y - h - 25);
      ctx.lineTo(x + 117, SIDE_GROUND_Y - h);
      ctx.fill();
      ctx.fillStyle = i % 2 ? "#b7482c" : "#6f2d25";
      ctx.fillRect(x + 25, SIDE_GROUND_Y - h + 22, 10, 14);
      ctx.fillRect(x + 69, SIDE_GROUND_Y - h + 22, 10, 14);
      if (i === 1 || i === 4) {
        ctx.fillStyle = "#e47732";
        ctx.fillRect(x + 27, SIDE_GROUND_Y - h + 24, 6, 9);
        ctx.fillRect(x + 71, SIDE_GROUND_Y - h + 24, 6, 9);
      }
    }
    for (let x = 330; x < side.width; x += 430) {
      drawBamboo(x, SIDE_GROUND_Y, 1 + (x % 3) * 0.12);
    }
  }

  function drawBamboo(x, ground, scale) {
    ctx.fillStyle = "#17261d";
    for (let i = 0; i < 4; i++) {
      const bx = x + i * 9;
      const h = (70 + i * 17) * scale;
      ctx.fillRect(bx, ground - h, 4, h);
      ctx.fillStyle = "#2e4930";
      for (let y = ground - h + 14; y < ground; y += 16) ctx.fillRect(bx - 1, y, 6, 2);
      ctx.fillStyle = "#17261d";
      ctx.fillRect(bx - 10, ground - h + 20, 11, 3);
      ctx.fillRect(bx + 4, ground - h + 34, 12, 3);
    }
  }

  function drawTorii(x, y, castle) {
    ctx.fillStyle = castle ? "#401b1d" : "#6e1d24";
    ctx.fillRect(x - 44, y + 20, 9, 96);
    ctx.fillRect(x + 35, y + 20, 9, 96);
    ctx.fillStyle = castle ? "#622426" : "#a32a31";
    ctx.fillRect(x - 58, y + 9, 116, 11);
    ctx.fillRect(x - 48, y + 26, 96, 7);
    ctx.fillRect(x - 64, y + 5, 128, 5);
    ctx.fillStyle = "#171016";
    ctx.fillRect(x - 27, y + 51, 54, 65);
    if (castle) {
      ctx.fillStyle = "#21171b";
      ctx.fillRect(x - 92, y - 40, 184, 65);
      ctx.beginPath(); ctx.moveTo(x - 112, y - 40); ctx.lineTo(x, y - 86); ctx.lineTo(x + 112, y - 40); ctx.fill();
    }
  }

  // Début du tablier dans le sprite opaque. Les chaînes et garde-corps
  // passent au-dessus des pieds, y compris sur les échafaudages modernes.
  const PLATFORM_DECK_INSET = {
    0: { ledge: 0.04, short: 0.04, roof: 0.04 },
    1: { ledge: 0.60, beam: 0.49 },
    2: { ledge: 0.54, short: 0.54, beam: 0.52, roof: 0.48 },
    3: { beam: 0.45, scaffold: 0.69 },
    4: { beam: 0.60, roof: 0.07, step: 0.22 },
    5: { ledge: 0.16, short: 0.14, scaffold: 0.12 },
    6: { beam: 0.57, roof: 0.41, scaffold: 0.18 },
  };

  function drawHearthGuide(guide) {
    if (!nearSideViewport(guide.x - 26, 52)) return;
    const t = guide.time;
    const wing = Math.round(7 * Math.sin(t * 9));
    const cyber = currentSideEnvironmentIndex() === 4;
    const accent = cyber ? "#88cbff" : "#7ffad8";
    ctx.save();
    ctx.translate(Math.round(guide.x), Math.round(guide.y + 3 * Math.sin(t * 4)));
    ctx.scale(guide.facing || 1, 1);
    ctx.globalAlpha = 0.4;
    fpsPropGlow(0, 0, 24, "#2ab7b7");
    ctx.globalAlpha = 1;
    // Grue de papier. Les plis des deux ailes passent de part et d'autre du corps.
    const fold = (color, ...points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
      ctx.fill();
    };
    fold("#2d747e", -5, 1, 1, -6 - wing, 4, 1);
    fold(accent, -15, -4, 4, 3, 10, -5, 16, -2, 9, -8, 3, -1);
    fold("#fff3c2", -5, 2, 3, 4, 10, -6, 1, 0);
    fold("#d6fff5", -11, -5 - wing, -2, 3, 4, 1);
    fold("#52c9bf", -11, -5 - wing, -2, 3, -4, 0);
    ctx.fillStyle = "#f57045";
    ctx.fillRect(8, -8, 3, 2);
    if (!game.settings?.reducedMotion) {
      for (let i = 0; i < 7; i++) {
        const k = (t + i / 7) % 1;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = accent;
        ctx.fillRect(-8 - Math.round(k * 23), Math.round(4 * Math.sin(6 * k + t) + 10 * k), 2, 2);
      }
    }
    ctx.restore();
  }

  function drawHearthBridge(p) {
    const t = game.settings?.reducedMotion ? 0 : game.elapsed;
    const modern = [3, 4].includes(currentSideEnvironmentIndex());
    const gold = modern ? "#8ba6e2" : "#eaac54";
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = "#081925cc";
    ctx.fillRect(0, 0, p.w, 6);
    ctx.fillStyle = "#64edd0";
    ctx.fillRect(0, 0, p.w, 1);
    ctx.fillStyle = "#368d93";
    ctx.fillRect(0, 4, p.w, 1);
    const n = Math.round(p.w / 13);
    for (let j = 0; j < n; j++) {
      const start = Math.round(j * p.w / n), end = Math.round((j + 1) * p.w / n);
      const wave = Math.sin(t * 4 - j * 0.7);
      ctx.fillStyle = wave > 0.6 ? "#dffff3" : "#68b9b7";
      ctx.fillRect(start + 1, 1, end - start - 2, 2);
      if ((j + 2) % 4) continue;
      ctx.fillStyle = gold;
      ctx.fillRect(start - 1, 0, 2, 8);
      ctx.fillStyle = "#fff4c9";
      ctx.fillRect(start - 2 + Math.round(wave), 8, 4, 5);
      ctx.fillStyle = modern ? "#927ae4" : "#a63731";
      ctx.fillRect(start - 1 + Math.round(wave), 9, 2, 2);
    }
    for (const u of [0, p.w]) {
      ctx.fillStyle = "#1f1923";
      ctx.fillRect(u - 4, -10, 8, 18);
      ctx.fillStyle = gold;
      ctx.fillRect(u - 3, -8, 6, 14);
      ctx.fillStyle = "#194555";
      ctx.fillRect(u - 2, -6, 4, 11);
      ctx.fillStyle = "#a9ffed";
      ctx.fillRect(u - 1, -5, 2, 6);
      ctx.globalAlpha = 0.55;
      fpsPropGlow(u, -4, 16, "#4bf8dd");
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawPlatform(p) {
    if (p.visual === false || !nearSideViewport(p.x, p.w)) return;
    if (p.hearth) return drawHearthBridge(p);
    const environment = currentSideEnvironmentIndex();
    const tiles = bitmapAssets.platformTiles[environment];
    const metal = environment === 3 || environment === 4;
    const stone = p.surface === "stone" || p.surface === "castleStone";
    const shade = metal ? "#10111d" : "#1d1219";
    const middle = metal ? "#354052" : stone ? "#514a4a" : "#59392a";
    const edge = metal ? "#738598" : stone ? "#988979" : "#9c6d45";
    // Seuls les accès étroits culminent en haut d'un escalier. Les marches
    // larges, elles, portent sur toute la largeur du rectangle de collision.
    const stairs = p.tile === "step" && p.accessTo;
    const sill = p.visualSource?.mode === "ownerProp" || (p.tile === "step" && p.ownerPropId);
    const key = p.tile === "step" && !stairs
      ? (environment === 5 ? "roof" : "ledge")
      : tiles?.[p.tile] ? p.tile : "ledge";
    const tile = tiles?.[key];
    const visualHeight = p.visualHeight || Math.max(18, p.h);
    const inset = PLATFORM_DECK_INSET[environment]?.[key] || 0;
    // Un pilotis s'arrête sur le premier plancher en contrebas. Les
    // passerelles de sauvetage disposent déjà d'une charpente dédiée.
    if (!p.ownerPropId && !stairs && !currentSideArea()?.rescueRoute?.includes(p.id)) {
      const spans = p.supportXs ? p.supportXs.length - 1 : Math.max(1, Math.ceil((p.w - 32) / 96));
      for (let i = 0; i <= spans; i++) {
        const x = p.supportXs?.[i] ?? p.x + 16 + Math.round((p.w - 32) * i / spans);
        let base = SIDE_GROUND_Y;
        for (const below of currentSidePlatforms()) {
          if (below.y > p.y && below.x <= x && x < below.x + below.w) base = Math.min(base, below.y);
        }
        ctx.fillStyle = shade;
        ctx.fillRect(x - 4, p.y, 8, base - p.y);
        ctx.fillRect(x - 6, base - 5, 12, 5);
        ctx.fillStyle = middle;
        ctx.fillRect(x - 2, p.y, 5, base - p.y - 5);
        ctx.fillRect(x - 5, base - 4, 10, 2);
        ctx.fillStyle = edge;
        ctx.fillRect(x - 2, p.y, 1, base - p.y - 6);
      }
    }

    // Le chant ferme les bords biseautés des sprites au niveau jouable,
    // notamment les paliers de 20 px, et reste visible pendant le chargement.
    ctx.fillStyle = shade;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = middle;
    ctx.fillRect(p.x + 1, p.y + 1, p.w - 2, p.h - 3);
    ctx.fillStyle = edge;
    ctx.fillRect(p.x + 1, p.y, p.w - 2, 1);
    const bounds = stairs ? opaqueGroundBoundsForImage(tile) : opaqueBoundsForImage(tile);
    if (!bounds) return;
    if (stairs) {
      const railing = Math.round(visualHeight * inset / (1 - inset));
      drawOpaqueBitmap(tile, p.x + p.visualOffsetX, p.y - railing, p.visualWidth, visualHeight + railing, bounds);
      return;
    }
    // Sans plafond, couper les chaînes de suspension au ras du tablier.
    const trim = environment === 4 && key === "beam" ? 0.45
      : [1, 2, 6].includes(environment) ? inset : 0;
    const crop = Math.round(trim * bounds.h);
    const height = sill ? p.h : Math.min(SIDE_GROUND_Y - p.y, Math.round(visualHeight * (1 - trim)));
    const top = p.y - Math.round((sill ? p.h : visualHeight) * (inset - trim));
    drawTiledWorldSprite(tile, p.x, top, p.w, height, {
      x: bounds.x, y: bounds.y + crop, w: bounds.w, h: bounds.h - crop,
    });
  }

  function modularAnimationReady(animationSet, animation) {
    return Boolean(animationSet && bitmapReady(animationSet[animation]));
  }

  // Demander uniquement la planche voulue. En attendant, conserver le corps
  // déjà chargé du même personnage, avec les prises de la pose affichée.
  function availableAnimation(set, requested) {
    if (bitmapLoaded(set?.[requested])) return requested;
    if (bitmapLoaded(set?.idle)) return "idle";
    if (bitmapLoaded(set?.move)) return "move";
    return null;
  }

  function displayAnimation(set, requested) {
    requestBitmap(set?.[requested]);
    return availableAnimation(set, requested) || requested;
  }

  function animationSetForEnemy(enemy, fallbackIndex) {
    return animationSetForRosterEntry(enemy?.modularEntry)
      || bitmapAssets.modularEnemies[fallbackIndex];
  }

  function weaponKind(weaponAsset = {}) {
    const text = `${weaponAsset.weaponClass || ""} ${weaponAsset.animationProfile || ""} ${weaponAsset.family || ""} ${weaponAsset.id || ""} ${weaponAsset.name || ""} ${weaponAsset.file || ""}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    if (/tessen|eventail|warfan|\bfan\b/.test(text)) return "fan";
    if (/bouclier|plaque|carapace|joug|guard|shield/.test(text)) return "guard";
    if (/yari|naginata|shakujo|spear|lance|bambou|polearm|sodegarami|sasumata|tsukubo|nagamaki|\bbo\b|\bjo\b/.test(text)) return "pole";
    if (/otsuchi|maillet|belier|masse|marteau|taiko|kanabo|tetsubo|masakari|\bono\b|hammer|heavy/.test(text)) return "heavy";
    if (/tanto|jitte|hachiwari|wakizashi|short|dagger/.test(text)) return "short";
    if (/chaine|fleau|menotte|ancre|kusari|chigiriki|manriki|chain/.test(text)) return "chain";
    return "blade";
  }

  function drawWeaponImage(image, options) {
    const visible = opaqueBoundsForImage(image) || {
      x: 0,
      y: 0,
      w: image.naturalWidth,
      h: image.naturalHeight,
    };
    const {
      anchor = [0.16, 0.5],
      maxDimension = 44,
      widthBias = 1,
    } = options;
    const crop = options.crop || [visible.x, visible.y, visible.w, visible.h];
    const [sx, sy, sw, sh] = crop;
    const sourceMax = Math.max(sw, sh, 1);
    const drawWidth = sw / sourceMax * maxDimension * widthBias;
    const drawHeight = sh / sourceMax * maxDimension;
    const cropAnchor = options.anchorSpace === "crop"
      ? anchor
      : [
          (image.naturalWidth * anchor[0] - sx) / Math.max(1, sw),
          (image.naturalHeight * anchor[1] - sy) / Math.max(1, sh),
        ];
    ctx.drawImage(
      image,
      sx,
      sy,
      sw,
      sh,
      -drawWidth * cropAnchor[0],
      -drawHeight * cropAnchor[1],
      drawWidth,
      drawHeight,
    );
  }

  function weaponRigFrame(rigSet, animation, frame) {
    const frames = rigSet?.animations?.[animation];
    if (!Array.isArray(frames) || !frames.length) return null;
    const normalizedFrame = Math.abs(Math.floor(Number(frame) || 0)) % frames.length;
    const rig = frames[normalizedFrame];
    if (
      !rig
      || !Array.isArray(rig.primaryHand)
      || rig.primaryHand.length !== 2
      || !Array.isArray(rig.secondaryHand)
      || rig.secondaryHand.length !== 2
      || !Number.isFinite(rig.angle)
      || !Number.isFinite(rig.scale)
    ) return null;
    return rig;
  }

  // La pointe accompagne le geste, sans suivre les faux poignets du tissu.
  const FPS_POLE_PITCH = {
    idle: [-0.32, -0.34, -0.36, -0.34, -0.32, -0.32],
    move: [-0.24, -0.26, -0.28, -0.24, -0.26, -0.28],
    attack: [-0.32, -0.28, -0.12, 0.06, -0.08, -0.24],
    hurt: [-0.25, -0.37, -0.49, -0.51, -0.42, -0.34],
  };

  // Paumes des combattants dans une cellule ramenée à 96 × 128.
  // Une ligne par vue. Les quatre séries x,y suivent repos, marche, attaque
  // et impact. Une seule paire suffit si la main reste immobile. Le profil
  // droit est le miroir exact du gauche sauf lorsqu'il a sa propre ligne.
  const FIGHTER_HANDS = {
    "01-shibito-villager": {
      left: [[65,74,65,74,65,74,65,74,65,74,65,75], [61,69,66,69,82,67,72,72,70,72,70,74], [9,81,9,80,9,80,13,70,9,67,9,73], [33,75,33,75,23,77,16,66,67,73,68,73]],
      side: [[56,73,57,72,56,73,57,73,57,73,57,74], [54,69,57,69,66,66,62,62,61,59,61,64], [13,50,15,52,12,47,26,58,21,49,25,67], [40,74,37,59,35,76,32,65,58,73,58,73]],
      front: [[30,94,30,93,26,89,30,82,28,86,30,94], [33,90,30,89,24,87,28,83,25,86,28,83], [24,77,16,87,18,77,19,77,26,81,27,90], [26,83,39,92,37,94,36,95,20,85,27,91]],
      "front-left": [[30,93,30,93,27,89,25,84,23,88,31,93], [27,91,27,92,26,90,24,82,25,88,22,81], [22,76,18,87,17,78,16,74,20,85,24,91], [26,85,18,78,33,98,34,97,20,85,29,92]],
      "back-left": [[35,94,34,93,29,90,30,82,30,93,33,94], [22,88,28,90,32,88,23,78,26,86,26,84], [24,75,19,90,19,84,15,71,22,81,26,93], [26,85,26,80,38,98,28,95,26,89,32,92]],
      back: [[66,93,66,92,68,92,68,92,67,92,65,93], [57,97,70,83,60,95,58,96,56,95,57,96], [74,72,79,85,76,71,78,66,74,76,71,93], [69,82,74,71,62,96,59,97,73,88,66,91]],
      "front-right": [[61,95,63,94,65,93,65,93,66,92,62,95], [70,87,66,85,70,92,58,98,73,88,72,84], [72,79,77,86,83,77,87,81,70,92,67,95], [65,85,74,79,69,72,60,99,71,86,66,90]],
      "back-right": [[58,96,57,94,63,92,67,87,65,93,59,94], [69,82,66,87,72,79,71,83,73,77,69,82], [70,78,76,88,79,73,80,68,73,82,67,95], [67,82,74,76,55,98,53,95,71,92,63,91]],
    },
    "02-ashigaru-revenant": {
      left: [[57,73,57,74,57,73,57,73,56,73,56,73], [46,60,44,62,8,67,38,63,44,62,45,61], [9,62,9,74,9,70,9,67,7,67,7,77], [27,38,26,38,27,37,57,65,61,72,49,72]],
      side: [[53,72,53,73,53,72,52,72,52,73,52,72], [47,61,46,63,24,57,42,63,46,57,46,61], [20,40,17,48,14,38,17,40,17,42,12,44], [37,42,36,41,38,40,53,65,54,72,48,71]],
      front: [[30,90,30,89,30,88,30,89,30,90,30,90], [28,85,32,91,27,86,32,80,27,84,30,81], [32,79,25,82,21,82,21,81,23,82,27,81], [27,87,37,98,36,94,34,94,34,98,29,92]],
      "front-left": [[30,87,30,87,30,88,30,88,30,89,30,90], [36,93,29,84,24,82,24,78,26,87,24,80], [21,81,19,80,15,76,13,78,17,80,21,81], [30,88,33,96,31,94,32,93,34,97,28,90]],
      "back-left": [[33,91,33,90,32,89,32,89,33,91,33,92], [27,85,29,76,28,87,28,86,31,90,31,93], [22,76,23,73,16,63,15,62,20,65,25,69], [32,83,27,70,26,67,41,99,39,98,31,93]],
      back: [[64,89,63,90,63,90,64,88,63,90,63,90], [63,92,61,91,61,93,61,90,62,90,60,92], [61,93,61,90,68,60,61,92,61,91,60,94], [64,84,64,91,66,91,69,95,66,95,64,93]],
      "front-right": [[64,89,64,88,64,89,64,88,64,90,64,90], [68,73,67,81,70,82,70,81,69,85,68,78], [69,78,75,77,77,78,77,79,70,79,70,80], [64,87,63,100,68,96,69,95,67,98,65,91]],
      "back-right": [[61,89,62,87,62,87,62,86,62,90,62,90], [56,92,66,83,58,90,58,93,63,86,65,88], [69,74,72,68,75,62,76,62,72,69,66,78], [61,83,65,93,68,90,69,95,65,97,64,92]],
    },
    "03-kegare-sohei": {
      left: [[38,43], [10,75,8,78,11,86,16,75,15,74,15,77], [12,39,9,79,9,71,9,97,9,67,9,57], [29,53,29,52,58,70,59,70,70,75,72,82]],
      side: [[46,48], [21,53,18,52,19,60,25,50,27,57,23,51], [25,18,16,45,18,40,13,68,19,36,21,28], [39,55,39,50,53,61,54,69,59,68,61,73]],
      front: [[45,72], [29,82,29,88,26,83,30,78,28,84,37,97], [30,99,28,98,25,71,33,92,23,86,22,84], [28,84,31,98,30,96,28,97,21,84,23,88]],
      "front-left": [[39,72], [20,84,20,90,26,91,25,86,22,89,18,80], [37,99,22,72,18,71,26,95,24,92,16,87], [30,97,29,98,27,96,28,96,21,84,21,91]],
      "back-left": [[35,74], [24,87,27,81,22,80,24,86,22,90,25,88], [37,96,20,71,17,73,18,97,18,99,25,92], [36,87,35,101,25,90,20,82,25,94,27,95]],
      back: [[63,74], [63,101,59,101,66,97,59,103,63,95,64,87], [70,90,64,78,25,66,76,78,77,103,61,114], [53,92,55,101,71,86,77,74,70,91,68,92]],
      "front-right": [[54,72], [76,81,73,90,72,91,64,95,74,86,71,84], [74,85,70,85,32,70,69,89,77,62,74,84], [66,81,68,96,74,81,75,78,72,89,73,87]],
      "back-right": [[60,74], [69,86,68,87,62,96,67,89,68,96,69,96], [71,95,68,59,28,67,74,79,76,105,65,73], [63,90,64,94,73,89,73,80,70,94,67,95]],
    },
    "04-onryo-miko": {
      left: [[70,59,69,59,67,59,76,62,76,62,76,62], [85,46,86,44,85,43,87,43,87,49,87,43], [86,57,86,55,86,64,87,55,87,55,87,55], [65,65,70,67,71,68,70,51,68,50,67,75]],
      side: [[59,59,58,61,57,59,59,59,59,59,59,59], [66,48,66,47,66,47,67,46,69,45,68,40], [71,53,70,52,68,56,74,33,75,31,75,31], [53,44,55,47,55,45,56,54,57,60,68,36]],
      right: [[26,59,27,59,28,59,19,62,20,62,19,62], [9,45,10,44,10,44,8,43,8,48,8,43], [9,57,9,55,9,64,9,55,9,55,9,55], [30,65,25,67,24,68,25,51,27,50,28,75]],
      front: [[62,85,61,85,62,84,62,85,66,85,65,85], [60,78,59,77,60,76,58,77,57,77,59,75], [64,79,66,77,68,72,75,70,78,69,69,81], [60,88,54,69,51,72,55,95,56,98,55,100]],
      "front-left": [[30,89,31,87,31,87,32,87,36,87,36,87], [26,76,25,77,25,77,25,77,25,76,26,74], [23,77,22,76,18,72,18,67,16,66,24,77], [44,68,43,70,42,77,34,96,32,97,32,101]],
      "back-left": [[34,94,33,94,33,94,30,94,36,94,36,94], [28,75,26,73,28,74,28,71,27,72,26,71], [23,78,22,75,21,66,19,63,19,63,21,76], [34,72,34,72,35,75,35,79,33,83,32,87]],
      back: [[62,91,62,91,62,91,62,91,68,91,66,91], [68,72,67,72,67,72,67,68,67,72,67,65], [67,72,67,69,69,65,73,63,75,63,65,72], [60,84,58,94,59,93,58,96,60,97,61,102]],
      "front-right": [[63,85,63,85,65,85,66,85,70,85,70,85], [67,75,69,76,70,76,70,75,69,75,68,76], [68,81,71,80,74,74,77,70,85,65,68,84], [64,89,63,88,62,89,59,96,60,98,61,101]],
      "back-right": [[62,92,63,92,63,92,64,92,68,92,65,92], [68,70,68,71,67,70,68,70,69,72,69,68], [73,72,74,69,75,68,77,65,78,63,73,72], [62,71,63,71,60,72,61,77,62,80,62,83]],
    },
    "05-kabuto-brute": {
      left: [[66,81,66,82,66,81,66,81,66,81,66,81], [84,66,85,74,86,73,86,73,83,67,87,73], [46,24,42,27,53,17,72,70,77,87,19,92], [32,75,32,75,33,75,32,78,22,77,46,69]],
      side: [[60,79,59,79,59,78,59,79,59,79,59,79], [74,60,77,62,76,64,77,61,70,65,72,72], [40,23,38,23,53,25,71,73,76,82,29,87], [37,70,36,68,39,74,36,71,29,70,46,68]],
      front: [[22,92,22,93,21,91,22,92,22,94,22,92], [21,85,20,89,22,88,27,91,22,88,24,88], [38,46,42,44,41,40,45,99,38,105,28,107], [20,82,14,82,17,88,15,94,19,94,22,95]],
      "front-left": [[23,92,23,92,23,92,23,93,24,92,24,92], [18,87,19,89,23,87,22,90,21,88,22,86], [39,49,43,41,42,39,23,84,22,96,17,98], [20,74,22,80,17,83,16,92,20,93,24,96]],
      "back-left": [[29,93,27,93,27,93,27,93,27,94,28,93], [24,90,23,92,25,95,25,95,23,94,26,94], [48,43,42,47,41,52,24,90,26,95,20,99], [21,88,20,83,25,83,19,95,23,99,25,97]],
      back: [[71,93,70,92,71,92,71,93,70,93,70,93], [67,94,66,93,68,95,71,90,71,91,68,92], [55,44,52,44,52,45,67,88,69,95,75,96], [76,86,75,84,70,105,76,91,75,98,70,97]],
      "front-right": [[72,93,72,91,71,92,71,94,70,93,71,93], [78,85,76,90,74,89,69,90,72,91,71,94], [51,44,52,41,52,43,68,84,77,102,77,97], [75,76,76,81,77,85,74,94,73,95,71,100]],
      "back-right": [[67,92,66,91,66,90,67,92,67,93,67,93], [70,85,70,81,73,81,72,91,71,92,69,93], [49,51,51,43,54,50,78,94,67,99,66,95], [72,84,70,104,69,103,71,88,71,97,68,97]],
    },
    "06-daimyo-corrupted": {
      left: [[73,72,73,72,73,71,74,72,73,73,73,71], [87,74,87,77,87,72,84,70,88,74,87,72], [60,73,29,22,86,70,38,38,83,80,50,79], [47,71,46,71,46,72,76,60,83,65,80,68]],
      side: [[61,72,61,72,61,71,62,72,61,73,61,70], [74,59,74,62,72,61,69,64,75,59,73,60], [54,72,38,28,69,64,42,27,67,74,49,76], [47,62,46,61,46,60,66,46,66,65,65,68]],
      front: [[28,90,27,89,26,88,27,90,28,90,28,90], [28,96,29,99,22,87,27,99,25,94,24,94], [27,98,29,97,29,72,29,77,29,97,28,98], [31,96,29,95,29,100,27,100,29,95,30,97]],
      "front-left": [[26,89,26,87,30,89,29,93,26,89,26,90], [22,88,19,84,21,88,20,92,21,93,22,95], [26,96,26,96,17,78,28,80,26,80,27,98], [29,78,32,94,32,99,21,90,22,100,24,97]],
      "back-left": [[31,91,31,91,30,91,30,91,30,92,31,92], [22,84,22,85,33,95,20,86,23,88,36,96], [28,90,31,70,23,72,22,82,32,72,27,89], [37,97,33,101,27,79,24,88,24,99,30,94]],
      back: [[67,91,66,91,66,91,63,98,66,91,66,91], [67,96,66,94,65,94,68,93,66,94,62,89], [63,102,63,102,61,67,66,73,63,102,64,103], [66,103,69,100,72,98,68,103,69,99,66,103]],
      "front-right": [[69,88,68,89,69,87,68,89,69,88,68,88], [73,91,77,85,76,88,79,86,75,89,77,87], [67,84,63,71,73,74,64,82,67,94,69,97], [67,94,66,95,63,99,74,88,70,98,67,99]],
      "back-right": [[65,91,65,90,64,90,64,90,65,91,65,91], [60,97,62,96,61,94,72,85,59,97,72,86], [65,92,57,98,64,63,71,70,57,98,66,91], [59,80,67,100,69,98,64,102,71,97,69,98]],
    },
    "new-cyber-drone-corpse": {
      left: [[52,76,52,76,53,77,52,76,52,76,52,77], [64,77,67,76,63,77,73,76,73,76,65,64], [51,77,13,36,16,22,19,29,13,39,50,76], [45,64,45,64,45,64,31,45,50,56,42,66]],
      side: [[50,82,51,82,51,83,51,82,51,82,50,83], [59,83,61,82,58,83,64,82,64,82,59,72], [50,83,25,48,27,35,28,41,26,50,49,82], [46,71,46,72,46,73,37,55,49,65,44,74]],
      front: [[32,93,32,92,33,92,32,92,32,93,32,93], [32,91,32,89,30,92,32,89,34,89,31,92], [31,91,30,72,29,56,32,74,28,72,32,91], [29,83,33,94,34,96,33,96,24,82,32,93]],
      "front-left": [[33,93,33,92,33,91,33,91,33,94,32,93], [29,90,32,88,29,93,26,91,29,93,32,94], [30,88,25,71,27,58,29,68,23,70,31,87], [32,84,30,95,30,80,26,78,24,78,30,95]],
      "back-left": [[37,93,37,92,37,92,37,92,36,92,36,93], [31,92,28,91,32,93,28,94,32,91,33,98], [36,91,27,67,29,60,33,70,26,69,33,92], [33,83,34,90,31,81,33,75,36,99,29,95]],
      back: [[61,93,62,92,61,92,61,92,61,92,61,93], [64,91,62,89,63,91,62,88,62,87,63,91], [62,92,68,67,64,57,63,72,68,67,62,89], [62,83,59,91,58,92,59,98,57,91,64,95]],
      "front-right": [[61,93,63,91,62,91,62,92,62,93,61,93], [63,92,64,91,63,93,64,93,65,93,62,93], [63,90,68,73,64,58,63,75,68,79,62,87], [63,83,64,93,68,83,68,79,72,85,64,93]],
      "back-right": [[61,93,59,92,61,93,59,90,61,93,61,93], [64,93,64,93,64,93,64,93,65,94,57,95], [60,91,71,69,65,59,61,73,68,70,59,88], [59,84,58,95,55,100,61,99,69,79,61,94]],
    },
    "new-cyber-oni-frame": {
      left: [[66,73], [70,73,69,73,71,71,79,69,79,69,70,73], [86,66,56,24,54,24,20,91,14,93,15,94], [9,73,9,74,12,70,44,71,51,71,46,69]],
      side: [[60,79,60,79,60,80,60,80,60,80,59,80], [63,80,61,80,63,78,68,76,68,77,63,79], [77,63,53,37,52,37,22,83,17,86,18,86], [17,69,12,62,17,60,45,78,50,75,46,74]],
      front: [[24,94,25,94,24,94,24,94,24,95,25,95], [25,92,24,92,24,92,26,87,25,90,25,92], [17,93,27,41,31,40,27,69,39,102,44,102], [18,88,18,90,18,85,18,85,25,98,29,98]],
      "front-left": [[28,93,28,93,27,93,26,93,27,94,26,94], [26,93,24,92,21,87,24,89,25,91,26,92], [16,92,25,56,27,43,28,69,23,101,20,100], [18,88,17,86,23,101,26,98,25,96,26,99]],
      "back-left": [[27,94,26,94,27,94,27,94,27,94,25,94], [28,93,29,93,29,93,25,91,27,93,28,93], [16,97,28,54,27,48,25,68,28,85,25,104], [18,88,17,85,23,100,25,101,27,97,28,100]],
      back: [[70,94,70,94,70,93,70,94,70,94,70,94], [70,92,70,91,70,93,70,91,71,93,69,93], [79,93,69,58,65,44,66,64,66,92,72,104], [76,89,75,87,76,81,77,79,68,98,64,99]],
      "front-right": [[69,93,70,93,69,93,69,94,69,95,70,95], [70,93,73,92,70,92,70,93,71,93,70,93], [79,92,68,55,66,43,65,63,70,91,75,100], [76,88,77,89,71,99,71,98,69,98,65,100]],
      "back-right": [[67,93,67,93,68,93,68,93,68,93,68,93], [69,92,70,89,70,90,71,90,71,94,68,93], [76,94,67,47,63,45,61,74,69,102,72,101], [76,88,76,90,76,84,73,87,68,97,66,100]],
    },
    "new-modern-response-officer": {
      left: [[54,76,55,76,54,75,54,76,55,75,55,75], [19,65,68,75,71,75,22,70,68,75,68,75], [9,53,9,50,10,56,11,54,13,57,15,57], [15,41,10,50,19,44,14,58,18,65,59,77]],
      side: [[52,83,53,82,52,82,52,82,53,82,53,82], [29,73,61,82,63,82,31,77,61,81,61,81], [18,53,17,45,16,47,17,47,19,49,21,51], [27,51,22,55,29,54,24,61,28,73,55,83]],
      front: [[34,93,34,93,33,94,35,94,33,93,34,93], [34,86,31,92,36,85,31,91,36,86,33,93], [35,85,32,82,29,80,27,80,31,82,34,87], [26,82,28,90,34,97,35,94,29,98,31,98]],
      "front-left": [[33,93,33,92,34,92,35,91,35,92,34,92], [29,86,28,90,35,89,37,90,32,87,34,88], [25,87,24,86,20,82,19,83,22,86,24,88], [25,84,25,89,28,82,30,97,28,97,30,99]],
      "back-left": [[35,95,36,94,36,94,36,94,35,94,35,95], [29,94,28,90,38,94,29,95,30,93,32,97], [20,75,18,72,19,72,18,69,19,72,19,76], [27,83,24,92,34,95,28,89,30,99,29,100]],
      back: [[62,93,61,93,61,94,61,94,60,93,62,93], [62,86,63,93,61,90,64,94,63,93,62,90], [61,101,64,81,68,71,70,71,64,85,63,90], [71,84,67,90,62,99,65,96,67,99,64,100]],
      "front-right": [[60,92,60,91,60,91,61,93,61,93,61,94], [62,92,49,91,64,92,64,92,63,91,62,89], [70,85,69,83,72,82,74,83,69,84,67,90], [68,88,71,90,71,74,65,98,64,95,63,96]],
      "back-right": [[60,94,60,94,61,94,61,94,60,96,61,94], [63,89,64,89,61,93,66,89,63,95,62,95], [70,82,70,77,74,72,74,71,71,76,70,81], [69,84,70,88,68,74,67,93,65,98,63,100]],
    },
    "new-modern-riot-host": {
      left: [[53,70,53,70,53,70,53,70,53,70,53,71], [65,76,64,76,33,74,64,76,64,76,64,76], [7,56,7,56,7,55,7,56,7,56,7,56], [26,36,26,35,26,35,26,39,32,29,32,41]],
      side: [[51,77,51,77,51,77,51,77,51,77,51,78], [59,82,59,82,38,81,59,81,59,82,58,82], [14,49,13,47,14,48,12,46,13,46,13,47], [34,47,34,47,33,47,32,41,36,38,36,44]],
      front: [[26,91,28,92,26,92,32,94,29,92,26,93], [27,91,26,90,26,92,26,87,27,90,26,92], [24,85,26,82,25,78,23,77,26,80,25,86], [26,83,32,98,30,98,25,100,24,95,22,97]],
      "front-left": [[28,93,28,93,28,91,34,97,28,93,28,93], [25,90,25,91,31,100,26,89,33,87,31,90], [20,78,19,77,15,74,12,73,14,76,20,80], [31,74,26,94,27,97,22,98,24,97,25,101]],
      "back-left": [[31,93,32,92,34,92,38,97,31,92,31,93], [27,90,29,86,31,99,26,88,33,88,32,92], [18,75,27,74,17,72,15,71,18,72,21,77], [34,77,32,98,30,98,25,99,29,99,28,99]],
      back: [[63,92,63,91,63,92,59,93,62,91,63,92], [64,94,64,93,64,92,64,89,60,92,65,92], [62,94,66,77,66,75,67,72,65,96,64,95], [65,78,67,94,70,95,74,100,70,98,70,102]],
      "front-right": [[65,93,65,92,65,93,61,94,65,93,65,93], [69,89,67,92,62,100,69,92,58,89,62,88], [72,82,70,79,78,77,83,77,79,81,72,84], [65,77,63,100,67,97,74,92,73,92,71,100]],
      "back-right": [[62,93,63,92,63,93,57,96,63,92,63,92], [65,86,62,92,59,96,65,86,64,87,61,89], [67,80,71,73,76,71,78,69,75,71,71,76], [62,77,65,100,66,98,68,95,67,101,63,104]],
    },
    "s01-kusa-shinobi": {
      left: [[55,89], [23,81,20,86,20,86,20,90,20,89,20,85], [18,70,18,85,31,57,11,81,13,83,17,86], [33,72,31,71,40,61,28,75,30,77,35,79]],
      side: [[55,71], [19,45,14,51,13,50,14,57,15,56,14,50], [19,46,14,55,30,16,10,53,9,54,10,51], [33,42,27,24,40,21,27,45,29,48,33,40]],
      right: [[39,89,39,89,39,89,40,89,39,89,40,89], [72,81,74,86,75,86,75,90,74,89,74,85], [77,70,77,85,64,57,83,81,82,83,78,86], [62,72,63,71,54,61,67,75,65,77,59,79]],
      front: [[30,90,31,90,31,90,31,90,31,90,31,90], [37,79,38,79,38,78,35,80,34,79,34,80], [31,84,40,73,65,49,32,79,29,79,33,103], [21,72,26,100,25,99,27,97,27,100,21,98]],
      "front-left": [[30,88,30,88,30,88,30,88,31,87,31,89], [31,84,28,84,30,85,19,85,24,86,23,79], [22,80,18,87,62,59,9,84,14,82,12,75], [27,77,27,100,27,99,29,99,22,80,26,102]],
      "back-left": [[34,92,35,92,34,92,34,91,35,92,35,92], [30,83,32,87,31,84,36,94,36,94,36,95], [25,107,34,96,64,52,23,79,23,86,25,81], [23,69,30,99,30,102,30,101,30,100,28,100]],
      back: [[64,90,63,90,63,90,63,90,63,91,63,91], [59,91,60,93,59,88,66,85,65,85,65,85], [77,83,78,79,43,57,75,78,64,99,68,99], [72,79,66,97,71,85,64,98,66,100,79,79]],
      "front-right": [[63,90,62,90,63,90,61,91,62,91,63,90], [72,78,66,97,72,79,72,78,72,77,70,80], [81,74,70,74,41,58,75,75,69,81,78,74], [80,76,71,92,70,89,70,78,71,75,79,77]],
      "back-right": [[61,94,61,94,61,94,61,94,60,95,61,94], [66,80,69,84,70,87,67,84,64,82,68,94], [74,88,80,83,45,72,78,87,78,80,71,89], [74,86,73,89,75,91,75,86,72,86,72,87]],
    },
    "s02-doku-kunoichi": {
      left: [[55,87], [18,79,17,79,19,85,17,71,17,80,19,82], [15,73,16,84,14,80,14,80,14,73,21,58], [49,83,48,83,46,79,47,80,26,86,26,74]],
      side: [[55,75,55,76,55,76,55,75,55,76,55,76], [14,59,12,57,14,65,14,52,12,58,14,61], [13,56,14,69,14,67,12,64,12,56,21,45], [50,56,48,58,46,58,47,60,23,68,23,52]],
      right: [[39,87,39,87,39,87,40,87,39,87,40,87], [77,79,78,79,76,85,78,71,78,80,76,82], [80,73,78,84,80,80,81,80,81,73,74,58], [46,83,46,83,49,79,48,80,68,86,68,74]],
      front: [[34,87,34,87,34,87,34,86,34,87,34,86], [36,88,35,89,40,90,38,87,32,89,34,89], [34,91,31,89,17,78,8,68,31,94,35,90], [34,76,29,83,27,94,33,92,33,91,34,92]],
      "front-left": [[30,88,30,88,29,88,29,88,30,89,30,89], [26,90,16,73,17,80,31,88,17,74,17,75], [11,69,10,82,9,77,9,78,11,65,27,85], [17,76,15,82,23,89,26,89,19,83,31,89]],
      "back-left": [[32,89], [24,95,32,89,20,82,31,91,19,73,26,94], [20,71,15,70,14,72,13,69,12,67,20,67], [18,79,21,88,25,91,29,86,21,89,34,88]],
      back: [[64,88,64,89,65,90,64,88,64,88,65,90], [61,80,58,79,59,82,60,76,59,81,59,80], [64,94,68,89,71,69,67,89,67,90,66,95], [64,86,65,94,56,85,60,82,59,85,58,85]],
      "front-right": [[68,86,64,87,65,87,65,86,65,86,65,86], [78,75,80,74,79,78,75,83,74,81,80,77], [64,89,79,69,81,72,80,74,80,77,78,70], [72,77,68,84,65,90,65,86,67,86,68,91]],
      "back-right": [[61,88,60,87,59,88,60,88,61,88,61,87], [62,89,76,74,69,83,74,71,77,73,74,89], [72,72,76,74,84,76,82,77,79,72,67,108], [57,88,59,90,70,89,69,91,65,92,67,92]],
    },
    "s03-bakusai-runner": {
      left: [[60,71,59,71,59,71,58,73,59,71,60,70], [9,75,8,73,8,80,9,78,8,81,9,81], [13,71,9,78,10,73,10,82,9,75,9,77], [44,48,44,47,51,49,52,50,49,56,42,61]],
      side: [[56,71,55,70,54,71,54,72,55,71,56,69], [12,56,12,55,11,62,12,60,11,63,13,64], [25,70,12,59,13,52,13,64,12,55,23,75], [44,50,45,49,50,39,51,52,49,57,43,57]],
      front: [[27,91,28,91,30,94,30,97,30,100,30,102], [35,81,26,86,33,85,26,87,34,86,27,94], [29,95,23,87,23,86,25,79,25,80,28,94], [35,84,28,77,27,70,29,78,29,78,34,87]],
      "front-left": [[30,89,31,90,31,91,30,93,29,96,28,95], [19,82,24,90,25,86,26,93,25,90,25,93], [25,97,23,89,19,84,16,73,14,73,22,92], [27,84,25,78,26,73,25,78,25,82,26,90]],
      "back-left": [[33,92,32,92,31,96,29,100,28,102,27,103], [22,70,22,81,29,91,29,95,30,96,23,88], [26,95,23,87,21,83,14,76,12,76,26,93], [27,86,32,94,24,73,26,74,24,76,25,88]],
      back: [[66,90,67,91,66,94,67,97,67,98,68,100], [55,97,70,86,54,98,69,89,60,92,70,94], [69,96,72,84,72,82,71,71,71,73,69,95], [66,83,63,96,64,96,71,73,63,96,63,96]],
      "front-right": [[64,89,64,90,65,92,66,95,66,96,66,97], [69,82,72,85,66,90,70,89,70,91,72,90], [73,95,76,88,78,85,79,78,80,79,74,93], [68,83,70,78,70,71,69,72,68,77,68,88]],
      "back-right": [[63,91,64,92,65,97,66,99,66,102,67,102], [73,74,72,80,71,87,70,94,72,80,71,91], [69,91,71,82,73,81,79,73,79,71,70,90], [69,81,70,73,62,92,71,72,66,79,66,81]],
    },
    "s04-onibi-adept": {
      left: [[57,74,56,74,57,74,57,74,56,73,56,74], [63,79,54,79,56,78,38,76,53,78,63,79], [9,53,9,53,9,58,11,39,11,40,19,53], [33,57,32,57,56,72,56,72,40,67,37,70]],
      side: [[54,73,52,73,54,73,54,73,53,72,53,73], [58,77,52,77,54,76,41,75,51,76,58,77], [19,47,17,40,14,39,24,42,23,43,29,55], [37,56,36,55,55,58,55,52,42,56,39,60]],
      front: [[35,91,37,83,34,92,32,77,36,92,35,91], [36,90,36,90,34,90,33,87,33,90,36,89], [33,67,30,65,23,62,36,59,31,74,41,78], [27,81,30,87,28,81,27,81,32,89,34,86]],
      "front-left": [[32,91,32,83,37,85,34,70,29,77,31,91], [31,88,35,90,29,88,37,93,29,87,29,89], [29,83,17,66,14,66,21,69,21,85,24,79], [29,86,35,80,32,77,22,98,22,82,25,87]],
      "back-left": [[36,92,36,87,41,88,34,92,42,90,36,91], [32,92,35,88,32,91,28,89,32,89,32,88], [29,83,30,74,15,65,20,68,19,86,30,85], [27,87,34,85,26,84,27,79,22,86,25,93]],
      back: [[62,88,58,80,57,84,61,73,57,86,62,87], [64,87,62,84,63,83,60,82,61,85,64,90], [62,77,64,74,74,75,63,67,64,79,63,82], [73,80,67,81,71,92,72,95,66,79,62,81]],
      "front-right": [[61,91,60,84,56,85,62,92,61,92,61,91], [59,88,59,85,61,86,55,90,62,88,59,85], [60,84,77,69,84,68,72,73,67,89,67,82], [67,77,66,93,72,96,77,96,65,84,62,88]],
      "back-right": [[59,91,57,84,53,87,60,73,55,85,59,92], [63,92,61,92,57,93,62,92,63,92,61,93], [64,83,77,66,80,65,71,67,64,88,68,81], [65,85,54,86,66,96,72,99,60,87,59,91]],
    },
    "s05-raimei-yamabushi": {
      left: [[38,74], [50,86,49,85,51,87,56,83,55,82,51,86], [19,69,18,64,17,74,18,65,17,69,17,72], [30,71,31,68,32,66,37,69,27,76,38,79]],
      side: [[39,56], [50,65,49,64,51,67,56,62,54,61,52,66], [20,42,18,33,14,38,17,31,13,28,13,34], [29,43,31,37,32,34,36,28,23,33,36,42]],
      right: [[56,74], [45,86,45,85,44,87,38,83,40,82,43,86], [75,69,76,64,77,74,77,65,77,69,77,72], [65,71,63,68,62,66,57,69,67,76,57,79]],
      front: [[44,73], [29,90,29,87,31,87,28,83,31,88,32,88], [27,65,25,64,25,64,24,64,29,65,29,65], [33,83,30,102,28,101,27,104,27,101,15,115]],
      "front-left": [[39,76], [33,87,31,85,33,87,25,82,30,87,35,106], [31,88,20,65,15,69,18,61,19,64,28,103], [35,85,31,101,32,101,27,101,19,94,15,103]],
      "back-left": [[40,80], [29,87,28,87,29,90,27,91,29,92,28,90], [34,84,20,67,19,67,24,77,24,76,25,79], [33,85,36,86,31,104,31,104,30,103,30,96]],
      back: [[59,78], [62,89,58,86,60,87,62,86,62,87,61,89], [73,84,75,86,79,61,77,81,75,85,76,87], [66,86,69,94,70,94,70,95,70,94,71,102]],
      "front-right": [[56,76], [62,86,65,83,64,88,63,88,64,87,63,87], [62,83,78,67,78,66,76,66,63,82,70,77], [56,82,66,102,68,102,66,102,66,102,76,105]],
      "back-right": [[60,81], [61,88,60,87,60,87,61,87,61,86,62,87], [64,84,65,82,75,60,65,78,64,83,64,82], [67,83,70,90,67,93,66,93,66,93,71,97]],
    },
    "s06-oni-men-executioner": {
      left: [[66,81,66,81,66,80,66,80,67,80,66,81], [74,80,79,82,84,81,83,83,84,82,84,81], [54,89,14,59,38,20,44,23,57,91,57,91], [29,52,27,44,36,49,36,49,33,53,29,54]],
      side: [[60,79,60,78,60,78,60,78,60,78,59,78], [65,78,69,78,73,75,72,76,73,76,73,76], [54,71,21,46,40,21,44,23,56,76,56,76], [34,44,33,38,38,33,39,35,35,30,32,39]],
      front: [[25,95,25,95,23,93,23,94,24,95,25,94], [24,93,24,93,24,86,23,92,24,91,24,92], [41,94,32,76,42,49,40,45,43,101,44,102], [26,82,25,80,22,72,20,83,23,93,24,94]],
      "front-left": [[26,93,25,91,21,92,22,91,25,93,25,94], [27,93,21,92,21,82,23,89,24,92,27,92], [27,87,25,79,43,48,38,45,26,90,28,92], [24,85,23,73,20,71,24,83,20,90,24,94]],
      "back-left": [[29,95,27,95,27,93,26,91,26,93,27,95], [28,94,23,91,24,85,26,93,24,94,26,93], [27,91,24,83,43,48,45,45,17,96,23,98], [25,82,27,98,25,97,24,76,20,87,20,95]],
      back: [[70,94,71,94,72,93,72,94,71,94,71,94], [71,92,70,90,68,87,70,93,68,92,70,94], [68,85,67,75,52,49,52,43,68,81,65,87], [71,80,69,75,69,72,69,78,74,93,71,94]],
      "front-right": [[69,94,69,91,70,90,71,93,70,93,69,94], [69,93,69,92,68,88,66,86,68,89,69,92], [69,86,67,81,52,49,55,48,67,89,69,92], [68,79,67,97,70,94,72,82,72,89,69,94]],
      "back-right": [[68,94,67,94,69,92,69,93,69,94,69,94], [67,94,71,88,69,88,72,89,68,85,71,91], [67,90,71,82,52,51,54,48,75,98,72,96], [72,79,62,80,66,100,63,80,68,84,73,90]],
    },
    "s07-tessen-courtier": {
      left: [[58,76,59,76,58,76,59,76,58,76,58,76], [65,79,67,79,69,79,68,79,68,79,69,79], [57,79,9,78,9,86,8,77,10,68,8,68], [12,68,12,68,9,75,8,88,10,90,12,74]],
      side: [[53,75,53,75,53,75,53,75,53,74,53,75], [57,77,58,77,59,77,58,78,57,78,59,77], [53,71,13,46,16,63,14,47,21,48,25,62], [26,60,26,60,24,67,23,78,26,85,29,73]],
      front: [[33,93,34,98,33,97,35,88,38,94,33,92], [31,90,32,90,31,90,30,90,31,95,36,91], [28,95,31,93,20,91,19,81,24,92,28,92], [30,87,30,94,25,90,19,88,25,83,28,97]],
      "front-left": [[34,90,33,96,34,95,34,92,31,94,34,90], [29,90,34,94,36,89,36,88,30,93,32,91], [28,97,19,80,17,90,18,90,24,88,27,95], [29,90,30,97,24,89,23,89,36,83,29,94]],
      "back-left": [[37,96,37,96,37,95,36,95,37,95,37,96], [32,97,36,94,35,95,32,92,33,98,34,93], [28,99,24,83,20,89,17,80,24,92,27,95], [28,88,31,97,20,91,21,96,29,97,30,96]],
      back: [[59,97,59,98,59,95,59,97,59,98,59,98], [61,89,61,87,61,91,62,93,61,91,60,92], [58,97,64,87,76,96,71,83,67,96,64,96], [66,89,62,91,69,100,70,96,64,83,60,95]],
      "front-right": [[60,98,60,97,60,98,60,92,61,98,60,98], [62,90,60,91,65,92,60,89,63,93,61,91], [61,94,66,83,72,93,70,81,66,91,64,91], [61,89,61,89,64,100,67,100,69,97,65,103]],
      "back-right": [[57,96,57,94,57,95,57,88,57,92,57,95], [66,96,58,94,59,94,62,93,57,93,58,92], [63,98,67,86,78,93,73,87,70,93,67,94], [63,88,64,89,67,91,70,90,62,83,65,99]],
    },
    "s08-gomon-jailer": {
      left: [[63,76,63,76,63,76,63,76,63,77,63,76], [46,79,36,79,32,78,17,77,46,79,46,78], [37,73,14,75,13,75,18,80,15,73,16,76], [25,50,27,55,27,55,29,62,25,70,41,76]],
      side: [[57,74,58,74,58,74,58,74,57,75,57,76], [46,77,40,77,38,76,27,75,47,77,46,76], [40,65,17,56,16,55,20,62,18,53,19,57], [32,43,32,43,32,42,31,42,29,56,41,56]],
      front: [[27,98,27,97,27,97,27,98,27,98,27,97], [28,97,31,97,31,98,27,97,30,98,29,98], [30,88,30,84,28,84,27,82,27,85,27,86], [31,82,31,100,32,101,30,100,30,100,26,91]],
      "front-left": [[26,95,26,96,27,96,27,95,27,95,28,95], [33,90,34,99,35,97,31,94,34,98,34,95], [24,91,23,82,21,81,17,82,18,82,26,82], [26,80,31,104,31,103,28,105,27,92,29,88]],
      "back-left": [[28,100,28,99,28,101,29,101,29,101,29,101], [34,100,36,101,35,100,31,101,30,101,29,100], [24,80,23,76,23,73,20,74,19,74,22,76], [29,75,33,106,33,79,31,102,33,88,32,91]],
      back: [[66,100,66,99,67,100,66,99,66,100,66,99], [60,96,64,92,63,95,63,94,63,95,64,96], [63,101,58,92,64,81,66,69,61,97,61,99], [66,87,62,99,64,99,65,101,67,101,68,94]],
      "front-right": [[68,95,67,97,67,97,67,97,67,97,67,97], [61,98,59,95,54,100,62,95,61,96,61,98], [71,92,72,86,71,85,73,83,73,83,70,86], [63,79,63,103,63,101,66,105,66,103,63,89]],
      "back-right": [[67,98,66,98,66,99,65,99,65,101,65,102], [63,101,63,100,59,98,63,101,64,100,63,101], [70,88,73,75,74,75,74,74,75,74,72,75], [67,77,62,104,64,101,64,104,64,104,66,90]],
    },
    "s09-kuro-yakushi": {
      left: [[48,76], [41,70,48,72,43,76,42,76,42,76,42,76], [40,62,12,32,28,55,34,64,13,49,46,57], [27,53,27,53,33,44,34,43,41,50,42,51]],
      side: [[48,75], [43,69,48,71,45,74,44,74,44,74,44,74], [43,62,25,35,35,53,37,56,21,39,47,57], [34,54,34,54,38,46,38,46,44,52,44,53]],
      front: [[56,98], [31,97,29,97,31,97,31,97,31,97,31,97], [30,85,26,90,27,77,27,85,29,82,31,87], [31,79,27,95,28,95,28,96,29,97,29,97]],
      "front-left": [[51,98], [28,96,29,94,28,96,27,96,29,97,30,97], [29,88,26,76,26,74,21,88,20,85,25,86], [27,78,28,94,30,83,28,83,28,86,31,87]],
      "back-left": [[36,98], [27,97,26,97,29,98,27,98,30,97,30,98], [29,88,28,73,27,74,24,78,19,84,28,87], [32,89,29,79,30,71,30,73,30,82,29,91]],
      back: [[60,98,60,98,60,98,60,98,60,98,61,98], [67,95,68,95,67,95,67,95,68,95,68,95], [64,96,63,88,66,64,68,75,67,91,65,94], [63,89,60,98,62,89,62,94,62,95,61,96]],
      "front-right": [[58,98], [68,95,69,96,67,96,68,95,67,96,68,94], [66,86,68,88,68,75,71,85,71,81,67,92], [68,81,67,82,66,84,69,95,67,91,64,96]],
      "back-right": [[58,96,58,98,58,95,58,98,59,98,59,98], [66,95,66,96,65,96,66,98,66,97,63,98], [65,86,65,75,64,70,70,78,69,79,65,84], [62,89,61,90,61,86,62,93,62,96,62,96]],
    },
    "s10-hatamoto-fallen": {
      left: [[55,77,55,77,54,77,54,77,54,77,55,77], [40,75,54,80,36,74,34,74,53,80,53,81], [24,41,23,48,9,48,9,66,9,48,8,69], [28,62,28,63,28,61,26,65,28,66,40,75]],
      side: [[51,75,52,76,51,75,51,76,51,76,51,76], [44,74,51,79,42,74,40,74,50,79,50,79], [35,41,33,47,24,39,19,43,22,34,21,54], [37,57,35,54,36,47,32,44,31,35,41,41]],
      front: [[37,102,37,102,37,101,39,102,41,94,37,102], [36,95,38,96,35,98,36,96,37,95,34,99], [33,103,32,89,32,78,31,80,31,80,33,90], [31,93,29,93,31,100,31,102,35,102,26,95]],
      "front-left": [[35,101,35,100,35,100,37,100,33,99,35,100], [33,92,34,94,34,96,32,89,34,92,34,92], [30,105,32,84,22,81,18,81,20,77,21,94], [33,91,30,102,26,101,25,101,23,100,24,100]],
      "back-left": [[38,104,38,101,39,103,40,101,38,103,39,103], [34,96,36,98,35,98,30,93,35,97,33,97], [30,106,32,83,30,78,20,79,29,79,23,87], [34,93,31,106,28,105,30,104,28,104,27,103]],
      back: [[57,100,57,100,58,101,55,101,57,101,57,100], [57,100,56,100,60,98,57,101,59,97,61,96], [60,104,62,88,70,78,72,79,61,82,69,91], [61,91,64,90,70,87,72,86,71,93,71,98]],
      "front-right": [[59,100,59,100,59,100,59,99,59,100,59,100], [55,97,58,99,57,100,57,95,62,96,58,100], [63,107,62,88,73,81,76,82,70,80,69,89], [64,93,64,99,67,102,69,102,69,103,68,104]],
      "back-right": [[57,105,56,101,56,101,55,103,57,102,57,102], [61,94,59,100,55,99,58,108,60,94,58,101], [62,106,62,105,72,77,72,79,64,82,70,92], [60,95,63,102,67,103,67,103,68,102,69,102]],
    },
    "s11-biwa-revenant": {
      left: [[63,79,63,78,64,79,63,79,64,79,63,78], [74,75,68,74,77,75,73,76,73,75,68,73], [75,91,10,93,10,69,12,65,14,68,11,70], [75,67,70,69,49,71,49,71,44,82,40,102]],
      side: [[54,77,54,76,54,78,54,78,55,77,54,76], [59,74,56,71,60,73,58,74,57,74,56,71], [62,78,17,63,19,30,22,28,23,33,21,35], [61,56,59,56,48,65,48,60,45,70,42,82]],
      front: [[33,105,34,105,33,103,33,105,33,103,33,101], [32,104,32,104,32,104,34,104,34,105,33,105], [32,106,19,98,13,84,17,77,17,85,14,86], [33,86,36,110,37,108,39,102,38,104,32,114]],
      "front-left": [[33,102,33,102,31,101,33,103,32,101,33,98], [30,102,29,102,30,102,28,103,34,100,32,104], [26,105,17,98,20,80,22,76,19,83,18,83], [29,91,28,92,38,106,30,84,32,87,26,112]],
      "back-left": [[36,105,36,105,34,103,36,105,35,103,35,103], [33,105,33,104,37,106,33,104,38,106,33,107], [25,105,19,97,19,80,20,76,23,84,20,87], [28,91,28,94,36,109,34,102,36,103,25,114]],
      back: [[61,105,61,104,63,106,61,105,62,105,62,105], [63,103,59,110,59,111,59,111,57,110,59,111], [68,108,78,100,78,82,73,75,75,83,77,85], [63,92,61,92,60,110,60,110,64,106,66,105]],
      "front-right": [[62,103,61,102,62,100,60,103,62,104,61,102], [63,106,62,104,61,104,62,103,60,103,63,102], [68,110,75,97,79,85,74,80,74,85,75,88], [66,93,62,101,65,98,55,99,64,89,63,110]],
      "back-right": [[59,105,59,105,61,102,59,105,60,105,61,101], [64,106,63,103,63,103,62,104,58,104,60,104], [67,107,76,107,76,85,76,81,77,85,77,88], [65,91,59,91,52,108,55,102,55,104,68,117]],
    },
    "s12-shikigami-scribe": {
      left: [[58,80,58,80,58,80,58,80,58,79,58,80], [32,80,42,82,32,80,34,82,32,80,32,81], [24,46,21,47,21,47,18,40,24,22,11,56], [13,83,15,84,15,84,16,65,11,68,11,86]],
      side: [[54,78,54,78,54,78,55,78,54,77,54,78], [37,78,44,79,37,78,39,80,37,78,37,78], [31,48,30,49,30,51,28,43,31,27,19,43], [25,77,26,81,23,74,26,65,24,67,21,80]],
      front: [[30,91,33,87,31,89,34,92,33,89,33,86], [30,95,34,90,31,93,33,93,32,95,31,95], [33,67,34,73,34,71,29,65,30,75,19,82], [27,82,28,93,27,96,29,94,28,94,26,91]],
      "front-left": [[34,89,34,89,34,88,34,89,34,87,34,89], [31,92,31,91,30,91,35,94,34,92,37,93], [30,89,29,71,26,71,24,65,32,77,19,83], [26,84,25,92,24,96,32,96,25,93,30,91]],
      "back-left": [[35,89,35,89,35,90,36,90,36,90,35,89], [34,90,36,90,33,90,33,96,35,89,35,90], [32,87,35,80,30,70,33,77,31,75,24,85], [31,81,29,94,24,96,27,83,25,90,26,96]],
      back: [[60,89,62,89,62,88,62,89,61,87,63,89], [62,90,59,90,61,91,61,93,62,90,62,90], [64,87,62,82,33,71,66,76,63,84,75,81], [68,82,67,91,66,91,66,93,66,91,69,94]],
      "front-right": [[61,88,61,88,62,89,62,87,61,88,60,88], [61,89,61,90,63,92,62,91,61,92,59,91], [65,88,65,84,38,69,69,77,68,85,72,82], [69,80,62,93,71,93,65,83,68,90,64,89]],
      "back-right": [[59,87,61,87,60,85,62,89,61,89,60,88], [61,91,60,91,61,92,61,91,60,90,60,91], [62,86,61,81,63,69,59,74,61,73,70,78], [62,81,65,84,66,95,63,92,60,90,68,92]],
    },
    "s13-kegare-sumotori": {
      left: [[67,89,67,89,67,89,67,89,66,90,67,89], [70,82,69,85,67,85,67,87,67,85,65,89], [50,90,50,90,28,82,24,88,26,88,27,88], [59,81,59,81,60,84,61,80,56,86,40,85]],
      side: [[69,65,69,65,69,63,70,65,68,66,70,65], [77,40,74,47,70,54,73,47,72,48,71,50], [51,60,51,60,25,47,20,57,23,57,24,58], [63,38,63,38,64,44,65,36,58,46,38,45]],
      right: [[28,89,28,89,28,89,27,89,28,90,27,89], [25,82,26,85,28,85,28,87,28,85,30,89], [44,90,44,90,66,82,70,88,68,88,67,88], [36,81,36,81,35,84,34,80,39,86,55,85]],
      front: [[22,93,24,94,22,93,23,94,23,93,24,95], [30,98,32,98,34,96,32,97,32,97,31,98], [25,101,27,99,24,79,26,76,23,82,25,101], [18,80,27,103,27,102,25,103,28,103,22,100]],
      "front-left": [[27,95,28,95,27,97,27,96,27,95,26,95], [30,106,32,106,36,95,35,96,32,92,30,93], [29,105,19,85,16,85,15,88,18,91,18,91], [31,103,28,102,27,104,29,106,33,108,23,107]],
      "back-left": [[27,96,26,97,27,96,27,98,24,98,25,96], [26,90,25,89,25,91,26,96,25,92,28,93], [18,86,19,89,17,81,17,82,20,84,15,85], [27,88,30,109,30,109,31,109,32,109,22,106]],
      back: [[74,91,74,92,73,92,71,92,68,98,74,92], [63,96,63,94,61,96,63,96,62,96,62,97], [64,105,72,79,71,79,68,80,68,103,64,105], [65,103,68,106,69,108,67,108,69,97,67,113]],
      "front-right": [[68,92,63,101,68,93,63,101,66,98,62,101], [71,91,71,90,71,92,70,92,71,93,71,93], [63,106,76,83,77,83,75,83,76,83,76,83], [68,104,68,107,66,107,66,107,65,107,70,105]],
      "back-right": [[67,96,67,95,66,96,67,95,66,96,67,96], [69,84,71,84,69,83,70,88,69,84,72,84], [72,78,74,77,73,78,72,77,72,78,71,78], [67,104,67,106,65,105,66,107,69,94,68,114]],
    },
    "s14-mizuchi-diver": {
      left: [[67,111], [12,80,8,85,13,85,31,88,12,79,12,78], [10,85,9,83,10,83,9,81,11,79,12,73], [28,63,29,50,26,40,30,48,41,40,37,51]],
      side: [[61,105], [20,69,11,67,18,71,33,73,20,69,19,66], [13,67,13,65,13,65,12,63,14,61,17,57], [31,50,33,37,32,36,33,28,41,15,38,26]],
      right: [[26,111], [83,80,87,85,82,85,64,88,83,79,83,78], [85,85,86,83,85,83,86,81,84,79,83,73], [67,63,66,50,69,40,65,48,54,40,58,51]],
      front: [[29,118], [27,86,24,81,26,87,27,81,23,83,24,91], [25,80,26,80,23,82,21,84,25,87,28,86], [30,84,18,68,15,63,27,104,29,101,23,84]],
      "front-left": [[25,118,25,118,25,118,25,117,25,117,25,117], [27,86,21,82,24,83,22,83,21,80,23,91], [16,80,15,79,11,80,14,85,17,89,20,89], [23,90,25,108,22,107,27,101,26,99,26,100]],
      "back-left": [[28,121,28,121,26,122,28,122,29,121,30,118], [26,91,23,89,18,91,22,91,25,89,23,89], [31,86,33,78,31,67,11,82,16,87,21,85], [25,86,21,95,22,96,27,103,26,95,25,91]],
      back: [[67,118,67,118,67,118,67,118,67,118,67,119], [70,77,71,78,67,81,69,81,71,83,70,89], [71,109,75,74,80,71,75,78,70,78,64,84], [68,89,68,110,69,94,70,104,71,101,74,83]],
      "front-right": [[68,118,68,117,68,117,68,117,68,117,68,117], [72,83,76,86,70,93,68,89,72,87,69,89], [72,82,74,79,81,80,76,84,70,85,65,85], [70,86,75,83,80,71,68,82,69,91,68,90]],
      "back-right": [[63,117], [70,88,73,85,71,88,70,92,65,90,68,93], [77,77,80,74,85,75,80,77,68,88,65,89], [71,82,70,107,70,106,73,103,70,99,68,102]],
    },
    "s15-teppo-corpsman": {
      left: [[60,67,60,67,61,68,61,68,60,67,61,68], [53,74,62,76,63,76,56,78,63,75,62,74], [24,79,25,79,24,79,25,82,20,77,15,77], [28,60,28,60,25,68,26,69,35,68,46,87]],
      side: [[56,66,56,67,57,68,57,68,56,67,56,68], [51,73,57,75,58,75,53,76,58,73,57,73], [27,63,26,61,26,61,27,64,22,57,18,58], [34,56,35,61,31,63,32,65,39,66,46,77]],
      front: [[31,95,30,93,29,87,27,84,29,91,30,95], [31,95,31,87,28,83,29,95,30,87,30,93], [29,96,29,86,24,80,26,74,24,82,30,96], [31,81,26,88,27,80,27,77,25,89,30,96]],
      "front-left": [[31,95,31,92,26,86,26,83,31,91,31,95], [30,93,24,88,26,88,31,94,27,89,30,94], [31,95,26,82,27,76,24,75,22,81,31,95], [30,92,28,86,30,77,27,75,25,89,31,96]],
      "back-left": [[31,101,29,95,27,85,26,76,28,88,30,99], [27,99,23,88,30,96,24,94,30,97,29,97], [28,101,22,86,20,75,13,71,16,73,27,101], [35,85,35,80,38,100,30,97,27,91,29,98]],
      back: [[65,97,67,91,70,86,58,102,69,91,66,98], [65,94,61,97,60,98,65,93,60,97,64,93], [65,97,66,81,69,69,66,98,67,78,66,96], [65,82,72,85,65,78,61,103,73,87,66,95]],
      "front-right": [[62,94,64,91,68,85,69,83,67,92,63,94], [63,94,68,89,65,86,63,90,65,94,64,92], [66,98,70,86,71,79,68,73,71,85,65,95], [61,83,70,85,67,77,68,76,70,87,65,95]],
      "back-right": [[65,99,66,94,68,82,69,78,68,89,64,99], [66,99,69,87,65,94,66,95,69,87,65,98], [66,101,74,86,77,73,79,72,75,74,68,100], [68,92,66,75,59,99,56,100,66,92,65,98]],
    },
    "s16-kage-mai-dancer": {
      left: [[49,72,49,71,49,72,50,72,49,72,49,72], [11,67,11,68,11,68,11,74,11,67,10,70], [19,74,10,64,18,77,85,58,20,68,61,61], [25,28,20,24,40,51,43,52,16,56,43,48]],
      side: [[48,71,48,70,49,71,49,71,49,71,48,71], [21,60,20,60,19,59,17,59,21,60,17,58], [26,64,13,42,21,58,79,41,23,48,60,45], [33,33,30,29,42,55,45,54,27,57,44,26]],
      front: [[35,90,35,89,35,89,32,91,35,90,35,90], [33,76,37,81,25,86,21,81,22,86,32,79], [32,77,25,65,26,76,10,65,25,70,24,83], [31,81,31,92,22,85,21,79,28,78,34,81]],
      "front-left": [[32,92,31,91,32,92,32,90,32,91,32,92], [22,80,21,80,20,81,21,79,20,81,20,81], [31,86,15,68,14,77,16,71,18,73,17,88], [29,81,36,94,27,85,26,92,26,91,21,88]],
      "back-left": [[33,93,33,93,33,93,34,91,33,93,33,93], [21,77,21,79,21,75,20,81,22,76,20,77], [26,84,14,65,16,81,12,64,14,70,15,85], [27,83,31,92,22,86,30,99,24,77,20,85]],
      back: [[61,94], [63,91,68,79,69,81,70,87,71,79,67,92], [69,85,79,72,76,78,83,64,80,67,78,84], [59,88,64,87,67,93,69,92,65,95,65,92]],
      "front-right": [[60,92,59,91,60,92,59,92,61,91,61,91], [74,78,74,78,70,79,75,75,74,78,70,85], [73,72,80,78,83,81,85,65,79,70,76,81], [60,77,65,69,67,91,71,90,74,77,69,76]],
      "back-right": [[59,95,58,95,58,95,58,93,58,94,58,95], [72,74,74,79,76,81,77,82,75,81,76,77], [66,81,76,60,80,77,82,65,76,65,74,88], [65,82,57,90,67,90,68,93,69,74,64,91]],
    },
    "s17-kurohata-bearer": {
      left: [[52,72,53,72,53,72,53,72,53,72,53,72], [15,65,13,65,18,62,12,68,17,70,13,65], [10,81,10,89,11,68,10,72,14,68,16,70], [19,74,10,68,32,62,23,65,19,41,59,70]],
      side: [[51,71,52,71,51,71,52,71,51,71,51,71], [26,64,24,65,28,62,25,69,28,70,26,64], [22,76,16,77,14,47,14,53,20,54,28,69], [30,73,23,67,38,62,28,54,29,44,55,69]],
      front: [[31,90,31,86,31,89,31,90,31,88,32,89], [26,86,27,84,27,86,28,83,29,86,29,86], [23,91,18,87,15,65,16,78,23,83,25,90], [30,82,22,84,35,94,33,95,36,97,30,90]],
      "front-left": [[32,89,33,85,33,90,33,90,30,84,30,88], [25,86,26,80,27,81,26,86,29,88,28,88], [21,93,17,88,10,70,15,74,19,85,26,90], [30,82,24,78,31,93,28,94,32,95,29,87]],
      "back-left": [[34,91,32,88,33,91,33,90,31,87,33,90], [27,85,26,82,33,85,27,87,30,87,25,84], [24,95,16,91,12,63,15,74,23,89,27,92], [36,83,23,89,20,66,24,82,31,81,31,90]],
      back: [[63,90,62,86,63,90,63,90,64,88,63,90], [68,82,66,81,66,81,65,79,65,85,64,85], [72,92,78,84,75,65,77,77,72,88,70,90], [65,82,70,81,65,106,64,104,62,92,64,90]],
      "front-right": [[62,87,62,82,61,87,62,86,61,84,62,88], [66,83,63,81,55,96,58,96,62,84,63,86], [72,89,78,86,88,71,81,81,71,84,66,89], [61,82,70,79,68,89,69,97,61,97,63,86]],
      "back-right": [[61,88,62,90,62,87,62,87,62,88,62,87], [63,81,65,79,65,82,63,84,63,87,64,87], [69,92,73,85,80,60,75,70,71,85,67,88], [62,83,67,82,66,91,67,75,59,100,63,92]],
    },
    "s18-yomi-herald": {
      left: [[52,74,50,79,51,77,50,77,49,79,50,77], [41,75,61,80,40,77,67,81,71,77,60,75], [14,32,8,42,7,39,11,33,8,37,52,78], [48,41,47,39,47,51,47,55,47,51,36,64]],
      side: [[53,72,49,77,48,77,49,76,48,78,49,76], [44,77,57,79,43,77,60,80,64,74,55,73], [31,39,18,37,17,37,28,36,19,36,52,78], [47,43,45,40,46,52,47,57,46,50,40,65]],
      front: [[33,96,34,94,33,93,34,97,33,98,33,96], [33,96,30,93,29,96,28,92,34,96,31,95], [33,96,29,77,29,69,27,65,27,66,33,96], [30,84,31,92,28,92,31,92,30,93,31,92]],
      "front-left": [[32,94,31,93,32,93,31,95,30,96,31,95], [31,93,29,92,29,95,29,93,31,96,28,93], [23,85,24,73,21,68,20,65,20,64,30,96], [30,83,30,95,25,89,25,92,31,93,31,93]],
      "back-left": [[32,96,31,93,33,92,30,95,32,97,32,97], [31,98,28,94,28,95,27,96,32,95,34,96], [35,97,38,96,25,58,22,58,22,56,30,96], [32,84,32,91,31,93,30,95,30,93,31,93]],
      back: [[65,94,65,94,65,94,65,94,65,95,65,94], [65,92,65,92,65,94,66,92,65,92,65,92], [65,92,66,84,66,80,68,61,62,86,66,90], [65,84,62,91,66,93,66,92,65,93,65,92]],
      "front-right": [[63,94,63,94,65,94,65,95,64,94,62,94], [63,95,64,91,65,94,66,93,67,91,65,93], [64,94,67,94,63,69,68,67,63,94,65,93], [63,84,65,91,69,90,73,90,67,93,66,93]],
      "back-right": [[62,97,62,96,63,96,65,97,65,100,63,95], [64,95,67,96,65,93,64,95,68,98,65,97], [65,95,73,70,71,64,74,64,73,59,65,97], [62,85,61,93,63,93,64,95,62,93,62,92]],
    },
    "s19-wana-trapper": {
      left: [[49,106,49,105,48,104,49,106,49,106,49,106], [25,95,27,94,26,91,25,91,26,91,30,91], [27,96,45,106,45,106,27,80,35,86,44,79], [35,83,34,83,32,86,43,90,42,93,44,106]],
      side: [[50,74,50,78,47,73,49,80,50,81,50,76], [14,58,21,63,20,59,17,56,20,58,24,55], [20,61,44,75,44,82,20,35,33,51,43,41], [29,36,30,43,27,44,41,57,39,55,42,71]],
      right: [[46,106,46,105,47,104,46,106,46,106,46,106], [70,95,68,94,69,91,70,91,69,91,65,91], [68,96,50,106,49,106,67,80,59,86,50,79], [60,83,61,83,62,86,52,90,53,93,51,106]],
      front: [[27,100,28,100,28,100,27,101,29,100,28,100], [32,93,33,90,33,91,33,91,34,92,34,99], [35,100,27,96,26,94,28,90,28,97,30,106], [31,96,32,101,31,109,30,105,32,106,32,99]],
      "front-left": [[25,98,26,98,26,97,27,97,27,97,25,98], [24,92,23,91,24,93,24,91,25,94,23,94], [24,94,18,91,17,88,20,85,26,98,27,100], [29,88,27,103,30,106,32,106,28,92,28,98]],
      "back-left": [[28,105,27,105,29,105,28,104,28,106,28,105], [23,98,23,95,26,98,22,93,21,94,22,99], [25,104,24,103,14,87,16,96,26,103,28,103], [28,97,31,100,29,102,28,103,28,102,28,104]],
      back: [[64,110,66,105,65,108,65,108,64,110,65,109], [63,98,66,94,58,103,58,103,59,103,64,96], [64,108,63,108,63,82,64,83,62,108,64,102], [65,89,64,109,64,107,66,94,64,111,62,108]],
      "front-right": [[64,100,63,100,63,101,64,101,64,100,64,101], [67,90,66,91,67,88,66,93,67,87,68,91], [71,88,71,89,75,89,77,86,75,87,73,89], [66,102,66,104,67,103,67,105,66,106,66,105]],
      "back-right": [[66,105,64,105,67,104,68,101,67,104,65,105], [72,95,71,96,72,86,72,84,72,93,69,93], [66,107,68,100,77,89,78,85,73,90,67,107], [68,86,67,83,72,88,57,106,71,89,67,103]],
    },
    "s20-mekura-oracle": {
      left: [[40,64,39,64,39,64,39,65,39,64,39,65], [41,78,38,78,36,82,36,79,36,80,37,80], [36,76,13,61,13,61,22,78,23,76,22,66], [41,65,42,65,41,64,42,69,37,77,35,67]],
      side: [[43,65,43,65,43,65,43,65,43,65,43,66], [43,73,42,74,40,73,41,73,41,74,41,74], [40,60,22,39,23,45,32,64,30,59,31,53], [44,66,45,66,44,64,44,66,41,71,40,59]],
      front: [[28,93,28,93,29,91,30,91,30,90,31,90], [32,93,31,94,32,95,32,94,32,92,33,93], [32,68,31,72,30,72,30,79,31,80,30,82], [28,85,28,93,27,93,28,90,24,92,23,93]],
      "front-left": [[28,88,28,85,31,91,31,90,31,88,31,91], [25,94,27,93,26,92,24,92,24,92,24,92], [25,70,21,74,18,73,20,83,29,82,23,80], [34,83,30,93,35,84,24,89,27,88,28,91]],
      "back-left": [[28,85,28,83,28,80,31,93,30,92,29,92], [27,89,26,88,26,88,27,88,27,90,26,88], [28,86,23,75,23,67,22,70,24,73,26,77], [29,80,31,92,28,81,28,83,25,79,24,82]],
      back: [[62,100,61,100,62,99,62,98,62,98,62,99], [62,95,63,94,63,95,63,96,63,96,63,95], [62,99,63,85,65,64,66,67,64,88,64,90], [63,89,61,97,62,93,69,88,69,89,68,93]],
      "front-right": [[67,86,66,86,67,86,65,86,63,86,63,86], [68,90,70,92,68,90,67,90,66,92,70,95], [65,85,69,75,72,76,71,79,72,73,72,80], [65,85,64,93,63,81,65,85,66,83,65,85]],
      "back-right": [[66,84,65,84,66,86,62,94,62,94,61,92], [67,86,68,90,67,90,68,92,67,93,65,94], [66,87,70,73,72,74,72,80,69,85,64,88], [64,80,63,81,64,83,66,86,67,88,65,88]],
    },
    "mb-01-gunso-croc-fer": {
      left: [[55,87,55,87,54,87,55,87,54,87,55,87], [12,76,12,77,12,77,12,77,12,78,13,80], [10,74,20,36,11,86,11,87,29,62,11,85], [54,74,54,74,55,73,58,73,58,73,19,90]],
      side: [[51,85,51,85,51,84,51,85,51,84,51,85], [28,75,28,76,28,77,30,75,28,73,30,79], [23,61,29,19,14,55,14,57,36,53,29,82], [51,68,51,69,51,69,53,73,54,72,32,87]],
      front: [[26,91,25,91,27,96,27,94,25,91,26,91], [25,90,30,88,32,88,31,93,28,96,27,92], [18,92,21,71,15,74,10,73,30,82,23,97], [24,84,27,89,26,88,15,87,22,92,25,89]],
      "front-left": [[27,96,28,95,28,91,28,90,27,96,27,97], [21,85,28,86,28,88,28,90,27,90,30,97], [20,93,19,74,13,75,10,75,20,87,26,98], [27,85,31,89,34,83,18,88,24,91,28,96]],
      "back-left": [[29,99,29,91,30,95,30,93,29,91,29,99], [23,89,27,93,24,84,27,93,26,96,30,100], [17,95,18,73,10,69,7,68,16,79,20,95], [29,79,31,88,29,81,23,85,25,91,28,96]],
      back: [[69,98,69,98,69,94,70,93,68,98,68,98], [68,89,67,84,68,87,66,86,67,88,67,92], [76,92,69,69,81,67,81,69,75,79,70,97], [68,77,67,91,65,96,83,83,73,91,69,95]],
      "front-right": [[67,96,67,95,67,91,68,92,66,96,66,97], [67,89,66,89,65,88,65,88,67,88,66,92], [74,91,73,88,68,89,76,72,70,93,70,96], [67,86,66,90,61,82,74,86,70,92,67,94]],
      "back-right": [[67,97,65,97,65,95,64,93,65,99,65,100], [71,94,71,84,69,90,68,86,72,87,61,95], [73,92,72,70,79,69,79,71,70,84,72,94], [64,78,63,87,59,97,74,81,70,91,64,97]],
    },
    "mb-02-ronin-kurogane": {
      left: [[66,70,65,71,65,70,65,71,65,71,65,71], [53,80,55,79,55,80,60,78,55,80,55,80], [12,78,85,61,59,82,58,87,47,86,39,85], [44,65,44,66,44,66,47,64,41,77,50,96]],
      side: [[59,69,59,70,58,69,59,70,58,70,59,70], [52,77,52,76,53,73,56,74,53,73,53,73], [23,75,82,38,58,64,57,70,47,69,40,68], [45,51,44,49,44,48,47,48,42,60,49,81]],
      front: [[31,89,30,88,30,88,30,87,30,89,30,90], [34,91,30,92,29,93,34,89,37,91,31,92], [31,89,26,80,26,80,27,76,27,82,29,88], [28,89,24,88,31,91,33,94,28,98,28,96]],
      "front-left": [[32,90,32,89,32,86,33,89,33,91,35,90], [25,93,26,89,32,95,28,93,28,96,31,96], [22,90,28,84,17,79,12,73,14,73,18,77], [32,96,22,91,23,93,25,91,33,91,27,100]],
      "back-left": [[35,92,35,90,35,87,36,86,37,89,36,91], [43,95,27,97,34,94,27,90,34,95,29,96], [33,95,25,77,21,72,13,67,30,91,23,78], [33,90,29,88,31,95,26,97,29,98,31,107]],
      back: [[61,91,61,91,61,86,61,88,61,91,61,91], [62,84,62,85,66,88,65,83,67,88,63,86], [66,85,66,79,69,72,65,97,66,113,65,83], [66,86,71,86,66,101,64,101,61,101,65,98]],
      "front-right": [[60,88,61,88,63,86,64,89,61,89,60,90], [62,89,67,92,63,91,60,92,59,92,63,93], [69,94,74,85,74,77,83,72,70,78,72,92], [64,96,70,94,67,100,71,100,65,102,64,100]],
      "back-right": [[60,91,61,88,62,87,62,90,60,90,59,89], [67,92,62,90,69,88,69,91,70,88,66,92], [65,94,73,79,78,72,82,69,83,67,72,78], [67,93,70,89,71,87,64,93,68,101,60,105]],
    },
    "mb-03-sohei-cent-prieres": {
      left: [[53,77,53,77,53,77,53,77,54,77,54,77], [62,77,62,78,65,77,55,77,56,77,61,78], [50,70,40,72,49,53,8,61,9,56,7,57], [36,46,36,46,35,46,49,47,29,69,36,66]],
      side: [[51,75,51,75,51,75,51,75,52,75,52,75], [57,75,57,76,58,75,53,75,53,75,56,76], [50,56,42,58,49,30,12,39,13,33,10,34], [40,48,39,49,39,48,48,46,36,68,40,66]],
      front: [[27,97,27,96,26,95,27,95,28,97,27,97], [27,94,32,92,26,94,26,95,31,94,26,95], [25,90,26,85,23,83,23,76,23,82,23,91], [25,80,24,82,23,94,28,83,25,94,26,95]],
      "front-left": [[26,92,27,92,27,90,27,93,26,94,27,94], [26,86,27,88,26,87,26,92,28,89,24,91], [14,93,18,87,29,83,13,72,13,73,18,78], [26,81,22,90,26,85,28,88,25,95,26,94]],
      "back-left": [[31,96,31,96,30,95,29,93,30,95,31,96], [24,92,27,95,27,96,32,96,25,94,28,96], [24,86,27,91,20,85,16,76,22,75,20,78], [30,81,29,96,29,96,31,86,30,98,28,95]],
      back: [[66,96,66,92,65,91,66,96,66,95,66,96], [67,93,66,91,66,93,67,92,67,93,67,92], [75,87,73,84,69,78,66,68,68,104,72,86], [67,85,66,97,69,89,65,100,68,94,66,94]],
      "front-right": [[69,94,69,93,68,91,68,92,67,93,69,94], [69,91,65,90,63,95,64,95,62,100,66,98], [77,89,75,92,71,81,71,80,78,75,71,88], [71,81,70,97,72,92,72,97,68,97,68,96]],
      "back-right": [[64,96,64,96,65,92,65,96,64,97,64,97], [68,96,68,92,67,94,66,96,64,97,67,97], [69,88,64,89,72,82,73,76,77,72,66,89], [67,84,65,95,66,97,65,97,65,89,66,91]],
    },
    "mb-04-miko-tsukikage": {
      left: [[46,80,46,79,47,80,46,80,47,80,46,80], [27,73,27,73,27,74,27,73,28,74,27,74], [20,31,11,30,9,30,40,71,32,71,48,86], [21,53,20,52,20,51,36,70,35,85,26,77]],
      side: [[47,78,47,77,47,79,47,79,47,78,46,78], [36,72,37,73,37,74,37,72,37,73,38,74], [33,36,28,34,28,35,42,53,36,48,48,61], [34,56,32,54,32,51,41,64,38,69,34,70]],
      front: [[33,94,32,98,31,95,33,95,32,97,33,94], [35,91,34,89,36,87,35,88,35,90,33,90], [37,92,32,88,30,70,31,88,30,91,29,96], [37,86,36,91,35,94,35,97,35,98,34,103]],
      "front-left": [[30,95,31,91,31,94,30,97,28,94,31,93], [33,86,29,89,29,87,29,93,29,93,29,89], [28,93,24,89,19,69,15,79,29,94,28,91], [36,89,27,95,26,95,28,91,24,97,21,99]],
      "back-left": [[34,95,36,98,33,95,32,95,35,97,34,94], [33,95,34,89,33,90,34,88,30,92,31,88], [29,94,30,86,23,67,19,71,18,72,31,92], [31,87,32,92,33,93,27,103,27,101,34,101]],
      back: [[63,93,63,94,65,94,66,94,67,93,62,94], [61,94,62,95,61,91,61,95,65,94,60,96], [59,90,62,85,64,69,63,85,67,84,70,92], [59,84,60,98,61,85,61,85,62,92,65,93]],
      "front-right": [[63,95,63,95,64,95,64,95,63,95,63,95], [64,95,66,94,66,94,63,91,68,91,66,94], [66,96,67,93,70,68,77,75,66,86,76,93], [64,91,64,94,62,101,65,95,68,104,68,105]],
      "back-right": [[63,95,62,96,61,97,62,95,63,97,62,96], [64,93,62,91,64,90,62,95,65,94,64,93], [67,93,69,89,66,69,67,78,66,81,65,91], [64,84,62,86,61,89,60,93,62,100,61,99]],
    },
    "mb-05-yamabushi-akaoni": {
      left: [[48,81,48,81,48,81,48,81,49,80,48,81], [10,77,10,77,11,73,11,73,11,73,10,76], [9,88,9,88,18,107,10,79,21,110,12,87], [55,65,55,65,55,67,42,64,34,55,53,79]],
      side: [[48,79,47,79,47,79,48,79,49,78,48,79], [20,70,19,67,18,62,20,62,20,64,18,64], [12,71,12,71,19,94,16,64,23,98,17,73], [53,56,53,59,53,62,44,57,38,53,51,77]],
      front: [[28,99,27,98,27,96,27,98,28,97,28,99], [22,96,21,93,20,93,20,92,26,95,20,93], [19,98,22,95,36,118,20,93,18,102,21,98], [24,91,21,96,23,97,23,97,24,98,28,98]],
      "front-left": [[26,98,26,96,25,96,25,95,25,97,26,97], [22,95,22,87,19,90,20,93,22,91,22,95], [17,95,17,94,24,118,20,91,23,108,22,102], [23,80,24,97,22,94,23,94,23,95,26,97]],
      "back-left": [[31,97,30,97,30,97,30,97,30,97,30,97], [28,98,24,88,20,91,23,97,34,102,31,103], [20,91,15,87,23,117,24,89,22,109,29,105], [29,85,26,96,26,98,28,97,27,92,29,98]],
      back: [[66,97], [66,96,67,94,68,97,66,94,69,98,68,97], [70,100,72,80,71,115,72,82,73,115,70,98], [66,95,66,95,71,93,71,93,69,97,68,97]],
      "front-right": [[68,98,68,98,68,97,68,98,69,99,68,99], [73,94,75,89,74,93,73,95,70,93,73,98], [75,102,74,96,72,119,74,88,72,113,72,102], [72,87,70,97,72,92,72,91,65,90,68,100]],
      "back-right": [[65,99,65,98,65,98,65,98,65,98,65,97], [69,97,62,101,73,87,74,83,71,91,72,91], [70,95,73,87,70,118,69,90,68,112,66,105], [69,88,67,88,70,92,69,93,68,95,66,99]],
    },
    "mb-06-shinobi-brumes": {
      left: [[67,71,68,70,67,71,67,71,67,70,67,70], [21,86,73,71,19,90,72,70,71,71,69,71], [49,67,23,41,85,39,17,99,8,116,54,99], [46,48,46,49,15,93,15,91,54,82,54,71]],
      side: [[60,70,61,69,60,70,60,70,59,70,60,69], [23,69,71,50,22,74,70,49,69,50,67,50], [49,47,31,40,74,37,20,85,12,105,53,85], [46,39,46,46,23,84,20,78,53,64,53,60]],
      right: [[28,71,27,70,28,71,28,71,28,70,28,70], [74,86,22,71,76,90,23,70,24,71,26,71], [46,67,72,41,10,39,78,99,85,116,41,99], [49,48,49,49,80,93,80,91,41,82,41,71]],
      front: [[30,92,31,89,31,88,30,92,31,92,31,91], [24,84,29,95,22,80,24,87,26,95,27,97], [24,99,28,93,34,69,25,97,33,123,27,93], [32,80,30,91,25,85,18,75,26,97,29,98]],
      "front-left": [[26,86,28,86,28,85,29,84,29,84,28,84], [17,86,22,91,20,89,20,84,21,98,21,97], [19,81,24,80,20,67,23,77,11,120,15,93], [23,79,22,81,17,89,16,94,15,96,27,93]],
      "back-left": [[29,94,29,95,28,95,29,95,29,94,28,93], [22,84,19,88,22,89,18,89,17,96,18,97], [21,95,22,75,23,71,24,101,14,122,14,105], [23,79,25,96,21,86,12,96,16,95,26,103]],
      back: [[65,93,65,93,65,92,65,91,64,93,64,94], [69,93,68,92,68,97,66,98,67,99,65,96], [73,101,68,93,79,64,77,92,77,120,72,98], [66,82,65,93,69,93,70,96,73,98,65,93]],
      "front-right": [[65,90,67,90,67,90,66,90,67,91,66,90], [77,85,73,88,75,88,70,87,73,98,71,96], [72,82,72,92,77,62,72,102,72,114,76,94], [66,85,69,92,71,90,74,92,77,97,72,94]],
      "back-right": [[63,93,62,93,62,93,63,93,63,93,63,93], [69,91,73,90,71,93,73,89,69,96,68,98], [70,96,63,91,69,62,67,100,79,116,74,95], [71,76,67,93,76,87,77,94,71,95,65,98]],
    },
    "mb-07-arquebusier-jigoku": {
      left: [[52,77,52,78,52,78,52,78,52,77,52,77], [13,75,13,74,12,73,12,73,12,73,12,74], [9,74,9,74,9,63,10,70,26,45,26,46], [31,59,30,59,31,60,46,64,37,54,33,56]],
      side: [[50,75,50,76,50,76,51,76,50,75,50,75], [25,74,25,73,24,72,24,72,25,72,24,73], [17,63,16,61,12,41,19,61,33,47,33,47], [37,60,36,59,36,57,46,56,40,49,37,49]],
      front: [[28,94,28,94,29,94,28,94,28,95,28,95], [27,91,28,91,27,82,25,89,27,89,27,91], [25,86,26,79,28,72,31,69,28,76,28,85], [27,80,30,93,31,94,32,95,32,96,29,94]],
      "front-left": [[28,93,28,92,28,93,27,94,26,92,26,93], [21,83,25,86,23,78,23,87,24,82,23,83], [24,86,22,72,20,72,18,71,23,81,24,82], [24,83,34,83,32,88,34,89,28,96,26,94]],
      "back-left": [[33,94,32,95,32,95,32,96,32,96,31,95], [26,90,34,93,29,85,28,91,32,91,29,82], [28,87,25,82,12,71,15,69,24,83,26,86], [30,84,32,97,32,90,33,93,28,98,29,94]],
      back: [[65,96,65,96,65,96,66,96,65,96,65,96], [62,93,65,90,62,92,61,95,65,92,62,93], [67,87,70,86,71,72,70,72,69,87,69,86], [64,80,63,93,65,97,65,98,66,99,63,98]],
      "front-right": [[66,93,65,93,66,92,65,94,65,94,65,94], [70,88,60,93,69,86,70,88,65,89,69,86], [68,85,71,81,52,72,71,72,69,80,65,98], [66,79,63,95,63,96,64,96,65,98,66,95]],
      "back-right": [[63,95,63,95,63,95,63,96,63,95,63,96], [65,84,64,86,68,86,65,89,64,90,67,83], [64,85,61,84,68,74,75,68,65,84,65,86], [63,82,61,97,59,99,60,100,61,101,61,100]],
    },
    "mb-08-archer-os": {
      left: [[56,78], [62,79,61,79,61,79,56,79,61,79,56,79], [7,61,25,39,8,73,9,56,11,74,7,59], [47,60,47,60,44,60,43,60,28,69,32,93]],
      side: [[52,77,51,77,52,77,52,76,52,77,52,77], [55,78,54,78,54,78,52,78,54,78,51,78], [19,42,35,35,15,44,20,34,26,67,20,42], [47,61,47,53,47,61,45,53,37,68,33,67]],
      front: [[34,88,34,88,32,87,34,88,31,88,33,88], [34,85,34,88,30,80,29,87,33,88,30,88], [31,96,31,68,32,67,34,63,29,73,31,94], [31,76,32,91,29,91,34,95,33,96,34,93]],
      "front-left": [[33,88,35,87,33,88,32,88,31,88,33,89], [26,82,31,89,26,82,28,85,32,89,26,82], [27,82,23,72,23,67,21,67,20,72,25,76], [25,75,32,93,29,91,31,96,34,102,28,93]],
      "back-left": [[34,90,32,90,34,90,33,91,34,91,34,90], [27,90,32,91,25,88,26,84,33,91,29,85], [30,97,25,76,21,70,19,66,27,85,28,85], [24,81,35,94,32,98,31,98,34,101,25,94]],
      back: [[60,88,61,90,60,89,61,90,60,90,60,89], [61,91,60,90,62,92,61,92,61,90,61,93], [64,96,65,95,67,61,63,95,66,97,65,97], [70,75,60,96,63,96,63,98,65,101,67,95]],
      "front-right": [[61,88,61,88,61,86,61,89,64,87,60,89], [69,86,62,88,68,82,68,81,64,87,65,82], [65,95,68,83,44,65,73,65,64,83,67,74], [65,74,63,91,65,91,63,95,61,100,65,93]],
      "back-right": [[60,91,63,90,62,91,64,90,61,90,62,91], [67,84,62,89,61,92,67,86,61,89,60,91], [68,97,69,76,73,63,78,59,68,81,68,81], [70,79,60,95,61,98,64,96,64,99,69,95]],
    },
    "mb-09-pisteur-kegare": {
      left: [[14,111,15,109,14,111,14,111,13,111,14,110], [13,98,13,98,19,91,12,93,17,101,11,96], [50,108,12,90,9,93,15,92,14,91,56,110], [16,96,18,97,18,97,52,70,23,75,9,88]],
      side: [[24,101,22,100,23,100,23,100,23,100,22,100], [21,82,18,79,26,74,15,68,23,84,16,75], [50,95,15,62,12,67,18,65,17,64,54,96], [26,86,29,88,30,88,50,63,32,67,24,78]],
      right: [[81,111,80,109,81,111,81,111,81,110,81,110], [82,98,82,98,76,91,83,93,78,101,84,96], [45,108,83,90,86,93,80,92,81,91,39,110], [79,96,77,97,77,97,43,70,72,75,86,88]],
      front: [[26,116,27,116,27,116,27,116,27,116,26,116], [25,100,26,101,26,101,26,97,27,101,28,101], [27,102,21,97,18,92,19,90,25,97,27,103], [26,94,25,98,27,99,28,92,26,95,26,100]],
      "front-left": [[25,119,25,118,26,118,26,118,26,118,26,118], [23,100,22,102,25,100,21,99,24,99,22,96], [25,107,16,91,15,90,15,90,18,95,24,107], [26,92,24,99,27,97,26,86,25,98,25,98]],
      "back-left": [[28,117], [21,101,22,101,22,101,19,100,25,103,16,100], [37,109,35,93,32,91,30,86,30,96,36,110], [33,97,29,106,28,94,29,95,25,101,27,106]],
      back: [[62,116,63,117,62,115,63,117,63,117,63,117], [68,92,67,91,68,101,69,93,68,91,68,95], [65,104,68,91,72,88,71,85,69,98,66,106], [65,92,67,100,64,100,68,89,68,94,66,99]],
      "front-right": [[66,115,66,115,67,115,67,115,66,115,66,115], [71,100,67,103,66,101,69,96,66,102,68,99], [65,106,76,97,75,88,78,88,72,97,64,105], [62,88,67,93,65,100,68,92,67,101,67,102]],
      "back-right": [[64,115,63,116,64,115,63,116,63,116,63,116], [69,99,68,99,68,101,73,100,68,98,70,103], [57,105,76,92,79,88,80,88,75,96,59,106], [64,96,64,103,62,93,62,94,66,102,66,103]],
    },
    "mb-10-forgeron-hibana": {
      left: [[70,84,69,84,70,84,70,85,69,84,69,84], [12,86,12,84,13,78,11,78,12,78,12,78], [16,19,11,27,10,102,14,94,11,88,21,107], [58,71,59,71,59,71,60,74,48,89,42,90]],
      side: [[59,82,58,82,58,82,60,83,58,81,59,82], [26,79,26,76,27,71,26,73,28,74,28,74], [31,22,26,21,14,81,17,69,14,59,25,90], [53,71,54,64,55,63,56,62,47,81,43,70]],
      front: [[25,99,25,98,26,98,26,98,26,98,25,97], [26,98,27,96,27,98,27,96,28,92,26,97], [25,59,30,61,31,107,21,95,26,95,24,103], [26,94,24,95,22,98,27,97,28,102,28,104]],
      "front-left": [[25,99,26,99,25,98,26,99,26,100,26,99], [21,97,24,97,25,98,24,92,22,90,25,95], [21,81,26,84,24,107,16,94,19,92,22,103], [23,93,25,96,21,97,24,94,24,102,27,104]],
      "back-left": [[30,99,29,100,29,99,30,98,29,98,30,99], [26,99,29,97,28,98,28,95,28,91,29,98], [28,80,31,79,28,111,24,89,23,87,27,104], [27,96,29,94,30,94,28,95,27,105,28,105]],
      back: [[68,99,68,99,69,98,68,99,68,100,68,100], [67,89,67,86,68,89,67,89,68,98,67,85], [65,81,67,79,65,109,66,90,67,88,70,102], [66,93,66,92,64,97,65,96,67,103,67,105]],
      "front-right": [[68,99,68,99,68,99,68,98,68,100,69,99], [74,94,68,97,70,89,68,92,67,92,70,96], [70,73,68,72,73,110,80,95,82,94,73,103], [70,92,70,98,72,98,67,99,69,102,68,104]],
      "back-right": [[65,100,65,99,65,99,65,98,65,100,65,100], [67,93,68,92,68,98,65,94,67,89,69,94], [63,80,62,79,71,109,74,87,73,86,69,103], [64,93,63,92,64,97,68,94,66,103,65,103]],
    },
    "mb-11-hatamoto-inazuma": {
      left: [[56,58,57,58,57,58,57,58,57,58,56,58], [63,60,64,63,58,62,72,60,65,51,71,60], [27,49,28,45,8,39,9,54,9,55,9,45], [13,54,13,56,28,45,28,45,28,44,31,60]],
      side: [[52,58,54,58,54,58,54,59,54,59,53,59], [58,60,59,64,54,64,64,61,58,52,62,60], [33,46,34,46,22,41,16,40,17,42,21,45], [25,54,24,56,35,48,35,47,35,48,35,50]],
      front: [[32,91,31,91,33,90,34,92,33,90,34,90], [30,86,29,88,35,88,35,86,36,87,30,90], [34,94,38,75,30,71,30,72,30,73,32,71], [20,83,24,83,29,90,32,97,33,97,32,100]],
      "front-left": [[32,91,31,90,30,88,31,90,32,90,32,90], [23,87,28,82,29,84,29,84,28,91,28,91], [24,76,24,76,18,71,16,69,17,69,20,71], [19,83,25,83,24,88,31,82,32,85,34,87]],
      "back-left": [[34,93,34,91,34,92,35,93,34,91,34,93], [34,78,24,80,29,89,29,91,31,81,29,93], [26,98,34,75,19,65,16,67,16,67,29,82], [20,78,20,88,25,90,35,81,33,96,29,87]],
      back: [[62,92,62,91,62,91,62,92,62,93,62,91], [65,91,63,90,64,92,66,85,66,87,63,93], [64,97,64,96,62,70,66,69,65,69,62,77], [73,78,70,87,65,89,61,94,60,95,59,87]],
      "front-right": [[64,90,64,90,64,91,64,90,63,89,64,91], [69,87,70,77,66,85,66,83,66,85,67,81], [67,96,63,75,41,76,72,73,72,75,66,88], [76,83,71,86,62,93,62,96,62,95,62,87]],
      "back-right": [[60,91,61,91,60,90,61,91,61,91,61,91], [67,79,67,78,59,78,65,89,63,90,64,89], [70,99,68,95,66,70,79,63,69,68,63,77], [70,81,72,91,68,94,61,81,59,81,62,90]],
    },
    "mb-12-gardien-masque-fer": {
      left: [[71,82,71,82,72,83,71,82,71,82,71,82], [69,76,11,79,11,84,11,90,17,90,10,90], [26,66,21,79,18,79,25,79,12,97,47,105], [21,76,21,76,21,77,38,89,40,106,32,106]],
      side: [[60,79,60,78,61,79,60,78,60,78,60,78], [60,70,26,72,26,77,24,82,30,82,23,77], [32,45,23,45,21,45,28,51,20,81,47,86], [29,59,26,51,25,49,40,66,41,86,33,87]],
      front: [[21,94,21,94,22,95,21,94,21,94,21,94], [24,88,21,93,21,94,24,90,21,92,22,93], [22,84,22,79,20,76,19,76,21,86,16,92], [21,84,20,82,18,83,25,94,17,95,19,101]],
      "front-left": [[22,94,23,94,23,94,23,94,23,94,23,95], [21,94,24,93,25,94,22,94,26,94,23,92], [21,88,16,81,14,79,12,82,19,94,17,94], [21,80,29,105,20,85,12,88,18,100,16,100]],
      "back-left": [[25,96,25,96,25,96,25,95,26,96,25,96], [22,88,26,92,31,93,22,92,29,96,25,93], [22,84,17,78,14,76,12,78,15,90,23,102], [26,83,30,101,27,98,22,97,20,98,23,101]],
      back: [[73,96,73,95,73,95,73,97,73,96,73,96], [67,97,67,97,67,97,67,94,67,96,67,95], [70,83,69,78,69,75,72,75,75,89,76,94], [75,85,71,85,75,84,72,82,73,81,69,103]],
      "front-right": [[74,96,73,96,72,96,71,95,72,96,71,95], [72,93,68,93,70,93,65,103,67,94,71,87], [73,90,76,83,79,80,85,79,79,95,75,94], [71,82,68,99,71,98,77,97,78,95,77,99]],
      "back-right": [[69,98,69,95,70,97,69,98,69,95,69,98], [70,89,69,94,67,94,70,92,66,95,65,95], [70,89,69,80,71,77,77,76,77,88,74,102], [71,85,68,100,70,100,72,99,71,99,74,102]],
    },
    "mb-13-komuso-grue-noire": {
      left: [[51,66,51,66,52,66,51,66,51,66,51,66], [19,72,10,74,11,73,12,79,12,79,12,76], [22,61,21,46,13,87,10,88,10,69,9,78], [51,52,51,52,48,58,49,59,40,54,51,62]],
      side: [[49,66,49,66,50,66,49,66,50,66,49,66], [33,72,27,70,28,71,27,71,28,74,28,73], [34,62,33,46,17,58,13,59,19,45,12,44], [49,54,49,54,48,59,48,60,43,55,49,63]],
      front: [[36,98,35,98,36,96,35,97,35,98,36,98], [31,98,37,93,33,98,32,98,36,94,37,94], [32,99,33,91,31,83,29,81,25,97,36,93], [36,100,33,99,34,101,34,100,32,100,35,100]],
      "front-left": [[34,99,34,99,33,98,36,97,34,99,35,98], [29,100,27,90,29,94,26,97,30,98,31,100], [37,100,27,85,19,80,11,82,20,87,28,87], [37,97,37,99,36,98,31,99,27,97,35,99]],
      "back-left": [[34,97,33,96,34,96,34,97,35,97,35,97], [27,96,27,94,32,99,31,97,32,100,29,98], [31,95,26,87,18,85,12,81,16,83,24,96], [33,98,35,101,35,103,35,102,36,105,33,100]],
      back: [[60,99,61,99,64,98,62,98,60,99,60,98], [61,98,62,98,65,98,64,95,63,98,64,98], [61,99,71,96,80,86,82,79,76,91,64,99], [59,94,62,100,64,100,63,101,65,101,61,101]],
      "front-right": [[60,97,62,97,63,95,61,97,60,98,59,98], [65,97,69,93,69,92,70,96,65,99,66,95], [58,102,67,90,79,83,82,81,78,90,65,98], [58,95,58,100,58,99,66,94,66,99,61,101]],
      "back-right": [[61,98,61,98,61,96,62,96,61,98,60,98], [66,97,64,96,64,98,67,93,67,94,65,96], [60,100,67,87,75,80,84,77,75,82,64,98], [57,97,61,92,63,93,66,93,63,96,60,101]],
    },
    "mb-14-pirate-shioyake": {
      left: [[12,85,12,85,12,85,11,85,11,85,12,85], [12,87,12,90,11,92,12,88,12,90,12,90], [12,85,9,89,13,71,12,49,12,80,12,80], [11,90,12,91,14,93,48,69,29,78,32,79]],
      side: [[27,78,27,79,27,80,27,78,27,79,26,78], [22,71,18,67,20,75,20,69,17,64,19,69], [25,73,12,60,24,56,28,47,25,68,25,69], [27,84,18,69,27,83,48,61,37,69,37,66]],
      front: [[29,100,29,100,28,100,29,100,29,101,29,101], [30,96,29,98,30,98,30,98,28,98,30,95], [29,96,25,91,27,89,32,89,28,93,28,97], [29,94,26,99,23,98,23,98,26,101,29,101]],
      "front-left": [[29,101,29,101,28,101,29,102,29,101,29,102], [29,100,25,100,23,99,28,100,26,102,27,99], [28,98,21,94,21,92,15,85,22,93,26,96], [29,92,24,97,31,96,31,100,24,101,28,102]],
      "back-left": [[31,102,32,102,31,102,32,102,31,103,31,102], [27,100,25,98,29,101,25,96,26,100,24,100], [27,96,21,96,20,92,13,86,25,94,28,96], [34,97,26,97,29,90,26,103,28,105,29,102]],
      back: [[65,99,65,101,65,99,65,100,65,100,65,99], [66,95,68,96,66,96,67,92,65,96,65,96], [66,96,67,86,64,83,65,83,65,87,65,96], [64,95,70,98,67,90,66,117,68,98,64,101]],
      "front-right": [[65,100,65,101,65,100,65,101,65,102,65,101], [69,101,66,99,68,99,70,98,67,100,66,100], [68,99,66,98,73,92,78,87,70,93,65,99], [63,96,65,95,65,107,68,101,66,103,65,101]],
      "back-right": [[63,102,63,102,64,102,63,102,64,103,64,103], [67,97,63,98,62,100,63,96,67,100,65,101], [67,98,67,98,71,92,73,85,73,95,68,97], [65,94,66,92,60,89,67,104,62,94,65,102]],
    },
    "mb-15-kunoichi-veuve": {
      left: [[69,67], [11,81,11,86,10,74,18,81,11,82,12,81], [26,42,10,73,33,62,8,38,17,114,53,98], [28,40,31,33,41,54,43,50,41,30,10,96]],
      side: [[62,67,62,67,62,67,62,67,62,67,61,67], [14,63,13,68,19,66,25,72,14,64,15,63], [34,45,13,52,37,62,18,32,20,103,52,83], [34,43,36,31,42,33,44,35,43,34,13,81]],
      front: [[32,93,32,94,32,94,32,95,32,95,32,95], [31,91,31,89,30,84,32,88,31,85,30,91], [34,94,15,82,29,82,26,71,29,113,34,101], [31,84,33,96,32,112,31,91,35,98,37,103]],
      "front-left": [[33,95,32,94,31,93,33,95,34,96,33,96], [21,93,17,91,26,93,27,99,20,94,21,91], [41,103,13,78,44,100,25,72,17,117,25,106], [34,89,32,108,27,110,29,111,26,98,19,106]],
      "back-left": [[33,95,35,95,33,95,34,95,34,94,34,95], [19,90,15,93,25,95,32,100,20,92,21,90], [42,105,13,80,30,81,29,73,17,116,26,109], [36,80,32,110,27,111,29,114,33,102,20,110]],
      back: [[61,96,62,95,62,95,62,96,62,97,62,96], [63,95,56,103,53,104,63,86,55,103,65,80], [59,93,81,83,66,81,72,87,77,116,64,103], [59,81,55,95,71,84,62,105,62,96,62,117]],
      "front-right": [[60,93,62,94,62,94,62,92,62,91,62,94], [72,91,76,92,64,95,61,100,77,95,69,91], [52,103,79,81,38,86,67,75,76,93,64,99], [60,79,63,112,67,113,69,115,66,101,70,105]],
      "back-right": [[61,95,60,95,60,94,61,93,61,94,61,95], [69,86,76,93,63,97,64,97,73,95,76,92], [54,105,82,82,41,86,68,73,77,117,69,92], [58,79,65,109,67,114,67,113,65,113,72,107]],
    },
    "mb-16-yoriki-gashadokuro": {
      left: [[57,75,57,76,57,76,57,76,58,75,58,76], [23,73,21,71,21,71,22,70,19,71,22,73], [10,71,9,78,30,100,10,86,16,33,25,87], [36,57,29,57,32,61,47,66,47,83,50,69]],
      side: [[53,74,54,74,53,74,53,74,53,74,54,74], [31,72,29,70,29,70,29,69,29,68,31,71], [15,54,12,60,32,87,13,70,25,27,31,80], [42,58,33,46,36,38,47,66,47,72,49,68]],
      front: [[33,91,34,91,33,90,34,90,34,91,34,91], [33,88,30,90,31,89,28,89,31,92,31,91], [34,108,32,81,37,118,32,86,35,97,33,94], [29,79,30,102,23,79,29,93,32,100,33,93]],
      "front-left": [[33,91,33,87,33,90,33,91,32,91,33,90], [28,87,24,88,24,88,26,90,26,89,28,90], [18,86,13,84,20,117,12,89,31,74,22,100], [32,91,27,100,30,108,29,92,24,95,25,92]],
      "back-left": [[35,91,33,91,34,91,34,90,34,90,35,90], [27,86,25,86,26,89,25,88,25,85,28,89], [17,78,14,88,20,115,12,92,26,80,23,101], [30,73,28,101,28,109,27,93,21,94,25,93]],
      back: [[62,88,62,91,60,86,62,91,62,90,62,91], [59,94,61,95,62,94,60,94,61,97,58,94], [67,78,64,103,68,117,68,83,56,92,64,98], [71,81,57,106,72,80,64,94,62,104,66,97]],
      "front-right": [[62,91,63,89,61,90,60,89,61,90,60,91], [68,90,70,90,67,92,67,92,66,89,63,91], [76,87,78,87,68,118,80,93,60,78,70,101], [64,77,64,102,64,104,66,90,69,96,70,92]],
      "back-right": [[61,90,62,91,61,90,61,91,62,91,60,91], [65,90,70,88,69,91,69,92,67,91,66,93], [80,80,81,85,71,119,79,87,61,106,72,101], [65,83,67,82,62,105,69,94,72,97,68,97]],
    },
    "mb-17-sumotori-namazu": {
      left: [[60,87,60,86,60,86,60,86,60,86,60,86], [36,89,65,73,71,72,63,91,64,74,63,90], [8,76,12,80,11,93,49,91,34,106,37,109], [20,64,11,56,17,50,43,70,40,93,17,97]],
      side: [[58,77,57,76,57,76,57,77,57,76,58,76], [37,73,63,52,69,52,62,75,63,54,62,73], [11,57,15,62,14,77,49,75,35,93,38,97], [27,56,17,39,24,36,44,59,40,77,20,83]],
      front: [[19,95,19,94,20,94,20,94,20,95,20,94], [22,96,26,99,21,92,18,87,27,97,20,88], [21,100,21,81,16,85,16,87,14,99,14,102], [21,86,24,99,21,101,21,91,22,100,21,95]],
      "front-left": [[21,93,21,95,21,94,21,95,19,95,21,94], [21,92,19,97,19,95,23,97,12,89,23,95], [13,85,12,88,13,89,15,88,18,99,17,108], [26,85,21,99,18,95,22,92,12,94,19,98]],
      "back-left": [[23,94,22,94,21,94,22,94,23,94,22,94], [20,94,27,94,24,91,23,95,24,91,25,94], [27,97,14,79,18,84,16,86,18,94,14,100], [23,85,29,92,17,96,22,94,21,91,16,100]],
      back: [[74,96,74,95,73,96,73,95,73,97,74,95], [69,99,67,94,68,96,71,95,72,93,70,94], [77,90,78,85,76,85,76,85,74,97,77,101], [73,87,70,103,71,100,69,103,69,102,73,98]],
      "front-right": [[77,93,76,92,77,93,76,94,75,94,75,94], [76,95,76,91,76,96,79,91,77,92,75,97], [76,81,79,81,77,88,73,95,75,102,75,103], [73,86,67,85,77,100,76,90,76,98,77,100]],
      "back-right": [[70,94,70,94,70,94,70,94,70,95,70,94], [72,94,73,86,73,85,76,93,71,89,72,93], [76,78,78,79,75,89,70,90,74,98,73,100], [70,87,72,101,73,99,72,88,72,93,74,97]],
    },
    "mb-18-onmyoji-renard": {
      left: [[53,84,53,84,53,83,54,84,53,83,54,84], [54,83,13,79,12,78,12,79,13,79,12,78], [11,49,18,47,14,57,11,54,10,43,11,56], [34,51,35,51,34,51,12,76,12,61,9,53]],
      side: [[49,85,51,81,51,81,52,81,52,81,52,81], [50,79,24,79,25,76,24,77,25,77,25,76], [24,50,27,50,25,58,17,34,22,46,17,40], [39,53,39,53,40,51,15,56,17,42,17,41]],
      front: [[33,100,31,92,31,99,29,95,32,99,32,100], [33,92,24,95,29,94,29,96,33,93,32,96], [28,92,28,85,32,80,25,81,32,81,26,83], [30,85,30,94,29,93,19,88,26,92,24,94]],
      "front-left": [[30,98,27,91,30,98,27,91,31,100,31,99], [27,91,22,89,25,91,25,94,28,94,26,92], [27,91,30,80,27,77,23,81,22,79,21,83], [35,85,28,94,29,92,19,85,24,76,18,83]],
      "back-left": [[31,101,29,91,30,93,29,93,30,101,31,102], [27,97,26,93,28,95,27,99,28,99,28,100], [30,92,32,73,27,77,24,80,24,75,21,77], [33,82,31,94,28,81,19,84,22,76,24,78]],
      back: [[65,93,65,94,65,93,65,94,65,94,65,94], [65,92,68,92,68,92,66,92,66,92,65,92], [66,93,65,86,65,77,70,82,69,88,73,76], [64,87,64,95,65,95,74,94,70,95,71,96]],
      "front-right": [[65,98,64,97,65,98,65,97,66,98,64,97], [67,95,72,94,68,94,65,95,65,96,67,96], [61,85,60,84,66,80,70,92,71,81,71,85], [60,83,65,92,68,82,72,83,72,77,79,84]],
      "back-right": [[62,93,66,90,63,93,65,91,63,94,64,100], [62,92,69,94,68,95,68,93,66,93,66,92], [64,93,64,86,67,76,64,82,71,77,73,82], [60,79,61,93,64,78,73,87,68,78,72,82]],
    },
    "mb-19-faucon-orage": {
      left: [[60,69,61,68,60,68,61,68,61,68,60,68], [9,69,9,76,9,69,9,69,9,69,9,70], [41,100,11,53,41,79,12,86,35,108,20,62], [11,73,16,82,12,80,60,64,21,93,68,94]],
      side: [[56,69,56,68,56,67,57,67,56,67,56,67], [13,48,12,57,12,48,13,48,12,48,23,69], [43,94,24,54,41,60,15,68,36,96,25,43], [21,68,23,71,21,73,57,57,31,89,63,87]],
      front: [[27,92,28,91,27,92,29,95,31,94,32,98], [28,91,27,92,27,89,28,87,28,91,29,92], [28,109,22,85,24,100,27,104,29,109,28,102], [28,85,25,82,38,113,24,97,33,102,30,103]],
      "front-left": [[29,88,31,86,25,88,29,80,26,82,29,87], [15,82,16,86,16,82,13,86,18,88,25,91], [31,112,19,82,11,102,13,97,22,95,22,115], [23,84,24,101,22,96,22,89,26,102,23,111]],
      "back-left": [[31,91,31,89,31,90,29,88,29,87,29,92], [16,81,19,84,21,85,22,86,23,90,26,93], [26,113,23,78,10,93,18,96,17,96,30,100], [28,84,28,107,27,78,25,87,26,103,30,120]],
      back: [[64,95,64,92,65,91,66,89,66,91,67,93], [62,99,63,96,64,101,56,98,62,93,67,91], [68,104,60,96,73,94,69,112,65,118,67,105], [68,91,78,82,75,79,70,91,64,99,62,103]],
      "front-right": [[69,87,66,86,68,85,69,84,67,87,66,93], [78,89,76,93,75,90,71,89,68,90,71,90], [69,109,76,81,84,104,79,102,74,101,63,96], [71,82,68,96,74,99,70,95,65,108,69,114]],
      "back-right": [[64,93,64,93,64,91,65,89,65,90,66,95], [77,82,74,89,73,88,73,87,73,87,66,95], [64,110,73,84,81,97,76,94,77,124,71,123], [68,87,65,100,73,83,69,93,65,104,63,105]],
    },
    "mb-20-capitaine-byakko": {
      left: [[63,77,63,77,63,77,63,77,63,76,63,77], [11,68,11,68,11,68,11,64,11,68,11,69], [8,63,10,75,8,70,8,88,25,105,16,110], [27,51,27,51,40,60,19,74,18,105,16,110]],
      side: [[56,76,56,76,55,76,55,76,55,76,54,76], [28,66,27,64,27,64,27,61,27,63,25,58], [19,42,15,43,14,36,11,59,27,85,21,93], [32,21,31,17,41,16,27,56,21,85,19,94]],
      front: [[31,97,31,96,31,96,31,96,30,98,31,97], [33,95,32,93,29,94,31,93,29,99,29,94], [31,83,30,81,30,81,28,93,27,100,28,87], [31,99,31,100,27,104,33,94,31,105,28,111]],
      "front-left": [[37,105,33,99,34,99,37,101,33,101,38,100], [26,95,26,89,27,93,26,92,35,99,23,89], [27,86,18,80,23,75,19,89,16,102,18,95], [31,97,30,97,19,104,27,92,21,107,21,111]],
      "back-left": [[35,100,36,99,35,101,35,100,35,101,37,98], [26,96,33,90,27,90,28,95,29,94,34,91], [33,114,23,79,19,77,19,88,18,99,23,98], [33,101,32,95,24,99,27,100,25,111,22,113]],
      back: [[62,100,58,105,62,101,63,97,63,98,62,100], [58,101,60,103,59,101,59,100,60,98,62,99], [61,104,70,76,68,77,70,86,70,113,71,109], [64,102,64,100,71,102,66,104,69,109,72,114]],
      "front-right": [[57,100,58,100,57,100,63,99,63,100,57,100], [67,95,65,91,68,94,67,93,68,93,68,91], [63,86,71,80,78,76,78,90,76,114,69,109], [64,97,63,96,70,104,61,100,67,102,71,107]],
      "back-right": [[60,101,60,101,60,101,60,96,60,101,61,101], [65,93,67,95,66,94,67,91,68,94,69,89], [61,80,71,78,78,75,81,91,76,116,69,94], [58,100,67,110,70,99,68,92,68,111,70,115]],
    },
    "new-cyber-yomi-hacker": {
      left: [[42,80,43,80,42,80,42,79,42,79,42,79], [41,80,48,82,53,84,52,85,53,84,52,84], [9,76,15,85,9,76,19,82,20,84,11,76], [11,84,12,81,14,94,9,96,9,95,10,91]],
      side: [[44,86,44,86,43,86,44,82,43,83,44,82], [43,82,47,86,52,83,51,85,52,84,51,83], [12,64,18,76,12,65,22,72,22,74,14,64], [14,74,18,77,18,86,12,89,12,88,17,88]],
      front: [[30,94,29,94,30,93,31,92,28,94,27,97], [27,90,28,91,28,88,27,90,27,90,28,90], [29,88,32,80,29,77,25,81,28,84,29,89], [27,84,27,95,26,92,24,95,26,95,28,92]],
      "front-left": [[26,93,26,93,27,93,24,91,26,93,25,91], [22,91,26,91,26,93,23,91,24,91,24,92], [18,91,17,86,12,77,13,86,16,88,17,82], [13,87,19,89,15,91,21,96,21,95,21,94]],
      "back-left": [[30,95,30,94,31,94,31,93,31,94,29,91], [25,93,28,94,28,92,26,93,26,93,27,93], [22,92,20,87,21,82,15,80,22,88,24,90], [21,85,28,95,20,92,24,98,23,96,25,94]],
      back: [[65,94,65,94,66,94,66,94,66,94,65,92], [67,94,66,94,66,95,64,93,62,94,64,94], [65,91,66,90,67,87,71,85,65,94,67,90], [72,85,71,94,71,99,68,101,66,97,66,96]],
      "front-right": [[67,92,69,90,68,91,66,91,67,90,69,81], [66,93,69,93,69,95,68,96,69,94,64,93], [69,88,77,85,79,77,80,83,76,86,76,79], [74,86,72,91,75,95,73,98,70,102,66,100]],
      "back-right": [[66,95,66,95,67,95,69,94,67,95,67,94], [70,95,68,96,70,94,69,94,67,93,66,93], [74,90,72,88,80,80,81,82,74,90,71,91], [73,87,74,90,72,97,66,101,67,101,67,95]],
    },
    "boss-01-geoliere-sekimon": {
      left: [[67,71,66,71,67,71,66,72,66,72,65,72], [64,74,9,64,9,64,9,64,10,73,13,78], [12,62,11,71,25,73,16,69,12,79,9,75], [67,73,68,73,55,54,55,54,62,59,60,79]],
      side: [[60,70,60,70,60,70,58,71,59,71,58,71], [58,72,23,64,22,61,20,60,19,62,18,64], [16,40,14,50,28,56,20,52,16,60,12,55], [60,72,61,72,52,55,53,55,57,60,57,65]],
      front: [[30,91,30,91,31,91,31,90,31,90,31,90], [37,98,29,93,33,96,31,92,38,94,29,95], [24,82,23,80,29,51,29,71,19,81,28,92], [30,82,39,95,31,101,42,86,32,100,29,102]],
      "front-left": [[31,89,30,90,31,88,31,90,30,91,30,91], [33,96,28,91,28,78,27,93,36,97,27,94], [13,83,14,81,18,49,24,66,10,79,17,95], [27,82,28,84,28,99,41,93,28,104,27,105]],
      "back-left": [[29,92,29,92,29,92,29,92,29,92,30,92], [34,95,33,99,26,92,26,87,29,91,30,94], [17,77,13,79,48,45,14,77,18,81,17,95], [29,86,33,101,34,101,29,87,29,90,30,107]],
      back: [[64,93,64,91,64,90,64,91,64,92,64,93], [63,102,61,95,64,95,63,94,65,89,62,96], [66,104,65,99,65,53,64,75,55,99,66,106], [64,86,63,96,63,99,62,86,63,98,66,99]],
      "front-right": [[67,89,67,90,67,90,66,90,67,91,65,91], [68,83,70,87,67,82,68,93,68,92,68,90], [77,81,80,82,31,49,79,80,82,83,77,96], [67,82,62,97,59,99,50,92,64,90,66,92]],
      "back-right": [[62,92,62,89,63,89,62,91,62,92,62,93], [67,83,60,96,66,87,58,94,64,85,61,98], [69,79,70,70,74,61,66,72,71,75,73,89], [67,81,62,99,63,108,61,89,67,98,72,99]],
    },
    "boss-02-abbe-kurotaki": {
      left: [[35,59], [40,67,42,74,45,73,40,73,40,74,46,75], [11,44,16,62,13,68,17,75,18,71,11,83], [32,44,31,44,31,45,52,61,45,43,47,83]],
      side: [[39,60], [43,66,43,67,46,65,42,69,42,67,46,60], [19,36,19,41,16,46,20,58,20,51,14,65], [37,46,37,46,37,47,51,61,45,46,47,65]],
      front: [[43,80], [27,92,25,91,24,93,28,89,25,93,24,90], [34,79,31,81,31,78,31,75,35,65,19,69], [26,89,26,97,25,97,25,97,27,97,25,99]],
      "front-left": [[36,84], [23,92,19,92,20,90,20,91,19,91,20,94], [20,95,19,78,20,77,19,77,18,78,12,74], [23,89,24,97,28,90,26,95,23,98,28,97]],
      "back-left": [[31,78], [25,94,22,92,25,93,23,96,23,98,21,95], [27,92,21,73,21,71,21,70,21,73,12,74], [28,89,29,95,29,97,27,96,25,98,22,89]],
      back: [[63,80], [71,95,73,92,72,94,73,93,74,93,74,93], [68,96,68,90,69,68,70,85,67,87,71,98], [65,89,65,97,65,96,66,96,67,97,68,98]],
      "front-right": [[58,84], [73,92,72,91,73,91,74,91,74,92,74,91], [75,95,72,85,72,80,73,76,73,84,79,95], [63,88,70,96,66,89,67,95,67,96,66,96]],
      "back-right": [[58,79], [70,94,69,93,72,91,71,93,74,93,74,95], [68,94,68,87,74,69,75,68,75,68,84,67], [65,89,64,94,67,93,68,94,68,95,69,100]],
    },
    "boss-03-chatelain-ibushi": {
      left: [[56,81,57,80,56,80,56,79,57,79,56,80], [70,83,57,80,17,79,17,79,71,83,21,80], [11,38,12,55,87,56,13,74,8,62,20,81], [30,45,30,45,48,74,47,75,59,80,28,48]],
      side: [[53,80,53,78,53,78,53,78,54,78,53,79], [62,81,54,78,27,77,26,77,63,81,31,78], [24,41,24,54,81,41,21,66,12,43,25,68], [36,48,36,48,47,73,47,73,56,78,35,50]],
      front: [[27,92,28,92,28,92,28,91,28,94,28,94], [33,89,29,93,28,93,32,88,28,93,30,90], [28,97,25,77,19,74,27,70,22,79,29,98], [29,83,28,97,29,97,28,98,29,99,32,95]],
      "front-left": [[26,93,26,92,23,89,26,91,25,93,26,93], [23,88,24,88,23,86,24,88,23,88,26,93], [23,88,17,84,76,66,16,88,11,79,22,85], [25,87,29,95,26,95,26,96,27,97,33,88]],
      "back-left": [[31,96,31,95,30,94,30,95,31,97,31,97], [23,90,25,94,26,92,28,91,28,92,24,90], [33,100,20,75,14,75,16,68,14,61,21,78], [29,87,24,90,25,90,26,95,26,102,29,99]],
      back: [[67,93,66,93,67,92,67,93,67,93,67,94], [67,96,68,94,65,96,66,94,68,93,66,94], [67,99,71,81,79,76,75,64,69,100,65,94], [67,86,66,98,70,91,64,100,62,99,67,96]],
      "front-right": [[70,95,69,92,69,91,71,90,67,92,67,93], [69,91,68,90,69,90,66,90,67,92,66,91], [70,87,73,79,80,68,81,72,76,72,71,86], [70,92,73,84,69,94,69,93,70,98,69,96]],
      "back-right": [[66,94,66,94,67,93,67,93,66,94,66,93], [67,92,63,94,71,89,58,94,60,94,68,94], [62,99,62,97,79,77,78,63,60,91,62,98], [67,86,65,97,73,90,63,103,61,100,67,97]],
    },
    "boss-04-prince-marchand-kane": {
      left: [[54,87], [65,86,52,85,65,86,53,86,53,86,65,85], [64,95,51,91,10,87,47,105,42,107,44,107], [43,77,43,79,13,73,10,66,43,98,44,110]],
      side: [[51,82], [60,69,50,67,61,66,51,73,52,70,60,70], [62,75,50,70,13,57,47,85,43,88,44,88], [45,71,45,68,24,58,21,47,44,83,44,94]],
      front: [[20,95,20,93,20,97,21,95,21,95,22,96], [27,94,22,96,22,96,27,93,22,98,23,95], [26,93,20,85,21,87,21,84,17,93,23,97], [22,89,21,96,23,98,24,100,22,97,21,98]],
      "front-left": [[22,99,22,97,21,93,21,90,22,97,22,92], [18,94,22,94,23,98,20,91,17,93,24,96], [18,93,20,81,15,84,12,72,16,81,19,93], [22,89,27,95,25,100,24,93,23,97,22,95]],
      "back-left": [[27,98,26,98,26,96,25,95,26,98,26,98], [20,93,21,92,25,99,19,86,22,98,23,96], [22,97,20,81,15,80,16,80,19,86,23,99], [25,89,27,101,26,98,24,99,23,98,23,97]],
      back: [[74,99,74,97,73,95,73,96,73,99,74,98], [73,94,70,91,68,100,76,93,73,94,76,94], [77,97,79,90,78,86,75,85,78,102,76,94], [72,89,68,103,73,94,73,99,71,102,73,98]],
      "front-right": [[72,94,73,96,76,93,75,97,72,96,72,95], [79,92,75,92,71,94,68,99,73,94,73,96], [75,94,76,89,78,89,81,79,78,94,75,91], [72,91,71,94,70,94,77,103,74,102,71,94]],
      "back-right": [[71,97,71,97,69,94,69,95,71,97,71,98], [73,94,72,93,71,94,72,96,73,94,70,95], [72,95,67,86,71,90,75,77,75,89,74,92], [71,89,64,100,69,94,69,97,72,95,70,94]],
    },
    "boss-05-matriarche-beni-tsuru": {
      left: [[56,75,56,75,56,75,56,75,56,76,57,75], [65,68,9,75,30,73,63,70,9,74,63,70], [19,37,8,37,18,75,14,69,22,53,22,52], [30,59,31,60,44,69,43,70,41,58,39,67]],
      side: [[53,73,53,73,54,73,53,74,53,74,54,74], [59,68,22,73,36,72,57,69,22,71,58,69], [29,41,22,41,20,56,16,48,29,47,28,41], [35,59,37,61,45,69,45,70,44,59,43,67]],
      front: [[33,92,32,92,31,86,31,83,30,85,32,93], [27,91,34,88,36,90,36,88,34,88,30,90], [37,76,33,68,16,82,13,67,33,76,34,92], [33,80,31,95,38,87,36,92,31,95,29,93]],
      "front-left": [[31,92,31,87,30,83,34,79,30,91,31,88], [23,83,24,83,24,92,24,85,21,85,25,87], [26,76,24,68,16,81,10,65,22,75,16,68], [26,87,29,96,33,78,31,94,29,86,28,93]],
      "back-left": [[35,92,34,92,34,86,35,83,34,82,32,92], [28,87,28,84,25,91,23,91,23,86,24,86], [25,72,28,70,17,64,18,66,24,81,20,67], [29,82,26,93,33,83,34,92,31,93,29,95]],
      back: [[61,90,61,91,64,91,63,91,63,91,62,91], [59,92,62,96,65,96,65,98,63,99,60,83], [58,93,57,92,79,77,81,70,65,74,68,101], [59,88,62,92,61,94,58,91,61,83,64,87]],
      "front-right": [[61,89,61,91,64,88,65,88,62,92,61,92], [73,89,71,87,67,86,70,85,69,86,66,91], [63,76,67,72,76,62,78,71,70,77,69,70], [65,86,62,93,64,95,65,93,68,94,66,92]],
      "back-right": [[61,93,61,93,61,86,65,88,60,82,62,92], [67,89,68,80,68,89,71,89,72,85,72,86], [57,92,67,68,72,63,74,65,66,77,72,68], [66,82,67,93,61,82,62,95,65,94,64,94]],
    },
    "boss-06-amiral-shiranui": {
      left: [[62,69,62,68,62,69,62,69,62,69,62,69], [11,73,12,70,12,74,13,73,11,72,12,72], [10,65,17,77,14,73,14,65,12,64,14,69], [37,46,37,47,37,47,18,69,31,65,35,71]],
      side: [[57,68], [18,60,18,57,21,64,23,65,19,60,18,60], [13,43,20,58,17,52,17,43,15,42,17,48], [41,48,41,49,41,49,22,52,35,56,37,53]],
      front: [[31,96,30,94,30,92,31,95,31,95,30,96], [28,99,28,98,32,90,28,104,28,92,34,90], [25,106,17,80,28,85,27,78,20,105,27,106], [30,91,31,98,33,105,31,100,31,102,30,104]],
      "front-left": [[30,96,31,96,30,95,28,94,29,94,29,94], [20,88,24,88,22,91,22,92,20,87,22,90], [25,81,17,87,21,85,14,79,21,80,26,76], [32,94,32,100,37,91,30,94,34,96,34,99]],
      "back-left": [[33,96,32,96,31,97,32,96,30,96,32,97], [23,92,24,89,20,88,23,94,22,92,22,92], [21,76,16,84,22,85,17,77,17,78,26,105], [31,97,32,91,31,94,27,96,31,97,30,99]],
      back: [[65,96,65,96,65,95,65,95,65,95,65,96], [66,101,67,98,69,98,65,102,69,94,64,101], [75,99,79,81,69,74,74,77,77,79,72,109], [65,95,64,111,61,111,63,108,61,111,60,112]],
      "front-right": [[62,96,62,96,62,97,63,96,63,96,62,96], [74,90,70,88,73,94,67,91,72,91,74,92], [75,78,76,82,79,78,79,79,78,79,70,81], [64,98,57,89,58,90,60,95,58,98,60,104]],
      "back-right": [[62,95,62,94,62,94,62,92,62,93,62,93], [71,90,72,88,72,91,71,92,71,91,74,85], [71,80,78,78,73,90,73,77,78,83,72,78], [57,100,62,91,62,90,60,94,60,98,59,101]],
    },
    "boss-07-bourreau-lune-rouge": {
      left: [[63,77,63,77,63,77,62,77,62,77,63,77], [11,91,11,91,11,92,11,91,11,93,11,91], [12,92,12,93,52,22,17,22,11,105,23,108], [32,81,32,81,42,85,41,85,40,94,38,102]],
      side: [[56,76,56,76,56,76,55,76,55,76,56,76], [23,79,22,77,19,72,20,74,19,75,21,74], [18,71,16,68,50,20,31,23,14,85,25,90], [38,69,37,69,43,66,42,63,41,74,38,81]],
      front: [[25,88,26,95,26,93,24,88,25,90,26,96], [30,91,30,89,24,89,25,91,32,88,26,90], [16,99,43,62,43,49,45,48,22,98,21,107], [24,80,28,90,30,89,31,88,32,93,28,104]],
      "front-left": [[28,92,24,95,24,94,25,96,28,93,28,92], [22,96,23,96,23,90,24,93,21,98,21,97], [15,98,42,66,44,57,25,72,13,99,19,103], [21,84,23,98,24,100,24,100,25,107,29,107]],
      "back-left": [[30,91,30,91,29,90,31,93,29,91,29,91], [30,92,32,95,23,88,29,95,29,99,29,99], [18,99,42,67,44,57,30,74,12,100,22,103], [30,86,30,94,30,92,29,97,30,98,34,95]],
      back: [[68,91,67,96,68,96,68,90,68,97,68,91], [65,95,64,96,65,97,68,90,65,97,68,93], [79,93,51,66,52,50,59,72,72,97,76,101], [67,80,69,97,64,98,64,99,63,101,65,103]],
      "front-right": [[68,96,68,96,68,96,67,97,67,97,68,97], [72,93,67,94,75,87,71,94,73,92,72,96], [75,97,52,64,51,52,60,80,82,97,84,105], [69,85,69,92,66,98,65,101,62,99,62,102]],
      "back-right": [[66,91,66,91,65,91,65,92,65,93,64,93], [67,96,65,93,70,86,70,90,70,93,68,94], [72,91,52,63,51,51,62,69,79,98,82,104], [65,87,62,88,60,86,59,92,58,91,61,94]],
    },
    "boss-08-medecin-shirohebi": {
      left: [[58,80,58,80,55,82,58,80,58,80,58,80], [17,76,15,76,15,74,13,74,17,76,16,70], [52,58,13,43,13,56,13,59,13,45,12,57], [38,55,37,55,19,45,19,47,12,43,42,43]],
      side: [[52,78,52,78,51,82,53,78,52,78,52,78], [32,74,30,76,30,71,28,73,32,75,31,68], [50,59,26,34,26,45,24,44,28,40,25,44], [42,57,42,57,33,47,33,49,29,46,44,46]],
      front: [[33,95,33,92,31,89,32,94,32,92,32,94], [29,92,29,92,29,90,30,94,30,92,30,92], [30,90,25,81,29,75,29,78,31,85,33,83], [30,86,30,79,30,95,33,97,32,93,32,89]],
      "front-left": [[32,94,32,91,32,88,32,92,32,94,32,94], [28,91,28,89,28,89,28,94,28,93,31,85], [33,82,26,76,20,75,14,74,29,76,27,78], [30,81,32,84,30,89,29,85,31,82,30,84]],
      "back-left": [[34,95,33,93,33,89,34,96,35,97,34,97], [28,92,30,91,30,85,29,93,30,95,30,88], [28,94,30,94,26,72,22,65,27,74,30,95], [29,93,34,94,34,104,32,102,32,100,30,99]],
      back: [[61,93,61,92,61,92,61,94,61,93,61,92], [64,94,62,89,62,83,62,92,64,92,61,93], [66,97,76,89,69,71,69,68,70,72,70,94], [64,89,65,95,64,100,64,100,65,98,64,97]],
      "front-right": [[61,92,61,86,61,85,62,92,60,92,61,93], [64,88,65,86,68,83,65,89,64,89,64,84], [66,81,66,76,64,71,79,74,72,80,65,83], [64,82,65,77,65,87,64,95,63,93,62,92]],
      "back-right": [[62,94,63,93,63,90,63,94,63,95,61,94], [66,93,65,90,65,87,64,95,66,94,66,91], [67,95,69,86,70,69,72,67,70,73,67,95], [61,96,66,91,67,103,66,101,64,99,63,99]],
    },
    "boss-09-maitre-noh-utsuro": {
      left: [[36,68,36,69,37,68,36,68,37,69,36,68], [38,72,43,73,43,72,43,72,37,72,42,71], [9,51,10,72,14,79,13,27,9,75,10,79], [43,81,42,81,42,82,41,79,37,83,37,84]],
      side: [[41,68,42,69,42,68,42,68,42,69,41,67], [42,72,45,72,45,72,45,71,42,69,45,70], [26,44,23,59,17,45,28,26,13,40,18,55], [46,80,45,80,45,81,44,77,42,81,42,82]],
      front: [[30,96,30,96,29,95,34,96,29,95,30,96], [29,96,28,95,28,96,28,96,33,95,32,91], [25,96,21,85,20,74,18,86,18,96,23,88], [29,90,34,96,30,100,31,95,30,97,29,98]],
      "front-left": [[29,96,30,94,29,90,29,95,29,96,30,96], [31,96,25,88,31,96,26,93,23,89,31,99], [27,94,21,80,12,69,22,82,15,92,22,81], [30,85,33,99,31,100,33,97,29,98,31,99]],
      "back-left": [[32,95,32,95,31,91,31,95,32,95,32,96], [27,91,29,91,27,97,27,96,26,95,28,96], [28,97,19,85,15,75,15,85,14,91,25,94], [32,93,31,100,32,91,33,96,30,100,31,101]],
      back: [[65,99,66,98,66,96,67,98,65,99,64,92], [66,95,66,97,68,97,65,91,67,97,67,95], [68,98,77,85,79,76,80,88,80,94,71,96], [64,88,59,104,61,103,61,93,65,102,65,98]],
      "front-right": [[66,94,65,91,66,95,66,94,66,95,65,94], [67,95,66,95,66,95,66,97,67,89,66,96], [67,97,73,83,78,72,77,86,75,80,69,88], [67,88,65,98,66,91,61,93,62,92,64,97]],
      "back-right": [[63,97,63,95,64,92,63,95,63,96,62,97], [67,93,67,91,69,96,69,97,67,99,67,93], [65,100,77,85,79,70,71,85,76,93,69,95], [63,91,61,100,62,98,61,91,61,101,63,100]],
    },
    "boss-10-seigneur-riz-noir": {
      left: [[63,93], [63,93,63,93,64,92,63,93,64,92,63,93], [9,73,65,72,32,103,42,98,11,44,23,108], [53,77,52,77,11,88,10,88,17,76,63,95]],
      side: [[57,86,57,85,57,85,57,85,57,85,57,85], [56,84,57,83,58,84,58,82,57,84,56,85], [17,47,60,48,33,82,43,79,25,31,25,90], [52,58,51,46,15,62,16,63,23,51,59,80]],
      front: [[21,99,24,101,26,98,23,99,21,100,22,99], [21,99,22,97,22,97,23,96,24,96,22,98], [22,93,17,86,24,102,18,88,21,89,16,99], [23,93,23,97,16,95,22,98,26,102,21,98]],
      "front-left": [[21,97,20,94,21,95,21,96,20,97,22,96], [16,92,21,94,23,90,21,97,22,99,20,95], [20,86,17,93,20,105,13,93,18,84,15,98], [23,83,18,95,18,100,14,93,20,101,21,100]],
      "back-left": [[24,96,23,95,23,94,23,94,23,96,25,97], [21,92,24,97,23,86,22,97,24,94,26,96], [12,83,13,87,23,106,10,90,16,85,14,107], [23,96,22,89,21,83,15,88,21,99,24,98]],
      back: [[73,94,73,98,74,98,73,99,73,95,72,99], [71,94,73,97,73,96,73,95,73,96,72,90], [81,98,71,89,66,106,69,87,68,85,78,102], [74,92,72,102,77,94,75,100,76,100,72,97]],
      "front-right": [[72,97,72,96,72,96,72,97,72,96,72,96], [74,93,74,88,71,96,69,97,73,91,68,96], [76,78,77,89,71,103,82,79,74,82,79,101], [71,91,72,97,73,100,78,97,75,97,71,97]],
      "back-right": [[70,99,69,98,70,98,70,99,70,99,69,99], [71,97,74,85,72,96,69,97,74,86,71,96], [77,79,78,81,69,101,78,80,71,81,79,110], [70,90,71,99,73,102,74,93,72,103,70,98]],
    },
    "boss-11-brigadier-engeki": {
      left: [[64,81,65,80,64,81,64,81,64,81,65,81], [9,71,9,85,9,83,9,87,9,86,9,88], [19,30,12,62,9,62,26,101,26,108,26,108], [22,58,21,55,16,64,47,73,16,76,20,75]],
      side: [[56,79,56,78,56,79,56,80,56,80,57,80], [23,58,15,59,17,63,21,73,18,68,22,75], [33,34,21,39,20,40,31,84,28,91,31,94], [30,39,25,20,25,47,47,66,28,67,29,58]],
      front: [[23,100,23,96,23,93,25,102,23,96,23,100], [24,90,30,104,27,85,33,98,24,101,31,91], [35,93,22,94,22,73,23,94,18,101,20,101], [21,88,19,87,22,89,23,89,22,95,20,92]],
      "front-left": [[23,100,22,97,23,93,22,98,23,106,22,100], [15,90,16,102,19,93,20,97,17,103,18,93], [32,100,17,90,13,88,17,98,16,102,18,104], [21,87,18,105,23,94,31,95,24,94,22,99]],
      "back-left": [[26,100,25,94,24,90,26,99,24,103,28,101], [16,92,17,92,18,87,17,100,16,92,19,95], [22,86,18,96,11,69,14,100,20,106,20,106], [21,83,21,104,20,88,23,87,24,98,22,103]],
      back: [[70,103,70,100,70,96,69,103,70,105,70,103], [68,99,68,103,71,93,70,91,68,97,64,97], [68,100,73,96,24,65,71,96,73,104,71,104], [79,87,70,104,70,99,77,95,72,102,74,105]],
      "front-right": [[71,99,72,98,67,98,72,99,72,104,72,102], [77,93,74,103,73,87,70,104,71,100,70,94], [73,96,78,102,25,65,72,94,72,108,71,106], [66,95,76,101,74,94,71,93,71,97,68,93]],
      "back-right": [[70,99,68,96,68,90,68,99,70,100,67,99], [72,93,71,98,72,92,77,88,74,99,69,94], [67,100,73,94,82,73,80,110,72,105,72,108], [74,84,76,103,73,91,72,96,70,97,70,101]],
    },
    "boss-12-generale-murasaki": {
      left: [[55,71,55,72,55,72,55,72,55,71,55,71], [13,67,19,67,28,62,17,73,17,72,15,73], [9,38,10,42,9,59,15,65,79,50,75,70], [18,64,13,62,13,61,11,89,13,78,63,69]],
      side: [[52,70,52,71,52,71,53,71,52,70,52,70], [26,66,29,67,34,56,26,69,26,66,24,70], [20,35,23,44,14,38,24,58,70,43,72,51], [29,65,23,61,25,60,16,76,23,71,58,67]],
      front: [[33,92,34,92,33,89,33,92,33,92,33,92], [31,91,31,91,29,89,30,92,31,91,30,92], [31,90,31,72,18,79,10,68,37,71,32,87], [35,80,31,90,32,101,32,98,31,96,32,94]],
      "front-left": [[32,92,31,91,29,88,29,92,31,93,32,93], [25,90,26,90,26,92,23,94,22,92,23,92], [30,91,25,69,14,79,9,66,23,72,25,76], [33,82,31,92,30,102,31,100,31,96,30,95]],
      "back-left": [[33,91,32,87,36,95,31,88,32,91,32,91], [29,89,27,89,33,92,27,90,26,90,26,90], [36,103,26,67,23,66,21,69,23,75,35,99], [32,87,31,83,28,95,32,86,29,91,29,92]],
      back: [[61,90,62,90,59,96,57,95,62,89,61,91], [61,98,61,95,64,99,61,96,62,98,61,97], [59,94,58,91,78,74,74,68,66,101,63,95], [59,87,62,94,63,103,61,95,60,94,64,91]],
      "front-right": [[64,92,64,91,65,88,65,92,64,91,64,92], [65,91,64,89,65,92,70,94,66,94,66,93], [63,91,69,84,80,65,77,68,70,73,67,88], [62,84,65,84,63,102,56,91,65,93,64,93]],
      "back-right": [[61,91,62,90,63,88,61,91,61,91,60,91], [65,89,63,94,62,93,65,85,66,84,61,95], [56,104,65,65,72,72,80,68,68,71,62,102], [56,80,64,94,65,101,63,96,61,95,63,92]],
    },
    "boss-13-prieur-lotus-noir": {
      left: [[26,47,26,47,26,47,26,47,27,49,26,47], [55,80,56,81,58,81,57,83,58,80,57,81], [9,47,7,56,19,72,13,68,40,79,7,74], [11,60,11,64,14,61,27,77,14,80,21,96]],
      side: [[38,49], [52,79,53,70,53,77,53,80,53,76,52,76], [24,35,18,33,26,50,20,40,41,50,11,40], [26,53,22,47,26,45,33,60,23,60,22,71]],
      front: [[44,76], [29,99,28,101,27,95,27,101,30,97,28,98], [37,78,29,78,39,73,33,73,42,80,39,75], [36,79,23,99,24,96,26,102,31,93,30,102]],
      "front-left": [[40,75], [23,92,22,92,23,88,25,93,23,94,25,87], [25,95,18,79,19,81,18,82,19,101,26,101], [24,77,27,95,22,96,27,98,23,97,27,99]],
      "back-left": [[31,72], [24,94,23,96,22,81,23,93,21,91,24,85], [29,92,18,73,13,77,11,79,22,80,23,74], [28,86,25,101,19,90,27,99,26,93,29,104]],
      back: [[61,76,61,76,61,76,61,76,61,76,61,77], [67,95,67,95,69,98,66,94,68,95,65,97], [57,98,62,95,72,66,74,85,69,91,57,99], [66,90,66,103,70,97,63,100,61,100,56,98]],
      "front-right": [[58,76], [70,87,71,90,71,94,72,90,69,94,69,90], [64,101,69,77,72,75,78,79,66,89,64,76], [68,87,71,85,72,97,64,104,65,96,67,98]],
      "back-right": [[60,72], [70,94,70,91,70,93,73,96,73,93,71,93], [66,102,67,89,78,73,81,74,73,102,67,102], [66,91,64,100,77,81,70,96,67,98,65,99]],
    },
    "boss-14-maitre-shinobi-kumo": {
      left: [[42,70,41,69,42,70,42,69,42,69,42,70], [14,88,9,79,48,80,15,72,17,69,13,87], [57,92,13,70,10,74,11,67,11,35,18,41], [40,64,41,63,41,64,62,80,46,32,59,90]],
      side: [[44,69,43,68,44,69,44,68,44,68,44,69], [17,72,12,61,48,62,17,51,20,48,16,71], [56,76,16,49,14,54,14,45,24,39,27,40], [41,42,42,41,41,43,59,67,46,16,58,75]],
      front: [[32,85,33,82,24,90,32,85,33,85,32,85], [30,94,28,90,25,98,33,95,31,90,30,89], [30,92,22,86,27,68,19,86,22,90,29,91], [25,86,35,86,35,86,23,95,22,95,32,90]],
      "front-left": [[25,92,26,91,26,90,26,92,25,92,26,92], [19,98,15,86,29,105,22,91,21,90,21,99], [20,106,14,77,11,79,12,74,21,88,21,87], [21,77,42,78,42,78,24,102,22,100,26,102]],
      "back-left": [[27,90,26,88,31,93,25,89,26,90,27,90], [22,97,16,83,23,97,21,92,22,95,24,99], [23,106,15,79,15,78,11,71,20,91,21,93], [24,76,29,79,29,81,24,102,22,98,26,106]],
      back: [[62,93,65,90,67,90,65,92,64,90,63,91], [70,96,65,95,70,99,70,98,64,95,65,92], [71,98,77,80,80,89,83,87,73,89,72,93], [72,92,63,81,63,81,68,100,70,96,67,103]],
      "front-right": [[71,92,71,91,70,89,70,91,71,92,71,92], [75,95,77,90,67,97,71,91,77,85,74,97], [72,90,76,69,75,76,81,70,77,87,72,94], [72,74,47,84,47,84,75,83,69,98,73,91]],
      "back-right": [[69,94,68,94,69,93,69,94,71,90,71,90], [72,95,71,101,71,93,76,89,75,93,65,102], [68,95,77,86,77,74,84,68,74,90,70,93], [65,86,60,86,60,86,66,103,72,99,65,101]],
    },
    "boss-15-cavalier-kurogoma": {
      left: [[59,70,59,70,59,71,59,71,59,71,59,71], [10,63,9,68,9,68,9,77,12,65,7,73], [8,74,8,86,17,63,13,47,17,61,7,71], [18,82,18,84,25,80,19,77,22,88,50,78]],
      side: [[54,69,53,69,54,70,54,70,54,70,54,70], [25,63,23,64,22,62,22,71,24,55,17,60], [11,46,11,62,24,44,22,36,28,54,12,45], [27,76,27,75,34,76,28,68,30,78,49,63]],
      front: [[30,92,30,90,30,86,30,91,30,93,30,92], [34,93,30,88,34,92,30,82,29,87,31,81], [34,103,25,84,43,89,29,70,43,86,31,71], [24,81,27,87,40,86,34,100,34,102,35,107]],
      "front-left": [[29,91,29,89,29,89,29,89,29,92,29,90], [24,81,25,78,24,82,21,86,25,80,25,90], [14,71,8,86,39,89,21,76,23,85,19,74], [26,87,26,94,35,101,35,98,28,103,31,107]],
      "back-left": [[31,93,37,89,36,88,36,91,37,93,37,89], [24,82,28,90,34,97,25,92,31,83,33,96], [11,71,5,82,39,89,21,75,23,85,18,70], [26,90,26,98,37,104,34,104,33,103,38,98]],
      back: [[62,91,64,88,63,88,63,90,64,93,63,92], [62,92,61,93,60,92,61,93,61,93,59,93], [62,96,72,86,59,90,58,95,63,96,61,103], [68,85,71,93,61,98,62,90,59,91,60,94]],
      "front-right": [[67,91,67,88,68,84,67,90,67,93,67,91], [72,83,65,89,69,80,68,89,65,86,65,72], [62,85,70,83,60,87,71,83,65,70,58,88], [71,81,63,85,58,87,59,94,55,90,64,96]],
      "back-right": [[63,92,64,89,63,89,64,92,64,94,64,92], [67,83,67,79,60,91,72,88,66,88,61,91], [62,101,82,80,63,91,70,75,75,68,76,69], [66,86,65,99,56,106,55,105,60,102,61,106]],
    },
    "boss-16-emissaire-kagemori": {
      left: [[54,80,55,78,55,78,55,79,55,78,55,78], [57,79,57,79,57,79,57,79,57,79,56,79], [9,54,14,54,21,53,8,52,8,45,10,68], [27,77,27,77,28,76,37,80,44,88,36,90]],
      side: [[51,78,53,76,52,76,52,77,52,76,53,76], [54,77,53,77,53,77,53,77,54,77,53,77], [23,55,26,55,26,39,16,39,20,42,13,46], [33,75,34,76,35,73,38,64,44,71,37,74]],
      front: [[32,92,33,92,32,89,32,92,33,89,33,92], [38,85,32,89,30,90,29,88,28,90,33,91], [30,75,34,86,33,71,34,70,34,70,29,73], [29,89,26,91,29,96,37,91,38,94,30,107]],
      "front-left": [[33,94,32,94,32,91,33,93,33,94,33,94], [23,92,25,92,25,91,24,93,26,92,31,93], [28,103,29,85,29,72,26,73,24,73,18,73], [31,89,31,92,31,91,30,104,28,105,28,105]],
      "back-left": [[35,91,35,90,34,90,34,95,35,93,34,97], [28,91,23,87,27,89,25,92,24,88,34,91], [30,81,28,83,25,74,24,75,23,75,12,74], [27,86,32,89,35,90,37,94,30,106,36,99]],
      back: [[61,94,62,93,62,92,61,89,61,94,61,94], [58,95,60,98,63,93,62,94,61,96,60,91], [56,95,60,84,65,77,66,67,69,69,63,100], [65,88,69,85,63,82,59,100,58,100,60,104]],
      "front-right": [[63,93,63,92,63,88,63,94,62,93,62,93], [65,89,67,87,64,89,54,91,59,89,62,90], [60,79,64,103,43,73,70,71,75,72,76,74], [62,87,66,97,64,100,62,102,65,103,70,106]],
      "back-right": [[60,94,60,93,61,90,60,91,60,94,59,91], [60,91,71,86,68,82,67,92,73,84,64,93], [57,97,64,88,71,71,74,68,72,71,77,69], [64,88,65,97,63,86,59,90,63,104,61,107]],
    },
    "boss-17-yokozuna-ganryu": {
      left: [[68,94,68,94,68,94,69,94,68,94,69,94], [75,85,70,83,63,87,9,95,62,86,62,87], [21,68,21,68,17,108,21,109,40,108,24,109], [53,88,52,88,54,88,53,88,54,88,52,98]],
      side: [[62,80,62,81,62,81,63,80,62,81,63,79], [69,66,65,62,60,65,15,74,61,56,61,57], [24,31,23,28,20,89,23,91,41,89,26,91], [52,67,51,68,53,68,52,66,52,70,52,75]],
      front: [[18,97,18,97,18,96,18,97,18,97,18,97], [22,100,21,88,22,94,20,89,17,91,24,103], [23,104,23,84,14,92,21,95,15,105,15,108], [22,89,23,104,22,105,21,97,23,101,21,103]],
      "front-left": [[23,102,23,100,23,101,23,101,23,102,23,101], [21,94,21,95,21,101,23,101,18,102,20,108], [25,107,18,92,9,99,16,104,16,111,17,114], [23,92,20,95,26,109,20,101,19,104,21,106]],
      "back-left": [[19,98,19,97,19,98,19,99,19,99,19,98], [23,96,21,95,19,97,22,101,26,111,21,106], [19,84,17,81,13,92,20,102,11,116,11,118], [22,89,21,87,24,106,20,102,19,103,21,104]],
      back: [[75,97,75,97,75,97,75,97,75,98,75,97], [72,89,64,93,67,103,68,103,74,93,77,103], [70,97,70,85,81,89,75,93,75,102,76,105], [77,89,73,107,74,107,73,97,75,102,73,103]],
      "front-right": [[77,97,76,96,76,96,76,97,76,98,76,97], [75,95,76,87,76,93,76,95,76,101,79,104], [71,106,79,84,87,93,77,99,81,106,82,110], [77,90,79,91,71,94,68,106,78,104,77,106]],
      "back-right": [[73,97], [71,96,72,87,75,91,77,99,74,98,71,104], [72,82,75,81,81,88,70,99,80,115,82,116], [72,88,71,101,73,101,61,92,77,103,74,106]],
    },
    "boss-18-pretresse-cendres-suzaku": {
      left: [[59,88,59,88,58,88,58,89,58,88,58,89], [66,80,70,82,69,82,66,85,66,85,65,86], [19,41,8,61,8,67,8,69,22,46,25,42], [31,55,31,55,30,56,29,55,26,70,28,88]],
      side: [[53,86,54,86,53,86,52,87,53,86,53,87], [57,78,59,80,59,80,57,82,58,83,57,83], [33,45,19,41,18,45,17,44,29,22,32,19], [39,56,39,56,38,57,38,56,32,54,33,67]],
      front: [[30,95,31,94,31,95,31,95,33,92,31,96], [29,92,29,92,28,88,30,93,29,90,29,93], [42,83,27,70,21,72,15,72,25,89,42,82], [32,88,29,97,33,95,30,95,31,92,32,94]],
      "front-left": [[30,94,28,94,32,88,30,94,30,95,30,94], [29,90,30,92,31,88,25,94,30,90,30,88], [28,93,27,88,12,71,18,82,27,84,28,93], [29,91,23,95,30,101,29,97,28,96,29,104]],
      "back-left": [[31,94,32,93,33,92,30,95,31,94,31,94], [31,94,30,92,27,95,29,95,31,93,28,97], [27,92,28,80,25,76,12,68,21,82,26,92], [29,88,29,95,26,99,28,97,27,97,30,95]],
      back: [[64,95,65,94,64,94,64,95,64,95,64,95], [65,93,66,92,68,91,65,94,66,93,66,93], [66,93,71,91,79,72,78,87,75,87,65,91], [64,90,65,94,65,99,67,98,64,96,64,95]],
      "front-right": [[63,94,63,93,63,92,62,94,62,94,62,94], [64,91,63,89,64,89,65,91,66,92,66,93], [64,92,66,89,76,70,76,69,67,83,65,91], [61,92,68,95,64,100,66,97,64,94,63,94]],
      "back-right": [[61,94,63,94,64,93,62,92,62,94,62,92], [61,93,62,89,66,93,62,93,65,94,62,91], [62,91,65,79,70,77,80,68,67,84,63,91], [62,90,62,91,57,101,61,99,59,97,62,95]],
    },
    "boss-19-apothicaire-midori": {
      left: [[64,73,64,74,65,73,65,73,65,73,65,73], [15,76,13,72,13,78,13,71,13,73,14,72], [10,85,11,92,11,86,12,94,12,91,11,73], [51,33,52,34,51,34,40,71,40,75,46,81]],
      side: [[59,72,59,73,59,72,60,72,59,72,60,72], [26,74,25,71,26,75,19,57,22,66,20,58], [14,69,14,76,14,69,15,79,15,75,14,54], [50,37,50,38,50,38,42,68,42,66,47,77]],
      front: [[24,93,26,87,26,84,25,92,25,93,25,92], [23,92,24,86,25,81,24,94,25,87,25,82], [22,96,19,83,20,80,17,81,13,86,23,94], [27,84,29,88,33,93,26,95,27,95,26,97]],
      "front-left": [[24,86,25,82,25,81,25,84,25,85,24,86], [26,90,26,89,27,82,18,83,21,88,20,89], [20,90,12,91,12,77,10,83,12,90,17,88], [30,82,29,84,31,89,23,87,25,90,25,93]],
      "back-left": [[27,92,28,90,28,87,28,91,27,92,27,92], [24,95,26,87,26,86,18,92,23,87,26,89], [19,92,13,87,10,82,11,73,10,89,19,93], [31,82,32,102,31,105,34,90,33,90,31,92]],
      back: [[69,92,68,88,67,85,69,91,69,92,69,92], [70,86,66,94,66,94,70,87,70,85,68,96], [74,92,80,85,79,77,77,75,74,103,74,92], [63,90,65,98,66,100,65,98,65,98,66,91]],
      "front-right": [[68,92,69,89,70,82,68,91,67,92,67,92], [69,89,69,90,70,85,73,86,70,91,71,87], [71,95,75,89,75,89,81,89,77,92,71,96], [67,88,63,88,63,94,67,94,67,95,68,95]],
      "back-right": [[67,93,67,89,68,85,67,93,67,93,67,93], [70,94,70,90,69,82,70,92,70,91,70,84], [72,94,78,86,80,75,79,73,71,100,73,95], [62,93,64,100,67,104,64,100,63,99,62,86]],
    },
    "new-cyber-shogun-zero": {
      left: [[57,81,57,81,57,80,58,80,57,81,57,80], [13,82,12,86,10,83,12,87,12,82,13,86], [10,52,31,73,25,86,9,94,47,96,6,94], [13,89,9,85,11,98,9,94,8,98,9,94]],
      side: [[53,87,54,87,54,86,55,86,54,87,54,86], [21,80,17,81,17,79,17,80,20,81,18,80], [16,42,32,61,28,76,14,86,50,90,11,86], [19,82,14,76,20,97,12,86,10,88,12,85]],
      right: [[38,81,38,81,38,80,37,80,38,81,38,80], [82,82,83,86,85,83,83,87,83,82,82,86], [85,52,66,73,70,86,86,94,53,96,88,94], [82,89,86,85,84,98,86,94,87,98,86,94]],
      front: [[26,90,26,90,24,94,26,92,25,91,30,88], [28,92,24,92,20,96,24,95,23,95,23,93], [27,60,15,71,23,71,23,94,54,82,22,95], [23,81,24,100,25,90,22,95,22,99,22,101]],
      "front-left": [[23,91,23,91,23,91,25,92,23,92,24,91], [22,91,20,89,21,90,21,88,22,90,21,91], [17,57,11,66,13,71,12,100,51,85,14,91], [22,84,20,93,21,90,22,95,24,96,18,96]],
      "back-left": [[25,92,26,89,25,89,25,92,23,88,25,92], [21,90,18,89,25,95,25,96,25,95,19,90], [20,64,14,68,13,76,11,101,18,93,12,92], [24,87,26,89,24,94,20,93,22,99,21,96]],
      back: [[66,92,65,93,67,92,66,92,65,93,66,93], [66,93,65,97,66,99,60,100,65,98,66,92], [68,60,82,73,78,64,84,103,67,88,72,95], [67,84,67,104,68,89,70,93,69,99,73,95]],
      "front-right": [[72,88,70,90,71,90,72,88,71,90,71,91], [71,91,69,95,67,94,69,92,70,94,73,92], [78,60,80,69,79,68,80,100,63,88,77,78], [73,82,71,99,69,98,70,98,68,96,72,99]],
      "back-right": [[69,93,71,93,70,93,71,93,71,92,70,92], [72,94,74,89,78,88,76,92,75,92,74,92], [74,61,76,74,84,68,81,101,56,89,78,95], [72,85,70,98,67,98,71,91,72,101,75,95]],
    },
    "boss-20-vaisseau-yomi": {
      left: [[51,71,52,70,51,71,51,71,52,71,51,71], [18,64,21,67,18,67,18,67,18,68,25,78], [8,24,8,25,9,81,10,67,8,64,8,99], [24,49,21,51,21,57,21,58,21,51,28,48]],
      side: [[50,70,51,70,50,70,50,70,50,70,50,70], [28,63,30,66,28,67,28,66,29,67,29,68], [22,27,18,20,12,64,13,46,11,43,11,85], [33,51,31,52,28,51,31,59,30,53,35,51]],
      front: [[28,95,28,93,26,94,26,95,30,95,29,95], [26,90,32,89,29,96,27,93,32,93,26,103], [27,100,28,94,21,93,26,86,22,104,26,99], [29,89,30,99,29,100,23,91,29,102,28,102]],
      "front-left": [[27,94,25,91,23,90,27,93,27,95,27,94], [20,90,27,93,27,97,23,95,27,95,18,97], [27,106,27,77,11,92,18,87,17,86,14,105], [24,89,27,103,28,105,20,93,29,101,29,100]],
      "back-left": [[36,97,34,97,31,97,34,101,35,100,34,101], [37,100,35,98,35,95,21,90,24,96,21,93], [41,104,26,79,16,89,18,84,16,86,15,99], [29,93,37,99,42,104,35,103,30,100,29,102]],
      back: [[62,97,63,95,63,95,63,96,61,97,61,97], [63,95,67,98,64,97,64,99,64,102,64,101], [62,102,63,97,73,90,69,86,71,102,67,94], [63,83,61,102,63,102,68,97,61,103,61,98]],
      "front-right": [[61,95,62,99,62,97,63,96,62,95,62,98], [62,95,62,96,60,92,64,98,61,100,71,111], [61,103,64,104,81,93,78,86,77,88,72,98], [68,89,62,99,63,101,70,99,68,104,72,103]],
      "back-right": [[58,99,59,97,59,96,58,98,58,99,58,97], [71,94,71,93,55,92,56,98,57,98,68,103], [54,101,54,100,78,90,79,86,79,85,75,95], [63,90,57,100,53,102,63,103,54,105,65,102]],
    },
    "new-cyber-neon-shinobi": {
      left: [[63,77], [73,67,74,71,75,72,64,75,65,75,67,75], [10,77,10,77,10,82,11,83,10,86,11,76], [9,71,10,78,11,79,10,87,13,84,16,105]],
      side: [[58,83], [71,53,72,58,73,59,63,63,63,63,65,63], [13,66,13,65,13,71,14,73,13,76,14,64], [22,77,18,76,21,80,16,81,21,83,19,100]],
      front: [[31,93,32,93,32,92,32,92,32,93,31,93], [35,95,28,84,33,93,36,94,33,96,34,92], [34,97,30,82,26,80,24,79,20,78,28,85], [25,84,28,91,29,93,30,96,31,98,31,99]],
      "front-left": [[35,92,35,91,35,90,35,91,35,92,35,92], [28,82,27,87,34,95,36,101,26,86,32,90], [31,100,24,78,18,77,16,79,13,80,27,83], [27,84,27,95,29,93,30,97,31,98,31,100]],
      "back-left": [[34,93], [33,81,39,94,29,88,29,87,35,95,31,91], [31,100,30,84,21,75,13,77,11,79,24,79], [29,85,29,93,32,94,35,96,36,97,36,99]],
      back: [[62,92,63,92,63,91,63,92,63,93,63,93], [57,91,59,94,58,93,58,90,67,83,59,93], [62,100,64,81,66,76,71,76,67,99,64,85], [69,84,69,94,65,94,63,96,63,98,64,100]],
      "front-right": [[62,92,61,92,61,91,61,92,62,93,61,93], [65,82,71,89,60,94,68,82,60,95,60,97], [65,100,69,82,74,78,77,80,82,83,64,99], [68,84,66,94,65,94,64,95,63,97,62,98]],
      "back-right": [[61,93,60,92,60,92,61,93,60,93,61,93], [65,84,58,92,67,90,56,93,65,92,64,80], [58,101,65,82,69,81,76,79,79,81,66,83], [64,86,62,94,62,95,59,96,58,94,59,97]],
    },
    "new-modern-commuter": {
      left: [[62,77], [73,65,73,65,71,69,70,69,73,65,73,64], [18,77,18,78,20,75,19,76,21,78,22,74], [76,73,76,73,77,77,70,87,45,34,77,83]],
      side: [[57,83], [65,73,65,73,63,76,62,76,67,64,65,69], [21,66,21,66,22,62,21,64,23,67,24,62], [66,80,69,74,71,75,64,84,45,34,67,88]],
      front: [[34,97,34,96,34,93,33,94,34,97,35,98], [31,90,33,88,28,84,34,89,32,87,32,85], [32,97,30,90,28,85,30,78,26,89,32,95], [29,89,32,81,29,77,31,84,31,94,33,97]],
      "front-left": [[35,97,35,95,34,93,34,97,35,100,35,99], [22,89,25,89,28,89,23,90,26,86,27,91], [32,97,26,90,23,86,23,82,24,88,31,99], [29,90,28,83,27,80,29,84,26,94,32,97]],
      "back-left": [[35,100,36,97,35,95,35,98,36,101,35,100], [21,90,25,83,31,94,20,87,27,89,30,95], [30,98,27,86,25,72,19,70,27,77,30,98], [31,92,29,83,25,68,26,74,26,93,33,96]],
      back: [[61,95,60,96,60,93,61,97,61,99,61,99], [60,92,62,92,67,83,66,89,67,86,66,90], [63,98,67,90,69,79,68,71,69,83,63,98], [67,93,68,78,69,71,70,79,67,93,62,98]],
      "front-right": [[61,95,61,94,61,93,62,95,62,98,61,98], [70,88,64,93,65,90,71,87,67,88,65,89], [62,96,68,90,72,87,72,82,70,91,64,96], [65,88,64,81,68,75,63,82,67,92,63,96]],
      "back-right": [[57,95,59,94,59,92,57,95,58,98,57,99], [72,87,66,92,66,91,69,95,67,92,67,93], [62,97,68,86,69,77,73,74,71,82,64,97], [64,78,62,75,66,73,66,77,63,92,57,97]],
    },
    "r01-nureta-fisher": {
      left: [[67,77], [78,69,44,70,76,72,67,77,71,75,74,74], [10,51,11,60,10,65,12,75,10,53,12,52], [63,72,63,72,63,75,62,75,50,56,54,72]],
      side: [[60,75,61,75,61,75,61,75,60,75,60,75], [68,68,46,70,66,71,60,75,63,74,64,73], [21,46,16,42,14,43,15,55,20,46,22,46], [57,71,59,65,60,63,59,67,49,46,52,71]],
      front: [[33,92,33,91,33,91,33,92,33,93,33,93], [29,88,30,90,29,89,30,90,30,91,29,90], [27,83,31,79,28,71,25,74,28,84,28,84], [27,84,24,82,21,79,18,80,25,88,28,96]],
      "front-left": [[37,91,36,90,37,90,38,92,38,93,39,94], [23,86,31,89,30,88,32,91,38,92,33,92], [31,81,22,74,18,69,18,73,22,77,27,84], [30,87,27,82,24,81,20,83,28,86,27,98]],
      "back-left": [[37,92,39,89,38,91,38,93,38,94,38,95], [27,85,29,88,30,89,34,91,33,93,27,92], [32,80,32,76,21,71,15,69,24,75,33,82], [25,82,24,78,21,75,19,78,29,97,25,96]],
      back: [[63,91,63,89,63,90,63,91,63,92,63,92], [67,80,59,97,67,84,65,77,62,92,66,85], [66,72,67,67,69,62,71,64,67,71,64,80], [69,83,74,77,75,70,77,72,67,78,68,95]],
      "front-right": [[57,91,60,89,60,89,59,91,59,94,57,96], [63,85,62,87,61,88,67,88,62,91,63,87], [65,82,67,78,76,83,78,83,72,83,69,87], [67,87,72,85,73,81,74,81,64,84,66,95]],
      "back-right": [[56,92,56,90,55,90,56,94,57,96,57,95], [65,81,67,84,67,85,64,84,64,88,67,90], [63,78,66,71,75,59,77,63,73,73,62,80], [66,88,67,80,70,72,64,77,68,84,66,97]],
    },
    "r02-sekisho-messenger": {
      left: [[61,77,61,77,60,77,60,77,61,77,61,77], [50,71,57,72,13,62,8,68,10,64,57,72], [9,50,9,74,9,73,10,72,12,68,10,52], [66,66,66,66,77,92,78,94,54,72,53,76]],
      side: [[55,75,55,75,53,76,54,76,55,76,55,76], [49,63,53,65,27,54,20,51,52,68,53,68], [26,49,16,47,14,39,14,36,25,55,26,49], [57,63,60,53,66,84,69,82,52,56,51,63]],
      front: [[35,100,35,100,35,98,35,98,35,100,35,101], [35,92,36,91,35,97,38,92,35,94,33,98], [34,98,28,97,27,86,27,83,28,95,36,96], [29,102,31,105,27,97,25,98,30,105,33,104]],
      "front-left": [[36,100,36,99,38,98,37,99,38,100,38,100], [28,86,29,93,30,93,25,92,30,96,31,99], [29,97,22,97,22,88,22,83,21,94,28,96], [30,102,31,104,28,97,26,97,29,105,31,104]],
      "back-left": [[39,102,40,100,39,101,38,102,37,103,38,104], [30,86,27,93,31,96,25,94,27,98,31,102], [31,104,23,88,20,84,19,81,23,92,27,91], [31,102,33,104,28,99,28,97,30,108,30,108]],
      back: [[59,101,59,99,59,99,59,101,59,101,59,101], [63,95,58,86,59,90,59,92,63,95,58,94], [62,101,66,81,67,78,68,77,65,82,54,103], [64,101,66,101,68,99,67,103,65,102,63,106]],
      "front-right": [[57,99,60,98,60,98,60,98,61,100,60,101], [64,94,66,94,63,103,72,93,62,92,60,96], [66,101,70,94,73,84,78,84,73,92,63,101], [63,103,65,105,68,96,71,100,64,105,61,104]],
      "back-right": [[57,101,57,100,57,100,57,101,57,102,56,102], [66,86,63,97,62,89,67,93,64,98,63,102], [64,104,69,85,72,79,73,77,69,87,65,91], [62,102,66,104,67,98,67,102,63,105,60,105]],
    },
    "r03-kurokawa-miner": {
      left: [[64,78,65,78,64,78,64,78,65,80,65,80], [74,80,68,79,46,80,62,79,74,79,74,80], [71,87,69,83,44,19,33,20,16,93,17,96], [19,95,18,94,23,99,23,99,27,102,77,84]],
      side: [[59,76,59,76,58,76,59,76,59,78,59,78], [65,78,61,77,47,78,57,77,65,77,65,78], [65,78,63,77,45,25,38,26,22,82,20,81], [28,91,26,87,27,87,27,87,30,90,66,80]],
      front: [[28,95,28,95,29,94,29,94,28,95,28,95], [30,94,28,86,30,87,30,90,30,87,32,95], [26,96,25,91,59,52,62,46,35,104,22,98], [29,85,27,94,27,96,27,96,26,97,27,95]],
      "front-left": [[30,94,29,94,30,93,29,94,29,94,29,95], [27,92,27,90,31,91,29,95,26,89,29,95], [26,99,26,95,34,65,43,46,21,98,15,101], [31,89,29,96,27,97,26,95,31,98,29,95]],
      "back-left": [[32,96,32,97,32,98,32,98,32,99,32,98], [31,94,29,95,32,96,31,94,30,96,31,96], [25,98,29,95,28,55,26,50,24,96,19,97], [34,90,28,90,29,98,25,104,18,102,32,99]],
      back: [[65,96,65,96,65,96,65,95,65,96,65,96], [65,88,65,87,65,87,64,89,64,86,64,88], [69,97,68,92,55,66,55,61,67,93,71,96], [64,90,66,98,69,105,71,105,71,109,67,98]],
      "front-right": [[64,95,64,94,64,93,63,93,64,95,64,95], [65,90,64,89,66,91,63,90,63,94,64,96], [67,95,68,89,64,50,63,47,71,96,79,97], [65,87,65,81,70,105,71,103,70,95,66,96]],
      "back-right": [[61,95,61,94,62,94,62,94,62,95,62,95], [63,95,63,94,63,94,64,91,64,92,65,91], [66,99,64,94,59,58,53,51,71,98,73,100], [60,91,62,100,54,89,57,90,55,91,64,98]],
    },
    "r04-chaya-servant": {
      left: [[57,77], [73,77,74,73,58,75,53,76,54,76,54,76], [65,49,71,68,16,81,17,78,74,49,58,77], [29,60,29,61,28,60,46,64,57,63,59,65]],
      side: [[53,75,54,75,53,75,54,75,54,75,54,75], [64,75,64,72,54,73,51,75,52,75,52,74], [59,51,66,55,19,63,20,61,66,44,54,75], [36,60,35,61,34,60,47,64,53,62,56,65]],
      front: [[35,89,36,95,35,93,35,94,35,98,34,89], [35,92,33,93,33,92,35,93,33,93,34,93], [32,96,26,89,24,84,25,77,24,90,34,88], [28,82,34,101,33,95,32,91,34,89,33,88]],
      "front-left": [[36,98,36,94,35,92,35,92,36,96,36,97], [32,92,31,92,35,91,38,92,31,92,35,94], [34,89,27,90,24,82,25,75,25,91,36,89], [23,83,24,73,25,74,29,93,34,88,35,87]],
      "back-left": [[37,91,38,98,37,95,36,95,36,91,36,91], [31,94,28,94,33,96,26,94,31,90,34,96], [36,93,26,91,21,79,16,71,25,84,35,91], [25,79,29,80,33,98,34,99,40,89,41,88]],
      back: [[60,90,60,94,60,93,60,93,60,89,59,90], [58,93,64,89,56,94,58,93,57,97,60,93], [61,90,68,86,71,74,68,72,71,89,62,90], [61,84,64,86,63,84,58,94,57,95,57,96]],
      "front-right": [[60,96,61,94,60,93,60,92,61,95,61,96], [59,91,65,91,59,86,54,95,61,90,60,86], [62,97,70,92,76,84,72,79,71,89,61,89], [61,87,69,86,67,80,60,87,62,90,61,90]],
      "back-right": [[57,96,56,96,57,94,57,96,59,98,58,90], [62,93,66,88,54,97,66,86,54,88,61,99], [61,97,67,93,70,78,72,71,69,78,59,89], [69,78,61,96,62,92,62,77,56,86,54,87]],
    },
    "r05-kome-porter": {
      left: [[54,92], [55,85,58,97,53,86,59,95,53,86,55,88], [25,98,28,80,20,86,23,76,20,89,18,86], [53,83,49,85,51,86,49,91,38,83,57,99]],
      side: [[54,75], [56,57,60,75,54,59,60,73,54,59,56,62], [24,78,25,47,12,46,18,38,14,56,13,55], [54,48,49,52,52,53,49,62,36,49,59,74]],
      right: [[40,92,40,92,40,92,40,92,40,92,41,92], [39,85,36,97,41,86,36,95,41,86,39,88], [69,98,66,80,74,86,71,76,74,89,77,86], [42,83,46,85,43,86,46,91,57,83,38,99]],
      front: [[27,95], [27,91,27,92,27,92,27,92,27,91,27,92], [26,105,26,105,25,90,30,76,30,78,26,87], [35,87,42,86,31,105,43,88,41,87,44,88]],
      "front-left": [[28,95,28,96,28,94,28,96,28,95,28,95], [24,93,22,91,25,92,29,94,28,94,28,93], [16,78,16,78,16,78,16,76,17,78,17,78], [27,84,41,95,38,92,36,94,39,94,40,95]],
      "back-left": [[32,99,32,99,32,98,31,98,31,98,32,98], [29,98,30,98,30,98,31,99,30,98,30,98], [29,101,33,88,31,76,32,76,32,76,33,77], [31,89,32,89,32,89,31,86,32,87,32,89]],
      back: [[66,98], [66,85,66,87,66,86,66,86,66,87,66,86], [66,82,66,79,68,75,69,90,74,84,72,94], [65,87,65,87,65,85,65,85,65,86,65,86]],
      "front-right": [[67,94,67,95,66,95,67,96,66,95,66,95], [69,90,68,93,65,94,65,94,65,94,65,94], [80,80,78,80,79,79,78,80,78,80,78,79], [66,86,50,93,55,93,60,97,59,97,59,97]],
      "back-right": [[64,101,63,101,65,101,64,101,64,102,63,103], [64,89,60,89,60,90,59,91,60,91,59,91], [63,89,62,90,63,86,63,83,64,83,64,85], [64,82,65,83,62,78,59,77,59,78,59,78]],
    },
    "r06-yama-woodcutter": {
      left: [[54,94], [54,97,52,94,55,96,55,96,56,98,52,94], [25,89,23,85,22,92,23,93,23,96,25,88], [57,83,57,83,55,88,55,88,55,87,55,90]],
      side: [[53,76,53,76,53,76,53,76,54,75,54,76], [55,74,52,70,56,73,56,73,58,76,52,70], [20,57,18,49,15,58,18,63,16,65,20,55], [60,45,59,44,58,52,57,54,57,52,57,56]],
      right: [[41,94,41,94,41,94,41,94,40,94,40,94], [40,97,43,94,40,96,40,96,38,98,43,94], [70,89,71,85,72,92,71,93,72,96,70,88], [37,83,38,83,39,88,40,88,40,87,40,90]],
      front: [[32,91,32,91,32,90,32,91,32,91,32,90], [32,95,30,91,31,95,32,94,30,95,31,96], [37,98,36,77,32,80,28,81,31,75,36,99], [32,94,31,91,31,95,33,95,32,94,32,95]],
      "front-left": [[34,95,34,94,33,94,34,96,34,94,35,96], [28,91,28,92,28,92,28,92,28,93,30,94], [26,104,21,82,20,87,17,82,24,87,16,85], [26,96,28,95,27,95,28,100,27,103,24,102]],
      "back-left": [[33,96,33,96,34,96,33,96,34,96,33,96], [29,94,30,95,31,96,27,95,30,95,28,94], [20,76,30,77,20,76,28,79,21,75,21,75], [30,92,32,94,32,93,26,96,28,96,29,95]],
      back: [[62,95,62,95,62,95,62,95,62,95,62,94], [63,79,63,92,61,93,58,93,63,79,63,92], [64,100,61,98,66,96,67,96,67,98,64,98], [61,100,61,102,63,105,61,102,63,103,62,104]],
      "front-right": [[60,95,60,96,59,97,59,95,59,97,59,95], [63,97,62,96,63,96,63,96,66,95,62,96], [62,92,62,91,71,84,75,80,75,82,62,92], [59,92,60,89,59,93,58,105,61,94,58,90]],
      "back-right": [[59,95,60,95,60,95,60,95,60,95,59,95], [61,96,66,94,66,93,66,92,65,97,63,94], [63,91,62,91,71,83,76,84,74,83,63,91], [56,87,54,82,58,82,64,81,65,85,65,88]],
    },
    "r07-shio-worker": {
      left: [[54,77], [56,81,47,81,49,83,55,78,49,84,55,78], [25,77,19,93,19,97,7,93,22,93,43,84], [31,53,32,50,53,60,52,60,50,62,35,85]],
      side: [[51,76,51,76,51,76,51,76,52,76,51,76], [52,79,48,79,48,80,51,76,49,81,52,76], [33,63,25,74,25,80,17,76,29,79,45,81], [39,54,39,52,51,52,50,53,49,43,39,69]],
      front: [[35,95,35,95,34,95,35,95,35,94,35,95], [32,95,32,96,34,96,32,96,32,95,32,95], [32,87,27,89,31,89,29,93,31,83,32,95], [35,86,34,96,41,96,29,89,34,85,34,90]],
      "front-left": [[36,94,36,95,36,96,35,95,36,93,35,95], [33,94,36,96,33,93,34,95,34,94,36,95], [24,88,22,87,25,98,23,98,30,87,33,98], [38,86,37,98,34,86,24,91,29,90,22,97]],
      "back-left": [[39,96,39,95,39,96,38,97,37,97,39,97], [36,96,37,96,38,97,34,99,38,97,36,97], [24,87,27,85,25,96,23,103,27,91,34,96], [40,86,41,99,37,95,26,83,39,97,30,94]],
      back: [[61,96,61,95,61,94,61,96,61,96,61,96], [63,90,59,96,58,97,58,97,57,94,58,97], [63,86,70,86,70,95,70,102,66,89,64,92], [60,86,63,92,60,99,63,100,65,82,66,92]],
      "front-right": [[57,94,58,94,57,93,57,92,58,93,59,94], [59,94,63,94,57,95,56,92,53,99,60,93], [69,89,71,88,67,95,64,96,64,93,60,95], [55,85,52,96,61,96,65,84,54,99,68,95]],
      "back-right": [[57,94,57,93,58,93,57,96,56,96,58,96], [58,91,60,93,60,92,59,97,61,94,57,96], [66,85,70,89,70,98,71,104,68,94,61,96], [57,87,57,80,59,84,65,86,65,84,66,98]],
    },
    "r08-kawara-roofer": {
      left: [[61,77], [57,78,65,75,63,77,36,73,63,77,57,78], [9,75,12,75,13,68,13,77,9,84,11,78], [37,63,37,63,37,53,37,52,52,62,65,63]],
      side: [[56,76,56,75,56,76,56,76,56,75,56,75], [54,76,59,74,58,74,40,72,59,71,53,76], [22,72,17,59,16,47,16,58,12,66,23,75], [41,63,41,63,41,54,41,53,50,63,59,63]],
      front: [[31,94,31,94,31,94,31,94,31,94,32,94], [31,86,30,93,32,92,33,84,29,94,30,91], [26,94,24,86,29,80,28,79,26,87,27,94], [36,95,35,93,32,89,35,89,34,90,28,94]],
      "front-left": [[35,94,34,96,34,95,34,96,34,97,34,97], [27,86,29,93,26,88,29,91,30,93,38,101], [24,96,20,88,18,82,12,81,19,89,24,94], [37,92,32,103,34,88,33,90,29,91,29,91]],
      "back-left": [[34,96,34,94,33,93,33,96,34,95,34,96], [33,93,29,87,27,87,28,90,30,88,32,93], [28,98,23,93,21,88,15,73,24,85,28,98], [32,77,40,98,33,93,32,90,29,88,31,95]],
      back: [[62,95,62,95,62,94,62,95,63,96,62,95], [58,93,58,89,60,89,60,91,60,89,63,93], [66,92,72,71,76,71,77,71,68,83,67,93], [57,92,58,95,57,94,58,96,63,92,65,94]],
      "front-right": [[65,93,64,91,65,90,65,89,64,93,64,92], [69,84,67,88,65,92,63,94,68,88,66,92], [68,95,70,82,68,87,71,87,69,88,66,92], [60,78,60,89,60,89,61,89,66,91,65,90]],
      "back-right": [[59,94,59,91,60,93,60,94,61,96,61,97], [63,93,57,94,56,92,56,93,56,97,63,96], [64,97,74,70,77,67,79,69,70,75,65,101], [63,89,53,96,61,94,61,92,62,92,62,94]],
    },
    "r09-haka-digger": {
      left: [[33,77], [11,78,10,82,13,82,12,77,15,77,12,79], [8,81,8,62,6,74,7,72,7,72,7,75], [11,53,11,55,11,57,22,40,31,78,32,78]],
      side: [[53,78,53,79,52,78,52,79,53,79,52,79], [56,75,55,74,57,70,57,76,57,76,56,74], [21,71,13,43,14,55,13,50,15,53,23,72], [60,62,62,58,61,58,57,57,52,79,54,76]],
      right: [[63,77], [85,78,86,82,83,82,84,77,81,77,84,79], [88,81,88,62,90,74,89,72,89,72,89,75], [85,53,85,55,85,57,74,40,65,78,64,78]],
      front: [[63,99,63,96,62,94,63,98,63,99,63,99], [64,99,67,96,66,90,66,96,67,96,67,94], [64,98,64,86,69,88,69,83,66,90,64,98], [62,87,66,76,65,77,67,84,65,93,64,99]],
      "front-left": [[31,98,31,96,32,93,31,98,31,98,31,98], [28,95,28,96,27,88,29,102,27,96,26,93], [29,99,28,90,26,85,27,83,27,90,29,101], [30,89,29,76,29,75,27,84,27,93,29,101]],
      "back-left": [[33,100,35,98,35,96,35,100,35,100,35,100], [28,100,24,98,32,96,26,100,31,96,31,96], [27,101,20,80,17,77,11,77,13,77,27,100], [31,82,27,77,26,74,31,74,36,100,40,100]],
      back: [[66,100,65,99,65,97,65,100,65,101,65,100], [64,96,64,98,65,97,66,95,68,94,64,97], [67,102,68,77,70,75,69,74,73,77,67,102], [70,85,72,75,75,78,72,83,69,93,67,99]],
      "front-right": [[63,98,64,95,64,93,64,98,64,99,64,99], [67,101,67,96,68,87,66,98,67,96,67,93], [64,97,67,84,71,85,70,81,69,86,65,98], [66,87,67,73,67,73,66,84,69,93,66,96]],
      "back-right": [[59,98,61,96,60,95,61,98,61,99,61,98], [58,100,68,93,62,94,64,98,59,100,62,96], [65,100,71,76,75,80,80,75,78,76,66,97], [66,78,66,78,68,73,67,75,63,99,63,99]],
    },
    "r10-hikeshi-watchman": {
      left: [[59,77,59,77,59,77,59,77,60,77,59,77], [61,75,50,76,44,74,45,75,50,76,50,76], [14,68,10,55,11,71,13,73,10,76,16,73], [63,76,63,76,44,63,42,59,55,62,63,72]],
      side: [[55,75,55,75,55,75,55,75,56,75,55,76], [57,74,49,74,45,73,45,74,49,74,49,74], [26,67,17,39,14,51,16,53,13,56,26,71], [58,74,58,72,45,64,44,56,53,57,58,71]],
      front: [[27,96,27,96,27,94,27,96,27,96,27,97], [27,94,27,94,26,89,29,95,25,95,24,94], [28,94,24,78,17,76,17,76,24,80,26,92], [26,87,30,82,30,78,27,86,27,81,27,94]],
      "front-left": [[28,93,29,93,28,92,29,94,28,95,28,95], [25,92,25,93,24,90,29,93,26,94,26,94], [25,95,23,77,15,76,14,76,14,80,24,93], [25,87,29,81,27,78,25,86,24,80,26,93]],
      "back-left": [[30,96,30,96,29,95,31,96,31,96,31,96], [29,94,27,92,29,93,29,95,27,95,23,92], [27,95,21,73,15,72,14,69,15,77,25,94], [32,89,27,93,30,98,27,84,29,83,27,95]],
      back: [[67,94,67,94,68,94,67,95,67,96,67,96], [68,93,68,95,69,92,68,94,70,95,70,94], [67,93,74,66,74,69,77,69,74,74,69,92], [68,88,64,97,65,97,73,81,66,98,69,94]],
      "front-right": [[66,95,65,95,66,93,65,93,65,94,64,95], [65,93,64,92,64,90,64,94,70,95,73,94], [67,92,71,89,71,87,76,78,59,94,65,93], [69,89,68,93,65,79,67,98,70,87,67,94]],
      "back-right": [[64,96,65,96,65,94,65,96,64,96,64,97], [64,96,63,93,63,93,64,95,69,95,68,91], [66,94,71,70,77,70,79,67,78,76,69,93], [64,90,65,95,66,96,70,87,70,79,65,95]],
    },
    "r11-nohara-ronin": {
      left: [[62,77,62,77,62,77,62,77,62,77,63,76], [71,72,70,74,65,73,69,74,65,73,69,74], [72,91,49,72,40,90,59,55,53,71,72,76], [51,89,50,91,50,91,10,87,11,90,70,80]],
      side: [[55,75,55,75,55,75,55,75,55,75,56,74], [61,71,59,73,57,72,59,72,57,72,59,73], [68,69,49,44,42,77,55,37,51,53,59,75], [50,74,49,76,49,77,17,65,21,75,61,70]],
      front: [[28,92,31,89,29,91,31,88,31,91,30,93], [27,96,29,86,32,86,31,84,31,93,30,94], [32,104,24,85,38,89,27,102,27,102,23,93], [28,82,32,90,32,87,22,93,24,93,27,94]],
      "front-left": [[30,92,29,92,29,90,30,92,31,93,29,93], [25,93,24,83,28,89,21,85,29,94,27,95], [19,74,17,87,32,90,26,101,26,102,21,95], [25,86,30,89,31,88,22,90,24,92,27,93]],
      "back-left": [[33,98,33,96,33,92,33,96,32,96,33,98], [28,94,25,86,28,90,28,89,25,87,31,91], [22,88,20,77,25,83,19,91,29,86,31,94], [29,90,28,91,28,99,20,73,24,89,28,99]],
      back: [[64,94,65,93,65,92,65,93,64,95,64,93], [65,94,68,83,62,93,66,84,68,95,66,92], [78,73,68,95,73,87,80,59,72,73,68,95], [68,90,69,96,72,93,73,95,73,95,66,96]],
      "front-right": [[66,92,66,91,66,92,66,91,65,92,64,92], [66,91,71,90,67,91,71,89,69,94,66,93], [72,92,75,79,70,86,74,68,75,87,72,93], [72,81,64,104,63,104,71,78,69,86,68,92]],
      "back-right": [[62,94,62,92,60,92,62,94,62,95,62,94], [68,93,69,84,66,94,67,88,67,91,65,93], [77,73,64,100,61,83,83,60,79,70,71,94], [61,87,66,101,71,94,70,97,71,96,65,96]],
    },
    "r12-miya-porter": {
      left: [[62,74,62,75,62,74,62,75,62,74,62,74], [62,75,58,72,67,75,63,75,58,72,64,75], [12,76,14,72,10,72,11,73,12,74,22,63], [58,67,58,67,58,67,51,51,50,62,54,65]],
      side: [[55,73,55,74,56,73,55,74,55,73,56,73], [55,74,53,72,57,74,56,74,53,71,57,74], [22,59,20,45,14,37,17,44,24,59,34,63], [53,67,53,67,53,67,50,53,49,62,51,65]],
      front: [[29,88,29,86,29,87,28,86,30,89,28,89], [31,86,30,88,33,88,28,87,29,88,30,89], [21,89,23,71,25,69,25,73,21,77,28,86], [30,79,30,81,31,80,34,83,33,86,32,90]],
      "front-left": [[29,88,28,88,29,88,29,89,29,89,30,89], [25,86,30,88,29,89,26,88,31,86,28,88], [17,90,18,72,17,69,18,73,14,78,23,86], [28,81,27,83,24,77,31,85,29,89,27,90]],
      "back-left": [[33,91,33,90,33,90,33,91,32,92,33,91], [32,90,33,89,34,89,34,91,35,92,33,90], [20,87,17,82,15,65,17,71,21,80,27,83], [30,76,31,89,37,83,38,83,39,89,33,82]],
      back: [[65,90,65,90,65,89,64,90,66,90,65,89], [63,75,63,76,65,75,65,75,65,75,64,82], [76,82,76,62,76,61,74,71,67,82,67,82], [66,75,64,78,64,74,64,78,64,80,64,78]],
      "front-right": [[67,90,66,88,66,86,66,90,65,90,66,90], [59,79,66,87,65,88,64,88,69,89,65,90], [73,88,77,76,79,73,83,73,74,81,70,90], [68,78,66,84,68,86,59,87,62,91,65,91]],
      "back-right": [[62,90,61,88,62,90,61,87,62,90,62,90], [66,87,68,80,63,87,67,82,62,79,68,81], [71,84,69,67,77,58,76,69,70,79,67,82], [61,75,61,80,58,77,62,80,62,83,61,89]],
    },
    "r13-yakushi-apprentice": {
      left: [[59,77,58,77,58,77,58,77,58,77,59,77], [46,64,44,66,53,65,50,65,50,65,50,65], [12,66,11,69,9,72,10,70,11,47,12,60], [50,57,50,58,50,58,57,59,61,61,59,64]],
      side: [[54,75,53,75,53,75,53,75,53,75,53,75], [46,64,46,65,51,65,49,65,49,65,49,63], [23,47,19,43,22,57,17,39,22,28,19,33], [49,58,49,59,49,59,53,60,55,62,54,58]],
      front: [[33,94,32,94,33,92,33,92,33,94,32,95], [34,90,32,88,31,86,29,90,32,88,31,89], [31,93,30,86,31,80,30,75,28,82,33,93], [29,84,30,77,38,98,38,96,30,86,31,94]],
      "front-left": [[34,92,33,93,33,91,32,91,33,93,33,94], [29,90,27,90,28,87,28,93,31,93,31,94], [30,93,26,88,26,83,22,78,28,82,34,94], [27,84,27,81,27,77,25,72,25,87,32,95]],
      "back-left": [[35,95,36,96,34,92,34,91,35,95,35,95], [30,93,30,89,28,91,29,93,29,89,29,93], [34,98,28,92,18,77,12,71,22,78,35,94], [30,89,26,71,24,69,33,65,31,88,34,98]],
      back: [[62,94,63,93,63,92,63,92,63,94,62,95], [63,91,66,89,66,86,65,89,66,90,64,87], [63,96,68,85,71,75,72,68,70,78,63,95], [62,93,71,89,73,84,70,76,68,87,62,95]],
      "front-right": [[61,94,63,93,62,92,63,92,62,93,62,95], [57,94,62,91,66,89,66,85,68,89,67,90], [65,95,62,90,70,86,72,81,63,93,62,95], [65,86,67,82,65,77,60,94,67,93,64,94]],
      "back-right": [[60,96,60,94,60,92,61,94,61,96,61,95], [66,89,69,88,68,82,68,85,67,85,66,92], [63,98,67,82,72,72,76,68,68,72,58,96], [65,77,66,70,63,67,62,96,63,79,62,96]],
    },
    "r14-kaido-bandit": {
      left: [[66,81,66,81,66,81,65,81,66,81,65,81], [74,78,74,78,53,72,72,82,66,80,74,78], [81,88,47,85,87,92,51,87,63,88,69,97], [49,61,49,60,48,61,38,68,43,75,49,86]],
      side: [[57,79,57,80,56,79,57,79,57,79,57,79], [65,66,64,66,51,61,63,69,58,67,65,66], [72,70,47,64,79,71,50,63,62,58,67,73], [49,38,48,34,48,38,40,35,43,39,49,56]],
      front: [[29,91,29,93,28,91,28,91,29,91,29,90], [31,80,27,82,30,85,29,87,25,83,25,81], [19,93,33,85,27,76,31,77,14,76,20,95], [22,83,24,78,29,95,36,81,29,98,36,96]],
      "front-left": [[28,93,29,92,28,91,28,91,29,95,29,94], [22,83,26,86,28,86,23,88,28,89,25,85], [19,94,27,86,16,76,22,76,14,76,17,96], [23,85,25,81,36,91,32,83,34,94,32,97]],
      "back-left": [[33,98,34,97,33,98,33,98,33,97,34,98], [26,84,31,95,26,88,27,93,26,88,28,86], [21,97,29,85,20,73,20,91,18,77,20,98], [28,86,27,77,28,73,33,91,34,104,42,96]],
      back: [[64,98,63,97,64,96,64,96,63,97,63,98], [61,92,58,94,65,87,66,87,59,93,67,89], [73,96,58,85,73,74,69,96,82,78,78,98], [72,83,58,97,65,68,63,100,63,73,65,97]],
      "front-right": [[66,90,68,95,68,91,69,93,68,95,67,92], [72,84,69,82,69,80,68,83,70,82,67,89], [76,91,68,85,73,91,75,82,81,72,71,94], [71,83,69,87,70,76,66,82,66,85,61,97]],
      "back-right": [[60,98,61,95,60,99,61,92,60,98,60,98], [70,79,67,82,62,93,66,86,67,84,68,89], [73,97,62,86,75,69,71,96,80,79,74,97], [70,85,69,70,63,98,55,93,60,93,66,105]],
    },
    "r15-oku-servant": {
      left: [[57,81,57,80,57,80,59,80,57,80,57,80], [69,78,74,78,76,78,76,78,73,78,75,78], [14,80,10,51,13,69,15,72,11,62,24,75], [42,71,41,71,56,52,56,50,33,58,57,79]],
      side: [[54,79,54,78,54,78,55,78,53,78,54,78], [62,76,65,76,66,77,66,76,64,76,64,76], [24,76,18,39,16,48,18,52,15,42,32,73], [44,70,44,70,54,53,53,52,38,59,54,77]],
      front: [[33,93,33,97,33,96,34,95,32,94,33,93], [32,97,33,96,31,96,28,94,33,95,32,98], [27,98,28,90,27,89,23,87,29,88,29,95], [30,81,32,90,34,92,33,91,29,92,31,93]],
      "front-left": [[34,95,34,94,33,94,34,89,34,96,34,96], [28,94,29,96,33,96,28,94,32,95,34,97], [26,96,27,95,24,85,18,84,25,91,29,94], [29,78,27,97,33,90,33,90,31,97,31,98]],
      "back-left": [[35,93,36,92,36,98,35,94,35,94,35,94], [29,94,32,90,33,92,31,90,36,88,33,93], [21,94,26,85,18,72,14,68,26,86,29,94], [32,87,34,99,39,85,39,92,34,93,32,93]],
      back: [[62,93,62,91,62,90,62,94,61,94,61,93], [64,91,65,89,63,90,64,97,66,96,62,93], [71,97,72,92,75,93,75,92,73,94,67,92], [64,83,63,97,62,86,64,88,65,91,63,93]],
      "front-right": [[62,90,62,88,61,89,62,90,62,91,62,93], [68,93,67,90,63,93,60,87,63,91,61,92], [70,96,71,82,74,82,77,79,71,86,64,92], [65,73,67,95,61,87,62,86,66,94,64,94]],
      "back-right": [[60,93,60,91,59,96,61,94,60,97,60,93], [62,93,64,91,63,90,64,92,63,89,64,98], [62,78,62,75,70,69,64,72,64,75,67,75], [63,84,62,93,58,89,59,89,62,96,61,93]],
    },
    "r16-kusari-prisoner": {
      left: [[53,76,54,75,53,75,53,75,53,76,54,75], [72,69,44,71,67,72,47,73,66,72,67,72], [80,56,19,73,69,66,8,94,16,96,13,93], [44,40,44,40,44,40,40,40,39,28,39,25]],
      side: [[50,75,50,73,51,73,50,73,50,75,50,73], [60,67,45,68,58,67,47,73,56,71,57,71], [67,43,30,65,62,51,17,77,25,84,23,79], [46,35,46,36,45,36,42,26,43,33,42,19]],
      front: [[33,94,33,95,34,95,33,97,34,98,35,99], [29,93,28,93,29,93,29,94,30,96,29,95], [24,81,26,67,23,49,26,80,31,88,26,100], [27,86,35,87,36,87,27,69,29,60,24,52]],
      "front-left": [[32,91,34,95,34,96,34,97,35,99,34,100], [28,88,29,91,27,93,29,94,31,98,32,99], [17,84,23,51,19,51,19,90,20,102,15,99], [25,86,36,89,36,88,29,68,29,68,39,87]],
      "back-left": [[35,94,36,95,35,98,35,100,35,102,35,102], [29,94,31,93,29,97,31,100,34,101,36,102], [20,96,26,62,22,53,15,94,18,102,18,102], [30,87,40,86,36,87,34,87,36,86,32,85]],
      back: [[62,94,62,95,62,97,62,97,62,99,62,100], [67,89,68,91,67,92,66,93,67,96,65,95], [75,85,68,65,68,48,67,95,63,93,73,97], [71,91,57,90,68,68,57,90,56,90,72,54]],
      "front-right": [[63,93,62,94,63,96,62,98,62,100,62,102], [63,89,69,91,69,87,67,86,66,87,65,89], [73,86,62,58,55,58,68,84,71,83,78,95], [66,89,55,89,66,71,70,68,74,63,53,83]],
      "back-right": [[58,97,58,98,58,101,56,102,57,103,57,105], [62,96,62,94,66,95,65,97,65,99,65,101], [74,96,69,60,66,54,76,94,73,103,75,100], [66,87,64,72,62,70,62,63,68,58,68,53]],
    },
    "r17-umaya-groom": {
      left: [[59,72,58,76,60,73,60,73,59,74,59,75], [21,77,13,78,19,79,18,79,21,79,21,78], [23,69,17,78,9,68,10,73,10,67,86,45], [55,72,55,72,55,72,60,74,59,71,61,74]],
      side: [[55,70,54,74,55,71,55,72,55,72,54,73], [32,72,25,76,30,75,27,77,30,73,30,78], [29,59,23,62,15,54,19,68,18,56,74,45], [55,71,53,71,53,71,58,74,54,70,59,66]],
      front: [[35,97,34,96,34,96,36,82,34,97,35,96], [31,93,29,91,29,93,29,90,29,90,30,97], [17,72,31,84,22,75,20,71,18,80,31,80], [36,84,39,88,41,90,44,93,30,95,29,96]],
      "front-left": [[36,94,36,93,35,94,40,92,35,93,36,94], [27,88,27,88,32,92,27,91,32,93,34,91], [21,92,16,82,15,75,16,84,15,79,37,73], [36,82,46,87,36,83,33,96,33,89,32,94]],
      "back-left": [[39,97,38,98,38,96,44,91,39,98,39,98], [27,92,29,92,30,94,25,93,32,93,32,98], [18,90,14,74,16,75,14,68,14,72,34,75], [34,83,40,84,46,85,41,85,40,90,36,91]],
      back: [[60,97,60,96,60,96,57,96,61,97,59,97], [62,87,63,90,62,90,64,91,63,91,63,93], [74,91,73,77,75,76,77,72,77,77,64,76], [55,87,58,85,58,83,58,84,58,83,60,91]],
      "front-right": [[58,91,58,92,56,92,58,94,58,94,57,94], [63,88,64,91,60,88,60,88,56,89,59,89], [76,89,72,77,78,77,79,69,76,76,66,90], [60,86,53,88,50,84,49,86,57,87,59,91]],
      "back-right": [[55,97,54,96,53,98,52,82,55,98,54,96], [62,97,67,95,65,97,62,98,61,98,60,97], [70,84,81,75,79,72,82,73,81,79,63,73], [58,86,53,87,55,87,54,88,57,88,61,97]],
    },
    "r18-washi-maker": {
      left: [[51,81,52,81,52,81,51,80,52,80,52,80], [42,86,42,88,59,83,61,83,61,83,59,83], [13,61,11,70,11,79,9,71,9,64,13,66], [16,50,15,49,14,52,12,43,20,52,20,56]],
      side: [[51,79,51,79,52,79,50,78,51,78,51,78], [44,81,43,82,55,77,57,78,57,78,55,77], [21,50,14,49,14,60,12,51,18,54,18,50], [27,52,26,49,25,52,25,46,31,53,30,57]],
      front: [[33,99,33,99,34,96,33,95,33,98,33,99], [29,100,30,100,32,100,35,95,35,94,34,100], [30,93,27,86,27,86,26,83,28,90,34,89], [31,89,31,76,26,78,30,81,35,88,36,90]],
      "front-left": [[33,96,33,95,32,97,31,96,31,93,31,94], [27,95,29,98,32,99,28,95,29,95,33,95], [23,97,21,90,18,87,22,88,21,88,27,91], [27,89,28,81,25,79,24,83,32,90,36,90]],
      "back-left": [[35,99,35,99,36,98,34,98,34,100,36,98], [29,98,31,98,31,98,30,98,28,100,33,100], [26,86,24,80,23,74,23,74,26,80,29,85], [29,80,38,85,29,81,37,88,38,89,37,90]],
      back: [[62,98,63,98,62,97,62,96,63,98,63,98], [67,97,65,95,56,104,57,101,67,97,64,99], [67,100,68,85,69,83,66,83,67,84,64,88], [63,87,66,80,57,105,62,84,60,84,63,87]],
      "front-right": [[61,97,61,98,61,96,61,95,61,97,62,98], [66,92,63,96,65,93,66,95,63,94,64,99], [69,98,72,93,74,86,70,81,74,88,67,89], [65,88,65,75,69,76,68,79,60,105,64,87]],
      "back-right": [[60,99,60,97,61,99,60,100,58,99,59,99], [64,99,65,96,61,99,65,98,65,95,61,98], [68,90,68,84,70,80,71,77,69,81,66,85], [65,92,59,82,63,78,57,86,58,89,56,90]],
    },
    "r19-kago-bearer": {
      left: [[62,73], [67,68,70,71,69,72,68,72,68,72,68,72], [21,71,26,69,21,69,26,71,24,74,23,71], [39,34,37,39,37,42,55,64,51,64,48,60]],
      side: [[57,72,56,72,57,71,57,72,57,72,56,72], [60,68,63,70,62,71,62,71,61,71,61,71], [23,50,28,47,23,47,28,50,26,54,25,51], [43,37,41,42,41,45,53,64,50,64,49,60]],
      front: [[28,90,30,89,31,87,31,90,30,90,29,90], [29,93,31,86,32,90,31,88,33,85,30,91], [28,85,31,73,26,71,25,72,28,80,26,84], [30,86,30,87,30,77,28,81,26,86,27,91]],
      "front-left": [[29,89,30,88,29,88,30,88,31,86,29,89], [27,87,24,86,32,88,30,91,30,84,31,90], [22,84,18,75,15,73,17,76,20,83,23,88], [27,86,27,83,29,77,24,84,25,87,25,90]],
      "back-left": [[32,93,32,91,31,90,31,92,30,91,31,91], [25,92,29,89,32,92,29,93,26,93,30,93], [23,80,21,69,15,64,15,69,22,78,24,82], [34,72,32,97,24,76,23,85,23,87,23,94]],
      back: [[64,90,65,91,64,91,65,91,65,90,64,91], [65,86,66,78,66,92,67,90,65,82,65,88], [64,77,62,70,64,69,69,68,66,77,67,80], [64,72,65,98,67,98,72,80,72,87,69,93]],
      "front-right": [[64,88,64,86,64,84,64,87,65,88,64,88], [66,87,68,83,64,90,68,88,63,88,65,90], [71,82,70,72,76,71,76,74,71,81,74,87], [67,75,66,94,67,75,69,81,70,86,68,88]],
      "back-right": [[62,91,61,90,62,89,62,87,62,88,62,92], [64,81,65,77,66,89,66,89,65,85,66,83], [68,79,66,71,69,70,77,67,75,73,68,82], [64,83,62,77,62,73,71,81,68,93,67,95]],
    },
    "r20-komuso-wanderer": {
      left: [[58,80,58,80,60,80,58,81,59,81,58,81], [64,78,69,78,65,79,68,81,64,78,64,79], [46,89,29,75,27,77,26,78,27,77,27,77], [27,45,33,30,37,42,37,43,35,46,47,50]],
      side: [[54,78,54,78,56,78,54,79,55,79,54,79], [58,76,62,76,59,77,61,79,59,76,58,77], [46,75,31,56,29,59,28,59,29,57,29,59], [34,47,38,34,40,39,40,39,39,48,47,52]],
      front: [[33,95,34,94,29,92,30,94,29,94,29,93], [31,93,33,92,33,94,33,95,32,96,32,95], [31,78,32,77,30,78,29,78,28,79,30,84], [31,83,34,97,33,98,33,97,34,85,34,88]],
      "front-left": [[34,95,34,95,30,90,30,93,28,92,28,93], [30,91,28,93,28,94,30,94,32,94,29,93], [21,77,16,75,13,78,13,80,15,77,17,81], [29,74,31,100,30,101,30,99,29,97,40,86]],
      "back-left": [[36,96,36,96,33,95,30,96,29,97,30,99], [41,96,38,97,35,96,37,98,37,96,32,98], [32,97,15,69,14,71,16,74,16,74,15,75], [31,69,32,97,29,103,31,100,29,97,39,85]],
      back: [[63,96,63,95,64,95,65,94,65,95,64,96], [63,95,61,97,62,98,62,97,62,98,64,98], [57,79,57,78,59,78,68,72,58,77,57,78], [57,78,57,78,57,79,56,80,56,83,56,86]],
      "front-right": [[62,92,60,92,64,90,64,91,66,94,63,93], [61,91,65,94,62,95,61,95,62,95,62,95], [71,81,76,77,75,80,79,83,75,81,72,83], [61,76,63,97,64,100,64,99,66,96,57,86]],
      "back-right": [[60,95,60,95,62,96,64,96,67,96,68,96], [60,96,60,95,61,95,60,97,62,97,64,97], [73,70,72,69,73,69,74,70,73,71,57,81], [64,69,54,77,51,80,52,82,66,76,64,83]],
    },
  };

  // Paumes des géants au repos, en marche, en attaque puis à l'impact.
  // Une paire x,y par image, ou une seule si le gant reste au même endroit.
  // La pointe accompagne le mouvement du personnage, indépendamment du
  // second bras (parade, balancier de marche ou bras dissimulé).
  const GIANT_HANDS = {
    "new-modern-metro-colossus": {
      side: [[47,101], [79,79,71,91,60,92,71,92,67,91,71,91], [29,107,31,104,26,42,30,111,27,111,34,98], [46,71,53,76,45,75,27,76,39,80,40,78]],
      left: [[47,103], [84,84,74,95,60,93,76,95,72,93,75,95], [28,110,29,106,19,43,29,115,22,113,36,99], [46,79,51,82,41,81,20,74,38,86,39,78]],
      front: [[66,106,66,103,66,101,66,106,66,107,66,106], [72,99,66,111,70,105,68,101,72,105,68,104], [61,116,66,102,49,49,57,116,66,117,65,101], [69,91,74,95,64,104,73,98,69,105,62,107]],
      "front-left": [[52,110,53,106,56,104,52,110,52,111,52,110], [75,97,60,106,62,100,63,98,62,106,58,106], [43,117,40,109,32,55,36,119,34,120,42,114], [44,89,45,89,44,106,39,97,45,109,45,111]],
      "back-left": [[27,107,26,103,26,99,27,107,27,109,27,107], [20,106,23,105,26,104,21,104,25,109,25,104], [21,115,23,102,28,58,22,118,20,116,22,108], [22,78,26,75,22,96,22,84,22,107,26,109]],
      back: [[68,100,68,97,71,100,69,99,68,100,68,100], [25,99,24,100,26,100,24,102,27,94,25,99], [74,114,72,94,49,51,73,116,72,113,72,98], [68,99,74,84,68,99,73,91,71,100,71,100]],
    },
    "giant-01-kurogane-warder": {
      side: [[60,75], [61,74,60,74,62,74,56,74,55,74,55,74], [81,45,13,61,16,40,16,105,20,24,69,90], [49,81,19,58,43,66,73,53,55,67,62,70]],
      left: [[71,76], [70,76,69,76,72,76,56,76,55,76,55,76], [83,78,10,90,13,74,13,118,13,58,70,108], [49,100,21,82,42,98,81,72,53,73,67,95]],
      front: [[70,100,70,98,70,96,70,100,70,101,70,100], [72,98,73,95,70,91,72,100,72,96,69,89], [68,98,63,82,69,91,63,118,70,99,68,96], [68,95,68,96,59,114,66,106,69,99,69,99]],
      "front-left": [[63,101,63,97,64,96,63,101,63,101,63,101], [59,99,60,97,60,92,58,101,56,99,60,93], [62,97,57,89,26,81,49,120,32,72,64,102], [60,95,43,90,53,109,64,99,61,103,63,103]],
      "back-left": [[29,100], [24,96,26,90,30,85,22,97,26,96,27,89], [23,95,24,78,31,66,20,117,24,93,24,94], [28,98,27,92,26,110,28,103,26,98,27,98]],
      back: [[70,99], [69,99,69,96,68,94,69,100,71,98,68,93], [72,100,75,79,67,68,75,112,74,77,70,101], [70,96,68,106,68,115,70,111,69,102,68,101]],
    },
    "giant-03-take-mori": {
      side: [[53,73,53,73,53,72,53,72,53,72,53,72], [52,73], [69,61,75,52,13,39,23,101,47,105,34,108], [56,81,56,81,56,81,76,46,71,64,49,94]],
      left: [[59,74], [55,80], [69,84,80,83,11,73,23,111,43,115,32,119], [55,96,55,96,55,96,76,69,78,79,47,104]],
      front: [[63,98,63,96,65,94,67,100,63,100,63,98], [57,94,65,92,64,93,67,93,64,84,66,82], [76,99,72,77,66,94,66,101,69,107,60,119], [50,94,52,97,49,106,76,93,70,100,61,116]],
      "front-left": [[55,98,54,94,53,93,55,98,55,100,55,98], [53,96,55,94,55,92,55,94,55,96,55,94], [72,92,76,80,62,95,66,99,56,111,50,115], [61,94,55,99,52,102,69,87,65,95,41,115]],
      "back-left": [[35,99,34,97,31,84,31,84,31,93,32,98], [26,94,27,89,32,94,30,92,27,95,30,90], [19,94,20,76,20,80,26,116,29,64,29,116], [32,99,32,99,32,99,24,90,30,106,30,112]],
      back: [[64,99,65,101,65,98,65,98,65,100,64,99], [67,98,66,98,64,94,62,98,67,98,64,96], [74,102,78,83,66,88,70,113,65,72,67,114], [67,98,67,98,67,98,73,91,64,114,65,115]],
    },
    "giant-04-enjin-bozu": {
      side: [[56,79], [62,66,69,68,67,68,67,68,67,68,67,68], [59,63,19,55,23,29,29,108,29,108,29,108], [53,64,62,66,62,66,21,36,23,30,40,105]],
      left: [[62,82], [74,72,79,78,79,78,79,78,79,78,79,78], [67,86,12,84,16,54,27,119,25,119,25,119], [59,73,62,78,62,78,17,63,17,54,41,113]],
      front: [[69,98], [69,94,64,83,69,96,69,94,69,95,69,96], [69,90,31,81,69,91,60,117,60,117,60,117], [69,90,73,94,73,94,76,78,69,103,61,116]],
      "front-left": [[59,99], [65,95,65,97,60,95,65,95,65,95,65,95], [69,93,23,83,63,95,40,119,36,115,36,118], [62,86,65,88,65,88,20,76,27,83,43,117]],
      "back-left": [[31,99,31,99,30,93,30,79,31,79,31,99], [26,98,25,91,25,92,25,99,27,90,28,99], [23,82,23,82,25,71,20,117,23,117,24,116], [30,94,23,94,23,94,20,77,31,74,30,114]],
      back: [[67,98,67,94,67,94,66,80,66,80,67,98], [66,92,64,91,66,92,66,93,66,92,66,92], [69,91,66,92,66,90,60,117,60,117,60,117], [69,90,73,94,73,92,71,74,67,103,64,116]],
    },
    "giant-05-numa-no-oyakata": {
      side: [[53,81], [46,82,60,74,45,79,54,78,54,82,52,81], [19,46,24,55,26,74,47,83,41,23,42,110], [74,69,55,63,68,34,41,76,44,79,27,64]],
      left: [[56,83], [45,89,67,79,44,84,59,80,60,88,56,85], [18,79,24,86,20,95,46,100,37,42,39,117], [81,87,56,86,76,51,37,91,36,96,23,89]],
      front: [[68,99], [70,94,71,97,69,94,67,95,65,95,70,95], [67,81,73,97,62,95,71,100,69,69,63,116], [71,93,72,89,73,83,59,96,57,99,51,102]],
      "front-left": [[58,102,58,99,58,98,58,102,58,102,58,102], [54,102,69,93,49,103,50,94,44,95,53,102], [49,88,54,95,46,98,57,102,54,71,48,115], [67,92,55,97,65,83,49,100,47,102,39,104]],
      "back-left": [[30,102], [28,96,35,96,28,98,32,94,31,101,29,100], [23,83,26,86,25,96,35,107,24,74,30,116], [32,96,28,90,25,79,29,101,32,104,33,106]],
      back: [[68,101,68,101,68,101,68,100,68,101,68,101], [68,98,71,98,66,99,68,98,68,95,68,98], [69,79,66,81,69,96,73,106,65,70,71,116], [73,98,74,91,73,84,68,99,65,102,68,104]],
    },
    "giant-06-kinoko-haha": {
      side: [[45,80], [50,79,42,80,42,78,42,79,45,80,44,80], [60,84,53,82,61,79,64,78,20,110,24,111], [79,64,76,64,77,68,33,72,36,65,51,80]],
      left: [[44,82], [49,96,39,90,39,95,46,95,46,94,46,96], [61,99,53,99,63,96,66,93,17,118,22,118], [83,83,76,85,79,87,35,75,35,70,40,89]],
      front: [[59,99,59,95,59,92,59,99,59,99,59,99], [59,99,59,94,59,93,59,99,59,98,59,93], [58,101,67,94,66,91,72,77,61,111,58,101], [60,93,77,84,76,75,76,95,60,102,57,101]],
      "front-left": [[50,105,47,98,47,98,50,105,50,105,50,105], [49,102,50,101,50,98,47,102,47,102,48,102], [50,106,55,95,62,92,66,94,25,114,37,107], [55,101,75,86,75,80,50,101,47,103,46,106]],
      "back-left": [[30,100,32,100,25,98,25,101,24,101,25,102], [26,96,27,94,25,94,24,96,24,96,27,94], [21,90,18,82,18,78,17,70,24,94,25,93], [31,93,20,82,18,70,25,94,21,100,22,98]],
      back: [[70,102], [70,99,70,99,71,99,70,99,70,99,70,99], [72,102,77,81,74,70,79,69,73,88,69,104], [69,106,78,75,78,71,73,94,70,105,70,103]],
    },
    "giant-09-ganseki-otoko": {
      side: [[65,87,65,84,65,84,65,80,65,85,65,86], [60,75,55,77,69,75,69,79,46,75,62,78], [17,30,13,53,25,75,66,22,58,24,57,79], [34,52,34,52,34,52,68,75,61,64,50,74]],
      left: [[78,89,78,88,78,88,78,81,78,89,78,89], [66,85,61,88,79,81,79,86,46,86,71,88], [16,57,13,84,23,93,71,63,57,62,55,101], [28,60,28,60,28,60,78,93,69,82,51,88]],
      front: [[70,104,70,101,70,98,70,98,70,104,70,103], [69,94,66,98,66,97,66,98,68,98,70,96], [71,103,73,102,70,102,65,67,65,95,65,95], [39,80,39,80,39,80,73,101,63,91,56,96]],
      "front-left": [[64,104,67,99,62,100,64,94,64,104,64,104], [65,97,50,98,64,95,49,100,49,98,61,99], [65,101,76,95,58,98,61,69,50,79,50,96], [33,84,33,84,33,84,67,102,57,96,48,99]],
      "back-left": [[26,105,26,99,26,93,26,88,26,104,26,105], [26,98,28,99,26,98,26,98,27,99,26,98], [33,107,18,78,28,106,26,70,26,73,42,96], [35,81,35,81,35,81,31,95,35,91,39,101]],
      back: [[71,103,71,101,71,95,71,92,71,103,71,104], [68,93,67,92,67,92,68,93,68,93,68,93], [69,72,74,77,69,96,71,71,69,103,69,105], [62,83,62,84,64,84,71,100,66,91,64,100]],
    },
    "giant-10-yomi-no-kanrei": {
      side: [[57,73,57,73,49,62,57,73,50,63,57,73], [64,65,64,65,66,65,64,65,64,65,66,65], [16,43,17,43,19,33,18,40,38,98,38,109], [39,53,39,53,73,44,56,65,49,67,63,74]],
      left: [[66,74,67,74,51,64,62,73,51,64,65,74], [47,70,46,71,57,76,50,71,45,70,50,72], [10,72,12,72,10,58,14,68,36,111,38,117], [34,48,34,48,78,72,55,66,48,70,75,79]],
      front: [[71,86,72,84,72,80,72,76,71,84,71,86], [76,86,64,83,63,77,61,85,61,87,74,88], [73,90,72,90,73,90,74,89,77,88,61,115], [37,73,37,73,77,65,77,86,76,90,67,98]],
      "front-left": [[59,90,57,90,48,86,58,89,48,86,58,90], [46,91,42,91,49,94,45,92,48,92,42,92], [30,73,16,72,13,65,17,74,39,107,46,114], [37,70,37,70,75,70,58,85,56,87,54,92]],
      "back-left": [[24,86,24,83,24,87,26,85,24,88,24,87], [22,88,22,86,24,86,22,85,20,86,22,89], [18,68,18,73,16,67,18,72,37,107,32,116], [33,77,33,77,20,71,28,82,26,84,23,92]],
      back: [[73,94,74,92,75,94,73,94,73,92,73,94], [69,90,68,90,69,90,68,89,69,90,71,90], [75,96,77,86,77,70,77,70,73,102,68,115], [65,79,65,79,77,68,75,90,74,93,70,101]],
    },
  };

  function giantHandRig(rig, hands, view, animation, index) {
    const right = view.endsWith("right");
    const poses = hands[right ? view.replace("right", "left") : view];
    const hand = poses?.[["idle", "move", "attack", "hurt"].indexOf(animation)];
    if (!hand) return rig;
    const i = hand.length === 2 ? 0 : index * 2;
    const x = right ? 96 - hand[i] : hand[i];
    return {
      ...rig,
      primaryHand: [x / 96, hand[i + 1] / 128],
      facing: view.endsWith("left") || view === "side" ? -1 : 1,
      layer: view.startsWith("back") ? "behind-body" : "front-body",
      reach: view === "front" || view === "back" ? 0.66 : view.includes("-") ? 0.84 : 1,
    };
  }

  // Coordonnées dans la cellule entière, sur une grille 96 × 128 comme
  // les planches FPS. Le recadrage des géants intervient après la pose.
  // Nuno porte deux bracelets indépendants. Une seule paire de coordonnées
  // indique que l'autre bras est caché derrière le corps ou le bras proche.
  const NUNO_WRISTS = {
    side: {
      idle: [[59,79,34,78], [59,78,34,78], [59,82,35,79], [57,86,34,78], [59,78,34,78], [57,84,36,78]],
      move: [[63,83,29,81], [33,82], [32,83], [31,82], [34,84], [30,85]],
      attack: [[80,75,25,76], [78,77,26,78], [25,77], [37,85,32,28], [54,81,27,31], [40,102,29,92]],
      hurt: [[37,51], [40,56], [40,57], [53,56,35,57], [67,81,31,61], [76,98,40,52]],
    },
    left: {
      idle: [[70,80,22,82], [70,80,22,82], [70,83,22,82], [68,87,22,82], [70,80,22,82], [67,86,23,83]],
      move: [[71,90,20,94], [26,93], [26,94], [24,94], [25,93], [19,102]],
      attack: [[82,94,20,98], [83,95,20,97], [24,95], [33,96,18,40], [55,91,16,45], [45,108,27,108]],
      hurt: [[34,51], [38,56], [37,57], [50,57,29,59], [71,98,26,85], [77,112,37,88]],
    },
    front: {
      idle: [[67,96,27,96], [68,94,27,94], [68,93,27,93], [67,96,27,96], [67,98,27,98], [67,96,27,96]],
      move: [[71,94,26,94], [68,94,26,89], [70,92,27,87], [70,94,29,96], [65,94,28,95], [67,92,24,90]],
      attack: [[76,94,19,94], [75,91,21,91], [67,95,30,95], [67,99,24,64], [68,90,24,65], [64,106,32,106]],
      hurt: [[59,81,36,81], [60,85,37,85], [59,84,36,84], [71,85,23,85], [71,85,21,83], [69,91,24,85]],
    },
    "front-left": {
      idle: [[67,96,29,96], [67,93,29,95], [67,94,29,95], [67,96,29,96], [67,98,29,98], [67,96,29,96]],
      move: [[72,92,28,93], [37,94], [37,92], [35,94], [34,94], [36,91]],
      attack: [[79,89,23,89], [78,90,23,91], [52,94,27,92], [56,96,34,69], [55,85,28,71], [48,103,23,106]],
      hurt: [[48,85], [50,86], [51,87], [63,90,28,84], [77,91,31,85], [70,103,34,85]],
    },
    "back-left": {
      idle: [[32,99]],
      move: [[29,99], [32,100], [34,97], [27,99], [34,100], [29,96]],
      attack: [[29,96], [42,103], [29,89], [34,100], [34,97], [25,106]],
      hurt: [[39,85], [38,84], [39,86], [35,86], [58,90,32,87], [56,103]],
    },
    back: {
      idle: [[70,99,26,99]],
      move: [[28,99], [31,99], [30,97], [29,97], [31,95], [29,96]],
      attack: [[76,98,18,98], [75,94,19,94], [67,83,29,83], [63,69,32,99], [61,67,30,87], [71,111,25,111]],
      hurt: [[36,78], [36,80], [38,79], [68,87,27,87], [69,92,26,93], [69,99,27,97]],
    },
  };

  function giantAccessoryRig(rig, id, view, animation, index) {
    const right = view.endsWith("right");
    const art = right ? view.replace("right", "left") : view;
    const point = (x, y) => [(right ? 96 - x : x) / 96, y / 128];
    if (id === "giant-08-nuno-kyojin") {
      const poses = NUNO_WRISTS[art]?.[animation];
      if (!poses) return rig;
      const [x, y, u, v] = poses[index] || poses[0];
      return {
        ...rig, primaryHand: point(x, y), secondaryHand: point(u ?? x, v ?? y),
        layer: "front-body", cuffs: true,
      };
    }
    // Le bouclier de Shiro suit le sommet des élytres. La tête et les
    // antennes bougent indépendamment et faussent le centre du recadrage.
    const profile = art === "left" || art === "side";
    const axial = art === "front" || art === "back";
    const raised = animation === "hurt" && index < 3;
    const strike = animation === "attack" && index === 2;
    const x = axial ? 48 : profile ? (raised ? 61 : strike ? 59 : 54) : 51;
    const y = art === "side" ? (raised ? 39 : strike ? 75 : 65)
      : profile ? (raised ? 70 : strike ? 98 : 91) : raised ? 84 : 94;
    const tilt = profile && raised ? 0.79 : axial ? 0 : 0.2;
    return {
      ...rig, primaryHand: point(x, y), layer: "front-body",
      shell: { facing: right ? -1 : 1, tilt, axial, width: axial ? 0.57 : 0.56 },
    };
  }

  // Longueur visible du grand côté du PNG, rapportée à la stature debout.
  // La pointe dépasse cette longueur quand le manche est peint en diagonale.
  const FIGHTER_WEAPON_SIZE = {
    tanto: 0.26, hachiwari: 0.32, wakizashi: 0.4, tachi: 0.62,
    ono: 0.58, kanabo: 0.67, otsuchi: 0.59, chigiriki: 0.51, manrikigusari: 0.34,
    bo: 0.92, jo: 0.74, sodegarami: 0.85, "su-yari": 0.88, "kama-yari": 0.92, "kikuchi-yari": 0.89,
    naginata: 0.88, "naginata-lourde": 0.91, "jumonji-yari": 0.89, sasumata: 0.91,
    shakujo: 0.86, "holo-shakujo": 1.02, tetsubo: 0.72, nagamaki: 0.76, odachi: 0.78,
    jitte: 0.37, kusarigama: 0.39, uchine: 0.34, masakari: 0.54, "fleau-cloche-enjin": 0.48,
    "phase-nodachi": 0.89, "nodachi-geant-yomi": 0.79, "chaines-menottes-nuno": 0.42,
    "tessen-ferme": 0.29, "tessen-ouvert": 0.34, "encensoir-spores-kinoko": 0.3,
    "tanegashima-teppo": 0.79, bajozutsu: 0.4, "yumi-daikyu": 0.91,
  };

  function reversedEnemyProfile(id, animation) {
    return levelContract?.enemyProfileMirror?.(id, "side", animation) ?? false;
  }

  function fpsEnemyRenderMirror(id, viewFacing, animation, hasDedicatedDirectionalBank) {
    if (!hasDedicatedDirectionalBank) return viewFacing.mirror;
    return levelContract?.enemyProfileMirror?.(id, viewFacing.direction, animation) ?? false;
  }

  // Poignets d’appui mesurés dans les mêmes cellules que FIGHTER_HANDS.
  // Repos, marche, attaque. Chaque groupe donne x, y puis les rayons des
  // deux zones de contact. Un x nul ou une série absente libère la main.
  const FIGHTER_SUPPORT = {
    "02-ashigaru-revenant": {
      left: [[29,74,3,3], [12,46,3,3,20,51,3,3,69,69,3,3,19,57,3,3,8,56,3,3,10,49,3,3], [21,71,3,3,22,83,3,3,20,81,3,3,17,77,3,3,18,70,3,3,20,82,2,3]],
      side: [[38,73,3,3,38,73,3,3,38,73,3,3,38,73,3,3,37,74,3,3,38,73,3,3], [29,48,3,3,33,53,3,3,60,59,3,3,32,58,3,3,24,50,3,3,28,51,3,3], [29,51,3,3,28,60,3,3,0,0,0,0,0,0,0,0,25,47,3,3,23,51,3,2]],
      front: [[65,91,3,3,65,91,3,3,65,91,3,2,65,91,3,2,65,91,3,3,65,91,3,3], [0,0,0,0,66,81,2,3,61,80,3,3,69,84,3,3,62,83,3,3,61,79,3,3], [65,80,3,3,67,73,3,3,0,0,0,0,0,0,0,0,66,79,3,3,66,80,3,3]],
      "front-left": [[59,90,3,3,60,90,3,3,60,91,3,3,60,91,3,3,60,91,3,3,59,92,3,3], [66,85,3,3,63,86,3,3,64,81,3,3,66,81,3,2,61,88,3,3,65,79,3,2], [51,85,3,3,44,79,3,2,44,81,3,3,44,80,3,3,48,83,3,3,47,88,3,3]],
      "front-right": [[33,91,3,3,33,88,3,3,33,89,3,3,34,88,3,3,33,91,3,3,32,91,3,3], [29,72,3,3,30,81,3,2,28,83,3,3,28,82,3,3,34,84,3,3,33,79,3,3], [49,79,3,3,47,77,2,3,47,78,2,3,47,77,2,3,46,78,3,3,47,90,3,3]],
    },
    "03-kegare-sohei": {
      left: [null, null, [0,0,0,0,0,0,0,0,39,85,3,3,0,0,0,0,0,0,0,0,34,81,3,3]],
      side: [null, null, [0,0,0,0,0,0,0,0,41,59,3,3,0,0,0,0,0,0,0,0,0,0,0,0]],
      front: [[52,72,3,3,51,72,3,3,51,73,3,3,51,73,3,3,51,73,3,3,51,73,3,3], null, [0,0,0,0,0,0,0,0,0,0,0,0,60,97,3,3,0,0,0,0,0,0,0,0]],
      "front-left": [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,49,104,3,3,0,0,0,0,53,89,3,3]],
      "front-right": [null, null, [0,0,0,0,45,80,3,3,68,78,3,3,50,105,3,3,0,0,0,0,0,0,0,0]],
    },
    "04-onryo-miko": {
      left: [null, [78,50,3,3,76,48,3,3,79,45,3,3,78,53,3,2,78,52,3,3,78,48,1,3], [0,0,0,0,0,0,0,0,77,73,2,3,71,63,1,3,66,62,2,3,66,62,2,3]],
      side: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,63,48,3,3,61,47,3,3,61,47,3,3]],
      right: [null, [17,50,3,3,19,48,3,3,16,45,3,3,17,53,3,2,17,52,3,3,17,48,1,3], [0,0,0,0,0,0,0,0,18,73,2,3,24,63,2,3,29,62,2,3,29,62,2,3]],
      front: [[32,86,3,3,32,86,3,3,32,86,3,3,32,86,3,3,33,85,3,2,33,86,3,2], null, [42,80,3,3,32,70,3,2,27,70,1,3,0,0,0,0,0,0,0,0,33,80,1,3]],
      "front-left": [null, null, [39,85,3,3,52,81,3,3,61,76,3,3,0,0,0,0,0,0,0,0,49,82,3,3]],
      "front-right": [null, null, [49,77,3,3,48,78,3,3,36,78,3,3,0,0,0,0,0,0,0,0,42,79,3,3]],
    },
    "05-kabuto-brute": {
      left: [null, null, [57,19,3,3,56,22,2,3,64,14,3,2,0,0,0,0,0,0,0,0,0,0,0,0]],
      side: [null, null, [52,24,3,3,52,22,3,3,64,22,2,3,65,78,3,3,65,85,3,3,0,0,0,0]],
      front: [null, null, [0,0,0,0,53,44,3,3,52,38,3,3,51,98,3,3,0,0,0,0,0,0,0,0]],
      "front-left": [null, null, [53,49,2,2,50,50,3,3,49,44,3,3,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-right": [null, null, [43,50,2,2,41,40,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
    },
    "r01-nureta-fisher": {
      left: [[36,80,3,3], [20,73,3,3,0,0,0,0,20,71,3,3,28,73,3,3,28,73,3,3,24,73,3,3], [27,66,3,3,33,71,3,3,53,83,3,3,57,83,3,3,26,69,3,3,27,70,3,3]],
      side: [[40,78,3,3,41,77,3,3,41,78,3,3,41,78,3,3,40,79,3,2,41,78,3,3], [29,71,2,2,0,0,0,0,29,71,3,2,35,72,3,3,35,72,3,3,32,72,2,3], [33,61,3,3,35,55,3,3,53,65,3,3,56,65,3,3,32,62,3,3,33,63,3,3]],
      front: [[63,91,3,3,63,91,3,3,63,91,3,3,63,91,3,3,63,91,3,2,63,92,3,2], [0,0,0,0,63,92,3,3,65,90,3,3,65,91,3,3,64,91,3,3,65,89,3,3], [61,82,3,3,64,80,3,3,0,0,0,0,0,0,0,0,64,85,3,3,61,83,3,3]],
      "front-left": [[64,91,3,3,63,91,3,3,63,91,3,3,63,92,3,3,63,92,3,3,63,92,3,3], [69,84,3,3,62,90,2,3,68,88,3,3,67,91,3,3,66,92,3,3,66,90,3,3], [53,96,3,3,48,91,3,2,0,0,0,0,0,0,0,0,61,98,3,3,57,98,3,3]],
      "front-right": [[32,91,3,3,35,90,3,3,36,90,3,3,35,91,3,3,35,93,2,3,34,94,3,3], [28,85,3,3,32,90,3,3,29,88,3,3,28,90,3,3,29,91,3,3,30,88,3,3], [47,85,3,2,38,78,3,3,38,82,2,3,0,0,0,0,34,84,3,3,43,89,3,3]],
    },
    "r04-chaya-servant": {
      left: [null, [25,75,3,3,26,76,3,3,32,74,3,3,30,74,3,3,0,0,0,0,0,0,0,0], null],
      side: [null, [33,74,3,2,33,74,2,3,37,72,3,3,35,72,3,3,0,0,0,0,0,0,0,0], null],
    },
    "r06-yama-woodcutter": {
      left: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,15,91,3,3,0,0,0,0,0,0,0,0]],
      side: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,8,59,3,3,10,56,3,3,0,0,0,0]],
      right: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,79,91,3,3,0,0,0,0,0,0,0,0]],
    },
    "r07-shio-worker": {
      left: [[31,77,3,3,31,78,3,3,31,78,3,2,31,78,3,2,31,77,3,3,31,78,3,2], [23,74,3,2,21,71,3,2,23,69,3,2,18,72,3,2,21,70,3,3,18,69,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,11,76,3,3]],
      side: [[40,77,3,2,40,77,3,2,40,77,3,2,40,76,3,2,40,76,3,2,40,76,3,2], [34,73,3,2,34,70,3,2,36,68,3,2,33,70,3,2,35,68,3,2,35,64,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,29,74,3,3]],
      front: [[60,96,3,3], [62,96,3,3,62,96,3,3,63,96,3,3,62,96,3,3,62,96,3,3,62,95,3,3], [62,89,3,3,0,0,0,0,0,0,0,0,0,0,0,0,61,97,3,3,61,97,3,3]],
      "front-left": [[57,95,3,3,57,95,3,3,57,97,3,3,58,95,3,3,58,94,3,3,56,95,3,3], [63,95,3,3,64,95,3,3,65,95,3,2,64,95,3,3,64,95,2,3,63,95,3,3], [50,90,3,3,52,90,3,3,53,99,3,3,51,99,2,3,50,98,3,3,53,99,3,3]],
      "front-right": [[34,95,2,3,35,95,2,3,34,95,3,3,35,94,3,3,36,94,2,3,35,95,2,3], [30,95,2,3,29,94,2,3,33,96,3,3,32,90,3,2,36,98,3,3,34,95,3,3], [47,90,3,3,47,88,3,2,46,98,3,3,44,98,3,3,47,95,3,3,46,95,2,3]],
    },
    "r08-kawara-roofer": {
      left: [[26,76,3,3,26,76,3,2,26,76,3,3,26,76,3,2,26,76,3,3,26,76,3,2], [27,72,3,3,18,73,3,3,0,0,0,0,0,0,0,0,0,0,0,0,31,74,3,2], null],
      side: [[34,74,3,3,34,75,3,2,34,74,3,2,34,74,3,3,34,74,3,3,34,75,3,2], [34,71,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,72,3,3], null],
    },
    "r09-haka-digger": {
      left: [[58,81,3,3], [61,80,3,3,61,79,3,3,62,80,3,3,60,79,3,3,60,79,3,3,62,79,3,3], [20,83,3,3,21,73,3,3,25,83,3,3,27,81,3,3,22,82,3,3,32,76,3,3]],
      side: [null, null, [27,75,3,3,0,0,0,0,26,64,2,3,29,63,3,3,25,63,3,3,32,73,2,3]],
      right: [[37,81,3,3], [34,80,3,3,34,79,3,3,33,80,3,3,35,79,3,3,35,79,3,3,33,79,3,3], [75,83,3,3,74,73,2,3,70,83,2,3,68,81,3,3,73,82,3,3,63,76,3,3]],
      front: [[32,97,3,3,32,97,3,3,32,97,3,2,32,97,3,3,32,97,3,3,32,97,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,30,96,3,3,0,0,0,0,0,0,0,0], [31,99,3,3,31,88,3,3,0,0,0,0,0,0,0,0,0,0,0,0,30,98,3,3]],
      "front-left": [[57,98,3,3,59,96,3,3,61,95,3,3,59,97,3,3,59,98,3,3,60,97,2,3], [63,95,3,3,64,95,2,3,66,88,2,3,64,99,3,3,66,96,2,3,66,93,2,3], [56,101,3,3,58,89,3,3,60,87,3,3,62,84,3,3,60,89,3,3,58,101,2,3]],
      "front-right": [[36,97,3,3,36,96,3,3,34,94,3,3,33,98,3,3,33,98,3,3,33,98,3,3], [30,98,3,3,29,95,1,3,29,88,2,3,30,97,2,3,29,96,2,3,29,92,2,3], [36,101,3,3,36,88,3,3,29,86,3,3,32,80,3,3,36,88,3,3,36,101,3,3]],
    },
    "r10-hikeshi-watchman": {
      left: [[22,79,3,3,22,79,3,3,22,79,3,3,22,79,3,3,22,79,3,3,23,79,3,3], [20,77,3,3,25,73,3,2,29,73,3,3,0,0,0,0,71,73,3,3,79,70,3,3], [57,71,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,66,72,3,3]],
      side: [[30,77,3,2,31,77,3,3,31,77,3,3,31,77,3,3,31,77,3,2,33,77,3,2], [30,76,3,3,33,72,3,2,35,72,3,2,0,0,0,0,63,72,3,3,68,69,3,3], [54,70,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,59,70,2,3]],
      "front-left": [[62,91,3,3,63,91,3,3,64,91,3,2,63,92,3,3,64,93,3,3,64,94,3,3], [67,92,3,3,68,93,3,3,68,90,3,3,64,93,3,3,67,93,3,3,66,93,3,3], [55,96,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56,95,3,3]],
      "front-right": [[31,93,3,3,32,94,3,3,34,91,3,3,34,91,3,3,33,92,3,3,34,93,3,3], [35,90,3,3,35,88,3,3,36,87,3,3,33,92,3,3,28,94,3,3,0,0,0,0], [34,96,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,34,96,3,3]],
    },
    "r12-miya-porter": {
      left: [[27,76,3,3], [28,69,3,3,26,72,3,3,23,69,3,3,20,70,3,3,25,69,3,3,19,70,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56,71,3,3]],
      side: [[36,75,3,3,36,74,3,3,37,74,3,3,36,74,3,3,36,74,3,3,37,75,3,3], [37,69,3,3,36,72,3,3,35,69,3,2,33,69,3,3,36,68,3,3,32,69,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,51,70,3,3]],
      front: [[66,90,3,3,66,89,3,3,66,89,3,3,66,90,3,3,66,90,3,3,66,90,3,3], [64,89,3,3,65,90,3,3,66,88,3,3,65,87,3,3,63,85,3,3,65,90,3,3], [72,89,3,3,69,82,3,3,70,82,3,3,69,83,3,3,70,81,3,3,58,88,3,3]],
      "front-left": [[64,89,3,3,63,89,3,3,63,89,3,3,63,90,3,3,63,90,3,3,63,90,3,3], [67,88,3,3,0,0,0,0,64,89,3,2,66,88,3,3,58,82,3,3,65,89,3,3], [68,88,3,3,69,80,3,3,77,81,3,3,70,81,3,3,71,85,3,3,59,89,3,3]],
      "front-right": [[30,90,3,3,31,90,3,3,33,88,3,3,31,89,3,3,32,88,3,3,33,90,3,3], [30,83,3,3,0,0,0,0,0,0,0,0,37,87,3,3,27,87,3,3,35,90,3,3], [34,89,3,3,28,89,3,3,26,89,3,3,24,89,3,3,34,89,3,3,0,0,0,0]],
    },
    "r19-kago-bearer": {
      left: [[27,74,3,3], [14,70,3,3,15,70,3,3,23,70,3,2,15,70,3,3,14,70,3,3,15,70,3,3], [6,69,3,3,9,70,3,3,10,65,3,3,8,69,3,3,8,70,3,3,7,69,3,3]],
      side: [[34,73,3,3,33,72,3,3,33,72,3,3,34,73,3,3,34,72,3,3,34,73,3,3], [26,69,3,3,26,69,3,3,31,69,3,3,26,69,3,3,26,69,3,3,26,69,3,3], [10,48,3,2,13,49,3,3,13,42,3,3,12,47,3,3,12,50,3,3,11,49,3,3]],
      front: [[66,90,3,3,64,89,3,3,64,88,3,3,65,89,3,3,66,90,3,3,66,90,3,3], [60,89,3,3,65,87,3,3,66,88,3,3,61,88,3,3,64,87,3,3,64,90,3,3], [64,81,2,3,65,70,3,3,69,70,3,3,71,70,3,3,67,80,3,3,64,83,3,3]],
      "front-left": [[63,90,3,3,63,89,3,3,63,89,3,3,63,89,3,3,62,88,3,3,63,89,3,3], [66,88,3,3,67,85,2,3,60,84,3,3,59,90,3,3,0,0,0,0,62,90,3,2], [50,86,3,3,42,75,3,3,40,77,3,3,45,75,3,3,51,85,3,3,53,89,3,3]],
      "front-right": [[31,89,3,3,31,88,3,3,32,87,3,3,33,88,3,3,33,89,3,3,31,89,3,3], [30,88,3,2,29,85,3,3,31,89,3,3,29,88,3,3,0,0,0,0,32,90,3,3], [44,83,3,3,45,73,3,3,47,74,3,3,50,75,3,3,39,82,3,3,44,82,2,3]],
    },
    "r20-komuso-wanderer": {
      left: [null, [20,78,3,3,18,77,3,2,14,78,3,3,25,76,3,2,22,78,3,3,16,77,3,3], [8,68,3,3,9,67,3,3,8,70,3,3,8,72,3,3,8,69,3,3,8,69,3,3]],
      side: [null, [29,76,3,2,27,75,3,2,25,76,3,3,31,75,3,2,31,76,3,3,26,75,2,2], [14,51,3,3,13,47,3,3,12,50,3,3,12,51,3,3,12,47,3,3,12,49,3,3]],
      front: [[60,96,3,3,60,96,3,3,64,93,3,3,60,96,3,3,64,94,3,3,60,96,3,3], [64,93,3,3,65,92,3,3,65,93,3,3,66,96,3,3,62,97,3,3,64,95,3,3], [63,99,3,3,65,88,3,3,64,76,3,3,66,76,3,3,64,76,3,3,64,86,3,3]],
      "front-left": [[57,95,3,3,57,95,3,3,60,94,3,3,61,95,3,3,60,95,3,3,0,0,0,0], [61,94,3,3,64,97,3,3,64,97,3,3,63,97,2,3,60,98,3,3,61,97,2,3], [48,97,3,3,33,80,3,3,32,83,3,3,31,83,3,3,34,85,3,3,33,90,3,3]],
      "front-right": [[39,95,2,3,39,95,3,3,36,94,3,3,32,93,3,3,29,94,2,2,28,93,3,3], [0,0,0,0,35,96,3,2,32,92,2,2,34,95,3,2,35,95,3,3,33,95,2,2], [45,99,3,3,57,88,3,3,65,89,3,3,63,89,3,3,59,89,3,3,60,91,3,3]],
    },
    "new-cyber-oni-frame": {
      front: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,52,102,3,3]],
    },
    "s04-onibi-adept": {
      left: [[29,73,3,3,32,73,3,3,33,69,3,2,0,0,0,0,32,71,3,3,29,73,3,3], [26,71,3,3,0,0,0,0,25,73,3,3,0,0,0,0,24,73,3,3,32,72,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,32,55,3,3]],
      side: [[36,73,3,2,38,72,3,3,39,69,3,2,0,0,0,0,38,70,3,2,37,72,3,3], [34,70,3,3,0,0,0,0,33,72,3,3,0,0,0,0,31,72,3,3,37,71,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,56,3,3]],
      front: [[61,91,3,3,0,0,0,0,60,91,3,3,61,91,3,3,61,91,3,3,61,91,3,3], [63,88,3,3,61,88,3,3,63,88,3,3,59,88,3,3,61,89,3,3,63,91,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,58,68,3,3,59,81,3,3,58,80,3,3]],
      "front-left": [[61,91,3,3,61,88,3,2,66,88,3,3,63,81,3,3,66,84,3,3,61,91,3,3], [65,87,3,3,62,89,3,3,61,87,3,3,0,0,0,0,63,89,3,3,64,88,3,3], [64,94,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,37,83,3,3]],
      "front-right": [[34,90,2,3,0,0,0,0,29,87,3,3,36,94,3,2,35,91,3,3,33,90,3,3], [32,87,3,3,33,86,2,3,35,87,3,3,0,0,0,0,36,88,3,3,36,88,2,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,51,83,3,3]],
    },
    "s05-raimei-yamabushi": {
      left: [null, [34,86,3,3,33,83,3,3,36,84,3,3,27,82,3,2,34,87,3,3,38,80,3,3], [31,71,2,3,26,68,3,3,31,78,2,3,29,69,2,3,0,0,0,0,0,0,0,0]],
      side: [null, [35,65,3,3,35,64,3,2,36,63,3,3,27,61,3,2,34,67,3,3,39,58,3,3], [31,45,2,3,27,37,3,2,0,0,0,0,28,37,3,3,0,0,0,0,0,0,0,0]],
      right: [null, [61,86,3,3,61,83,3,3,59,84,3,3,67,82,3,2,61,87,3,3,56,80,3,3], [63,71,2,3,68,68,3,3,63,78,2,3,66,69,2,3,0,0,0,0,0,0,0,0]],
      front: [[52,72,3,3,53,72,3,3,52,72,3,3,53,72,3,3,53,72,3,3,53,72,3,3], [63,89,3,3,62,89,3,3,58,88,3,3,61,89,3,3,61,89,3,3,60,88,3,3], [50,73,3,3,48,75,3,3,47,77,2,3,50,79,3,3,68,70,2,3,0,0,0,0]],
      "front-left": [null, null, [0,0,0,0,26,71,3,3,37,75,3,3,33,65,3,3,36,78,2,3,0,0,0,0]],
    },
    "s06-oni-men-executioner": {
      left: [null, null, [68,85,3,3,0,0,0,0,0,0,0,0,59,19,3,3,0,0,0,0,0,0,0,0]],
      side: [null, null, [67,68,3,3,0,0,0,0,27,26,3,2,0,0,0,0,0,0,0,0,0,0,0,0]],
      front: [null, null, [0,0,0,0,43,80,3,3,53,50,3,3,0,0,0,0,52,102,3,3,50,102,3,3]],
      "front-left": [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,51,49,3,3,0,0,0,0,0,0,0,0]],
      "front-right": [null, null, [0,0,0,0,0,0,0,0,44,57,2,3,42,50,2,3,0,0,0,0,0,0,0,0]],
    },
    "s08-gomon-jailer": {
      left: [[16,74,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,69,83,3,3,0,0,0,0,0,0,0,0], [9,64,3,3,8,69,3,3,0,0,0,0,8,70,3,3,8,72,3,3,10,69,3,3]],
      side: [[27,72,3,3,27,72,3,3,26,72,3,3,27,73,3,3,27,72,3,2,27,72,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,61,81,3,3,0,0,0,0,0,0,0,0], [19,56,3,3,11,48,3,3,0,0,0,0,12,50,3,3,12,51,3,3,0,0,0,0]],
      "front-left": [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,64,99,3,2], [64,91,3,2,63,95,2,3,59,95,2,3,61,92,3,3,61,96,2,3,60,94,3,2], null],
      "front-right": [null, [31,95,2,2,32,94,3,2,36,96,3,3,35,98,3,3,35,95,3,2,35,95,3,3], null],
    },
    "s12-shikigami-scribe": {
      left: [[27,78,3,3], null, [45,63,3,3,49,68,3,3,51,63,3,3,52,67,3,3,0,0,0,0,0,0,0,0]],
      side: [[34,76,3,3,34,76,3,3,34,77,3,3,35,76,3,3,34,76,3,3,34,76,3,3], null, [46,63,3,3,48,67,2,3,50,63,2,3,51,67,2,3,0,0,0,0,0,0,0,0]],
      front: [[63,96,3,3,63,95,3,2,63,95,3,2,63,96,3,2,63,96,3,3,63,96,3,3], [62,90,3,3,64,94,3,2,64,97,3,3,59,93,3,3,63,96,3,3,63,98,3,3], [54,71,3,3,53,73,3,3,54,76,3,3,53,74,3,3,52,74,3,3,0,0,0,0]],
      "front-left": [null, [63,90,3,3,62,92,2,3,63,94,3,3,61,94,3,3,60,93,3,3,61,95,3,3], [0,0,0,0,53,78,3,3,53,78,2,3,61,78,3,3,0,0,0,0,0,0,0,0]],
      "front-right": [null, [35,90,3,2,33,92,2,3,33,95,2,3,34,92,3,3,35,94,2,3,35,94,2,3], [0,0,0,0,0,0,0,0,0,0,0,0,35,72,2,3,0,0,0,0,0,0,0,0]],
    },
    "s14-mizuchi-diver": {
      left: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,48,81,3,3,0,0,0,0,59,78,2,3]],
      side: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,48,63,3,3,0,0,0,0,57,62,2,3]],
      right: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,47,81,3,3,0,0,0,0,36,78,2,3]],
      "front-left": [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,54,90,3,3,52,89,3,3]],
      "front-right": [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,40,84,3,3,40,87,3,3,47,87,3,3]],
    },
    "s15-teppo-corpsman": {
      left: [[12,65,3,3], [23,74,3,3,20,70,3,3,18,73,3,3,26,73,3,3,20,73,3,3,34,69,3,3], [10,75,3,3,10,75,3,3,10,75,3,3,0,0,0,0,0,0,0,0,0,0,0,0]],
      side: [[24,65,3,3,25,65,3,3,25,65,3,2,24,65,3,3,24,65,3,3,25,64,3,3], [31,73,3,2,29,69,3,3,29,72,3,3,33,72,3,3,30,71,3,3,39,69,3,2], [0,0,0,0,12,56,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-left": [[61,98,3,3,62,95,3,3,0,0,0,0,0,0,0,0,63,94,3,3,62,97,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,63,91,3,3,0,0,0,0,0,0,0,0], [62,98,3,3,57,81,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-right": [[34,97,3,3,33,94,3,3,0,0,0,0,0,0,0,0,0,0,0,0,32,95,3,3], [33,95,3,3,0,0,0,0,0,0,0,0,34,94,3,3,33,93,3,3,31,94,3,3], [0,0,0,0,0,0,0,0,39,78,3,3,0,0,0,0,0,0,0,0,35,98,3,3]],
    },
    "s17-kurohata-bearer": {
      left: [null, [76,72,3,3,75,73,3,2,65,78,3,3,76,73,3,3,76,75,2,2,80,74,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,78,64,3,2,68,73,2,3]],
      side: [null, [66,71,3,3,67,70,3,3,59,76,3,3,66,71,3,3,66,72,2,3,69,72,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,72,50,3,3,61,72,3,3]],
      front: [[64,95,3,2,64,93,3,2,64,94,3,2,64,93,3,2,65,90,3,3,64,94,3,3], [67,83,3,3,66,86,3,2,66,85,3,3,66,85,3,3,66,86,3,3,65,84,3,3], [72,93,3,2,0,0,0,0,0,0,0,0,0,0,0,0,71,84,3,3,67,90,3,3]],
      "front-left": [[60,91,3,3,61,89,3,3,60,92,3,3,60,91,3,3,62,89,3,3,62,91,3,3], [69,84,3,3,68,83,3,3,67,83,3,3,67,84,3,3,65,86,3,3,66,88,3,3], null],
      "front-right": [[34,91,3,3,35,86,3,3,35,90,3,3,34,90,3,3,35,89,3,3,34,90,3,3], [31,86,3,3,35,82,3,2,34,91,3,3,35,91,3,2,36,85,3,3,33,86,3,3], null],
    },
    "s20-mekura-oracle": {
      left: [[22,57,3,2,22,57,3,2,24,60,3,3,24,61,3,2,24,60,3,2,24,60,3,3], [11,76,3,3,11,78,3,3,9,82,3,3,13,78,3,3,12,80,3,3,10,80,3,3], [10,45,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,12,56,3,3]],
      side: [[35,56,3,3,33,58,3,2,36,61,3,3,36,60,3,3,36,61,3,3,36,61,3,3], [27,71,3,3,27,72,3,3,24,71,3,3,28,72,3,3,28,75,3,3,26,73,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,24,43,3,3]],
      front: [[58,86,3,3,58,86,3,3,58,86,2,3,58,86,2,3,58,86,2,3,58,86,2,3], [60,93,3,3,59,92,3,3,60,92,3,3,60,93,3,3,60,95,3,3,61,95,3,3], [60,86,3,3,66,75,3,3,68,75,3,3,0,0,0,0,0,0,0,0,66,83,3,3]],
      "front-left": [null, null, [49,87,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40,80,3,3]],
      "front-right": [null, null, [49,89,2,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,52,86,3,3]],
    },
    "mb-01-gunso-croc-fer": {
      left: [[18,88,3,3,18,88,3,3,18,88,3,2,18,88,3,3,18,88,3,3,18,88,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,71,89,3,3,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,73,89,3,3,0,0,0,0]],
      side: [[33,86,3,2,32,84,3,2,32,84,3,2,33,85,3,2,32,84,3,2,33,86,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,60,86,3,2,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,62,81,3,3,0,0,0,0]],
      front: [null, [0,0,0,0,0,0,0,0,69,91,3,3,69,91,3,3,0,0,0,0,0,0,0,0], null],
    },
    "mb-03-sohei-cent-prieres": {
      left: [[21,74,3,3,21,74,3,3,22,74,3,3,22,74,3,3,22,75,3,3,22,74,3,3], [18,77,3,3,21,77,3,2,22,79,3,3,20,76,3,3,0,0,0,0,17,78,3,2], [10,75,3,3,13,76,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
      side: [[31,73,3,3,31,73,3,3,31,73,3,2,31,74,3,2,31,73,3,2,31,75,3,2], [28,75,3,3,28,75,3,3,31,77,3,3,30,75,3,2,0,0,0,0,25,76,3,2], [17,61,3,3,19,63,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-left": [[0,0,0,0,62,91,3,3,62,92,3,2,61,92,3,3,0,0,0,0,60,95,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,61,91,3,3,0,0,0,0,0,0,0,0], [0,0,0,0,50,87,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-right": [[0,0,0,0,0,0,0,0,0,0,0,0,33,90,3,3,33,92,3,3,0,0,0,0], [0,0,0,0,0,0,0,0,32,93,3,3,31,93,3,3,29,96,2,3,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,36,87,3,3]],
    },
    "mb-04-miko-tsukikage": {
      left: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,10,60,3,3,9,62,3,2,13,74,3,3]],
      side: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,22,41,3,3,18,38,3,2,0,0,0,0]],
      front: [[61,97,3,3,61,97,3,3,62,96,3,3,62,96,3,3,62,95,3,3,62,96,3,3], [64,93,3,3,61,88,3,3,62,92,3,3,64,93,3,3,64,93,3,3,64,93,3,3], [0,0,0,0,0,0,0,0,61,75,3,3,60,83,3,3,0,0,0,0,0,0,0,0]],
      "front-left": [null, [69,91,2,2,64,92,3,2,65,91,3,2,68,92,2,2,66,93,3,2,65,91,2,2], [0,0,0,0,0,0,0,0,0,0,0,0,59,79,3,3,15,80,3,3,16,81,3,3]],
      "front-right": [null, [29,93,3,2,31,94,3,2,29,93,2,2,29,92,3,2,28,91,3,2,30,92,3,2], [0,0,0,0,0,0,0,0,54,77,2,3,43,77,2,3,0,0,0,0,0,0,0,0]],
    },
    "mb-07-arquebusier-jigoku": {
      left: [[20,81,3,3], null, null],
      side: [[29,79,3,3,30,79,3,3,29,79,3,3,31,79,3,3,30,79,3,3,30,79,3,3], null, null],
    },
    "mb-10-forgeron-hibana": {
      left: [null, null, [0,0,0,0,44,23,2,3,29,108,3,3,29,97,3,3,0,0,0,0,0,0,0,0]],
      side: [null, null, [0,0,0,0,45,15,2,3,31,97,3,3,29,68,3,3,0,0,0,0,0,0,0,0]],
    },
    "mb-12-gardien-masque-fer": {
      left: [[0,0,0,0,9,91,3,3,0,0,0,0,0,0,0,0,9,91,3,3,9,91,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,46,85,3,3,0,0,0,0,0,0,0,0], [12,63,3,3,12,77,3,3,11,76,3,3,11,75,3,3,0,0,0,0,22,73,3,3]],
      side: [null, [0,0,0,0,0,0,0,0,0,0,0,0,46,77,3,3,0,0,0,0,0,0,0,0], [22,42,3,3,15,42,3,3,14,40,3,3,16,45,3,3,0,0,0,0,0,0,0,0]],
      "front-left": [null, null, [41,87,2,3,35,85,2,2,35,85,2,2,35,85,3,3,54,88,3,3,53,95,3,3]],
      "front-right": [null, null, [44,88,2,3,53,86,2,3,52,77,2,3,53,78,3,3,46,88,2,3,42,106,2,3]],
    },
    "mb-13-komuso-grue-noire": {
      left: [null, [53,73,3,3,52,78,3,3,50,77,3,3,53,73,3,3,51,76,3,3,50,78,2,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,18,72,3,3,0,0,0,0]],
      side: [null, [50,73,3,3,50,75,2,3,49,75,2,3,51,66,2,3,50,71,3,3,48,74,2,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,26,51,3,2,0,0,0,0]],
      front: [[59,98,3,3], [63,98,3,3,60,98,3,3,63,99,3,2,58,96,3,3,63,96,3,2,63,97,3,2], [0,0,0,0,60,88,3,3,0,0,0,0,0,0,0,0,0,0,0,0,58,89,3,3]],
      "front-left": [[60,98,3,3,60,98,3,3,60,98,3,3,60,97,3,2,59,99,3,2,60,98,3,3], [66,102,2,2,66,97,2,2,62,98,3,2,63,98,3,2,63,99,3,2,60,97,3,2], null],
      "front-right": [[34,98,3,2,36,101,3,2,35,101,3,2,37,100,3,2,36,98,3,2,36,97,3,2], [31,98,3,2,30,99,2,2,30,96,3,2,30,98,3,2,32,99,3,2,32,99,2,2], null],
    },
    "mb-16-yoriki-gashadokuro": {
      left: [[30,77,3,3], [54,72,3,3,66,79,2,2,72,77,2,3,71,77,2,3,70,78,2,2,72,78,2,3], [0,0,0,0,0,0,0,0,16,102,3,3,20,85,3,2,0,0,0,0,13,83,3,3]],
      side: [[37,74,3,3,36,75,3,3,36,75,3,3,35,75,3,3,36,75,3,3,36,74,3,3], [52,71,3,3,59,77,2,3,64,73,2,3,63,76,3,2,63,74,2,3,64,75,2,2], [0,0,0,0,0,0,0,0,19,89,2,2,22,68,3,3,0,0,0,0,22,76,3,3]],
      front: [[61,93,3,2,61,91,2,2,59,97,2,2,61,91,3,2,61,94,3,2,59,93,3,2], [63,91,3,2,63,91,3,2,63,88,2,2,0,0,0,0,64,85,2,2,63,91,2,2], [0,0,0,0,62,83,3,3,0,0,0,0,60,82,3,3,0,0,0,0,60,91,2,3]],
      "front-left": [[58,91,2,3,59,89,2,2,59,90,2,2,58,92,2,2,58,91,2,2,58,91,2,2], [0,0,0,0,61,88,3,2,67,89,3,2,64,91,2,2,0,0,0,0,0,0,0,0], [0,0,0,0,21,86,3,3,0,0,0,0,22,89,3,3,0,0,0,0,0,0,0,0]],
      "front-right": [[38,91,2,3,39,92,3,3,39,92,2,3,38,92,2,3,39,90,3,3,38,92,2,3], [33,92,3,2,31,90,3,2,32,92,2,3,30,91,2,2,0,0,0,0,37,93,3,2], [59,85,2,3,66,89,3,3,0,0,0,0,64,92,2,3,0,0,0,0,0,0,0,0]],
    },
    "mb-17-sumotori-namazu": {
      left: [null, [11,90,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,31,105,3,3]],
      side: [null, [14,74,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,32,92,3,3]],
    },
    "mb-19-faucon-orage": {
      left: [[22,70,3,3,21,69,3,2,20,68,3,2,25,75,3,2,24,74,3,2,21,67,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,64,72,3,3], null],
      side: [[30,68,3,2,30,68,3,2,29,67,3,2,34,74,3,3,33,73,3,2,29,66,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,59,71,2,3], null],
    },
    "new-cyber-yomi-hacker": {
      left: [[13,64,3,3], [8,77,3,2,15,73,3,2,18,81,3,3,17,78,3,3,17,79,3,2,17,79,3,2], [0,0,0,0,0,0,0,0,17,75,3,3,0,0,0,0,13,77,2,1,0,0,0,0]],
      side: [[25,72,3,3,25,72,3,3,25,72,3,3,24,68,3,3,23,69,3,3,24,68,3,3], [18,78,3,2,25,78,3,2,25,80,3,2,24,77,3,2,24,78,3,2,24,77,3,2], [0,0,0,0,0,0,0,0,21,62,3,2,0,0,0,0,16,66,3,2,0,0,0,0]],
      front: [[58,95,3,3,58,95,2,3,58,95,3,3,58,95,3,3,58,95,2,3,0,0,0,0], null, [0,0,0,0,62,79,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
    },
    "boss-02-abbe-kurotaki": {
      left: [null, [11,67,3,3,14,73,3,3,16,73,3,2,14,73,3,3,15,72,3,3,14,76,3,3], [0,0,0,0,8,55,3,2,0,0,0,0,9,64,3,2,8,67,3,2,0,0,0,0]],
      side: [null, [24,66,3,3,23,65,3,3,24,66,3,2,24,69,3,3,23,65,3,3,19,61,3,3], [0,0,0,0,12,33,3,2,0,0,0,0,0,0,0,0,12,48,3,2,0,0,0,0]],
      front: [[51,80,3,3,51,80,3,3,0,0,0,0,51,80,3,3,51,80,3,3,51,80,3,3], [65,90,3,3,0,0,0,0,0,0,0,0,65,91,3,3,0,0,0,0,0,0,0,0], [53,88,3,3,62,81,3,3,64,77,3,3,65,75,3,3,65,82,2,3,0,0,0,0]],
      "front-left": [null, [70,91,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], [0,0,0,0,52,79,3,3,53,79,3,3,56,79,3,3,63,88,3,3,0,0,0,0]],
      "front-right": [null, [25,91,3,3,26,90,3,3,26,90,3,3,26,90,3,3,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,44,76,3,3,41,76,3,3,42,75,3,3,0,0,0,0]],
    },
    "boss-05-matriarche-beni-tsuru": {
      left: [[27,70,3,2,28,70,3,3,27,69,3,2,29,70,3,3,28,70,3,2,27,70,3,2], [10,71,3,2,64,75,3,3,14,74,3,2,13,70,3,3,69,67,2,3,18,75,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,52,3,3,10,55,3,3]],
      side: [[36,69,3,3,36,69,3,3,33,68,3,2,36,69,3,3,36,69,3,3,34,69,3,2], [22,69,3,2,59,74,2,3,25,74,3,2,26,68,3,2,62,66,2,2,29,74,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,20,47,3,3,18,43,3,3]],
      front: [[62,92,3,3,62,92,3,3,0,0,0,0,0,0,0,0,0,0,0,0,62,92,3,3], [0,0,0,0,0,0,0,0,66,89,3,3,67,89,3,3,0,0,0,0,0,0,0,0], [56,74,3,3,0,0,0,0,0,0,0,0,0,0,0,0,54,76,3,3,0,0,0,0]],
      "front-left": [[56,90,3,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], null, null],
      "front-right": [[37,90,3,2,38,91,3,3,36,90,2,3,0,0,0,0,35,89,2,3,35,91,3,2], null, null],
    },
    "boss-07-bourreau-lune-rouge": {
      left: [null, null, [48,92,3,3,0,0,0,0,73,17,3,3,28,25,3,3,0,0,0,0,9,102,3,3]],
      side: [null, null, [0,0,0,0,0,0,0,0,62,19,3,3,37,21,3,2,0,0,0,0,0,0,0,0]],
      front: [null, null, [0,0,0,0,0,0,0,0,51,49,3,3,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-left": [null, null, [0,0,0,0,0,0,0,0,62,57,2,3,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-right": [null, null, [0,0,0,0,0,0,0,0,36,55,2,3,0,0,0,0,0,0,0,0,0,0,0,0]],
    },
    "boss-10-seigneur-riz-noir": {
      left: [null, null, [0,0,0,0,85,73,3,2,0,0,0,0,19,95,3,3,0,0,0,0,0,0,0,0]],
      side: [null, null, [0,0,0,0,79,46,3,2,0,0,0,0,24,74,3,3,0,0,0,0,0,0,0,0]],
    },
    "boss-11-brigadier-engeki": {
      left: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,19,102,3,3]],
      side: [null, null, [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,25,86,3,3]],
    },
    "boss-13-prieur-lotus-noir": {
      left: [null, [10,69,3,3,13,81,3,3,8,80,3,3,8,79,3,3,8,80,3,3,8,80,3,3], [0,0,0,0,45,69,3,3,0,0,0,0,0,0,0,0,0,0,0,0,21,71,3,3]],
      side: [null, [27,67,3,2,25,70,3,2,25,74,3,2,26,74,3,2,24,77,3,2,25,74,3,2], [0,0,0,0,45,49,3,3,0,0,0,0,0,0,0,0,0,0,0,0,24,34,3,2]],
      front: [[51,80,3,3], null, [54,81,3,3,55,80,3,3,58,84,3,3,0,0,0,0,55,77,3,3,57,80,3,3]],
      "front-left": [null, null, [50,90,3,3,44,80,3,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
      "front-right": [null, null, [0,0,0,0,56,79,3,3,0,0,0,0,0,0,0,0,0,0,0,0,53,87,3,3]],
    },
    "boss-15-cavalier-kurogoma": {
      left: [[30,70,3,3,31,70,3,2,30,70,3,3,32,74,3,3,30,70,3,3,30,70,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,50,72,3,3,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,23,58,2,3,0,0,0,0,62,63,3,3]],
      side: [[38,69,3,2,38,70,3,2,38,69,3,3,40,70,3,2,38,69,3,3,38,69,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,49,66,3,3,0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0,0,0,0,0,30,47,2,3,0,0,0,0,0,0,0,0]],
      front: [[64,93,3,3,64,90,3,2,0,0,0,0,64,91,3,2,65,93,3,3,64,93,3,3], [0,0,0,0,65,83,3,3,0,0,0,0,66,84,3,2,63,81,3,3,64,77,3,2], [0,0,0,0,68,84,3,3,64,83,3,3,68,81,2,3,0,0,0,0,61,79,3,3]],
    },
    "boss-18-pretresse-cendres-suzaku": {
      left: [[22,81,3,3,23,82,3,2,22,81,3,3,22,81,3,3,22,81,3,3,22,81,3,3], [14,82,3,3,12,76,3,2,12,78,3,3,12,79,3,3,11,78,3,3,13,81,3,3], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,7,48,2,2,0,0,0,0]],
      side: [[34,79,3,3,36,80,3,2,34,79,3,3,34,79,3,3,34,79,3,3,34,79,3,3], [31,79,3,2,29,74,3,3,29,76,3,2,30,77,3,2,29,75,3,2,29,78,3,2], [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,19,24,2,2,21,24,3,2]],
      front: [[62,97,3,3], [65,97,3,3,66,98,3,3,65,94,3,3,64,97,3,3,64,95,3,3,66,93,3,3], null],
      "front-left": [null, [65,93,3,3,69,93,3,3,66,91,3,3,65,96,2,3,64,94,3,3,67,90,3,3], null],
      "front-right": [null, [31,95,3,3,32,95,3,3,31,91,3,3,35,96,3,3,31,94,3,2,30,92,3,3], null],
    },
    "boss-20-vaisseau-yomi": {
      left: [null, null, [16,27,3,2,18,25,2,2,0,0,0,0,0,0,0,0,14,73,3,2,0,0,0,0]],
      side: [null, null, [0,0,0,0,24,18,2,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],
    },
  };

  // Premier et dernier points utilisables du manche, en pixels dans
  // le PNG complet. Ne jamais poser le gant sur la garde ou la lame.
  const WEAPON_GRIP_SPANS = {
    "su-yari": [26, 252, 210, 98],
    naginata: [30, 260, 180, 148],
    shakujo: [26, 246, 165, 104],
    kanabo: [24, 229, 98, 170],
    "kikuchi-yari": [32, 267, 176, 130],
    ono: [24, 217, 181, 86],
    sodegarami: [20, 253, 179, 126],
    otsuchi: [21, 261, 137, 138],
    "kama-yari": [26, 254, 183, 120],
    bo: [31, 165, 326, 31],
    jo: [24, 111, 216, 20],
    odachi: [20, 292, 93, 245],
    sasumata: [29, 255, 168, 140],
    "jumonji-yari": [30, 253, 172, 133],
    "tanegashima-teppo": [94, 38, 333, 37],
    tetsubo: [26, 233, 154, 130],
    nagamaki: [23, 249, 171, 132],
    "holo-shakujo": [1846, 344, 833, 344],
    "naginata-lourde": [27, 266, 153, 161],
    masakari: [28, 224, 175, 99],
    "nodachi-geant-yomi": [320, 27, 258, 96],
  };

  function fighterHandRig(rig, entry, view, animation, frame) {
    const hands = FIGHTER_HANDS[entry.id];
    const mirror = view === "right" && !hands.right;
    const bank = mirror ? "left" : view;
    const poses = hands[bank];
    const action = ["idle", "move", "attack", "hurt"].indexOf(animation);
    const points = poses?.[action];
    if (!points) return rig;
    const offset = points.length === 2 ? 0 : frame * 2;
    const x = mirror ? 95 - points[offset] : points[offset];
    const y = points[offset + 1];
    const support = FIGHTER_SUPPORT[entry.id]?.[bank]?.[action];
    const index = support?.length === 4 ? 0 : frame * 4;
    const supportHand = support?.[index]
      ? [((mirror ? 95 - support[index] : support[index]) + 0.5) / 96, (support[index + 1] + 0.5) / 128]
      : null;
    const axial = view === "front" || view === "back";
    const chain = ENEMY_WEAPON_GRIPS[entry.weaponId]?.hanging;
    const stature = view === "side" ? 0.87 : entry.fpsWeaponRig?.lateralRenderScales?.idle?.[0] ?? 0.67;
    const striking = animation === "attack";
    // Vue axiale : la pointe vient vers la caméra, le poing ne recule pas.
    // La chaîne enroulée pend sous la paume et suit le balancement du bras.
    const reach = chain ? 1 : axial ? (striking ? 0.49 : 0.61) : view.includes("-") ? 0.83 : 1;
    const swing = striking && ["ono", "otsuchi", "kanabo", "hachiwari", "tetsubo", "masakari",
      "odachi", "nodachi-geant-yomi"].includes(entry.weaponId);
    let pitch = FPS_POLE_PITCH[animation][frame];
    if (swing) pitch = [-0.38, -0.69, -0.86, -0.28, 0.06, -0.2][frame];
    if (chain) pitch = striking ? -0.22 : 0;
    // La cloche et la menotte libre sont suspendues au-delà du poing.
    if (entry.weaponId === "fleau-cloche-enjin" || entry.weaponId === "chaines-menottes-nuno") {
      pitch = striking ? [0.24, 0.1, -0.18, -0.04, 0.14, 0.28][frame] : 0.28;
    }
    // Quand la main touche presque terre, la hampe s'aligne sur le sol.
    if (y > 103 && ["jumonji-yari", "wakizashi", "otsuchi", "kanabo"].includes(entry.weaponId)) {
      pitch *= clamp((114 - y) / 11, 0, 1);
    }
    if (entry.weaponId === "phase-nodachi" && striking) pitch = [-0.88, -0.74, -0.25, 0.24, -0.08, 0.18][frame];
    if (entry.weaponId === "yumi-daikyu") pitch = striking ? 0 : -0.06;
    if (entry.weaponId === "bajozutsu" || entry.weaponId === "tanegashima-teppo") {
      pitch = striking ? [-0.14, -0.05, 0, -0.09, -0.04, 0][frame] : -0.18;
    }
    // Relever le fléau quand le palefrenier se penche. Sa boule dépasse
    // sous le manche et peut toucher le sol avant les pieds.
    if (entry.weaponId === "chigiriki") pitch = Math.min(pitch, -0.28 - Math.max(0, y - 97) * 0.035);
    const profile = view === "side" || view === "left" || view === "right";
    const left = view === "side" || view.endsWith("left") || (axial && poses[0][0] < 48);
    return {
      ...rig,
      primaryHand: [(x + 0.5) / 96, (y + 0.5) / 128],
      supportHand,
      fingerRadii: supportHand && [support[index + 2], support[index + 3]],
      layer: view.startsWith("back") ? "behind-body" : "front-body",
      // Garder le sens au repos quand la main traverse l'axe du buste.
      facing: left !== (profile && reversedEnemyProfile(entry.id, animation)) ? -1 : 1,
      pitch,
      fighterSize: stature * FIGHTER_WEAPON_SIZE[entry.weaponId],
      reach,
    };
  }

  function enemyWeaponRig(enemy, animation, frame, fps = false) {
    // Les rigs calculés sur les planches latérales restent exacts pour les
    // profils FPS gauche/droite. En face/dos, les réutiliser décale l'arme
    // jusqu'au bord du billboard ; on repasse donc sur l'ancre FPS centrée
    // tant qu'une vraie banque directionnelle de mains n'est pas fournie.
    if (
      fps
      && ["front", "back"].includes(enemy?.viewDirection)
      && !enemy?.modularEntry?.fpsWeaponRig?.directions?.[enemy.viewDirection]
    ) {
      return null;
    }
    const directionalFpsRig = fps
      ? enemy?.modularEntry?.fpsWeaponRig?.directions?.[enemy?.viewDirection]
      : null;
    const bank = directionalFpsRig || (fps && enemy?.modularEntry?.fpsWeaponRig)
      || enemy?.modularEntry?.weaponRig;
    const rig = weaponRigFrame(bank, animation, frame);
    if (rig && rig.layer !== "hidden" && FIGHTER_HANDS[enemy.modularEntry?.id]) {
      return fighterHandRig(rig, enemy.modularEntry, directionalFpsRig ? enemy.viewDirection : "side", animation, frame % 6);
    }
    const hands = GIANT_HANDS[enemy.modularEntry?.id];
    if (rig && hands && rig.layer !== "hidden") {
      return giantHandRig(rig, hands, directionalFpsRig ? enemy.viewDirection : "side", animation, frame % 6);
    }
    if (rig && rig.layer !== "hidden" && ["giant-07-shiro-kabuto", "giant-08-nuno-kyojin"].includes(enemy.modularEntry?.id)) {
      return giantAccessoryRig(rig, enemy.modularEntry.id, directionalFpsRig ? enemy.viewDirection : "side", animation, frame % 6);
    }
    return rig;
  }

  function playerRosterEntry() {
    return modularRoster.characters.find((entry) =>
      entry.category === "player" && entry.id === "akio");
  }

  // Les planches d'Akio sans arme ont des cadrages différents de ceux du
  // rig historique. Points mesurés au creux des poings dans le cadre rendu.
  const AKIO_GRIPS = {
    side: { // 96 × 80
      idle: [[50, 47], [50, 47], [50, 46], [50, 47], [50, 47], [50, 47]],
      move: [[59, 36], [76, 50], [84, 40], [54, 41], [85, 49], [57, 37]],
      attack: [[39, 50], [44, 44], [86, 40], [91, 35], [79, 57], [37, 50]],
      hurt: [[42, 37], [27, 45], [29, 44], [54, 36], [45, 37], [39, 39]],
    },
    fps: { // 280 × 188
      idle: [[131, 74], [135, 47], [134, 47], [131, 53], [132, 60], [131, 55]],
      move: [[139, 40], [135, 75], [135, 99], [136, 98], [140, 44], [135, 81]],
      attack: [[141, 78], [152, 46], [172, 41], [70, 40], [59, 97], [141, 72]],
      hurt: [[143, 65], [94, 64], [116, 67], [134, 56], [131, 55], [133, 56]],
    },
  };

  // Centre de la prise d'appui par rapport au point de montage, dans le
  // dessin rendu (96 × 80 et 280 × 188). Une case vide indique une main
  // libre ou masquée. Les deux poings se rejoignent sur certaines poses.
  const AKIO_SUPPORT = {
    side: {
      idle: Array(6).fill([1.5, 1]),
      attack: [[-2, 1], [-1, -3], [2, -1], [-2, 0], null, [2, 0]],
      guard: [[1.5, 1], [2, 0], [2, -0.5], [2, -0.5], [2, -0.5], [2, -0.5]],
      dodge: [[1.5, 1], [7, 0], null, null, [9, 0.5], [1.5, 1]],
      parry: [[1, 1.5], [1, -1.5], null, null, [2, 0], [1.5, 1]],
      counter: [[0, 1.5], [1.5, 1], [1, -1.5], [-2, 0], null, [1.5, 1]],
      heavy: [[0, 1.5], [1.5, 1], [-1, -1.5], [-2, 0], null, [2, 0]],
      combo2: [[-3.5, 0], [2.5, 0], null, [1.5, -1], null, [3, -1]],
      combo3: [[-2, -1], [-2, -0.5], [-2, 0], [-2, 0], null, [-2, -1]],
      jump: [null, null, null, null, null, [1.5, 1]],
      stow: [[-3, 0], [3, -0.5]],
      draw: [null, null, null, null, [-4, 0], [-3, 0]],
    },
    fps: {
      idle: [[-9, 13], [-8, 11], [-8, 11], [-8, 12], [-9, 13], [-9, 12]],
      move: [[-8, 13], [-8, 12], [-9, 13], [-9, 13], [-8, 12], [-8, 13]],
      attack: [[-10, 9], [-8, 12], [-10, 11], [-10, 8], [5, 10], [10, 9]],
      hurt: [[-8, 13], [-5, 11], null, [-8, 13], [-8, 13], [-8, 13]],
      guard: [[-8, 12], [-8, 12], [-8, 12], [-7, 12], [-7, 12], [-7, 12]],
      dodge: [[-8, 12], [-8, 12], [-6, 12], [-6, 12], [-7, 12], [-8, 12]],
      parry: [[-7, 12], [-7, 11], [-6, 10], [-5, 10], [-7, 11], [-8, 12]],
      counter: [[-6, 11], [-7, 8], [-8, 11], [-8, 11], [-8, 11], [-8, 11]],
      heavy: [[-8, 12], [-8, 12], [-7, 12], [-9, 10], [-9, 9], [-8, 12]],
      combo2: [[-7, 9], [-7, 9], [-8, 10], [-7, 10], [-8, 10], [-8, 11]],
      combo3: [[-5, 10], [-6, 15], [-3, 6], [-3, 5], [-9, 11], [-6, 10]],
      stagger: [[-6, 10], null, null, null, null, [-7, 10]],
      stow: [[-9, 13], [-6, 13]],
      draw: [null, null, null, null, [-8, 12], [-8, 12]],
    },
  };
  const AKIO_TWO_HANDED = new Set(["katana", "heavy", "polearm", "staff"]);
  // Écart mesuré entre l'axe du manche et celui de la silhouette entière.
  const AKIO_SHAFT_TILT = { masakari: -0.135, ono: -0.083, odachi: 0.12, tachi: 0.097 };

  // Après le lâcher de la main d'appui, passer les hampes par-dessus
  // l'épaule, rabattre les armes courtes au poignet et ramener les chaînes.
  // Même prise pour un geste inversé en cours de changement d'arme.
  function swapGrip(rig, step, fps) {
    if (step < 2 || step > 4) return rig;
    const family = weaponFamilyKey(heldMeleeWeapon());
    const t = (step - 1) / 3;
    if (family === "polearm" || family === "staff" || family === "heavy") {
      const shoulder = family === "heavy" ? 0.55 : 0.95;
      return { ...rig, angle: rig.angle + t * shoulder, scale: fps ? 1 : Math.max(rig.scale, 1 - t * 0.3) };
    }
    if (family === "shortBlade" || family === "fan") {
      return { ...rig, angle: rig.angle - t * (family === "fan" ? 1.15 : 0.78) };
    }
    return rig;
  }

  function akioGripCorrection(view, animation, frame, shaft) {
    const support = AKIO_SUPPORT[view][animation]?.[frame];
    if (!support) return 0;
    const [dx, dy] = support;
    // Le manche peut traverser la paume des deux côtés du point de
    // montage. Ne tourner que de l'angle nécessaire pour toucher la prise.
    const distance = Math.hypot(dx, dy);
    // Pendant l'esquive de profil les poings sont bien séparés, le bois
    // doit passer au creux du second poing et non longer ses jointures.
    const radius = view === "fps" ? 5.5 : distance > 5 ? 0.6 : 2;
    if (distance <= radius) return 0;
    const limit = Math.asin(radius / distance);
    const delta = Math.atan2(dy, dx) - shaft;
    const turn = 0.5 * normalizeAngle(2 * delta);
    return turn - clamp(turn, -limit, limit);
  }

  function playerFrameWeaponRig(animation, frame, view = "side") {
    const playerEntry = playerRosterEntry();
    const action = playerEntry?.actions?.[view]?.[animation];
    const rig = action ? action.frames[frame] : weaponRigFrame(
      view === "fps" ? playerEntry?.fpsWeaponRig : playerEntry?.weaponRig,
      animation,
      frame,
    );
    // Garder les jambes en mouvement pendant un changement en course ou
    // en saut. La poignée reste sur le poing de la pose effectivement lue.
    const swap = game.weaponSwap;
    const moving = view === "side" && ["move", "sprint", "jump"].includes(animation);
    const pose = moving && swap?.phase && timedPlayerPose(swap.phase, swap.remaining, WEAPON_PHASE_DURATION);
    const gesture = pose && playerEntry?.actions?.side?.[pose.animation]?.frames[pose.frame];
    if (!rig) return rig;
    const width = view === "fps" ? FPS_VIEWMODEL_RECT.width : 96;
    const height = view === "fps" ? FPS_VIEWMODEL_RECT.height : 80;
    const grip = !action && AKIO_GRIPS[view]?.[animation]?.[frame];
    const primaryHand = grip ? [grip[0] / width, grip[1] / height] : rig.primaryHand;
    const support = AKIO_SUPPORT[view][animation]?.[frame];
    // L'ancien repère de la main libre appartient à une autre planche.
    const secondaryHand = support
      ? [primaryHand[0] + support[0] / width, primaryHand[1] + support[1] / height] : null;
    const phase = pose?.animation || animation;
    let gripRig = gesture || rig;
    if (phase === "stow" || phase === "draw") {
      const index = pose?.frame ?? frame;
      gripRig = swapGrip(gripRig, phase === "stow" ? index : 5 - index, view === "fps");
    }
    return { ...gripRig, primaryHand, secondaryHand };
  }

  function weaponLayerForFrame(entry, rig, view = "side") {
    if (["behind-body", "front-body", "hidden"].includes(rig?.layer)) {
      return rig.layer;
    }
    const declaredOrder = view === "fps"
      ? entry?.fpsRenderOrder
      : entry?.weaponRenderOrder;
    if (Array.isArray(declaredOrder)) {
      return declaredOrder.indexOf("weapon") <= declaredOrder.indexOf("body")
        ? "behind-body"
        : "front-body";
    }
    return "front-body";
  }

  function playerWeaponPoseOffset(weapon, view) {
    const family = weaponFamilyKey(weapon);
    return PLAYER_WEAPON_POSE_OFFSETS[view]?.[family] || 0;
  }

  function normalizedWeaponRotation(image, weapon, view) {
    // L'axe principal d'un bitmap ne distingue pas la pointe du pommeau.
    const reverse = ["kunai", "bo-shuriken"].includes(weapon.id);
    const sourceRotation = weaponVisualMetrics(image).sourceRotation || 0;
    return (reverse ? Math.PI : 0) - sourceRotation + playerWeaponPoseOffset(weapon, view);
  }


  // Prises dans les PNG complets. Pour les silhouettes asymétriques, l'axe
  // du manche diffère de l'axe principal de tous les pixels (chaîne, arc…).
  const ENEMY_WEAPON_GRIPS = {
    // Pour les armes de géants, taille rapportée à la hauteur du corps
    // et partie visible sous la prise à l'inclinaison de garde.
    "metro-car-door": { anchor: [0.905, 0.504], angle: 0, size: 0.58, below: 0.2, guard: -0.41 },
    "poutre-massue-kurogane": { anchor: [0.145, 0.85], angle: -0.83, size: 0.69, below: 0.13, guard: -0.2 },
    "belier-bambou-take-mori": { anchor: [0.625, 0.38], angle: -0.82, size: 0.63, below: 0.2, guard: -0.11 },
    "marteau-carriere-ganseki": { anchor: [0.151, 0.825], angle: -1.06, size: 0.7, below: 0.19, guard: -0.32 },
    "nodachi-geant-yomi": { angle: -0.738, size: 0.77, below: 0.14, guard: -0.2 },
    "chaines-menottes-nuno": { anchor: [0.81, 0.478], angle: 0 },
    "ancre-riviere-numa": { anchor: [0.631, 0.411], angle: -0.9, size: 0.56, below: 0.35, guard: -0.49 },
    "fleau-cloche-enjin": { anchor: [0.795, 0.755], angle: 0, size: 0.59, below: 0.24, guard: -0.12 },
    "encensoir-spores-kinoko": { anchor: [0.68, 0.06], angle: 0, hanging: true, scale: 0.5, size: 0.3, below: 0.95, guard: 0 },
    "kikuchi-yari": { anchor: [0.227, 0.771] },
    "kama-yari": { anchor: [0.24, 0.756] },
    "su-yari": { anchor: [0.24, 0.753] },
    "naginata-lourde": { anchor: [0.188, 0.822] },
    ono: { anchor: [0.25, 0.718] },
    masakari: { anchor: [0.24, 0.717] },
    otsuchi: { anchor: [0.30, 0.696] },
    bajozutsu: { anchor: [0.112, 0.696], angle: 0, scale: 0.6 },
    "tanegashima-teppo": { anchor: [0.22, 0.445], angle: 0 },
    chigiriki: { anchor: [0.34, 0.573], angle: -0.81 },
    kusarigama: { angle: -1.28, scale: 0.78, floorDepth: 0.82 },
    "jumonji-yari": { floorDepth: 0.17 },
    manrikigusari: { anchor: [0.5, 0.06], angle: 0, hanging: true },
    uchine: { anchor: [0.245, 0.496], angle: -0.37 },
    "yumi-daikyu": { angle: 0, upright: true, scale: 1.18 },
  };

  function enemyWeaponAnchor(image, enemy, kind) {
    if (Array.isArray(enemy.weaponAsset?.enemyAnchor)) {
      return enemy.weaponAsset.enemyAnchor;
    }
    const grip = ENEMY_WEAPON_GRIPS[enemy.weaponAsset?.id];
    if (grip?.anchor) return grip.anchor;
    if (Array.isArray(enemy.weaponAsset?.anchor)) {
      return enemy.weaponAsset.anchor;
    }
    const presentation = ENEMY_WEAPON_PRESENTATION[kind]
      || ENEMY_WEAPON_PRESENTATION.blade;
    const sourceRotation = weaponVisualMetrics(image).sourceRotation || 0;
    if (kind === "fan" || kind === "guard") return presentation.anchor;
    if (Math.abs(sourceRotation) > 0.28) {
      return sourceRotation < 0 ? [0.13, 0.86] : [0.13, 0.14];
    }
    return kind === "short" ? [0.16, 0.52] : [0.13, 0.52];
  }

  function drawWeaponGripOverlay(spriteSize, fps, kind) {
    if (kind === "guard") return;
    const size = Math.max(2, Math.round(spriteSize * (fps ? 0.018 : 0.042)));
    ctx.fillStyle = "#221820";
    ctx.fillRect(-Math.ceil(size * 0.65), -Math.ceil(size * 0.48), size, size);
    ctx.fillStyle = "#8f5f45";
    ctx.fillRect(-Math.ceil(size * 0.25), -Math.ceil(size * 0.2), size, Math.max(1, size - 1));
  }

  function drawNunoCuffs(weapon, dimensions, primary, secondary, view, animation, frame) {
    const h = dimensions.height;
    const dx = (secondary[0] - primary[0]) * dimensions.width;
    const dy = (secondary[1] - primary[1]) * h;
    const profile = view === "side" || view === "left" || view === "right";
    const rear = view.startsWith("back");
    const size = h * (profile ? 0.19 : rear ? 0.16 : 0.21);
    // Chaîne souple entre les deux fers, derrière le corps dans les vues
    // de dos. La flèche de la courbe reste limitée par le sol.
    if (!rear && (dx || dy)) {
      const clearance = (1 - Math.max(primary[1], secondary[1])) * h;
      const sag = Math.max(0, Math.min(h * 0.18, clearance - size * 0.2));
      const links = Math.max(3, Math.round(Math.hypot(dx, dy, 2 * sag) / (size * 0.23)));
      for (let i = 0; i < links; i++) {
        const t = (i + 0.5) / links;
        const x = t * dx, y = t * dy + 4 * t * (1 - t) * sag;
        const angle = Math.atan2(dy + 4 * (1 - 2 * t) * sag, dx);
        ctx.beginPath();
        ctx.ellipse(x, y, size * 0.18, size * (i % 2 ? 0.07 : 0.025), angle, 0, Math.PI * 2);
        ctx.strokeStyle = "#19151b";
        ctx.lineWidth = size * 0.11;
        ctx.stroke();
        ctx.strokeStyle = i % 2 ? "#716b69" : "#b7ad9f";
        ctx.lineWidth = size * 0.04;
        ctx.stroke();
      }
    }
    // Seulement la paroi avant des deux anneaux du PNG 309 × 201, pour
    // laisser passer les avant-bras dans l'ouverture.
    const reach = profile && animation === "move" && frame > 0;
    const crossed = animation === "hurt" && frame < 4;
    const facing = view.endsWith("right") ? -1 : 1;
    function cuff(x, y, back) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(facing * (crossed ? 1.15 : reach ? 0.84 : back ? 0.2 : profile ? 0.21 : -0.13));
      drawWeaponImage(weapon, {
        crop: back ? [5, 50, 121, 51] : [175, 65, 128, 52],
        anchorSpace: "crop", anchor: [0.5, 0.5],
        maxDimension: size * (back && profile ? 0.65 : 1),
      });
      ctx.restore();
    }
    if (dx || dy) cuff(dx, dy, true);
    cuff(0, 0, false);
  }

  // Le joug traverse le garrot. La moitié éloignée passe derrière le bœuf,
  // la moitié proche s'appuie sur le cordage. Les lames restent verticales
  // quand la traverse se raccourcit en perspective.
  function drawAkaUshiYoke(weapon, neck, dimensions, view, animation, frame, behind) {
    const pose = neck?.animations?.[animation]?.[frame % 6];
    if (!pose?.scale) return;
    const [x, y] = neck.directionalAnchors?.[view]?.[animation]?.[frame % 6] || pose.anchor;
    const h = dimensions.height;
    const unit = h * pose.scale / 416;
    ctx.save();
    if (view.endsWith("right")) ctx.scale(-1, 1);
    ctx.translate((x - 0.5) * dimensions.width, (y - 1) * h);
    ctx.scale(unit, unit);
    if (view === "side" || view === "left" || view === "right") {
      // De profil, on ne voit que la ferrure de bout, sa lame et l'anneau.
      // L'autre extrémité est entièrement occultée par l'encolure.
      ctx.rotate((y - 0.16) * 1.6);
      ctx.drawImage(weapon, 238, 50, 93, 140, -16, -24, 40, 140);
      ctx.drawImage(weapon, 321, 19, 95, 237, 17, -28, 79, 237);
      ctx.drawImage(weapon, 326, 46, 9, 63, -21, -28, 15, 70);
    } else if (view === "front" || view === "back") {
      // La tête masque la mortaise centrale. De dos, le corps entier
      // occulte la traverse, seules ses extrémités peuvent dépasser.
      if (behind || view === "back") {
        ctx.drawImage(weapon, 0, 0, 416, 256, -225, -80, 450, 256);
      } else {
        for (const sign of [-1, 1]) {
          ctx.save();
          ctx.scale(sign, 1);
          ctx.drawImage(weapon, 292, 0, 124, 256, 91, -80, 134, 256);
          ctx.restore();
        }
      }
    } else {
      // En trois quarts, le côté proche change entre l'avant et l'arrière.
      // L'inclinaison porte sur le bois, les deux fers pendent sous l'axe.
      if (view.startsWith("back") !== behind) ctx.scale(-1, 1);
      ctx.translate(0, 18);
      const rise = behind ? -0.10 : 0.32;
      const span = behind ? 0.70 : 0.85;
      ctx.save();
      ctx.transform(span, rise, 0, 1, 0, 0);
      ctx.drawImage(weapon, 208, 49, 126, 141, 0, -26, 126, 141);
      ctx.restore();
      ctx.drawImage(weapon, 321, 19, 95, 237, 113 * span, 115 * rise - 56, 95 * span, 237);
      // Fermer la coupe de la traverse avec la ligature rouge du modèle.
      if (!behind) ctx.drawImage(weapon, 326, 46, 9, 63, -7, -29, 15, 62);
    }
    ctx.restore();
  }

  // Caler l'axe du manche sur les deux poignets une fois le cadre du
  // corps arrondi. Le raccourci dépend de leur écart, sans étirer le PNG
  // de profil ni retourner la lame quand la main avant change de côté.
  function enemySupportPose(rig, id, weapon, anchor, size, dimensions) {
    const span = WEAPON_GRIP_SPANS[id];
    if (!span) return null;
    const [x0, y0, x1, y1] = span;
    const sx = x1 - x0, sy = y1 - y0;
    const length = Math.hypot(sx, sy);
    const bounds = opaqueBoundsForImage(weapon);
    const available = length * size / Math.max(bounds.w, bounds.h);
    const dx = (rig.supportHand[0] - rig.primaryHand[0]) * dimensions.width;
    const dy = (rig.supportHand[1] - rig.primaryHand[1]) * dimensions.height;
    const distance = Math.hypot(dx, dy);
    const limit = rig.reach === 1 ? 1 : rig.reach < 0.8 ? 0.74 : 0.94;
    if (distance > available * limit) return null;
    const reach = Math.max(rig.reach, distance / available);
    const separation = distance / (available * reach);
    const forward = dx * rig.facing > 0;
    // Glisser le manche entre les deux poings dans la seule zone de
    // prise. Le point naturel du PNG reste prioritaire s'il convient.
    const home = ((anchor[0] * weapon.naturalWidth - x0) * sx
      + (anchor[1] * weapon.naturalHeight - y0) * sy) / (length * length);
    const t = forward ? clamp(home, 0, 1 - separation) : clamp(home, separation, 1);
    return {
      dx, dy, reach, sourceFacing: Math.sign(sx),
      pitch: Math.atan2(forward ? dy : -dy, Math.abs(dx)),
      angle: Math.atan2(sx > 0 ? sy : -sy, Math.abs(sx)),
      anchor: [(x0 + t * sx) / weapon.naturalWidth, (y0 + t * sy) / weapon.naturalHeight],
    };
  }

  function drawEnemyWeapon(enemy, animation, spriteDimensions, fps = false, frame = 0, behind = false) {
    const detachablePart = enemy.massiveProfile?.detachableParts
      ?.find((part) => part.separateSprite);
    const detachableId = detachablePart?.weaponId;
    if (
      fps
      && ["front", "back"].includes(enemy?.viewDirection)
      && !enemy?.modularEntry?.fpsWeaponRig?.directions?.[enemy.viewDirection]
    ) {
      // Les billboards historiques ne possèdent pas encore de vraies mains
      // dessinées de face/dos. Une arme centrée arbitrairement flotte devant
      // le torse ; on la masque donc dans ces deux directions jusqu'à ce
      // qu'une planche directionnelle authorée fournisse un socket fiable.
      return false;
    }
    if (
      isMassiveEnemy(enemy)
      && enemy.detachablePartAttached === false
      && (!detachableId || enemy.weaponAsset?.id === detachableId)
    ) return;
    const weapon = weaponBitmapForEnemy(enemy);
    if (!bitmapReady(weapon)) return;
    const dimensions = typeof spriteDimensions === "number"
      ? { width: spriteDimensions, height: spriteDimensions }
      : {
          width: Math.max(1, Number(spriteDimensions?.width) || 1),
          height: Math.max(1, Number(spriteDimensions?.height) || 1),
        };
    if (enemy.weaponAsset?.id === AKA_USHI_YOKE) {
      drawAkaUshiYoke(weapon, enemy.modularEntry?.attachmentRigs?.neckRig, dimensions,
        fps ? enemy.viewDirection : "side", animation, frame, behind);
      return;
    }
    const spriteSize = dimensions.height;
    const context = fps ? "fps" : "side";
    const mount = WEAPON_MOUNTS[context][animation] || WEAPON_MOUNTS[context].idle;
    const attachmentRig = !fps && detachablePart?.attachPoint
      ? enemy.modularEntry?.attachmentRigs?.[detachablePart.attachPoint]
        ?.animations?.[animation]?.[frame % 6]
      : null;
    const rig = attachmentRig || enemyWeaponRig(enemy, animation, frame, fps);
    if (rig?.layer === "hidden" || rig?.scale <= 0) return;
    const kind = weaponKind(enemy.weaponAsset);
    const grip = ENEMY_WEAPON_GRIPS[enemy.weaponAsset?.id];
    const presentation = ENEMY_WEAPON_PRESENTATION[kind]
      || ENEMY_WEAPON_PRESENTATION.blade;
    const directionProfile = fps
      ? (ENEMY_FPS_DIRECTIONAL_WEAPON[enemy.viewDirection]
        || ENEMY_FPS_DIRECTIONAL_WEAPON.left)
      : { x: 0, y: 0, rotation: 0, scale: 1 };
    let rigPrimary = attachmentRig?.anchor || rig?.primaryHand;
    let rigSecondary = rig?.secondaryHand;
    if (rigPrimary && rigSecondary && spriteDimensions?.croppedSet) {
      // Les mains sont repérées avant le recadrage des géants.
      const set = spriteDimensions.croppedSet;
      const crop = opaqueAnimationFrameBounds(set, animation, frame);
      if (crop) {
        const image = set[animation];
        const start = Math.round(frame * image.naturalWidth / 6);
        const width = Math.round((frame + 1) * image.naturalWidth / 6) - start;
        const project = ([x, y]) => [
          (x * width + start - crop.x) / crop.w,
          (y * image.naturalHeight - crop.y) / crop.h,
        ];
        rigPrimary = project(rigPrimary);
        rigSecondary = project(rigSecondary);
      }
    }
    const mountX = rigPrimary
      ? (rigPrimary[0] - 0.5) * dimensions.width / spriteSize
      : mount.x + directionProfile.x;
    const mountY = rigPrimary
      ? rigPrimary[1] - 1
      : mount.y + directionProfile.y;
    const mountScale = rig
      ? rig.scale * (fps ? 0.56 : 1)
      : mount.scale * directionProfile.scale;
    const fixed = attachmentRig;
    // Les profils ont moins de marge transparente que les diagonales.
    // Recaler la main dans la cellule corrigée, mais mesurer la lame à
    // distance de caméra égale, avant la correction du cadre latéral.
    let maxDimension = (spriteDimensions?.weaponHeight ?? spriteSize) * mountScale
      * (fixed ? 1 : grip?.scale ?? presentation.scale);
    let anchor = enemyWeaponAnchor(weapon, enemy, kind);
    const fighterGrip = !fixed && rig?.fighterSize;
    if (fighterGrip) maxDimension = (spriteDimensions?.weaponHeight ?? spriteSize) * fighterGrip;
    const support = fighterGrip && rig.supportHand
      ? enemySupportPose(rig, enemy.weaponAsset.id, weapon, anchor, maxDimension, dimensions)
      : null;
    if (support) anchor = support.anchor;
    const giantGrip = !fixed && !fighterGrip && rig?.reach && grip?.size;
    if (giantGrip) {
      maxDimension = spriteSize * Math.min(grip.size, Math.max(0.01, -mountY) / grip.below);
    }
    if (grip?.hanging || grip?.upright) {
      // L'encensoir pend au maillon supérieur. Comme la branche basse du
      // yumi, il doit rester au-dessus des pieds, même en garde basse.
      const clearance = spriteSize * (-mountY - (fps || spriteDimensions?.croppedSet ? 0 : 0.06));
      maxDimension = Math.min(maxDimension, Math.max(1, clearance) / (1 - anchor[1]));
    }
    const attacking = animation === "attack";
    const attackPhase = attacking
      ? clamp(1 - enemy.attack / Math.max(0.01, enemy.attackDuration || 0.68), 0, 1)
      : 0;
    const frameNudge = rig
      ? 0
      : ([0, -0.018, -0.01, 0.012, 0.018, 0][frame % 6] || 0);
    ctx.save();
    ctx.translate(
      spriteSize * (mountX + frameNudge),
      spriteSize * (mountY + (fps ? frameNudge * 0.35 : -frameNudge * 0.4)),
    );
    const defaultRotation = Number.isFinite(enemy.weaponAsset?.defaultRotation)
      ? enemy.weaponAsset.defaultRotation * Math.PI / 180
      : 0;
    const upright = grip?.upright || grip?.hanging || kind === "fan";
    const sourceRotation = support?.angle ?? grip?.angle ?? (upright ? 0 : weaponVisualMetrics(weapon).sourceRotation);
    if (!fixed && rig?.cuffs) {
      drawNunoCuffs(weapon, dimensions, rigPrimary, rigSecondary, fps ? enemy.viewDirection : "side", animation, frame);
      ctx.restore();
      return;
    }
    if (fixed) {
      ctx.rotate(attachmentRig.angle);
    } else if (rig?.shell) {
      ctx.scale(rig.shell.facing, 1);
      ctx.rotate(rig.shell.tilt);
      ctx.scale(1, rig.shell.axial ? 0.34 : 0.66);
      ctx.rotate(1.02 + (rig.shell.axial ? (enemy.viewDirection === "front" ? -1 : 1) * Math.PI / 2 : 0));
      maxDimension = dimensions.width * rig.shell.width;
    } else if (rigPrimary && rigSecondary) {
      // Les mains s'inversent entre repos et attaque. La direction de la
      // lame vient de la vue, son inclinaison de la ligne des poignets.
      const direction = fps && enemy.modularEntry?.fpsDirections?.[enemy.viewDirection]
        ? enemy.viewDirection : "left";
      const facing = rig.facing ?? (direction.endsWith("left") ? -1 : 1);
      const dx = (rigPrimary[0] - rigSecondary[0]) * dimensions.width;
      const dy = (rigPrimary[1] - rigSecondary[1]) * dimensions.height;
      const pitch = support?.pitch ?? rig.pitch ?? Math.atan2(
        dy * (dx * facing < 0 ? -1 : 1),
        Math.max(Math.abs(dx), spriteSize * 0.14),
      );
      const sourceFacing = support?.sourceFacing ?? (!grip?.upright && anchor[0] > 0.6 ? -1 : 1);
      if ((giantGrip || fighterGrip) && rig.layer === "front-body" && !upright) {
        // Le gant de la planche recouvre le manche. Laisser visible sa
        // partie centrale, sans déplacer le point de contact de l'arme.
        ctx.beginPath();
        ctx.rect(-spriteSize, -spriteSize, 2 * spriteSize, 2 * spriteSize);
        if (support) {
          // Chaque zone est mesurée dans la partie opaque du gant.
          // Deux sous-chemins distincts gardent le bois entre les poings.
          const unitX = dimensions.width / 96, unitY = dimensions.height / 128;
          const [near, far] = rig.fingerRadii;
          ctx.moveTo(near * unitX, 0);
          ctx.ellipse(0, 0, near * unitX, near * unitY, 0, 0, Math.PI * 2);
          ctx.moveTo(support.dx + far * unitX, support.dy);
          ctx.ellipse(support.dx, support.dy, far * unitX, far * unitY, 0, 0, Math.PI * 2);
        } else {
          const radius = spriteSize * (fighterGrip ? (fps ? 0.014 : 0.019) : 0.028);
          ctx.moveTo(radius, 0);
          ctx.ellipse(0, 0, radius, radius * 1.18, 0, 0, Math.PI * 2);
        }
        ctx.clip("evenodd");
      }
      ctx.scale(facing, 1);
      if (fighterGrip) {
        if (grip?.floorDepth && !support) {
          // En glissade, la chaîne et le fer transversal de la lance se
          // couchent au sol. Conserver la portée et le contact du poing.
          const clearance = (-mountY - (fps ? 0 : 0.06)) * spriteSize;
          ctx.scale(1, clamp(clearance / (maxDimension * grip.floorDepth), 0.04, 1));
        }
        ctx.rotate(pitch);
        ctx.scale(support?.reach ?? rig.reach, 1);
      } else if (giantGrip) {
        const swing = attacking && !upright && mountY < -0.36 ? [-0.08, -0.32, -0.44, 0.09, 0.1, 0][frame % 6] : 0;
        ctx.rotate(grip.guard + swing);
        ctx.scale(rig.reach, 1);
      } else {
        ctx.rotate(clamp(pitch + presentation.rotation, upright ? -0.18 : -0.8, upright ? 0.18 : 0.28));
      }
      ctx.scale(sourceFacing, 1);
      ctx.rotate(defaultRotation - sourceRotation);
    } else {
      ctx.rotate(defaultRotation - sourceRotation + mount.rotation
        + presentation.rotation + directionProfile.rotation
        + (attacking ? attackPhase * mount.arc : 0));
    }
    drawWeaponImage(weapon, { anchor, maxDimension });
    if (!rig?.shell && !giantGrip && !fighterGrip) drawWeaponGripOverlay(spriteSize, fps, kind);
    ctx.restore();
  }

  function playerWeaponMeta(weapon) {
    const katanaIndex = KATANA_IDS.indexOf(weapon?.id);
    const legacyMeta = katanaIndex >= 0
      ? KATANA_WEAPON_META[katanaIndex]
      : null;
    const profile = weaponRenderProfile(weapon);
    const declaredAnchor = weapon?.anchor
      || weapon?.sprites?.anchor
      || weapon?.render?.anchor
      || weapon?.views?.side?.anchor;
    return {
      anchor: Array.isArray(declaredAnchor)
        ? declaredAnchor
        : (legacyMeta?.anchor || [0.24, 0.56]),
      sideRotation: legacyMeta
        ? legacyMeta.sideRotation - KATANA_WEAPON_META[0].sideRotation
        : (profile.sideRotation || 0),
      fpsRotation: legacyMeta
        ? legacyMeta.fpsRotation - KATANA_WEAPON_META[0].fpsRotation
        : (profile.fpsRotation || 0),
      profile,
    };
  }

  function flexibleComponentParts(weapon, view) {
    const entries = componentEntriesForWeapon(weapon, view);
    if (!entries.length) return null;
    const roleOf = (entry) => `${entry.role || ""}${entry.id || ""}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase();
    const link = entries.find((entry) => /link|maillon|segment|cord|rope|chaine/.test(roleOf(entry)));
    const terminal = entries.find((entry) =>
      /weightb|handleb|poigneeb|ring|anneau|terminal|striking|projectile/.test(roleOf(entry)))
      || entries.find((entry) => /weight|fundo/.test(roleOf(entry)));
    const main = entries.find((entry) =>
      entry !== link
      && entry !== terminal
      && /main|blade|lame|sickle|kama|kunai|handlea|poigneea|weighta|grip|staff|haft|handle/.test(roleOf(entry)))
      || entries.find((entry) => entry !== link && entry !== terminal);
    if (!main || !link || !terminal) return null;
    return { main, link, terminal };
  }

  function drawRepeatedFlexibleLink(image, start, control, end, size) {
    const span = Math.max(
      Math.hypot(control.x - start.x, control.y - start.y),
      Math.hypot(end.x - control.x, end.y - control.y),
    );
    // Le maillon est vertical dans le fichier. Même sur le tronçon le plus
    // rapide de la courbe, deux œillets successifs doivent se chevaucher.
    const segments = Math.max(1, Math.ceil(2 * span / (size * 0.7)));
    for (let index = 0; index < segments; index += 1) {
      const t = (index + 0.5) / segments;
      const mt = 1 - t;
      const x = mt * mt * start.x + 2 * mt * t * control.x + t * t * end.x;
      const y = mt * mt * start.y + 2 * mt * t * control.y + t * t * end.y;
      const dx = mt * (control.x - start.x) + t * (end.x - control.x);
      const dy = mt * (control.y - start.y) + t * (end.y - control.y);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
      drawWeaponImage(image, { anchor: [0.5, 0.5], maxDimension: size });
      ctx.restore();
    }
  }

  function drawFlexiblePlayerWeapon(weapon, view, animation, scale, rotation, mountY) {
    const parts = flexibleComponentParts(weapon, view)
      || flexibleComponentParts(weapon, "side");
    if (!parts?.main.socket) return false;
    const mainImage = playerComponentBitmap(parts.main);
    const linkImage = playerComponentBitmap(parts.link);
    const terminalImage = playerComponentBitmap(parts.terminal);
    const partsReady = [mainImage, linkImage, terminalImage].map(bitmapReady);
    if (!partsReady.every(Boolean)) return false;

    const { main, terminal } = parts;
    const fps = view === "fps";
    const unit = (fps ? 4.8 : 1) * scale;
    const size = main.size * unit;
    const angle = rotation - main.axis;
    const bounds = opaqueBoundsForImage(mainImage);
    const ratio = size / Math.max(bounds?.w || mainImage.naturalWidth, bounds?.h || mainImage.naturalHeight);
    const dx = (main.socket[0] - main.anchor[0]) * mainImage.naturalWidth * ratio;
    const dy = (main.socket[1] - main.anchor[1]) * mainImage.naturalHeight * ratio;
    const start = {
      x: dx * Math.cos(angle) - dy * Math.sin(angle),
      y: dx * Math.sin(angle) + dy * Math.cos(angle),
    };
    const progress = ATTACK_POSES.includes(animation)
      ? clamp(1 - game.attackTimer / Math.max(0.01, game.attackDuration), 0, 1)
      : 0;
    const swing = Math.sin(progress * Math.PI);
    const swap = game.weaponSwap;
    const extension = swap?.phase ? clamp(swap.remaining / WEAPON_PHASE_DURATION, 0, 1) : 1;
    const chain = swap?.phase === "draw" ? 1 - extension : extension;
    const reach = (weapon.id === "nunchaku-ryukyu" ? 7 : 31) * unit * (0.25 + 0.75 * chain);
    // Le poids retombe vers le sol indépendamment de l'angle de la lame.
    const end = {
      x: start.x + reach * (0.32 + swing * 0.68),
      y: start.y + reach * (0.76 - swing),
    };
    if (!fps) end.y = Math.min(end.y, -mountY - terminal.size * unit);
    const control = {
      x: (start.x + end.x) / 2,
      y: (start.y + end.y) / 2 + reach * 0.34 * (1 - swing),
    };

    drawRepeatedFlexibleLink(linkImage, start, control, end, 3.8 * unit);
    ctx.save();
    ctx.rotate(angle);
    drawWeaponImage(mainImage, { anchor: main.anchor, maxDimension: size });
    ctx.restore();
    ctx.save();
    ctx.translate(end.x, end.y);
    ctx.rotate(Math.atan2(end.y - control.y, end.x - control.x) - terminal.axis);
    drawWeaponImage(terminalImage, { anchor: terminal.anchor, maxDimension: terminal.size * unit });
    ctx.restore();
    return true;
  }

  // Balayage entre les deux prises dessinées. Le poignet se déplace avec
  // la lame, même pendant la fente. Aucun historique lié au débit d'images.
  function drawBladeTrail(view, animation, frame, rotation, length, shaft, correction) {
    if (game.settings?.reducedMotion || !game.attackTimer || game.attackSpec?.heldFor != null || frame < 2 || frame > 4
        || !ATTACK_POSES.includes(animation)) return;
    const current = playerFrameWeaponRig(animation, frame, view);
    const previous = playerFrameWeaponRig(animation, frame - 1, view);
    if (!current || !previous) return;
    const fps = view === "fps";
    const dx = (previous.primaryHand[0] - current.primaryHand[0]) * (fps ? FPS_VIEWMODEL_RECT.width : 96);
    const dy = (previous.primaryHand[1] - current.primaryHand[1]) * (fps ? FPS_VIEWMODEL_RECT.height : 80);
    const sweep = normalizeAngle(previous.angle - current.angle);
    const arc = correction === null ? sweep
      : sweep + akioGripCorrection(view, animation, frame - 1, shaft + sweep) - correction;
    const thrust = animation === "combo3";
    if (Math.hypot(dx, dy) + Math.abs(arc) * length < length * 0.14) return;
    ctx.save();
    const alpha = ctx.globalAlpha;
    ctx.strokeStyle = game.attackSpec?.charged ? "#ffc04a" : game.attackSpec?.finisher ? "#ff8860"
      : thrust ? "#ffcf83" : animation === "counter" ? "#8fffea" : "#c0e8ff";
    ctx.lineCap = "round";
    // Une frange effilée en arrière du tranchant. Ne pas recouvrir la main.
    let lastX, lastY;
    for (let i = 12; i >= 0; i--) {
      const t = i / 12;
      const a = rotation + arc * t;
      const reach = length * (0.66 - t * 0.09) * (1 + t * (previous.scale / current.scale - 1));
      const x = t * dx + Math.cos(a) * reach;
      const y = t * dy + Math.sin(a) * reach;
      if (i < 12) {
        ctx.globalAlpha = alpha * (1 - t) * (fps ? 0.32 : 0.62);
        ctx.lineWidth = (fps ? 5 : 1.5) * (1 - t * 0.8);
        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      lastX = x;
      lastY = y;
    }
    ctx.restore();
  }

  function drawHeldWeapon(weapon, image, view, animation, angle, scale, mountX, mountY, frame = 0, redrawHand = false) {
    const fps = view === "fps";
    const meta = playerWeaponMeta(weapon);
    const family = weaponFamilyKey(weapon);
    const rotation = angle + (fps ? meta.fpsRotation : meta.sideRotation);
    const renderScale = scale * (fps ? meta.profile.fpsScale : meta.profile.sideScale);
    ctx.translate(mountX, mountY);
    if (!fps && !redrawHand) {
      // Pendant le clignotement, éviter un second passage translucide.
      ctx.beginPath();
      ctx.rect(-W, -H, 2 * W, 2 * H);
      ctx.moveTo(2.2, 0);
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.clip("evenodd");
    }
    if (family === "flexible" && drawFlexiblePlayerWeapon(
      weapon, view, animation, renderScale, rotation, mountY,
    )) return true;
    if (!bitmapReady(image)) return false;

    let orientation = rotation + normalizedWeaponRotation(image, weapon, view);
    // Au retour de taille, relever les têtes de marteau et de hache
    // avant qu'elles ne touchent le sol sous le poignet abaissé.
    if (!fps && family === "heavy" && animation === "attack" && frame === 5) orientation -= 0.28;
    if (family === "bow") {
      orientation = fps ? 0.12 : 0;
    } else if (family === "firearm") {
      orientation = fps ? Math.atan2(H / 2 - mountY, W / 2 - mountX) : 0;
    } else if (family === "fan") {
      orientation = rotation + Math.PI / 2 - (weapon.id === "tessen-ouvert" ? 0.35 : 0);
    }
    // Une lame diagonale est plus longue que son rectangle englobant.
    const axis = weaponVisualMetrics(image).sourceRotation;
    const shaft = orientation + axis + (AKIO_SHAFT_TILT[weapon.id] || 0);
    const correction = AKIO_TWO_HANDED.has(family)
      ? akioGripCorrection(view, animation, frame, shaft) : null;
    if (correction) orientation += correction;
    let length = (fps ? 268 : 49) * renderScale;
    if (family === "throwing") length = fps ? 75 : 14;
    if (family === "fan") length = fps ? 137 : 27;
    if (weapon.id === "tanto" || weapon.id === "bajozutsu") length = fps ? 115 : 21;
    if (weapon.id === "yumi-hankyu") length = fps ? 201 : 42;
    if (fps && family === "firearm") length = Math.min(length, 166);
    if (["katana", "blade", "shortBlade", "polearm"].includes(family)) {
      drawBladeTrail(view, animation, frame, orientation + axis, length, shaft, correction);
    }
    ctx.rotate(orientation);
    drawWeaponImage(image, {
      anchor: meta.anchor,
      maxDimension: length * Math.max(Math.abs(Math.cos(axis)), Math.abs(Math.sin(axis))),
    });
    return true;
  }

  // Le corps, les doigts et l'arme basculent ensemble. Les manches FPS
  // dépassent le bas de l'écran même à l'angle extrême du recul.
  function applyHitRecoil(fps) {
    const hit = game.recoil;
    if (!hit || game.settings?.reducedMotion) return;
    const t = clamp(1 - game.hurtTimer / PLAYER_HURT_DURATION, 0, 1);
    const force = hit.strength * Math.sin(Math.PI * Math.sqrt(t)) * (1 - t);
    const tilt = force * hit.direction;
    if (fps) {
      ctx.translate(W / 2 + tilt * 64, H + force * 42);
      ctx.rotate(tilt * 0.22);
      ctx.translate(-W / 2, -H);
    } else {
      const p = game.side.player;
      if (!p.grounded) {
        const angle = tilt * p.facing * 0.22;
        // Le pied le plus éloigné du pivot reste au-dessus du sol.
        ctx.translate(0, -Math.abs(Math.sin(angle)) * 27);
        ctx.rotate(angle);
      }
    }
    if (hit.spirit) {
      const scale = fps ? 4 : 1;
      const x = fps ? W / 2 : 0, y = fps ? H - 35 : -27;
      ctx.save();
      const opacity = ctx.globalAlpha * (1 - t);
      for (let i = 0; i < 11; i++) {
        const px = x + Math.sin(i * 3.9 + t * 2) * 28 * scale;
        const py = y - (i * 13 % 15 + t * (28 + (i % 3) * 12)) * scale;
        ctx.fillStyle = i % 2 ? "#cb96ff" : "#62fff0";
        ctx.globalAlpha = opacity * 0.32;
        ctx.fillRect(px - scale, py - scale, 3 * scale, 4 * scale);
        ctx.globalAlpha = opacity;
        ctx.fillRect(px, py, scale, 2 * scale);
        ctx.fillRect(px + Math.sign(tilt) * scale, py - 2 * scale, scale, scale);
      }
      ctx.restore();
    }
  }

  // Paume libre, dans les deux cadres de la planche d'interaction.
  // Dessiner les objets avant les mains pour conserver le contour des doigts.
  const SIDE_PALM = [[4, -33], [18, -30], [24, -26], [21, -19], [12, -36], [4, -33]];
  const FPS_PALM = [[99, 108], [117, 86], [98, 44], [90, 43], [100, 67], [100, 102]];

  function drawFpsContact(frame) {
    const { kind } = game.interaction;
    const t = 1 - game.interactionTimer / PLAYER_INTERACTION_DURATION;
    const [x, y] = FPS_PALM[frame];
    ctx.save();
    ctx.translate(FPS_VIEWMODEL_RECT.x + x, FPS_VIEWMODEL_RECT.y + y);
    ctx.globalAlpha *= Math.min(1, t * 5, (1 - t) * 5);
    if (kind === "echo") {
      // L'autel renvoie une onde rouge au moment du contact.
      const spread = game.settings?.reducedMotion ? 0 : Math.max(0, t - 0.64) * 145;
      ctx.strokeStyle = "#ff646d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 36 + spread, 0, TAU);
      ctx.stroke();
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = "#ffdec1";
      ctx.strokeRect(-19, -19, 38, 38);
    } else {
      const lantern = kind === "lantern";
      const approach = game.settings?.reducedMotion ? 0 : Math.max(0, 1 - 2 * t);
      ctx.translate(23 + approach * 25, (lantern ? 9 : 1) + approach * (lantern ? -64 : 55));
      const scale = (lantern ? 3.2 : 2.4) * (1 - approach * 0.55);
      ctx.scale(scale, scale);
      if (lantern) drawSpiritLantern(false, true);
      else paintPickup("yomiAsh");
    }
    ctx.restore();
  }

  function drawSideContact(p, frame) {
    const item = game.interaction;
    const { kind, carry } = item;
    const t = 1 - game.interactionTimer / PLAYER_INTERACTION_DURATION;
    const [x, y] = carry ? [0, -28] : SIDE_PALM[frame];
    const dx = (item.x - Math.round(p.x) - p.w / 2) * p.facing;
    const dy = item.y - Math.round(p.y) - p.h;
    const still = game.settings?.reducedMotion;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, 5 * (1 - t));
    if (PICKUP_COLORS[kind]) {
      const reach = still ? 1 : Math.min(1, t * 2);
      const arc = 36 * reach * (1 - reach);
      ctx.translate(dx + (x + 3 - dx) * reach, dy + (y + 3 - dy) * reach - arc);
      const size = 1 - reach * (carry ? 0.9 : 0.22);
      ctx.scale(size, size);
      paintPickup(kind);
    } else if (kind === "bell") {
      // Le point haut est le battant de la tour, repéré sur le décor.
      ctx.beginPath();
      ctx.moveTo(dx, dy - 92);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + 6);
      ctx.strokeStyle = "#281320";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = "#ffca6c";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#d54335";
      ctx.fillRect(x - 2, y + 5, 4, 6);
    } else if (kind === "sluice") {
      // Le levier suit le poignet jusqu'au point bas.
      ctx.strokeStyle = "#332432";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 12);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#b49360";
      ctx.stroke();
      ctx.fillStyle = "#332432";
      ctx.fillRect(dx - 3, dy - 15, 6, 6);
      ctx.fillStyle = "#ffca6c";
      ctx.fillRect(dx - 1, dy - 13, 2, 2);
      ctx.fillStyle = "#cb5036";
      ctx.fillRect(x - 3, y - 2, 6, 5);
    } else if (kind === "generator" || kind === "overload" || kind === "memory") {
      const target = kind === "generator" ? dy - 42 : kind === "overload" ? dy - 73 : dy - 34;
      ctx.fillStyle = kind === "overload" ? "#ff8243" : "#6afff7";
      for (let i = 0; i < 6; i++) {
        const u = (i + (still ? 0 : t * 12)) % 6 / 6;
        ctx.fillRect(Math.round(x + (dx - x) * u), Math.round(y + (target - y) * u), 3, 2);
      }
    } else if (kind === "sample") {
      ctx.translate(x + 2, y + 3);
      ctx.scale(0.7, 0.7);
      paintPickup("yomiAsh");
    } else {
      const release = still ? 0 : clamp((t - 0.5) * 3, 0, 1);
      drawOfuda(x + (dx - x) * release, y + (dy - 36 - y) * release, 1);
    }
    ctx.restore();
  }

  function drawChargeSparks(rig, fps) {
    const time = game.attackSpec?.heldFor;
    if (!rig || !game.attackTimer || time == null || time < 0.1) return;
    const [u, v] = rig.primaryHand;
    const charge = Math.min(1, time / CHARGE_TIME);
    ctx.save();
    ctx.translate(fps ? FPS_VIEWMODEL_RECT.x + u * FPS_VIEWMODEL_RECT.width : (u - 0.5) * 96,
      fps ? FPS_VIEWMODEL_RECT.y + v * FPS_VIEWMODEL_RECT.height : (v - 1) * 80);
    if (fps) ctx.scale(3, 3);
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha *= charge;
    fpsPropGlow(0, 0, 18, "#ed8418");
    if (!game.settings?.reducedMotion) {
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628 + time * 2;
        const r = 5 + 14 * ((time * 2 + i * 0.44) % 1);
        ctx.fillStyle = i % 2 ? "#ffc15b" : "#ffffdf";
        ctx.fillRect(Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 2, 1);
      }
    }
    ctx.restore();
  }

  function drawParrySparks(rig, fps) {
    if (!rig || game.counterTimer <= 0 || game.settings?.reducedMotion) return;
    const t = (PLAYER_COUNTER_WINDOW - game.counterTimer) / PLAYER_PARRY_REACTION;
    if (t >= 1) return;
    const [u, v] = rig.primaryHand;
    const size = fps ? 3 : 1;
    ctx.save();
    ctx.translate(fps ? FPS_VIEWMODEL_RECT.x + u * FPS_VIEWMODEL_RECT.width : (u - 0.5) * 96,
      fps ? FPS_VIEWMODEL_RECT.y + v * FPS_VIEWMODEL_RECT.height : (v - 1) * 80);
    ctx.scale(size, size);
    ctx.globalAlpha *= 1 - t;
    for (let i = 0; i < 9; i++) {
      const angle = -2.7 + i * 0.39;
      const radius = 5 + t * (13 + (i * 11) % 17);
      ctx.fillStyle = i % 2 ? "#ffffd6" : "#ffbc60";
      ctx.fillRect(Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius + 8 * t * t), 2, 1);
    }
    ctx.restore();
  }

  function drawPlayerWeapon(animation, frame, drawBody) {
    const firing = game.rangedViewTimer > 0;
    const weapon = firing ? arsenalWeaponById(game.lastRangedWeaponId) : heldMeleeWeapon();
    if (!weapon || (firing && !["bow", "firearm"].includes(weaponFamilyKey(weapon)))) return false;
    const rig = playerFrameWeaponRig(animation, frame, "side");
    if (rig?.layer === "hidden" || rig?.scale <= 0) return false;
    const fallback = SIDE_PLAYER_WEAPON_MOUNTS[animation]?.[frame]
      || SIDE_PLAYER_WEAPON_MOUNTS.idle[0];
    ctx.save();
    const drawn = drawHeldWeapon(
      weapon, playerWeaponBitmap(weapon, "side"), "side", animation,
      rig?.angle ?? fallback[2], rig?.scale ?? fallback[3],
      rig ? (rig.primaryHand[0] - 0.5) * 96 : fallback[0],
      rig ? (rig.primaryHand[1] - 1) * 80 : fallback[1],
      frame, Boolean(drawBody),
    );
    ctx.restore();
    if (drawn && drawBody && rig) {
      // Reprendre les vrais pixels des doigts sans combler les vides
      // entre les phalanges. Le corps et l'arme ont le même miroir.
      const x = (rig.primaryHand[0] - 0.5) * 96;
      const y = (rig.primaryHand[1] - 1) * 80;
      const support = rig.secondaryHand && AKIO_TWO_HANDED.has(weaponFamilyKey(weapon));
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      if (support) {
        const sx = (rig.secondaryHand[0] - 0.5) * 96;
        const sy = (rig.secondaryHand[1] - 1) * 80;
        ctx.moveTo(sx + 2.8, sy);
        ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      }
      ctx.clip();
      drawBody();
      ctx.restore();
    }
    return drawn;
  }

  function drawProceduralHeldWeapon(attacking) {
    ctx.save();
    ctx.translate(attacking ? 6 : -7, attacking ? 13 : 19);
    const progress = attacking ? clamp(1 - game.attackTimer / Math.max(0.01, game.attackDuration), 0, 1) : 0;
    ctx.rotate(attacking ? -1.15 + progress * 1.46 : -0.78);
    ctx.fillStyle = "#a5a7ad";
    ctx.fillRect(0, -1, attacking ? 30 : 25, 2);
    ctx.fillStyle = "#f4e7c3";
    ctx.fillRect(attacking ? 26 : 21, -2, 7, 1);
    ctx.restore();
  }

  function timedPlayerPose(animation, remaining, duration) {
    const progress = clamp(1 - remaining / duration, 0, 0.999);
    return { animation, frame: Math.floor(progress * 6) };
  }

  function playerCombatPose() {
    if (game.health <= 0 || game.status === "dying") {
      return timedPlayerPose("death", game.deathTimer, PLAYER_DEATH_DURATION);
    }
    if (game.dodgeTimer > 0) return timedPlayerPose("dodge", game.dodgeTimer, PLAYER_DODGE_DURATION);
    if (game.guardBroken) {
      return timedPlayerPose("stagger", game.playerStagger, PLAYER_GUARD_BREAK_DURATION);
    }
    if (game.attackTimer > 0) {
      const action = game.attackSpec?.counter || game.attackSpec?.finisher ? "counter" : game.attackKind === "heavy" ? "heavy"
        : (COMBO_POSES[game.attackSpec?.family] || LIGHT_ATTACK_POSES)[(game.attackSpec?.comboStep || 1) - 1];
      const progress = clamp(1 - game.attackTimer / Math.max(0.01, game.attackDuration), 0, 0.999);
      // Les poses 3 et 4 des nouvelles frappes couvrent l'impact. Garder
      // le même instant physique pour toutes les vitesses d'arme.
      const t = action === "attack" ? progress : progress < PLAYER_ATTACK_ACTIVE_AT
        ? 0.5 * progress / PLAYER_ATTACK_ACTIVE_AT
        : 0.5 + 0.5 * (progress - PLAYER_ATTACK_ACTIVE_AT) / (1 - PLAYER_ATTACK_ACTIVE_AT);
      return { animation: action, frame: Math.floor(t * 6) };
    }
    const sinceParry = PLAYER_COUNTER_WINDOW - game.counterTimer;
    if (sinceParry < PLAYER_PARRY_REACTION) {
      return timedPlayerPose("parry", PLAYER_PARRY_REACTION - sinceParry, PLAYER_PARRY_REACTION);
    }
    if (isPlayerGuarding()) {
      // La garde se ferme pendant la fenêtre de parade puis reste en place.
      return timedPlayerPose("guard", game.parryTimer, combatRules().parry);
    }
    if (game.hurtTimer > 0) return timedPlayerPose("hurt", game.hurtTimer, PLAYER_HURT_DURATION);
    if (game.interactionTimer > 0 && !game.interaction.carry) {
      // Tirer une corde, presser une commande ou saisir un objet.
      const { kind } = game.interaction;
      const contact = kind === "bell" || kind === "sluice" ? 0.36
        : kind === "generator" || kind === "overload" || kind === "echo" ? 0.64 : 0.5;
      const t = 1 - game.interactionTimer / PLAYER_INTERACTION_DURATION;
      const progress = t < contact ? t / contact : 1 + (t - contact) / (1 - contact);
      return { animation: "interact", frame: Math.min(5, Math.floor(3 * progress)) };
    }
    const swap = game.weaponSwap;
    if (swap?.phase) {
      const p = game.side.player;
      if (game.mode === "fps" || (p.grounded && !p.landingTimer && Math.abs(p.vx) <= 8)) {
        return timedPlayerPose(swap.phase, swap.remaining, WEAPON_PHASE_DURATION);
      }
    }
    return null;
  }

  function sidePlayerPose(p) {
    if (game.status === "encounter") return { animation: "stow", frame: 5 };
    const combat = playerCombatPose();
    if (combat) return combat;
    if (game.rangedViewTimer > 0) {
      return playerShotPose(arsenalWeaponById(game.lastRangedWeaponId), "side");
    }
    if (p.climb) {
      if (p.climb.age < 0.2) return { animation: "interact", frame: p.climb.age < 0.15 ? 2 : 3 };
      return { animation: "jump", frame: p.climb.age < 0.25 ? 1 : p.climb.age < 0.31 ? 2 : 3 };
    }
    if (!p.grounded) {
      const frame = p.vy < -186 ? 0 : p.vy < -46 ? 1 : p.vy < 46 ? 2 : 3;
      return { animation: "jump", frame };
    }
    if (p.brake > 0) return { animation: "jump", frame: p.brake >= 0.08 ? 4 : 5 };
    if (p.landingTimer > 0) {
      return { animation: "jump", frame: p.landingTimer > PLAYER_LANDING_DURATION / 2 ? 4 : 5 };
    }
    const speed = Math.abs(p.vx);
    if (speed > 8) {
      return { animation: speed > 120 ? "sprint" : "move",
        frame: Math.floor((p.walkDistance || 0) / SIDE_WALK_DISTANCE_PER_FRAME) % 6 };
    }
    return { animation: "idle", frame: Math.floor(game.elapsed / 0.165) % 6 };
  }

  function fpsPlayerPose() {
    const combat = playerCombatPose();
    if (combat) return combat;
    const mission = currentMission();
    if (mission.walking) {
      return { animation: "move", frame: Math.floor(mission.walkDistance / 0.28) % 6 };
    }
    return { animation: "idle", frame: Math.floor(game.elapsed / 0.165) % 6 };
  }

  function displayPlayerPose(set, pose) {
    const { animation } = pose;
    if (bitmapReady(set[animation])) return pose;
    // Conserver l'intention et la prise de l'animation de repli pendant
    // le premier décodage. Une planche ancienne reste utilisable hors ligne.
    const fallback = animation === "sprint" ? "move"
      : ATTACK_POSES.includes(animation) ? "attack"
      : animation === "stagger" ? "hurt"
      : animation === "parry" ? "guard" : "idle";
    if (bitmapLoaded(set[fallback])) return { animation: fallback, frame: fallback === "idle" ? 0 : pose.frame };
    return { animation: availableAnimation(set, animation) || "idle", frame: 0 };
  }

  function drawFpsPlayerBody(pose = fpsPlayerPose()) {
    ensureFpsPlayerAssets();
    if (!modularAnimationReady(bitmapAssets.akioFpsBody, pose.animation)) {
      return false;
    }
    drawAnimationSprite(
      bitmapAssets.akioFpsBody,
      pose.animation,
      pose.frame,
      FPS_VIEWMODEL_RECT.x,
      FPS_VIEWMODEL_RECT.y,
      FPS_VIEWMODEL_RECT.width,
      FPS_VIEWMODEL_RECT.height,
    );
    return true;
  }

  function drawFpsWeaponSprite(image, animation, frame, weapon, behind = false) {
    const rig = playerFrameWeaponRig(animation, frame, "fps");
    if (rig?.layer === "hidden" || rig?.scale <= 0) return true;
    const fallback = FPS_PLAYER_WEAPON_MOUNTS[animation]?.[frame]
      || FPS_PLAYER_WEAPON_MOUNTS.idle[0];
    const [u, v] = rig?.primaryHand ?? fallback;
    const mountX = Math.round(FPS_VIEWMODEL_RECT.x + FPS_VIEWMODEL_RECT.width * u);
    const mountY = Math.round(FPS_VIEWMODEL_RECT.y + FPS_VIEWMODEL_RECT.height * v);
    const alpha = rig ? 1 : fallback[4];
    if (alpha <= 0) return true;
    ctx.save();
    ctx.globalAlpha *= alpha;
    const drawn = drawHeldWeapon(
      weapon, image, "fps", animation,
      (rig?.angle ?? fallback[2]) + FPS_KATANA_HAND_ALIGNMENT, rig?.scale ?? fallback[3],
      mountX, mountY, frame,
    );
    ctx.restore();
    // En gros plan, seules les parties opaques des poings recouvrent le
    // manche. Il reste visible entre les doigts et au-delà des poignets.
    if (drawn && !behind && rig?.layer !== "behind-body") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mountX, mountY, 28, 0, Math.PI * 2);
      ctx.clip();
      drawFpsPlayerBody({ animation, frame });
      ctx.restore();
    }
    return drawn;
  }

  function displayFpsPose(pose) {
    return displayPlayerPose(ensureFpsPlayerAssets(), pose);
  }

  function drawFpsSelectedWeapon() {
    const requested = fpsPlayerPose();
    const pose = displayFpsPose(requested);
    const weapon = heldMeleeWeapon();
    const fpsCandidate = playerWeaponBitmap(weapon, "fps");
    const sideCandidate = playerWeaponBitmap(weapon, "side");
    const selectedFpsWeapon = bitmapReady(fpsCandidate) ? fpsCandidate : sideCandidate;
    if (
      modularAnimationReady(bitmapAssets.akioFpsBody, pose.animation)
      && (bitmapReady(selectedFpsWeapon) || flexibleComponentParts(weapon, "fps"))
    ) {
      const rig = playerFrameWeaponRig(pose.animation, pose.frame, "fps");
      const layer = weaponLayerForFrame(playerRosterEntry(), rig, "fps");
      // À deux mains, les manches passent devant le pommeau. En fin
      // de taille, la lame repasse devant le bras qui vient de pivoter.
      const behind = layer === "behind-body" || (rig?.secondaryHand && AKIO_TWO_HANDED.has(weaponFamilyKey(weapon))
        && !(pose.animation === "attack" && pose.frame >= 4));
      const drawBody = () => drawFpsPlayerBody(pose);
      const drawWeapon = () => drawFpsWeaponSprite(
          selectedFpsWeapon,
          pose.animation,
          pose.frame,
          weapon,
          behind,
        );
      if (pose.animation === "interact" && game.interactionTimer > 0) drawFpsContact(pose.frame);
      if (pose.animation === "hurt") {
        ctx.save();
        applyHitRecoil(true);
      }
      if (requested.animation === "death") {
        drawBody();
      } else if (behind) {
        drawWeapon();
        drawBody();
      } else {
        drawBody();
        if (layer !== "hidden") drawWeapon();
      }
      if (pose.animation === "parry") drawParrySparks(rig, true);
      if (pose.animation === "heavy") drawChargeSparks(rig, true);
      if (pose.animation === "hurt") ctx.restore();
      return true;
    }

    // Compatibilité avec les anciens registres pendant le chargement.
    const fpsWeapon = fpsWeaponSetForWeapon(weaponEntryForCurrentKatana());
    const { animation, frame } = pose;
    if (modularAnimationReady(fpsWeapon, animation)) {
      drawAnimationSprite(fpsWeapon, animation, frame, 80, 40, 480, 320);
      return true;
    }

    if (!bitmapReady(selectedFpsWeapon)) return false;
    const progress = game.attackTimer > 0
      ? clamp(1 - game.attackTimer / Math.max(0.01, game.attackDuration), 0, 1)
      : 0;
    const swing = Math.sin(progress * Math.PI);
    const x = W * 0.76 - swing * 58;
    const y = H * 0.86 - swing * 32;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.18 - swing * 0.35);
    ctx.fillStyle = "#27151b";
    ctx.fillRect(-69, -4, 74, 24);
    ctx.fillStyle = "#b98661";
    ctx.fillRect(-13, -13, 26, 26);
    ctx.restore();
    ctx.save();
    drawHeldWeapon(weapon, selectedFpsWeapon, "fps", animation,
      -0.84 - swing * 0.82 + progress * 0.24, 1, x, y);
    ctx.restore();
    return true;
  }

  function playerShotPose(weapon, view) {
    // Une visée stable évite de balayer le viseur avec le canon pendant
    // les six poses de taille. Seuls les projectiles lancés suivent le geste.
    const family = weaponFamilyKey(weapon || {});
    let frame = 4;
    if (view === "side" && family === "bow") frame = 2;
    if (view === "fps" && family === "throwing") {
      frame = Math.floor(clamp(1 - game.rangedViewTimer / 0.2, 0, 0.999) * 6);
    }
    return { animation: "attack", frame };
  }

  function drawAnimationSprite(animationSet, animation, frame, x, y, width, height) {
    const image = animationSet && animationSet[animation];
    if (!bitmapReady(image)) return false;
    const normalizedFrame = Math.floor(frame % 6);
    const sourceX = Math.round(normalizedFrame * image.naturalWidth / 6);
    const sourceRight = Math.round((normalizedFrame + 1) * image.naturalWidth / 6);
    const frameWidth = sourceRight - sourceX;
    ctx.drawImage(
      image,
      sourceX,
      0,
      frameWidth,
      image.naturalHeight,
      x,
      y,
      width,
      height,
    );
    return true;
  }

  function drawCroppedAnimationSprite(animationSet, animation, frame, x, y, width, height) {
    const image = animationSet && animationSet[animation];
    const bounds = opaqueAnimationFrameBounds(animationSet, animation, frame);
    if (!bitmapReady(image) || !bounds) return false;
    ctx.drawImage(
      image,
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      x,
      y,
      width,
      height,
    );
    return true;
  }

  function drawSamurai2d(p) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const flip = p.facing;
    const blink = !game.settings?.reducedMotion && game.invulnerable > 0
      && !game.dodgeTimer && !game.counterTimer && !game.guardBroken && Math.floor(game.invulnerable * 8) % 2;

    const dying = game.status === "dying" || game.health <= 0;
    const { animation, frame } = displayPlayerPose(bitmapAssets.akioModular, sidePlayerPose(p));
    if (modularAnimationReady(bitmapAssets.akioModular, animation)) {
      ctx.save();
      ctx.translate(x + p.w / 2, y + p.h);
      ctx.scale(flip, 1);
      if (blink) ctx.globalAlpha = 0.55;
      if (animation === "hurt") applyHitRecoil(false);
      const rig = playerFrameWeaponRig(animation, frame, "side");
      const layer = weaponLayerForFrame(playerRosterEntry(), rig, "side");
      const drawBody = () =>
        drawAnimationSprite(bitmapAssets.akioModular, animation, frame, -48, -80, 96, 80);
      if (game.interactionTimer > 0 && (animation === "interact" || game.interaction.carry)) {
        drawSideContact(p, frame);
      }
      if (p.climb || game.status === "encounter") {
        drawBody();
      } else if (!dying && layer === "behind-body") {
        drawPlayerWeapon(animation, frame);
        drawBody();
      } else {
        drawBody();
        if (!dying && layer !== "hidden") drawPlayerWeapon(animation, frame, blink ? null : drawBody);
      }
      if (animation === "parry") drawParrySparks(rig, false);
      if (animation === "heavy") drawChargeSparks(rig, false);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(x + p.w / 2, y);
    ctx.scale(flip, 1);
    if (blink) ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#11131a"; ctx.fillRect(-7, 21, 5, 6); ctx.fillRect(3, 21, 5, 6);
    ctx.fillStyle = "#321921"; ctx.fillRect(-8, 11, 16, 13);
    ctx.fillStyle = "#7d222b"; ctx.fillRect(-10, 12, 4, 10); ctx.fillRect(7, 12, 4, 10);
    ctx.fillStyle = "#b7875c"; ctx.fillRect(-4, 4, 8, 7);
    ctx.fillStyle = "#151820"; ctx.fillRect(-7, 1, 14, 5); ctx.fillRect(-9, 4, 18, 3); ctx.fillRect(-3, -2, 6, 4);
    ctx.fillStyle = "#d5b67c"; ctx.fillRect(3, 7, 2, 1);
    drawProceduralHeldWeapon(game.attackTimer > 0);
    ctx.restore();
  }

  const PLATE_COLORS = {
    lacquer: ["#18111f", "#64252a", "#b14e38", "#efb968"],
    steel: ["#0f1422", "#2e4157", "#778698", "#dce6e6"],
    neon: ["#130e28", "#3f2755", "#9666ab", "#64e8ee"],
  };

  function drawArmorPlate(finish, leg) {
    const [rim, dark, light, rivet] = PLATE_COLORS[finish];
    ctx.fillStyle = rim;
    ctx.fillRect(-6, -5, 12, 9);
    ctx.fillRect(-4, 4, 8, 1);
    for (let i = 0; i < 3; i++) {
      const y = -4 + 3 * i;
      const w = i === 2 ? 4 : 5;
      ctx.fillStyle = dark;
      ctx.fillRect(-w, y, 2 * w, 2);
      ctx.fillStyle = light;
      ctx.fillRect(-w, y, 2 * w - 1, 1);
      ctx.fillStyle = rivet;
      ctx.fillRect(-3, y, 1, 2);
      ctx.fillRect(2, y, 1, 2);
    }
    ctx.fillStyle = rivet;
    if (leg) ctx.fillRect(-1, 2, 2, 2);
    else ctx.fillRect(-5, -5, 10, 1);
  }

  function drawWornArmor(enemy, set, animation, frame, width, height, rear = false) {
    const finish = armorFinish(enemy);
    if (!finish || (enemy.armGuard && enemy.legGuard)) return;
    const bounds = opaqueAnimationFrameBounds(set, animation, frame);
    if (!bounds) return;
    const body = height * bounds.h / set[animation].naturalHeight;
    for (const leg of [false, true]) {
      const anchor = leg ? bounds.thigh : bounds.shoulder;
      if (!anchor || (leg ? enemy.legGuard : enemy.armGuard)) continue;
      const size = Math.min(body * (leg ? 0.135 : 0.16), width * anchor.span * 0.9);
      ctx.save();
      const x = rear ? anchor.rearX : anchor.x;
      ctx.translate(Math.round((x - 0.5) * width), Math.round((anchor.y - 1) * height));
      ctx.scale(size / 12, size / 12);
      drawArmorPlate(finish, leg);
      ctx.restore();
    }
  }

  function armorTravel(piece) {
    if (game.settings?.reducedMotion) return 1;
    const t = clamp((game.elapsed - piece.time) / 0.58, 0, 1);
    return t * (1.35 - t * 0.35);
  }

  function drawLooseArmor(piece, center, ground, scale) {
    const age = game.elapsed - piece.time;
    const t = game.settings?.reducedMotion ? 1 : clamp(age / 0.46, 0, 1);
    const bounce = game.settings?.reducedMotion ? 0 : clamp((age - 0.46) / 0.12, 0, 1);
    const lift = scale * ((1 - t) * ((piece.leg ? 0.35 : 0.64) + 1.2 * t) + bounce * (1 - bounce) * 0.22);
    const size = scale * (piece.leg ? 0.145 : 0.19) / 12;
    const flatten = 1 - 0.61 * t;
    ctx.save();
    ctx.globalAlpha *= clamp(4 - age, 0, 1);
    ctx.translate(center, ground);
    ctx.fillStyle = "rgba(14,7,18,.52)";
    ctx.fillRect(-7 * size, -size, 14 * size, 2 * size);
    ctx.translate(0, -lift - 5 * flatten * size);
    ctx.scale(size, size * flatten);
    ctx.rotate(t * 2 * Math.PI * (piece.leg ? 1 : -1));
    drawArmorPlate(piece.finish, piece.leg);
    ctx.restore();
  }

  function drawGuardNotice(enemy, center, top) {
    const notice = enemy.guardNotice;
    if (!notice || notice.end <= game.elapsed || enemy.attack > 0) return;
    ctx.save();
    ctx.filter = "none";
    ctx.globalAlpha *= Math.min(1, (notice.end - game.elapsed) * 4);
    const x = Math.round(center);
    const y = Math.max(26, Math.round(top) - 7);
    const half = notice.label.length * 3 + 4;
    ctx.fillStyle = "#170f20";
    ctx.fillRect(x - half, y - 7, half * 2, 14);
    ctx.font = "bold 9px monospace";
    ctx.fillStyle = notice.broken ? "#ffe09b" : "#8ce9e2";
    ctx.textAlign = "center";
    ctx.fillText(notice.label, x, y + 3);
    ctx.restore();
  }

  function drawSideWeakPoint(enemy) {
    const rear = enemy.weakPoint.attachTo === "rearLegs";
    const x = Math.round(enemy.x + enemy.w / 2);
    const height = H * (enemy.massiveProfile.renderProfile?.targetHeightRatio || 0.49);
    const y = Math.max(50, Math.round(enemy.y + enemy.h - height - 12));
    ctx.save();
    ctx.fillStyle = "#170f19";
    ctx.fillRect(x - 56, y - 8, 112, 17);
    ctx.fillStyle = "#ffe096";
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText(rear ? "VISER L’ARRIÈRE" : "SANGLES EXPOSÉES", x, y + 3);
    ctx.fillRect(x - 54, y + 6, Math.ceil(108 * enemy.weakPointTimer / (rear ? 0.82 : 1.15)), 2);
    ctx.restore();
  }

  function drawSideBossWindup(enemy) {
    const strike = enemy.bossStrike;
    if (!strike) return;
    const remaining = enemy.attack - enemy.attackDuration * (1 - strike.activeAt);
    if (remaining <= 0) return;
    const center = Math.round(enemy.x + enemy.w / 2);
    const feet = Math.round(enemy.y + enemy.h);
    const width = Math.abs(Math.round(strike.end) - center);
    const imminent = remaining <= combatRules().parry;
    const ink = "#180f1b";
    const accent = imminent ? "#fff3b7" : strike.low ? "#ffae6a" : "#ff7162";
    const label = enemy.signature || (enemy.attackKind === "kick" ? "RUADE"
      : strike.low ? "BALAYAGE" : enemy.attackKind === "charge" ? "CHARGE"
      : enemy.attackKind === "spirit" ? "ONDE" : "FRAPPE");
    ctx.save();
    ctx.translate(center, feet - 3);
    ctx.scale(strike.direction, 1);
    const start = Math.min(width, strike.safe || 0);
    ctx.fillStyle = ink;
    ctx.fillRect(start, -1, width + 1 - start, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(start, 0, width - start, 2);
    if (start) ctx.fillRect(start, -7, 2, 9);
    ctx.fillRect(width - 1, -7, 2, 9);
    if (strike.low) {
      // Les chevrons vers le haut marquent les coups à franchir en sautant.
      for (let x = start + 9; x < width - 5; x += 14) {
        for (let i = -3; i <= 3; i++) ctx.fillRect(x + i, -7 + Math.abs(i), 1, 2);
      }
    }
    ctx.restore();

    // Garder les pointes fixes en mouvement réduit. Le cartouche s'inverse
    // au moment où la parade devient possible, même sans les couleurs.
    const height = isMassiveEnemy(enemy)
      ? H * (enemy.massiveProfile?.renderProfile?.targetHeightRatio || 0.49) : 76;
    const y = Math.max(50, Math.round(feet - height - 12));
    const half = label.length * 3 + 5;
    const gap = half + (game.settings?.reducedMotion ? 4 : 2 + Math.round(remaining * 15));
    ctx.save();
    ctx.fillStyle = ink;
    ctx.fillRect(center - half - 1, y - 7, half * 2 + 2, 14);
    if (imminent) {
      ctx.fillStyle = accent;
      ctx.fillRect(center - half, y - 6, half * 2, 12);
    }
    ctx.fillStyle = imminent ? ink : accent;
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, center, y + 3);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = accent;
        ctx.fillRect(center + sign * (gap + i), y - i, 1, i * 2 + 1);
      }
    }
    ctx.restore();
  }

  function drawZombie2d(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    // Les bras et équipements dépassent la boîte physique, surtout chez
    // les géants. Garder suffisamment d'espace de part et d'autre.
    const radius = isMassiveEnemy(e) ? W / 2 : 96;
    if (!nearSideViewport(x + e.w / 2 - radius, 2 * radius)) return;
    const spriteIndex = Math.abs(Math.round(e.seed / 13.7)) % 5;
    const modularEnemy = animationSetForEnemy(e, spriteIndex);
    const dying = Boolean(e.dying || e.hp <= 0);
    const moving = Math.abs(e.ai?.moveVelocity || 0) > 0.5;
    const requested = dying ? "death"
      : e.hurtTimer > 0 || e.flash > 0 ? "hurt"
      : e.attack > 0 ? "attack"
      : moving ? "move" : "idle";
    const animation = displayAnimation(modularEnemy, requested);
    if (modularAnimationReady(modularEnemy, animation)) {
      const massive = isMassiveEnemy(e);
      const elite = spriteIndex === 4;
      const size = elite ? 76 : 66;
      const renderProfile = e.massiveProfile?.renderProfile
        || e.massiveProfile?.render
        || {};
      const sheet = modularEnemy[animation];
      let renderWidth = massive
        ? Math.min(
            W * clamp(renderProfile.targetWidthRatio || 0.5, 0.34, 0.56),
            W * clamp(renderProfile.maxWidthRatio || 0.55, 0.4, 0.6),
          )
        : size * sheet.naturalWidth / (6 * sheet.naturalHeight);
      let renderHeight = massive
        ? Math.min(
            H * clamp(renderProfile.targetHeightRatio || 0.49, 0.36, 0.58),
            H * clamp(renderProfile.maxHeightRatio || 0.56, 0.4, 0.62),
          )
        : size;
      let frame;
      if (animation === "death") {
        frame = Math.min(5, Math.floor(clamp(
          1 - (e.deathTimer || 0) / ENEMY_DEATH_DURATION,
          0,
          0.999,
        ) * 6));
      } else if (animation === "hurt") {
        frame = Math.min(5, Math.floor(clamp(
          1 - (e.hurtTimer || 0) / ENEMY_HURT_DURATION,
          0,
          0.999,
        ) * 6));
      } else if (animation === "attack") {
        frame = Math.min(5, Math.floor(clamp(
          1 - e.attack / Math.max(0.01, e.attackDuration || 0.56),
          0,
          0.999,
        ) * 6));
      } else {
        frame = Math.floor(
          (game.elapsed * 1000 + e.seed * 53) / (animation === "move" ? 110 : 175),
        ) % 6;
      }
      // Les six cellules partagent la même ligne de pieds. Mesurer une
      // seule fois la marge de la planche, indépendamment des accessoires.
      const frameBounds = opaqueAnimationFrameBounds(modularEnemy, animation, massive ? frame : 0);
      if (massive && frameBounds && renderProfile.preserveSourceAspect !== false) {
        renderHeight = Math.min(
          H * clamp(renderProfile.maxHeightRatio || 0.56, 0.4, 0.62),
          renderWidth * frameBounds.h / Math.max(1, frameBounds.w),
        );
        renderWidth = renderHeight * frameBounds.w / Math.max(1, frameBounds.h);
      }
      const bottomMargin = massive || !frameBounds ? 0 : Math.round(
        renderHeight * (1 - (frameBounds.y + frameBounds.h) / sheet.naturalHeight),
      );
      ctx.save();
      ctx.translate(x + e.w / 2, y + e.h + bottomMargin);
      // Retourner la main et le corps ensemble autour du pivot des pieds.
      const reversed = reversedEnemyProfile(e.modularEntry?.id, animation);
      ctx.scale((e.facing < 0) !== reversed ? 1 : -1, 1);
      if (animation === "hurt") {
        // Les planches de réaction ont une silhouette plus large que l'idle.
        // On les ramène autour du même pivot de pieds pour éviter l'effet
        // involontaire de gonflement à chaque impact.
        ctx.scale(ENEMY_HURT_RENDER_SCALE, ENEMY_HURT_RENDER_SCALE);
      }
      if (massive && frameBounds?.footSpan) {
        // Éviter de centrer l'ombre sur les cornes ou les bras tendus.
        const center = (frameBounds.footCenter - 0.5) * renderWidth;
        const span = Math.max(0.28, frameBounds.footSpan) * renderWidth;
        ctx.fillStyle = "rgba(16, 8, 24, .26)";
        ctx.fillRect(Math.round(center - span * 0.54), -2, Math.round(span * 1.08), 5);
        ctx.fillRect(Math.round(center - span * 0.48), -1, Math.round(span * 0.96), 3);
      }
      if (e.flash > 0) ctx.filter = "brightness(2.2) saturate(.2)";
      const frameRig = enemyWeaponRig(e, animation, frame, false);
      const equipmentBehindBody = e.weaponAsset?.id !== AKA_USHI_YOKE
        && weaponLayerForFrame(e.modularEntry, frameRig, "side") === "behind-body";
      if (dying && animation !== "death") ctx.globalAlpha *= clamp((e.deathTimer || 0) / ENEMY_DEATH_DURATION, 0, 1);
      if (!dying && equipmentBehindBody) {
        drawEnemyWeapon(
          e,
          animation,
          { width: renderWidth, height: renderHeight, croppedSet: massive ? modularEnemy : null },
          false,
          frame,
        );
      }
      if (massive) {
        drawCroppedAnimationSprite(
          modularEnemy,
          animation,
          frame,
          -renderWidth / 2,
          -renderHeight,
          renderWidth,
          renderHeight,
        );
      } else {
        drawAnimationSprite(
          modularEnemy,
          animation,
          frame,
          -renderWidth / 2,
          -renderHeight,
          renderWidth,
          renderHeight,
        );
      }
      if (!dying) drawWornArmor(e, modularEnemy, animation, frame, renderWidth, renderHeight, true);
      if (!dying && !equipmentBehindBody) {
        drawEnemyWeapon(
          e,
          animation,
          { width: renderWidth, height: renderHeight, croppedSet: massive ? modularEnemy : null },
          false,
          frame,
        );
      }
      ctx.restore();
      if (!dying) drawGuardNotice(e, x + e.w / 2, y + e.h - renderHeight);
      return;
    }

    const generatedEnemy = bitmapAssets.enemies[spriteIndex];
    if (bitmapReady(generatedEnemy)) {
      const elite = spriteIndex === 4;
      const size = elite ? 62 : 54;
      ctx.save();
      ctx.translate(x + e.w / 2, y + e.h + SIDE_ENEMY_BASELINE_OFFSET);
      // Les planches sources regardent à gauche ; on inverse seulement quand
      // l'IA se retourne vers la droite.
      ctx.scale(e.facing < 0 ? 1 : -1, 1);
      if (!dying && (e.hurtTimer > 0 || e.flash > 0)) {
        ctx.scale(ENEMY_HURT_RENDER_SCALE, ENEMY_HURT_RENDER_SCALE);
      }
      if (e.flash > 0) ctx.filter = "brightness(2.2) saturate(.2)";
      if (dying) {
        const deathProgress = clamp(1 - (e.deathTimer || 0) / ENEMY_DEATH_DURATION, 0, 1);
        ctx.globalAlpha = 1 - deathProgress * 0.35;
        ctx.rotate(-deathProgress * 0.75);
        ctx.translate(0, deathProgress * 10);
      }
      ctx.drawImage(generatedEnemy, -size / 2, -size, size, size);
      ctx.restore();
      return;
    }

    ctx.save(); ctx.translate(x + e.w / 2, y); ctx.scale(e.facing, 1);
    if (dying) {
      const deathProgress = clamp(1 - (e.deathTimer || 0) / ENEMY_DEATH_DURATION, 0, 1);
      ctx.globalAlpha = 1 - deathProgress * 0.45;
      ctx.rotate(-e.facing * deathProgress * 0.82);
      ctx.translate(0, deathProgress * 8);
    }
    ctx.fillStyle = e.flash > 0 ? "#fff0c8" : "#17151a"; ctx.fillRect(-7, 20, 5, 4); ctx.fillRect(3, 20, 5, 4);
    ctx.fillStyle = e.flash > 0 ? "#fff0c8" : e.hp === 3 ? "#582528" : "#3b3530"; ctx.fillRect(-7, 9, 14, 13);
    ctx.fillStyle = e.flash > 0 ? "#fff" : "#73905b"; ctx.fillRect(-5, 2, 10, 8); ctx.fillRect(5, 11, 8, 3);
    ctx.fillStyle = "#bde66f"; ctx.fillRect(1, 4, 2, 2);
    ctx.fillStyle = "#6d1720"; ctx.fillRect(-2, 8, 5, 2);
    ctx.restore();
  }

  // Miniatures en pixels. La forme reste identifiable sans couleur et
  // leur animation suit la simulation, même pendant une reprise de partie.
  const PICKUP_COLORS = {
    fragment: ["#ffd16a", "#ffe4a3", "#984021"],
    health: ["#85ffa6", "#6db986", "#214651"],
    ammo: ["#ffba70", "#ffe1aa", "#713119"],
    tamahagane: ["#95dff4", "#aec6d7", "#3b4e70"],
    yomiAsh: ["#ce91ff", "#cfb0ef", "#493263"],
  };

  function drawPickup(item) {
    if (!nearSideViewport(item.x - 20, 40)) return;
    const wave = game.settings?.reducedMotion ? 0 : Math.sin(game.elapsed * 3 + item.x);
    ctx.save();
    ctx.translate(item.x, item.y + Math.round(wave * 2));
    paintPickup(item.kind, wave);
    ctx.restore();
  }

  function paintPickup(kind, wave = 0) {
    const [light, body, shade] = PICKUP_COLORS[kind] || PICKUP_COLORS.health;
    const ink = "#180f1d", white = "#fff6cf", cord = "#b03528";
    const pixel = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha *= 0.1 + wave * 0.04;
    pixel(-10, -14, 20, 20, light);
    pixel(-8, -16, 16, 24, light);
    ctx.globalAlpha = alpha;
    if (kind === "fragment") {
      pixel(-6, -12, 12, 18, ink);
      pixel(-5, -11, 10, 16, body);
      for (let y = -10; y <= 4; y += 14) {
        pixel(-8, y - 2, 16, 3, ink);
        pixel(-7, y - 1, 14, 1, light);
      }
      for (let y = -7; y <= -3; y += 2) pixel(-3, y, 6, 1, shade);
      pixel(0, -1, 4, 4, cord);
    } else if (kind === "tamahagane") {
      for (const [x, y] of [[-8, -4], [-4, -10], [0, -3]]) {
        pixel(x, y, 9, 7, ink);
        pixel(x + 1, y + 1, 7, 5, shade);
        pixel(x + 1, y + 1, 6, 2, body);
        pixel(x + 1, y + 2, 2, 3, light);
        pixel(x + 2, y + 1, 3, 1, white);
      }
    } else if (kind === "ammo") {
      // Étui d'ofuda laqué de rouge, lié par une corde.
      pixel(-6, -10, 12, 15, ink);
      pixel(-5, -9, 10, 13, shade);
      for (let x = -4; x < 5; x += 3) {
        const y = x === -1 ? -13 : -11;
        pixel(x, y, 2, 7, body);
        pixel(x, y, 2, 1, white);
        pixel(x, y + 2, 1, 3, cord);
      }
      pixel(-4, -4, 8, 7, cord);
      pixel(-6, -2, 12, 2, light);
      pixel(-1, -3, 3, 4, white);
    } else {
      // Gourde de soin et urne cinéraire.
      const healing = kind === "health";
      pixel(-4, -13, 8, 6, ink);
      pixel(-3, -12, 6, 2, "#c3824b");
      pixel(-2, -10, 4, 3, body);
      pixel(-5, -8, 10, 13, ink);
      pixel(-7, -6, 14, 9, ink);
      pixel(-4, -7, 8, 11, shade);
      pixel(-6, -5, 12, 7, shade);
      pixel(-5, -5, 3, 6, body);
      pixel(-4, -6, 6, 2, body);
      pixel(-4, -5, 2, 2, white);
      pixel(-4, -9, 8, 2, healing ? cord : light);
      if (healing) {
        pixel(-2, -2, 5, 1, white);
        pixel(0, -4, 1, 5, white);
      } else {
        pixel(-2, -1, 5, 1, light);
        pixel(-1, -2, 3, 3, light);
        pixel(0, -1, 1, 1, shade);
      }
    }
    const gleam = Math.round(2 + wave);
    pixel(6 - gleam, -13, gleam * 2 + 1, 1, light);
    pixel(6, -13 - gleam, 1, gleam * 2 + 1, white);
  }

  function drawOfuda(x, y, direction) {
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(direction, 1);
    ctx.fillStyle = "#eee0b8"; ctx.fillRect(-5, -7, 10, 14);
    ctx.fillStyle = "#b52731"; ctx.fillRect(-1, -5, 2, 10); ctx.fillRect(-3, -1, 6, 2);
    ctx.restore();
  }

  function drawPlayerProjectile(projectile) {
    const weapon = arsenalWeaponById(projectile.weaponId);
    const image = playerWeaponBitmap(weapon, "side");
    const family = weaponFamilyKey(weapon || {});
    // La simulation part directement du poing ou du canon.
    const facing = Math.sign(projectile.vx || 1);
    const { x, y } = projectile;
    if (family === "bow") {
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(facing, 1);
      ctx.fillStyle = "#d9c397";
      ctx.fillRect(-10, -1, 20, 2);
      ctx.fillStyle = "#c8d0ce";
      ctx.beginPath();
      ctx.moveTo(10, -3);
      ctx.lineTo(15, 0);
      ctx.lineTo(10, 3);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (family === "firearm") {
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(facing, 1);
      ctx.fillStyle = "#fff3b0";
      ctx.fillRect(-4, -2, 8, 4);
      ctx.fillStyle = "#d47635";
      ctx.fillRect(-8, -1, 5, 2);
      ctx.restore();
      return;
    }
    if (!bitmapReady(image)) {
      drawOfuda(x, y, facing);
      return;
    }
    const spins = ["throwing", "fan"].includes(family)
      || /shuriken|makibishi/.test(String(weapon?.id || ""));
    const angle = spins
      ? game.elapsed * 1000 * 0.018 * facing
      : (projectile.vx < 0 ? Math.PI : 0);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(angle);
    drawWeaponImage(image, {
      anchor: [0.5, 0.5],
      maxDimension: 15,
    });
    ctx.restore();
  }

  function drawParticleMark(p, screen = false) {
    const alpha = clamp(p.life / Math.max(0.001, p.max || p.life || 1), 0, 1);
    const size = Math.max(1, p.size || (screen ? 5 : 3));
    const material = p.material
      || (p.kind === "spark" ? "armor" : (p.kind === "ash" || p.kind === "wisp" ? "spirit" : "flesh"));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(p.x), Math.round(p.y));

    if (p.kind === "splinter") {
      ctx.rotate((p.max - p.life) * p.spin);
      ctx.fillStyle = p.color;
      ctx.fillRect(-size / 2, -1, size, 2);
      ctx.fillStyle = "#ffedb9";
      ctx.fillRect(-size / 2, -1, 1, 1);
      ctx.restore();
      return;
    }

    if (p.text || p.kind === "text") {
      ctx.fillStyle = p.color || "#fff1c2";
      ctx.font = `bold ${Math.max(8, size * 3)}px monospace`;
      ctx.textAlign = "center";
      ctx.fillText(p.text || "", 0, 0);
      ctx.restore();
      return;
    }

    if (p.kind === "flash") {
      ctx.strokeStyle = p.color || "#fff1a8";
      ctx.lineWidth = Math.max(1, size / 3);
      ctx.strokeRect(-size, -size, size * 2, size * 2);
      ctx.restore();
      return;
    }

    if (material === "armor" || p.kind === "spark") {
      const trailX = clamp(-(p.vx || 0) * 0.035, -size * 4, size * 4);
      const trailY = clamp(-(p.vy || 0) * 0.035, -size * 4, size * 4);
      ctx.strokeStyle = p.color || "#ffd47a";
      ctx.lineWidth = Math.max(1, size * 0.45);
      ctx.beginPath();
      ctx.moveTo(trailX, trailY);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.fillStyle = "#fff3b2";
      ctx.fillRect(-1, -1, 3, 3);
      ctx.restore();
      return;
    }

    if (material === "spirit" || p.kind === "wisp") {
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = p.color || "#80e6d0";
      ctx.fillRect(-size / 2, -size, size, size * 2);
      ctx.fillRect(-size, -size / 2, size * 2, size);
      ctx.fillStyle = "rgba(224, 255, 241, .8)";
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      return;
    }

    ctx.fillStyle = p.color || "#a51f2d";
    ctx.fillRect(-size / 2, -size / 2, size, size);
    if (size >= 4) {
      ctx.fillStyle = "rgba(255, 113, 103, .55)";
      ctx.fillRect(-size / 2, -size / 2, Math.max(1, size / 3), Math.max(1, size / 3));
    }
    ctx.restore();
  }

  function drawWorldParticles(particles) {
    for (const p of particles) drawParticleMark(p, false);
  }

  function drawActionOpening(cameraX) {
    const side = game.mode === "side";
    const p = game.side.player;
    const spec = game.attackTimer > 0 ? game.attackSpec : null;
    const charge = spec?.heldFor;
    const target = finishingTarget();
    const ledge = !target && side ? climbableLedge(p) : null;
    let text, x, y;
    if (target) {
      const point = side ? { x: target.x + target.w / 2 - cameraX, y: target.y - 42 } : fpsImpactPoint(target);
      x = point.x;
      y = side ? point.y : point.y - 45;
      text = controlPrompt("L · Finir");
    } else if (ledge) {
      x = ledge.edge - cameraX;
      y = ledge.deck.y - 48;
      text = controlPrompt("ESPACE · Rebord");
    } else if (charge > 0.1 || spec?.finisher || spec?.charged) {
      x = side ? p.x + p.w / 2 - cameraX : W / 2;
      y = side ? p.y - 60 : H / 2 + 47;
      text = spec.finisher ? "FINITION" : spec.charged ? "FRAPPE CHARGÉE"
        : game.stamina < CHARGE_KI ? "KI INSUFFISANT" : charge >= CHARGE_TIME ? "RELÂCHER" : "CHARGE";
    } else return;
    ctx.save();
    ctx.font = "bold 10px monospace";
    const half = Math.max(34, Math.ceil(ctx.measureText(text).width / 2) + 6);
    ctx.translate(Math.round(clamp(x, half + 2, W - half - 2)), Math.round(clamp(y, 42, H - 40)));
    ctx.fillStyle = "rgba(17,12,22,0.9)";
    ctx.fillRect(-half, -9, half * 2, 17);
    ctx.fillStyle = ledge ? "#93ead8" : charge >= CHARGE_TIME ? "#ffffbc" : "#ffc36a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 0);
    ctx.fillRect(-half, 7, Math.round(2 * half * (charge ? Math.min(1, charge / CHARGE_TIME) : 1)), 2);
    ctx.restore();
  }

  function drawHitConfirm(cameraX = 0) {
    drawActionOpening(cameraX);
    if (game.hitConfirm <= 0) return;
    const material = game.hitConfirmMaterial || "flesh";
    const point = game.hitConfirmPoint || { x: W / 2, y: H / 2 };
    const x = game.mode === "side" ? point.x - cameraX : point.x;
    const y = point.y;
    if (x < -24 || x > W + 24 || y < -24 || y > H + 24) return;
    const life = clamp(game.hitConfirm / 0.24, 0, 1);
    const spread = 5 + (1 - life) * 5;
    const length = material === "armor" ? 7 : 5;
    const color = material === "armor"
      ? "#ffd36d"
      : (material === "spirit" ? "#7cebd1" : "#f3d6ba");
    ctx.save();
    ctx.globalAlpha = 0.35 + life * 0.65;
    ctx.strokeStyle = color;
    ctx.lineWidth = material === "armor" ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x - spread - length, y - spread - length);
    ctx.lineTo(x - spread, y - spread);
    ctx.moveTo(x + spread + length, y - spread - length);
    ctx.lineTo(x + spread, y - spread);
    ctx.moveTo(x - spread - length, y + spread + length);
    ctx.lineTo(x - spread, y + spread);
    ctx.moveTo(x + spread + length, y + spread + length);
    ctx.lineTo(x + spread, y + spread);
    ctx.stroke();
    if (material === "spirit") {
      ctx.strokeRect(Math.round(x - 2.5), Math.round(y - 2.5), 5, 5);
    } else if (material === "armor") {
      ctx.fillStyle = "#fff1ac";
      ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 3, 3);
    }
    ctx.restore();
  }

  function isFpsWalkableCell(cell) {
    return cell === "0" || cell === "3";
  }

  // DDA exact : le point d'impact et son axe donnent une coordonnée U stable
  // le long de chaque mur. L'ancien pas fixe mélangeait x+y et répétait cinq
  // fois la texture, d'où l'impression de mosaïque aléatoire.
  function castRay(mission, angle, p = mission.player) {
    const rayDirX = Math.cos(angle);
    const rayDirY = Math.sin(angle);
    let mapX = Math.floor(p.x);
    let mapY = Math.floor(p.y);
    const deltaDistX = Math.abs(1 / (Math.abs(rayDirX) < 1e-8 ? 1e-8 : rayDirX));
    const deltaDistY = Math.abs(1 / (Math.abs(rayDirY) < 1e-8 ? 1e-8 : rayDirY));
    const stepX = rayDirX < 0 ? -1 : 1;
    const stepY = rayDirY < 0 ? -1 : 1;
    let sideDistX = rayDirX < 0
      ? (p.x - mapX) * deltaDistX
      : (mapX + 1 - p.x) * deltaDistX;
    let sideDistY = rayDirY < 0
      ? (p.y - mapY) * deltaDistY
      : (mapY + 1 - p.y) * deltaDistY;
    let side = 0;
    let cell = "1";

    for (let steps = 0; steps < 64; steps += 1) {
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }
      cell = mission.map[mapY]?.[mapX] || "1";
      if (!isFpsWalkableCell(cell)) break;
    }

    const rawDistance = side === 0
      ? (mapX - p.x + (1 - stepX) / 2) / (Math.abs(rayDirX) < 1e-8 ? 1e-8 : rayDirX)
      : (mapY - p.y + (1 - stepY) / 2) / (Math.abs(rayDirY) < 1e-8 ? 1e-8 : rayDirY);
    const dist = clamp(Math.abs(rawDistance), 0.001, 20);
    const x = p.x + rayDirX * dist;
    const y = p.y + rayDirY * dist;
    const wallCoordinate = side === 0 ? y : x;
    let texture = wallCoordinate - Math.floor(wallCoordinate);
    if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) {
      texture = 1 - texture;
    }
    return { dist, rawDistance: Math.abs(rawDistance), x, y, mapX, mapY, side, cell, texture };
  }

  const FPS_PLANE_SIZE = 128; // puissance de deux pour les UV périodiques
  const fpsFloorSourceCache = new Map();
  let fpsFloorRenderSurface = null;

  function fpsAtlasBitmap(atlasId = "feudal") {
    if (atlasId === "feudal") return bitmapAssets.fpsWallAtlas;
    return bitmapAssets.fpsWallAtlases?.[atlasId] || bitmapAssets.fpsWallAtlas;
  }

  function fpsAtlasTileRect(atlasId = "feudal", tileIndex = 0) {
    const rects = FPS_ATLAS_TILES[atlasId] || FPS_WALL_TILES;
    return rects[tileIndex] || rects[0];
  }

  function currentFpsMaterialScheme() {
    const def = currentMission().definition;
    const fallback = FPS_MATERIAL_SCHEMES[def.altarAssetIndex] || FPS_MATERIAL_SCHEMES[0];
    const materialLibrary = window.KageLevels?.visualStandards?.fpsMaterials;
    const profileId = def.materialProfile || def.id || "contaminated-sanctuary";
    const profile = materialLibrary?.profiles?.[profileId];
    if (!profile || !Array.isArray(materialLibrary.tiles)) return fallback;
    const atlasId = profile.atlas || "feudal";
    const tileIndex = (materialId, fallbackIndex) => {
      const tile = materialLibrary.tiles.find((entry) => entry.id === materialId);
      const tileAtlas = tile?.atlas || "feudal";
      return tileAtlas === atlasId && Number.isFinite(Number(tile?.index))
        ? Number(tile.index)
        : fallbackIndex;
    };
    return {
      ...fallback,
      id: profileId,
      atlasId,
      floorScale: clamp(Number(profile.floorScale) || fallback.floorScale, 0.25, 4),
      floorTile: tileIndex(profile.floor, fallback.floorTile),
      boundaryWall: tileIndex(profile.boundary, fallback.boundaryWall),
      coreWall: tileIndex(profile.circulation, fallback.coreWall),
      chamberWall: tileIndex(profile.chamber, fallback.chamberWall),
      doorWall: tileIndex(profile.door, fallback.altarWall),
      altarWall: tileIndex(profile.altar, fallback.altarWall),
      fog: Array.isArray(def.fog) ? def.fog : fallback.fog,
      semanticProfile: profile,
    };
  }

  function fpsFloorSource(atlasId, tileIndex) {
    const cacheKey = `${atlasId}:${tileIndex}`;
    const atlas = fpsAtlasBitmap(atlasId);
    if (!bitmapReady(atlas) || typeof document.createElement !== "function") return null;
    if (fpsFloorSourceCache.has(cacheKey)) return fpsFloorSourceCache.get(cacheKey);
    try {
      const size = FPS_PLANE_SIZE;
      const tileCanvas = document.createElement("canvas");
      tileCanvas.width = size;
      tileCanvas.height = size;
      const tileContext = tileCanvas.getContext("2d", { willReadFrequently: true });
      tileContext.imageSmoothingEnabled = true;
      tileContext.imageSmoothingQuality = "medium";
      const [tileX, tileY, tileWidth, tileHeight] = fpsAtlasTileRect(atlasId, tileIndex);
      tileContext.drawImage(
        atlas,
        tileX,
        tileY,
        tileWidth,
        tileHeight,
        0,
        0,
        size,
        size,
      );
      const source = {
        size,
        pixels: tileContext.getImageData(0, 0, size, size).data,
      };
      fpsFloorSourceCache.set(cacheKey, source);
      return source;
    } catch (_) {
      // Sous file://, certains navigateurs refusent getImageData sur l'atlas.
      // Mémoriser l'échec évite de déclencher une exception à chaque frame.
      fpsFloorSourceCache.set(cacheKey, null);
      return null;
    }
  }

  function ensureFpsFloorRenderSurface() {
    if (fpsFloorRenderSurface) return fpsFloorRenderSurface;
    if (typeof document.createElement !== "function") return null;
    const surface = document.createElement("canvas");
    surface.width = Math.max(1, Math.floor(W / 2));
    surface.height = Math.max(2, Math.floor(H / 4) * 2);
    const surfaceContext = surface.getContext("2d");
    if (!surfaceContext?.createImageData) return null;
    fpsFloorRenderSurface = {
      canvas: surface,
      context: surfaceContext,
      image: surfaceContext.createImageData(surface.width, surface.height),
    };
    return fpsFloorRenderSurface;
  }

  function drawFpsFloorFallback(player, scheme, ctx) {
    ctx.fillStyle = `rgb(${scheme.fog})`;
    ctx.fillRect(0, 0, W, H / 2);
    const contemporary = scheme.atlasId === "contemporary";
    const cyber = scheme.atlasId === "cyber";
    const floor = ctx.createLinearGradient(0, H / 2, 0, H);
    floor.addColorStop(
      0,
      contemporary ? "#34383d" : (cyber ? "#111b2a" : (game.fps.current === 0 ? "#493b35" : "#4b4031")),
    );
    floor.addColorStop(1, cyber ? "#070a13" : (contemporary ? "#111418" : "#100e12"));
    ctx.fillStyle = floor;
    ctx.fillRect(0, H / 2, W, H / 2);

    // Grille de secours déterministe si l'atlas n'est pas encore chargé.
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = contemporary
      ? "#86909a"
      : (cyber ? "#2eb8ce" : (game.fps.current === 0 ? "#a99a8b" : "#bda976"));
    for (let row = 1; row <= 8; row += 1) {
      const ratio = row / 8;
      const y = H / 2 + Math.pow(ratio, 1.72) * H / 2;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(W, Math.round(y) + 0.5);
      ctx.stroke();
    }
    const headingOffset = normalizeAngle(player.angle) / TAU * 96;
    for (let x = -W; x <= W * 2; x += 64) {
      ctx.beginPath();
      ctx.moveTo(W / 2, H / 2);
      ctx.lineTo(x - headingOffset, H);
      ctx.stroke();
    }
    ctx.restore();
  }

  function proceduralFpsFloorSample(worldX, worldY, scheme = currentFpsMaterialScheme()) {
    const cellX = Math.floor(worldX);
    const cellY = Math.floor(worldY);
    const u = ((worldX % 1) + 1) % 1;
    const v = ((worldY % 1) + 1) % 1;
    const hash = Math.abs(
      cellX * 17 + cellY * 31 + Math.floor(u * 12) * 7 + Math.floor(v * 12) * 13,
    ) % 9;
    let red;
    let green;
    let blue;

    if (scheme.atlasId === "contemporary") {
      const seam = u < 0.035 || v < 0.035;
      const studs = (Math.floor(u * 8) + Math.floor(v * 8)) % 6 === 0;
      red = seam ? 38 : 82 + hash + (studs ? 10 : 0);
      green = seam ? 42 : 87 + hash + (studs ? 10 : 0);
      blue = seam ? 46 : 92 + hash + (studs ? 11 : 0);
    } else if (scheme.atlasId === "cyber") {
      const seam = u < 0.028 || v < 0.028;
      const pulse = (cellX * 3 + cellY * 5) % 7 === 0;
      red = seam ? 28 + (pulse ? 22 : 0) : 18 + hash;
      green = seam ? 126 : 27 + hash;
      blue = seam ? 150 : 42 + hash * 2;
    } else if (game.fps.current === 0) {
      const joint = u < 0.045 || v < 0.045;
      const moss = !joint && (u < 0.09 || v < 0.09) && hash < 3;
      const alternate = Math.abs(cellX + cellY) % 2;
      red = joint ? 31 : moss ? 53 : 76 + alternate * 8 + hash;
      green = joint ? 32 : moss ? 67 : 72 + alternate * 7 + hash;
      blue = joint ? 30 : moss ? 48 : 67 + alternate * 6 + hash;
    } else {
      const horizontal = Math.abs(cellX + cellY) % 2 === 0;
      const seam = u < 0.035 || v < 0.035;
      const weave = horizontal
        ? Math.floor(v * 18) % 3
        : Math.floor(u * 18) % 3;
      red = seam ? 48 : 128 + weave * 5 + hash;
      green = seam ? 38 : 106 + weave * 4 + hash;
      blue = seam ? 26 : 63 + weave * 3 + Math.floor(hash / 2);
    }
    return red | (green << 8) | (blue << 16);
  }

  // Couleur des lampes par lieu. Une même matière réagit différemment dans
  // une cave éclairée à l'huile et dans un sanctuaire sous la lune.
  const FPS_LIGHTING = {
    "contaminated-sanctuary": { lamp: [183, 240, 156], air: "spore" },
    "kurokawa-donjon": { lamp: [255, 160, 82], air: "ember" },
    "kurokawa-sick-house": { lamp: [206, 226, 142], air: "spore" },
    "market-road-shrine": { lamp: [142, 224, 238], air: "dust" },
    "daimyo-archive": { lamp: [255, 201, 124], air: "dust" },
    "forest-root-heart": { lamp: [255, 179, 89], air: "ember" },
    "bamboo-moon-sanctum": { lamp: [133, 217, 255], air: "petal" },
    "fields-granary-cellar": { lamp: [255, 206, 114], air: "dust" },
    "city-firewatch-vault": { lamp: [255, 100, 54], air: "ember" },
    "castle-yomi-threshold": { lamp: [255, 86, 112], air: "spore" },
    "modern-lab-containment": { lamp: [154, 227, 246], air: "drip" },
    "cyber-yomi-mainframe": { lamp: [42, 209, 255], air: "data" },
    "rescue-watchfire": { lamp: [255, 139, 66], air: "ember" },
    "rescue-wind": { lamp: [149, 215, 227], air: "petal" },
    "rescue-mill": { lamp: [226, 199, 144], air: "drip" },
    "rescue-platform": { lamp: [147, 195, 234], air: "drip" },
    "rescue-relay": { lamp: [179, 102, 248], air: "data" },
  };
  const FPS_COURT_AIR = {
    pine: "spore", flower: "petal", ember: "ember", bolt: "spark",
    moon: "ember", snake: "drip", mask: "spore", rice: "dust", flag: "spark", fan: "petal",
    lotus: "ember", web: "spore", lance: "dust", abyss: "drip", rail: "spark",
  };
  const FPS_AIR = {
    ember: { cue: "fire", speed: 0.34 },
    spore: { cue: "spirit", speed: 0.12 },
    dust: { cue: "gust", speed: 0.12 },
    petal: { cue: "gust", speed: 0.18 },
    drip: { cue: "drip", speed: 0.12 },
    data: { cue: "data", speed: 0.42 },
    spark: { cue: "thunder", speed: 0.56 },
  };

  function fpsAirType(mission) {
    return FPS_COURT_AIR[mission.definition.crest] || FPS_LIGHTING[mission.id]?.air || "dust";
  }

  function fpsAmbienceCue(mission) {
    return FPS_AIR[fpsAirType(mission)].cue;
  }

  // Surfaces préparées une fois par mission. Le plafond partage les UV du
  // sol et les lampes occupent des cellules fixes, même pendant un demi-tour.
  let fpsInterior = null;
  // Les bannières sont peintes dans la texture du mur. Elles suivent donc
  // la perspective, l’éclairage et l’occultation du reste de la salle.
  function drawDuelBanner(c, court) {
    const emblems = {
      pine:   ["....#....", "...###...", "..#####..", "...###...", ".#######.", "..#####..", "#########", "....#....", "...###..."],
      flower: ["...###...", "...###...", "##..#..##", "###...###", ".##.#.##.", "...#.#...", "..##.##..", ".###.###.", "..#...#.."],
      ember:  [".....#...", "....##...", "...###...", ".#.####..", ".#####.#.", "####.####", "###...###", ".##...##.", "...###..."],
      bolt:   ["....####.", "...####..", "..####...", ".####....", "#########", "....####.", "...####..", "..###....", ".##......"],
      moon:   ["...####..", "..###....", ".###.....", ".##......", ".##......", ".###.....", "..###..#.", "...####..", "....##..."],
      snake:  ["...####..", "..##..##.", "..###....", "...####..", ".....###.", "......##.", ".##...##.", "..#####..", "...###..."],
      mask:   ["..#...#..", ".#######.", ".##...##.", "#..###..#", "##..#..##", ".###.###.", "..#...#..", "..#####..", "...###..."],
      rice:   ["....#....", "..#.#.#..", ".##.#.##.", "..#####..", ".#..#..#.", ".##.#.##.", "..#####..", "....#....", "....#...."],
      flag:   ["..#......", "..######.", "..##..#..", "..#..###.", "..######.", "..#......", "..#......", "..#......", ".###....."],
      fan:    ["..#####..", ".#######.", "#########", ".#..#..#.", "..#.#.#..", "...###...", "....#....", "...###...", "........."],
      lotus:  ["....#....", "...###...", ".#.###.#.", ".#######.", "#.#####.#", ".#######.", "..#####..", "....#....", "..#####.."],
      web:    ["#...#...#", ".#######.", ".##.#.##.", ".#.###.#.", "#########", ".#.###.#.", ".##.#.##.", ".#######.", "#...#...#"],
      lance:  ["##.....##", "###...###", ".##...##.", "...#.#...", "....#....", "...#.#...", "..#...#..", ".#.....#.", "#.......#"],
      abyss:  ["..#####..", ".##...##.", "##.###.##", "#..#.#..#", "#..###..#", "##.....##", ".###.###.", "...#.#...", "....#...."],
      rail:   ["..#####..", ".#######.", ".#..#..#.", ".#..#..#.", ".#######.", ".#.#.#.#.", ".#######.", "..#...#..", ".#.....#."],
    };
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const gold = "#eed490";
    rect(73, 24, 110, 190, "#0e0911b3");
    rect(76, 22, 104, 186, court.cloth);
    for (const x of [82, 172]) rect(x, 26, 2, 177, gold);
    for (const y of [34, 178, 186]) rect(83, y, 90, 2, gold);
    for (const radius of [37, 33]) {
      c.strokeStyle = gold;
      c.lineWidth = radius === 37 ? 3 : 1;
      c.beginPath();
      c.arc(128, 103, radius, 0, TAU);
      c.stroke();
    }
    emblems[court.crest].forEach((row, y) => Array.from(row).forEach((pixel, x) => {
      if (pixel === "#") rect(110 + x * 4, 85 + y * 4, 4, 4, gold);
    }));
    for (let x = 76; x < 180; x += 8) {
      rect(x, 26, 8, 182, x % 24 === 4 ? "#0e091138" : "#ffebbd09");
      rect(x, 209, 4, 5 + x % 7, "#b58149");
    }
    rect(60, 18, 136, 8, "#211417");
    rect(59, 19, 138, 2, gold);
  }

  function fpsPanel(interior, tile, lit, ceiling, locked = false) {
    const { scheme, atlas, lamp } = interior;
    const wood = scheme.atlasId === "feudal";
    const cyber = scheme.atlasId === "cyber";
    const panel = document.createElement("canvas");
    panel.width = panel.height = ceiling ? FPS_PLANE_SIZE : 256;
    const c = panel.getContext("2d", { willReadFrequently: ceiling });
    c.scale(panel.width / 256, panel.height / 256);
    c.drawImage(atlas, ...fpsAtlasTileRect(scheme.atlasId, tile), 0, 0, 256, 256);
    const rect = (x, y, w, h, fill) => {
      c.fillStyle = fill;
      c.fillRect(x, y, w, h);
    };
    const shade = c.createLinearGradient(0, 0, 0, 256);
    shade.addColorStop(0, "rgba(4,6,15,.72)");
    shade.addColorStop(0.35, ceiling ? "rgba(6,8,18,.52)" : "rgba(5,9,20,.17)");
    shade.addColorStop(0.72, ceiling ? "rgba(6,8,18,.52)" : "rgba(5,9,20,.31)");
    shade.addColorStop(1, "rgba(3,4,12,.81)");
    rect(0, 0, 256, 256, shade);
    // Montants, sablières et plinthes. Les ferrures sont incluses dans la
    // matière elle-même pour conserver leur perspective près d'un angle.
    const trim = wood ? "#281b19" : "#101521";
    const edge = wood ? "#674332" : "#495466";
    const stud = wood ? "#b3884b" : "#8492a0";
    const dark = "#090910";
    for (let face = 0; face < 4; face++) {
      const depth = face === 0 ? 19 : (face === 2 ? 13 : 6);
      rect(0, 0, 256, depth + 4, "rgba(0,0,5,.55)");
      rect(0, 0, 256, depth, dark);
      rect(0, 2, 256, depth - 4, trim);
      rect(0, 2, 256, 1, edge);
      if (depth > 8) {
        rect(0, depth - 4, 256, 1, edge);
        for (const x of [16, 234]) {
          rect(x, 3, 6, depth - 6, dark);
          rect(x + 2, 5, 2, 2, stud);
        }
      }
      c.translate(256, 0);
      c.rotate(Math.PI / 2);
    }
    if (ceiling) {
      for (const y of [34, 218]) {
        rect(6, y, 244, 8, dark);
        rect(6, y + 1, 244, 2, edge);
        rect(6, y + 4, 244, 2, trim);
      }
    }
    const accent = `rgb(${lamp})`;
    if (!wood) {
      // Rails de service et témoins lumineux des deux époques industrielles.
      for (const y of [24, 232]) {
        rect(6, y, 244, 6, dark);
        rect(30, y + 1, 196, 2, cyber ? "#0eb6be" : "#46626d");
        for (let x = 32; x < 228; x += 48) rect(x, y, 4, 6, dark);
      }
      rect(10, 25, 12, 3, cyber ? "#f326a4" : "#ff6343");
    }
    if (lit) {
      const cx = 128;
      const cy = ceiling ? 128 : 48;
      const glow = c.createRadialGradient(cx, cy, 0, cx, cy, 165);
      glow.addColorStop(0, `rgba(${lamp},.5)`);
      glow.addColorStop(0.4, `rgba(${lamp},.14)`);
      glow.addColorStop(1, `rgba(${lamp},0)`);
      c.globalCompositeOperation = "lighter";
      rect(0, 0, 256, 256, glow);
      c.globalCompositeOperation = "source-over";
      if (wood) {
        // Caisson de papier au plafond, applique suspendue sur les cloisons.
        const r = ceiling ? 32 : 11;
        if (!ceiling) rect(cx - 2, 0, 4, cy, dark);
        c.shadowBlur = ceiling ? 14 : 12;
        c.shadowColor = accent;
        rect(cx - r - 4, cy - r - 6, 2 * r + 8, 2 * r + 12, dark);
        c.shadowBlur = 0;
        rect(cx - r, cy - r, 2 * r, 2 * r, accent);
        rect(cx - r + 3, cy - r + 3, 2 * r - 6, 2 * r - 6, "rgba(255,255,230,.62)");
        for (const offset of [-1, 1]) {
          rect(cx - r, cy + offset * Math.floor(r / 2), 2 * r, 2, trim);
          rect(cx + offset * Math.floor(r / 2), cy - r, 2, 2 * r, trim);
        }
        if (!ceiling) {
          rect(cx - 2, cy + r + 5, 4, 9, stud);
          rect(cx - 3, cy + r + 14, 6, 12, "#a33824");
        }
      } else {
        const half = ceiling ? 76 : 46;
        rect(cx - half, cy - 12, half * 2, 24, dark);
        c.shadowColor = accent;
        c.shadowBlur = 9;
        for (const y of [cy - 7, cy + 2]) {
          rect(cx - half + 6, y, half * 2 - 12, 5, cyber && y > cy ? "#fc42be" : accent);
          rect(cx - half + 6, y, half * 2 - 12, 2, "#f4ffff");
        }
      }
    }
    if (locked) {
      // Même fermoir que sur la cache. La traverse suit les UV du battant.
      rect(0, 115, 256, 27, "#03030899");
      rect(0, 108, 256, 25, dark);
      rect(0, 110, 256, 20, edge);
      rect(0, 113, 256, 16, trim);
      rect(0, 111, 256, 1, stud);
      if (wood) {
        for (let i = 0; i < 36; i++) rect(43 * i % 229, 114 + i % 14, 11 + i % 17, 1, "#b973412b");
      } else {
        rect(0, 117, 256, 6, dark);
        rect(0, 119, 256, 2, cyber ? "#ec3598" : "#dc6336");
      }
      for (const x of [4, 33, 207, 236]) {
        rect(x, 103, 16, 36, dark);
        rect(x + 2, 105, 12, 31, edge);
        rect(x + 3, 106, 10, 28, trim);
        for (const y of [108, 128]) {
          rect(x + 5, y, 6, 5, dark);
          rect(x + 6, y, 4, 3, stud);
        }
      }
      rect(99, 96, 58, 55, "#030308bb");
      rect(96, 97, 64, 46, dark);
      rect(101, 92, 54, 56, dark);
      rect(104, 95, 48, 49, stud);
      rect(105, 96, 46, 2, "#ffe8a0");
      rect(106, 99, 44, 43, "#25101c");
      c.save();
      c.translate(128, 134);
      c.scale(2, 2);
      paintFpsChest(c);
      c.restore();
    }
    if (!ceiling && interior.court && tile === scheme.altarWall) drawDuelBanner(c, interior.court);
    return ceiling ? c.getImageData(0, 0, FPS_PLANE_SIZE, FPS_PLANE_SIZE).data : panel;
  }

  function crackedWallPanel(interior, tile) {
    const panel = fpsPanel(interior, tile, false, false);
    const c = panel.getContext("2d");
    const cyber = interior.scheme.atlasId === "cyber";
    const glow = cyber ? "#46fff3" : "#ffac40";
    const cracks = [
      [20, 214, 57, 193, 52, 181, 94, 157, 90, 144, 132, 122, 152, 79, 169, 75, 182, 39, 210, 14],
      [93, 155, 110, 183, 96, 201, 111, 243], [129, 123, 80, 107, 86, 90, 62, 58, 60, 29],
      [80, 107, 47, 105, 33, 113], [132, 122, 174, 142, 192, 138, 202, 166, 236, 181],
      [174, 142, 179, 173, 167, 193], [149, 85, 191, 95, 220, 76],
    ];
    c.save();
    c.lineJoin = "bevel";
    for (const path of cracks) {
      c.beginPath();
      c.moveTo(path[0], path[1]);
      for (let j = 2; j < path.length; j += 2) c.lineTo(path[j], path[j + 1]);
      c.lineWidth = path.length > 16 ? 12 : 7;
      c.strokeStyle = "#150f19";
      c.stroke();
      c.shadowColor = c.strokeStyle = glow;
      c.shadowBlur = 12;
      c.lineWidth = path.length > 16 ? 3 : 1.5;
      c.stroke();
      c.shadowBlur = 0;
    }
    // Deux attaches rompues autour du point faible, intégrées aux UV du mur.
    c.translate(128, 128);
    c.rotate(Math.PI / 4);
    for (let side = 0; side < 2; side++) {
      c.rotate(Math.PI);
      c.fillStyle = "#191421";
      c.fillRect(-28, -28, 17, 46);
      c.fillRect(-25, -28, 38, 17);
      c.fillStyle = glow;
      c.fillRect(-24, -24, 8, 36);
      c.fillRect(-24, -24, 32, 8);
      c.fillStyle = "#fff4c9";
      c.fillRect(-23, -23, 3, 32);
      c.fillRect(-23, -23, 28, 3);
    }
    c.restore();
    return panel;
  }

  function fpsEdges(map) {
    const open = (x, y) => isFpsWalkableCell(map[y]?.[x]);
    return map.map((row, y) =>
      Array.from(row, (_, x) => (!open(x - 1, y) ? 1 : 0) | (!open(x + 1, y) ? 2 : 0)
        | (!open(x, y - 1) ? 4 : 0) | (!open(x, y + 1) ? 8 : 0)));
  }

  function fpsInteriorFor(mission, scheme) {
    if (fpsInterior?.mission === mission) return fpsInterior;
    const atlas = fpsAtlasBitmap(scheme.atlasId);
    const source = fpsFloorSource(scheme.atlasId, scheme.floorTile);
    if (!source) return null;
    const court = mission.definition.crest ? mission.definition : null;
    const light = FPS_LIGHTING[mission.id];
    const lamp = court?.lamp || light?.lamp || [255, 192, 100];
    const air = fpsAirType(mission);
    const interior = { mission, scheme, lamp, court, atlas, source, air, walls: [] };
    const gate = mission.detour?.shortcut;
    if (gate && isFpsWalkableCell(mission.map[gate.y][gate.x])) interior.shortcut = gate;
    else if (gate) interior.locked = gate;
    interior.shaft = fpsLightShaft(interior);
    interior.cells = fpsAirCells(mission);
    const ceilingTile = scheme.atlasId === "feudal" ? 0 : (scheme.atlasId === "cyber" ? 2 : 1);
    interior.ceiling = [false, true].map(lit => fpsPanel(interior, ceilingTile, lit, true));
    // Un masque de quatre bits par case donne les contacts sol-mur. Il reste
    // propre au décor et n'intervient jamais dans les collisions.
    interior.edges = fpsEdges(mission.map);
    const breach = mission.breach;
    if (breach && isFpsWalkableCell(mission.map[breach.y][breach.x])) interior.passage = breach;
    else interior.weakWall = breach;
    // Le mobilier reste lié au plan initial. Une brèche ne doit ni déplacer
    // les réserves ni changer l'identifiant d'un objet déjà détruit.
    const base = mission.definition.map || MAPS[mission.mapIndex];
    interior.props = interior.passage
      ? fpsWallProps({ mission, edges: fpsEdges(base), cells: fpsAirCells({ map: base }) })
      : fpsWallProps(interior);
    interior.wings = court ? [] : interior.cells
      .filter(c => c.lit && c.phase < 0.21 && !interior.props.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 0.8))
      .map(c => ({ ...c, time: 0, spread: 0 }));
    interior.light = bakeFpsLight(interior);
    interior.wallTiles = mission.map.map((row, mapY) =>
      Array.from(row, (_, mapX) => fpsWallTileIndex({ mapX, mapY }, scheme)));
    fpsInterior = interior;
    return interior;
  }

  function fpsCellLit(x, y) {
    return (x + y) % 3 === 1;
  }

  // Largeurs projetées en unités de hauteur de mur. Même détourage et
  // mêmes proportions que dans la zone extérieure correspondante.
  const FPS_PROP_SETS = {
    roots: [["infected-root-cluster", 0.53], ["moss-stone-lantern", 0.28], ["stacked-logs", 0.58], ["racines-contaminees", 0.54]],
    shrine: [["lanterne-pierre", 0.28], ["bambous-coupes", 0.42], ["bassin-purification", 0.54], ["racines-contaminees", 0.47]],
    granary: [["straw-bales", 0.58], ["bound-rice-sheaf", 0.32], ["tonneau-provisions", 0.39], ["tas-paille", 0.52]],
    store: [["tonneau-provisions", 0.38], ["brasero-fer", 0.32], ["stacked-logs", 0.57], ["bambous-coupes", 0.39]],
    keep: [["brasero-fer", 0.33], ["armure-vide", 0.46], ["ratelier-vide", 0.6], ["racines-donjon", 0.55]],
    lab: [["emergency-generator", 0.52], ["rainwater-pump", 0.56], ["quarantine-barrier", 0.61]],
    station: [["vending-machine", 0.42], ["emergency-generator", 0.52], ["quarantine-barrier", 0.6]],
    relay: [["sealed-cargo-crate", 0.49], ["damaged-power-relay", 0.51], ["cyber-shrine-lantern", 0.28], ["coolant-pipe", 0.6]],
  };
  const FPS_FURNISHINGS = {
    "contaminated-sanctuary": "roots", "kurokawa-donjon": "keep", "kurokawa-sick-house": "store",
    "market-road-shrine": "shrine", "daimyo-archive": "keep", "forest-root-heart": "roots",
    "bamboo-moon-sanctum": "shrine", "fields-granary-cellar": "granary", "city-firewatch-vault": "store",
    "castle-yomi-threshold": "keep", "modern-lab-containment": "lab", "cyber-yomi-mainframe": "relay",
    "rescue-watchfire": "store", "rescue-wind": "shrine", "rescue-mill": "granary",
    "rescue-platform": "station", "rescue-relay": "relay",
    pine: "roots", flower: "shrine", ember: "store", bolt: "keep", moon: "keep", snake: "store",
    mask: "shrine", rice: "granary", flag: "shrine", fan: "keep", lotus: "keep", web: "roots",
    lance: "keep", abyss: "roots", rail: "relay",
  };

  function fpsWallProps({ mission, edges, cells, shortcut }) {
    const def = mission.definition;
    const kit = FPS_PROP_SETS[FPS_FURNISHINGS[def.crest || mission.id]];
    if (!kit) return [];
    // Utiliser les emplacements de départ, même après un combat ou une
    // collecte. L'ouverture de la traverse ne doit déplacer aucun objet.
    const [sx, sy, angle] = def.start;
    const gate = def.detour?.shortcut;
    const reserved = [def.start, def.altar, def.boss, def.partner,
      ...mission.lanterns.map(l => [l.x, l.y]),
      ...(def.doorCells || []).map(([x, y]) => [x + 0.5, y + 0.5])].filter(Boolean);
    if (def.detour) reserved.push([def.detour.x, def.detour.y]);
    const base = { map: def.map || MAPS[mission.mapIndex] };
    const candidates = [];
    for (const cell of cells) {
      const row = Math.floor(cell.y), col = Math.floor(cell.x);
      if (gate && Math.abs(gate.x - col) <= 1 && Math.abs(gate.y - row) <= 1) continue;
      let mask = edges[row][col];
      // Garder les seuils entre deux pièces libres.
      if (mask === 3 && !edges[row - 1][col] && !edges[row + 1][col]) continue;
      if (mask === 12 && !edges[row][col - 1] && !edges[row][col + 1]) continue;
      // Aux angles saillants des piliers, la maçonnerie n'occupe qu'une diagonale.
      if (!mask) {
        const up = edges[row - 1][col] & 3, down = edges[row + 1][col] & 3;
        if (!up && !down) continue;
        mask = up ? up | 4 : down | 8;
      }
      if (reserved.some(([u, v]) => Math.hypot(cell.x - u, cell.y - v) < 1.25)) continue;
      const x = cell.x + ((mask & 1) ? -0.26 : (mask & 2) ? 0.26 : 0);
      const y = cell.y + ((mask & 4) ? -0.26 : (mask & 8) ? 0.26 : 0);
      if (def.enemies.some(([u, v]) => Math.hypot(x - u, y - v) < 0.95)) continue;
      const dx = x - sx, dy = y - sy;
      const forward = dx * Math.cos(angle) + dy * Math.sin(angle);
      const side = dy * Math.cos(angle) - dx * Math.sin(angle);
      // Privilégier les bords du champ de vision, hors de l'axe du sabre.
      const entry = forward > 1 && forward < 8 && Math.abs(side) < forward * 0.51
        && lineOfSight(base, sx, sy, x, y);
      const corner = !edges[row][col] ? -0.85 : (x !== cell.x && y !== cell.y ? 0.38 : 0);
      const bonus = entry ? 3 - forward / 6 + (Math.abs(side) > forward * 0.1 ? 1 : 0) : 0;
      candidates.push({ x, y, score: cell.phase + bonus + corner });
    }
    const props = [];
    const limit = Math.ceil((cells.length - (shortcut ? 1 : 0)) / 11);
    for (const { x, y } of candidates.sort((a, b) => b.score - a.score)) {
      if (props.length >= limit) break;
      if (props.some(p => Math.hypot(p.x - x, p.y - y) < 2.45)) continue;
      const [file, width] = kit[props.length % kit.length];
      props.push({ id: `fps-${mission.id}-${file}-${x}-${y}`, x, y, file, width, image: worldPropImageByFile(file) });
    }
    return props;
  }

  // Niveau de détail : la réduction moyennée la plus proche de la taille à
  // l'écran. Un dessin plus grand que sa source reste au plus proche voisin.
  const textureMips = new WeakMap();
  function mipFor(image, bounds, shownWidth) {
    const ratio = bounds.w / Math.max(1, shownWidth * RENDER_SCALE_X);
    if (ratio < 2 || !rendering.module) return null;
    let levels = textureMips.get(image);
    if (!levels) {
      levels = rendering.module.mipChain(image, bounds.x, bounds.y, bounds.w, bounds.h);
      textureMips.set(image, levels);
    }
    return levels[Math.min(levels.length, Math.floor(Math.log2(ratio))) - 1] || null;
  }

  // Lampes, autel, coffre, lanternes et décors lumineux éclairent la salle.
  function bakeFpsLight(interior) {
    const { mission, lamp, cells } = interior;
    if (!rendering.module) return null;
    const unit = ([r, g, b]) => {
      const mean = (r + g + b) / 3;
      return [r, g, b].map(c => 0.45 + 0.55 * c / mean);
    };
    const sources = cells.filter(c => c.lit).map(c => ({ x: c.x, y: c.y, color: unit(lamp), power: 0.85 }));
    const extra = (item, color, power) => {
      if (item) sources.push({ x: item.x, y: item.y, color: unit(color), power });
    };
    if (!game.duel) extra(mission.altar, [255, 196, 92], 0.5);
    for (const lantern of mission.lanterns || []) extra(lantern, [255, 128, 190], 0.4);
    for (const prop of interior.props) {
      // Même teinte sur le verre, le reflet et les parois voisines.
      if (game.sceneryFires.has(prop.id)) extra(prop, [255, 108, 38], 0.34);
      const source = FPS_PROP_LIGHTS[prop.file];
      if (!source || game.brokenScenery.has(prop.id)) continue;
      const rgb = Number.parseInt(source.color.slice(1), 16);
      extra(prop, [rgb >> 16, rgb >> 8 & 255, rgb & 255], Math.min(0.45, source.radius * 0.8));
    }
    return rendering.module.bakeInterior({
      width: mission.map[0].length, height: mission.map.length,
      previous: interior.light,
      open: (x, y) => isFpsWalkableCell(mission.map[y]?.[x]), sources,
    });
  }

  // Foyers mesurés dans le cadre opaque de chaque sprite. Les deux feux
  // de la barrière restent indépendants lorsqu'un montant en cache un.
  const FPS_PROP_LIGHTS = {
    "brasero-fer": { color: "#ff6721", x: 0.5, y: 0.43, radius: 0.77 },
    "lanterne-pierre": { color: "#ffad52", x: 0.5, y: 0.41, radius: 0.58 },
    "moss-stone-lantern": { color: "#9ceac4", x: 0.5, y: 0.41, radius: 0.53 },
    "infected-root-cluster": { color: "#ed4eaf", x: 0.57, y: 0.64, radius: 0.34 },
    "quarantine-barrier": { color: "#ff4224", x: 0.12, y: 0.067, radius: 0.19, pair: true },
    "emergency-generator": { color: "#ff6330", x: 0.59, y: 0.59, radius: 0.15 },
    "vending-machine": { color: "#72d3ff", x: 0.37, y: 0.36, radius: 0.59 },
    "damaged-power-relay": { color: "#ff225b", x: 0.51, y: 0.39, radius: 0.36 },
    "sealed-cargo-crate": { color: "#28cdf8", x: 0.5, y: 0.52, radius: 0.26 },
    "cyber-shrine-lantern": { color: "#ff3588", x: 0.5, y: 0.44, radius: 0.78 },
    "coolant-pipe": { color: "#32dffc", x: 0.39, y: 0.29, radius: 0.21 },
  };

  // Un dégradé par couleur, partagé entre le foyer et son reflet.
  const fpsPropGlows = new Map();
  function fpsPropGlow(x, y, radius, color) {
    let spot = fpsPropGlows.get(color);
    if (!spot) {
      if (typeof document.createElement !== "function") return;
      spot = document.createElement("canvas");
      spot.width = spot.height = 64;
      const c = spot.getContext("2d");
      const glow = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      glow.addColorStop(0, color);
      glow.addColorStop(0.45, color + "62");
      glow.addColorStop(1, color + "00");
      c.fillStyle = glow;
      c.fillRect(0, 0, 64, 64);
      fpsPropGlows.set(color, spot);
    }
    ctx.drawImage(spot, x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawFpsPropFloor(lamp, center, ground, w, depth, focal, pulse) {
    const opacity = ctx.globalAlpha;
    // Sur le sol, le décalage d'un point vers la caméra allonge son
    // reflet selon la droite qui le relie au point de fuite.
    const compression = (ground - H / 2) / focal;
    ctx.save();
    ctx.transform(1, 0, (center - W / 2) / focal * 0.64, compression * 0.64, center, ground);
    ctx.globalAlpha = opacity * 0.96;
    fpsPropGlow(0, 0, w * 0.81, "#04020a");
    ctx.restore();
    if (!lamp) return;
    const radius = w * lamp.radius;
    for (let i = 0; i < (lamp.pair ? 2 : 1); i++) {
      const x = center + (lamp.x - 0.5) * w * (i ? -1 : 1);
      ctx.save();
      ctx.transform(1, 0, (x - W / 2) / focal, compression, x, ground);
      ctx.globalAlpha = opacity * pulse * 0.35;
      fpsPropGlow(0, radius, radius * 1.48, lamp.color);
      // Éclats discontinus sur les dalles, sans renforcer la lueur
      // à grande distance quand les lignes se confondent.
      if (depth < 3.5) {
        ctx.fillStyle = lamp.color;
        for (let j = 0; j < 5; j++) {
          const span = (0.32 - j * 0.045) * radius;
          ctx.globalAlpha = opacity * pulse * (0.18 - j * 0.025);
          ctx.fillRect(-span * (j % 2 ? 0.6 : 1.3), radius * (0.42 + j * 0.33),
            span * 2, Math.max(radius * 0.1, 1 / compression));
        }
      }
      ctx.restore();
    }
  }

  function drawFpsProp(prop, center, ground, w, depth, focal) {
    const bounds = opaqueGroundBoundsForImage(prop.image);
    const h = Math.round(w * bounds.h / bounds.w);
    const left = Math.round(center - w / 2), top = ground - h;
    const opacity = ctx.globalAlpha;
    if (game.brokenScenery.has(prop.id)) {
      const heat = (game.sceneryFires.get(prop.id)?.end || 0) - game.elapsed;
      drawFpsPropFloor(heat > 0 ? FPS_PROP_LIGHTS["brasero-fer"] : null,
        center, ground, w, depth, focal, clamp(heat, 0, 1) * opacity);
      drawSceneryDebris(prop, left, ground, w, true);
      return;
    }
    const lamp = FPS_PROP_LIGHTS[prop.file];
    const still = game.settings?.reducedMotion;
    const time = (still ? 0 : game.elapsed) + prop.x * 17 + prop.y * 11;
    const fire = prop.file === "brasero-fer";
    // Devant une cible, les couches lumineuses superposées doivent
    // s'effacer plus vite que le corps du décor.
    const emission = opacity * opacity;
    const pulse = 0.84 + Math.sin(time * (fire ? 6 : 2)) * 0.12;
    drawFpsPropFloor(lamp, center, ground, w, depth, focal, pulse * opacity);

    // La flamme passe derrière les barreaux du panier. Seule la lumière
    // diffuse recouvre le fer, comme le cadre des lanternes.
    if (fire) {
      ctx.globalAlpha = emission;
      for (let i = -2; i <= 2; i++) {
        const phase = i * 4 + time * 5;
        const length = h * (0.49 - 0.09 * Math.abs(i) + Math.sin(phase) * 0.095);
        for (let j = 0; j < 7; j++) {
          const x = center + w * (i * 0.116 + Math.sin(phase + j * 0.77) * j * 0.01);
          const width = w * (0.18 - j * 0.025);
          ctx.fillStyle = j < 2 ? "#ffda62" : j < 4 ? "#ff9422" : "#fc4e0e";
          ctx.fillRect(Math.round(x - width / 2), Math.round(top + h * 0.52 - length * (j + 1) / 7),
            Math.ceil(width), Math.ceil(length / 7) + 1);
        }
        if (!still && depth < 4) {
          const t = (time * 0.83 + i * 0.4) % 1;
          ctx.fillStyle = "#ffb54d";
          ctx.globalAlpha = emission * (1 - t);
          ctx.fillRect(Math.round(center + w * (i * 0.11 + 0.05 * Math.sin(phase))),
            Math.round(top + h * (0.1 - t * 0.38)), 1, Math.ceil(w / 40));
          ctx.globalAlpha = emission;
        }
      }
      ctx.globalAlpha = opacity;
    }
    const mip = mipFor(scenerySurface(prop.image), bounds, w);
    if (mip) ctx.drawImage(mip, 0, 0, mip.width, mip.height, left, top, w, h);
    else drawOpaqueBitmap(prop.image, left, top, w, h, bounds);
    if (prop.file === "bassin-purification" && !still && depth < 4) {
      const t = time * 1.8 % 1;
      const spout = left + 0.715 * w;
      ctx.fillStyle = "#a9f5ff";
      ctx.globalAlpha = opacity * 0.72;
      ctx.fillRect(spout - w * 0.005, top + h * (0.26 + 0.13 * t * t), w * 0.01, h * 0.03);
      ctx.globalAlpha = opacity * (1 - t);
      ctx.fillRect(spout - w * t * 0.07, top + h * 0.416, w * t * 0.14, 1);
    }
    if (!lamp) return;
    const x = left + lamp.x * w, y = top + lamp.y * h;
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = emission * pulse;
    if (prop.file === "lanterne-pierre") {
      ctx.fillStyle = "#ffb94b";
      for (const offset of [-0.17, 0.05]) ctx.fillRect(x + w * offset, y - h * 0.04, w * 0.12, h * 0.08);
    } else if (prop.file === "moss-stone-lantern") {
      ctx.fillStyle = "#aeefcb";
      ctx.fillRect(x - w * 0.1, y - h * 0.03, w * 0.2, h * 0.06);
    }
    ctx.globalAlpha = emission * pulse * (prop.file === "vending-machine" ? 0.36 : 0.66);
    fpsPropGlow(x, y, w * lamp.radius, lamp.color);
    if (lamp.pair) fpsPropGlow(left + (1 - lamp.x) * w, y, w * lamp.radius, lamp.color);
  }

  // Trier les accessoires avec les adversaires et les objectifs. Un objet
  // au premier plan s'estompe devant une cible, comme les paravents en 2D.
  function drawFpsSceneObjects(interior, player, objects = [], mission = null) {
    const cos = Math.cos(player.angle), sin = Math.sin(player.angle);
    const focal = W / (2 * Math.tan(FOV / 2));
    const visible = [];
    for (const piece of game.looseArmor) {
      if (!mission || piece.mission !== mission) continue;
      const travel = armorTravel(piece);
      const dx = piece.x + piece.dx * travel - player.x, dy = piece.y + piece.dy * travel - player.y;
      const depth = dx * cos + dy * sin;
      if (depth < 0.55 || depth > 9) continue;
      const center = W / 2 + (dy * cos - dx * sin) * focal / depth;
      visible.push({ piece, center, depth });
    }
    if (mission && !game.settings?.reducedMotion) {
      if (interior?.mission === mission) projectLampWings(interior, player, visible, cos, sin, focal);
      for (const flight of game.sceneryFlights) {
        if (flight.mission === mission) sceneryTrail(flight, player, visible);
      }
    }
    for (const e of objects) {
      const dx = e.x - player.x, dy = e.y - player.y;
      const depth = dx * cos + dy * sin;
      if (depth < 0.12) continue;
      const side = dy * cos - dx * sin;
      visible.push({ e, depth, center: W / 2 + side * focal / depth,
        dist: Math.hypot(dx, dy), angle: Math.atan2(side, depth) });
    }
    for (const prop of interior?.props || []) {
      const dx = prop.x - player.x, dy = prop.y - player.y;
      const depth = dx * cos + dy * sin;
      if (depth < 0.6 || depth > 9) continue;
      const center = Math.round(W / 2 + (dy * cos - dx * sin) * focal / depth);
      const w = Math.round(H * prop.width / depth);
      if (center + w / 2 < 0 || center - w / 2 > W) continue;
      visible.push({ prop, depth, center, w });
    }
    visible.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < visible.length; i++) {
      if (visible[i].piece) {
        const { piece, depth, center } = visible[i];
        const scale = H / depth;
        ctx.save();
        if (clipBillboardToDepth(center - scale * 0.15, scale * 0.3, depth)) {
          drawLooseArmor(piece, center, H / 2 + Math.round(scale / 2), scale);
        }
        ctx.restore();
        continue;
      }
      if (visible[i].wing) {
        drawFpsWing(visible[i], interior);
        continue;
      }
      if (visible[i].trail) {
        drawSceneryMote(visible[i].trail);
        continue;
      }
      const { prop, depth, center, w, e, dist, angle } = visible[i];
      if (!prop) {
        if (e === mission.altar) drawFpsAltar(mission, dist, angle);
        else if (e === mission.detour) drawFpsCache(dist, angle);
        else if (mission.lanterns.includes(e)) drawFpsLantern(dist, angle);
        else drawFpsEnemy(e, dist, angle);
        continue;
      }
      const ground = H / 2 + Math.round(H / (2 * depth));
      ctx.save();
      if (clipBillboardToDepth(center - w / 2, w, depth, w) && bitmapReady(prop.image)) {
        let opacity = 1;
        for (let j = 0; j < i; j++) {
          const target = visible[j];
          if (!target.e || target.center < 0 || target.center >= W
              || target.depth > game.fps.zBuffer[Math.floor(target.center / 2)]) continue;
          const gap = Math.abs(center - target.center) - w / 2;
          opacity = Math.min(opacity, 0.35 + 0.65 * clamp(gap * target.depth / (H * 0.2), 0, 1));
        }
        ctx.globalAlpha = opacity * Math.min(1, (depth - 0.6) * 2, (9 - depth) / 4);
        drawFpsProp(prop, center, ground, w, depth, focal);
        // Repère dans le même plan que la cible. Un ennemi plus proche
        // le recouvre et le découpage des murs reste actif.
        if (!game.duel && mission && prop.id && Math.abs(center - W / 2) <= w / 2
            && depth < 6 && game.fps.zBuffer[W / 4] >= depth
            && SCENERY_MATERIAL[prop.file] && !game.brokenScenery.has(prop.id)) {
          const burst = SCENERY_BURSTS[SCENERY_MATERIAL[prop.file]];
          const y = Math.round(Math.min(H - 48, ground - w * 0.39));
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = opacity;
          ctx.translate(center, y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = "#14101a";
          ctx.fillRect(-6, -6, 12, 12);
          ctx.strokeStyle = burst?.color || "#ffe6b4";
          ctx.lineWidth = 1;
          ctx.strokeRect(-4.5, -4.5, 9, 9);
          if (nextSceneryFlight(prop, mission, burst ? SCENERY_MATERIAL[prop.file] : "impact")) {
            ctx.strokeRect(-7.5, -7.5, 15, 15);
          }
          if (burst) {
            ctx.fillStyle = burst.core;
            ctx.fillRect(-2, -2, 4, 4);
          }
        }
      }
      ctx.restore();
    }
  }

  function updateLampWings(mission, dt) {
    if (game.settings?.reducedMotion || fpsInterior?.mission !== mission) return;
    const { x, y } = mission.player;
    const radius = game.rangedViewTimer > 0 ? 4 : game.attackTimer > 0 ? 2.8 : 1.6;
    for (const group of fpsInterior.wings) {
      group.time += dt;
      const alert = Math.hypot(group.x - x, group.y - y) < radius && lineOfSight(mission, x, y, group.x, group.y);
      group.spread = approach(group.spread, alert ? 1 : 0, (alert ? 4 : 0.55) * dt);
    }
  }

  function projectLampWings(interior, player, visible, cos, sin, focal) {
    for (const group of interior.wings) {
      if (Math.abs(group.x - player.x) > 7 || Math.abs(group.y - player.y) > 7) continue;
      // L'envol entier tient dans une case vide, entre le plafond et les têtes.
      for (let i = 0; i < 3; i++) {
        const t = group.time * (1.6 + i * 0.42) + group.phase * TAU + i * 2;
        const radius = 0.14 + i * 0.04 + group.spread * 0.16;
        const dx = group.x - player.x + Math.cos(t) * radius;
        const dy = group.y - player.y + Math.sin(t) * radius;
        const depth = dx * cos + dy * sin;
        if (depth < 0.68 || depth > 7) continue;
        const center = W / 2 + (dy * cos - dx * sin) * focal / depth;
        if (center < -20 || center > W + 20) continue;
        const z = 0.75 + 0.055 * Math.sin(t * 2.3) + group.spread * 0.12;
        visible.push({ wing: true, center, depth, y: H / 2 + (0.5 - z) * H / depth, beat: t * 8 });
      }
    }
  }

  function drawFpsWing({ center, depth, y, beat }, interior) {
    const scale = H * 0.009 / depth;
    ctx.save();
    if (clipBillboardToDepth(center - 5 * scale, 10 * scale, depth, 5 * scale)) {
      ctx.translate(Math.round(center), Math.round(y));
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.min(1, (depth - 0.68) * 3, (7 - depth) / 2);
      drawLampWing(0, 0, beat, interior.scheme.atlasId !== "feudal");
    }
    ctx.restore();
  }

  // Chaque source correspond au caisson de plafond et à sa tache au sol.
  // Une seule texture de diffusion par lieu, projetée sur les axes des lampes.
  function fpsLightShaft(interior) {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 128;
    const c = canvas.getContext("2d");
    const image = c.createImageData(canvas.width, canvas.height);
    const [r, g, b] = interior.lamp;
    const neon = interior.scheme.atlasId !== "feudal";
    let offset = 0;
    for (let y = 0; y < canvas.height; y++) {
      const t = y / canvas.height * 1.12 - 0.12;
      const radius = (neon ? 0.36 : 0.24) + t * 0.58;
      const haze = 0.15 * (1 - t) ** 2 + 0.05;
      for (let x = 0; x < canvas.width; x++) {
        const u = (x + 0.5) / canvas.width * 2 - 1;
        const edge = Math.abs(u / radius);
        const bands = neon ? 1 : 0.85 + 0.15 * Math.cos(edge * 14);
        const halo = Math.max(0, 1 - u * u - 53 * t * t);
        const shaft = clamp((1 - edge) * 2, 0, 1) * clamp(Math.min(1 - t, t + 0.06) * 11, 0, 1);
        image.data[offset++] = r;
        image.data[offset++] = g;
        image.data[offset++] = b;
        image.data[offset++] = 255 * (0.32 * halo * halo + haze * shaft * bands);
      }
    }
    c.putImageData(image, 0, 0);
    return canvas;
  }

  // Phases fixes par case. Un demi-tour, une pause ou un rechargement du
  // panneau lumineux ne doit pas faire sauter les grains d'un couloir à l'autre.
  function fpsAirCells(mission) {
    const cells = [];
    mission.map.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!isFpsWalkableCell(row[x])) continue;
        const phase = ((x * 137 + y * 61 + x * y * 13) % 211) / 211;
        cells.push({ x: x + 0.5, y: y + 0.5, lit: fpsCellLit(x, y), phase });
      }
    });
    return cells;
  }

  // La goutte atteint le sol aux trois quarts du cycle. Les derniers
  // instants dessinent les reflets d'une onde au niveau du plancher.
  function drawFpsRipple(side, depth, focal, t, color) {
    const radius = 0.11 * Math.sqrt(t);
    ctx.fillStyle = color;
    ctx.globalAlpha = (1 - t) * 0.44;
    for (let i = 0; i < 16; i++) {
      const angle = TAU * i / 16;
      const d = depth + radius * Math.sin(angle);
      if (d < 1) continue;
      const u = Math.round(W / 2 + focal * (side + radius * Math.cos(angle)) / d);
      const v = Math.round(H / 2 + H / (2 * d));
      if (u >= 0 && u < W && d < game.fps.zBuffer[u >> 1]) ctx.fillRect(u, v, 2, 1);
    }
  }

  function drawFpsAtmosphere(interior) {
    if (!interior) return;
    const { mission, air, cells, shaft } = interior;
    const p = mission.player;
    const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
    const plane = Math.tan(FOV / 2);
    const focal = W / (2 * plane);
    const still = game.settings?.reducedMotion;
    const time = still ? 0 : game.elapsed;
    const ember = air === "ember", spore = air === "spore", data = air === "data";
    const speed = FPS_AIR[air].speed;
    const color = ember ? "#ff9d53" : data ? "#6fefff" : `rgb(${interior.lamp})`;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const cell of cells) {
      const dx = cell.x - p.x, dy = cell.y - p.y;
      const depth = dx * cos + dy * sin;
      const side = dy * cos - dx * sin;
      if (depth < -0.3 || depth > 9 || Math.abs(side) > depth * plane + 0.75) continue;
      const seed = cell.phase * TAU;
      if (cell.lit && depth > 0.55) {
        const center = W / 2 + focal * side / depth;
        const width = focal * 0.93 / depth;
        const height = H / depth;
        const left = center - width / 2;
        ctx.save();
        if (clipBillboardToDepth(left, width, depth)) {
          const fade = Math.min(1, (depth - 0.55) * 2, (9 - depth) / 5);
          const pulse = ember ? Math.sin(time * 5 + seed) * 0.09 : 0;
          ctx.globalAlpha = fade * (0.79 + pulse + Math.sin(time * 1.5 + seed) * 0.08);
          ctx.drawImage(shaft, left, H / 2 - height * 0.62, width, height * 1.12);
        }
        ctx.restore();
      }
      if (still || depth > 6.5) continue;
      // Coordonnées du monde avant projection. La chute des gouttes
      // s'accélère et les braises montent avec l'air chaud.
      const count = cell.lit ? 6 : 2;
      for (let i = 0; i < count; i++) {
        const drip = air === "drip" && cell.lit && i === 0;
        const phase = seed + i * 2.4;
        const t = (time * (drip ? 0.68 : speed * (0.8 + 0.08 * i)) + cell.phase + i * 0.618) % 1;
        const z = drip ? 1 - (t / 0.75) ** 2 : (ember || spore) ? t : 1 - t;
        const sway = data || drip ? 0 : Math.sin(t * TAU + phase) * 0.103;
        const x = dx + Math.cos(phase) * 0.31 + sway;
        const y = dy + Math.sin(phase * 2) * 0.32 - sway * 0.6;
        const d = x * cos + y * sin;
        if (d < 0.32 || d > 6) continue;
        const lateral = y * cos - x * sin;
        if (drip && z <= 0) {
          drawFpsRipple(lateral, d, focal, (t - 0.75) * 4, color);
          continue;
        }
        const u = Math.round(W / 2 + focal * lateral / d);
        const v = Math.round(H / 2 + (0.5 - z) * H / d);
        if (u < 0 || u >= W || v < 0 || v >= H || d > game.fps.zBuffer[u >> 1]) continue;
        const fade = Math.min(1, (d - 0.32) * 3, (6 - d) / 2, t * 6, (1 - t) * 6);
        const size = clamp(Math.round(2.4 / d), 1, 3);
        ctx.globalAlpha = fade * (cell.lit ? 0.74 : 0.35);
        ctx.fillStyle = data && i % 3 === 0 ? "#fd48c6" : color;
        ctx.fillRect(u, v, size, drip ? size * 4 : data ? size * 2 : size);
        if (air === "spark") {
          ctx.globalAlpha *= 0.5;
          ctx.fillRect(u - size, v, size * 3, 1);
          ctx.fillRect(u, v - size, 1, size * 3);
        } else if (air === "petal") {
          ctx.fillRect(u + size, v + Math.round(sway * 11), size, 1);
        } else if (spore || ember) {
          ctx.globalAlpha *= 0.18;
          ctx.fillRect(u - size, v - size, size * 3, size * 3);
        } else if (data) {
          ctx.globalAlpha *= 0.38;
          ctx.fillRect(u, v - 3 * size, size, size * 2);
        }
      }
    }
    ctx.restore();
  }

  // Réductions du sol par moyenne de quatre texels. `step` est le nombre de
  // texels sautés entre deux colonnes : au-delà d'un, le motif scintille.
  function fpsFloorMip(source, step) {
    source.mips ||= [{ pixels: source.pixels, size: source.size, shift: 0 }];
    const level = clamp(Math.round(Math.log2(Math.max(1, step))), 0, 4);
    while (source.mips.length <= level) {
      const previous = source.mips.at(-1);
      const size = previous.size / 2;
      const pixels = new Uint8ClampedArray(size * size * 4);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 4; c++) {
        const at = (y * 2 * previous.size + x * 2) * 4 + c;
        const row = previous.size * 4;
        pixels[(y * size + x) * 4 + c] = (previous.pixels[at] + previous.pixels[at + 4]
          + previous.pixels[at + row] + previous.pixels[at + row + 4]) / 4;
      }
      source.mips.push({ pixels, size, shift: previous.shift + 1 });
    }
    return source.mips[level];
  }

  function drawFpsFloor(player, scheme, interior, target) {
    const source = interior?.source;
    const render = ensureFpsFloorRenderSurface();
    if (!render) {
      drawFpsFloorFallback(player, scheme, target);
      return;
    }

    // En pause ou à l'arrêt, conserver les deux plans tant que l'angle,
    // le lieu et la position de la caméra ne changent pas.
    if (interior && render.interior === interior && render.light === interior.light && render.x === player.x
      && render.y === player.y && render.angle === player.angle) {
      target.drawImage(render.canvas, 0, 0, W, H);
      return;
    }
    render.interior = interior;
    render.light = interior?.light;
    render.x = player.x;
    render.y = player.y;
    render.angle = player.angle;
    const renderWidth = render.canvas.width;
    const horizon = render.canvas.height / 2;
    const output = render.image.data;
    const directionX = Math.cos(player.angle);
    const directionY = Math.sin(player.angle);
    const planeScale = Math.tan(FOV / 2);
    const planeX = -directionY * planeScale;
    const planeY = directionX * planeScale;
    const size = FPS_PLANE_SIZE;
    const wrap = size - 1;
    const baked = interior?.light;
    const floorScale = size * scheme.floorScale;
    const [r, g, b] = interior?.lamp || [0, 0, 0];
    const court = interior?.court;
    const shortcut = interior?.shortcut;
    const passage = interior?.passage;
    const centerX = court ? court.start[0] : 0;
    const centerY = court ? (court.start[1] + court.boss[1]) / 2 : 0;
    const [fogR, fogG, fogB] = scheme.fog;

    for (let row = 0; row < horizon; row++) {
      // Même plan de caméra que les rayons des murs, échantillonné au
      // centre des pixels. Les plans horizontaux sont symétriques autour
      // de la hauteur de l'œil et se rejoignent sur l'horizon.
      const distance = Math.min(30, horizon / (row + 0.5));
      const stepX = 2 * distance * planeX / renderWidth;
      const stepY = 2 * distance * planeY / renderWidth;
      let worldX = player.x + distance * (directionX - planeX) + stepX / 2;
      let worldY = player.y + distance * (directionY - planeY) + stepY / 2;
      const fog = clamp((distance - 1.2) / 13, 0, 0.9);
      const exposure = 1 - fog;
      const texels = source && fpsFloorMip(source, 2 * distance * planeScale / renderWidth * floorScale);
      let floor = (horizon + row) * renderWidth * 4;
      let roof = (horizon - row - 1) * renderWidth * 4;
      let cellX = NaN;
      let cellY = NaN;
      let edges = 0;
      let lit = false;
      let threshold = false;
      let ceiling;
      for (let column = 0; column < renderWidth; column++, worldX += stepX, worldY += stepY) {
        // Les plans se partagent un texel 2 × 2. Garder les deux bords
        // visibles quand la cloison finit au milieu d'un texel.
        if (wallHalfHeights[column] >= 2 * (row + 1)) {
          floor += 4;
          roof += 4;
          continue;
        }
        const x = Math.floor(worldX);
        const y = Math.floor(worldY);
        if (x !== cellX || y !== cellY) {
          cellX = x;
          cellY = y;
          threshold = (shortcut && shortcut.x === x && shortcut.y === y)
            || (passage && passage.x === x && passage.y === y);
          edges = interior?.edges[y]?.[x] || 0;
          lit = fpsCellLit(x, y);
          ceiling = interior?.ceiling[lit ? 1 : 0];
        }
        const u = worldX - x;
        const v = worldY - y;
        const edge = Math.min(
          edges & 1 ? u : 1, edges & 2 ? 1 - u : 1,
          edges & 4 ? v : 1, edges & 8 ? 1 - v : 1,
        );
        const contact = Math.min(1, 0.37 + edge * 3.4);
        const pool = lit ? Math.max(0, 1 - 4 * ((u - .5) ** 2 + (v - .5) ** 2)) : 0;
        let red = exposure * contact * (0.72 + 0.31 * pool), green = red, blue = red;
        if (baked) {
          // Interpolation bilinéaire de la carte de lumière.
          const bx = clamp(worldX * baked.resolution - 0.5, 0, baked.width - 1.001);
          const by = clamp(worldY * baked.resolution - 0.5, 0, baked.height - 1.001);
          const ix = bx | 0, iy = by | 0, tx = bx - ix, ty = by - iy;
          const at = (iy * baked.width + ix) * 3, under = at + baked.width * 3;
          const map = baked.data;
          const a = (1 - tx) * (1 - ty), b2 = tx * (1 - ty), c2 = (1 - tx) * ty, d2 = tx * ty;
          const base = exposure * contact;
          red = base * Math.min(1.6, 0.26 + map[at] * a + map[at + 3] * b2 + map[under] * c2 + map[under + 3] * d2);
          green = base * Math.min(1.6, 0.26 + map[at + 1] * a + map[at + 4] * b2 + map[under + 1] * c2 + map[under + 4] * d2);
          blue = base * Math.min(1.6, 0.26 + map[at + 2] * a + map[at + 5] * b2 + map[under + 2] * c2 + map[under + 5] * d2);
        }
        let glow = exposure * pool * pool * 0.105;
        if (court) {
          // Cercles de pigment au sol, ancrés en coordonnées de la salle.
          const radius2 = (worldX - centerX) ** 2 + (worldY - centerY) ** 2;
          const pigment = Math.abs(radius2 - 4.0) < 0.11 || Math.abs(radius2 - 3.42) < 0.05
            || Math.abs(radius2 - 0.28) < 0.028;
          if (pigment) glow += 0.4 * exposure * contact;
        }
        const fx = Math.floor(worldX * floorScale) & wrap;
        const fy = Math.floor(worldY * floorScale) & wrap;
        const offset = texels
          ? ((fy >> texels.shift) * texels.size + (fx >> texels.shift)) * 4 : 0;
        const pixel = source ? 0 : proceduralFpsFloorSample(worldX, worldY, scheme);
        output[floor++] = (texels ? texels.pixels[offset] : pixel & 255) * red + fogR * fog + r * glow;
        output[floor++] = (texels ? texels.pixels[offset + 1] : pixel >> 8 & 255) * green + fogG * fog + g * glow;
        output[floor++] = (texels ? texels.pixels[offset + 2] : pixel >> 16 & 255) * blue + fogB * fog + b * glow;
        output[floor++] = 255;
        if (threshold && passage?.x === x && passage.y === y) {
          // Éclats anguleux au pied des montants. Laisser voir le matériau
          // d'origine entre les fragments, avec une tranche plus claire.
          const a = u * 13 + v * 4, b2 = v * 17 - u * 3 + 4;
          const i = Math.floor(a), j = Math.floor(b2);
          const chip = ((i * 43 + j * 19 + i * j * 7) % 31) / 31;
          const dx = a - i - 0.25 - chip * 0.45, dy = b2 - j - 0.55;
          if (edge < 0.05 + chip * 0.19 && Math.abs(dx) + Math.abs(dy) * 0.75 < 0.27 + chip * 0.16) {
            const value = exposure * (dy < -0.16 ? 154 : dy > 0.18 ? 43 : 54 + chip * 54);
            const wood = scheme.atlasId === "feudal";
            output[floor - 4] = value * (wood ? 1.15 : 0.72);
            output[floor - 3] = value * 0.89;
            output[floor - 2] = value * (wood ? 0.66 : 1.12);
          }
        } else if (threshold) {
          // Deux chevrons incrustés dans le sol pointent vers l'autel.
          const across = Math.abs(shortcut.dx ? v - 0.5 : u - 0.5);
          const along = (u - 0.5) * shortcut.dx + (v - 0.5) * shortcut.dy;
          if (across < 0.34 && Math.abs(Math.abs(along + across * 0.7 - 0.12) - 0.16) < 0.045) {
            output[floor - 4] += exposure * 42;
            output[floor - 3] += exposure * 196;
            output[floor - 2] += exposure * 146;
          }
        }
        const uv = (Math.floor(v * size) * size + Math.floor(u * size)) * 4;
        output[roof++] = ceiling ? ceiling[uv] * exposure + fogR * fog : fogR;
        output[roof++] = ceiling ? ceiling[uv + 1] * exposure + fogG * fog : fogG;
        output[roof++] = ceiling ? ceiling[uv + 2] * exposure + fogB * fog : fogB;
        output[roof++] = 255;
      }
    }
    render.context.putImageData(render.image, 0, 0);
    target.drawImage(render.canvas, 0, 0, W, H);
  }

  function fpsWallTileIndex(hit, scheme = currentFpsMaterialScheme()) {
    const mission = currentMission();
    const def = currentMission().definition;
    const mapWidth = mission.map[0]?.length || 0;
    const mapHeight = mission.map.length;
    const boundary = hit.mapX <= 0
      || hit.mapY <= 0
      || hit.mapX >= mapWidth - 1
      || hit.mapY >= mapHeight - 1;
    const altarDistance = Math.hypot(
      hit.mapX + 0.5 - mission.altar.x,
      hit.mapY + 0.5 - mission.altar.y,
    );
    if (altarDistance <= 2.25) return scheme.altarWall;
    if (
      Array.isArray(def.doorCells)
      && def.doorCells.some(([mapX, mapY]) => mapX === hit.mapX && mapY === hit.mapY)
    ) {
      return scheme.doorWall;
    }
    if (boundary) return scheme.boundaryWall;
    if (
      game.fps.current === 0
        ? hit.mapX >= 8 && hit.mapY >= 8
        : hit.mapX <= 6 && hit.mapY <= 6
    ) {
      return scheme.chamberWall;
    }
    return scheme.coreWall;
  }

  function wallTint(data, at) {
    const r = data[at], g = data[at + 1], b = data[at + 2];
    const level = Math.max(r, g, b, 0.001);
    const shade = clamp(0.62 - level, 0, 0.5);
    if (shade > 0.02) return `rgba(4, 5, 14, ${shade.toFixed(3)})`;
    const [cr, cg, cb] = [r, g, b].map(c => Math.round(235 * c / level));
    return `rgba(${cr}, ${cg}, ${cb}, ${clamp((level - 0.6) * 0.14, 0, 0.13).toFixed(3)})`;
  }

  function drawFpsWallColumn(hit, columnX, top, wallHeight, corrected, scheme, interior, ctx) {
    const atlas = fpsAtlasBitmap(scheme.atlasId);
    if (interior || bitmapReady(atlas)) {
      const tile = interior?.wallTiles[hit.mapY]?.[hit.mapX] ?? fpsWallTileIndex(hit, scheme);
      let image = atlas;
      let [tileX, tileY, tileWidth, tileHeight] = fpsAtlasTileRect(scheme.atlasId, tile);
      if (interior) {
        const gate = interior.locked;
        const weak = interior.weakWall;
        if (weak && weak.x === hit.mapX && weak.y === hit.mapY) {
          image = interior.fracture ||= crackedWallPanel(interior, tile);
        } else if (gate && gate.x === hit.mapX && gate.y === hit.mapY) {
          image = interior.shutter ||= fpsPanel(interior, scheme.doorWall, false, false, true);
        } else {
          const lit = fpsCellLit(hit.mapX, hit.mapY)
            && tile !== scheme.altarWall && tile !== scheme.doorWall;
          const index = tile * 2 + (lit ? 1 : 0);
          image = interior.walls[index] ||= fpsPanel(interior, tile, lit, false);
        }
        image = mipFor(image, { x: 0, y: 0, w: image.width, h: image.height }, wallHeight) || image;
        tileX = tileY = 0;
        tileWidth = tileHeight = image.width;
      }
      const sourceX = tileX + clamp(Math.floor(hit.texture * tileWidth), 0, tileWidth - 1);
      ctx.drawImage(image, sourceX, tileY, 1, tileHeight, columnX, top, 2, wallHeight);
      if (hit.side === 1) {
        ctx.fillStyle = "rgba(5, 7, 11, .12)";
        ctx.fillRect(columnX, top, 2, Math.ceil(wallHeight));
      }
      const baked = interior?.light;
      if (baked) {
        // Lumière reçue juste devant la cloison, du côté du joueur.
        const back = hit.side === 0 ? [hit.x < hit.mapX + 0.5 ? -0.07 : 0.07, 0] : [0, hit.y < hit.mapY + 0.5 ? -0.07 : 0.07];
        const lx = clamp(Math.floor((hit.x + back[0]) * baked.resolution), 0, baked.width - 1);
        const ly = clamp(Math.floor((hit.y + back[1]) * baked.resolution), 0, baked.height - 1);
        const at = (ly * baked.width + lx) * 3;
        const tints = baked.wallTints ||= [];
        ctx.fillStyle = tints[at / 3] ||= wallTint(baked.data, at);
        ctx.fillRect(columnX, top, 2, wallHeight);
      }
      const fogAlpha = clamp((corrected - 2.2) / 15, 0, 0.78);
      if (fogAlpha > 0) {
        const fog = scheme.fog;
        ctx.fillStyle = `rgba(${fog[0]}, ${fog[1]}, ${fog[2]}, ${fogAlpha})`;
        ctx.fillRect(columnX, top, 2, Math.ceil(wallHeight));
      }
      return;
    }

    const fog = clamp(1 - corrected / 15, 0.18, 1);
    const stripe = Math.floor(hit.texture * 8) % 2;
    const base = scheme.atlasId === "contemporary"
      ? [72, 78, 84]
      : (scheme.atlasId === "cyber"
        ? [28, 42, 66]
        : (game.fps.current === 0 ? [84, 60, 54] : [66, 49, 58]));
    ctx.fillStyle = `rgb(${Math.floor(base[0] * fog + stripe * 9)},${Math.floor(base[1] * fog)},${Math.floor(base[2] * fog)})`;
    ctx.fillRect(columnX, top, 2, Math.ceil(wallHeight));
  }

  function projectFpsEntity(distance, angle, worldHeight = 1, aspect = 1) {
    const corrected = Math.max(0.12, distance * Math.cos(angle));
    const projection = H / corrected;
    const screenX = W / 2 + Math.tan(angle) * (W / 2) / Math.tan(FOV / 2);
    const groundY = H / 2 + Math.round(projection / 2);
    const height = clamp(projection * worldHeight, 8, H * 2.2);
    return {
      corrected,
      screenX,
      groundY,
      height,
      width: height * aspect,
      top: groundY - height,
    };
  }

  function clipBillboardToDepth(left, width, corrected, margin = 0) {
    const firstRay = Math.max(0, Math.floor((left - margin) / 2));
    const lastRay = Math.min(game.fps.zBuffer.length - 1, Math.ceil((left + width + margin) / 2) - 1);
    if (firstRay > lastRay) return false;
    let visible = false;
    let start = -1;
    ctx.beginPath();
    // Fusionner les colonnes contiguës, en gardant la précision du z-buffer.
    for (let ray = firstRay; ray <= lastRay + 1; ray++) {
      if (ray <= lastRay && corrected <= game.fps.zBuffer[ray]) {
        if (start < 0) start = ray;
      } else if (start >= 0) {
        // La pénombre peut déborder du sprite, sans révéler un objet
        // entièrement occulté derrière le mur.
        if (ray * 2 > left && start * 2 < left + width) {
          visible = true;
          ctx.rect(start * 2, -2, (ray - start) * 2, H + 4);
        }
        start = -1;
      }
    }
    if (visible) ctx.clip();
    return visible;
  }

  function fpsEnemyAnimation(enemy, corrected) {
    if (enemy.dying || enemy.hp <= 0) return "death";
    if (enemy.hurtTimer > 0 || enemy.flash > 0) return "hurt";
    if (enemy.attack > 0) return "attack";
    return Math.abs(enemy.ai?.moveVelocity || 0) > 0.01 ? "move" : "idle";
  }

  function fpsEnemyViewDirection(enemy, player = currentMission().player) {
    const heading = ensureFpsEnemyAi(enemy).heading;
    const towardViewer = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    const relative = normalizeAngle(heading - towardViewer);
    // Garder 3° de marge au changement d'octant pour éviter le va-et-vient
    // profil/diagonale. L'octant reste indépendant de la planche affichée
    // pendant le chargement et des deux profils inversés de la miko.
    const step = Math.PI / 4;
    const count = FPS_ENEMY_DIRECTIONS.length;
    if (enemy.viewOctant == null
        || Math.abs(normalizeAngle(relative - enemy.viewOctant * step)) > step / 2 + Math.PI / 60) {
      enemy.viewOctant = (Math.round(relative / step) + count) % count;
    }
    const direction = FPS_ENEMY_DIRECTIONS[enemy.viewOctant];
    return {
      direction,
      // Ce miroir ne sert qu'au secours historique. Les banques 8 directions
      // sont toujours dessinees telles qu'elles ont ete exportees.
      mirror: direction.includes("right")
        || (direction === "back" && Math.sin(heading) > 0),
      relative,
    };
  }

  function drawDirectionalAnimationSprite(
    animationSet,
    animation,
    frame,
    centerX,
    y,
    width,
    height,
    viewFacing,
  ) {
    const direction = viewFacing?.direction || "left";
    if (!["front", "back"].includes(direction)) {
      ctx.save();
      ctx.translate(centerX, 0);
      ctx.scale(viewFacing?.mirror ? -1 : 1, 1);
      const drawn = drawAnimationSprite(
        animationSet,
        animation,
        frame,
        -width / 2,
        y,
        width,
        height,
      );
      ctx.restore();
      return drawn;
    }

    let drawn = false;
    const drawHalf = (leftHalf, mirror) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        centerX + (leftHalf ? -width / 2 : 0),
        y,
        width / 2,
        height,
      );
      ctx.clip();
      ctx.translate(centerX, 0);
      ctx.scale(mirror ? -1 : 1, 1);
      drawn = drawAnimationSprite(
        animationSet,
        animation,
        frame,
        -width / 2,
        y,
        width,
        height,
      ) || drawn;
      ctx.restore();
    };
    if (direction === "front") {
      drawHalf(true, false);
      drawHalf(false, true);
      if (animation !== "death") {
        const eyeSize = clamp(Math.round(width * 0.025), 1, 4);
        const eyeY = Math.round(y + height * 0.225);
        const eyeGap = Math.max(2, Math.round(width * 0.055));
        ctx.fillStyle = "#d8ef75";
        ctx.fillRect(centerX - eyeGap - eyeSize, eyeY, eyeSize, eyeSize);
        ctx.fillRect(centerX + eyeGap, eyeY, eyeSize, eyeSize);
      }
    } else {
      drawHalf(true, true);
      drawHalf(false, false);
      ctx.fillStyle = "rgba(10, 10, 14, .2)";
      ctx.fillRect(
        Math.round(centerX - width * 0.16),
        Math.round(y + height * 0.08),
        Math.round(width * 0.32),
        Math.round(height * 0.27),
      );
    }
    return drawn;
  }

  function fpsEnemyAnimationFrame(enemy, animation, spriteIndex) {
    if (animation === "death") {
      return Math.min(5, Math.floor(clamp(
        1 - (enemy.deathTimer || 0) / ENEMY_DEATH_DURATION,
        0,
        0.999,
      ) * 6));
    }
    if (animation === "hurt") {
      return Math.min(5, Math.floor(clamp(
        1 - (enemy.hurtTimer || 0) / ENEMY_HURT_DURATION,
        0,
        0.999,
      ) * 6));
    }
    if (animation === "attack") {
      return Math.min(5, Math.floor(clamp(
        1 - enemy.attack / Math.max(0.01, enemy.attackDuration || 0.68),
        0,
        0.999,
      ) * 6));
    }
    return Math.floor((game.elapsed * 1000 + spriteIndex * 113) / (animation === "move" ? 105 : 155)) % 6;
  }

  function drawFpsLantern(distance, angle) {
    const { screenX, groundY, height, corrected } = projectFpsEntity(distance, angle, 0.62);
    ctx.save();
    if (clipBillboardToDepth(screenX - height, height * 2, corrected)) {
      ctx.translate(Math.round(screenX), Math.round(groundY));
      ctx.scale(height / 32, height / 32);
      const time = game.settings?.reducedMotion ? 0 : game.elapsed;
      ctx.fillStyle = "rgba(255,109,142,.25)";
      ctx.fillRect(-9, -1, 18, 2);
      ctx.fillRect(-5, -2, 10, 4);
      ctx.translate(0, -23 + Math.sin(time * 2.4) * 1.4);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
      glow.addColorStop(0, "rgba(255,144,90,.52)");
      glow.addColorStop(0.52, "rgba(255,78,105,.18)");
      glow.addColorStop(1, "rgba(255,78,105,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(-18, -18, 36, 36);
      drawSpiritLantern(false, true);
      ctx.fillStyle = "#ffca92";
      for (let i = 0; i < 6; i++) {
        const t = (time * 0.42 + i / 6) % 1;
        ctx.fillRect((i % 2 ? 1 : -1) * (9 + Math.cos(i + t * TAU) * 2), 14 - 29 * t, 1, 1);
      }
    }
    ctx.restore();
  }

  function paintFpsChest(c) {
    c.fillStyle = "#100d18";
    c.fillRect(-10, -12, 20, 11);
    c.fillRect(-8, -14, 16, 3);
    c.fillStyle = "#8c3027";
    c.fillRect(-9, -8, 18, 6);
    c.fillRect(-8, -12, 16, 3);
    c.fillStyle = "#c18a49";
    for (const x of [-8, 6]) c.fillRect(x, -12, 2, 10);
    c.fillStyle = "#ffce66";
    c.fillRect(-10, -10, 20, 1);
    c.fillRect(-2, -10, 4, 5);
  }

  // Petit coffret laqué au sol, dessiné dans le même espace que les acteurs.
  function drawFpsCache(distance, angle) {
    const { screenX, groundY, height, corrected } = projectFpsEntity(distance, angle, 0.38);
    ctx.save();
    if (clipBillboardToDepth(screenX - height, height * 2, corrected)) {
      ctx.translate(Math.round(screenX), Math.round(groundY));
      ctx.scale(height / 24, height / 24);
      const bob = game.settings?.reducedMotion ? 0 : Math.sin(game.elapsed * 2.4) * 1.3;
      const glow = ctx.createRadialGradient(0, -15, 1, 0, -15, 21);
      glow.addColorStop(0, "rgba(255,190,72,.38)");
      glow.addColorStop(1, "rgba(240,116,12,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(-21, -36, 42, 42);
      ctx.fillStyle = "#100d18";
      ctx.fillRect(-12, -2, 24, 3);
      paintFpsChest(ctx);
      ctx.fillStyle = "#ffce66";
      ctx.fillRect(-1, -26 + bob, 2, 9);
      ctx.fillRect(-3, -24 + bob, 6, 5);
      ctx.fillStyle = "#fff6bc";
      ctx.fillRect(-1, -23 + bob, 2, 3);
    }
    ctx.restore();
  }

  const wallRays = Array.from({ length: W / 2 }, (_, i) => {
    const offset = Math.atan(((i + 0.5) * 4 / W - 1) * Math.tan(FOV / 2));
    return { offset, correction: Math.cos(offset), hit: null };
  });
  const wallHalfHeights = new Uint16Array(wallRays.length);

  function drawFpsGeometry(mission, scheme, interior, target) {
    const p = mission.player;
    for (let i = 0; i < wallRays.length; i++) {
      const ray = wallRays[i];
      ray.hit = castRay(mission, p.angle + ray.offset);
      const corrected = Math.max(0.08, ray.hit.dist * ray.correction);
      game.fps.zBuffer[i] = corrected;
      wallHalfHeights[i] = Math.round(H / (2 * corrected));
    }
    drawFpsFloor(p, scheme, interior, target);
    for (let i = 0; i < wallRays.length; i++) {
      const half = wallHalfHeights[i];
      drawFpsWallColumn(wallRays[i].hit, i * 2, H / 2 - half, half * 2, game.fps.zBuffer[i], scheme, interior, target);
    }
  }

  function drawFps() {
    const mission = currentMission();
    const p = mission.player;
    const scheme = currentFpsMaterialScheme();
    const interior = fpsInteriorFor(mission, scheme);
    // Un rayon correspond à quatre colonnes identiques du canevas HD.
    // Les murs gardent la hauteur native et les 320 valeurs de profondeur.
    const room = interior && touchDisplay?.matches && (interior.room ||= mobileLayer(wallRays.length));
    if (room) {
      if (room.x !== p.x || room.y !== p.y || room.angle !== p.angle || room.light !== interior.light) {
        drawFpsGeometry(mission, scheme, interior, room.context);
        room.x = p.x;
        room.y = p.y;
        room.angle = p.angle;
        room.light = interior.light;
      }
      ctx.drawImage(room.canvas, 0, 0, W, H);
    } else {
      if (interior?.room) interior.room = null;
      drawFpsGeometry(mission, scheme, interior, ctx);
    }

    // Les personnages et objets occultent le voile, les armes et le HUD
    // conservent leur contraste, même sous la source la plus proche.
    drawFpsAtmosphere(interior);
    // Même profondeur perpendiculaire pour les objets, les acteurs et les
    // murs. La découpe par colonne conserve les bords encore visibles.
    const objects = mission.enemies.filter(isEnemyVisible);
    if (!game.duel) objects.push(mission.altar);
    if (mission.detour && !game.takenPickupIds.has(mission.detour.id)) objects.push(mission.detour);
    for (const item of mission.lanterns) {
      if (!game.takenPickupIds.has(item.id)) objects.push(item);
    }
    drawFpsSceneObjects(interior, p, objects, mission);

    drawFpsParticles(mission.particles);
    if (game.rangedViewTimer > 0) {
      const weapon = arsenalWeaponById(game.lastRangedWeaponId);
      const pose = displayFpsPose(playerShotPose(weapon, "fps"));
      drawFpsPlayerBody(pose);
      drawFpsRangedProjectile(weapon, pose);
    } else {
      drawFpsWeapon();
    }
    drawHitConfirm();
    drawCrosshair();
    if (!game.transition && aimedAtBreach(mission, 1.12) && !nearestFpsTarget(mission, 1.12, 0.5)) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = "#100d19e0";
      ctx.fillRect(W / 2 - 84, H / 2 + 19, 168, 19);
      ctx.fillStyle = "#ffda89";
      ctx.fillText(controlPrompt("L · Briser la cloison"), W / 2, H / 2 + 32, 160);
      ctx.restore();
    }
    drawMiniMap(mission);
  }

  // Les deux pointes se rejoignent dans la fenêtre de parade. Dessinées
  // dans le masque du personnage, elles disparaissent derrière les murs.
  function drawDuelWindup(enemy, center, top, height) {
    if ((!enemy.duelAttack && !enemy.signature) || enemy.attack <= 0 || enemy.attackHitApplied || !isEnemyAlive(enemy)) return;
    const profile = applyAuthoredCombatStats(enemy, fpsEnemyCombatProfile(enemy));
    const impact = enemy.attack - enemy.attackDuration * (1 - profile.activeAt);
    if (impact <= 0) return;
    const imminent = impact <= combatRules().parry;
    const x = Math.round(center);
    const y = Math.round(clamp(top + height * 0.12, 14, H - 12));
    const gap = game.settings.reducedMotion ? 9 : 5 + Math.round(14 * clamp(impact, 0, 0.7));
    const color = imminent ? "#fff6cb" : profile.ranged ? "#83e0f6" : "#ff9c6a";
    ctx.save();
    if (enemy.signature) {
      ctx.fillStyle = "#170f20";
      ctx.fillRect(x - 25, y - 20, 50, 13);
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = color;
      ctx.fillText(enemy.signature, x, y - 10);
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const dx = x + sign * (gap + i);
        ctx.fillStyle = "#170f20";
        ctx.fillRect(dx - 1, y - i - 1, 4, 2 * i + 4);
        ctx.fillStyle = color;
        ctx.fillRect(dx, y - i, 2, 2 * i + 2);
      }
    }
    ctx.restore();
  }

  function drawFpsEnemy(enemy, distance, angle) {
    const massiveBoss = isMassiveEnemy(enemy);
    const profile = enemy.massiveProfile?.renderProfile || {
      targetWidthRatio: 0.48,
      targetHeightRatio: 0.52,
      maxHeightRatio: 0.62,
      maxWidthRatio: 0.56,
    };
    const worldHeight = fpsEnemyWorldHeight(enemy);
    const targetPixelWidth = W * (profile.targetWidthRatio || 0.48);
    const targetPixelHeight = H * (profile.targetHeightRatio || 0.52);
    const massiveAspect = targetPixelWidth / Math.max(1, targetPixelHeight);
    const aspect = massiveBoss ? massiveAspect : 96 / 128;
    const projection = projectFpsEntity(distance, angle, worldHeight, aspect);

    const spriteIndex = enemy.spriteIndex ?? (enemy.boss ? 5 : 0);
    const viewFacing = fpsEnemyViewDirection(enemy);
    viewFacing.direction = window.KageLevels?.fpsArtDirection?.(enemy.modularEntry?.id, viewFacing.direction) || viewFacing.direction;
    const hasDedicatedDirectionalBank = Boolean(
      enemy.modularEntry?.fpsDirections?.[viewFacing.direction]?.animations,
    );
    const maxMassiveHeight = H * clamp(profile.maxHeightRatio || 0.62, 0.4, 0.62);
    const maxMassiveWidth = W * clamp(profile.maxWidthRatio || 0.56, 0.36, 0.6);
    const projectedHeight = massiveBoss
      ? Math.min(projection.height, maxMassiveHeight)
      : projection.height;
    ctx.save();
    // Les lances et les faucilles peuvent dépasser du cadre du corps.
    const clipWidth = massiveBoss
      ? maxMassiveWidth + projectedHeight * 1.35
      : projectedHeight * (enemy.weaponAsset ? 2 : 1.04);
    const clipLeft = projection.screenX - clipWidth / 2;
    if (!clipBillboardToDepth(clipLeft, clipWidth, projection.corrected)) {
      ctx.restore();
      return;
    }

    // Un ennemi derrière un mur ne doit pas évincer du cache une direction
    // réellement affichée.
    const fpsEnemy = fpsAnimationSetForRosterEntry(
      enemy.modularEntry,
      viewFacing.direction,
    );
    let modularEnemy = fpsEnemy || animationSetForEnemy(enemy, spriteIndex);
    const requested = fpsEnemyAnimation(enemy, projection.corrected);
    let animation = displayAnimation(modularEnemy, requested);
    // Pendant un demi-tour, garder la direction précédente avec son arme
    // sans rappeler une planche évincée ni demander d'autres directions.
    if (hasDedicatedDirectionalBank && enemy.viewDirection !== viewFacing.direction
        && !bitmapLoaded(modularEnemy[animation])) {
      const previous = modularRoster.fpsAnimationSets.get(`${enemy.modularEntry.id}:${enemy.viewDirection}`);
      const pose = availableAnimation(previous, requested);
      if (pose) {
        modularEnemy = previous;
        animation = pose;
        viewFacing.direction = enemy.viewDirection;
      }
    }
    enemy.viewDirection = viewFacing.direction;
    const frame = fpsEnemyAnimationFrame(enemy, animation, spriteIndex);
    const reactionScale = animation === "hurt" ? ENEMY_HURT_RENDER_SCALE : 1;
    const lateral = viewFacing.direction === "left" || viewFacing.direction === "right";
    const renderMirror = fpsEnemyRenderMirror(enemy.modularEntry?.id, viewFacing, animation, hasDedicatedDirectionalBank);
    const profileScale = !massiveBoss && lateral && hasDedicatedDirectionalBank
      ? enemy.modularEntry.fpsWeaponRig?.lateralRenderScales?.[animation]?.[frame] ?? 1
      : 1;
    let renderHeight = Math.round(projectedHeight * reactionScale * profileScale);
    // Le géant est déjà recadré à sa silhouette. Adapter ses deux axes
    // ensemble pour conserver la forme de la pose sous le plafond.
    const crop = massiveBoss && opaqueAnimationFrameBounds(modularEnemy, animation, frame);
    const renderAspect = crop ? crop.w / crop.h : aspect;
    if (massiveBoss) renderHeight = Math.min(renderHeight, Math.floor(maxMassiveWidth / renderAspect));
    const renderWidth = Math.round(renderHeight * renderAspect);
    const renderLeft = projection.screenX - renderWidth / 2;
    const renderTop = projection.groundY - renderHeight;
    // Les marges transparentes des profils changent la taille de la planche,
    // mais l'ombre et l'arme gardent la même échelle à profondeur égale.
    const actorHeight = profileScale === 1 ? renderHeight : Math.round(projectedHeight * reactionScale);
    const shadowWidth = massiveBoss
      ? renderWidth * Math.max(0.28, crop?.footSpan ?? 0.62)
      : Math.round(actorHeight * aspect) * 0.42;
    const shadowCenter = projection.screenX
      + ((crop?.footCenter ?? 0.5) - 0.5) * renderWidth * (renderMirror ? -1 : 1);
    const shadowDepth = Math.max(2, Math.round(actorHeight * 0.05));
    // Trois bandes centrées sur les pieds dessinent un ovale sans flou.
    ctx.fillStyle = "rgba(0, 0, 0, .2)";
    for (let i = 0; i < 3; i++) {
      const w = Math.round(shadowWidth * (1 - i * 0.2));
      const h = Math.round(shadowDepth * (0.4 + i * 0.3));
      ctx.fillRect(Math.round(shadowCenter - w / 2), Math.round(projection.groundY - h / 2), w, h);
    }

    if (enemy.flash > 0) ctx.filter = "brightness(2.25) saturate(.28)";
    if (requested === "death" && animation !== "death") {
      ctx.globalAlpha *= clamp((enemy.deathTimer || 0) / ENEMY_DEATH_DURATION, 0, 1);
    }
    if (modularAnimationReady(modularEnemy, animation)) {
      const drawEnemyAnimation = massiveBoss
        ? drawCroppedAnimationSprite
        : drawAnimationSprite;
      const drawProjectedWeapon = (behind) => {
        ctx.save();
        // Réutiliser le rectangle arrondi du corps, même sur une largeur
        // impaire où le centre de la cellule se trouve entre deux pixels.
        ctx.translate(
          hasDedicatedDirectionalBank ? Math.round(renderLeft) + renderWidth / 2 : projection.screenX,
          Math.round(renderTop) + renderHeight,
        );
        ctx.scale(renderMirror ? -1 : 1, 1);
        drawEnemyWeapon(
          enemy,
          animation,
          { width: renderWidth, height: renderHeight, croppedSet: massiveBoss ? modularEnemy : null,
            weaponHeight: actorHeight },
          true,
          frame,
          behind,
        );
        ctx.restore();
      };
      const frameRig = enemyWeaponRig(enemy, animation, frame, true);
      const yoke = enemy.weaponAsset?.id === AKA_USHI_YOKE;
      const equipmentBehindBody = yoke ? viewFacing.direction === "back"
        : weaponLayerForFrame(enemy.modularEntry, frameRig, "fps") === "behind-body";
      const yokeFarEnd = yoke && !["left", "right"].includes(viewFacing.direction);
      const legacyRearView = !hasDedicatedDirectionalBank
        && ["back-left", "back", "back-right"].includes(viewFacing.direction);
      if (
        requested !== "death"
        && (legacyRearView || equipmentBehindBody || yokeFarEnd)
      ) {
        drawProjectedWeapon(true);
      }
      if (massiveBoss) {
        if (hasDedicatedDirectionalBank) {
          drawEnemyAnimation(
            modularEnemy,
            animation,
            frame,
            Math.round(renderLeft),
            Math.round(renderTop),
            Math.round(renderWidth),
            Math.round(renderHeight),
          );
        } else {
          ctx.save();
          ctx.translate(projection.screenX, 0);
          ctx.scale(renderMirror ? -1 : 1, 1);
          drawEnemyAnimation(
            modularEnemy,
            animation,
            frame,
            Math.round(-renderWidth / 2),
            Math.round(renderTop),
            Math.round(renderWidth),
            Math.round(renderHeight),
          );
          ctx.restore();
        }
      } else if (hasDedicatedDirectionalBank) {
        if (renderMirror) {
          ctx.save();
          ctx.translate(2 * Math.round(renderLeft) + renderWidth, 0);
          ctx.scale(-1, 1);
        }
        drawAnimationSprite(
          modularEnemy,
          animation,
          frame,
          Math.round(renderLeft),
          Math.round(renderTop),
          Math.round(renderWidth),
          Math.round(renderHeight),
        );
        if (renderMirror) ctx.restore();
      } else {
        drawDirectionalAnimationSprite(
          modularEnemy,
          animation,
          frame,
          projection.screenX,
          Math.round(renderTop),
          Math.round(renderWidth),
          Math.round(renderHeight),
          viewFacing,
        );
      }
      if (requested !== "death" && armorFinish(enemy)) {
        ctx.save();
        ctx.translate(Math.round(renderLeft) + renderWidth / 2, Math.round(renderTop) + renderHeight);
        ctx.scale(renderMirror ? -1 : 1, 1);
        drawWornArmor(enemy, modularEnemy, animation, frame, renderWidth, renderHeight, viewFacing.direction.startsWith("back"));
        ctx.restore();
      }
      if (requested !== "death" && !legacyRearView && !equipmentBehindBody) {
        drawProjectedWeapon(false);
      }
      if (requested !== "death") drawGuardNotice(enemy, projection.screenX, renderTop);
      drawDuelWindup(enemy, projection.screenX, renderTop, renderHeight);
      ctx.restore();
      return;
    }

    const generatedEnemy = bitmapAssets.enemies[spriteIndex];
    if (bitmapReady(generatedEnemy)) {
      ctx.save();
      if (animation === "death") {
        const deathProgress = clamp(1 - (enemy.deathTimer || 0) / ENEMY_DEATH_DURATION, 0, 1);
        ctx.globalAlpha = 1 - deathProgress * 0.35;
        ctx.translate(projection.screenX, projection.groundY);
        ctx.rotate(-deathProgress * 0.62);
        ctx.translate(-projection.screenX, -projection.groundY);
      }
      ctx.drawImage(
        generatedEnemy,
        Math.round(renderLeft),
        Math.round(renderTop),
        Math.round(renderWidth),
        Math.round(renderHeight),
      );
      ctx.restore();
      ctx.restore();
      return;
    }

    const unit = Math.max(1, Math.floor(projection.height / 16));
    const x = Math.round(projection.screenX - unit * 8);
    const y = Math.round(projection.groundY - unit * 16);
    ctx.fillStyle = enemy.flash > 0 ? "#fff5dc" : enemy.boss ? "#6c1e28" : "#272329";
    ctx.fillRect(x + unit * 4, y + unit * 7, unit * 8, unit * 8);
    ctx.fillRect(x + unit * 2, y + unit * 8, unit * 3, unit * 7);
    ctx.fillRect(x + unit * 11, y + unit * 8, unit * 3, unit * 7);
    ctx.fillStyle = enemy.flash > 0 ? "#fff" : "#728d58";
    ctx.fillRect(x + unit * 5, y + unit * 2, unit * 6, unit * 6);
    ctx.fillStyle = enemy.boss ? "#15141b" : "#514235";
    ctx.fillRect(x + unit * 4, y + unit, unit * 8, unit * 3);
    ctx.fillStyle = "#c5ee69";
    ctx.fillRect(x + unit * 6, y + unit * 4, unit, unit);
    ctx.fillRect(x + unit * 9, y + unit * 4, unit, unit);
    ctx.restore();
  }

  function drawFpsEnemyLegacy(enemy, distance, angle) {
    const corrected = distance * Math.cos(angle);
    const giantBoss = enemy.modularEntry?.category === "giant";
    const size = clamp(
      (H / corrected) * (giantBoss ? 2.05 : (enemy.boss ? 1.25 : 0.78)),
      12,
      giantBoss ? 320 : (enemy.boss ? 260 : 190),
    );
    const screenX = W / 2 + Math.tan(angle) * (W / 2) / Math.tan(FOV / 2);
    const rayIndex = clamp(Math.floor(screenX / 2), 0, 319);
    if (corrected > game.fps.zBuffer[rayIndex] + 0.3) return;
    const x = Math.round(screenX - size / 2);
    const y = Math.round(H / 2 - size * 0.42);
    const spriteIndex = enemy.spriteIndex ?? (enemy.boss ? 5 : 0);
    const viewFacing = fpsEnemyViewDirection(enemy);
    enemy.viewDirection = viewFacing.direction;
    const fpsEnemy = fpsAnimationSetForRosterEntry(
      enemy.modularEntry,
      viewFacing.direction,
    );
    const modularEnemy = fpsEnemy || animationSetForEnemy(enemy, spriteIndex);
    const modularAnimation = enemy.flash > 0
      ? "hurt"
      : (enemy.attack > 0.72 ? "attack" : (corrected > 3.2 ? "move" : "idle"));
    if (modularAnimationReady(modularEnemy, modularAnimation)) {
      const spriteSize = size * (giantBoss ? 1.5 : (enemy.boss ? 1.34 : 1.16));
      const frame = modularAnimation === "attack"
        ? Math.min(5, Math.floor(clamp(1 - enemy.attack / (enemy.boss ? 0.72 : 1.08), 0, 0.999) * 6))
        : Math.floor((game.elapsed * 1000 + spriteIndex * 113) / 130) % 6;
      ctx.save();
      if (enemy.flash > 0) ctx.filter = "brightness(2.3) saturate(.2)";
      ctx.fillStyle = "rgba(0,0,0,.48)";
      ctx.fillRect(
        Math.round(screenX - spriteSize * .28),
        Math.round(H / 2 + spriteSize * .42),
        Math.round(spriteSize * .56),
        Math.max(2, Math.round(spriteSize * .06)),
      );
      drawAnimationSprite(
        modularEnemy,
        modularAnimation,
        frame,
        Math.round(screenX - spriteSize / 2),
        Math.round(H / 2 - spriteSize * .54),
        Math.round(spriteSize),
        Math.round(spriteSize),
      );
      ctx.save();
      // Les points de prise FPS sont exprimés depuis le bas du viewmodel.
      // Le sprite, lui, est centré autour de H / 2 : ce décalage replace
      // l'arme dans la main au lieu de la faire flotter au-dessus de la tête.
      ctx.translate(screenX, H / 2 + spriteSize * 0.46);
      drawEnemyWeapon(enemy, modularAnimation, spriteSize, true, frame);
      ctx.restore();
      ctx.restore();
      return;
    }

    const generatedEnemy = bitmapAssets.enemies[enemy.spriteIndex ?? (enemy.boss ? 5 : 0)];
    if (bitmapReady(generatedEnemy)) {
      const spriteSize = size * (enemy.boss ? 1.2 : 1.08);
      ctx.save();
      if (enemy.flash > 0) ctx.filter = "brightness(2.3) saturate(.2)";
      ctx.fillStyle = "rgba(0,0,0,.48)";
      ctx.fillRect(
        Math.round(screenX - spriteSize * .28),
        Math.round(H / 2 + spriteSize * .42),
        Math.round(spriteSize * .56),
        Math.max(2, Math.round(spriteSize * .06)),
      );
      ctx.drawImage(
        generatedEnemy,
        Math.round(screenX - spriteSize / 2),
        Math.round(H / 2 - spriteSize * .54),
        Math.round(spriteSize),
        Math.round(spriteSize),
      );
      ctx.restore();
      return;
    }

    const unit = Math.max(1, Math.floor(size / 16));
    ctx.save();
    if (enemy.flash > 0) ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(x + unit * 2, y + unit * 15, unit * 12, unit * 2);
    ctx.fillStyle = enemy.flash > 0 ? "#fff5dc" : enemy.boss ? "#6c1e28" : "#272329";
    ctx.fillRect(x + unit * 4, y + unit * 7, unit * 8, unit * 8);
    ctx.fillRect(x + unit * 2, y + unit * 8, unit * 3, unit * 7);
    ctx.fillRect(x + unit * 11, y + unit * 8, unit * 3, unit * 7);
    ctx.fillStyle = enemy.flash > 0 ? "#fff" : "#728d58";
    ctx.fillRect(x + unit * 5, y + unit * 2, unit * 6, unit * 6);
    ctx.fillStyle = enemy.boss ? "#15141b" : "#514235";
    ctx.fillRect(x + unit * 4, y + unit, unit * 8, unit * 3);
    if (enemy.boss) {
      ctx.fillRect(x + unit * 2, y + unit * 4, unit * 12, unit * 2);
      ctx.fillStyle = "#ad6638"; ctx.fillRect(x + unit * 3, y, unit * 2, unit * 3); ctx.fillRect(x + unit * 11, y, unit * 2, unit * 3);
    }
    ctx.fillStyle = "#c5ee69"; ctx.fillRect(x + unit * 6, y + unit * 4, unit, unit); ctx.fillRect(x + unit * 9, y + unit * 4, unit, unit);
    ctx.fillStyle = "#7c1721"; ctx.fillRect(x + unit * 7, y + unit * 6, unit * 3, unit);
    ctx.restore();
  }

  function drawFpsAltar(mission, distance, angle) {
    if (distance < 0.2) return;
    const missionDef = mission.definition;
    const altarAssetIndex = clamp(Number(missionDef.altarAssetIndex) || 0, 0, bitmapAssets.fpsAltars.length - 1);
    const scheme = currentFpsMaterialScheme();
    const eraObjective = scheme.atlasId === "contemporary" || scheme.atlasId === "cyber";
    const image = eraObjective
      ? fpsAtlasBitmap(scheme.atlasId)
      : bitmapAssets.fpsAltars[altarAssetIndex];
    const bounds = eraObjective
      ? (bitmapReady(image) ? { w: 1, h: 1 } : null)
      : opaqueGroundBoundsForImage(image);
    const aspect = bounds ? bounds.w / bounds.h : 0.9;
    const worldHeight = eraObjective ? 0.86 : (altarAssetIndex === 0 ? 0.72 : 0.97);
    const projection = projectFpsEntity(distance, angle, worldHeight, aspect);
    const left = projection.screenX - projection.width / 2;

    ctx.save();
    const clipWidth = projection.width * (eraObjective ? 1.24 : 1);
    if (!clipBillboardToDepth(projection.screenX - clipWidth / 2, clipWidth, projection.corrected)) {
      ctx.restore();
      return;
    }
    ctx.fillStyle = "rgba(0, 0, 0, .46)";
    ctx.fillRect(
      Math.round(projection.screenX - projection.width * 0.32),
      Math.round(projection.groundY - Math.max(2, projection.height * 0.025)),
      Math.round(projection.width * 0.64),
      Math.max(2, Math.round(projection.height * 0.05)),
    );

    if (!mission.purified) {
      const pulse = game.settings?.reducedMotion ? 0.22 : 0.22 + Math.sin(game.elapsed * 3) * 0.06;
      ctx.shadowColor = scheme.atlasId === "contemporary"
        ? "rgba(214, 72, 66, .78)"
        : (scheme.atlasId === "cyber"
          ? "rgba(52, 217, 239, .9)"
          : (altarAssetIndex === 0
            ? "rgba(116, 232, 152, .9)"
            : "rgba(178, 70, 95, .85)"));
      ctx.shadowBlur = Math.max(5, projection.height * pulse);
    }
    if (bounds) {
      if (eraObjective) {
        const [tileX, tileY, tileWidth, tileHeight] = fpsAtlasTileRect(
          scheme.atlasId,
          scheme.altarWall,
        );
        ctx.fillStyle = scheme.atlasId === "cyber" ? "#090d18" : "#191d21";
        ctx.fillRect(
          left - projection.width * 0.07,
          projection.top - projection.height * 0.025,
          projection.width * 1.14,
          projection.height * 1.025,
        );
        ctx.drawImage(
          image,
          tileX,
          tileY,
          tileWidth,
          tileHeight,
          left,
          projection.top,
          projection.width,
          projection.height,
        );
        ctx.fillStyle = scheme.atlasId === "cyber" ? "#23a9c4" : "#a33432";
        ctx.fillRect(
          left - projection.width * 0.12,
          projection.groundY - projection.height * 0.06,
          projection.width * 1.24,
          projection.height * 0.06,
        );
      } else {
        drawOpaqueBitmap(
          image,
          left,
          projection.groundY - Math.round(projection.height),
          projection.width,
          projection.height,
          bounds,
        );
      }
    } else {
      ctx.fillStyle = "#1b1518";
      ctx.fillRect(left, projection.top + projection.height * 0.42, projection.width, projection.height * 0.58);
      ctx.fillStyle = mission.purified ? "#6bd1c4" : "#8fc45a";
      ctx.fillRect(
        left + projection.width * 0.18,
        projection.top + projection.height * 0.2,
        projection.width * 0.64,
        projection.height * 0.24,
      );
    }
    if (mission.purified) {
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = "#baf4df";
      ctx.fillRect(
        projection.screenX - Math.max(1, projection.width * 0.03),
        projection.top,
        Math.max(2, projection.width * 0.06),
        projection.height * 0.72,
      );
    }
    ctx.restore();
  }

  function drawFpsAltarLegacy(mission) {
    const p = mission.player;
    const dx = mission.altar.x - p.x, dy = mission.altar.y - p.y;
    const distance = Math.hypot(dx, dy);
    const angle = normalizeAngle(Math.atan2(dy, dx) - p.angle);
    if (Math.abs(angle) > FOV * 0.65 || distance < 0.2) return;
    const corrected = distance * Math.cos(angle);
    const screenX = W / 2 + Math.tan(angle) * (W / 2) / Math.tan(FOV / 2);
    if (corrected > game.fps.zBuffer[clamp(Math.floor(screenX / 2), 0, 319)] + 0.2) return;
    const size = clamp(H / corrected, 18, 180);
    const x = screenX - size / 2, y = H / 2 - size * 0.15;
    ctx.fillStyle = "#1b1518"; ctx.fillRect(x, y, size, size * 0.55);
    ctx.fillStyle = mission.purified ? "#6bd1c4" : "#8fc45a"; ctx.fillRect(x + size * 0.18, y - size * 0.2, size * 0.64, size * 0.24);
    ctx.fillStyle = "rgba(142,210,93,.28)"; ctx.fillRect(x + size * 0.08, y - size * 0.3, size * 0.84, size * 0.4);
  }

  function drawFpsWeapon() {
    const swing = game.attackTimer > 0
      ? Math.sin((1 - game.attackTimer / Math.max(0.01, game.attackDuration)) * Math.PI)
      : 0;

    const brake = currentMission().brake;
    if (brake > 0 && !game.settings?.reducedMotion && !playerCombatPose()) {
      ctx.save();
      ctx.translate(0, Math.round(10 * Math.sin(Math.PI * brake / 0.18)));
      const drawn = drawFpsSelectedWeapon();
      ctx.restore();
      if (drawn) return;
    } else if (drawFpsSelectedWeapon()) return;

    ctx.save();
    ctx.translate(W * 0.72 - swing * 170, H * 0.72 - swing * 95);
    ctx.rotate(-0.72 + swing * 1.25);
    ctx.fillStyle = "#4a2423"; ctx.fillRect(-10, 5, 56, 18);
    ctx.fillStyle = "#c4c8c5"; ctx.fillRect(32, 7, 190, 8);
    ctx.fillStyle = "#f3e8ca"; ctx.fillRect(40, 7, 175, 2);
    ctx.fillStyle = "#a76c38"; ctx.fillRect(26, 1, 8, 28);
    ctx.restore();
  }

  function drawFpsRangedProjectile(weapon, pose) {
    if (game.rangedViewTimer <= 0 || !weapon) return;
    const image = playerWeaponBitmap(weapon, "fps");
    const fallback = bitmapReady(image) ? image : playerWeaponBitmap(weapon, "side");
    if (!bitmapReady(fallback)) return;
    const progress = clamp(1 - game.rangedViewTimer / 0.2, 0, 1);
    const family = weaponFamilyKey(weapon);
    if (family === "bow" || family === "firearm") {
      drawFpsWeaponSprite(fallback, pose.animation, pose.frame, weapon);
      return;
    }
    // Une arme lancée quitte la main de la première pose, puis file au viseur.
    const hand = playerFrameWeaponRig("attack", 0, "fps")?.primaryHand
      || FPS_PLAYER_WEAPON_MOUNTS.attack[0];
    const startX = FPS_VIEWMODEL_RECT.x + FPS_VIEWMODEL_RECT.width * hand[0];
    const startY = FPS_VIEWMODEL_RECT.y + FPS_VIEWMODEL_RECT.height * hand[1];
    ctx.save();
    ctx.translate(
      startX + (W / 2 - startX) * progress,
      startY + (H / 2 - startY) * progress,
    );
    ctx.rotate(progress * Math.PI * 5);
    ctx.globalAlpha *= 1 - progress * 0.42;
    drawWeaponImage(fallback, {
      anchor: [0.5, 0.5],
      maxDimension: 34 - progress * 18,
    });
    ctx.restore();
  }

  function drawCrosshair() {
    ctx.fillStyle = "rgba(242,230,202,.82)";
    ctx.fillRect(W / 2 - 9, H / 2, 6, 1); ctx.fillRect(W / 2 + 4, H / 2, 6, 1);
    ctx.fillRect(W / 2, H / 2 - 9, 1, 6); ctx.fillRect(W / 2, H / 2 + 4, 1, 6);
  }

  // Les traces appartiennent uniquement à la mission en cours dans cette
  // partie. Chaque mission conserve sa propre trace lors des retours.
  const missionTrails = new WeakMap();

  function drawMiniMap(mission) {
    const { map, player, altar, detour } = mission;
    const columns = map[0].length;
    const scale = Math.max(2, Math.ceil(70 / Math.max(map.length, columns)));
    const width = columns * scale + 8;
    const height = map.length * scale + 8;
    const compact = compactMap?.matches;
    const right = compact && !portraitMap?.matches && document.body.classList.contains("leftHanded");
    // En portrait la carte est agrandie. Sous la ligne de fuite elle
    // laisse les deux adversaires visibles à l'entrée de l'arène.
    const mapY = portraitMap?.matches ? H - Math.ceil(height * 1.5) - 9 : compact ? 9 : 46;
    mapPanel(right ? W - width - 9 : 9, mapY, width, height);
    let trail = missionTrails.get(mission);
    if (!trail) {
      trail = { cells: new Set(), spotted: false };
      missionTrails.set(mission, trail);
    }
    trail.cells.add(Math.floor(player.y) * columns + Math.floor(player.x));
    ctx.translate(4, 4);
    ctx.fillStyle = "#9c8c7e";
    ctx.fillRect(0, 0, width - 8, height - 8);
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[y].length; x++) {
        if (!isFpsWalkableCell(map[y][x])) continue;
        ctx.fillStyle = trail.cells.has(y * columns + x) ? "#226563" : "#161a25";
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }

    const px = player.x * scale;
    const py = player.y * scale;
    // Réutiliser les distances du raycaster pour arrêter le cône aux murs.
    const depth = game.fps.zBuffer;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let i = 0; i <= 16; i++) {
      const sample = Math.min(depth.length - 1, Math.floor(i / 16 * depth.length));
      const offset = Math.atan(((sample + 0.5) * 2 / depth.length - 1) * Math.tan(FOV / 2));
      const length = Math.min(4, depth[sample] / Math.cos(offset)) * scale;
      ctx.lineTo(px + length * Math.cos(player.angle + offset), py + length * Math.sin(player.angle + offset));
    }
    ctx.fillStyle = "rgba(118,247,239,.38)";
    ctx.fill();
    const [entryX, entryY] = mission.definition.start;
    ctx.strokeStyle = "#ddffff";
    ctx.strokeRect(Math.round(entryX * scale) - 2.5, Math.round(entryY * scale) - 2.5, 5, 5);
    if (game.duel) {
      mission.enemies.forEach((opponent, i) => {
        if (isEnemyAlive(opponent)) mapDiamond(Math.round(opponent.x * scale), Math.round(opponent.y * scale),
          i === 0 ? "#ff7d78" : "#79e2ff");
      });
    } else {
      mapDiamond(Math.round(altar.x * scale), Math.round(altar.y * scale), mission.purified ? "#83f4b8" : "#ffd071");
    }
    for (const item of mission.lanterns) {
      if (!game.takenPickupIds.has(item.id)) mapDiamond(Math.round(item.x * scale), Math.round(item.y * scale), "#ff7dba");
    }
    for (const mark of mission.echoes || []) {
      if (!isEnemyAlive(mark.enemy)) continue;
      const x = Math.round(mark.x * scale), y = Math.round(mark.y * scale);
      ctx.fillStyle = "#240715";
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = "#ff6465";
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
    const passage = mission.breach;
    if (passage && game.brokenScenery.has(passage.id)) {
      const x = Math.round((passage.x + 0.5) * scale), y = Math.round((passage.y + 0.5) * scale);
      ctx.strokeStyle = "#ffbc61";
      ctx.strokeRect(x - 1.5, y - 1.5, 3, 3);
    }
    if (detour?.shortcut && game.takenPickupIds.has(detour.id)) {
      const { x, y, dx, dy } = detour.shortcut;
      ctx.save();
      ctx.translate(Math.round((x + 0.5) * scale), Math.round((y + 0.5) * scale));
      ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = "#071119";
      ctx.fillRect(-4, -3, 8, 6);
      ctx.fillStyle = "#72ffb9";
      for (let i = -2; i <= 2; i++) {
        ctx.fillRect(-Math.abs(i), i, 2, 1);
        ctx.fillRect(3 - Math.abs(i), i, 1, 1);
      }
      ctx.restore();
    } else if (detour && !game.takenPickupIds.has(detour.id)) {
      const dx = detour.x - player.x;
      const dy = detour.y - player.y;
      const near = Math.hypot(dx, dy) < 1.6;
      const inView = Math.abs(normalizeAngle(Math.atan2(dy, dx) - player.angle)) < FOV / 2;
      if (!trail.spotted && (near || inView) && lineOfSight(mission, player.x, player.y, detour.x, detour.y)) {
        trail.spotted = true;
      }
      if (trail.spotted) {
        const x = Math.round(detour.x * scale);
        const y = Math.round(detour.y * scale);
        // Couvercle ambré et fermoir clair, distincts du losange de l'autel.
        ctx.fillStyle = "#1a0f12";
        ctx.fillRect(x - 4, y - 3, 8, 7);
        ctx.fillStyle = "#ffb54a";
        ctx.fillRect(x - 3, y - 2, 6, 2);
        ctx.fillStyle = "#ad4332";
        ctx.fillRect(x - 3, y + 1, 6, 2);
        ctx.fillStyle = "#fff0a3";
        ctx.fillRect(x - 1, y - 1, 2, 3);
      }
    }
    ctx.translate(px, py);
    ctx.rotate(player.angle);
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, -3);
    ctx.lineTo(-1.5, 0);
    ctx.lineTo(-3, 3);
    ctx.closePath();
    ctx.strokeStyle = "#071119";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#76f7ef";
    ctx.fill();
    ctx.restore();
  }

  function drawFpsParticles(particles) {
    for (const p of particles) {
      if (!p.screen) continue;
      drawParticleMark(p, true);
    }
  }

  function drawTransition() {
    const t = game.transition / 0.85;
    const openness = Math.abs(t - 0.5) * 2;
    const band = (1 - openness) * H * 0.55;
    ctx.fillStyle = "#05060a";
    ctx.fillRect(0, 0, W, band);
    ctx.fillRect(0, H - band, W, band);
    ctx.fillStyle = "rgba(184,43,49,.75)";
    ctx.fillRect(0, band - 3, W, 3);
    ctx.fillRect(0, H - band, W, 3);
    if (band > H * 0.25) {
      ctx.fillStyle = "#eee0bd"; ctx.font = "bold 11px monospace"; ctx.textAlign = "center";
      ctx.fillText(game.transitionLabel, W / 2, H / 2);
    }
  }

  function hudText(element, value) {
    const text = String(value);
    if (element && element.textContent !== text) element.textContent = text;
  }

  function updateHud() {
    const sprintPressed = game.mode === "side" ? String(input.touchSprint) : null;
    if (dom.touchDown && dom.touchDown.ariaPressed !== sprintPressed) dom.touchDown.ariaPressed = sprintPressed;
    dom.health.style.width = `${game.health}%`;
    hudText(dom.healthText, Math.ceil(game.health));
    dom.stamina.style.width = `${game.stamina}%`;
    hudText(dom.staminaText, Math.ceil(game.stamina));
    if (dom.posture) {
      const pressure = game.guardBroken ? 100 : Math.ceil(game.playerPosture);
      if (dom.posture.style.width !== pressure + "%") {
        dom.posture.style.width = pressure + "%";
        dom.posture.setAttribute?.("aria-valuenow", String(pressure));
        dom.posture.classList.toggle("danger", pressure >= 75);
      }
    }
    hudText(dom.ammo, game.ammoByType[rangedAmmoType(currentRangedWeapon())] ?? game.ammo);
    const campaignSeals = campaignSealState();
    hudText(dom.seals, campaignSeals.total > 0
      ? `${campaignSeals.completed}/${campaignSeals.total}`
      : `${game.seals}/2`);
    const sealTitle = campaignSeals.total > 0
      ? "Sceaux des sept missions FPS obligatoires"
      : "Sceaux historiques";
    if (dom.seals.title !== sealTitle) dom.seals.title = sealTitle;
    hudText(dom.score, game.kills);
    hudText(dom.mode, game.duel?.rush ? "LA PROCESSION DES SIX"
      : game.duel?.hunt ? "CHASSE AUX GÉANTS"
      : game.duel?.pair ? "LES CINQ ALLIANCES"
      : game.duel?.oath ? "SERMENTS DE MINUIT"
      : game.duel ? "DÉFI DES TREIZE" : game.mode === "side" ? "VUE LATÉRALE" : "VUE SUBJECTIVE");
    const nearbyPortal = game.mode === "side" ? nearestSidePortal() : null;
    const person = !nearbyPortal && nearbyTraveller();
    hudText(dom.hint, controls?.hint(game.mode, person ? travellerPrompt(person) : nearbyPortal?.prompt) ?? (game.mode === "side"
      ? (nearbyPortal
        ? `${nearbyPortal.prompt || "E — ENTRER"} · J arme active · K projectile`
        : "A/D avancer · ESPACE sauter · J attaquer · K projectile · E porte")
      : "W/S avancer · A/D esquiver · SOURIS tourner · J arme active · K projectile · E sceller"));
    hudText(dom.objective, controlPrompt(objectiveText()));
    const activeWeapon = currentPlayerWeapon();
    hudText(dom.activeWeaponName, activeWeapon?.name || "KUROKAGE");
    const counterReady = game.counterTimer > 0;
    hudText(dom.activeWeaponFamily, counterReady ? controlPrompt("J · RIPOSTE")
      : game.guardBroken ? "BRISÉE"
      : game.comboTimer > 0 ? `COMBO ${game.comboStep}/3${game.comboQueued ? " +" : ""}`
      : game.activeWeaponSlot === "secondary" ? "SECONDAIRE" : "PRINCIPALE");
    hudText(dom.touchAttack, counterReady ? "RIPOSTE" : "COUP");
    dom.touchAttack?.classList.toggle("counter-ready", counterReady);
    dom.hudWeapon?.classList.toggle("counter-ready", counterReady);
    const weaponId = activeWeapon?.id || KATANA_IDS[0];
    if (dom.hudWeapon && dom.hudWeapon.dataset.weapon !== weaponId) dom.hudWeapon.dataset.weapon = weaponId;
    if (dom.hudWeapon && dom.hudWeapon.dataset.slot !== game.activeWeaponSlot) {
      dom.hudWeapon.dataset.slot = game.activeWeaponSlot;
    }
    if (dom.touchSwap) {
      const next = game.loadout[game.activeWeaponSlot === "secondary" ? "primary" : "secondary"];
      const label = `Arme active : ${activeWeapon?.name || weaponId}. Changer pour ${arsenalWeaponById(next)?.name || next}`;
      if (dom.touchSwap.ariaLabel !== label) dom.touchSwap.ariaLabel = label;
    }
    if (dom.hudWeaponIcon) {
      const preview = activeWeapon?.sprites?.preview || weaponSpritePath(activeWeapon, "side");
      const previewUrl = resolveAssetPath(preview);
      if (previewUrl && dom.hudWeaponIcon.getAttribute?.("src") !== previewUrl) {
        dom.hudWeaponIcon.crossOrigin = /^https?:\/\//i.test(previewUrl) ? "anonymous" : "";
        dom.hudWeaponIcon.src = previewUrl;
      }
    }

    const mission = game.mode === "fps" ? currentMission() : null;
    const boss = game.mode === "side"
      ? game.side.enemies.find((enemy) => enemy.boss && !enemy.dead)
      : mission?.enemies.find((enemy) => enemy.boss && !enemy.dead);
    if (dom.bossBar.hidden !== !boss) dom.bossBar.hidden = !boss;
    dom.bossBar.classList.toggle("paired", Boolean(game.duel?.pair));
    if (game.duel?.pair) {
      const { fighters } = game.duel.lineup[0];
      const [left, right] = mission.enemies;
      hudText(dom.bossName, fighters[0].alias.toUpperCase());
      hudText(dom.partnerName, fighters[1].alias.toUpperCase());
      dom.bossHealth.style.width = Math.max(0, left.hp / left.maxHp) * 100 + "%";
      dom.partnerHealth.style.width = Math.max(0, right.hp / right.maxHp) * 100 + "%";
    } else if (boss) {
      const phase = isMassiveEnemy(boss) ? ` · PHASE ${boss.massivePhase || 1}` : "";
      hudText(dom.bossName, `${String(boss.modularEntry?.name || "LE DAIMYŌ CORROMPU").toUpperCase()}${phase}`);
      dom.bossHealth.style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
    }
  }

  function objectiveText() {
    if (game.duel) {
      const { elapsed, victoryMs } = game.duel;
      const seconds = ((victoryMs || elapsed * 1000) / 1000).toFixed(2).replace(".", ",");
      if (game.duel.hunt) return `${victoryMs ? "Géant abattu" : "Chasse"} · ${seconds} s · E retour`;
      if (game.duel.pair) {
        const remaining = currentMission().enemies.filter(isEnemyAlive).length;
        return `${remaining ? (2 - remaining) + "/2 vaincus" : "Victoire"} · ${seconds} s · E retour`;
      }
      if (game.duel.oath) {
        const { oath, goal, kept } = game.duel;
        const maintain = oath === "untouched" || oath === "blade";
        const text = victoryMs ? (kept ? "Serment tenu" : "Serment rompu")
          : maintain && !oathMet() ? "Serment rompu"
          : !maintain && oathMet() ? "Condition remplie · Vaincre" : goal;
        return `${text} · ${seconds} s · E retour`;
      }
      if (game.duel.rush) {
        const { round, lineup } = game.duel;
        return `Salle ${round + 1}/${lineup.length} · ${seconds} s · E pour rentrer`;
      }
      return `${victoryMs ? "Victoire" : "Duel"} · ${seconds} s · E pour rentrer`;
    }
    if (game.mode === "side") {
      const activeMassiveBoss = game.side.enemies.find((enemy) =>
        isMassiveEnemy(enemy) && isEnemyAlive(enemy));
      if (activeMassiveBoss?.rosterId === "giant-02-aka-ushi") {
        return "Abattre Aka-Ushi pour libérer la route du château";
      }
      const activeArea = currentSideArea();
      const activeObjective = activeArea?.objectives?.[0];
      if (activeObjective) {
        const state = campaignObjectiveProgress(activeObjective);
        if (state.completed) {
          const remaining = game.side.enemies.filter(isEnemyAlive).length;
          if (remaining) return `Sécuriser la zone — ${remaining} menace${remaining > 1 ? "s" : ""}`;
          const mission = fpsMissionById(activeArea.requiredFpsMissionId);
          if (mission && !mission.purified) return `Purifier le foyer — ${mission.label}`;
          const exit = currentSideObjectivePortal();
          if (exit?.type === "ending") return "Sceller la faille — confirmer deux fois avec E";
          return exit?.label ? `Rejoindre la sortie — ${exit.label}` : `${activeObjective.label} — accompli`;
        }
        if (activeObjective.completionMethod === "manual-targets") {
          return `${activeObjective.label} (${state.progress}/${state.target}) - E sur les cibles`;
        }
        if (activeObjective.completionMethod === "checkpoint-reach") {
          return `${activeObjective.label} - atteindre le foyer marque`;
        }
        if (activeObjective.completionMethod === "area-clear") {
          const remaining = game.side.enemies.filter(isEnemyAlive).length;
          return `${activeObjective.label} (${remaining} menace${remaining > 1 ? "s" : ""})`;
        }
        return activeObjective.label;
      }
      if (activeArea?.objective) return activeArea.objective;
      const areaLabel = activeArea?.label;
      if (areaLabel && game.side.areaId !== sideAreaIdForChapter(game.chapter)) {
        return `${areaLabel} — trouver une porte vers l'objectif`;
      }
      return game.chapter === 0
        ? "Atteindre le torii contaminé puis appuyer sur E"
        : "Suivre les portes des ruelles, du marché et du château";
    }
    const mission = currentMission();
    if (mission.rescue) {
      if (mission.purified) return "Sauvetage terminé · V pour sortir";
      const n = lanternCount(mission);
      const [x, y] = mission.definition.start;
      if (Math.hypot(mission.player.x - x, mission.player.y - y) < 1) {
        return `Lanternes ${n}/${mission.lanterns.length} · E pour ressortir`;
      }
      return n < mission.lanterns.length
        ? `Lanternes roses · ${n}/${mission.lanterns.length} · V pour sortir`
        : "Lanternes 2/2 · E à l’autel doré";
    }
    const remaining = mission.enemies.filter((e) => !e.dead).length;
    if (remaining) {
      if (Math.hypot(mission.player.x - mission.altar.x, mission.player.y - mission.altar.y) <= 1.35
          && lineOfSight(mission, mission.player.x, mission.player.y, mission.altar.x, mission.altar.y)) {
        return `Autel lié · E pour repérer les infectés (${remaining})`;
      }
      return `${mission.objective} (${remaining})`;
    }
    if (mission.purified) {
      return "Foyer purifié — V pour revenir dans la zone";
    }
    return `${mission.altarObjective} — E`;
  }

  // Mesure locale, facultative. Les pauses et les changements de vue ne
  // participent pas aux statistiques. Aucun tri dans la boucle de rendu.
  let samples = null;
  let previousView = null;

  function frameReport(enabled) {
    if (!enabled) {
      samples = previousView = null;
      return [];
    }
    samples ??= { side: [], fps: [] };
    const report = [];
    for (const [mode, times] of Object.entries(samples)) {
      if (!times.length) continue;
      const sorted = [...times].sort((a, b) => a - b);
      report.push({ mode, frames: times.length,
        fps: Math.round(1000 * times.length / times.reduce((a, b) => a + b, 0)),
        p95: Math.round(sorted[Math.ceil(times.length * 0.95) - 1]) });
    }
    return report;
  }

  function frame(now) {
    const activeSeconds = Math.max(0, (now - lastTime) / 1000);
    const dt = Math.min(0.033, activeSeconds);
    lastTime = now;
    const wasPlaying = game.status === "playing";
    if (samples) {
      const view = wasPlaying && !document.hidden && !game.transition ? game.mode : null;
      if (view && previousView === view && activeSeconds > 0) {
        const times = samples[view];
        if (times.length === 120) times.shift();
        times.push(activeSeconds * 1000);
      }
      previousView = view;
    }
    controls?.poll(now, game.status === "playing", pressControl, releaseInputGuard, suspendControls);
    if (game.status === "playing") update(dt, wasPlaying ? activeSeconds : 0);
    else if (game.status === "dying") {
      game.deathTimer = Math.max(0, game.deathTimer - dt);
      game.shake = Math.max(0, game.shake - dt * 22);
      if (game.deathTimer <= 0) finishGame(false);
    }
    if (game.status === "playing") {
      streamSideWorld();
      // Même en mode économe, l'automate doit mesurer le bénéfice du
      // dernier changement avant de décider s'il peut le conserver.
      if (game.mode === "side" && rendering.governor && !rendering.engine.lost) {
        rendering.governor.sample(activeSeconds * 1000);
      }
    }
    draw();
    rafId = requestAnimationFrame(frame);
  }

  // La sélection est immédiate. La main termine le coup déjà engagé
  // avec sa propre arme avant de la ranger, sans retarder une autre action.
  function heldMeleeWeapon() {
    if (game.attackTimer > 0 && game.attackSpec?.weapon) return game.attackSpec.weapon;
    const swap = game.weaponSwap;
    return swap?.phase === "stow" ? swap.from : currentPlayerWeapon();
  }

  function playWeaponPhase(swap) {
    const weapon = swap.phase === "stow" ? swap.from : currentPlayerWeapon();
    playAudio("playWeaponSwap", swap.phase, {
      family: weaponFamilyKey(weapon), weaponFamily: weapon.family, weaponId: weapon.id,
    });
  }

  function beginWeaponSwap(previous) {
    if (previous.id === game.activeWeaponId) return;
    const pending = game.weaponSwap;
    interruptPlayerAction();
    if (game.health <= 0 || game.transition > 0.05 || game.hurtTimer || game.playerStagger
        || game.dodgeTimer || isPlayerGuarding() || game.counterTimer
        || !["playing", "paused", "loadout"].includes(game.status)) return;
    const body = game.mode === "fps" ? ensureFpsPlayerAssets() : bitmapAssets.akioModular;
    requestBitmap(body.stow);
    requestBitmap(body.draw);
    requestBitmap(playerWeaponBitmap(currentPlayerWeapon(), game.mode));

    // Deux pressions rapides inversent le geste là où se trouve la main.
    // Si l'attaque est encore en cours, seule la dernière sélection compte.
    const from = pending && pending.phase !== "draw" ? pending.from : previous;
    const reverse = pending?.phase && (pending.phase === "draw" || from.id === game.activeWeaponId);
    if (from.id === game.activeWeaponId && !reverse) return;
    const remaining = reverse ? WEAPON_PHASE_DURATION - pending.remaining : WEAPON_PHASE_DURATION;
    if (remaining <= 0 && from.id === game.activeWeaponId) return;
    const wait = game.attackTimer || game.rangedViewTimer || game.status !== "playing";
    const phase = wait ? null : from.id === game.activeWeaponId ? "draw" : "stow";
    game.weaponSwap = { from, phase, remaining };
    if (phase) playWeaponPhase(game.weaponSwap);
  }

  function updateWeaponSwap(dt) {
    const swap = game.weaponSwap;
    if (!swap.phase) {
      if (game.attackTimer || game.rangedViewTimer) return;
      swap.phase = "stow";
      playWeaponPhase(swap);
      return;
    }
    swap.remaining -= dt;
    if (swap.remaining > 0) return;
    if (swap.phase === "draw" || swap.remaining <= -WEAPON_PHASE_DURATION) {
      game.weaponSwap = null;
      return;
    }
    swap.phase = "draw";
    swap.remaining += WEAPON_PHASE_DURATION;
    playWeaponPhase(swap);
  }

  function applyPlayerLoadout(loadout, persist = false) {
    const previous = currentPlayerWeapon();
    const normalized = normalizePlayerLoadout(loadout);
    game.loadout = normalized;
    if (!["primary", "secondary"].includes(game.activeWeaponSlot)) {
      game.activeWeaponSlot = "primary";
    }
    game.activeWeaponId = normalized[game.activeWeaponSlot] || normalized.primary;
    beginWeaponSwap(previous);
    game.weaponIndex = Math.max(0, KATANA_IDS.indexOf(game.activeWeaponId));
    const nextRangedWeapon = arsenalWeaponById(normalized.ranged);
    const nextAmmoType = rangedAmmoType(nextRangedWeapon);
    const nextCapacity = rangedAmmoCapacity(nextRangedWeapon);
    game.ammo = clamp(
      Number(game.ammoByType?.[nextAmmoType] ?? nextCapacity),
      0,
      nextCapacity,
    );
    game.ammoByType[nextAmmoType] ??= game.ammo;
    if (persist) {
      try { window.KageSave?.setLoadout?.(normalized); } catch (_) { /* facultatif */ }
      persistAmmoMap();
    }
    return { ...normalized };
  }

  function equipWeapon(idOrSlot) {
    const previous = currentPlayerWeapon();
    const value = String(idOrSlot);
    const numeric = Number(idOrSlot);
    let slot = ["primary", "secondary"].includes(value) ? value : null;
    if (!slot && Number.isInteger(numeric) && numeric >= 0 && numeric <= 1) {
      slot = numeric === 0 ? "primary" : "secondary";
    }
    if (slot) {
      game.activeWeaponSlot = slot;
      game.activeWeaponId = game.loadout[slot];
    } else {
      const weapon = arsenalWeaponById(value);
      if (!weapon) return false;
      game.activeWeaponId = weapon.id;
      const matchingSlot = ["primary", "secondary"].find((key) => game.loadout[key] === weapon.id);
      if (matchingSlot) game.activeWeaponSlot = matchingSlot;
    }
    beginWeaponSwap(previous);
    const selected = currentPlayerWeapon();
    game.weaponIndex = Math.max(0, KATANA_IDS.indexOf(selected.id));
    announce(`ARME ACTIVE — ${String(selected.name || selected.id).toUpperCase()}`);
    if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("yomi:weapon-changed", {
        detail: {
          loadout: { ...game.loadout },
          weaponId: selected.id,
          slot: game.activeWeaponSlot,
        },
      }));
    }
    return true;
  }

  function swapActiveWeapon() {
    return equipWeapon(game.activeWeaponSlot === "primary" ? "secondary" : "primary");
  }

  function signalPlayerIntent() {
    if (game.status !== "playing" || game.engagementGrace <= 0) return;
    game.engagementGrace = Math.min(game.engagementGrace, 0.65);
  }

  function pressControl(id) {
    if (id === "escape" || id === "p") return togglePause();
    if (id === "c") return openCampaignScreen();
    if (game.status !== "playing") return;
    if (["move", "a", "d", "w", "s", "arrowleft", "arrowright", "arrowup", "arrowdown", " ", "j", "l", "u", "h", "k", "3", "e"].includes(id)) {
      signalPlayerIntent();
    }
    if (id === " " && game.mode === "side") input.jumpQueued = true;
    if (id === "j") performAttack();
    if (id === "l") performHeavyAttack();
    if (id === "u") performGuard(true);
    if (id === "h") performDodge();
    if (id === "k" || id === "3") performRanged();
    if (id === "e") interact();
    if (id === "v") switchMode();
    if (id === "m") toggleAudio();
    if (id === "1") equipWeapon("primary");
    if (id === "2") equipWeapon("secondary");
    if (id === "q") swapActiveWeapon();
    if (id === "i") openLoadout();
  }

  function onKeyDown(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (game.status === "encounter") {
      if (event.key === "Escape") {
        event.preventDefault();
        leaveTraveller();
      }
      return;
    }
    if (!["playing", "paused", "campaign"].includes(game.status)) return;
    if (document.querySelector?.("#settings-screen.active")) return;
    if (event.key === " " && event.target?.tagName === "BUTTON") return;
    const id = controls ? controls.translate(event.key, event.code) : event.key.toLowerCase();
    if (!id) return;
    if (game.status === "campaign") {
      if (id === "escape" || id === "c") {
        event.preventDefault();
        if (!event.repeat) closeCampaignScreen();
      }
      return;
    }
    if (game.status === "paused" && !["escape", "p", "c"].includes(id)) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    input.physicalKeys.set(event.code || event.key.toLowerCase(), id);
    input.keys.add(id);
    pressControl(id);
  }

  function releaseInputGuard() {
    if (!key("u")) releaseGuard();
  }

  function onKeyUp(event) {
    // Une lettre, un chiffre ou un accent peut changer après relâchement de Maj.
    const physical = event.code || event.key.toLowerCase();
    const id = input.physicalKeys.get(physical);
    if (!id) return;
    input.physicalKeys.delete(physical);
    if (![...input.physicalKeys.values()].includes(id)) input.keys.delete(id);
    if (id === "u") releaseInputGuard();
  }

  function cancelHeavyCharge() {
    if (game.attackTimer && game.attackSpec?.heldFor != null) {
      game.attackSpec.heldFor = null;
      game.attackTimer = 0;
      game.attackHitApplied = true;
    }
  }

  function clearHeldControls() {
    cancelHeavyCharge();
    controls?.reset();
    input.keys.clear();
    input.physicalKeys.clear();
    input.touches.clear();
    input.touchSprint = false;
    input.jumpQueued = false;
    resetTouchLook();
    game.comboQueued = false;
    document.querySelectorAll(".touch-button.pressed").forEach((button) => button.classList.remove("pressed"));
    releaseGuard();
  }

  function suspendControls() {
    previousView = null;
    if (game.status === "playing") togglePause();
    else clearHeldControls();
  }

  function handleAction(action) {
    if (["attack", "heavy", "guard", "dodge", "ranged", "interact"].includes(action)) {
      signalPlayerIntent();
    }
    if (action === "start") startGame();
    else if (action === "pause") togglePause();
    else if (action === "restart") restartGame();
    else if (action === "switch") switchMode();
    else if (action === "attack") performAttack();
    else if (action === "heavy") performHeavyAttack();
    else if (action === "guard") {
      performGuard(true);
      window.setTimeout?.(releaseGuard, 420);
    }
    else if (action === "guard-release") releaseGuard();
    else if (action === "dodge") performDodge();
    else if (action === "ranged") performRanged();
    else if (action === "interact") interact();
    else if (action === "weapon-next" || action === "weapon-swap") swapActiveWeapon();
    else if (action === "loadout") openLoadout();
    else if (action === "loadout-close") closeLoadout();
    else if (action === "campaign") openCampaignScreen();
    else if (action === "campaign-close") closeCampaignScreen();
    else if (action === "continue") continueGame();
    else if (action === "new-game") newGame();
    else if (action === "settings") window.KageCinematic?.openSettings?.();
    else if (action === "title") returnToTitle();
  }

  function toggleAudio() {
    const muted = window.gameAudio?.toggleMute?.();
    dom.audioButton.setAttribute("aria-pressed", String(Boolean(muted)));
    dom.audioButton.setAttribute("aria-label", muted ? "Réactiver le son" : "Couper le son");
  }

  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", suspendControls);
  window.addEventListener("pagehide", suspendControls);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspendControls();
  });
  window.addEventListener("yomi:loadout-opened", (event) => {
    if (game.status === "loadout") return;
    const requestedContext = event.detail?.context;
    game.loadoutReturnStatus = requestedContext === "pause"
      ? "paused"
      : (game.status === "playing" ? "playing" : "briefing");
    game.status = "loadout";
    document.body.dataset.state = "loadout";
    showOnly(dom.dojo);
    document.exitPointerLock?.();
  });
  window.addEventListener("yomi:loadout-applied", (event) => {
    applyPlayerLoadout(event.detail?.loadout, false);
    const shouldStart = game.loadoutReturnStatus === "briefing"
      || event.detail?.context === "briefing";
    if (shouldStart) {
      startGame();
    } else {
      closeLoadout();
      window.dispatchEvent?.(new CustomEvent("yomi:weapon-changed", {
        detail: {
          loadout: { ...game.loadout },
          weaponId: game.activeWeaponId,
          slot: game.activeWeaponSlot,
        },
      }));
    }
  });
  window.addEventListener("yomi:loadout-closed", () => {
    if (game.status === "loadout") closeLoadout();
  });
  document.addEventListener("mousemove", (event) => {
    if (game.status === "playing" && game.mode === "fps" && document.pointerLockElement === canvas) {
      currentMission().player.angle = normalizeAngle(currentMission().player.angle + event.movementX * 0.0025);
    }
  });
  canvas.addEventListener("pointerdown", (event) => {
    // Sur mobile, le canvas ne doit jamais confondre un geste de caméra avec
    // un coup. Les attaques tactiles ont leurs boutons dédiés.
    if (event.pointerType === "touch") return;
    if (game.status !== "playing") return;
    signalPlayerIntent();
    if (game.mode === "fps" && canvas.requestPointerLock && matchMedia("(pointer: fine)").matches) canvas.requestPointerLock()?.catch?.(() => {});
    if (event.button === 0) performAttack();
    if (event.button === 2) performRanged();
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  const touchLookZone = document.getElementById("touch-look");
  const resetTouchLook = (event) => {
    if (
      event
      && input.lookPointerId !== null
      && event.pointerId !== input.lookPointerId
    ) return;
    input.lookPointerId = null;
    input.lookLastX = 0;
    touchLookZone?.classList.remove("looking");
  };
  touchLookZone?.addEventListener("pointerdown", (event) => {
    if (game.status !== "playing" || game.mode !== "fps") return;
    event.preventDefault();
    if (input.lookPointerId !== null) return;
    signalPlayerIntent();
    input.lookPointerId = event.pointerId;
    input.lookLastX = event.clientX;
    touchLookZone.setPointerCapture?.(event.pointerId);
    touchLookZone.classList.add("looking");
  });
  touchLookZone?.addEventListener("pointermove", (event) => {
    if (event.pointerId !== input.lookPointerId) return;
    event.preventDefault();
    const deltaX = event.clientX - input.lookLastX;
    input.lookLastX = event.clientX;
    const viewportWidth = canvas.getBoundingClientRect?.().width
      || touchLookZone.offsetWidth
      || W;
    if (applyFpsLookDelta(deltaX, viewportWidth)) {
      touchLookZone.classList.add("used");
    }
  });
  touchLookZone?.addEventListener("pointerup", resetTouchLook);
  touchLookZone?.addEventListener("pointercancel", resetTouchLook);
  touchLookZone?.addEventListener("lostpointercapture", resetTouchLook);

  dom.startButton?.addEventListener("click", prepareNewGameBriefing);
  dom.continueButton?.addEventListener("click", (event) => {
    event.preventDefault?.();
    if (!dom.continueButton.disabled) continueGame();
  });
  dom.audioButton?.addEventListener("click", toggleAudio);

  const reducedMotionSetting = document.getElementById("settings-reduced-motion");
  reducedMotionSetting?.addEventListener("change", () => {
    game.settings.reducedMotion = Boolean(reducedMotionSetting.checked);
    window.KageSave?.setSetting?.("reducedMotion", game.settings.reducedMotion);
  });
  window.addEventListener("yomi:settings-updated", (event) => {
    game.settings.reducedMotion = Boolean(event.detail?.reducedMotion);
    game.settings.screenShake = event.detail?.screenShake !== false;
    if (event.detail?.quality) setRenderQuality(event.detail.quality);
    if (Object.hasOwn(DIFFICULTIES, event.detail?.difficulty)) {
      campaignDifficulty = event.detail.difficulty;
      game.parryTimer = Math.min(game.parryTimer, combatRules().parry);
    }
    if (game.settings.reducedMotion) game.shake = 0;
  });
  window.addEventListener("yomi:save-updated", () => {
    window.setTimeout?.(refreshContinueState, 0);
  });
  window.setTimeout?.(refreshContinueState, 0);

  // Chaque doigt possède son maintien, indépendamment du clavier et du pad.
  function bindHeldButton(button, id) {
    const press = (event) => {
      if (id === "s" && game.mode === "side") return;
      event.preventDefault();
      if (game.status !== "playing") return;
      button.setPointerCapture?.(event.pointerId);
      const active = input.touches.get(id);
      if (active) {
        active.add(event.pointerId);
        return;
      }
      input.touches.set(id, new Set([event.pointerId]));
      button.classList.add("pressed");
      pressControl(id === "w" && game.mode === "side" ? " " : id);
    };
    const release = (event) => {
      event.preventDefault();
      const active = input.touches.get(id);
      if (!active?.delete(event.pointerId) || active.size) return;
      input.touches.delete(id);
      button.classList.remove("pressed");
      if (id === "u") releaseInputGuard();
      if (id === "l" && event.type !== "pointerup" && !key(id)) cancelHeavyCharge();
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  }

  // Le deuxième doigt ne produit pas de clic pendant un déplacement ou
  // une garde. Annuler le clic de compatibilité du premier doigt.
  function bindTouchAction(button, press) {
    button.addEventListener("touchstart", (event) => {
      event.preventDefault();
      if (game.status === "playing") press();
    }, { passive: false });
    button.addEventListener("click", press);
  }

  document.querySelectorAll("[data-action]").forEach((button) => {
    if (button.dataset.action === "guard") bindHeldButton(button, "u");
    else if (button.dataset.action === "heavy") {
      bindHeldButton(button, "l");
      button.addEventListener("click", event => { if (!event.detail) handleAction("heavy"); });
    }
    else if (button.closest?.("#touch-controls")) bindTouchAction(button, () => handleAction(button.dataset.action));
    else button.addEventListener("click", () => handleAction(button.dataset.action));
  });

  document.querySelectorAll("[data-input]").forEach((button) => {
    const mapping = { left: "a", right: "d", up: "w", down: "s" };
    bindHeldButton(button, mapping[button.dataset.input]);
    if (button === dom.touchDown) bindTouchAction(button, () => {
      if (game.mode === "side" && game.status === "playing") input.touchSprint = !input.touchSprint;
    });
  });

  window.KageGame = {
    frameReport,
    start: startGame,
    continue: continueGame,
    newGame,
    pause: togglePause,
    restart: restartGame,
    switchMode,
    attack: performAttack,
    heavy: performHeavyAttack,
    guard: performGuard,
    releaseGuard,
    dodge: performDodge,
    ranged: performRanged,
    equipWeapon,
    swapWeapon: swapActiveWeapon,
    applyLoadout: (loadout) => applyPlayerLoadout(loadout, true),
    openLoadout,
    closeLoadout,
    openCampaign: openCampaignScreen,
    closeCampaign: closeCampaignScreen,
    campaignAction: handleCampaignAction,
    campaignSnapshot,
    questDefinitions: () => QUEST_DEFINITIONS.map((entry) => ({
      ...entry,
      reward: { ...entry.reward },
    })),
    hubFacilities: () => Object.fromEntries(
      Object.entries(HUB_FACILITIES).map(([id, entry]) => [id, { ...entry }]),
    ),
    campaignObjectiveResolvers: () => ({
      boss: ["boss", "defeat-boss"],
      clear: ["defense"],
      manualTargets: CAMPAIGN_INTERACTION_OBJECTIVE_TYPES.filter(
        (type) => !["breach", "defense", "investigate"].includes(type),
      ),
      interaction: CAMPAIGN_INTERACTION_OBJECTIVE_TYPES.filter(
        (type) => !["breach", "defense", "investigate"].includes(type),
      ),
      purify: ["purify"],
      checkpoint: ["investigate", "breach"],
    }),
    interact,
    getState: () => ({
      difficulty: game.duel ? "standard" : campaignDifficulty,
      status: game.status, mode: game.mode, chapter: game.chapter, health: game.health,
      stamina: game.stamina, ammo: game.ammo, seals: game.seals, kills: game.kills,
      legacySeals: game.seals,
      campaignSeals: campaignSealState().completed,
      campaignSealTotal: campaignSealState().total,
      contamination: game.contamination,
      ammoType: rangedAmmoType(currentRangedWeapon()),
      ammoByType: { ...game.ammoByType },
      weapon: game.activeWeaponId,
      activeWeapon: game.activeWeaponId,
      activeWeaponSlot: game.activeWeaponSlot,
      loadout: { ...game.loadout, omamori: [...(game.loadout.omamori || [])] },
      sideAreaId: game.side.areaId,
      campaignCompatibilityMode: game.campaignCompatibilityMode,
      visitedAreas: [...(game.side.visitedAreas || [])],
      nearbyPortal: nearestSidePortal()?.id || null,
      pendingTravel: game.pendingTravel ? { ...game.pendingTravel } : null,
      portalConfirmation: game.portalConfirmation
        ? { id: game.portalConfirmation.id }
        : null,
      player2d: { ...game.side.player },
      playerFps: { ...currentMission().player },
      fpsMissionId: currentMission().id,
      duelId: game.duel?.id || null,
      bossRushRound: game.duel?.rush ? game.duel.round + 1 : 0,
      fpsOptional: currentMission().optional,
      fpsCampaignMission: currentMission().campaignMission,
      fpsMapIndex: currentMission().mapIndex,
      fpsReturnAreaId: currentMission().returnAreaId,
      fpsPurified: currentMission().purified,
      fpsRemaining: currentMission().enemies.filter((e) => !e.dead).length,
      nearEntrance: isNearSideEntrance(),
      entrance: { ...currentSideEntrance() },
      attackTimer: game.attackTimer,
      attackKind: game.attackKind,
      comboStep: game.comboStep,
      comboTimer: game.comboTimer,
      comboQueued: game.comboQueued,
      guardBroken: game.guardBroken,
      interactionTimer: game.interactionTimer,
      weaponPhase: game.weaponSwap?.phase || null,
      weaponPhaseRemaining: game.weaponSwap?.remaining || 0,
      guarding: isPlayerGuarding(),
      parryTimer: game.parryTimer,
      counterTimer: game.counterTimer,
      dodgeTimer: game.dodgeTimer,
      dodgeCooldown: game.dodgeCooldown,
      playerPosture: game.playerPosture,
      perfectParries: game.perfectParries,
      engagementGrace: game.engagementGrace,
      checkpoint: game.activeCheckpointId,
      consumedCheckpoints: [...game.consumedCheckpointIds],
      hitConfirm: game.hitConfirm,
    }),
    debug: {
      campaignSnapshot,
      campaignAction: handleCampaignAction,
      progressionSnapshot: () => {
        const profile = (() => {
          try { return window.KageSave?.load?.() || {}; } catch (_) { return {}; }
        })();
        const light = playerAttackSpec(currentPlayerWeapon(), {
          kind: "light",
          comboStep: 1,
        });
        const heavy = playerAttackSpec(currentPlayerWeapon(), {
          kind: "heavy",
          comboStep: 1,
        });
        const ranged = rangedAttackSpec(currentRangedWeapon());
        return {
          services: progressionServiceEffects(profile),
          contamination: Number(profile.contamination) || 0,
          staminaRegenMultiplier: contaminationStaminaRegenMultiplier(),
          mastery: {
            ordinaryKill: masteryGainForKill(6, profile),
            bossKill: masteryGainForKill(45, profile),
          },
          melee: {
            weaponId: game.activeWeaponId,
            upgradeLevel: light.upgradeLevel,
            lightDamage: light.damage,
            heavyDamage: heavy.damage,
            postureDamage: light.postureDamage,
            staminaCost: light.staminaCost,
            sideReach: light.sideReach,
            fpsReach: light.fpsReach,
          },
          ranged: {
            weaponId: game.loadout?.ranged,
            upgradeLevel: ranged.upgradeLevel,
            damage: ranged.damage,
            postureDamage: ranged.postureDamage,
            cooldown: ranged.cooldown,
            maxDistance: ranged.maxDistance,
            maxAngle: ranged.maxAngle,
          },
          seals: campaignSealState(),
          budget: progressionBudgetPreview(),
          rankSMaxSeconds: CAMPAIGN_RANK_S_MAX_SECONDS,
        };
      },
      campaignVisit: () => syncCampaignVisit(currentSideArea()),
      campaignEvaluate: (reason, context = {}) =>
        evaluateCampaignObjectives(String(reason || ""), context),
      campaignQuestEvent: (eventName, context = {}) =>
        advanceQuestProgress(String(eventName || ""), context),
      renderStatus: () => ({
        quality: rendering.quality,
        tier: rendering.tier,
        accelerated: Boolean(rendering.engine && !rendering.engine.lost),
        interiorLight: Boolean(fpsInterior?.light),
      }),
      assetLoadMetrics: () => ({
        ...bitmapLoadMetrics,
        sideAnimationSets: modularRoster.animationSets.size,
        fpsAnimationSets: modularRoster.fpsAnimationSets.size,
        weaponBitmaps: modularRoster.weaponBitmaps.size,
        fpsWeaponAnimationSets: modularRoster.fpsWeaponAnimationSets.size,
      }),
      setCampaignCompatibility: (enabled) => {
        game.campaignCompatibilityMode = Boolean(enabled);
        return game.campaignCompatibilityMode;
      },
      gameplayPortalIds: () => currentSidePortals().map((portal) => portal.id),
      persistActiveBosses: () => game.side.enemies
        .filter((enemy) => enemy.boss)
        .map((enemy) => ({
          id: enemy.sourceId,
          persisted: persistBossRuntime(enemy),
          state: bossRuntimeSnapshot(enemy),
        })),
      setMode: (mode) => mode === "fps" ? enterFps(game.chapter, false) : returnToSide(false),
      setHealth: (health) => { game.health = clamp(Number(health), 0, 100); },
      setActiveCheckpoint: (checkpointId = "debug-checkpoint") => {
        game.activeCheckpointId = String(checkpointId || "debug-checkpoint");
        return game.activeCheckpointId;
      },
      setPlayerCombat: (patch = {}) => {
        const allowed = [
          "stamina", "attackTimer", "attackCooldown", "guardTimer", "parryTimer",
          "dodgeTimer", "dodgeCooldown", "playerPosture", "playerStagger", "invulnerable",
        ];
        allowed.forEach((key) => {
          if (Number.isFinite(Number(patch[key]))) game[key] = Number(patch[key]);
        });
        if (typeof patch.guardHeld === "boolean") game.guardHeld = patch.guardHeld;
        return window.KageGame.getState();
      },
      damagePlayer: (amount, source = {}) => {
        game.engagementGrace = 0;
        return damagePlayer(Number(amount), source);
      },
      step: (dt = 1 / 60) => {
        if (game.status === "playing") update(clamp(Number(dt) || 0, 0, 0.25));
        return window.KageGame.getState();
      },
      setPlayer2d: (patch = {}) => { Object.assign(game.side.player, patch); },
      setSideEnemy: (index, patch = {}) => {
        const enemy = game.side.enemies[clamp(Number(index) || 0, 0, game.side.enemies.length - 1)];
        Object.assign(enemy, patch);
        return { ...enemy };
      },
      setFpsPlayer: (patch = {}) => {
        Object.assign(currentMission().player, patch);
        return { ...currentMission().player };
      },
      fpsMissionSnapshot: () => {
        const mission = currentMission();
        const scheme = currentFpsMaterialScheme();
        const definition = currentMission().definition;
        const doorCells = Array.isArray(definition.doorCells)
          ? definition.doorCells.map(([x, y]) => [x, y])
          : [];
        return {
          id: mission.id,
          mapIndex: mission.mapIndex,
          rescue: mission.rescue,
          lanterns: mission.lanterns.map(item => ({ ...item, found: game.takenPickupIds.has(item.id) })),
          detour: mission.detour ? { ...mission.detour, found: game.takenPickupIds.has(mission.detour.id) } : null,
          materialProfile: scheme.id,
          atlasId: scheme.atlasId,
          floorTile: scheme.floorTile,
          floorProjection: "world-uv-floor-cast",
          doorCells,
          invalidDoorCells: doorCells.filter(([x, y]) => mission.map[y]?.[x] !== "1"),
          rows: mission.map.length,
          columns: mission.map[0]?.length || 0,
          walkable: mission.map.map(row => Array.from(row, isFpsWalkableCell)),
          altar: { ...mission.altar },
          startWalkable: isWalkable(
            mission.map,
            mission.player.x,
            mission.player.y,
            0.19,
          ),
          altarWalkable: isWalkable(
            mission.map,
            mission.altar.x,
            mission.altar.y,
            0.05,
          ),
          invalidEnemyPositions: mission.enemies
            .map((enemy, index) => (
              isWalkable(mission.map, enemy.x, enemy.y, fpsEnemyRadius(enemy))
                ? null
                : index
            ))
            .filter((index) => index !== null),
        };
      },
      lookFps: (deltaX, viewportWidth = W) => applyFpsLookDelta(deltaX, viewportWidth),
      renderTuning: () => ({
        enemyHurtScale: ENEMY_HURT_RENDER_SCALE,
        sideWalkDistancePerFrame: SIDE_WALK_DISTANCE_PER_FRAME,
        fpsKatanaHandAlignment: FPS_KATANA_HAND_ALIGNMENT,
      }),
      setFpsEnemy: (index, patch = {}) => {
        const enemies = currentMission().enemies;
        const enemy = enemies[clamp(Number(index) || 0, 0, enemies.length - 1)];
        Object.assign(enemy, patch);
        return { ...enemy };
      },
      warpToGate: () => {
        const entrance = currentSideEntrance();
        game.side.player.x = entrance.approachX ?? entrance.x - 42;
        game.side.player.y = SIDE_GROUND_Y - game.side.player.h;
        game.side.player.vx = 0;
        game.side.player.vy = 0;
        game.side.player.grounded = true;
      },
      setSideArea: (areaId, spawnId) => {
        setCurrentSideArea(String(areaId), spawnId, true);
        return window.KageGame.getState();
      },
      warpToPortal: (portalId) => {
        const portal = currentSidePortals({ includeLegacy: true })
          .find((entry) => entry.id === portalId);
        if (!portal) return null;
        if (isLegacyCampaignShortcut(portal)) game.campaignCompatibilityMode = true;
        game.side.player.x = portal.approachX ?? portal.x - 24;
        game.side.player.y = (portal.floorY ?? SIDE_GROUND_Y) - game.side.player.h;
        game.side.player.vx = 0;
        game.side.player.vy = 0;
        game.side.player.grounded = true;
        return { ...portal };
      },
      areaSnapshot: () => ({
        areaId: game.side.areaId,
        label: currentSideArea()?.label || "",
        zoneKind: currentSideArea()?.zoneKind || "legacy",
        rosterPoolId: currentSideArea()?.rosterPoolId || null,
        width: game.side.width,
        visitedAreas: [...(game.side.visitedAreas || [])],
        objectivePortalId: currentSideObjectivePortal()?.id || null,
        objective: currentSideArea()?.objectives?.[0]
          ? {
              ...currentSideArea().objectives[0],
              ...campaignObjectiveProgress(currentSideArea().objectives[0]),
            }
          : null,
        portals: currentSidePortals({ includeLegacy: true }).map((portal) => ({
          id: portal.id,
          type: portal.type || "fps",
          mission: fpsMissionIndexForPortal(portal),
          x: portal.x,
          destination: portal.destination ? { ...portal.destination } : null,
          requiresAction: true,
          locked: Boolean(sidePortalLockMessage(portal)),
          lockMessage: sidePortalLockMessage(portal),
          blocksMovement: sidePortalBlocksMovement(portal),
          legacyShortcut: isLegacyCampaignShortcut(portal),
          objectiveId: portal.objectiveId || null,
          objectiveTargetId: portal.objectiveTargetId || null,
          objectiveTarget: Boolean(portal.objectiveTarget),
        })),
        platforms: currentSidePlatforms().map((platform) => ({ ...platform })),
        aliveEnemyIds: game.side.enemies
          .filter(isEnemyAlive)
          .map((enemy) => enemy.sourceId),
        remainingPickupIds: game.side.pickups
          .filter((pickup) => !pickup.taken)
          .map((pickup) => pickup.sourceId),
        enemies: game.side.enemies.map((enemy) => ({
          sourceId: enemy.sourceId,
          rosterId: enemy.modularEntry?.id || enemy.rosterId || null,
          rosterPoolId: enemy.rosterPoolId || null,
          behaviorFamily: enemy.behaviorFamily || "melee",
          profileId: enemy.profileId || enemy.massiveProfile?.id || null,
          encounterId: enemy.encounterId || null,
          platformId: enemy.platformId || enemy.ai?.platformId || null,
          presentationClass: isMassiveEnemy(enemy) ? "massive" : "standard",
          boss: Boolean(enemy.boss),
          x: enemy.x,
          y: enemy.y,
          w: enemy.w,
          h: enemy.h,
          feetY: enemy.y + enemy.h,
          hp: enemy.hp,
          maxHp: enemy.maxHp,
          phase: enemy.massivePhase || null,
          detachablePartAttached: enemy.detachablePartAttached !== false,
          dead: Boolean(enemy.dead || enemy.dying || enemy.hp <= 0),
          ai: enemy.ai ? {
            state: enemy.ai.state,
            previousState: enemy.ai.previousState,
            reason: enemy.ai.reason,
            homeX: enemy.ai.homeX,
            homeY: enemy.ai.homeY,
            patrolMinX: enemy.ai.patrolMinX,
            patrolMaxX: enemy.ai.patrolMaxX,
            lastKnownX: enemy.ai.lastKnownX,
            memoryTime: enemy.ai.memoryTime,
            targetVisible: enemy.ai.targetVisible,
            targetAudible: enemy.ai.targetAudible,
          } : null,
        })),
      }),
      setMassiveBossHp: (hp) => {
        const market = game.side.areaStates?.["kurokawa-market-east"];
        const boss = market?.enemies?.find((enemy) => isMassiveEnemy(enemy))
          || game.side.enemies.find((enemy) => isMassiveEnemy(enemy));
        if (!boss) return null;
        boss.hp = clamp(Number(hp), 0, boss.maxHp);
        return boss.hp;
      },
      massiveBossSnapshot: () => {
        const market = game.side.areaStates?.["kurokawa-market-east"];
        const boss = market?.enemies?.find((enemy) => isMassiveEnemy(enemy))
          || game.side.enemies.find((enemy) => isMassiveEnemy(enemy));
        if (!boss) return null;
        const renderProfile = boss.massiveProfile?.renderProfile
          || boss.massiveProfile?.render
          || {};
        return {
          id: boss.modularEntry?.id || null,
          name: boss.modularEntry?.name || null,
          presentationClass: isMassiveEnemy(boss) ? "massive" : "boss",
          hp: boss.hp,
          maxHp: boss.maxHp,
          phase: boss.massivePhase || 1,
          detachablePartAttached: boss.detachablePartAttached !== false,
          detachedHazard: boss.detachedEquipment
            ? { ...boss.detachedEquipment }
            : null,
          targetWidthRatio: renderProfile.targetWidthRatio || 0.48,
          targetHeightRatio: renderProfile.targetHeightRatio || 0.52,
          maxHeightRatio: renderProfile.maxHeightRatio || 0.62,
          maxWidthRatio: renderProfile.maxWidthRatio || 0.56,
        };
      },
      clearFps: () => {
        currentMission().enemies.forEach((enemy) => {
          enemy.hp = 0;
          enemy.dying = false;
          enemy.dead = true;
          enemy.attack = 0;
        });
      },
      clearSide: () => {
        game.side.enemies.forEach((enemy) => {
          enemy.hp = 0;
          enemy.dying = false;
          enemy.dead = true;
          enemy.attack = 0;
          enemy.attackCooldown = 0;
        });
        return game.side.enemies.length;
      },
      warpToAltar: () => { const m = currentMission(); m.player.x = m.altar.x; m.player.y = m.altar.y; },
      worldSnapshot: () => {
        const scheme = currentFpsMaterialScheme();
        const mission = currentMission();
        const sideRules = currentSideRules();
        const snapshotProps = currentWorldProps();
        const chamberSample = game.fps.current === 0
          ? { mapX: 9, mapY: 9 }
          : { mapX: 3, mapY: 3 };
        return {
          groundY: SIDE_GROUND_Y,
          groundDepth: SIDE_GROUND_DEPTH,
          bounds: {
            minX: sideRules.minX,
            maxX: sideRules.maxX,
            cameraMinX: sideRules.cameraMinX,
            cameraX: game.side.cameraX,
          },
          platforms: currentSidePlatforms().map((platform) => ({ ...platform })),
          enemies: game.side.enemies.map((enemy) => ({
            x: enemy.x,
            y: enemy.y,
            w: enemy.w,
            h: enemy.h,
            dead: enemy.dead,
          })),
          pickups: game.side.pickups.map((pickup) => ({
            x: pickup.x,
            w: 10,
            taken: pickup.taken,
          })),
          areaId: game.side.areaId,
          zoneKind: currentSideArea()?.zoneKind || "legacy",
          propSource: currentSideArea()?.props
            ? "kage-levels"
            : (ALLOW_LEGACY_LAYOUT ? "legacy-explicit" : "missing"),
          levelSchema: levelContract?.schema || null,
          levelBuildId: levelContract?.buildId || null,
          resolvedProps: snapshotProps.filter((prop) => bitmapLoaded(prop.image)).length,
          pendingPropFiles: [...new Set(
            snapshotProps
              .filter(({ image }) => image && !image.__kageFailed && !bitmapLoaded(image))
              .map((prop) => prop.file),
          )],
          missingPropFiles: [...new Set(
            snapshotProps
              .filter(({ image }) => !image || image.__kageFailed)
              .map((prop) => prop.file),
          )],
          wallStatus: {
            ready: ALLEY_WALL_IDS.filter((id) =>
              bitmapLoaded(bitmapAssets.alleyWalls[id])).length,
            total: ALLEY_WALL_IDS.length,
          },
          visitedAreas: [...(game.side.visitedAreas || [])],
          objectivePortalId: currentSideObjectivePortal()?.id || null,
          portals: currentSidePortals().map((portal) => ({
            id: portal.id,
            type: portal.type || "fps",
            x: portal.x,
            destination: portal.destination ? { ...portal.destination } : null,
            locked: Boolean(sidePortalLockMessage(portal)),
            blocksMovement: sidePortalBlocksMovement(portal),
          })),
          frontPropFootprints: snapshotProps
            .filter((prop) => prop.layer === "front")
            .map((prop) => ({ x: prop.x, w: prop.width, file: prop.file })),
          props: snapshotProps
            .map((prop) => ({
              id: prop.id,
              x: prop.x,
              w: prop.width,
              file: prop.file,
              layer: prop.layer || "back",
              bottomY: prop.bottomY ?? SIDE_GROUND_Y,
              baselineY: prop.baselineY ?? prop.bottomY ?? SIDE_GROUND_Y,
              depthBias: Number(prop.depthBias) || 0,
              compositionRole: prop.compositionRole || null,
              legacyFallback: Boolean(prop.legacyFallback),
            })),
          entrancePassThrough: currentSideEntrance().collision === "passThrough",
          fps: {
            scheme: scheme.id,
            atlasId: scheme.atlasId,
            atlasSrc: window.KageLevels?.visualStandards?.fpsMaterials
              ?.atlases?.[scheme.atlasId]?.src || null,
            floorTile: scheme.floorTile,
            floorMaterial: scheme.semanticProfile?.floor || null,
            floorProjection: "world-uv-floor-cast",
            touchLook: Boolean(touchLookZone),
            wallTiles: {
              boundary: fpsWallTileIndex({ mapX: 0, mapY: 1 }),
              core: fpsWallTileIndex({ mapX: 7, mapY: 7 }),
              chamber: fpsWallTileIndex(chamberSample),
              altar: fpsWallTileIndex({
                mapX: Math.floor(mission.altar.x),
                mapY: Math.floor(mission.altar.y),
              }),
            },
            forwardRay: castRay(mission, mission.player.angle),
          },
        };
      },
      combatSnapshot: () => ({
        player: {
          health: game.health,
          stamina: game.stamina,
          hurtTimer: game.hurtTimer,
          stagger: game.playerStagger,
          guarding: isPlayerGuarding(),
          posture: game.playerPosture,
          perfectParries: game.perfectParries,
        },
        sideEnemies: game.side.enemies.map((enemy) => ({
          sourceId: enemy.sourceId,
          platformId: enemy.platformId || enemy.ai?.platformId || null,
          hp: enemy.hp,
          maxHp: enemy.maxHp,
          dying: enemy.dying,
          dead: enemy.dead,
          hurtTimer: enemy.hurtTimer,
          material: enemy.impactMaterial,
          behaviorFamily: enemy.behaviorFamily || "melee",
          posture: enemy.posture || 0,
          maxPosture: enemy.maxPosture || 0,
          ai: enemy.ai ? {
            state: enemy.ai.state,
            homeX: enemy.ai.homeX,
            homeY: enemy.ai.homeY,
            patrolMinX: enemy.ai.patrolMinX,
            patrolMaxX: enemy.ai.patrolMaxX,
            lastKnownX: enemy.ai.lastKnownX,
            memoryTime: enemy.ai.memoryTime,
          } : null,
        })),
        fpsEnemies: currentMission().enemies.map((enemy) => ({
          rosterId: enemy.modularEntry?.id || enemy.rosterId || null,
          x: enemy.x,
          y: enemy.y,
          hp: enemy.hp,
          phase: enemy.massivePhase || null,
          equipmentAttached: enemy.detachablePartAttached,
          dead: enemy.dead,
          radius: fpsEnemyRadius(enemy),
          engagementSlot: enemy.engagementSlot,
          viewDirection: enemy.viewDirection || null,
          behaviorFamily: enemy.behaviorFamily || "melee",
          posture: enemy.posture || 0,
          maxPosture: enemy.maxPosture || 0,
          ai: enemy.ai ? {
            state: enemy.ai.state,
            heading: enemy.ai.heading,
            homeX: enemy.ai.homeX,
            homeY: enemy.ai.homeY,
            lastKnownX: enemy.ai.lastKnownX,
            lastKnownY: enemy.ai.lastKnownY,
            memoryTime: enemy.ai.memoryTime,
          } : null,
        })),
        particles: game.mode === "side"
          ? game.side.particles.map((particle) => particle.kind)
          : currentMission().particles.map((particle) => particle.kind),
        hitConfirmMaterial: game.hitConfirmMaterial,
      }),
      assetStatus: () => ({
        akio: bitmapLoaded(bitmapAssets.akioModular.idle),
        fpsPlayerDeferred: !bitmapAssets.akioFpsBody,
        akioModular: Object.fromEntries(
          MODULAR_ANIMATIONS.map((animation) => [animation, bitmapLoaded(bitmapAssets.akioModular[animation])]),
        ),
        akioFpsBody: Object.fromEntries(
          MODULAR_ANIMATIONS.map((animation) => [animation, bitmapLoaded(bitmapAssets.akioFpsBody?.[animation])]),
        ),
        fpsPlayerWeapons: bitmapAssets.fpsPlayerWeapons.map(bitmapLoaded),
        weapons: bitmapAssets.weapons.map(bitmapLoaded),
        backgrounds: bitmapAssets.sideBackgrounds.map(bitmapLoaded),
        parallaxBackgrounds: bitmapAssets.parallaxBackgrounds.map((set) =>
          Object.fromEntries(["sky", "far", "mid", "near"].map((layer) => [layer, bitmapLoaded(set[layer])]))),
        platformTiles: bitmapAssets.platformTiles.map((set) =>
          Object.fromEntries(
            Object.entries(set).map(([name, image]) => [name, bitmapLoaded(image)]),
          )),
        worldProps: bitmapAssets.worldProps.map((set) => ({
          ready: set.filter((prop) => bitmapLoaded(prop.image)).length,
          total: set.length,
        })),
        enemies: bitmapAssets.enemies.map(bitmapLoaded),
        modularEnemies: bitmapAssets.modularEnemies.map((set) =>
          Object.fromEntries(MODULAR_ANIMATIONS.map((animation) => [animation, bitmapLoaded(set[animation])]))),
        roster: {
          ready: modularRoster.ready,
          characters: modularRoster.characters.length,
          weapons: modularRoster.weapons.length,
          loadedCharacterSets: modularRoster.animationSets.size,
          loadedWeapons: modularRoster.weaponBitmaps.size,
        },
      }),
    },
  };

  document.body.dataset.state = "title";
  showOnly(dom.title);
  loadModularRoster();
  if (typeof location !== "undefined") {
    const previewParams = new URLSearchParams(location.search);
    const preview = previewParams.get("preview");
    const previewModes = new Set([
      "kurokawa",
      "bamboo",
      "contemporary",
      "cyberpunk",
      "forest",
      "fields",
      "gate-kurokawa",
      "gate-castle",
      "fps-kurokawa",
      "fps-castle",
    ]);
    if (previewModes.has(preview)) {
      previewEnvironmentIndex = ENVIRONMENT_PREVIEW_INDICES[preview] ?? null;
      if (previewEnvironmentIndex !== null) {
        document.body.dataset.previewEnvironment = preview;
      }
      startGame();
      const previewAreaId = previewParams.get("area");
      const previewArea = previewAreaId ? sideAreaById(previewAreaId) : null;
      if (previewAreaId && !previewArea) {
        document.body.dataset.previewError = "unknown-area";
        const panel = document.createElement("div");
        panel.id = "preview-area-error";
        panel.textContent = `ZONE DE PRÉVISUALISATION INCONNUE — ${previewAreaId}`;
        Object.assign(panel.style, {
          position: "fixed",
          inset: "0",
          zIndex: "99999",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          color: "#f2d6a2",
          background: "#090a0f",
          font: "700 16px monospace",
          textAlign: "center",
        });
        document.body.appendChild(panel);
        throw new Error(`Zone de prévisualisation inconnue : ${previewAreaId}`);
      }
      const castlePreview = previewArea
        ? previewArea.chapterId === "castle"
        : preview === "bamboo"
        || preview === "gate-castle"
        || preview === "fps-castle";
      game.chapter = castlePreview ? 1 : 0;
      prepareSideChapter(game.chapter);
      const previewSpawnId = previewParams.get("spawn");
      if (
        previewArea
        && !setCurrentSideArea(previewAreaId, previewSpawnId || undefined, true)
      ) {
        throw new Error(`Échec du chargement de la zone ${previewAreaId}`);
      }
      applyRosterToGame(game);
      if (preview?.startsWith("gate-")) {
        game.invulnerable = 999;
        const entrance = currentSideEntrance();
        Object.assign(game.side.player, {
          x: entrance.approachX,
          y: SIDE_GROUND_Y - game.side.player.h,
          vx: 0,
          vy: 0,
          grounded: true,
        });
        game.side.cameraX = clamp(entrance.x - W * 0.66, 0, game.side.width - W);
      } else if (preview?.startsWith("fps-")) {
        game.invulnerable = 999;
        enterFps(game.chapter, false);
        game.transition = 0;
      } else if (
        previewParams.has("x")
        && Number.isFinite(Number(previewParams.get("x")))
      ) {
        const targetX = clamp(
          Number(previewParams.get("x")),
          currentSideRules().minX,
          currentSideRules().maxX - game.side.player.w,
        );
        game.side.player.x = targetX;
        game.side.player.y = SIDE_GROUND_Y - game.side.player.h;
        game.side.player.vx = 0;
        game.side.player.vy = 0;
        game.side.player.grounded = true;
        game.side.cameraX = clamp(targetX - W * 0.45, 0, game.side.width - W);
      }
      updateHud();
    }
  }
  draw();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(frame);
})();
