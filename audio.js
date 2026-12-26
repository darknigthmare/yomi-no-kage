/**
 * Audio procédural pour le jeu : aucun fichier sonore externe n'est requis.
 *
 * API rapide (singleton global) :
 *   await gameAudio.unlock();       // à appeler depuis un clic/touche
 *   gameAudio.startMusic();
 *   gameAudio.play("katana");
 *   gameAudio.playTransition("fps");
 *   gameAudio.toggleMute();
 *
 * La classe FeudalHorrorAudio est aussi exposée globalement pour permettre
 * de créer une instance séparée si le jeu en a besoin.
 */
(function exposeFeudalHorrorAudio(global) {
  "use strict";

  const AudioContextClass = global.AudioContext || global.webkitAudioContext;
  const EPSILON = 0.0001;
  const FOOTFALLS = Object.freeze({
    earth:   { frequency: 285, gain: 0.11,  type: "lowpass",  pitch: 98 },
    wood:    { frequency: 520, gain: 0.095, type: "bandpass", pitch: 165 },
    stone:   { frequency: 960, gain: 0.08,  type: "bandpass", pitch: 127 },
    tatami:  { frequency: 460, gain: 0.07,  type: "lowpass",  pitch: 84 },
    water:   { frequency: 870, gain: 0.09,  type: "bandpass", pitch: 115 },
    mud:     { frequency: 390, gain: 0.105, type: "lowpass",  pitch: 74 },
    metal:   { frequency: 1800, gain: 0.075, type: "bandpass", pitch: 217 },
    asphalt: { frequency: 780, gain: 0.08,  type: "lowpass",  pitch: 109 },
    tech:    { frequency: 2450, gain: 0.068, type: "bandpass", pitch: 264 },
  });
  // La simulation décide du moment des effets. Ces intervalles en secondes
  // limitent le cumul si plusieurs sources proches émettent le même signal.
  const WEATHER_INTERVAL = Object.freeze({
    gust: 1.2, rain: 1, thunder: 3, fire: 0.6, spirit: 1, data: 0.45, drip: 0.3, spark: 0.18,
  });
  const MUSIC_STATES = Object.freeze({
    title: {
      bpm: 72,
      melody: [69, null, 72, null, 64, null, 65, null, 69, null, 71, null, 64, null, null, null],
      pulseEvery: 16,
      pulseGain: 0.022,
      voice: "triangle",
      drone: [55, 82.41],
      droneGain: 0.018,
    },
    prologue: {
      bpm: 64,
      melody: [57, null, null, 60, null, null, 64, null, 62, null, null, 57, null, null, null, null],
      pulseEvery: 16,
      pulseGain: 0.016,
      voice: "triangle",
      drone: [43.65, 65.41],
      droneGain: 0.02,
    },
    travel: {
      bpm: 82,
      melody: [64, null, 67, 69, null, 72, null, 69, 67, null, 64, null, 62, null, null, null],
      pulseEvery: 8,
      pulseGain: 0.026,
      voice: "square",
      drone: [48.99, 73.42],
      droneGain: 0.017,
    },
    village: {
      bpm: 86,
      melody: [69, null, 72, null, 71, null, 69, null, 64, null, 65, null, 64, null, null, null, 69, null, 72, null, 76, null, 72, null, 71, null, 69, null, 65, null, 64, null],
      pulseEvery: 8,
      pulseGain: 0.04,
      voice: "square",
      drone: [55, 82.41],
      droneGain: 0.024,
    },
    interior: {
      bpm: 70,
      melody: [57, null, 60, null, null, 61, null, 57, null, null, 53, null, 55, null, null, null],
      pulseEvery: 16,
      pulseGain: 0.024,
      voice: "triangle",
      drone: [41.2, 61.74],
      droneGain: 0.028,
    },
    yomi: {
      bpm: 78,
      melody: [57, 58, null, 64, null, 61, 60, null, 57, null, 53, null, 58, null, null, null],
      pulseEvery: 8,
      pulseGain: 0.032,
      voice: "sawtooth",
      drone: [38.89, 58.27],
      droneGain: 0.032,
    },
    modern: {
      bpm: 92,
      melody: [57, null, 60, null, 64, 62, null, 57, null, 65, 64, null, 60, null, null, null],
      pulseEvery: 4,
      pulseGain: 0.042,
      voice: "triangle",
      drone: [43.65, 87.31],
      droneGain: 0.022,
    },
    cyber: {
      bpm: 108,
      melody: [45, 57, null, 58, 64, null, 61, 57, 45, null, 65, 64, 58, null, 57, null],
      pulseEvery: 2,
      pulseGain: 0.058,
      voice: "sawtooth",
      drone: [36.71, 73.42],
      droneGain: 0.034,
    },
    combat: {
      bpm: 112,
      melody: [57, null, 60, 64, 62, null, 60, null, 57, 60, null, 65, 64, null, 60, null],
      pulseEvery: 4,
      pulseGain: 0.064,
      voice: "square",
      drone: [48.99, 73.42],
      droneGain: 0.024,
    },
    boss: {
      bpm: 126,
      melody: [45, 52, 53, null, 45, 52, 57, 56, 45, 52, 53, 59, 57, null, 53, null],
      pulseEvery: 2,
      pulseGain: 0.085,
      voice: "sawtooth",
      drone: [36.71, 55],
      droneGain: 0.04,
    },
    purified: {
      bpm: 74,
      melody: [57, null, 60, null, 64, null, 69, null, 67, null, 64, null, 60, null, 57, null],
      pulseEvery: 16,
      pulseGain: 0.018,
      voice: "triangle",
      drone: [55, 82.41],
      droneGain: 0.014,
    },
  });

  // Phrases de deux mesures en demi-tons relatifs à la basse de la scène.
  // Elles restent reconnaissables quand la musique change à l'entrée du FPS.
  const ACT_THEMES = Object.freeze({
    1: { // Kai, appels dans la canopée
      phrase: [0, null, 7, 10, 12, null, 10, null, 7, null, 5, 7, 3, null, null, null],
      windHz: 920,
    },
    2: { // Shigure, tiges de bambou
      phrase: [12, 7, null, 8, 7, null, 5, null, 7, 5, null, 3, 1, null, 0, null],
      windHz: 1530,
    },
    3: { // Tsuru, réponse au fil de l'eau
      phrase: [0, null, null, 3, 5, null, 7, null, 10, null, null, 7, 5, null, 3, null],
      windHz: 610,
    },
    4: { // Kurokawa, cloches parmi les braises
      phrase: [7, null, 7, 8, null, 12, null, 7, 5, null, 5, 3, null, 1, 0, null],
      windHz: 380,
    },
    5: { // Château, cortège funèbre
      phrase: [0, null, 1, null, 0, null, -5, null, 0, 1, 7, null, 8, 7, 1, null],
      windHz: 220,
    },
    6: { // Métro de Tokyo, avertisseur à deux tons
      phrase: [7, 12, null, 7, 12, null, 10, null, 5, 10, null, 5, 10, 7, 5, null],
      windHz: 135,
    },
    7: { // Neo-Edo, séquence de relais
      phrase: [0, 12, 7, null, 1, 8, 5, 1, 0, 12, 7, 10, 8, null, 5, 1],
      windHz: 465,
    },
  });

  // Une mesure propre à chacun des neuf gardiens, entre l'appel de danger
  // et sa résolution. Le motif de l'acte reprend ensuite à la basse.
  const BOSS_PHRASES = Object.freeze({
    "giant-03-take-mori": [38, null, 38, 45, 50, null, 45, 38],
    "boss-14-maitre-shinobi-kumo": [57, 65, null, 64, 57, 62, null, 60],
    "giant-07-shiro-kabuto": [50, 45, 50, 45, 53, 45, 52, null],
    "boss-11-brigadier-engeki": [45, 45, 52, null, 57, 57, 60, 57],
    "06-daimyo-corrupted": [62, null, 60, 57, 56, null, 53, 52],
    "giant-10-yomi-no-kanrei": [38, 39, 38, null, 45, 46, 45, null],
    "new-modern-metro-colossus": [45, 50, 45, 50, 46, 51, 46, 51],
    "new-cyber-yomi-hacker": [64, null, 52, 65, null, 53, 67, 55],
    "new-cyber-shogun-zero": [45, 57, 53, 64, 62, 60, 57, 56],
  });

  function musicProfile(state, actOrder, bossId) {
    const base = MUSIC_STATES[state];
    const theme = ACT_THEMES[actOrder];
    if (!theme || state === "purified") return base;
    const combat = state === "combat" || state === "boss";
    const root = Math.round(69 + 12 * Math.log2(base.drone[0] / 440)) + (combat ? 24 : 36);
    const motif = theme.phrase.map((interval) => interval === null ? null : root + interval);
    // Le signal de danger reste immédiat, la réponse de l'acte vient ensuite.
    const cue = base.melody.slice();
    const bossPhrase = state === "boss" && BOSS_PHRASES[bossId];
    if (Array.isArray(bossPhrase)) cue.splice(4, bossPhrase.length, ...bossPhrase);
    const melody = combat ? cue.concat(motif) : motif.concat(cue);
    return { ...base, melody };
  }

  const WEAPON_AUDIO_FAMILIES = Object.freeze({
    katana: "blade",
    tachi: "blade",
    greatblade: "heavyBlade",
    axe: "heavyBlade",
    shortsword: "blade",
    shortblade: "blade",
    dagger: "blade",
    trainingblade: "wood",
    nunchaku: "wood",
    breaker: "metalTool",
    parryingtool: "metalTool",
    spear: "polearm",
    naginata: "polearm",
    polearm: "polearm",
    capture: "polearm",
    hammer: "heavy",
    heavy: "heavy",
    ritualstaff: "staff",
    staff: "staff",
    flexible: "chain",
    chain: "chain",
    kusarigama: "chain",
    bow: "bow",
    firearm: "firearm",
    throwing: "throwing",
    warfan: "fan",
    fan: "fan",
  });

  function weaponVoice(family, weaponFamily) {
    // Le bokutō et le jitte ont le même geste de lame courte, mais des matières différentes.
    for (const id of [weaponFamily, family]) {
      if (!id) continue;
      const key = String(id).toLowerCase().replace(/[\s_-]/g, "");
      if (Object.hasOwn(WEAPON_AUDIO_FAMILIES, key)) return WEAPON_AUDIO_FAMILIES[key];
    }
    return "blade";
  }

  function footfallProfile(surface) {
    const key = String(surface || "earth").toLowerCase();
    return Object.hasOwn(FOOTFALLS, key) ? FOOTFALLS[key] : FOOTFALLS.earth;
  }

  /** Limite une valeur numérique à une plage sûre. */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, Number(value) || 0));
  }

  /** Conversion MIDI vers Hertz, pratique pour les motifs mélodiques. */
  function midiToHz(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  class FeudalHorrorAudio {
    constructor(options = {}) {
      this.context = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.ambienceGain = null;
      this.compressor = null;
      this.noiseBuffer = null;

      this.supported = Boolean(AudioContextClass);
      this.unlocked = false;
      this.muted = this._readStoredMute();
      this.masterVolume = clamp(options.masterVolume ?? 0.72, 0, 1);
      this.musicVolume = clamp(options.musicVolume ?? 0.19, 0, 1);
      this.sfxVolume = clamp(options.sfxVolume ?? 0.72, 0, 1);
      this.ambienceVolume = clamp(options.ambienceVolume ?? 0.55, 0, 1);

      // État de la musique : le souhait de lecture est mémorisé même avant
      // l'autorisation audio du navigateur.
      this.musicWanted = options.music !== false;
      this.musicPlaying = false;
      this.musicTimer = null;
      this.musicStep = 0;
      this.nextMusicTime = 0;
      this.droneNodes = [];
      this.musicState = MUSIC_STATES[options.musicState] ? options.musicState : "title";
      this.actOrder = 0;
      this.bossId = null;
      this.indoors = false;
      this.score = musicProfile(this.musicState, this.actOrder);
      this.nextAmbienceTime = 0;
      this.ambienceStep = 0;
      this.musicIntensity = clamp(options.musicIntensity ?? 0.5, 0, 1);
      this._spatialNodes = new Set();
      this._weatherReadyAt = new Map();
      this._guardReadyAt = 0;
      this._echoReadyAt = 0;
      this._background = false;
      this._onVisibility = event => {
        this._background = event.type === "pagehide" || Boolean(global.document?.hidden);
        this._applyMasterVolume();
        // Certains navigateurs suspendent le contexte et exigent un nouveau geste.
        if (!this._background && this.unlocked && this.context?.state !== "running") {
          this.bindUnlockGestures();
        }
      };

      this._gestureHandler = () => {
        this.unlock().catch(() => {
          // Un échec ponctuel (onglet masqué, navigateur strict) n'empêche pas
          // une nouvelle tentative au geste suivant.
        });
      };
      this._gestureEventsBound = false;

      if (options.autoUnlock !== false) {
        this.bindUnlockGestures();
      }
    }

    /**
     * Prépare les bus audio lors du premier geste utilisateur seulement.
     * Retourne false sur un navigateur sans Web Audio au lieu de planter.
     */
    async unlock() {
      if (!this.supported) return false;

      this._ensureContext();
      if (this.context.state !== "running") {
        await this.context.resume();
      }

      this.unlocked = this.context.state === "running";
      if (!this.unlocked) return false;

      this.unbindUnlockGestures();
      this._applyMasterVolume(true);
      if (this.musicWanted) this._startMusicNow();
      return true;
    }

    /** Alias utile pour les écrans « Cliquer pour commencer ». */
    async init() {
      return this.unlock();
    }

    /** Alias qui déverrouille puis démarre explicitement la musique. */
    async begin() {
      this.musicWanted = true;
      return this.unlock();
    }

    /** Installe des écouteurs one-shot compatibles souris, tactile et clavier. */
    bindUnlockGestures() {
      if (this._gestureEventsBound || !global.document) return;
      this._gestureEventsBound = true;
      global.document.addEventListener("pointerdown", this._gestureHandler, {
        capture: true,
        passive: true,
      });
      global.document.addEventListener("touchstart", this._gestureHandler, {
        capture: true,
        passive: true,
      });
      global.document.addEventListener("keydown", this._gestureHandler, true);
    }

    unbindUnlockGestures() {
      if (!this._gestureEventsBound || !global.document) return;
      this._gestureEventsBound = false;
      global.document.removeEventListener("pointerdown", this._gestureHandler, true);
      global.document.removeEventListener("touchstart", this._gestureHandler, true);
      global.document.removeEventListener("keydown", this._gestureHandler, true);
    }

    /** Demande une musique discrète ; elle partira après déverrouillage. */
    startMusic() {
      this.musicWanted = true;
      if (!this.unlocked || !this.context) return false;
      this._startMusicNow();
      return true;
    }

    stopMusic() {
      this.musicWanted = false;
      this.musicPlaying = false;
      if (this.musicTimer !== null) {
        global.clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      this._stopDrone();
    }

    /** Coupe ou rétablit l'ensemble du mixage, avec une rampe anti-clic. */
    setMuted(shouldMute) {
      this.muted = Boolean(shouldMute);
      this._storeMute();
      this._applyMasterVolume();
      return this.muted;
    }

    toggleMute() {
      const muted = this.setMuted(!this.muted);
      if (this === global.gameAudio && typeof global.CustomEvent === "function") {
        global.dispatchEvent?.(new global.CustomEvent("yomi:mute-changed", { detail: { muted } }));
      }
      return muted;
    }

    isMuted() {
      return this.muted;
    }

    setMasterVolume(value) {
      this.masterVolume = clamp(value, 0, 1);
      this._applyMasterVolume();
    }

    setMusicVolume(value) {
      this.musicVolume = clamp(value, 0, 1);
      this._setBusVolume(this.musicGain, this.musicVolume);
    }

    setSfxVolume(value) {
      this.sfxVolume = clamp(value, 0, 1);
      this._setBusVolume(this.sfxGain, this.sfxVolume);
    }

    setAmbienceVolume(value) {
      this.ambienceVolume = clamp(value, 0, 1);
      this._setBusVolume(this.ambienceGain, this.ambienceVolume);
    }

    /**
     * Change la couleur musicale sans interrompre le gameplay.
     * Les notes déjà programmées finissent naturellement, puis le nouveau motif
     * démarre sur une grille propre.
     */
    setMusicState(state, options = {}) {
      const requested = String(state || "").toLowerCase();
      const nextState = MUSIC_STATES[requested] ? requested : "village";
      const nextIntensity = clamp(options.intensity ?? this.musicIntensity, 0, 1);
      const nextAct = nextState === "title" || nextState === "prologue"
        ? 0 : Number(options.actOrder ?? this.actOrder);
      const actOrder = ACT_THEMES[nextAct] ? nextAct : 0;
      const indoors = options.mode === "fps" || nextState === "interior";
      const bossId = nextState === "boss" ? options.bossId || null : null;
      const changed = nextState !== this.musicState || actOrder !== this.actOrder || bossId !== this.bossId;
      if (actOrder !== this.actOrder || indoors !== this.indoors) {
        this.nextAmbienceTime = 0;
        this.ambienceStep = 0;
      }
      this.indoors = indoors;
      this.actOrder = actOrder;
      this.bossId = bossId;
      this.musicState = nextState;
      this.musicIntensity = nextIntensity;
      if (!changed) return this.musicState;
      this.score = musicProfile(nextState, actOrder, bossId);
      if (!this.context || !this.musicPlaying) return this.musicState;

      this.musicStep = 0;
      this.nextMusicTime = this.context.currentTime + 0.12;
      this._stopDrone();
      this._startDrone();
      return this.musicState;
    }

    setMusicIntensity(value) {
      this.musicIntensity = clamp(value, 0, 1);
      return this.musicIntensity;
    }

    getMusicState() {
      return this.musicState;
    }

    /**
     * Point d'entrée générique. Les alias français/anglais rendent le branchement
     * depuis game.js moins fragile.
     */
    play(name, options) {
      const key = String(name || "").toLowerCase().replace(/[\s_-]/g, "");
      const sounds = {
        katana: () => this.playKatana(options),
        slash: () => this.playKatana(options),
        sabre: () => this.playKatana(options),
        shot: () => this.playShot(options),
        shoot: () => this.playShot(options),
        tir: () => this.playShot(options),
        impact: () => this.playImpact(options?.material || options, options),
        hit: () => this.playImpact(options?.material || options, options),
        playerhurt: () => this.playPlayerHurt(options),
        playerdamage: () => this.playPlayerHurt(options),
        hurtplayer: () => this.playPlayerHurt(options),
        zombie: () => this.playZombie(options),
        groan: () => this.playZombie(options),
        transition: () => this.playTransition(options?.to || options),
        modechange: () => this.playTransition(options?.to || options),
        pickup: () => this.playPickup(),
        collect: () => this.playPickup(),
        parry: () => this.playCombatCue("parry", options),
        perfectparry: () => this.playCombatCue("perfect-parry", options),
        guard: () => this.playCombatCue("guard", options),
        block: () => this.playCombatCue("block", options),
        guardbreak: () => this.playCombatCue("guard-break", options),
        riposte: () => this.playCombatCue("riposte", options),
        dodge: () => this.playCombatCue("dodge", options),
        checkpoint: () => this.playCombatCue("checkpoint", options),
        door: () => this.playCombatCue("door", options),
        footstep: () => this.playFootstep(options?.surface, options),
        landing: () => this.playLanding(options?.surface, options?.strength),
        weather: () => this.playWeather(options?.cue, options?.strength),
        duel: () => this.playDuel(options?.cue || options),
        victoire: () => this.playVictory(),
        victory: () => this.playVictory(),
        defaite: () => this.playDefeat(),
        defeat: () => this.playDefeat(),
        death: () => this.playDefeat(),
      };

      const sound = sounds[key];
      if (!sound) return false;
      sound();
      return true;
    }

    /** Alias explicite couramment utilisé dans les moteurs de jeu. */
    playSfx(name, options) {
      return this.play(name, options);
    }

    /**
     * Route une arme modulaire vers une signature sonore de famille.
     * Pour Akio, comboStep et heavy règlent le rythme. Une riposte remplace
     * le son du coup normal pour ne pas empiler deux attaques.
     */
    playWeapon(family = "katana", phase = "swing", options = {}) {
      if (!this._canPlay()) return false;
      const audioFamily = weaponVoice(family, options.weaponFamily);
      const action = String(phase || "swing").toLowerCase();
      if (action === "impact") return this.playImpact(options.material || "flesh", options);
      if (options.riposte || action === "riposte") return this.playCombatCue("riposte", { ...options, family });
      if (audioFamily === "firearm") return this.playShot(options);

      const now = this.context.currentTime;
      const destination = this._createSfxDestination(options);
      // Le retour de lame est court et aigu, le troisième coup appuie plus bas.
      const heavy = action === "heavy" || options.heavy;
      const timeScale = heavy ? 1.48 : options.comboStep === 3 ? 1.16 : options.comboStep === 2 ? 0.88 : 1;
      const pitch = (0.96 + 0.08 * Math.random()) * (family === "shortBlade" ? 1.18 : 1) / Math.sqrt(timeScale);
      const light = action === "light" && !heavy;
      const backhand = light && options.comboStep === 2;
      const finish = light && options.comboStep === 3;
      const contact = clamp(options.activeAt ?? 0.12, 0.055, 0.24);
      const pan = light ? (backhand ? 0.23 : finish ? -0.07 : -0.19) : undefined;
      // La manche part dès la commande. Le tranchant la suit avant le contact,
      // dont le son reste réservé à playImpact lorsqu'une cible est touchée.
      if (light) {
        this._noiseBurst({ destination, start: now, pan: -pan, type: "bandpass", q: 0.8,
          frequency: (backhand ? 1130 : 510) * pitch, endFrequency: (finish ? 920 : 1860) * pitch,
          duration: contact + 0.053, attack: 0.014, hold: contact * 0.26, gain: 0.095 });
      }
      const accent = light ? now + contact * (backhand ? 0.56 : finish ? 0.82 : 0.7) : now;
      const tone = ({ frequency, endFrequency = frequency, duration, delay = 0, ...voice }) =>
        this._tone({ destination, start: accent + delay * timeScale, pan, ...voice, duration: duration * timeScale,
          frequency: frequency * pitch, endFrequency: endFrequency * pitch });
      const noise = ({ frequency, endFrequency, duration, ...voice }) =>
        this._noiseBurst({ destination, start: accent, pan, ...voice, frequency: frequency * pitch,
          endFrequency: endFrequency && endFrequency * pitch, duration: duration * timeScale });

      if (audioFamily === "blade") {
        noise({ duration: 0.15, gain: 0.16, type: "highpass", frequency: 1250, q: 1.15 });
        noise({ duration: 0.19, gain: 0.14, type: "bandpass", frequency: 940, endFrequency: 370,
          attack: 0.019, hold: 0.008, q: 0.8 });
        tone({ frequency: backhand ? 890 : 1680, endFrequency: backhand ? 1870 : 560,
          duration: 0.13, gain: 0.14, type: "triangle" });
        tone({ delay: 0.015, frequency: 2380, endFrequency: 1100, duration: 0.09, gain: 0.049, type: "sine" });
        if (heavy) tone({ delay: 0.032, frequency: 220, endFrequency: 79, duration: 0.17, gain: 0.14, type: "sine" });
      } else if (audioFamily === "bow") {
        tone({ frequency: 185, endFrequency: 112, duration: 0.18, gain: 0.16, type: "triangle" });
        tone({ frequency: 760, endFrequency: 310, duration: 0.11, gain: 0.08, type: "square" });
        noise({ duration: 0.2, gain: 0.07, type: "highpass", frequency: 1450, q: 1.1 });
      } else if (audioFamily === "throwing") {
        tone({ frequency: 1450, endFrequency: 520, duration: 0.17, gain: 0.11, type: "sine" });
        noise({ duration: 0.14, gain: 0.09, type: "highpass", frequency: 1100, q: 1.6 });
      } else if (audioFamily === "chain") {
        [0, 0.035, 0.072].forEach((delay, index) => {
          tone({
            delay,
            frequency: 980 + index * 420,
            endFrequency: 620 + index * 190,
            duration: 0.1,
            gain: (light ? 0.115 : 0.08) - index * 0.012,
            type: "triangle",
          });
        });
        noise({ duration: 0.24, gain: 0.12, type: "bandpass", frequency: 1250, q: 2.4 });
      } else if (audioFamily === "heavy" || audioFamily === "heavyBlade") {
        tone({ frequency: 125, endFrequency: 44, duration: 0.34, gain: light ? 0.172 : 0.23, type: "triangle" });
        noise({ duration: 0.3, gain: light ? 0.19 : 0.25, type: "lowpass", frequency: 620, q: 0.7 });
        if (audioFamily === "heavyBlade") {
          tone({ frequency: 980, endFrequency: 310, duration: 0.21, gain: 0.1, type: "sawtooth" });
        }
      } else if (audioFamily === "wood" || audioFamily === "staff" || audioFamily === "polearm") {
        noise({ duration: 0.22, gain: 0.18, type: "bandpass", frequency: audioFamily === "wood" ? 540 : 820, q: 1.2 });
        tone({ frequency: audioFamily === "polearm" ? 680 : 310, endFrequency: 125, duration: 0.2, gain: 0.12, type: "triangle" });
      } else if (audioFamily === "metalTool") {
        tone({ frequency: 1720, endFrequency: 840, duration: 0.16, gain: 0.16, type: "triangle" });
        noise({ duration: 0.08, gain: 0.12, type: "highpass", frequency: 1280, q: 1.4 });
      } else if (audioFamily === "fan") {
        noise({ duration: 0.25, gain: 0.19, type: "highpass", frequency: 940, q: 0.8 });
        tone({ frequency: 720, endFrequency: 240, duration: 0.18, gain: 0.07, type: "sine" });
      }
      if (finish) {
        tone({ delay: 0.036, frequency: 193, endFrequency: 76, duration: 0.14,
          gain: 0.092, pan: 0.085, type: "sine" });
      }
      return true;
    }

    // Le moteur lance chaque phase au changement de pose. Une interruption
    // après le rangement ne doit jamais programmer le son de l'arme suivante.
    playWeaponSwap(phase, options = {}) {
      if (phase !== "stow" && phase !== "draw") return false;
      return this.playCombatCue(phase, options);
    }

    playSpatial(name, options = {}) {
      return this.play(name, options);
    }

    playFootstep(surface = "earth", options = {}) {
      return this._footfall(surface, 1, false, options);
    }

    playLanding(surface = "earth", strength = 1) {
      return this._footfall(surface, clamp(strength, 0, 1), true);
    }

    _footfall(surface, strength, landing, options) {
      if (!this._canPlay() || !strength) return false;
      const now = this.context.currentTime;
      const destination = this._createSfxDestination(options);
      const material = String(surface || "earth").toLowerCase();
      const profile = footfallProfile(material);
      const pitch = 0.94 + Math.random() * 0.12;
      const wet = material === "water";
      // Attaque de la semelle, suivie du poids du corps. Une réception forte
      // fait résonner le support plus longtemps et dans un registre plus bas.
      this._noiseBurst({
        start: now, destination, type: profile.type, q: 0.8,
        frequency: profile.frequency * pitch, gain: profile.gain * strength * (landing ? 2 : 1),
        duration: (wet ? 0.22 : 0.11) * (landing ? 1.6 : 1),
      });
      this._tone({
        start: now + 0.008, destination, type: "sine", attack: 0.004,
        frequency: profile.pitch * pitch, endFrequency: profile.pitch * (landing ? 0.64 - strength * 0.23 : 0.64),
        duration: landing ? 0.125 + strength * 0.115 : 0.107, gain: strength * (landing ? 0.15 : 0.045),
      });
      // Au-delà d'un petit ressaut, le second appui déplace le sol ou l'eau.
      if (landing && strength > 0.5) {
        const recoil = (strength - 0.5) * 2;
        const start = now + (0.048 + 0.035 * recoil) * pitch;
        this._noiseBurst({ start, destination, type: "bandpass", frequency: profile.frequency * (wet ? 2 : 1.35),
          endFrequency: profile.frequency * 0.69, attack: 0.012, duration: wet ? 0.26 : 0.14,
          gain: profile.gain * recoil * (wet ? 1.7 : 1.2) });
        this._tone({ start, destination, type: "sine", frequency: profile.pitch * pitch * 1.16,
          endFrequency: profile.pitch * 0.73, duration: 0.14, gain: 0.058 * recoil });
      }
      if (wet) {
        this._tone({ start: now + 0.038, destination, type: "sine", frequency: 370 * pitch,
          endFrequency: 860 * pitch, duration: 0.09, gain: strength * (landing ? 0.047 : 0.023) });
      } else if (material === "mud") {
        // Décollement humide de la semelle, plus tardif après un saut.
        this._noiseBurst({ start: now + (landing ? 0.13 : 0.055), destination, type: "bandpass",
          frequency: 270 * pitch, endFrequency: 1270 * pitch, q: 2.8,
          attack: 0.031, duration: 0.135, gain: strength * 0.063 });
      } else if (landing && ["wood", "metal", "tech"].includes(material)) {
        this._tone({ start: now + 0.014, destination, type: "sine", frequency: profile.pitch * 3.28,
          duration: material === "wood" ? 0.12 : 0.39, gain: 0.039 * strength });
      }
      return true;
    }

    /** Bruits ponctuels sur le bus d'ambiance, sans horloge supplémentaire. */
    playWeather(cue, strength = 1, position = {}) {
      const level = clamp(strength, 0, 1) * (1 - 0.32 * this.musicIntensity);
      if (!this._canPlay(this.ambienceVolume) || !level
          || typeof cue !== "string" || !Object.hasOwn(WEATHER_INTERVAL, cue)) return false;
      const now = this.context.currentTime;
      if ((this._weatherReadyAt.get(cue) || 0) > now) return false;
      this._weatherReadyAt.set(cue, now + WEATHER_INTERVAL[cue]);

      const destination = cue === "rain" && this.roomResponse ? this.roomResponse.rain : this.ambienceGain;
      const localized = Number.isFinite(position.pan);
      const pan = localized ? clamp(position.pan, -1, 1) : Math.random() * 1.2 - 0.6;
      const echoPan = localized ? pan * 0.58 : -pan;
      const pitch = 0.91 + Math.random() * 0.18;
      const noise = (delay, frequency, duration, gain, options = {}) =>
        this._noiseBurst({ start: now + delay, destination, pan, frequency: frequency * pitch,
          duration, gain: gain * level, ...options });
      const ring = (delay, frequency, endFrequency, duration, gain, options = {}) =>
        this._tone({ start: now + delay, destination, pan, frequency, endFrequency,
          type: "sine", duration, gain: gain * level, ...options });
      switch (cue) {
        case "gust": {
          // La frondaison répond au passage du front de vent.
          const side = localized ? pan : pan < 0 ? -0.62 : 0.62;
          noise(0, 240, 2.1, 0.24, { pan: side, endFrequency: 470, attack: 0.47, hold: 0.29 });
          noise(0.35, 930, 1.66, 0.088, { pan: -side, endFrequency: 490, attack: 0.4, hold: 0.2 });
          break;
        }
        case "rain":
          noise(0, 1280, 2.12, 0.08, { pan: -0.53, attack: 0.22, hold: 1.22 });
          noise(0, 2240, 2.1, 0.058, { pan: 0.53, attack: 0.25, hold: 1.21 });
          for (let i = 0; i < 6; i++) {
            noise(i * 0.29 + Math.random() * 0.21, 820 + Math.random() * 2500, 0.063,
              0.046 + Math.random() * 0.044, { pan: Math.random() * 1.5 - 0.75, q: 2.9 });
          }
          break;
        case "thunder":
          // L'éclair et le retard du tonnerre sont pilotés par la scène.
          noise(0, 410, 0.69, 0.38, { type: "lowpass", endFrequency: 160, attack: 0.045 });
          noise(0.06, 135, 2.42, 0.69, { endFrequency: 55, attack: 0.14, hold: 0.35, pan: 0 });
          noise(0.54, 185, 2.4, 0.45, { type: "lowpass", attack: 0.32, hold: 0.26, pan: echoPan });
          break;
        case "fire":
          noise(0, 290, 1.38, 0.2, { attack: 0.19, hold: 0.54 });
          for (let i = 0; i < 4; i++) {
            noise(i * 0.22 + Math.random() * 0.16, 1100 + Math.random() * 2100,
              0.035 + Math.random() * 0.055, 0.07 + Math.random() * 0.05, { attack: 0.002 });
          }
          break;
        case "spirit":
          noise(0, 530, 1.42, 0.14, { endFrequency: 1250, attack: 0.37, q: 3, hold: 0.12 });
          ring(0.14, 287, 294, 1.27, 0.033, { pan: echoPan, attack: 0.39 });
          ring(0.31, 447, 435, 1.11, 0.016, { attack: 0.32 });
          break;
        case "data": {
          const base = Math.random() < 0.5 ? 554 : 740;
          ring(0, base, base, 0.115, 0.053, { type: "triangle" });
          ring(0.089, base * 1.5, base * 1.5, 0.14, 0.04, { pan: echoPan });
          ring(0.24, base, base, 0.16, 0.015);
          break;
        }
        case "drip":
          noise(0, 1480, 0.065, 0.061);
          ring(0.01, 470 * pitch, 1130 * pitch, 0.105, 0.053, { attack: 0.003 });
          ring(0.124, 480 * pitch, 1080 * pitch, 0.18, 0.012, { pan: echoPan });
          break;
        case "spark":
          noise(0, 3650, 0.065, 0.13, { attack: 0.001 });
          noise(0.03 + Math.random() * 0.05, 2380, 0.105, 0.079, { attack: 0.002 });
          ring(0, 1840 * pitch, 390, 0.055, 0.021, { type: "triangle" });
          break;
      }
      return true;
    }

    /** Le coup de tambour appelle au duel. La cloche donne l'issue. */
    playDuel(cue) {
      if (!this._canPlay() || !["start", "won", "lost"].includes(cue)) return false;
      const now = this.context.currentTime;
      const destination = this.sfxGain;
      const drum = cue === "start";
      const duration = drum ? 0.37 : 0.86;
      const notes = { start: [45, 52], won: [62, 69, 74], lost: [55, 50] };
      notes[cue].forEach((note, i) => {
        const start = now + i * (cue === "won" ? 0.113 : 0.213);
        const root = midiToHz(note);
        this._noiseBurst({ start, destination, frequency: drum ? 470 : 1320, duration: 0.1, gain: 0.12 });
        this._tone({ start, destination, type: "sine", frequency: root * (drum ? 1.48 : 1),
          endFrequency: root * (drum ? 0.55 : 1), duration, gain: drum ? 0.21 : 0.12 });
        this._tone({ start, destination, type: "sine", frequency: root * (drum ? 2.1 : 2.73),
          duration: duration * 0.54, gain: 0.04 });
      });
      return true;
    }

    playCombatCue(cue = "parry", options = {}) {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const key = String(cue || "parry").toLowerCase();
      if (key === "guard") {
        if (now < this._guardReadyAt) return false;
        this._guardReadyAt = now + 0.1;
      }
      const destination = this._createSfxDestination(options);
      if (key === "checkpoint") {
        [57, 64, 69, 72].forEach((note, index) => {
          this._tone({
            frequency: midiToHz(note),
            start: now + index * 0.07,
            duration: 0.28,
            gain: 0.105,
            type: "triangle",
            destination,
          });
        });
      } else if (key === "door") {
        this._noiseBurst({
          start: now,
          duration: 0.38,
          gain: 0.13,
          type: "bandpass",
          frequency: 260,
          q: 2.1,
          destination,
        });
        this._tone({
          frequency: 92,
          endFrequency: 48,
          start: now,
          duration: 0.34,
          gain: 0.11,
          type: "triangle",
          destination,
        });
      } else if (key === "boss-intro") {
        [0, 0.16, 0.34].forEach((delay, index) => {
          this._tone({
            frequency: 92 - index * 11,
            endFrequency: 42,
            start: now + delay,
            duration: 0.34,
            gain: 0.2 + index * 0.025,
            type: "sine",
            destination,
          });
          this._noiseBurst({
            start: now + delay,
            duration: 0.12,
            gain: 0.1 + index * 0.018,
            type: "lowpass",
            frequency: 420,
            q: 0.75,
            destination,
          });
        });
      } else return this._playStance(key, now, destination, options);
      return true;
    }

    _playStance(key, now, destination, options) {
      const family = weaponVoice(options.family, options.weaponFamily);
      const wooden = family === "wood" || family === "staff" || family === "polearm";
      const heavy = family === "heavy" || family === "heavyBlade";
      const pitch = 0.96 + 0.08 * Math.random();
      const ring = (wooden ? 480 : heavy ? 695 : family === "chain" ? 1440 : 1060) * pitch;
      const spirit = options.material === "spirit";
      const tone = (delay, frequency, endFrequency, duration, gain, voice) =>
        this._tone({ start: now + delay, destination, type: "sine", attack: 0.002,
          frequency, endFrequency, duration, gain, ...voice });
      const sweep = (delay, frequency, endFrequency, duration, gain, voice) =>
        this._noiseBurst({ start: now + delay, destination, type: "bandpass", q: 0.85,
          frequency: frequency * pitch, endFrequency: endFrequency * pitch, duration, gain, ...voice });

      switch (key) {
        case "stow":
        case "draw": {
          const draw = key === "draw";
          // La butée ferme le geste à la ceinture ou le déclenche au dégainage.
          const latch = draw ? 0 : 0.102;
          const tip = draw ? 0.105 : 0;
          const low = heavy ? 142 : wooden ? 318 : 425;
          const high = wooden ? 850 : family === "heavy" ? 530 : 2480;
          sweep(draw ? 0.014 : 0, draw ? low : high, draw ? high : low, 0.132,
            wooden || heavy ? 0.139 : 0.097, { attack: 0.027, hold: 0.022, pan: draw ? 0.11 : -0.11 });
          tone(latch, low * pitch, low * 0.48, 0.085, family === "heavy" ? 0.13 : 0.112,
            { type: "triangle", pan: -0.17 });
          if (family === "chain") {
            // Les maillons se déploient du plus lourd au plus léger.
            for (let i = 0; i < 3; i++) {
              const link = ring * (0.76 + 0.31 * (draw ? i : 2 - i));
              tone(0.026 + i * 0.039, link, link * 0.92, 0.084, draw ? 0.056 : 0.044,
                { pan: 0.13, resonant: true });
            }
          } else if (family === "fan") {
            const ribs = options.weaponId === "tessen-ouvert" ? 2 : 1;
            for (let i = 0; i < ribs; i++) {
              sweep(0.044 + i * 0.024, 3200, 980, 0.058, 0.124, { pan: 0.13 });
            }
            if (draw) tone(tip, 846 * pitch, 566, 0.094, 0.079, { pan: 0.13, resonant: true });
          } else if (wooden || family === "heavy") {
            tone(tip, low * 1.65 * pitch, low * 0.92, 0.092, 0.094, { pan: 0.13 });
            if (family === "polearm" || options.weaponFamily === "ritualStaff") {
              tone(tip, ring * 2.71, ring * 2.66, 0.105, 0.04, { pan: 0.13, resonant: true });
            }
          } else {
            const edge = ring * (family === "metalTool" ? 1.64 : options.family === "shortBlade" ? 1.28 : 1);
            tone(0.034, draw ? edge : edge * 1.4, draw ? edge * 1.4 : edge, 0.132, 0.072, { pan: 0.13 });
            tone(tip, edge * 1.83, edge * 1.81, 0.106, 0.054, { pan: 0.13, resonant: true });
          }
          break;
        }
        case "guard":
          // La manche précède le cliquetis de la garde. Aucun choc avant le contact.
          sweep(0, 490, 1510, 0.12, 0.087, { attack: 0.018, hold: 0.011 });
          tone(0.034, ring, ring * 0.88, 0.09, 0.065, { type: "triangle", resonant: true });
          tone(0.052, ring * 1.74, ring * 1.62, 0.085, 0.026);
          break;
        case "dodge": {
          const ground = footfallProfile(options.surface);
          // Poussée au sol, déplacement d'air, freinage à la fin de l'esquive.
          tone(0, ground.pitch * pitch * 1.35, ground.pitch * 0.69, 0.123, 0.092);
          sweep(0.006, 690, 2210, 0.165, 0.13, { attack: 0.024, hold: 0.013, pan: -0.14 });
          sweep(0.079, 1550, 320, 0.185, 0.14, { attack: 0.021, hold: 0.02, pan: 0.14 });
          sweep(0.226, ground.frequency * 1.4, ground.frequency, 0.115, ground.gain, { type: ground.type });
          break;
        }
        case "block":
          sweep(0, spirit ? 1600 : 940, 530, 0.085, 0.17);
          tone(0, 212 * pitch, 91, 0.139, 0.14, { type: "triangle" });
          tone(0.006, ring * 0.88, ring * (spirit ? 1.6 : 0.82), spirit ? 0.23 : 0.15, 0.106,
            { resonant: !wooden });
          tone(0.012, ring * 1.55, ring * 1.53, 0.119, 0.067);
          break;
        case "guard-break":
          // Le joueur entend aussi sa blessure sur ce même temps.
          sweep(0, 2180, 350, 0.165, 0.16);
          tone(0.018, ring, ring * 0.31, 0.17, 0.104, { type: "triangle" });
          tone(0.082, ring * 0.57, 134, 0.194, 0.094);
          tone(0.151, 188 * pitch, 63, 0.247, 0.15, { type: "triangle" });
          break;
        case "parry":
        case "perfect-parry":
          // Deux partiels inharmoniques identifient la parade, même en mono.
          sweep(0, 2760, 1310, 0.075, 0.19);
          tone(0, 348 * pitch, 142, 0.118, 0.13);
          tone(0.004, ring, ring * 0.99, 0.36, 0.13, { resonant: true });
          tone(0.008, ring * 1.82, ring * (spirit ? 2.45 : 1.8), 0.28, 0.083);
          tone(0.048, 1479, 1480, 0.32, 0.067, { attack: 0.008, resonant: true });
          if (this.indoors) tone(0.096, ring, ring * 0.98, 0.31, 0.028, { pan: -0.21 });
          break;
        case "riposte":
          // La riposte reprend le dernier partiel de la parade et le tranche.
          tone(0, 1480, 1976, 0.108, 0.109);
          sweep(0.009, 2320, 420, 0.163, 0.195, { attack: 0.019, hold: 0.009 });
          tone(0.039, ring * 1.37, ring * 0.4, 0.179, 0.138, { type: "triangle" });
          tone(0.048, heavy ? 148 : 223, 73, 0.215, 0.127);
          break;
        default: return false;
      }
      return true;
    }

    /** Sifflement métallique bref d'un katana. */
    playKatana(options = {}) {
      return this.playWeapon("katana", "swing", options);
    }

    /** Détonation sèche, pensée comme un teppō à mèche plutôt qu'une arme moderne. */
    playShot(options = {}) {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const destination = this._createSfxDestination(options);
      this._noiseBurst({
        start: now,
        duration: 0.24,
        gain: 0.66,
        type: "lowpass",
        frequency: 1450,
        q: 0.5,
        destination,
      });
      this._noiseBurst({
        start: now + 0.018,
        duration: 0.48,
        gain: 0.13,
        type: "bandpass",
        frequency: 520,
        q: 0.75,
        destination,
      });
      this._tone({
        frequency: 115,
        endFrequency: 42,
        start: now,
        duration: 0.22,
        gain: 0.3,
        type: "sine",
        destination,
      });
      return true;
    }

    /** Impact distinct pour la chair, l'armure ou une entité spirituelle. */
    playImpact(material = "flesh", options = {}) {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const requestedMaterial =
        typeof material === "object" ? material?.material : material;
      const spatialOptions = typeof material === "object" ? material : options;
      const destination = this._createSfxDestination(spatialOptions);
      const impactMaterial = ["armor", "spirit"].includes(
        String(requestedMaterial || "flesh").toLowerCase()
      )
        ? String(requestedMaterial).toLowerCase()
        : "flesh";

      if (impactMaterial === "armor") {
        this._tone({
          frequency: 1820,
          endFrequency: 930,
          start: now,
          duration: 0.18,
          gain: 0.21,
          type: "triangle",
          destination,
        });
        this._tone({
          frequency: 2740,
          endFrequency: 1560,
          start: now + 0.008,
          duration: 0.12,
          gain: 0.1,
          type: "sine",
          destination,
        });
        this._noiseBurst({
          start: now,
          duration: 0.075,
          gain: 0.17,
          type: "highpass",
          frequency: 1320,
          q: 1.4,
          destination,
        });
        return true;
      }

      if (impactMaterial === "spirit") {
        this._tone({
          frequency: 920,
          endFrequency: 430,
          start: now,
          duration: 0.28,
          gain: 0.14,
          type: "sine",
          destination,
          attack: 0.018,
        });
        this._tone({
          frequency: 1380,
          endFrequency: 690,
          start: now + 0.025,
          duration: 0.34,
          gain: 0.08,
          type: "triangle",
          destination,
          attack: 0.03,
        });
        this._noiseBurst({
          start: now,
          duration: 0.3,
          gain: 0.1,
          type: "bandpass",
          frequency: 1180,
          q: 3.8,
          attack: 0.02,
          destination,
        });
        return true;
      }

      this._tone({
        frequency: 145,
        endFrequency: 58,
        start: now,
        duration: 0.13,
        gain: 0.28,
        type: "triangle",
        destination,
      });
      this._noiseBurst({
        start: now,
        duration: 0.1,
        gain: 0.24,
        type: "lowpass",
        frequency: 780,
        q: 0.8,
        destination,
      });
      return true;
    }

    /** Réaction synthétique courte lorsque le samouraï subit des dégâts. */
    playPlayerHurt(options = {}) {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const destination = this._createSfxDestination(options);
      this._tone({
        frequency: 132,
        endFrequency: 76,
        start: now,
        duration: 0.24,
        gain: 0.2,
        type: "sawtooth",
        destination,
        attack: 0.018,
      });
      this._tone({
        frequency: 82,
        endFrequency: 48,
        start: now + 0.025,
        duration: 0.3,
        gain: 0.17,
        type: "triangle",
        destination,
        attack: 0.025,
      });
      this._noiseBurst({
        start: now,
        duration: 0.2,
        gain: 0.11,
        type: "bandpass",
        frequency: 360,
        q: 1.9,
        attack: 0.018,
        destination,
      });
      return true;
    }

    /** Gémissement synthétique avec une légère variation à chaque appel. */
    playZombie(options = {}) {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const destination = this._createSfxDestination(options);
      const variation = 0.88 + Math.random() * 0.24;
      const duration = 0.66 + Math.random() * 0.24;

      this._tone({
        frequency: 105 * variation,
        endFrequency: 68 * variation,
        start: now,
        duration,
        gain: 0.21,
        type: "sawtooth",
        destination,
        attack: 0.075,
      });
      this._tone({
        frequency: 164 * variation,
        endFrequency: 118 * variation,
        start: now + 0.04,
        duration: duration * 0.88,
        gain: 0.105,
        type: "square",
        destination,
        attack: 0.11,
      });
      this._noiseBurst({
        start: now + 0.02,
        duration: duration,
        gain: 0.075,
        type: "bandpass",
        frequency: 430 * variation,
        q: 3.6,
        attack: 0.09,
        destination,
      });
      return true;
    }

    /** Balayage sonore indiquant clairement le passage 2D <-> FPS. */
    playTransition(targetMode = "fps") {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const toFps = String(targetMode).toLowerCase() !== "2d";
      const notes = toFps ? [330, 440, 660] : [660, 440, 330];

      notes.forEach((frequency, index) => {
        this._tone({
          frequency,
          endFrequency: frequency * (toFps ? 1.12 : 0.88),
          start: now + index * 0.065,
          duration: 0.18,
          gain: 0.115 - index * 0.018,
          type: index === 1 ? "square" : "triangle",
          destination: this.sfxGain,
        });
      });
      this._noiseBurst({
        start: now,
        duration: 0.24,
        gain: 0.075,
        type: "bandpass",
        frequency: toFps ? 1250 : 720,
        q: 1.3,
      });
      return true;
    }

    playEscort(phase, options) {
      if (!["warning", "aid", "safe"].includes(phase)) return false;
      return this.playObjectiveCue("escort-" + phase, options);
    }

    /** Son de l'objet activé ou du rappel des échos à l'autel. */
    playObjectiveCue(cue, options = {}) {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      const tone = (delay, frequency, endFrequency, duration, gain, type = "sine", pan) =>
        this._tone({ start: now + delay, frequency, endFrequency, duration,
          gain, type, pan, destination: this.sfxGain });
      const noise = (delay, frequency, duration, gain, voice) =>
        this._noiseBurst({ start: now + delay, frequency, duration, gain, destination: this.sfxGain, ...voice });
      // Trajet du choc dans l'espace stéréo, du point de rupture au relais.
      const pan = options.pan ?? 0.45;
      switch (cue) {
        case "passage":
          noise(0, 245, 0.74, 0.16, { endFrequency: 80, attack: 0.09, pan });
          noise(0.06, 1700, 0.46, 0.075, { endFrequency: 510, pan });
          tone(0.53, 114, 55, 0.22, 0.14, "triangle", pan);
          break;
        case "warning-trap":
          // Les cliquets se rapprochent avant le départ du piège.
          for (const delay of [0, 0.17, 0.28]) {
            noise(delay, 3760, 0.061, 0.19, { endFrequency: 940, pan });
            tone(delay, 965, 692, 0.094, 0.086, "triangle", pan);
          }
          break;
        case "escape-trap":
          noise(0, 1860, 0.27, 0.11, { endFrequency: 83, pan });
          tone(0.12, 340, 92, 0.14, 0.16, "triangle", pan);
          tone(0.23, 1405, 1398, 0.47, 0.047, "sine", pan);
          break;
        case "trade-buy":
          for (const [t, f] of [[0, 3290], [0.063, 4200], [0.146, 2560]]) {
            noise(t, 2640, 0.03, 0.104, { pan });
            tone(t, f, f * 0.96, 0.16, 0.036, "sine", pan);
          }
          noise(0.17, 316, 0.14, 0.079, { pan });
          break;
        case "trade-sale":
          noise(0, 950, 0.11, 0.098, { endFrequency: 145, pan });
          for (const f of [971, 2422, 3912]) tone(0.069, f, f * 0.996, 0.56, 0.047, "sine", pan);
          break;
        case "trade-alliance":
          for (const dir of [-1, 1]) {
            const t = dir > 0 ? 0.32 : 0;
            noise(t, 590, 0.18, 0.092, { endFrequency: 176, pan: dir * 0.5 });
            for (const f of [708, 1520, 2893]) tone(t + 0.05, f, f * 0.991, 0.9, 0.045, "sine", dir * 0.5);
          }
          break;
        case "guard-torn":
          noise(0, 2630, 0.178, 0.22, { endFrequency: 364, pan });
          tone(0.026, 630, 163, 0.15, 0.13, "triangle", pan);
          noise(0.088, 4650, 0.095, 0.086, { endFrequency: 553, pan });
          break;
        case "wall-stun":
          tone(0, 138, 39, 0.32, 0.25, "triangle", pan);
          noise(0, 316, 0.21, 0.2, { endFrequency: 87, pan });
          noise(0.061, 1480, 0.23, 0.102, { endFrequency: 350, pan });
          break;
        case "fronds":
          noise(0, 3560, 0.16, 0.066, { endFrequency: 1200, attack: 0.044, pan });
          noise(0.068, 5030, 0.23, 0.043, { endFrequency: 1825, pan });
          tone(0.17, 1440, 2060, 0.057, 0.025, "sine", pan);
          break;
        case "ascent":
          // La roue porte la charge puis la chaîne accroche le cran suivant.
          noise(0, 115, 0.82, 0.16, { endFrequency: 330, attack: 0.08, pan });
          for (let n = 0; n < 5; n++) {
            noise(n * 0.117, 1770, 0.09, 0.068, { endFrequency: 410, pan });
          }
          tone(0.61, 171, 53, 0.18, 0.12, "triangle", pan);
          break;
        case "mechanism":
          noise(0, 680, 0.21, 0.104, { endFrequency: 135, pan });
          noise(0.128, 2480, 0.077, 0.128, { endFrequency: 680, pan });
          tone(0.135, 465, 304, 0.1, 0.059, "triangle", pan);
          break;
        case "height-vault":
          noise(0, 225, 0.33, 0.145, { endFrequency: 91, pan });
          for (const f of [744, 1735, 2837]) tone(0.19, f, f * 0.99, 0.87, 0.031, "sine", pan);
          break;
        case "convoy-arrival":
        case "convoy-leave": {
          const leaving = cue === "convoy-leave";
          for (let i = 0; i < 3; i++) {
            const delay = i * (leaving ? 0.129 : 0.175);
            const gain = (leaving ? 3 - i : i + 1) * 0.011;
            if (i !== 1) noise(delay, 870, 0.105, 2 * gain, { endFrequency: 180, pan });
            for (const f of [1320, 3734]) tone(delay + 0.042, f, f * 0.98, 0.28, gain, "sine", pan);
          }
          if (leaving) noise(0.36, 740, 0.48, 0.097, { attack: 0.075, endFrequency: 82, pan });
          break;
        }
        case "hatch":
          noise(0, 580, 0.38, 0.11, { endFrequency: 130, attack: 0.041, pan });
          tone(0.06, 405, 163, 0.28, 0.031, "triangle", pan);
          noise(0.29, 320, 0.16, 0.17, { endFrequency: 85, pan });
          break;
        case "vault-open":
          for (let i = 0; i < 3; i++) {
            noise(i * 0.09, 1780, 0.097, 0.076, { endFrequency: 230, pan: i * 0.4 - 0.4 });
          }
          noise(0.25, 122, 0.61, 0.16, { endFrequency: 590, attack: 0.15 });
          tone(0.71, 154, 53, 0.3, 0.12, "triangle");
          break;
        case "boss-counter":
          // La tension métallique monte avant la réponse du boss.
          noise(0, 420, 0.21, 0.14, { endFrequency: 3560, attack: 0.073, pan });
          tone(0.06, 170, 785, 0.19, 0.071, "triangle", pan);
          tone(0.196, 1630, 1420, 0.22, 0.052, "sine", pan);
          break;
        case "body-fall":
          noise(0, 1520, 0.23, 0.12, { endFrequency: 280, pan });
          tone(0.018, 146, 43, 0.21, 0.17, "sine", pan);
          noise(0.076, 342, 0.32, 0.17, { endFrequency: 78, pan });
          break;
        case "duo-call":
          noise(0, 2400, 0.13, 0.11, { endFrequency: 570, pan });
          tone(0.013, 650, 540, 0.16, 0.064, "triangle", pan);
          noise(0.15, 3500, 0.23, 0.082, { endFrequency: 790, pan: -pan });
          tone(0.16, 440, 715, 0.14, 0.054, "triangle", -pan);
          break;
        case "plate-fall":
          // Une plaque heurte le sol puis rebondit de moins en moins haut.
          for (const [delay, weight] of [[0, 1], [0.105, 0.54], [0.168, 0.32]]) {
            noise(delay, 1670, 0.082, 0.096 * weight, { endFrequency: 320, pan });
            tone(delay, 821, 778, 0.21, 0.03 * weight, "triangle", pan);
          }
          break;
        case "street-alarm":
          // Deux coups secs sur la cloche de guet pendant la rafale.
          for (const delay of [0, 0.19]) {
            noise(delay, 2730, 0.067, 0.093, { endFrequency: 580, pan });
            for (const f of [621, 1109, 1563]) tone(delay, f, f * 0.985, 0.46, 0.036, "sine", pan);
          }
          break;
        case "street-safe":
          noise(0, 1330, 0.39, 0.066, { endFrequency: 320, attack: 0.065, pan });
          tone(0.124, 452, 435, 0.5, 0.046, "triangle", pan);
          tone(0.124, 903, 868, 0.37, 0.022, "sine", pan);
          break;
        case "street-call":
          noise(0, 1150, 0.37, 0.043, { endFrequency: 2160, attack: 0.12, pan });
          tone(0.04, 850, 1430, 0.2, 0.036, "sine", pan);
          tone(0.22, 1430, 1020, 0.12, 0.027, "sine", pan);
          break;
        case "street-thanks":
          noise(0, 1300, 0.26, 0.052, { endFrequency: 3750, attack: 0.035, pan });
          for (const hz of [1285, 2103, 3356]) tone(0.085, hz, hz * 0.998, 0.6, 0.019, "sine", pan);
          break;
        case "pincer":
          // Sifflement court depuis le flanc menacé.
          noise(0, 2130, 0.18, 0.058, { endFrequency: 1210, pan });
          tone(0.018, 1610, 930, 0.19, 0.044, "sine", pan);
          break;
        case "watch-cover":
          noise(0, 540, 0.16, 0.13, { endFrequency: 4110, pan });
          noise(0.11, 3300, 0.25, 0.09, { endFrequency: 430, pan: -pan });
          tone(0.12, 439, 119, 0.18, 0.076, "triangle", -pan);
          break;
        case "chronicle-boss":
          noise(0, 640, 0.48, 0.16, { endFrequency: 94, attack: 0.014 });
          tone(0, 144, 39, 0.81, 0.18, "triangle");
          noise(0.19, 1530, 0.72, 0.09, { endFrequency: 180, attack: 0.16 });
          break;
        case "chronicle-era":
          for (const side of [-1, 1]) {
            noise(0, 135, 0.6, 0.086, { endFrequency: 2940, attack: 0.28, pan: side * 0.85 });
            noise(0.37, 3110, 0.68, 0.065, { endFrequency: 340, pan: -side * 0.42 });
          }
          tone(0.38, 165, 49, 0.62, 0.095);
          break;
        case "chronicle-win":
          // La lame rentre dans le fourreau. Résonance du métal sur la garde.
          noise(0, 4700, 0.32, 0.07, { endFrequency: 820, attack: 0.08 });
          noise(0.24, 830, 0.12, 0.12, { endFrequency: 310 });
          for (const hz of [1040, 1831, 2577]) tone(0.24, hz, hz * 0.996, 0.87, 0.033);
          break;
        case "brush-fire":
          noise(0, 370, 0.49, 0.088, { endFrequency: 1350, attack: 0.057, pan });
          noise(0.09, 4090, 0.098, 0.061, { endFrequency: 1050, pan });
          break;
        case "douse":
          noise(0, 760, 0.25, 0.079, { endFrequency: 3400, pan });
          noise(0.055, 4980, 0.55, 0.07, { endFrequency: 1150, attack: 0.083, pan });
          break;
        case "foliage":
          noise(0, 3700, 0.12, 0.035, { endFrequency: 1800, attack: 0.016, pan });
          noise(0.06, 1700, 0.17, 0.032, { endFrequency: 4750, attack: 0.03, pan });
          if (options.sliced) noise(0, 6450, 0.08, 0.056, { endFrequency: 2100, attack: 0.002, pan });
          break;
        case "phase-shift": {
          // La coque se fend puis le souffle du masque se déploie.
          const direction = options.pan ?? 0;
          noise(0, 2570, 0.14, 0.14, { endFrequency: 590, attack: 0.002, pan: direction });
          tone(0, 161, 41, 0.53, 0.17, "triangle", direction);
          for (const side of [-1, 1]) {
            noise(0.08, 230, 0.63, 0.085, { endFrequency: 1160, attack: 0.14, pan: side * 0.76 });
          }
          tone(0.16, 758, 694, 0.61, 0.046, "sine", direction);
          break;
        }
        case "war-horn":
          // Conque. Le souffle précède la mise en vibration du pavillon.
          noise(0, 360, 0.42, 0.087, { endFrequency: 760, attack: 0.06, pan });
          tone(0.03, 103, 148, 0.74, 0.12, "triangle", pan);
          tone(0.08, 235, 294, 0.58, 0.043, "sawtooth", pan * 0.8);
          tone(0.24, 431, 437, 0.57, 0.023, "sine", -pan * 0.48);
          break;
        case "escort-warning":
          // Deux coups secs sur les claquoirs de guet.
          for (const delay of [0, 0.14]) {
            noise(delay, 1790, 0.069, 0.18, { attack: 0.001, pan });
            tone(delay, 752, 496, 0.099, 0.072, "triangle", pan * 0.94);
          }
          break;
        case "escort-aid":
          noise(0, 1300, 0.39, 0.08, { endFrequency: 3910, attack: 0.06, pan });
          tone(0.065, 410, 1130, 0.22, 0.057, "sine", pan);
          tone(0.14, 547, 1340, 0.24, 0.032, "sine", pan * 0.45);
          break;
        case "escort-safe":
          noise(0, 2720, 0.064, 0.076, { attack: 0.001, pan });
          tone(0, 946, 934, 0.69, 0.071, "sine", pan);
          tone(0.01, 2325, 2310, 0.47, 0.039, "sine", -pan * 0.38);
          break;
        case "charge-ready":
          noise(0, 780, 0.165, 0.072, { endFrequency: 3560, attack: 0.045, pan: -0.22 });
          tone(0.074, 1240, 1590, 0.155, 0.047, "sine", 0.24);
          tone(0.085, 2780, 2710, 0.115, 0.022, "sine", -0.18);
          break;
        case "finisher":
          noise(0, 3100, 0.16, 0.16, { endFrequency: 490, pan: 0.46 });
          noise(0.047, 630, 0.205, 0.19, { endFrequency: 140, pan: -0.43 });
          tone(0.052, 175, 45, 0.245, 0.155, "triangle", -0.1);
          break;
        case "armor-break":
          noise(0, 2400, 0.12, 0.16, { endFrequency: 510, pan: -0.28 });
          tone(0.01, 972, 729, 0.19, 0.066, "triangle", 0.22);
          for (const [t, f, side] of [[0.18, 4360, -0.4], [0.29, 3120, 0.5], [0.38, 2810, 0.64]]) {
            noise(t, f, 0.065, 0.116, { pan: side });
            tone(t, f / 4, f / 5, 0.08, 0.04, "triangle", side);
          }
          break;
        case "breach":
          noise(0, 520, 0.42, 0.235, { type: "lowpass", endFrequency: 105, pan: -0.19 });
          tone(0, 119, 43, 0.34, 0.146, "triangle", 0.08);
          for (let i = 0; i < 7; i++) {
            noise(i * 0.079, 2810 - 165 * i, 0.112, 0.145 - 0.013 * i, { pan: (i % 2 ? -1 : 1) * (0.17 + i * 0.08) });
          }
          break;
        case "link-fire":
          noise(0, 340, 0.34, 0.115, { endFrequency: 1320, type: "lowpass", pan: -pan });
          noise(0.13, 1860, 0.23, 0.105, { endFrequency: 550, pan });
          break;
        case "link-arc":
          noise(0, 5400, 0.07, 0.096, { endFrequency: 2800, pan: -pan });
          tone(0.035, 510, 2250, 0.116, 0.06, "triangle", pan);
          noise(0.10, 3100, 0.064, 0.078, { pan });
          break;
        case "link-mist":
          noise(0, 1200, 0.21, 0.12, { endFrequency: 4300, pan: -pan });
          noise(0.12, 3400, 0.27, 0.102, { endFrequency: 1210, pan });
          break;
        case "link-spores":
          tone(0, 141, 380, 0.38, 0.064, "sine", -pan);
          noise(0.08, 620, 0.42, 0.114, { endFrequency: 1830, attack: 0.07, pan });
          break;
        case "link-impact":
          noise(0, 730, 0.18, 0.123, { endFrequency: 290, pan: -pan });
          tone(0.08, 425, 93, 0.18, 0.076, "triangle", pan);
          break;
        case "brazier":
          noise(0, 980, 0.32, 0.19, { endFrequency: 180, type: "lowpass", pan: -0.15 });
          noise(0.06, 3360, 0.19, 0.073, { endFrequency: 1150, pan: 0.18 });
          tone(0.1, 770, 680, 0.26, 0.077, "triangle", 0.1);
          break;
        case "arc":
          for (let i = 0; i < 4; i++) {
            noise(i * 0.05, 4800 - 750 * i, 0.038, 0.134, { pan: i % 2 ? -0.21 : 0.21 });
          }
          tone(0.02, 1730, 87, 0.25, 0.087, "triangle");
          break;
        case "steam":
          noise(0, 3800, 0.48, 0.12, { endFrequency: 1480, attack: 0.023, hold: 0.12, pan: -0.11 });
          noise(0.04, 1120, 0.28, 0.09, { endFrequency: 540, pan: 0.16 });
          break;
        case "spores":
          noise(0, 1320, 0.24, 0.11, { endFrequency: 530, pan: -0.16 });
          tone(0.032, 318, 105, 0.41, 0.089, "sine", 0.15);
          noise(0.11, 2430, 0.23, 0.067, { pan: 0.19 });
          break;
        case "cones":
          tone(0, 363, 145, 0.087, 0.121, "triangle", -0.13);
          noise(0.195, 1060, 0.075, 0.092, { pan: 0.17 });
          tone(0.203, 289, 167, 0.118, 0.1, "triangle", 0.14);
          break;
        case "supply-wood":
          noise(0, 1720, 0.075, 0.17, { endFrequency: 560, pan: -0.12 });
          tone(0.008, 272, 81, 0.134, 0.16, "triangle");
          noise(0.055, 3560, 0.11, 0.086, { pan: 0.21 });
          noise(0.158, 1110, 0.076, 0.078, { pan: -0.24 });
          break;
        case "supply-metal":
          noise(0, 3140, 0.058, 0.18, { pan: -0.16 });
          tone(0.014, 748, 694, 0.25, 0.082, "triangle", -0.11);
          tone(0.018, 1314, 1300, 0.158, 0.043, "sine", 0.13);
          noise(0.127, 612, 0.104, 0.14, { pan: 0.23 });
          break;
        case "supply-tech":
          noise(0, 2580, 0.082, 0.125, { pan: 0.17 });
          tone(0.025, 2290, 512, 0.152, 0.061, "triangle", -0.18);
          noise(0.083, 4730, 0.038, 0.062, { pan: -0.24 });
          tone(0.128, 313, 96, 0.186, 0.102, "triangle", 0.11);
          break;
        case "shortcut": {
          // Verrou, coulissement puis butée. La matière module aussi le retour grave.
          const surface = footfallProfile(options.surface || "wood");
          noise(0, 2360, 0.056, 0.16, { pan: -0.13 });
          tone(0.012, 1160, 815, 0.138, 0.093, "triangle", -0.13);
          noise(0.072, surface.frequency, 0.31, surface.gain * 1.53, {
            endFrequency: surface.frequency * 0.4, type: surface.type, attack: 0.052, hold: 0.117, pan: 0.16 });
          tone(0.35, surface.pitch * 1.25, 68, 0.19, 0.15, "triangle", 0.16);
          tone(0.374, 440, 440, 0.28, 0.072);
          tone(0.482, 659, 659, 0.35, 0.065);
          break;
        }
        case "lantern":
          noise(0, 1740, 0.26, 0.072, { attack: 0.031, hold: 0.018, pan: -0.18 });
          tone(0, 660, 659, 0.45, 0.1);
          tone(0.11, 988, 986, 0.34, 0.078, "sine", 0.14);
          tone(0.182, 1320, 1318, 0.39, 0.049, "sine", -0.14);
          break;
        case "echo":
          if (now < this._echoReadyAt) return false;
          this._echoReadyAt = now + 0.64;
          tone(0, 293, 220, 0.49, 0.136, "triangle");
          tone(0.088, 311, 207, 0.47, 0.096, "sine", -0.17);
          tone(0.257, 293, 220, 0.38, 0.051, "triangle", 0.26);
          break;
        case "bell":
          noise(0, 560, 0.11, 0.14);
          tone(0, 196, 196, 1.75, 0.14);
          tone(0, 397, 391, 1.45, 0.085);
          tone(0, 1059, 1050, 0.91, 0.04);
          break;
        case "sluice":
          tone(0, 157, 59, 0.19, 0.11, "triangle");
          noise(0.1, 730, 1.2, 0.23);
          noise(0.28, 1800, 0.7, 0.08);
          break;
        case "generator":
          noise(0, 1700, 0.06, 0.21);
          tone(0.06, 48, 130, 0.62, 0.13, "triangle");
          tone(0.44, 660, 660, 0.2, 0.06);
          break;
        case "overload":
          tone(0, 980, 48, 0.38, 0.072, "triangle");
          noise(0.18, 1170, 0.34, 0.17);
          break;
        case "snap":
          noise(0, 2600, 0.08, 0.19);
          tone(0.03, 410, 65, 0.18, 0.12, "triangle");
          break;
        case "embers":
          noise(0, 405, 0.9, 0.28);
          for (const t of [0.06, 0.12, 0.31]) noise(t, 1850, 0.09, 0.12);
          break;
        case "memory":
        case "sample":
        case "rescue":
        case "blessing": {
          const notes = { memory: [72, 79, 84], sample: [81, 81], rescue: [62, 69, 72], blessing: [69, 76, 81, 84] };
          notes[cue].forEach((note, i) => tone(i * 0.1, midiToHz(note), midiToHz(note), 0.43, 0.075));
          break;
        }
        default: return this.playPickup();
      }
      return true;
    }

    /** Petit arpège pentatonique pour les objets ramassés. */
    playPickup() {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      [69, 72, 76].forEach((note, index) => {
        this._tone({
          frequency: midiToHz(note),
          start: now + index * 0.055,
          duration: 0.15,
          gain: 0.12,
          type: "square",
          destination: this.sfxGain,
        });
      });
      return true;
    }

    /** Cadence courte et noble, sans couvrir l'écran de fin. */
    playVictory() {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      [57, 60, 64, 69].forEach((note, index) => {
        this._tone({
          frequency: midiToHz(note),
          start: now + index * 0.14,
          duration: index === 3 ? 0.65 : 0.26,
          gain: index === 3 ? 0.17 : 0.13,
          type: index === 3 ? "triangle" : "square",
          destination: this.sfxGain,
        });
      });
      return true;
    }

    /** Descente grave et inquiétante pour la défaite. */
    playDefeat() {
      if (!this._canPlay()) return false;
      const now = this.context.currentTime;
      [57, 53, 50, 45].forEach((note, index) => {
        this._tone({
          frequency: midiToHz(note),
          endFrequency: midiToHz(note) * 0.92,
          start: now + index * 0.17,
          duration: index === 3 ? 0.85 : 0.28,
          gain: 0.13,
          type: "sawtooth",
          destination: this.sfxGain,
        });
      });
      return true;
    }

    /** Libère les ressources lors d'un changement complet de page/scène. */
    async destroy() {
      this.stopMusic();
      this.unbindUnlockGestures();
      global.document?.removeEventListener("visibilitychange", this._onVisibility);
      global.removeEventListener?.("pagehide", this._onVisibility);
      global.removeEventListener?.("pageshow", this._onVisibility);
      this._spatialNodes.forEach((entry) => {
        global.clearTimeout(entry.timer);
        entry.nodes.forEach((node) => {
          try { node.disconnect(); } catch (_error) { /* Déjà libéré. */ }
        });
      });
      this._spatialNodes.clear();
      this.roomResponse = null;
      this._weatherReadyAt.clear();
      this._guardReadyAt = 0;
      this._echoReadyAt = 0;
      if (this.context && this.context.state !== "closed") {
        await this.context.close();
      }
      this.context = null;
      this.unlocked = false;
    }

    // ---------------------------------------------------------------------
    // Construction du graphe Web Audio
    // ---------------------------------------------------------------------

    _ensureContext() {
      if (this.context) return;
      this.context = new AudioContextClass();

      this.masterGain = this.context.createGain();
      this.musicGain = this.context.createGain();
      this.sfxGain = this.context.createGain();
      this.ambienceGain = this.context.createGain();
      this.compressor = this.context.createDynamicsCompressor();

      // Le compresseur évite les crêtes quand plusieurs zombies/impacts jouent.
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.19;

      this.musicGain.gain.value = this.musicVolume;
      this.sfxGain.gain.value = this.sfxVolume;
      this.ambienceGain.gain.value = this.ambienceVolume;
      this._background = Boolean(global.document?.hidden);
      this.masterGain.gain.value = this._outputVolume();
      global.document?.addEventListener("visibilitychange", this._onVisibility);
      global.addEventListener?.("pagehide", this._onVisibility);
      global.addEventListener?.("pageshow", this._onVisibility);

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.context.destination);

      this.noiseBuffer = this._createNoiseBuffer(1.5);
    }

    _outputVolume() {
      return this._background || this.muted ? 0 : this.masterVolume;
    }

    // Deux premières réflexions indépendantes sans boucle de rétroaction.
    // Les sons directs restent sur leur bus. Seuls les effets atteignent les
    // parois, puis le volume principal et le limiteur. Aucun envoi musical.
    setRoomResponse({ left, right, reflectivity, shelter = 0, opening = 0 }) {
      const ac = this.context;
      if (!ac?.createDelay || !ac.createStereoPanner || !ac.createBiquadFilter) return;
      if (!this.roomResponse) {
        const walls = [-0.84, 0.84].map(side => {
          const delay = ac.createDelay(0.16);
          const tone = ac.createBiquadFilter();
          const pan = ac.createStereoPanner();
          const wet = ac.createGain();
          wet.gain.value = 0;
          pan.pan.value = side;
          tone.type = "lowpass";
          tone.Q.value = 0.45;
          this.sfxGain.connect(delay);
          delay.connect(tone);
          tone.connect(pan);
          pan.connect(wet);
          wet.connect(this.masterGain);
          return { delay, tone, wet };
        });
        const rain = ac.createBiquadFilter();
        rain.type = "lowpass";
        rain.Q.value = 0.45;
        const port = ac.createStereoPanner(), roof = ac.createGain();
        rain.connect(port);
        port.connect(roof);
        roof.connect(this.ambienceGain);
        this.roomResponse = { walls, rain, roof, port };
      }
      const { walls, rain, roof, port } = this.roomResponse;
      const now = ac.currentTime;
      const adjust = (param, value) => {
        if (param.value === value) return;
        param.cancelScheduledValues(now);
        param.setTargetAtTime(value, now, 0.032);
      };
      for (let i = 0; i < walls.length; i++) {
        const { delay, wet, tone } = walls[i];
        const d = clamp(i ? right : left, 0.45, 24);
        // Aller-retour de l'onde à 343 m/s, avec absorption dans l'air.
        adjust(delay.delayTime, 2 * d / 343);
        adjust(tone.frequency, 750 + 5300 * reflectivity / (1 + d * 0.18));
        adjust(wet.gain, 0.31 * reflectivity / (1 + d * 0.23));
      }
      // Filtrer aussi l'averse déjà en cours quand Akio s'abrite.
      adjust(rain.frequency, 15500 * Math.pow(0.055, shelter));
      adjust(roof.gain, 1 - 0.61 * shelter);
      adjust(port.pan, opening * shelter * 0.68);
    }

    _canPlay(busVolume = this.sfxVolume) {
      return Boolean(
        busVolume &&
          this._outputVolume() &&
          this.supported &&
          this.unlocked &&
          this.context &&
          this.context.state === "running"
      );
    }

    _applyMasterVolume(immediate = false) {
      if (!this.masterGain || !this.context) return;
      const now = this.context.currentTime;
      const target = this._outputVolume();
      const param = this.masterGain.gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(0, param.value), now);
      if (immediate) param.setValueAtTime(target, now);
      else param.linearRampToValueAtTime(target, now + 0.025);
    }

    _setBusVolume(bus, volume) {
      if (!bus || !this.context) return;
      const now = this.context.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(volume, now + 0.025);
    }

    /**
     * Crée une petite chaîne spatiale temporaire pour les sons FPS.
     * options.pan va de -1 (gauche) à 1 (droite), distance est exprimée en
     * cellules de carte et occluded assombrit un son derrière un mur.
     */
    _createSfxDestination(options = {}) {
      if (!this.context || !this.sfxGain || !options || typeof options !== "object") {
        return this.sfxGain;
      }
      const hasSpatialData =
        Number.isFinite(Number(options.pan))
        || Number.isFinite(Number(options.distance))
        || Boolean(options.occluded);
      if (!hasSpatialData) return this.sfxGain;

      const input = this.context.createGain();
      const nodes = [input];
      const distance = Math.max(0, Number(options.distance) || 0);
      const attenuation = clamp(1 / (1 + Math.pow(distance * 0.24, 1.35)), 0.12, 1);
      input.gain.value = attenuation * (options.occluded ? 0.58 : 1);
      let tail = input;

      if (options.occluded) {
        const filter = this.context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 720;
        filter.Q.value = 0.65;
        tail.connect(filter);
        tail = filter;
        nodes.push(filter);
      }

      if (typeof this.context.createStereoPanner === "function") {
        const panner = this.context.createStereoPanner();
        panner.pan.value = clamp(options.pan ?? 0, -1, 1);
        tail.connect(panner);
        tail = panner;
        nodes.push(panner);
      }

      tail.connect(this.sfxGain);
      const entry = { nodes, timer: null };
      entry.timer = global.setTimeout(() => {
        entry.nodes.forEach((node) => {
          try { node.disconnect(); } catch (_error) { /* Déjà libéré. */ }
        });
        this._spatialNodes.delete(entry);
      }, 2200);
      this._spatialNodes.add(entry);
      return input;
    }

    _createNoiseBuffer(seconds) {
      const length = Math.ceil(this.context.sampleRate * seconds);
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const channel = buffer.getChannelData(0);
      let previous = 0;

      // Bruit légèrement corrélé : moins agressif que du blanc pur en boucle.
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        previous = previous * 0.17 + white * 0.83;
        channel[i] = previous;
      }
      return buffer;
    }

    // Un panoramique par voix pour dissocier un son de son écho. La fin de
    // l'enveloppe libère le nœud même si la page est passée en arrière-plan.
    _routeEnvelope(envelope, destination, pan) {
      if (!Number.isFinite(pan) || typeof this.context.createStereoPanner !== "function") {
        envelope.connect(destination);
        return null;
      }
      const panner = this.context.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      envelope.connect(panner);
      panner.connect(destination);
      return panner;
    }

    /** Crée une note avec enveloppe et arrêt automatique. */
    _tone({
      frequency,
      endFrequency = frequency,
      start,
      duration,
      gain,
      type = "square",
      destination,
      pan,
      attack = 0.008,
      resonant = false,
    }) {
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      const safeStart = Math.max(this.context.currentTime, start);
      const end = safeStart + Math.max(0.025, duration);

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(20, frequency), safeStart);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFrequency),
        end
      );

      envelope.gain.setValueAtTime(EPSILON, safeStart);
      envelope.gain.exponentialRampToValueAtTime(
        Math.max(EPSILON, gain),
        safeStart + Math.min(attack, duration * 0.35)
      );
      // L'acier vibre après le choc. Le dernier demi-temps étouffe la note.
      if (resonant) envelope.gain.exponentialRampToValueAtTime(gain * 0.12, safeStart + duration * 0.5);
      envelope.gain.exponentialRampToValueAtTime(EPSILON, end);

      oscillator.connect(envelope);
      const panner = this._routeEnvelope(envelope, destination, pan);
      oscillator.start(safeStart);
      oscillator.stop(end + 0.02);
      oscillator.addEventListener("ended", () => {
        oscillator.disconnect();
        envelope.disconnect();
        panner?.disconnect();
      });
    }

    /** Crée un bruit filtré avec enveloppe et arrêt automatique. */
    _noiseBurst({
      start,
      duration,
      gain,
      type = "bandpass",
      frequency = 900,
      endFrequency,
      q = 1,
      attack = 0.004,
      hold = 0,
      pan,
      destination = this.sfxGain,
    }) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const envelope = this.context.createGain();
      const safeStart = Math.max(this.context.currentTime, start);
      const end = safeStart + Math.max(0.025, duration);

      source.buffer = this.noiseBuffer;
      filter.type = type;
      filter.frequency.setValueAtTime(frequency, safeStart);
      if (endFrequency) filter.frequency.exponentialRampToValueAtTime(endFrequency, end);
      filter.Q.value = q;
      envelope.gain.setValueAtTime(EPSILON, safeStart);
      const peak = safeStart + Math.min(attack, duration * 0.3);
      if (hold > 0) {
        // Une nappe de pluie ou de vent reste audible entre deux impulsions.
        envelope.gain.linearRampToValueAtTime(gain, peak);
        envelope.gain.linearRampToValueAtTime(gain * 0.85, Math.min(peak + hold, end));
        envelope.gain.linearRampToValueAtTime(0, end);
      } else {
        envelope.gain.exponentialRampToValueAtTime(Math.max(EPSILON, gain), peak);
        envelope.gain.exponentialRampToValueAtTime(EPSILON, end);
      }

      source.connect(filter);
      filter.connect(envelope);
      const panner = this._routeEnvelope(envelope, destination, pan);
      // Des lectures décalées évitent la répétition exacte de chaque pas et
      // la corrélation des deux canaux. Le tonnerre dépasse le tampon de 1,5 s.
      const offset = Math.random() * this.noiseBuffer.duration;
      source.loop = offset + duration > this.noiseBuffer.duration;
      source.start(safeStart, offset);
      source.stop(end + 0.02);
      source.addEventListener("ended", () => {
        source.disconnect();
        filter.disconnect();
        envelope.disconnect();
        panner?.disconnect();
      });
    }

    // ---------------------------------------------------------------------
    // Musique chiptune « Japon féodal horrifique »
    // ---------------------------------------------------------------------

    _startMusicNow() {
      // L'horloge part même en sourdine, pour reprendre au bon temps.
      if (this.musicPlaying || !this.unlocked || this.context?.state !== "running") return;
      this.musicPlaying = true;
      this.musicStep = 0;
      this.nextMusicTime = this.context.currentTime + 0.055;
      this.ambienceStep = 0;
      this.nextAmbienceTime = this.nextMusicTime;
      this._startDrone();
      this._scheduleMusic();
      this.musicTimer = global.setInterval(() => this._scheduleMusic(), 90);
    }

    // Une seule horloge pour tout le mix. La cadence du décor reste indépendante
    // du tempo et ne repart pas à chaque changement d'intensité du combat.
    _scheduleAmbience(now) {
      const theme = ACT_THEMES[this.actOrder];
      if (!theme || !this.ambienceVolume || this.nextAmbienceTime > now + 0.12) return;
      const start = Math.max(now, this.nextAmbienceTime);
      this.nextAmbienceTime = start + 1.04 + Math.random() * 0.24;
      const destination = this.ambienceGain;
      const level = (this.indoors ? 0.52 : 1) * (1 - 0.48 * this.musicIntensity);
      this._noiseBurst({
        start, destination, duration: 1.45, attack: 0.4, gain: 0.09 * level,
        frequency: theme.windHz * (0.82 + Math.random() * 0.36) * (this.indoors ? 0.65 : 1),
        q: 1.1,
      });
      if (this.ambienceStep++ % 4 !== 0) return;

      const ring = (delay, frequency, endFrequency, duration, gain = 0.018) => {
        this._tone({
          start: start + delay, destination, frequency, endFrequency,
          type: "sine", duration, attack: 0.018, gain: gain * level,
        });
      };
      switch (this.actOrder) {
        case 1:
          ring(0, 1260, 1850, 0.14, 0.009);
          ring(0.17, 1700, 1100, 0.24, 0.008);
          break;
        case 2:
          ring(0, 610, 480, 0.12);
          ring(0.13, 420, 350, 0.18);
          break;
        case 3:
          ring(0, 390, 880, 0.11);
          ring(0.29, 330, 770, 0.16);
          break;
        case 4:
          for (const delay of [0, 0.09, 0.24]) {
            this._noiseBurst({ start: start + delay, destination, duration: 0.08,
              frequency: 1750 + Math.random() * 1000, gain: 0.052 * level });
          }
          break;
        case 5:
          ring(0, 196, 194, 1.45, 0.033);
          ring(0, 579, 575, 0.89, 0.012);
          break;
        case 6:
          this._noiseBurst({ start, destination, duration: 1.4, type: "lowpass",
            frequency: 290, attack: 0.39, gain: 0.16 * level });
          ring(0.19, 119, 82, 1.12, 0.028);
          break;
        case 7:
          ring(0, 740, 740, 0.1, 0.01);
          ring(0.13, 1109, 1109, 0.16, 0.008);
          ring(0.31, 370, 358, 0.3, 0.014);
          break;
      }
    }

    _scheduleMusic() {
      if (!this.musicPlaying || !this._outputVolume() || this.context?.state !== "running") return;
      const now = this.context.currentTime;
      const lookAhead = now + 0.22;
      this._scheduleAmbience(now);
      if (!this.musicVolume) return;
      const profile = this.score;
      const stepDuration = 60 / profile.bpm / 2;
      const melody = profile.melody;

      // Au retour d'un onglet gelé, sauter les temps manqués. Les superposer au
      // même instant créerait un pic brutal et des centaines de nœuds inutiles.
      if (this.nextMusicTime < now - stepDuration) {
        const missed = Math.floor((now - this.nextMusicTime) / stepDuration);
        this.musicStep += missed;
        this.nextMusicTime += missed * stepDuration;
      }

      while (this.nextMusicTime < lookAhead) {
        const index = this.musicStep % melody.length;
        const note = melody[index];
        if (note !== null) {
          this._tone({
            frequency: midiToHz(note),
            start: this.nextMusicTime,
            duration: stepDuration * 0.62,
            gain: (index % 8 === 0 ? 0.054 : 0.035) * (0.78 + this.musicIntensity * 0.28),
            type: profile.voice,
            destination: this.musicGain,
            attack: 0.012,
          });
        }

        if (index % profile.pulseEvery === 0) {
          this._tone({
            frequency: index % (profile.pulseEvery * 2) === 0 ? profile.drone[0] * 1.34 : profile.drone[1],
            endFrequency: profile.drone[0],
            start: this.nextMusicTime,
            duration: this.musicState === "boss" ? 0.28 : 0.42,
            gain: profile.pulseGain * (0.72 + this.musicIntensity * 0.52),
            type: "sine",
            destination: this.musicGain,
            attack: 0.008,
          });
          this._noiseBurst({
            start: this.nextMusicTime,
            duration: 0.085,
            gain: profile.pulseGain * 0.42,
            type: "lowpass",
            frequency: this.musicState === "boss" ? 520 : 360,
            q: 0.8,
            destination: this.musicGain,
          });
        }

        this.musicStep += 1;
        this.nextMusicTime += stepDuration;
      }
    }

    _startDrone() {
      if (this.droneNodes.length || !this.context) return;
      const now = this.context.currentTime;
      const profile = MUSIC_STATES[this.musicState] || MUSIC_STATES.village;
      const droneGain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      const low = this.context.createOscillator();
      const fifth = this.context.createOscillator();

      low.type = "triangle";
      fifth.type = "sine";
      low.frequency.value = profile.drone[0];
      fifth.frequency.value = profile.drone[1];
      fifth.detune.value = -7;
      filter.type = "lowpass";
      filter.frequency.value = this.musicState === "boss" ? 320 : 230;
      filter.Q.value = 0.7;
      droneGain.gain.setValueAtTime(EPSILON, now);
      droneGain.gain.exponentialRampToValueAtTime(profile.droneGain, now + 1.2);

      low.connect(filter);
      fifth.connect(filter);
      filter.connect(droneGain);
      droneGain.connect(this.musicGain);
      low.start(now);
      fifth.start(now);
      this.droneNodes = [low, fifth, filter, droneGain];
    }

    _stopDrone() {
      if (!this.droneNodes.length || !this.context) return;
      const [low, fifth, filter, droneGain] = this.droneNodes;
      const now = this.context.currentTime;
      droneGain.gain.cancelScheduledValues(now);
      droneGain.gain.setValueAtTime(Math.max(EPSILON, droneGain.gain.value), now);
      droneGain.gain.exponentialRampToValueAtTime(EPSILON, now + 0.24);
      low.stop(now + 0.27);
      fifth.stop(now + 0.27);
      global.setTimeout(() => {
        low.disconnect();
        fifth.disconnect();
        filter.disconnect();
        droneGain.disconnect();
      }, 360);
      this.droneNodes = [];
    }

    _readStoredMute() {
      try {
        return global.localStorage?.getItem("feudal-horror-muted") === "1";
      } catch (_error) {
        return false;
      }
    }

    _storeMute() {
      try {
        global.localStorage?.setItem("feudal-horror-muted", this.muted ? "1" : "0");
      } catch (_error) {
        // Certains modes privés interdisent localStorage : le son reste fonctionnel.
      }
    }
  }

  global.FeudalHorrorAudio = FeudalHorrorAudio;
  global.gameAudio = global.gameAudio || new FeudalHorrorAudio();
})(typeof window !== "undefined" ? window : globalThis);
