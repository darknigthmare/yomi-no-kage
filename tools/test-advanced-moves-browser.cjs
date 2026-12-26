"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { debug } = KageGame;
  const { game: g, climbableLedge, advanceClimb, setCurrentSideArea, currentMission,
    finishingTarget, playerCombatPose, sidePlayerPose, pressControl, clearHeldControls } = moveTest;
  const p = g.side.player;
  const check = (v, label) => { if (!v) throw Error(label); };
  const stats = { areas: 0, edges: 0, jumps: 0, charges: 0, brakes: 0, finishers: 0 };
  const key = (key, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", {
    key, code: key === " " ? "Space" : "Key" + key.toUpperCase(), bubbles: true, cancelable: true,
  }));
  const heavy = document.getElementById("touch-heavy");
  const up = document.querySelector('[data-input="up"]');
  heavy.setPointerCapture = up.setPointerCapture = () => {}; // Pointeurs simulés, sans capture système.
  const touch = (type, button = heavy) => button.dispatchEvent(new PointerEvent(type,
    { pointerId: 7, pointerType: "touch", bubbles: true }));
  const pad = (down, button = 3) => {
    window.pad.buttons[button].pressed = down;
    KageControls.poll(performance.now(), true, pressControl, () => {}, () => {});
  };
  const jumps = [
    () => { key(" ", true); key(" ", false); },
    () => { touch("pointerdown", up); touch("pointerup", up); },
    () => { pad(true, 0); pad(false, 0); },
  ];
  function reset() {
    clearHeldControls();
    Object.assign(g, { stamina: 100, health: 100, transition: 0, attackTimer: 0, attackCooldown: 0,
      hitStop: 0, guardTimer: 0, dodgeTimer: 0, invulnerable: 0, playerStagger: 0, hurtTimer: 0 });
  }
  reset();
  // Relevé géométrique des deux côtés des appuis. Les petits ressauts où
  // les pieds descendraient sous le sol restent de simples sauts.
  for (const a of Object.values(KageLevels.areas)) {
    setCurrentSideArea(a.id, null, true);
    let edges = 0;
    for (const deck of a.platforms) for (const facing of [-1, 1]) {
      const edge = facing > 0 ? deck.x : deck.x + deck.w;
      Object.assign(p, { x: edge - 22 * facing - p.w / 2, y: deck.y + 26 - p.h, grounded: false, facing, vy: 0 });
      const c = climbableLedge(p);
      if (c?.deck !== deck) continue;
      p.climb = c;
      advanceClimb(p, 0.1);
      check(sidePlayerPose(p).frame === 2 && p.x + p.w / 2 + facing * 24 === edge
        && p.y + p.h - 26 === deck.y, deck.id + " · main");
      for (let i = 0; i < 10 && p.climb; i++) advanceClimb(p, 0.033);
      check(!p.climb && Math.abs(p.x - c.endX) < 0.001 && p.y + p.h === deck.y, deck.id + " · appui");
      edges++;
    }
    check(edges, a.id + " · aucun rebord");
    stats.edges += edges;
    stats.areas++;
  }
  const area = KageLevels.areas["kai-forest-pass"];
  const deck = area.platforms.find(q => q.id === "forest-shelter-roof");
  setCurrentSideArea(area.id, null, true);
  const witness = g.side.enemies[0];
  g.side.enemies = [];
  for (const dt of [0.033, 1 / 60]) {
    const advance = time => { for (let t = 0; t < time - 1e-8; t += dt) debug.step(Math.min(dt, time - t)); };
    g.settings.reducedMotion = dt === 0.033;
    for (const jump of jumps) for (const facing of [-1, 1]) {
      reset();
      pad(false);
      const edge = facing > 0 ? deck.x : deck.x + deck.w;
      // Un saut normal n'atteint pas le toit 82 px au-dessus de la rue.
      Object.assign(p, { x: edge - facing * 22 - p.w / 2, y: 300 - p.h, grounded: true, facing, vy: 0 });
      jump(); advance(0.39);
      check(climbableLedge(p)?.deck === deck, "toit hors de portée " + facing);
      area.portals.push({ type: "side", collision: "solidDoor", x: edge, blockWidth: 6 });
      check(!climbableLedge(p), "traversée d'une porte");
      area.portals.pop();
      jump(); advance(0.1);
      check(p.climb && sidePlayerPose(p).animation === "interact", "prise du rebord");
      advance(0.28);
      check(p.grounded && p.y + p.h === deck.y && !p.climb, "rétablissement");
      stats.jumps++;
    }
    reset();
    Object.assign(p, { x: 180, y: 300 - p.h, vx: 0, grounded: true });
    key("Shift", true); key("d", true); advance(0.4);
    key("d", false); key("Shift", false); advance(0.035);
    check(p.brake && sidePlayerPose(p).animation === "jump", "freinage 2D");
    advance(0.2);
    check(!p.brake && !p.vx && p.grounded, "arrêt 2D");
    stats.brakes++;
  }

  for (const fps of [false, true]) {
    if (fps) debug.setMode("fps");
    const field = fps ? currentMission() : g.side;
    const target = fps ? field.enemies[0] : witness;
    field.enemies = [];
    for (const dt of [0.033, 1 / 60]) {
      const advance = time => { for (let t = 0; t < time - 1e-8; t += dt) debug.step(Math.min(dt, time - t)); };
      g.settings.reducedMotion = dt === 0.033;
      reset();
      if (fps) {
        Object.assign(field.player, { x: 1.5, y: 1.5, angle: 0 });
        key("Shift", true); key("w", true); advance(0.18);
        key("w", false); key("Shift", false); advance(0.04);
        check(field.brake && !field.walking, "freinage FPS");
        advance(0.2);
        check(!field.brake, "arrêt FPS");
        stats.brakes++;
      }
      for (const hold of [v => key("l", v), v => touch(v ? "pointerdown" : "pointerup"), pad]) {
        reset();
        pad(false);
        hold(true);
        const spec = g.attackSpec;
        const before = { hp: spec.damage, posture: spec.postureDamage, ki: g.stamina };
        advance(0.68);
        check(!g.attackHitApplied && playerCombatPose()?.frame === 2 && spec.heldFor > 0.65, "armement");
        hold(false); advance(0.02);
        check(spec.charged && spec.damage === Math.round(before.hp * 1.5)
          && spec.postureDamage === before.posture * 1.5 && g.stamina < before.ki - 7, "charge");
        advance(0.2);
        check(g.attackHitApplied && g.attackCooldown > 0, "une seule frappe au relâchement");
        stats.charges++;
      }
      reset();
      key("l", true); key("l", false); advance(0.38);
      check(g.attackHitApplied && !g.attackSpec.charged, "frappe courte");
      const base = g.attackSpec;
      reset();
      g.stamina = base.staminaCost + 2;
      key("l", true); advance(0.87); key("l", false);
      check(g.attackHitApplied && !g.attackSpec.charged && g.attackSpec.damage === base.damage
        && g.stamina >= 0, "réserve de ki insuffisante");
      reset();
      key("l", true); advance(0.35); key("u", true);
      check(!g.attackTimer && g.guardHeld, "interruption par la garde");
      key("u", false); key("l", false);
      reset();
      key("l", true); advance(1.6); key("l", false);
      check(g.attackHitApplied && g.attackSpec.charged, "limite du maintien");
      reset();
      touch("pointerdown"); advance(0.4); touch("pointercancel");
      check(!g.attackTimer, "annulation tactile");
      reset();
      key("l", true); advance(0.75);
      check(g.attackTimer && !g.attackHitApplied, "charge avant pause");
      KageGame.pause(); KageGame.pause();
      check(!g.attackTimer, "attaque fantôme après pause");
    }
    reset();
    if (fps) Object.assign(field.player, { x: 1.5, y: 1.5, angle: 0 });
    else Object.assign(p, { x: 210, y: 300 - p.h, facing: 1 });
    Object.assign(target, fps ? { x: 2.45, y: 1.5 } : { x: 238, y: 300 - target.h },
      { hp: 8, maxHp: 20, postureBrokenTimer: 0, boss: false, dead: false, dying: false });
    field.enemies = [target];
    check(!finishingTarget(), "garde intacte");
    target.postureBrokenTimer = 0.5;
    target.boss = true;
    check(!finishingTarget(), "immunité des boss");
    target.boss = false;
    const shape = target.presentationClass;
    target.presentationClass = "massive";
    check(!finishingTarget(), "immunité des géants");
    target.presentationClass = shape;
    target.hp = 9;
    check(!finishingTarget(), "trop de PV");
    target.hp = 8;
    g.attackCooldown = 0.21;
    check(finishingTarget() === target && KageGame.heavy() && g.attackSpec.finisher === target, "fenêtre de finition");
    check(playerCombatPose().animation === "counter", "geste de finition");
    const other = { ...target, hp: 20 };
    field.enemies = [other];
    moveTest.resolvePlayerAttack();
    check(other.hp > 0 && target.hp === 8, "finition transférée");
    reset();
    field.enemies = [target];
    const kills = g.kills;
    Object.assign(target, { hp: 15, maxHp: 30, hurtTimer: 1.2, postureBrokenTimer: 0,
      posture: 34, maxPosture: 36, attack: 0 });
    key("l", true);
    for (let i = 0; i < 41; i++) debug.step(1 / 60);
    check(target.hp === 15 && !target.postureBrokenTimer, "impact avant le relâchement");
    key("l", false);
    for (let i = 0; i < 10 && !g.attackHitApplied; i++) debug.step(1 / 60);
    check(target.hp > 0 && target.hp <= 12 && target.postureBrokenTimer && g.attackCooldown > 0,
      "brèche après charge");
    key("l", true); key("l", false);
    check(g.attackSpec.finisher === target, "enchaînement depuis la charge");
    for (let i = 0; i < 20; i++) debug.step(1 / 60);
    check(!target.hp && g.kills === kills + 1, "impact de la finition");
    moveTest.resolvePlayerAttack();
    check(!target.hp && g.kills === kills + 1, "décompte de la finition");
    stats.finishers++;
  }
  return stats;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
      window.pad = { index: 0, mapping: "standard", axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [pad];
    });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.moveTest = { get game() { return game; }, climbableLedge, advanceClimb, setCurrentSideArea,
          currentMission, finishingTarget, playerCombatPose, sidePlayerPose, pressControl, clearHeldControls,
          resolvePlayerAttack };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { areas: 28, edges: 520, jumps: 12, charges: 12, brakes: 4, finishers: 2 });
    console.log("Mouvements avancés", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
